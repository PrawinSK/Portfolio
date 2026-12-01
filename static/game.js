/**
 * Main Game Loop, Scroll-Driven Level Engine, Sound Synthesizer, and Chatbot Integration.
 */
import { drawPrawinSprite, drawWorldScene } from "/static/sprites.js";
import { RagChatController } from "/static/rag-chat.js";
import { AdminController } from "/static/admin.js";

class ChiptuneAudio {
  constructor() {
    this.enabled = false;
    this.ctx = null;
  }

  toggle() {
    this.enabled = !this.enabled;
    if (this.enabled && !this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.enabled && this.ctx?.state === "suspended") {
      this.ctx.resume();
    }
    return this.enabled;
  }

  beep(freq = 520, duration = 0.08, type = "square") {
    if (!this.enabled || !this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
    gain.gain.setValueAtTime(0.05, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start();
    osc.stop(this.ctx.currentTime + duration);
  }

  levelUp() {
    if (!this.enabled) return;
    this.beep(440, 0.07);
    setTimeout(() => this.beep(587, 0.07), 70);
    setTimeout(() => this.beep(880, 0.14), 140);
  }
}

const state = {
  portfolio: null,
  levels: [],
  currentLevelIdx: 0,
  progressInLevel: 0,
  lastRenderedLevelNum: -1,
  walkPhase: 0,
  isWalking: false,
  walkTimeout: null,
  tick: 0,
  questStates: {},
  totalSkillsCount: 0,
};

const sfx = new ChiptuneAudio();
const ragChat = new RagChatController();
const adminCtrl = new AdminController({
  onDataUpdated: async () => {
    await loadPortfolio();
    await ragChat.refreshChunks();
  },
});

const heroCanvas = document.getElementById("hero-sprite-canvas");
const dockCanvas = document.getElementById("dock-sprite-canvas");
const worldCanvas = document.getElementById("world-canvas");
const storyDialog = document.getElementById("story-dialog");

async function loadPortfolio() {
  const res = await fetch("/api/portfolio");
  const data = await res.json();
  state.portfolio = data;
  state.levels = data.levels || [];
  state.totalSkillsCount = data.total_skills || 0;
  state.lastRenderedLevelNum = -1;
  syncUI();
}

function setupScrollProgressFallback() {
  const bar = document.getElementById("scroll-progress");
  if (!bar) return;
  if (!CSS.supports("animation-timeline", "scroll()")) {
    const updateBar = () => {
      const scrollable = document.documentElement.scrollHeight - window.innerHeight;
      const pct = scrollable > 0 ? Math.min(1, Math.max(0, window.scrollY / scrollable)) : 0;
      bar.style.transform = `scaleX(${pct})`;
    };
    window.addEventListener("scroll", updateBar, { passive: true });
    updateBar();
  }
}

function setupStoryDialogFallback() {
  if (!storyDialog) return;
  storyDialog.addEventListener("close", () => {
    storyDialog.returnValue = "";
  });
  if (!("closedBy" in HTMLDialogElement.prototype)) {
    let pressedOutside = false;
    const outside = (e) => {
      const r = storyDialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    storyDialog.addEventListener("pointerdown", (e) => { pressedOutside = outside(e); });
    storyDialog.addEventListener("pointerup", (e) => {
      if (pressedOutside && outside(e)) storyDialog.close();
    });
  }
}

function computeScrollState() {
  const questEl = document.getElementById("quest-world");
  const ragEl = document.getElementById("level-8-rag");
  if (!questEl || !state.levels.length) return;

  const rect = questEl.getBoundingClientRect();
  const ragRect = ragEl?.getBoundingClientRect();
  const vh = window.innerHeight;

  // Determine section for HUD highlighting
  const inHero = rect.top > vh * 0.45;
  const inRag = ragRect && ragRect.top < vh * 0.45;

  const totalScrollable = Math.max(1, questEl.offsetHeight - vh);
  const scrolledIntoQuest = Math.min(totalScrollable, Math.max(0, -rect.top));
  const normalized = scrolledIntoQuest / totalScrollable;

  const count = state.levels.length;
  const exact = normalized * count;
  const idx = Math.min(count - 1, Math.max(0, Math.floor(exact)));
  const inLvl = Math.min(0.99, Math.max(0, exact - idx));

  const prevIdx = state.currentLevelIdx;
  state.currentLevelIdx = idx;
  state.progressInLevel = inLvl;

  // Active nav button state
  document.querySelectorAll(".lvl-btn").forEach((b) => b.classList.remove("active"));
  if (inHero) {
    document.querySelector('.lvl-btn[data-target="hero"]')?.classList.add("active");
    document.getElementById("hud-level-tag").textContent = "BOOT";
    document.getElementById("hud-years").textContent = "2022–2027";
  } else if (inRag) {
    document.querySelector('.lvl-btn[data-target="level-8-rag"]')?.classList.add("active");
    document.getElementById("hud-level-tag").textContent = "LVL 08 · RAG";
    document.getElementById("hud-years").textContent = "ASK PRAWIN";
  } else {
    const lvlNum = state.levels[idx].level_num;
    document.querySelector(`.lvl-btn[data-level="${lvlNum}"]`)?.classList.add("active");
    if (prevIdx !== idx) {
      sfx.levelUp();
    }
  }

  syncUI(inHero, inRag);
}

function syncUI(inHero = false, inRag = false) {
  const lvl = state.levels[state.currentLevelIdx];
  if (!lvl) return;

  if (!inHero && !inRag) {
    document.getElementById("hud-level-tag").textContent = `LVL 0${lvl.level_num}`;
    document.getElementById("hud-years").textContent = lvl.years;
  }

  // Hearts (restore to 3 if Level 6 quest cleared)
  const effectiveHearts = state.questStates[lvl.level_num] ? 3 : lvl.hearts;
  const heartsEl = document.getElementById("hud-hearts");
  if (heartsEl) {
    heartsEl.replaceChildren();
    for (let i = 0; i < 3; i++) {
      const sp = document.createElement("span");
      sp.className = `heart ${i < effectiveHearts ? "full" : "empty"}`;
      sp.textContent = "♥";
      heartsEl.appendChild(sp);
    }
  }

  // Unlocked skills up to current level
  const unlocked = [];
  const seen = new Set();
  for (let i = 0; i <= state.currentLevelIdx; i++) {
    for (const sk of state.levels[i].skills || []) {
      if (!seen.has(sk)) {
        seen.add(sk);
        unlocked.push(sk);
      }
    }
  }
  const skillCountEl = document.getElementById("hud-skill-count");
  if (skillCountEl) {
    skillCountEl.textContent = `${unlocked.length} / ${state.totalSkillsCount}`;
  }

  if (state.lastRenderedLevelNum === lvl.level_num) {
    updateQuestButtonUI(lvl);
    return;
  }
  state.lastRenderedLevelNum = lvl.level_num;

  document.getElementById("stage-age").textContent = `${lvl.age_label} · ${lvl.years}`;
  document.getElementById("stage-title").textContent = `Level ${lvl.level_num}: ${lvl.title}`;
  document.getElementById("stage-sub").textContent = lvl.subtitle;
  document.getElementById("dock-mood").textContent = lvl.mood.toUpperCase();
  document.getElementById("dock-dialogue").textContent = lvl.dialogue;

  // Stage links
  const linksEl = document.getElementById("stage-links");
  if (linksEl) {
    linksEl.replaceChildren();
    for (const lnk of lvl.links || []) {
      const a = document.createElement("a");
      a.href = lnk.url;
      if (!lnk.url.startsWith("mailto:") && !lnk.url.startsWith("tel:")) {
        a.target = "_blank";
        a.rel = "noopener noreferrer";
      }
      a.textContent = lnk.label;
      linksEl.appendChild(a);
    }
  }

  // Inventory hotbar
  const invEl = document.getElementById("inventory-items");
  if (invEl) {
    invEl.replaceChildren();
    for (const sk of unlocked) {
      const pill = document.createElement("span");
      pill.className = "inv-pill";
      pill.textContent = sk;
      invEl.appendChild(pill);
    }
  }

  updateQuestButtonUI(lvl);
}

function updateQuestButtonUI(lvl) {
  const btn = document.getElementById("btn-quest-action");
  const label = document.getElementById("quest-btn-label");
  if (!btn || !label) return;
  const done = Boolean(state.questStates[lvl.level_num]);
  btn.classList.toggle("completed", done);
  label.textContent = done ? lvl.quest_done : lvl.quest_prompt;
}

function triggerCurrentQuest() {
  const lvl = state.levels[state.currentLevelIdx];
  if (!lvl) return;
  state.questStates[lvl.level_num] = true;
  sfx.levelUp();
  updateQuestButtonUI(lvl);
  syncUI();
  if (lvl.level_num === 7) {
    setTimeout(() => {
      document.getElementById("level-8-rag")?.scrollIntoView({ behavior: "smooth" });
    }, 550);
  }
}

function jumpToLevel(lvlNum) {
  const questEl = document.getElementById("quest-world");
  if (!questEl || !state.levels.length) return;
  const idx = state.levels.findIndex((l) => l.level_num === lvlNum);
  if (idx < 0) return;

  const totalScrollable = Math.max(1, questEl.offsetHeight - window.innerHeight);
  const targetRatio = (idx + 0.35) / state.levels.length;
  const top = questEl.offsetTop + totalScrollable * targetRatio;
  window.scrollTo({ top, behavior: "smooth" });
}

function markWalking() {
  state.isWalking = true;
  state.walkPhase += 0.35;
  clearTimeout(state.walkTimeout);
  state.walkTimeout = setTimeout(() => {
    state.isWalking = false;
  }, 180);
}

function bindControls() {
  window.addEventListener(
    "scroll",
    () => {
      markWalking();
      computeScrollState();
    },
    { passive: true }
  );

  // Keyboard navigation (← / → / A / D / F) when not typing
  window.addEventListener("keydown", (e) => {
    const tag = document.activeElement?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

    if (e.key === "ArrowRight" || e.key.toLowerCase() === "d") {
      e.preventDefault();
      markWalking();
      window.scrollBy({ top: 140, behavior: "auto" });
    } else if (e.key === "ArrowLeft" || e.key.toLowerCase() === "a") {
      e.preventDefault();
      markWalking();
      window.scrollBy({ top: -140, behavior: "auto" });
    } else if (e.key.toLowerCase() === "f") {
      triggerCurrentQuest();
    }
  });

  // HUD Level Buttons
  document.querySelectorAll(".lvl-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.getAttribute("data-target");
      const lvl = btn.getAttribute("data-level");
      if (target) {
        document.getElementById(target)?.scrollIntoView({ behavior: "smooth" });
      } else if (lvl) {
        jumpToLevel(Number(lvl));
      }
    });
  });

  document.getElementById("btn-start-quest")?.addEventListener("click", () => jumpToLevel(1));
  document.getElementById("btn-jump-rag")?.addEventListener("click", () => {
    document.getElementById("level-8-rag")?.scrollIntoView({ behavior: "smooth" });
  });
  document.getElementById("btn-quest-action")?.addEventListener("click", triggerCurrentQuest);

  document.getElementById("btn-next-level")?.addEventListener("click", () => {
    const cur = state.levels[state.currentLevelIdx]?.level_num || 1;
    if (cur < 7) {
      jumpToLevel(cur + 1);
    } else {
      document.getElementById("level-8-rag")?.scrollIntoView({ behavior: "smooth" });
    }
  });

  document.getElementById("btn-read-full-story")?.addEventListener("click", () => {
    const lvl = state.levels[state.currentLevelIdx];
    if (!lvl || !storyDialog) return;
    document.getElementById("story-dialog-title").textContent = `Level ${lvl.level_num} (${lvl.years}): ${lvl.title}`;
    const body = document.getElementById("story-dialog-body");
    body.replaceChildren();
    const p = document.createElement("p");
    p.textContent = lvl.story;
    const skillsP = document.createElement("p");
    skillsP.className = "muted";
    skillsP.textContent = `Skills: ${(lvl.skills || []).join(" · ")}`;
    body.appendChild(p);
    body.appendChild(skillsP);
    storyDialog.showModal();
  });

  document.getElementById("btn-ask-about-level")?.addEventListener("click", async () => {
    const lvl = state.levels[state.currentLevelIdx];
    if (!lvl) return;
    document.getElementById("level-8-rag")?.scrollIntoView({ behavior: "smooth" });
    await ragChat.ask(`Tell me in detail about Level ${lvl.level_num}: ${lvl.title}`);
  });

  // CRT & Sound Toggles
  const crtBtn = document.getElementById("btn-crt");
  crtBtn?.addEventListener("click", () => {
    const next = !document.body.classList.contains("crt-active");
    document.body.classList.toggle("crt-active", next);
    crtBtn.setAttribute("aria-pressed", String(next));
  });

  const sndBtn = document.getElementById("btn-sound");
  sndBtn?.addEventListener("click", () => {
    const on = sfx.toggle();
    sndBtn.setAttribute("aria-pressed", String(on));
    if (on) sfx.beep(660, 0.08);
  });
}

function renderLoop() {
  state.tick += 1;

  // Hero Miniature Preview (in Prawin's signature striped shirt)
  if (heroCanvas) {
    const hctx = heroCanvas.getContext("2d");
    hctx.imageSmoothingEnabled = false;
    hctx.clearRect(0, 0, heroCanvas.width, heroCanvas.height);
    drawPrawinSprite(hctx, 20, 12, 4.0, {
      outfit: "striped_hero",
      mood: "proud",
      isWalking: false,
      tick: state.tick,
    });
  }

  // Dock Mini Avatar synced with current level's outfit
  if (dockCanvas && state.levels.length) {
    const dctx = dockCanvas.getContext("2d");
    dctx.imageSmoothingEnabled = false;
    dctx.clearRect(0, 0, dockCanvas.width, dockCanvas.height);
    const lvl = state.levels[state.currentLevelIdx];
    drawPrawinSprite(dctx, 6, 2, 1.8, {
      outfit: lvl.outfit,
      mood: lvl.mood,
      isWalking: state.isWalking,
      walkPhase: state.walkPhase,
      tick: state.tick,
    });
  }

  // Main World Stage
  if (worldCanvas && state.levels.length) {
    const rect = worldCanvas.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0 && (worldCanvas.width !== Math.round(rect.width) || worldCanvas.height !== Math.round(rect.height))) {
      worldCanvas.width = Math.round(rect.width);
      worldCanvas.height = Math.round(rect.height);
    }
    const wctx = worldCanvas.getContext("2d");
    wctx.imageSmoothingEnabled = false;
    drawWorldScene(wctx, worldCanvas.width, worldCanvas.height, state);
  }

  requestAnimationFrame(renderLoop);
}

async function init() {
  setupScrollProgressFallback();
  setupStoryDialogFallback();
  bindControls();
  await loadPortfolio();
  await ragChat.refreshChunks();
  computeScrollState();
  requestAnimationFrame(renderLoop);
}

init();
