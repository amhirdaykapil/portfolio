/**
 * ==========================================================================
 * CAESIO CHAT STATE MANAGER (caesio-chat.js)
 * ==========================================================================
 * Single Source of Truth for Caesio conversation history.
 * Manages localStorage persistence, unified state (chatState.messages),
 * message rendering, typing indicators, welcome screen, and mock AI responses.
 */

const CaesioChat = (() => {
    const STORAGE_KEY = "caesio-chat-history";
    // Endpoint served by server/app.py (same origin as the site)
    const API_URL = "/api/chat";

    // Single source of truth
    const chatState = {
        messages: []
    };

    let isGenerating = false;
    let isInitialized = false;
    // Bumped by clearChat so replies/timers from a cleared conversation are discarded
    let sessionToken = 0;

    /**
     * Load messages from localStorage once.
     * @returns {Array<{id: string, role: "user"|"assistant", content: string, timestamp: number}>}
     */
    function loadMessages() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (!raw) return [];
            const parsed = JSON.parse(raw);
            return Array.isArray(parsed) ? parsed : [];
        } catch (error) {
            console.error("Failed to load Caesio chat history:", error);
            return [];
        }
    }

    /**
     * Persist current chatState.messages to localStorage.
     */
    function saveMessages() {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(chatState.messages));
        } catch (error) {
            console.error("Failed to save Caesio chat history:", error);
        }
    }

    /**
     * Get the chat container element on chat.html
     * @returns {HTMLElement|null}
     */
    function getContainer() {
        return document.getElementById("chat-messages") || document.getElementById("chat-stream");
    }

    /**
     * Build the centered Caesio welcome state DOM element.
     * @returns {HTMLElement}
     */
    function createWelcomeElement() {
        const welcome = document.createElement("div");
        welcome.className = "chat-welcome";
        welcome.id = "chat-welcome";
        welcome.innerHTML = `
            <div class="caesio-mark" aria-hidden="true">✦</div>
            <h1>Caesio</h1>
            <p>Your guide to Hirday's portfolio. Ask me anything about his work and ideas.</p>
            <div class="chat-welcome__chips">
                <button class="chat-chip" type="button" data-prompt="What are Hirday's core skills?">
                    <span class="chip-title">What are his core skills?</span>
                    <span class="chip-desc">Frontend, Python, AI systems</span>
                </button>
                <button class="chat-chip" type="button" data-prompt="Tell me about Hirday's projects">
                    <span class="chip-title">Tell me about his projects</span>
                    <span class="chip-desc">Caesio AI & the Packmate app</span>
                </button>
                <button class="chat-chip" type="button" data-prompt="What is Hirday's work experience?">
                    <span class="chip-title">What is his work experience?</span>
                    <span class="chip-desc">Product Development Intern</span>
                </button>
                <button class="chat-chip" type="button" data-prompt="What is he currently building?">
                    <span class="chip-title">What is he building now?</span>
                    <span class="chip-desc">AI agents & interactive products</span>
                </button>
            </div>
        `;

        welcome.querySelectorAll(".chat-chip").forEach((chip) => {
            chip.addEventListener("click", () => {
                const prompt = chip.dataset.prompt || chip.querySelector(".chip-title")?.textContent.trim();
                if (prompt) {
                    sendMessage(prompt);
                }
            });
        });

        return welcome;
    }

    /**
     * Append text with **bold** spans to an element.
     * Builds DOM nodes (never innerHTML), so model output can't inject HTML.
     * @param {HTMLElement} parent
     * @param {string} text
     */
    function appendInline(parent, text) {
        text.split(/(\*\*[^*]+\*\*)/g).forEach((part) => {
            if (!part) return;
            if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
                const strong = document.createElement("strong");
                strong.textContent = part.slice(2, -2);
                parent.appendChild(strong);
            } else {
                parent.appendChild(document.createTextNode(part));
            }
        });
    }

    /**
     * Render a reply's light markdown: paragraphs, "- " / "1. " lists, **bold**.
     * @param {HTMLElement} container
     * @param {string} text
     */
    function renderRichText(container, text) {
        container.innerHTML = "";
        let list = null;
        let paragraph = null;

        text.split("\n").forEach((rawLine) => {
            const line = rawLine.trim();
            const bullet = line.match(/^[-*•]\s+(.*)$/);
            const numbered = line.match(/^\d+[.)]\s+(.*)$/);

            if (!line) {
                list = null;
                paragraph = null;
                return;
            }

            if (bullet || numbered) {
                const tag = bullet ? "UL" : "OL";
                if (!list || list.tagName !== tag) {
                    list = document.createElement(tag);
                    container.appendChild(list);
                }
                paragraph = null;
                const li = document.createElement("li");
                appendInline(li, (bullet || numbered)[1]);
                list.appendChild(li);
                return;
            }

            list = null;
            if (paragraph) {
                paragraph.appendChild(document.createTextNode(" "));
            } else {
                paragraph = document.createElement("p");
                container.appendChild(paragraph);
            }
            appendInline(paragraph, line);
        });
    }

    /**
     * Build a single message DOM node (user bubble or assistant response).
     * @param {object} message
     * @returns {HTMLElement}
     */
    function createMessageElement(message) {
        const row = document.createElement("div");
        row.className = `chat-message ${message.role}`;
        row.dataset.id = message.id;

        if (message.role === "user") {
            const bubble = document.createElement("div");
            bubble.className = "chat-message__bubble";
            bubble.textContent = message.content;
            row.appendChild(bubble);
        } else {
            const avatar = document.createElement("div");
            avatar.className = "chat-message__avatar";
            avatar.setAttribute("aria-hidden", "true");
            avatar.innerHTML = `<span>✦</span>`;
            row.appendChild(avatar);

            const content = document.createElement("div");
            content.className = "chat-message__content";

            renderRichText(content, message.content);
            row.appendChild(content);
        }

        return row;
    }

    /**
     * Render the messages container based on chatState.messages.
     * If no messages exist -> render centered welcome state.
     * If messages exist -> render each message exactly once.
     */
    /**
     * Show the "Clear chat" toolbar only while there is a conversation.
     */
    function updateToolbar() {
        const toolbar = document.getElementById("chat-toolbar");
        if (toolbar) toolbar.hidden = chatState.messages.length === 0;
    }

    function renderMessages() {
        const container = getContainer();
        if (!container) return;
        updateToolbar();

        container.innerHTML = "";

        if (chatState.messages.length === 0) {
            const welcomeNode = createWelcomeElement();
            container.appendChild(welcomeNode);
            return;
        }

        chatState.messages.forEach((msg) => {
            const node = createMessageElement(msg);
            container.appendChild(node);
        });

        scrollToBottom();
    }

    /**
     * Append a single message element directly to the container.
     * @param {object} message
     */
    function appendMessageNode(message) {
        const container = getContainer();
        if (!container) return;

        // Ensure any existing welcome state is removed
        const welcome = container.querySelector(".chat-welcome");
        if (welcome) {
            welcome.remove();
        }

        const node = createMessageElement(message);
        container.appendChild(node);
        updateToolbar();
        scrollToBottom();
    }

    /**
     * Show minimal typing indicator before assistant response.
     */
    function showTypingIndicator() {
        const container = getContainer();
        if (!container) return;
        hideTypingIndicator();

        const typingRow = document.createElement("div");
        typingRow.id = "caesio-typing-indicator";
        typingRow.className = "chat-message assistant";
        typingRow.innerHTML = `
            <div class="chat-message__avatar" aria-hidden="true"><span>✦</span></div>
            <div class="chat-typing" aria-label="Caesio is typing">
                <span></span><span></span><span></span>
            </div>
        `;

        container.appendChild(typingRow);
        scrollToBottom();
    }

    /**
     * Remove typing indicator.
     */
    function hideTypingIndicator() {
        const container = getContainer();
        const indicator = container?.querySelector("#caesio-typing-indicator");
        if (indicator) {
            indicator.remove();
        }
    }

    /**
     * Smoothly scroll conversation to bottom.
     */
    function scrollToBottom() {
        setTimeout(() => {
            window.scrollTo({
                top: document.documentElement.scrollHeight,
                behavior: "smooth"
            });
        }, 30);
    }

    /**
     * Send a message and generate exactly ONE AI response.
     * Handles smooth welcome exit animation on the first message.
     * @param {string} rawText
     */
    function sendMessage(rawText) {
        const text = (rawText || "").trim();
        if (!text || isGenerating) return;
        // Lock immediately so a double-click during the welcome exit can't send twice
        isGenerating = true;
        const token = sessionToken;

        const container = getContainer();
        const welcome = container?.querySelector(".chat-welcome");

        // Clear user input field
        const inputEl = document.getElementById("chat-input");
        if (inputEl) {
            inputEl.value = "";
        }

        const userMsg = {
            id: `msg_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
            role: "user",
            content: text,
            timestamp: Date.now()
        };

        if (welcome) {
            // First message: Smoothly transition welcome screen out
            welcome.classList.add("chat-welcome--exiting");

            setTimeout(() => {
                if (token !== sessionToken) return;
                welcome.remove();

                // Add exactly ONE user message to state & render
                chatState.messages.push(userMsg);
                saveMessages();
                appendMessageNode(userMsg);

                // Show typing indicator and generate AI reply
                triggerAiResponse(text);
            }, 320);
        } else {
            // Subsequent messages: Compact flow
            chatState.messages.push(userMsg);
            saveMessages();
            appendMessageNode(userMsg);

            // Show typing indicator and generate AI reply
            triggerAiResponse(text);
        }
    }

    /**
     * Fill an assistant message node's text, one <p> per paragraph.
     * @param {HTMLElement} row
     * @param {string} text
     */
    function setAssistantText(row, text) {
        const content = row.querySelector(".chat-message__content");
        if (!content) return;
        renderRichText(content, text);
    }

    /**
     * Ask the server (and through it, Claude) for a reply.
     * The server streams the answer as plain text, so the reply grows on
     * screen as it arrives. If the server is unreachable or has no API key
     * (for example on static hosting), use the built-in offline answers.
     * @param {string} promptText
     */
    async function triggerAiResponse(promptText) {
        isGenerating = true;
        const token = sessionToken;

        showTypingIndicator();

        const assistantMsg = {
            id: `msg_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
            role: "assistant",
            content: "",
            timestamp: Date.now()
        };
        let row = null;

        try {
            const response = await fetch(API_URL, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                // Send the whole conversation: the model has no memory of
                // earlier turns unless we send them every time.
                body: JSON.stringify({
                    messages: chatState.messages.map(({ role, content }) => ({ role, content }))
                })
            });
            if (!response.ok || !response.body) throw new Error(`Server answered ${response.status}`);

            const reader = response.body.getReader();
            const decoder = new TextDecoder();
            while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                if (token !== sessionToken) return; // chat was cleared meanwhile
                assistantMsg.content += decoder.decode(value, { stream: true });
                if (!row && assistantMsg.content.trim()) {
                    hideTypingIndicator();
                    appendMessageNode(assistantMsg);
                    row = getContainer()?.querySelector(`[data-id="${assistantMsg.id}"]`);
                }
                if (row) {
                    setAssistantText(row, assistantMsg.content);
                    scrollToBottom();
                }
            }
        } catch (error) {
            console.warn("Caesio API unavailable, using offline answers:", error);
            if (token !== sessionToken) return;
            assistantMsg.content = "";
            row?.remove();
            row = null;
        }

        if (token !== sessionToken) return;
        hideTypingIndicator();

        if (!assistantMsg.content.trim()) {
            assistantMsg.content = generateMockResponse(promptText);
        }
        if (!row) appendMessageNode(assistantMsg);

        chatState.messages.push(assistantMsg);
        saveMessages();
        isGenerating = false;
    }

    /**
     * Clear all conversation history and return to welcome state.
     */
    function clearChat() {
        try {
            localStorage.removeItem(STORAGE_KEY);
        } catch (error) {
            console.error("Failed to clear chat storage:", error);
        }

        sessionToken++;
        chatState.messages = [];
        isGenerating = false;
        renderMessages();

        const inputEl = document.getElementById("chat-input");
        if (inputEl) {
            inputEl.focus();
        }
    }

    /**
     * Add a pending question from index.html hero input and persist.
     * @param {string} question
     */
    function addUserMessage(question) {
        const text = (question || "").trim();
        if (!text) return;

        const history = loadMessages();
        history.push({
            id: `msg_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
            role: "user",
            content: text,
            timestamp: Date.now()
        });

        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(history));
        } catch (e) {
            console.error(e);
        }
    }

    /**
     * Context-aware mock responses for Hirday's portfolio.
     * @param {string} prompt
     * @returns {string}
     */
    function generateMockResponse(prompt) {
        const lower = prompt.toLowerCase();
        const words = new Set(lower.match(/[a-z]+/g) || []);
        const has = (...keys) => keys.some((k) => words.has(k));

        if (lower.includes("skill") || lower.includes("stack") || lower.includes("tech") || lower.includes("language")) {
            return "Hirday's technical toolkit spans Modern Web Architecture (HTML5, Semantic CSS, Vanilla JavaScript, Responsive Design), Systems & Core Languages (Python, Java, C), and Applied AI (RAG pipelines, LLM interfaces, embeddings, and prompt orchestration). He focuses on crafting ultra-clean user interfaces and automated workflows.";
        }

        if (lower.includes("project") || lower.includes("built") || lower.includes("work") || lower.includes("portfolio")) {
            return "Hirday's projects include Caesio AI, the portfolio assistant you're talking to, and Packmate, a Flutter app for corrugated box plants that handles weight calculation, inventory, quotations, orders and client dues. See the Projects page for more!";
        }

        if (lower.includes("experience") || lower.includes("intern") || lower.includes("job") || lower.includes("role") || lower.includes("company")) {
            return "Hirday was a Product Development Intern at Billu Solutions from June to August 2026. He built Packmate, a Flutter app that helps corrugated box plants calculate product weights, manage inventory, create quotations and orders, and track clients and their dues.";
        }

        if (lower.includes("building") || has("now", "currently", "future") || lower.includes("explor")) {
            return "Right now, Hirday is exploring autonomous AI coding agents, fluid micro-interactions, generative UI patterns, and building robust full-stack software products.";
        }

        if (lower.includes("contact") || lower.includes("email") || lower.includes("reach") || lower.includes("hire") || lower.includes("connect")) {
            return "You can reach Hirday directly at amhirdaykapil@gmail.com or via the Contact page. He is always open to discussing new opportunities, collaborations, and engineering ideas!";
        }

        if (has("hello", "hi", "hey", "greetings")) {
            return "Hello! I'm Caesio, Hirday's portfolio AI assistant. Feel free to ask me anything about his projects, technical skills, or experience.";
        }

        return `Thanks for asking: "${prompt}". I'm Caesio, your guide to Hirday's portfolio. Feel free to ask about his core skills, projects, work experience, or what he is building now!`;
    }

    /**
     * Initialize chat controller.
     * Ensures event listeners and message rendering execute only once.
     */
    function init() {
        if (isInitialized) return;
        isInitialized = true;

        const container = getContainer();
        const chatForm = document.getElementById("chat-input-form");
        const chatInput = document.getElementById("chat-input");
        const chatBtnClear = document.getElementById("chat-btn-clear");

        // If on chat.html
        if (container) {
            // 1. Load messages from localStorage ONCE
            chatState.messages = loadMessages();

            // 2. Render messages ONCE
            renderMessages();

            // 3. Attach form submit listener ONCE
            chatForm?.addEventListener("submit", (e) => {
                e.preventDefault();
                const text = chatInput?.value;
                if (text) {
                    sendMessage(text);
                }
            });

            // 4. Attach Clear chat listener ONCE (asks first: deleting can't be undone)
            chatBtnClear?.addEventListener("click", () => {
                if (window.confirm("Delete this conversation? This can't be undone.")) {
                    clearChat();
                }
            });

            // 5. If redirected from index.html with a pending user message that hasn't received a reply yet
            if (chatState.messages.length > 0) {
                const lastMsg = chatState.messages[chatState.messages.length - 1];
                if (lastMsg && lastMsg.role === "user") {
                    triggerAiResponse(lastMsg.content);
                }
            }

            chatInput?.focus();
        }
    }

    // Auto-initialize when DOM is ready
    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init);
    } else {
        init();
    }

    return {
        chatState,
        init,
        renderMessages,
        sendMessage,
        clearChat,
        addUserMessage,
        generateMockResponse,
        getHistory: () => chatState.messages,
        addMessage: (role, content) => {
            const msg = {
                id: `msg_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
                role,
                content: String(content || "").trim(),
                timestamp: Date.now()
            };
            chatState.messages.push(msg);
            saveMessages();
            return msg;
        }
    };
})();
