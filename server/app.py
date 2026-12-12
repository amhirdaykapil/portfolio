"""
Caesio chat server
==================

A tiny web server that does two things:

1. Serves the portfolio site (index.html, chat.html, css/, js/ ...).
2. Exposes POST /api/chat, which forwards the conversation to an LLM
   (Google Gemini or Anthropic Claude)
   and streams the reply back to the browser word by word.

Why a server at all? An LLM API needs a secret API key. Anything in
the browser's JavaScript is public, so the key must live here, on the
server, and the browser talks to this server instead of to the AI.

Run it:
    pip install -r requirements.txt
    set GEMINI_API_KEY (or ANTHROPIC_API_KEY) in your terminal (see GUIDE.md)
    python server/app.py
Then open http://localhost:8765
"""

import os
import re
from pathlib import Path

import anthropic
import uvicorn
from google import genai
from google.genai import errors as gemini_errors
from google.genai import types as gemini_types
from fastapi import FastAPI
from fastapi.responses import JSONResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

# --------------------------------------------------------------------------
# 1. Settings
# --------------------------------------------------------------------------

SITE_DIR = Path(__file__).resolve().parent.parent / "public"  # the website files
PORT = int(os.environ.get("PORT", "8765"))
# 127.0.0.1 = only this computer. Hosting services need HOST=0.0.0.0.
HOST = os.environ.get("HOST", "127.0.0.1")

# Which AI provider answers depends on which key you set:
#   GEMINI_API_KEY    -> Google Gemini (has a free tier)
#   ANTHROPIC_API_KEY -> Anthropic Claude
# If both are set, Gemini is used. If neither is, the browser falls back to
# its built-in offline answers.
if os.environ.get("GEMINI_API_KEY"):
    PROVIDER = "gemini"
elif os.environ.get("ANTHROPIC_API_KEY") or os.environ.get("ANTHROPIC_AUTH_TOKEN"):
    PROVIDER = "claude"
else:
    PROVIDER = None

# Which model answers. Override with the CAESIO_MODEL env variable.
DEFAULT_MODELS = {
    "gemini": "gemini-3.5-flash-lite",  # Google's fast, low-cost model
    "claude": "claude-opus-5-5",      # "claude-haiku-5-5" is much cheaper
}
MODEL = os.environ.get("CAESIO_MODEL") or DEFAULT_MODELS.get(PROVIDER, "")

# Limits that keep cost and abuse in check on a public site.
MAX_HISTORY = 20          # only the last 20 messages are sent to the AI
MAX_MESSAGE_CHARS = 2000  # longer visitor messages are rejected
MAX_REPLY_TOKENS = 2048   # hard cap on how long one reply can be

# --------------------------------------------------------------------------
# 2. The system prompt: who Caesio is and what it knows
# --------------------------------------------------------------------------
# The model knows nothing about Hirday. Everything it should know goes here,
# as plain text. To teach Caesio something new, edit this text (or the
# knowledge file it loads) and restart the server. No training needed.

KNOWLEDGE_FILE = Path(__file__).resolve().parent / "knowledge.md"

# <!-- ... --> blocks in knowledge.md are notes or hidden sections: drop them
KNOWLEDGE = re.sub(r"<!--.*?-->", "", KNOWLEDGE_FILE.read_text(encoding="utf-8"), flags=re.S)

SYSTEM_PROMPT = f"""You are Caesio, the AI guide on Hirday Kapil's portfolio website.
Visitors ask you about Hirday's skills, projects and experience.

How to answer:
- Answer only from the facts below. If something isn't covered, say you
  don't know and suggest the Contact page.
- Be friendly and speak about Hirday in the third person.
- Keep replies short and easy to scan, under about 80 words.
- Start with one short sentence that answers the question directly.
- When the answer has several items (skills, projects, roles, ...),
  follow that sentence with a bullet list: one item per line starting with
  "- ", and start each bullet with a **bold** label, for example:
  - **Frontend:** HTML, CSS, JavaScript
- Leave a blank line between the opening sentence and the list.
- For a greeting or a single fact, reply in one or two sentences, no list.
- Use only "- " bullets and **bold**. No headings, tables, or other markdown.

Facts about Hirday:
{KNOWLEDGE}
"""

# --------------------------------------------------------------------------
# 3. The AI client
# --------------------------------------------------------------------------
# Both clients read their key from the environment variable by themselves.
# Never paste a key into this file.

if PROVIDER == "gemini":
    # reads GEMINI_API_KEY; gives up on a stuck request after 30 seconds
    gemini_client = genai.Client(http_options=gemini_types.HttpOptions(timeout=30_000))
elif PROVIDER == "claude":
    claude_client = anthropic.Anthropic()  # reads ANTHROPIC_API_KEY

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)  # no public API docs pages


class ChatMessage(BaseModel):
    role: str      # "user" or "assistant"
    content: str


class ChatRequest(BaseModel):
    messages: list[ChatMessage]


def clean_history(messages: list[ChatMessage]) -> list[dict]:
    """Turn the browser's chat history into the shape the AI APIs expect.

    The rules: roles must alternate user/assistant and the first
    message must come from the user. The browser can break that (for
    example two questions in a row), so merge neighbours with the same role.
    """
    cleaned: list[dict] = []
    for msg in messages[-MAX_HISTORY:]:
        if msg.role not in ("user", "assistant") or not msg.content.strip():
            continue
        if cleaned and cleaned[-1]["role"] == msg.role:
            cleaned[-1]["content"] += "\n\n" + msg.content
        else:
            cleaned.append({"role": msg.role, "content": msg.content})
    while cleaned and cleaned[0]["role"] != "user":
        cleaned.pop(0)
    return cleaned


# --------------------------------------------------------------------------
# 4. The chat endpoint
# --------------------------------------------------------------------------

def print_gemini_models():
    """Print the chat models this API key can use, to help pick CAESIO_MODEL."""
    try:
        names = [
            m.name.removeprefix("models/")
            for m in gemini_client.models.list()
            if "generateContent" in (m.supported_actions or [])
        ]
        print("Models your key can use (set one with $env:CAESIO_MODEL):")
        for name in sorted(names):
            print(f"  {name}")
    except gemini_errors.APIError as error:
        print(f"Could not list models: {error.code} {error.message}")


def stream_gemini(messages: list[dict]):
    """Ask Gemini and yield the reply piece by piece."""
    # Gemini calls the assistant role "model" and wraps text in "parts".
    contents = [
        gemini_types.Content(
            role="model" if m["role"] == "assistant" else "user",
            parts=[gemini_types.Part(text=m["content"])],
        )
        for m in messages
    ]
    try:
        for chunk in gemini_client.models.generate_content_stream(
            model=MODEL,
            contents=contents,
            config=gemini_types.GenerateContentConfig(
                system_instruction=SYSTEM_PROMPT,
                max_output_tokens=MAX_REPLY_TOKENS,
            ),
        ):
            if chunk.text:
                yield chunk.text
    except Exception as error:  # timeouts and network errors
        if not isinstance(error, gemini_errors.APIError):
            print(f"Gemini request failed: {error!r}")
            yield "Caesio took too long to answer. Please try again."
            return
        print(f"Gemini API error {error.code}: {error.message}")
        if error.code == 404:
            print_gemini_models()
            yield f"Caesio isn't set up yet: the model \"{MODEL}\" isn't available. See the server window."
        elif error.code == 429:
            yield "Caesio is busy right now (free-tier limit reached). Please try again in a minute."
        elif error.code in (400, 401, 403) and "key" in str(error.message).lower():
            yield "Caesio isn't set up yet: the server's Gemini API key is not valid."
        else:
            yield "Something went wrong on Caesio's side. Please try again."


def stream_claude(messages: list[dict]):
    """Ask Claude and yield the reply piece by piece."""
    try:
        with claude_client.beta.messages.stream(
            model=MODEL,
            max_tokens=MAX_REPLY_TOKENS,
            system=SYSTEM_PROMPT,
            messages=messages,
            # "low" effort: quick, cheap answers, right for a chat widget.
            output_config={"effort": "low"},
            # If the model declines a request for safety reasons, the API
            # retries it on a fallback model inside the same call.
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
        ) as stream:
            for text in stream.text_stream:
                yield text
            final = stream.get_final_message()
            if final.stop_reason == "refusal":
                yield "Sorry, I can't help with that one. Try asking about Hirday's work."
    except anthropic.AuthenticationError:
        yield "Caesio isn't set up yet: the server has no valid API key."
    except anthropic.RateLimitError:
        yield "Caesio is busy right now. Please try again in a moment."
    except anthropic.APIConnectionError:
        yield "Caesio couldn't reach its AI service. Please try again."
    except anthropic.APIStatusError as error:
        print(f"Claude API error {error.status_code}: {error.message}")
        yield "Something went wrong on Caesio's side. Please try again."


@app.post("/api/chat")
def chat(request: ChatRequest):
    # No key configured: answer 503 so the browser falls back to its
    # built-in offline answers instead of showing an error.
    if PROVIDER is None:
        return JSONResponse({"error": "No API key configured."}, status_code=503)

    messages = clean_history(request.messages)
    if not messages or messages[-1]["role"] != "user":
        return JSONResponse({"error": "The last message must be a question."}, status_code=400)
    if len(messages[-1]["content"]) > MAX_MESSAGE_CHARS:
        return JSONResponse({"error": "That message is too long."}, status_code=400)

    stream = stream_gemini if PROVIDER == "gemini" else stream_claude
    return StreamingResponse(stream(messages), media_type="text/plain; charset=utf-8")


# --------------------------------------------------------------------------
# 5. Serve the website itself (must come after the /api routes)
# --------------------------------------------------------------------------
# On Vercel, files in public/ are served by Vercel's CDN, so the app only
# handles /api/chat there. Locally, the app serves public/ itself.

if not os.environ.get("VERCEL"):
    app.mount("/", StaticFiles(directory=SITE_DIR, html=True), name="site")


if __name__ == "__main__":
    if PROVIDER is None:
        print("Warning: no GEMINI_API_KEY or ANTHROPIC_API_KEY set, so Caesio will use its offline answers.")
    else:
        print(f"Caesio is answering with {PROVIDER} ({MODEL})")
    print(f"Caesio is running at http://localhost:{PORT}")
    uvicorn.run(app, host=HOST, port=PORT)
