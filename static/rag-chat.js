/**
 * Level 8 RAG Chatbot + Hero Mini-Bot Controller.
 * Renders grounded responses safely with DOM nodes + clickable URLs/emails/phones + RAG source citations.
 */

const URL_REGEX = /(https?:\/\/[^\s<)]+|mailto:[^\s<)]+|prawinsk2005@gmail\.com|\+91[\s-]?\d{10})/gi;

function appendFormattedText(container, text) {
  const paragraphs = String(text || "").split(/\n\n+/);
  for (const para of paragraphs) {
    const p = document.createElement("p");
    // Handle **bold** segments and clickable links safely via DOM nodes
    const boldParts = para.split(/(\*\*[^*]+\*\*)/g);
    for (const part of boldParts) {
      if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
        const strong = document.createElement("strong");
        strong.textContent = part.slice(2, -2);
        p.appendChild(strong);
      } else {
        appendLinkified(p, part);
      }
    }
    container.appendChild(p);
  }
}

function appendLinkified(parent, text) {
  let lastIdx = 0;
  URL_REGEX.lastIndex = 0;
  let match;
  while ((match = URL_REGEX.exec(text)) !== null) {
    if (match.index > lastIdx) {
      parent.appendChild(document.createTextNode(text.slice(lastIdx, match.index)));
    }
    const raw = match[0];
    const clean = raw.replace(/[.,;]+$/, "");
    const trailing = raw.slice(clean.length);
    const a = document.createElement("a");
    if (clean === "prawinsk2005@gmail.com") {
      a.href = `mailto:${clean}`;
    } else if (clean.startsWith("+91")) {
      a.href = `tel:${clean.replace(/[\s-]/g, "")}`;
    } else {
      a.href = clean;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
    }
    a.textContent = clean;
    parent.appendChild(a);
    if (trailing) {
      parent.appendChild(document.createTextNode(trailing));
    }
    lastIdx = match.index + raw.length;
  }
  if (lastIdx < text.length) {
    parent.appendChild(document.createTextNode(text.slice(lastIdx)));
  }
}

export class RagChatController {
  constructor() {
    this.messagesEl = document.getElementById("rag-chat-messages");
    this.formEl = document.getElementById("rag-chat-form");
    this.inputEl = document.getElementById("rag-chat-input");
    this.chunkListEl = document.getElementById("rag-chunk-list");
    this.chunkCountEl = document.getElementById("rag-chunk-count");
    this.modePillEl = document.getElementById("rag-mode-pill");
    this.heroStreamEl = document.getElementById("hero-chat-stream");
    this.heroFormEl = document.getElementById("hero-mini-ask");
    this.heroInputEl = document.getElementById("hero-ask-input");

    this._bindEvents();
  }

  _bindEvents() {
    this.formEl?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const q = this.inputEl.value.trim();
      if (!q) return;
      this.inputEl.value = "";
      await this.ask(q);
    });

    this.heroFormEl?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const q = this.heroInputEl.value.trim();
      if (!q) return;
      this.heroInputEl.value = "";
      this._appendHeroMsg("user", q);
      const data = await this._queryBackend(q);
      this._appendHeroMsg("bot", data.answer);
      // Also mirror into Level 8 chat so history stays unified
      this._appendRagMsg("user", q);
      this._appendRagMsg("bot", data.answer, data.sources, data.mode);
    });

    document.querySelectorAll(".prompt-chip").forEach((btn) => {
      btn.addEventListener("click", () => {
        const q = btn.getAttribute("data-q");
        if (q) this.ask(q);
      });
    });
  }

  async refreshChunks() {
    try {
      const res = await fetch("/api/rag/chunks");
      const data = await res.json();
      if (this.chunkCountEl) {
        this.chunkCountEl.textContent = `${data.count} chunks`;
      }
      const heroPill = document.getElementById("hero-rag-pill");
      if (heroPill) {
        heroPill.textContent = `${data.count} CHUNKS INDEXED`;
      }
      if (this.chunkListEl) {
        this.chunkListEl.replaceChildren();
        for (const chunk of data.chunks) {
          const item = document.createElement("div");
          item.className = "chunk-item";
          const strong = document.createElement("strong");
          strong.textContent = chunk.title;
          const span = document.createElement("span");
          span.textContent = chunk.category + (chunk.is_level_synced ? " · LEVEL SYNC" : " · RESUME/CUSTOM");
          item.appendChild(strong);
          item.appendChild(span);
          this.chunkListEl.appendChild(item);
        }
      }
    } catch (err) {
      console.error("Failed to load RAG chunks:", err);
    }
  }

  async ask(question) {
    this._appendRagMsg("user", question);
    const thinkingNode = this._appendRagMsg("bot", "Retrieving relevant chunks from Prawin's 7 levels & resume...");
    const data = await this._queryBackend(question);
    thinkingNode.remove();
    this._appendRagMsg("bot", data.answer, data.sources, data.mode);
  }

  async _queryBackend(question) {
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: question }),
      });
      if (!res.ok) throw new Error("Chat request failed");
      return await res.json();
    } catch {
      return {
        answer: "Unable to reach the RAG backend right now. Please ensure the portfolio server is running.",
        sources: [],
        mode: "offline",
      };
    }
  }

  _appendHeroMsg(role, text) {
    if (!this.heroStreamEl) return;
    const wrap = document.createElement("div");
    wrap.className = role === "user" ? "user-mini-msg" : "bot-msg";
    if (role === "bot") {
      const av = document.createElement("div");
      av.className = "msg-avatar";
      av.textContent = "🤖";
      wrap.appendChild(av);
    }
    const bubble = document.createElement("div");
    bubble.className = "msg-bubble";
    const meta = document.createElement("div");
    meta.className = "msg-meta";
    meta.textContent = role === "user" ? "YOU" : "PRAWIN.RAG";
    bubble.appendChild(meta);
    appendFormattedText(bubble, text);
    wrap.appendChild(bubble);
    this.heroStreamEl.appendChild(wrap);
    this.heroStreamEl.scrollTop = this.heroStreamEl.scrollHeight;
  }

  _appendRagMsg(role, text, sources = [], mode = "local-rag") {
    const wrap = document.createElement("div");
    wrap.className = `chat-msg ${role}`;

    if (role === "bot") {
      const img = document.createElement("img");
      img.src = "/assets/prawin.jpg";
      img.alt = "Prawin";
      img.className = "chat-msg-photo";
      wrap.appendChild(img);
    } else {
      const av = document.createElement("div");
      av.className = "chat-msg-user-avatar";
      av.textContent = "YOU";
      wrap.appendChild(av);
    }

    const body = document.createElement("div");
    body.className = "chat-msg-body";

    const head = document.createElement("div");
    head.className = "chat-msg-head";
    const nameEl = document.createElement("strong");
    nameEl.textContent = role === "bot" ? "PRAWIN.RAG" : "VISITOR";
    const tagEl = document.createElement("span");
    tagEl.textContent =
      role === "bot"
        ? mode === "gemini-rag"
          ? "Gemini Grounded RAG"
          : `Grounded RAG (${sources.length} sources)`
        : "Query";
    head.appendChild(nameEl);
    head.appendChild(tagEl);
    body.appendChild(head);

    appendFormattedText(body, text);

    if (role === "bot" && Array.isArray(sources) && sources.length > 0) {
      if (this.modePillEl) {
        this.modePillEl.textContent = mode === "gemini-rag" ? "GEMINI + TF-IDF RAG" : "HYBRID TF-IDF RAG";
      }
      const srcWrap = document.createElement("div");
      srcWrap.className = "rag-sources";
      for (const s of sources) {
        const badge = document.createElement("span");
        badge.className = "source-badge";
        const pct = Math.round((s.score || 0.5) * 100);
        badge.textContent = `${s.category}: ${s.title.slice(0, 32)} (${pct}%)`;
        badge.title = s.snippet || s.content || "";
        srcWrap.appendChild(badge);
      }
      body.appendChild(srcWrap);
    }

    wrap.appendChild(body);
    this.messagesEl.appendChild(wrap);
    this.messagesEl.scrollTop = this.messagesEl.scrollHeight;
    return wrap;
  }
}
