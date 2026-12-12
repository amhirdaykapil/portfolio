# How Caesio's chatbot works

This guide explains how the Caesio chat on this portfolio talks to an LLM
(Google Gemini or Anthropic Claude), how to run it, and how to change it.

## 1. The big picture

```
 Browser (chat.html)                Your server (server/app.py)          Claude API
 ───────────────────                ───────────────────────────          ──────────
 visitor types a question
 js/caesio-chat.js sends   ──POST /api/chat──▶  adds the system prompt
 the whole conversation                         + API key, calls Claude ──▶  model writes
                                                                             the answer
 reply appears word by     ◀──streamed text──  passes text through    ◀──  streamed back
 word on screen
```

Three ideas carry the whole thing:

1. **An LLM API is a function.** You send it a list of messages, it sends
   back the next message. That's all a chatbot is.
2. **The model has no memory.** Every request must contain the whole
   conversation so far. That's why `caesio-chat.js` sends
   `chatState.messages` every time, not only the newest question.
3. **The API key is a secret.** Anyone can read your site's JavaScript, so
   the browser never calls Claude directly. It calls your server, and only
   the server holds the key.

## 2. What one request to Claude looks like

This is the heart of `server/app.py`, stripped down:

```python
import anthropic

client = anthropic.Anthropic()          # reads ANTHROPIC_API_KEY from the environment

with client.messages.stream(
    model="claude-opus-5-5",            # which model answers
    max_tokens=2048,                    # cap on reply length (and cost)
    system="You are Caesio ... Facts about Hirday: ...",   # instructions + knowledge
    messages=[                          # the conversation, oldest first
        {"role": "user", "content": "What are his skills?"},
        {"role": "assistant", "content": "He works with HTML, CSS ..."},
        {"role": "user", "content": "And which certificates?"},
    ],
) as stream:
    for text in stream.text_stream:     # pieces of the reply as they're written
        print(text, end="")
```

The parts:

| Part | What it does |
|---|---|
| `model` | Which Claude model answers. |
| `system` | The system prompt: who the bot is, how it should answer, and the facts it may use. The visitor never sees it. |
| `messages` | The chat history. Roles alternate `user` / `assistant` and the first one is `user`. |
| `max_tokens` | Upper limit on the reply's length. A token is about ¾ of a word. |
| `stream` | Returns the reply in pieces as it's generated, so the visitor sees it type out instead of waiting. |

The real server adds a few extras on top: `output_config={"effort": "low"}`
for quick, cheap answers, a safety fallback, error handling, and limits on
history length and message size.

### The same request with Gemini

Every LLM API has the same shape: model, instructions, history, a length
cap. Only the names change. Gemini calls the assistant role `model` and
wraps each message's text in `parts`:

```python
from google import genai
from google.genai import types

client = genai.Client()                  # reads GEMINI_API_KEY from the environment

for chunk in client.models.generate_content_stream(
    model="gemini-3.5-flash-lite",
    contents=[
        types.Content(role="user", parts=[types.Part(text="What are his skills?")]),
        types.Content(role="model", parts=[types.Part(text="He works with HTML, CSS ...")]),
        types.Content(role="user", parts=[types.Part(text="And which certificates?")]),
    ],
    config=types.GenerateContentConfig(
        system_instruction="You are Caesio ... Facts about Hirday: ...",
        max_output_tokens=2048,
    ),
):
    print(chunk.text, end="")
```

`server/app.py` has both versions: `stream_gemini` and `stream_claude`.
It picks one based on which key you set.

## 3. How Caesio "knows" about Hirday

Nothing is trained. The facts live in [server/knowledge.md](server/knowledge.md),
and the server pastes that file into the system prompt on every request.
The prompt also tells the model to answer **only** from those facts, which
stops it from making things up.

To teach Caesio something new: edit `server/knowledge.md`, restart the
server, done. Replace the "More projects are coming soon" line with your
real projects as you build them.

This works well while the facts fit in a page or two. Retrieval (RAG) only
becomes worth it when you have far more text than that.

## 4. Run it on your computer

1. **Get an API key.** Either one works:
   - **Gemini (free tier):** create a key in Google AI Studio.
   - **Claude:** sign in at https://platform.claude.com, add billing, and
     create a key under API Keys.

   Treat the key like a password.
2. **Install the Python packages** (one time):

   ```powershell
   pip install -r requirements.txt
   ```

3. **Give the server your key.** Set it for the current PowerShell window
   only. Type your own key in place of the placeholder:

   ```powershell
   $env:GEMINI_API_KEY = "paste-your-key-here"
   ```

   For Claude, set `$env:ANTHROPIC_API_KEY` instead. If both are set, the
   server uses Gemini. The variable only lasts until you close that window,
   so set it again each time (or use your system's environment-variable
   settings to keep it).

4. **Start the server:**

   ```powershell
   python server/app.py
   ```

5. Open http://localhost:8765 and ask Caesio something.

Without a key the site still works: the server answers `503`, and the chat
falls back to the built-in canned answers in `public/js/caesio-chat.js`
(`generateMockResponse`). The same fallback kicks in on static hosting
such as GitHub Pages, where there is no server.

Never commit your key, and never put it in any file under `public/`.

## 5. Things to try (and where)

| Change | Where |
|---|---|
| Caesio's personality or answer length | `SYSTEM_PROMPT` in `server/app.py` |
| What Caesio knows | `server/knowledge.md` |
| A different model | set `$env:CAESIO_MODEL` before starting the server, e.g. `"gemini-3.1-flash-lite"` or `"claude-haiku-5-5"` |
| Longest allowed reply | `MAX_REPLY_TOKENS` in `server/app.py` |
| How much history is sent | `MAX_HISTORY` in `server/app.py` |
| How the reply is shown | `triggerAiResponse` in `public/js/caesio-chat.js` |

**Cost:** Gemini's free tier costs nothing but has per-minute and per-day
request limits; when you hit them, Caesio says it's busy. On paid plans
you pay per token, for both what you send (system prompt +
history) and what comes back. Prices per million tokens, input / output:
Claude Opus 5.5 $4 / $20, Claude Haiku 5.5 $0.10 / $0.50. A Caesio
exchange is roughly 1,500 tokens in and 150 out. That's under a cent on
Opus 5.5 and a tiny fraction of that on Haiku 5.5. Set a monthly spend
limit in the Claude Console so a busy day can't surprise you.

## 6. Putting it online

The static site can live anywhere, but `/api/chat` needs a host that runs
Python, such as Render, Railway or Fly.io:

1. Deploy the whole folder with the start command `python server/app.py`
   and set `HOST=0.0.0.0`; most hosts set `PORT` for you.
2. Add `GEMINI_API_KEY` (or `ANTHROPIC_API_KEY`) in the host's environment-variable or secrets
   settings, never in the code.
3. Before you share the link, add rate limiting (for example, a few
   requests per minute per visitor) so nobody can run up your bill.
