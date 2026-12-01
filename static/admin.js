/**
 * Admin-Only Knowledge Base & Level CMS Controller.
 * Protects editing behind Prawin's Admin Passcode session and syncs edits directly into the RAG engine.
 */

export class AdminController {
  constructor({ onDataUpdated }) {
    this.onDataUpdated = onDataUpdated;
    this.dialog = document.getElementById("admin-dialog");
    this.loginView = document.getElementById("admin-login-view");
    this.cmsView = document.getElementById("admin-cms-view");
    this.lockIcon = document.getElementById("admin-lock-icon");
    this.adminBtn = document.getElementById("btn-admin");

    this.levelsCache = [];
    this.chunksCache = [];
    this.authenticated = false;

    this._setupDialogCloseBehavior();
    this._bindEvents();
    this.checkStatus();
  }

  _setupDialogCloseBehavior() {
    if (!this.dialog) return;
    this.dialog.addEventListener("close", () => {
      this.dialog.returnValue = "";
    });
    // Light-dismiss fallback for browsers without native closedby="any"
    if (!("closedBy" in HTMLDialogElement.prototype)) {
      let pressedOutside = false;
      const outside = (e) => {
        const r = this.dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      this.dialog.addEventListener("pointerdown", (e) => {
        pressedOutside = outside(e);
      });
      this.dialog.addEventListener("pointerup", (e) => {
        if (pressedOutside && outside(e)) this.dialog.close();
      });
    }
  }

  _bindEvents() {
    document.getElementById("btn-admin")?.addEventListener("click", () => this.open());
    document.getElementById("btn-rag-admin")?.addEventListener("click", () => this.open());

    document.getElementById("admin-login-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const passcode = document.getElementById("admin-passcode-input").value;
      const errEl = document.getElementById("admin-login-error");
      errEl.textContent = "";
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passcode }),
      });
      if (!res.ok) {
        errEl.textContent = "Incorrect admin passcode.";
        return;
      }
      document.getElementById("admin-passcode-input").value = "";
      this.setAuthenticated(true);
      await this.loadAdminData();
    });

    document.getElementById("btn-admin-logout")?.addEventListener("click", async () => {
      await fetch("/api/admin/logout", { method: "POST" });
      this.setAuthenticated(false);
    });

    // CMS Tabs
    document.querySelectorAll(".cms-tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        document.querySelectorAll(".cms-tab").forEach((t) => t.classList.remove("active"));
        tab.classList.add("active");
        const target = tab.getAttribute("data-tab");
        document.querySelectorAll(".cms-pane").forEach((p) => p.classList.add("hidden"));
        document.getElementById(`tab-${target}`)?.classList.remove("hidden");
      });
    });

    // Level Selector
    document.getElementById("cms-level-select")?.addEventListener("change", (e) => {
      this._populateLevelForm(Number(e.target.value));
    });

    // Save Level
    document.getElementById("cms-level-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const lvlNum = Number(document.getElementById("cms-level-select").value);
      const statusEl = document.getElementById("cms-level-status");
      statusEl.textContent = "Saving...";
      const skills = document
        .getElementById("cms-lvl-skills")
        .value.split(",")
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await fetch(`/api/admin/levels/${lvlNum}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          years: document.getElementById("cms-lvl-years").value,
          age_label: document.getElementById("cms-lvl-age").value,
          title: document.getElementById("cms-lvl-title").value,
          subtitle: document.getElementById("cms-lvl-sub").value,
          dialogue: document.getElementById("cms-lvl-dialogue").value,
          story: document.getElementById("cms-lvl-story").value,
          skills,
        }),
      });
      if (res.ok) {
        statusEl.textContent = "✓ Saved & Re-indexed!";
        await this.loadAdminData();
        await this.onDataUpdated?.();
      } else {
        statusEl.textContent = "Error saving level.";
      }
    });

    // Save / Add RAG Chunk
    document.getElementById("cms-chunk-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const chunkId = document.getElementById("cms-chunk-id").value.trim();
      const payload = {
        title: document.getElementById("cms-chunk-title").value,
        category: document.getElementById("cms-chunk-cat").value,
        content: document.getElementById("cms-chunk-content").value,
        tags: document.getElementById("cms-chunk-tags").value,
      };
      const statusEl = document.getElementById("cms-chunk-status");
      statusEl.textContent = "Indexing...";
      const url = chunkId ? `/api/admin/chunks/${encodeURIComponent(chunkId)}` : "/api/admin/chunks";
      const method = chunkId ? "PUT" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        this._resetChunkForm();
        statusEl.textContent = "✓ RAG Index Updated!";
        await this.loadAdminData();
        await this.onDataUpdated?.();
      } else {
        statusEl.textContent = "Error saving chunk.";
      }
    });

    document.getElementById("cms-chunk-cancel")?.addEventListener("click", () => this._resetChunkForm());

    // Passcode Change
    document.getElementById("cms-passcode-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const statusEl = document.getElementById("cms-pass-status");
      statusEl.textContent = "Updating...";
      const res = await fetch("/api/admin/passcode", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          current_passcode: document.getElementById("cms-cur-pass").value,
          new_passcode: document.getElementById("cms-new-pass").value,
        }),
      });
      if (res.ok) {
        document.getElementById("cms-cur-pass").value = "";
        document.getElementById("cms-new-pass").value = "";
        statusEl.textContent = "✓ Passcode Updated!";
      } else {
        const err = await res.json().catch(() => ({}));
        statusEl.textContent = err.detail || "Failed to update passcode.";
      }
    });
  }

  async checkStatus() {
    try {
      const res = await fetch("/api/admin/status");
      const data = await res.json();
      this.setAuthenticated(Boolean(data.authenticated));
    } catch {
      this.setAuthenticated(false);
    }
  }

  setAuthenticated(flag) {
    this.authenticated = flag;
    if (this.lockIcon) this.lockIcon.textContent = flag ? "🔓" : "🔒";
    this.adminBtn?.classList.toggle("unlocked", flag);
    this.loginView?.classList.toggle("hidden", flag);
    this.cmsView?.classList.toggle("hidden", !flag);
  }

  async open() {
    await this.checkStatus();
    if (this.authenticated) {
      await this.loadAdminData();
    }
    this.dialog?.showModal();
  }

  async loadAdminData() {
    const res = await fetch("/api/admin/data");
    if (!res.ok) {
      this.setAuthenticated(false);
      return;
    }
    const data = await res.json();
    this.levelsCache = data.levels || [];
    this.chunksCache = data.chunks || [];

    const selectEl = document.getElementById("cms-level-select");
    if (selectEl) {
      const prev = selectEl.value;
      selectEl.replaceChildren();
      for (const lvl of this.levelsCache) {
        const opt = document.createElement("option");
        opt.value = String(lvl.level_num);
        opt.textContent = `Level ${lvl.level_num}: ${lvl.title} (${lvl.years})`;
        selectEl.appendChild(opt);
      }
      selectEl.value = prev || String(this.levelsCache[0]?.level_num || 1);
      this._populateLevelForm(Number(selectEl.value));
    }
    this._renderChunkRows();
  }

  _populateLevelForm(levelNum) {
    const lvl = this.levelsCache.find((l) => l.level_num === levelNum);
    if (!lvl) return;
    document.getElementById("cms-lvl-years").value = lvl.years;
    document.getElementById("cms-lvl-age").value = lvl.age_label;
    document.getElementById("cms-lvl-title").value = lvl.title;
    document.getElementById("cms-lvl-sub").value = lvl.subtitle;
    document.getElementById("cms-lvl-dialogue").value = lvl.dialogue;
    document.getElementById("cms-lvl-story").value = lvl.story;
    document.getElementById("cms-lvl-skills").value = (lvl.skills || []).join(", ");
    document.getElementById("cms-level-status").textContent = "";
  }

  _renderChunkRows() {
    const list = document.getElementById("cms-chunk-list");
    if (!list) return;
    list.replaceChildren();
    for (const c of this.chunksCache) {
      const row = document.createElement("div");
      row.className = "cms-chunk-row";

      const info = document.createElement("div");
      const title = document.createElement("strong");
      title.textContent = `${c.title} [${c.category}]`;
      const desc = document.createElement("p");
      desc.textContent = c.content.slice(0, 110) + (c.content.length > 110 ? "..." : "");
      info.appendChild(title);
      info.appendChild(desc);

      const actions = document.createElement("div");
      actions.className = "cms-chunk-actions";

      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "mini-chip";
      editBtn.textContent = "Edit";
      editBtn.addEventListener("click", () => this._loadChunkIntoForm(c));
      actions.appendChild(editBtn);

      if (!c.is_level_synced) {
        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "mini-chip";
        delBtn.textContent = "Delete";
        delBtn.addEventListener("click", async () => {
          await fetch(`/api/admin/chunks/${encodeURIComponent(c.id)}`, { method: "DELETE" });
          await this.loadAdminData();
          await this.onDataUpdated?.();
        });
        actions.appendChild(delBtn);
      }

      row.appendChild(info);
      row.appendChild(actions);
      list.appendChild(row);
    }
  }

  _loadChunkIntoForm(chunk) {
    document.getElementById("cms-chunk-id").value = chunk.id;
    document.getElementById("cms-chunk-title").value = chunk.title;
    document.getElementById("cms-chunk-cat").value = chunk.category;
    document.getElementById("cms-chunk-content").value = chunk.content;
    document.getElementById("cms-chunk-tags").value = chunk.tags || "";
    document.getElementById("cms-chunk-submit").textContent = "Update & Re-Index";
    document.getElementById("cms-chunk-cancel").classList.remove("hidden");
  }

  _resetChunkForm() {
    document.getElementById("cms-chunk-id").value = "";
    document.getElementById("cms-chunk-title").value = "";
    document.getElementById("cms-chunk-cat").value = "";
    document.getElementById("cms-chunk-content").value = "";
    document.getElementById("cms-chunk-tags").value = "";
    document.getElementById("cms-chunk-submit").textContent = "Add & Index Chunk";
    document.getElementById("cms-chunk-cancel").classList.add("hidden");
  }
}
