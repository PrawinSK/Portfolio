/**
 * Pixel-art Miniature Prawin Sprite & 7-Level Side-Scroller World Renderer.
 * Modeled directly after S.K. Prawin's portrait: swept black hair, short beard & mustache,
 * warm medium-brown skin, and signature black-and-white vertical striped collared shirt.
 */

const PALETTE = {
  hair: "#15171e",
  hairShine: "#2a2f3d",
  skin: "#b97e58",
  skinShade: "#99603e",
  beard: "#1b181b",
  eye: "#101218",
  white: "#f3f6fc",
  black: "#111622",
  pants: "#1d263b",
  pantsShade: "#121826",
  shoes: "#0c0f18",
  cyan: "#38f2ff",
  emerald: "#34d399",
  amber: "#fbbf24",
  rose: "#fb7185",
};

function px(ctx, ox, oy, s, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(ox + x * s), Math.round(oy + y * s), Math.round(w * s), Math.round(h * s));
}

/**
 * Draw Miniature Prawin on a 20x28 pixel grid scaled by `s`.
 * Origin (ox, oy) is top-left of sprite box.
 */
export function drawPrawinSprite(ctx, ox, oy, s, opts = {}) {
  const {
    outfit = "striped_hero",
    walkPhase = 0,
    facing = 1,
    mood = "proud",
    isWalking = false,
    tick = 0,
  } = opts;

  ctx.save();
  if (facing < 0) {
    ctx.translate(ox + 20 * s, oy);
    ctx.scale(-1, 1);
    ox = 0;
    oy = 0;
  }

  const bob = isWalking ? Math.abs(Math.sin(walkPhase)) * -1.2 : Math.sin(tick * 0.06) * 0.4;
  const yOff = oy + bob * s;
  const legSwing = isWalking ? Math.sin(walkPhase) * 2 : 0;

  // Ground shadow
  ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
  ctx.beginPath();
  ctx.ellipse(ox + 10 * s, oy + 27.5 * s, 6.5 * s, 1.6 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  // Legs & Shoes
  px(ctx, ox, yOff, s, 6, 19 + legSwing * 0.4, 3.5, 7, PALETTE.pants);
  px(ctx, ox, yOff, s, 10.5, 19 - legSwing * 0.4, 3.5, 7, PALETTE.pantsShade);
  px(ctx, ox, yOff, s, 5.5, 25.5 + legSwing * 0.4, 4.5, 2, PALETTE.shoes);
  px(ctx, ox, yOff, s, 10.5, 25.5 - legSwing * 0.4, 4.5, 2, PALETTE.shoes);

  // Torso by Era Outfit
  if (outfit === "student") {
    // 12th CS Navy/Teal Hoodie + Backpack strap
    px(ctx, ox, yOff, s, 5, 11, 10, 8.5, "#1e3a5f");
    px(ctx, ox, yOff, s, 7, 11, 6, 8.5, "#2563eb");
    px(ctx, ox, yOff, s, 9.5, 12, 1, 5, PALETTE.cyan);
    // Backpack behind
    px(ctx, ox, yOff, s, 3, 11.5, 2.2, 6.5, "#0f172a");
  } else if (outfit === "freshman") {
    // College freshman blue shirt + backpack
    px(ctx, ox, yOff, s, 5, 11, 10, 8.5, "#2b4c7e");
    px(ctx, ox, yOff, s, 8.5, 11, 3, 2, PALETTE.white);
    px(ctx, ox, yOff, s, 3, 12, 2, 6, "#b45309");
  } else if (outfit === "intern") {
    // Icanio Smart-Casual + ID Lanyard
    px(ctx, ox, yOff, s, 5, 11, 10, 8.5, "#1e293b");
    px(ctx, ox, yOff, s, 8, 11, 4, 8.5, "#334155");
    px(ctx, ox, yOff, s, 9.5, 13, 1.4, 4, PALETTE.cyan);
    px(ctx, ox, yOff, s, 9, 16.5, 2.5, 2, PALETTE.white); // ID card
  } else if (outfit === "resilient") {
    // Dark weather coat + glowing resume badge
    px(ctx, ox, yOff, s, 4.8, 11, 10.4, 9, "#111827");
    px(ctx, ox, yOff, s, 6.5, 11, 7, 9, "#1f2937");
    px(ctx, ox, yOff, s, 11.5, 13, 2.5, 3, PALETTE.amber);
  } else {
    // Signature Black & White Vertical Striped Collared Shirt (from Prawin's photo!)
    px(ctx, ox, yOff, s, 5, 11, 10, 8.5, "#151924");
    // Crisp white vertical stripes
    px(ctx, ox, yOff, s, 5.8, 11.4, 0.9, 8.1, "#e2e8f0");
    px(ctx, ox, yOff, s, 8.0, 11.4, 0.9, 8.1, "#e2e8f0");
    px(ctx, ox, yOff, s, 10.2, 11.4, 0.9, 8.1, "#e2e8f0");
    px(ctx, ox, yOff, s, 12.4, 11.4, 0.9, 8.1, "#e2e8f0");
    px(ctx, ox, yOff, s, 14.1, 11.4, 0.7, 8.1, "#e2e8f0");
    // Collar + chest pockets
    px(ctx, ox, yOff, s, 7.5, 10.6, 5, 1.5, "#1f2536");
    px(ctx, ox, yOff, s, 5.6, 13.8, 2.6, 2.4, "#0f1420");
    px(ctx, ox, yOff, s, 11.8, 13.8, 2.6, 2.4, "#0f1420");
    if (outfit === "ambassador") {
      // Google Student Ambassador colorful lanyard
      px(ctx, ox, yOff, s, 9.2, 11, 1.6, 4.5, "#34d399");
      px(ctx, ox, yOff, s, 8.8, 15.2, 2.4, 2.2, "#fbbf24");
    }
  }

  // Arms
  const armSwing = isWalking ? Math.sin(walkPhase) * 1.4 : 0;
  const sleeveColor = outfit === "striped_hero" || outfit === "ambassador" ? "#1c2230" : "#1e293b";
  px(ctx, ox, yOff, s, 3, 11.5 - armSwing * 0.4, 2, 5.5, sleeveColor);
  px(ctx, ox, yOff, s, 15, 11.5 + armSwing * 0.4, 2, 5.5, sleeveColor);
  // Hands
  px(ctx, ox, yOff, s, 3, 16.5 - armSwing * 0.4, 2, 1.8, PALETTE.skin);
  px(ctx, ox, yOff, s, 15, 16.5 + armSwing * 0.4, 2, 1.8, PALETTE.skin);

  // Neck
  px(ctx, ox, yOff, s, 8.5, 9.5, 3, 1.8, PALETTE.skinShade);

  // Head
  px(ctx, ox, yOff, s, 5.5, 2.5, 9, 7.5, PALETTE.skin);
  px(ctx, ox, yOff, s, 12.8, 3.5, 1.7, 5.5, PALETTE.skinShade); // subtle cheek shading

  // Thick Swept Black Hair (matching portrait)
  px(ctx, ox, yOff, s, 5, 0.8, 10, 2.8, PALETTE.hair);
  px(ctx, ox, yOff, s, 4.8, 2.2, 1.4, 3.5, PALETTE.hair);
  px(ctx, ox, yOff, s, 13.8, 2.2, 1.4, 3.2, PALETTE.hair);
  px(ctx, ox, yOff, s, 6.5, 0.5, 6.5, 1.2, PALETTE.hairShine);

  // Eyebrows & Eyes
  px(ctx, ox, yOff, s, 6.6, 4.3, 2.2, 0.7, PALETTE.hair);
  px(ctx, ox, yOff, s, 11.2, 4.3, 2.2, 0.7, PALETTE.hair);
  px(ctx, ox, yOff, s, 7.1, 5.2, 1.2, 1.2, PALETTE.eye);
  px(ctx, ox, yOff, s, 11.7, 5.2, 1.2, 1.2, PALETTE.eye);

  // Signature Mustache & Neatly Trimmed Chin/Jaw Beard
  px(ctx, ox, yOff, s, 7.6, 7.1, 4.8, 0.9, PALETTE.beard); // mustache
  px(ctx, ox, yOff, s, 6.0, 8.3, 8.0, 1.7, PALETTE.beard); // jawline beard
  px(ctx, ox, yOff, s, 5.5, 6.8, 0.9, 2.0, PALETTE.beard); // sideburn L
  px(ctx, ox, yOff, s, 13.6, 6.8, 0.9, 2.0, PALETTE.beard); // sideburn R

  // Mouth / Mood expression
  if (mood === "proud" || mood === "hyped" || mood === "ready") {
    px(ctx, ox, yOff, s, 8.8, 8.0, 2.4, 0.7, "#e2e8f0");
  } else if (mood === "resilient") {
    px(ctx, ox, yOff, s, 8.9, 8.1, 2.2, 0.5, "#64748b");
  } else {
    px(ctx, ox, yOff, s, 9.0, 8.0, 2.0, 0.5, "#7c4a32");
  }

  // Optional Level Props in Hand
  if (outfit === "ambassador") {
    // Handheld Mic
    px(ctx, ox, yOff, s, 16.5, 14, 1.2, 3, "#94a3b8");
    px(ctx, ox, yOff, s, 16.1, 12.6, 2, 1.6, "#38f2ff");
  } else if (outfit === "intern") {
    // Mini glowing laptop
    px(ctx, ox, yOff, s, 15.5, 14.5, 3.5, 2.5, "#38f2ff");
  }

  ctx.restore();
}

const THEME_SKY = {
  dawn: ["#0c142c", "#1b294b"],
  campus: ["#0b1b32", "#163554"],
  office: ["#091326", "#162447"],
  neon_lab: ["#080d1e", "#17143b"],
  stage: ["#140c29", "#2c164c"],
  storm: ["#070b14", "#151d2b"],
  cyber_dawn: ["#071422", "#0f3247"],
};

/**
 * Draw the active side-scroller scene for the current scroll progress.
 */
export function drawWorldScene(ctx, w, h, state) {
  const { levels, currentLevelIdx, progressInLevel, isWalking, walkPhase, tick, questStates } = state;
  const lvl = levels[currentLevelIdx] || levels[0];
  const [skyTop, skyBot] = THEME_SKY[lvl.theme] || THEME_SKY.dawn;

  // Sky Gradient
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, skyTop);
  grad.addColorStop(1, skyBot);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Stars / Ambient Particles
  const worldShift = (currentLevelIdx + progressInLevel) * 420;
  ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
  for (let i = 0; i < 42; i++) {
    const sx = ((i * 197 - worldShift * 0.12) % w + w) % w;
    const sy = 24 + ((i * 73) % (h * 0.45));
    const tw = (i % 3 === 0 ? 3 : 2);
    ctx.fillRect(sx, sy, tw, tw);
  }

  // Moon or Glowing AI Core Sun
  const sunX = w * 0.78;
  const sunY = 82;
  ctx.fillStyle = lvl.theme === "storm" ? "rgba(148,163,184,0.22)" : "rgba(56, 242, 255, 0.16)";
  ctx.beginPath();
  ctx.arc(sunX, sunY, 52, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = lvl.theme === "storm" ? "#64748b" : "#38f2ff";
  ctx.beginPath();
  ctx.arc(sunX, sunY, 26, 0, Math.PI * 2);
  ctx.fill();

  // Parallax Distant Skyline
  ctx.fillStyle = "rgba(10, 18, 38, 0.78)";
  for (let i = 0; i < 16; i++) {
    const bx = ((i * 130 - worldShift * 0.25) % (w + 180) + (w + 180)) % (w + 180) - 90;
    const bh = 65 + ((i * 47) % 95);
    ctx.fillRect(bx, h - 84 - bh, 92, bh);
    // Tiny lit windows
    ctx.fillStyle = lvl.theme === "storm" ? "rgba(251, 113, 133, 0.22)" : "rgba(56, 242, 255, 0.24)";
    for (let wy = h - 76 - bh; wy < h - 94; wy += 16) {
      ctx.fillRect(bx + 14, wy, 10, 6);
      ctx.fillRect(bx + 42, wy, 10, 6);
    }
    ctx.fillStyle = "rgba(10, 18, 38, 0.78)";
  }

  // Ground Track
  const groundY = h - 78;
  ctx.fillStyle = "#111a2e";
  ctx.fillRect(0, groundY, w, 78);
  ctx.fillStyle = lvl.theme === "storm" ? "#fb7185" : "#38f2ff";
  ctx.fillRect(0, groundY, w, 3);

  // Scrolling Road Dashes
  ctx.fillStyle = "rgba(255, 255, 255, 0.18)";
  for (let i = 0; i < 20; i++) {
    const dx = ((i * 95 - worldShift * 0.9) % (w + 95) + (w + 95)) % (w + 95) - 45;
    ctx.fillRect(dx, groundY + 34, 42, 4);
  }

  // Era Landmark positioned in right-center of stage
  const landmarkX = Math.max(w * 0.72, 420) + (0.45 - progressInLevel) * 140;
  const questDone = Boolean(questStates[lvl.level_num]);
  drawLandmark(ctx, lvl, landmarkX, groundY, tick, questDone);

  // Collectible Skill Coins arranged cleanly to the left of the landmark (no overlap)
  const skills = lvl.skills || [];
  const charX = Math.min(w * 0.28, Math.max(56, w * 0.16 + progressInLevel * 90));
  const coinZoneStart = charX + 120;
  const coinZoneEnd = landmarkX - 96;
  const visibleSkills = skills.slice(0, 4);
  visibleSkills.forEach((skill, idx) => {
    if (coinZoneEnd <= coinZoneStart + 40) return;
    const spacing = (coinZoneEnd - coinZoneStart) / Math.max(1, visibleSkills.length - 1);
    const cx = visibleSkills.length === 1 ? (coinZoneStart + coinZoneEnd) / 2 : coinZoneStart + idx * spacing;
    const collected = progressInLevel > 0.18 + idx * 0.16 || questDone;
    const cy = groundY - 56 - (idx % 2) * 26 + Math.sin(tick * 0.08 + idx) * 4;
    if (!collected && cx > 60 && cx < landmarkX - 88) {
      ctx.fillStyle = "#fbbf24";
      ctx.fillRect(cx - 7, cy - 7, 14, 14);
      ctx.fillStyle = "#fef08a";
      ctx.fillRect(cx - 3, cy - 3, 6, 6);
      const shortName = skill.length > 14 ? `${skill.slice(0, 12)}..` : skill;
      ctx.font = "10px 'JetBrains Mono', monospace";
      const tw = ctx.measureText(shortName).width + 10;
      ctx.fillStyle = "rgba(7, 11, 22, 0.78)";
      ctx.fillRect(cx - tw / 2, cy - 28, tw, 15);
      ctx.fillStyle = "#e6eefb";
      ctx.textAlign = "center";
      ctx.fillText(shortName, cx, cy - 17);
    }
  });

  // Level 6 Rain Effect
  if (lvl.theme === "storm") {
    ctx.strokeStyle = "rgba(148, 197, 255, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < 65; i++) {
      const rx = ((i * 43 + tick * 6) % w);
      const ry = ((i * 67 + tick * 13) % groundY);
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 6, ry + 16);
    }
    ctx.stroke();
  }

  // Miniature Prawin Character
  const spriteScale = 4.2;
  const charY = groundY - 28 * spriteScale;

  drawPrawinSprite(ctx, charX, charY, spriteScale, {
    outfit: lvl.outfit,
    walkPhase,
    facing: 1,
    mood: questDone ? "proud" : lvl.mood,
    isWalking,
    tick,
  });

  // Floating "+SKILL" / Quest Cleared Banner above character
  if (questDone) {
    ctx.fillStyle = "rgba(52, 211, 153, 0.92)";
    ctx.font = "bold 12px 'JetBrains Mono', monospace";
    ctx.textAlign = "center";
    ctx.fillText(`✓ ${lvl.quest_done}`, charX + 42, charY - 12);
  }
}

function drawLandmark(ctx, lvl, x, groundY, tick, questDone) {
  ctx.save();
  // Base Pedestal
  ctx.fillStyle = "#16223b";
  ctx.fillRect(x - 75, groundY - 118, 150, 118);
  ctx.strokeStyle = questDone ? "#34d399" : "#38f2ff";
  ctx.lineWidth = 2;
  ctx.strokeRect(x - 75, groundY - 118, 150, 118);

  if (lvl.level_num === 4) {
    // AXON + CNN Group Photo Scanner screen
    ctx.fillStyle = "#081020";
    ctx.fillRect(x - 62, groundY - 104, 124, 68);
    // Mini 3 detected student faces with YuNet/SFace green bounding boxes!
    const boxColor = questDone ? "#34d399" : "#fbbf24";
    for (let i = 0; i < 3; i++) {
      const fx = x - 48 + i * 36;
      const fy = groundY - 88;
      ctx.fillStyle = "#b97e58";
      ctx.fillRect(fx, fy, 18, 22);
      ctx.strokeStyle = boxColor;
      ctx.strokeRect(fx - 3, fy - 3, 24, 28);
    }
    if (questDone) {
      ctx.fillStyle = "#34d399";
      ctx.font = "bold 10px 'JetBrains Mono', monospace";
      ctx.textAlign = "center";
      ctx.fillText("attendance.xlsx ✓", x, groundY - 44);
    }
  } else if (lvl.level_num === 5) {
    // NEC Stage & 100+ Audience silhouettes
    ctx.fillStyle = "#fbbf24";
    ctx.fillRect(x - 12, groundY - 96, 24, 20); // Trophy
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(x - 62, groundY - 62, 124, 30);
    // Crowd heads
    ctx.fillStyle = questDone ? "#34d399" : "#64748b";
    for (let i = -54; i <= 54; i += 14) {
      const jump = questDone ? Math.abs(Math.sin(tick * 0.15 + i)) * 5 : 0;
      ctx.fillRect(x + i - 4, groundY - 28 - jump, 8, 8);
    }
  } else if (lvl.level_num === 6) {
    // 150+ Applications Inbox Tower
    ctx.fillStyle = "#1f2937";
    ctx.fillRect(x - 54, groundY - 96, 108, 62);
    ctx.fillStyle = questDone ? "#34d399" : "#fb7185";
    ctx.font = "bold 13px 'JetBrains Mono', monospace";
    ctx.textAlign = "center";
    ctx.fillText(questDone ? "UNBROKEN" : "150+ APPS", x, groundY - 64);
    ctx.font = "11px 'JetBrains Mono', monospace";
    ctx.fillText(questDone ? "HEART 3/3" : "0 REPLIES", x, groundY - 46);
  } else if (lvl.level_num === 7) {
    // 2027 Portal Gate & Glowing RAG Core
    const pulse = 18 + Math.sin(tick * 0.1) * 5;
    ctx.fillStyle = "rgba(52, 211, 153, 0.25)";
    ctx.beginPath();
    ctx.arc(x, groundY - 62, pulse + 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#38f2ff";
    ctx.beginPath();
    ctx.arc(x, groundY - 62, 16, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Glowing monitor/core icon
    ctx.fillStyle = "#081020";
    ctx.fillRect(x - 54, groundY - 98, 108, 58);
    ctx.fillStyle = questDone ? "#34d399" : "#38f2ff";
    ctx.font = "bold 12px 'JetBrains Mono', monospace";
    ctx.textAlign = "center";
    ctx.fillText(lvl.years, x, groundY - 68);
  }

  // Signboard Label
  ctx.fillStyle = "#070b16";
  ctx.fillRect(x - 70, groundY - 30, 140, 24);
  ctx.fillStyle = "#e6eefb";
  ctx.font = "bold 10px 'JetBrains Mono', monospace";
  ctx.textAlign = "center";
  ctx.fillText(lvl.landmark_title, x, groundY - 14);
  ctx.restore();
}
