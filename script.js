const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
canvas.focus();
canvas.addEventListener("click", () => canvas.focus());

const INPUT = {
  left: false,
  right: false,
  jumpHeld: false,
  jumpQueued: false,
  restart: false,
  toggleQuest: false,
  toggleShop: false,
  uiUp: false,
  uiDown: false,
  uiAction: false,
  uiBack: false,
};

function isJumpKey(code) {
  return code === "Space" || code === "ArrowUp" || code === "KeyW";
}

function isLeftKey(code) {
  return code === "ArrowLeft" || code === "KeyA";
}

function isRightKey(code) {
  return code === "ArrowRight" || code === "KeyD";
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function rectsIntersect(a, b) {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );
}

function circleRectIntersect(c, r) {
  const closestX = clamp(c.x, r.x, r.x + r.w);
  const closestY = clamp(c.y, r.y, r.y + r.h);
  const dx = c.x - closestX;
  const dy = c.y - closestY;
  return dx * dx + dy * dy <= c.r * c.r;
}

const SAVE_KEY = "platformer_save_v1";
const PLAYER_SPRITE_KEY = "platformer_player_sprite_v1";

const playerSpriteInput = document.getElementById("playerSpriteInput");
let playerSpriteImg = null;
let playerSpriteReady = false;

function loadPlayerSprite() {
  try {
    const dataUrl = localStorage.getItem(PLAYER_SPRITE_KEY);
    if (!dataUrl) return;
    const img = new Image();
    img.onload = () => {
      playerSpriteImg = img;
      playerSpriteReady = true;
    };
    img.src = dataUrl;
  } catch {}
}

function savePlayerSpriteDataUrl(dataUrl) {
  try {
    localStorage.setItem(PLAYER_SPRITE_KEY, dataUrl);
  } catch {}
}

function colorDist(a, b) {
  const dr = a[0] - b[0];
  const dg = a[1] - b[1];
  const db = a[2] - b[2];
  return Math.abs(dr) + Math.abs(dg) + Math.abs(db);
}

function getPixelRGB(data, i) {
  return [data[i], data[i + 1], data[i + 2]];
}

function uniqueBgColors(colors, threshold) {
  const out = [];
  for (const c of colors) {
    let ok = true;
    for (const o of out) {
      if (colorDist(c, o) <= threshold) {
        ok = false;
        break;
      }
    }
    if (ok) out.push(c);
  }
  return out;
}

function removeBgFromEdges(ctx2d, w, h) {
  const imgData = ctx2d.getImageData(0, 0, w, h);
  const data = imgData.data;

  const samples = [
    [0, 0],
    [w - 1, 0],
    [0, h - 1],
    [w - 1, h - 1],
    [Math.floor(w / 2), 0],
    [Math.floor(w / 2), h - 1],
    [0, Math.floor(h / 2)],
    [w - 1, Math.floor(h / 2)],
  ];

  const rawColors = samples.map(([x, y]) => {
    const i = (y * w + x) * 4;
    return getPixelRGB(data, i);
  });
  const bgColors = uniqueBgColors(rawColors, 30);

  const tol = 70;
  const visited = new Uint8Array(w * h);
  const qx = new Int32Array(w * h);
  const qy = new Int32Array(w * h);
  let qh = 0;
  let qt = 0;

  function isBg(i) {
    if (data[i + 3] === 0) return true;
    const c = getPixelRGB(data, i);
    for (const b of bgColors) {
      if (colorDist(c, b) <= tol) return true;
    }
    return false;
  }

  function push(x, y) {
    const idx = y * w + x;
    if (visited[idx]) return;
    visited[idx] = 1;
    qx[qt] = x;
    qy[qt] = y;
    qt += 1;
  }

  for (let x = 0; x < w; x++) {
    push(x, 0);
    push(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    push(0, y);
    push(w - 1, y);
  }

  while (qh < qt) {
    const x = qx[qh];
    const y = qy[qh];
    qh += 1;
    const i = (y * w + x) * 4;
    if (!isBg(i)) continue;

    data[i + 3] = 0;

    if (x > 0) push(x - 1, y);
    if (x < w - 1) push(x + 1, y);
    if (y > 0) push(x, y - 1);
    if (y < h - 1) push(x, y + 1);
  }

  ctx2d.putImageData(imgData, 0, 0);
}

function imageToSizedDataUrl(img, maxSize) {
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  const s = Math.max(w, h);
  const scale = s > maxSize ? maxSize / s : 1;
  const outW = Math.max(1, Math.round(w * scale));
  const outH = Math.max(1, Math.round(h * scale));

  const c = document.createElement("canvas");
  c.width = outW;
  c.height = outH;
  const g = c.getContext("2d");
  g.clearRect(0, 0, outW, outH);
  g.drawImage(img, 0, 0, outW, outH);
  removeBgFromEdges(g, outW, outH);
  return c.toDataURL("image/png");
}

if (playerSpriteInput) {
  playerSpriteInput.addEventListener("change", () => {
    const file = playerSpriteInput.files && playerSpriteInput.files[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const dataUrl = imageToSizedDataUrl(img, 256);
      savePlayerSpriteDataUrl(dataUrl);
      playerSpriteImg = new Image();
      playerSpriteReady = false;
      playerSpriteImg.onload = () => {
        playerSpriteReady = true;
        toastText = "Đã thay nhân vật";
        toastTimer = 1.2;
      };
      playerSpriteImg.src = dataUrl;
      URL.revokeObjectURL(url);
    };
    img.src = url;
    playerSpriteInput.value = "";
  });
}

const SKINS = [
  {
    id: "classic",
    name: "Classic",
    cost: 0,
    palette: {
      hat: "#e43b2c",
      shirt: "#2b4cff",
      pants: "#2340c8",
      shoes: "#1f2b41",
      face: "#ffcfaa",
      outline: "rgba(0,0,0,0.55)",
    },
  },
  {
    id: "forest",
    name: "Forest",
    cost: 20,
    palette: {
      hat: "#1f7a3d",
      shirt: "#2fb35b",
      pants: "#176b33",
      shoes: "#143021",
      face: "#ffd6b0",
      outline: "rgba(0,0,0,0.55)",
    },
  },
  {
    id: "shadow",
    name: "Shadow",
    cost: 40,
    palette: {
      hat: "#2b2b35",
      shirt: "#3b3b55",
      pants: "#1d1d2b",
      shoes: "#0f0f14",
      face: "#f0c8a0",
      outline: "rgba(255,255,255,0.18)",
    },
  },
  {
    id: "gold",
    name: "Gold",
    cost: 60,
    palette: {
      hat: "#f59e0b",
      shirt: "#fbbf24",
      pants: "#b45309",
      shoes: "#3b2a13",
      face: "#ffd5ad",
      outline: "rgba(0,0,0,0.45)",
    },
  },
  {
    id: "ice",
    name: "Ice",
    cost: 80,
    palette: {
      hat: "#0ea5e9",
      shirt: "#38bdf8",
      pants: "#1d4ed8",
      shoes: "#0b1b2a",
      face: "#ffe0c2",
      outline: "rgba(0,0,0,0.45)",
    },
  },
  {
    id: "lava",
    name: "Lava",
    cost: 100,
    palette: {
      hat: "#ef4444",
      shirt: "#f97316",
      pants: "#9a3412",
      shoes: "#2a0f0b",
      face: "#ffd0ad",
      outline: "rgba(0,0,0,0.55)",
    },
  },
  {
    id: "royal",
    name: "Royal",
    cost: 120,
    palette: {
      hat: "#7c3aed",
      shirt: "#8b5cf6",
      pants: "#4c1d95",
      shoes: "#22113b",
      face: "#ffd6b0",
      outline: "rgba(0,0,0,0.5)",
    },
  },
  {
    id: "neon",
    name: "Neon",
    cost: 140,
    palette: {
      hat: "#22c55e",
      shirt: "#34d399",
      pants: "#0f766e",
      shoes: "#061f1a",
      face: "#ffe0c2",
      outline: "rgba(0,0,0,0.5)",
    },
  },
  {
    id: "rose",
    name: "Rose",
    cost: 160,
    palette: {
      hat: "#fb7185",
      shirt: "#f43f5e",
      pants: "#9f1239",
      shoes: "#2a0f16",
      face: "#ffd7b5",
      outline: "rgba(0,0,0,0.5)",
    },
  },
  {
    id: "mint",
    name: "Mint",
    cost: 180,
    palette: {
      hat: "#14b8a6",
      shirt: "#2dd4bf",
      pants: "#0f766e",
      shoes: "#05201f",
      face: "#ffe0c2",
      outline: "rgba(0,0,0,0.5)",
    },
  },
  {
    id: "cosmic",
    name: "Cosmic",
    cost: 200,
    palette: {
      hat: "#0f172a",
      shirt: "#1e293b",
      pants: "#111827",
      shoes: "#070a12",
      face: "#ffd6b0",
      outline: "rgba(255,255,255,0.18)",
    },
  },
];

const QUESTS = [
  { id: "coins_total_25", title: "Nhặt 25 coin", kind: "coins_total", target: 25, reward: 2 },
  { id: "coins_total_50", title: "Nhặt 50 coin", kind: "coins_total", target: 50, reward: 3 },
  { id: "coins_total_80", title: "Nhặt 80 coin", kind: "coins_total", target: 80, reward: 4 },
  { id: "coins_total_120", title: "Nhặt 120 coin", kind: "coins_total", target: 120, reward: 5 },
  { id: "coins_total_180", title: "Nhặt 180 coin", kind: "coins_total", target: 180, reward: 6 },
  { id: "coins_total_260", title: "Nhặt 260 coin", kind: "coins_total", target: 260, reward: 8 },
  { id: "coins_total_360", title: "Nhặt 360 coin", kind: "coins_total", target: 360, reward: 10 },
  { id: "coins_total_500", title: "Nhặt 500 coin", kind: "coins_total", target: 500, reward: 12 },

  { id: "clear_levels_3", title: "Qua 3 màn", kind: "levels_cleared", target: 3, reward: 2 },
  { id: "clear_levels_5", title: "Qua 5 màn", kind: "levels_cleared", target: 5, reward: 3 },
  { id: "clear_levels_8", title: "Qua 8 màn", kind: "levels_cleared", target: 8, reward: 4 },
  { id: "clear_levels_10", title: "Qua 10 màn", kind: "levels_cleared", target: 10, reward: 5 },
  { id: "clear_levels_15", title: "Qua 15 màn", kind: "levels_cleared", target: 15, reward: 7 },
  { id: "clear_levels_20", title: "Qua 20 màn", kind: "levels_cleared", target: 20, reward: 9 },
  { id: "clear_levels_25", title: "Qua 25 màn", kind: "levels_cleared", target: 25, reward: 11 },
  { id: "clear_levels_30", title: "Qua 30 màn", kind: "levels_cleared", target: 30, reward: 14 },

  { id: "coins_level_10", title: "Nhặt 10 coin trong 1 màn", kind: "coins_in_level", target: 10, reward: 2 },
  { id: "coins_level_12", title: "Nhặt 12 coin trong 1 màn", kind: "coins_in_level", target: 12, reward: 3 },
  { id: "coins_level_15", title: "Nhặt 15 coin trong 1 màn", kind: "coins_in_level", target: 15, reward: 4 },
  { id: "coins_level_18", title: "Nhặt 18 coin trong 1 màn", kind: "coins_in_level", target: 18, reward: 5 },
  { id: "coins_level_22", title: "Nhặt 22 coin trong 1 màn", kind: "coins_in_level", target: 22, reward: 6 },
  { id: "coins_level_26", title: "Nhặt 26 coin trong 1 màn", kind: "coins_in_level", target: 26, reward: 7 },
  { id: "coins_level_30", title: "Nhặt 30 coin trong 1 màn", kind: "coins_in_level", target: 30, reward: 8 },
];

function nextQuestIndex() {
  if (QUESTS.length <= 1) return 0;
  let idx = GAME.questIndex;
  for (let tries = 0; tries < 8; tries++) {
    const pick = Math.floor(Math.random() * QUESTS.length);
    if (pick !== GAME.questIndex) {
      idx = pick;
      break;
    }
  }
  if (idx === GAME.questIndex) idx = (GAME.questIndex + 1) % QUESTS.length;
  return idx;
}

function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || typeof data !== "object") return null;
    return data;
  } catch {
    return null;
  }
}

function saveGame(state) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch {}
}

const GAME = (() => {
  const saved = loadSave();
  const owned = saved?.ownedSkins && typeof saved.ownedSkins === "object" ? saved.ownedSkins : null;
  const equipped = typeof saved?.equippedSkin === "string" ? saved.equippedSkin : "classic";
  const questIndex = Number.isFinite(saved?.questIndex) ? saved.questIndex : 0;
  const questClaimedFor = typeof saved?.questClaimedFor === "string" ? saved.questClaimedFor : "";
  const stats = saved?.stats && typeof saved.stats === "object" ? saved.stats : {};
  const diamonds = Number.isFinite(saved?.diamonds) ? saved.diamonds : 0;

  const safeOwned = owned || { classic: true };
  safeOwned.classic = true;

  const safeEquipped = SKINS.some((s) => s.id === equipped) ? equipped : "classic";
  const safeQuestIndex = clamp(questIndex, 0, QUESTS.length - 1);

  return {
    diamonds: Math.max(0, diamonds),
    ownedSkins: safeOwned,
    equippedSkin: safeEquipped,
    questIndex: safeQuestIndex,
    questClaimedFor,
    stats: {
      totalCoins: Math.max(0, Number(stats.totalCoins) || 0),
      levelsCleared: Math.max(0, Number(stats.levelsCleared) || 0),
    },
  };
})();

function persistGame() {
  saveGame({
    diamonds: GAME.diamonds,
    ownedSkins: GAME.ownedSkins,
    equippedSkin: GAME.equippedSkin,
    questIndex: GAME.questIndex,
    questClaimedFor: GAME.questClaimedFor,
    stats: GAME.stats,
  });
}

function getEquippedSkin() {
  const skin = SKINS.find((s) => s.id === GAME.equippedSkin) || SKINS[0];
  return skin;
}

function isSkinOwned(id) {
  return !!GAME.ownedSkins[id];
}

function equipSkin(id) {
  if (!isSkinOwned(id)) return false;
  if (!SKINS.some((s) => s.id === id)) return false;
  GAME.equippedSkin = id;
  persistGame();
  return true;
}

function buySkin(id) {
  const skin = SKINS.find((s) => s.id === id);
  if (!skin) return { ok: false, reason: "not_found" };
  if (skin.cost <= 0) {
    GAME.ownedSkins[id] = true;
    equipSkin(id);
    persistGame();
    return { ok: true, reason: "free" };
  }
  if (isSkinOwned(id)) return { ok: true, reason: "owned" };
  if (GAME.diamonds < skin.cost) return { ok: false, reason: "not_enough" };
  GAME.diamonds -= skin.cost;
  GAME.ownedSkins[id] = true;
  equipSkin(id);
  persistGame();
  return { ok: true, reason: "bought" };
}

function getQuest() {
  return QUESTS[clamp(GAME.questIndex, 0, QUESTS.length - 1)];
}

function isQuestClaimed() {
  return GAME.questClaimedFor === getQuest().id;
}

function getQuestProgress(player) {
  const q = getQuest();
  if (q.kind === "coins_total") return GAME.stats.totalCoins;
  if (q.kind === "levels_cleared") return GAME.stats.levelsCleared;
  if (q.kind === "coins_in_level") return player.levelCoins;
  return 0;
}

function isQuestCompleted(player) {
  const q = getQuest();
  return getQuestProgress(player) >= q.target;
}

function claimQuestReward(player) {
  const q = getQuest();
  if (!isQuestCompleted(player) || isQuestClaimed()) return false;
  GAME.diamonds += q.reward;
  GAME.questClaimedFor = q.id;
  persistGame();
  return true;
}

function advanceQuest() {
  GAME.questIndex = nextQuestIndex();
  GAME.questClaimedFor = "";
  questNudgeQuestId = "";
  persistGame();
}

function createLevelBase(width) {
  const level = {
    width,
    height: canvas.height,
    platforms: [],
    coins: [],
    enemies: [],
    spawn: { x: 80, y: 360 },
    goal: { x: width - 120, y: 360, w: 60, h: 120 },
  };

  level.platforms.push({ x: 0, y: 480, w: width, h: 60, kind: "ground" });
  return level;
}

function addCoins(level, points) {
  for (const p of points) level.coins.push({ x: p.x, y: p.y, r: 10, collected: false });
}

function addCoinGrid(level, x0, x1, y, spacing) {
  for (let x = x0; x <= x1; x += spacing) level.coins.push({ x, y, r: 10, collected: false });
}

function buildLevel1() {
  const level = createLevelBase(3200);
  level.goal = { x: 3080, y: 300, w: 70, h: 180 };

  level.platforms.push({ x: 220, y: 400, w: 220, h: 24, kind: "brick" });
  level.platforms.push({ x: 520, y: 340, w: 180, h: 24, kind: "brick" });
  level.platforms.push({ x: 820, y: 380, w: 220, h: 24, kind: "brick" });
  level.platforms.push({ x: 1200, y: 320, w: 200, h: 24, kind: "brick" });
  level.platforms.push({ x: 1520, y: 260, w: 160, h: 24, kind: "brick" });
  level.platforms.push({ x: 1760, y: 340, w: 240, h: 24, kind: "brick" });
  level.platforms.push({ x: 2140, y: 390, w: 220, h: 24, kind: "brick" });
  level.platforms.push({ x: 2520, y: 320, w: 260, h: 24, kind: "brick" });
  level.platforms.push({ x: 2920, y: 260, w: 200, h: 24, kind: "brick" });

  addCoins(level, [
    { x: 260, y: 360 },
    { x: 320, y: 360 },
    { x: 380, y: 360 },
    { x: 560, y: 300 },
    { x: 640, y: 300 },
    { x: 860, y: 340 },
    { x: 940, y: 340 },
    { x: 1240, y: 280 },
    { x: 1320, y: 280 },
    { x: 1560, y: 220 },
    { x: 1600, y: 220 },
    { x: 1820, y: 300 },
    { x: 1900, y: 300 },
    { x: 2180, y: 350 },
    { x: 2260, y: 350 },
    { x: 2560, y: 280 },
    { x: 2640, y: 280 },
    { x: 2960, y: 220 },
    { x: 3040, y: 220 },
  ]);
  addCoinGrid(level, 140, 700, 450, 120);
  addCoinGrid(level, 900, 1500, 450, 120);
  addCoinGrid(level, 1700, 2400, 450, 120);
  addCoinGrid(level, 2500, 3140, 450, 120);

  level.enemies.push({
    x: 700,
    y: 0,
    w: 38,
    h: 30,
    vx: -70,
    vy: 0,
    minX: 600,
    maxX: 1040,
    alive: true,
  });
  level.enemies.push({
    x: 1480,
    y: 0,
    w: 38,
    h: 30,
    vx: 70,
    vy: 0,
    minX: 1380,
    maxX: 1690,
    alive: true,
  });
  level.enemies.push({
    x: 2320,
    y: 0,
    w: 38,
    h: 30,
    vx: -80,
    vy: 0,
    minX: 2140,
    maxX: 2360,
    alive: true,
  });

  return level;
}

function buildLevel2() {
  const level = createLevelBase(2800);
  level.spawn = { x: 80, y: 360 };
  level.goal = { x: 2660, y: 260, w: 70, h: 220 };

  level.platforms.push({ x: 180, y: 420, w: 180, h: 24, kind: "brick" });
  level.platforms.push({ x: 430, y: 360, w: 160, h: 24, kind: "brick" });
  level.platforms.push({ x: 680, y: 300, w: 180, h: 24, kind: "brick" });
  level.platforms.push({ x: 980, y: 340, w: 220, h: 24, kind: "brick" });
  level.platforms.push({ x: 1320, y: 280, w: 220, h: 24, kind: "brick" });
  level.platforms.push({ x: 1640, y: 220, w: 200, h: 24, kind: "brick" });
  level.platforms.push({ x: 1960, y: 300, w: 220, h: 24, kind: "brick" });
  level.platforms.push({ x: 2300, y: 360, w: 200, h: 24, kind: "brick" });

  addCoins(level, [
    { x: 220, y: 380 },
    { x: 290, y: 380 },
    { x: 470, y: 320 },
    { x: 530, y: 320 },
    { x: 720, y: 260 },
    { x: 800, y: 260 },
    { x: 1040, y: 300 },
    { x: 1120, y: 300 },
    { x: 1380, y: 240 },
    { x: 1460, y: 240 },
    { x: 1700, y: 180 },
    { x: 1780, y: 180 },
    { x: 2020, y: 260 },
    { x: 2100, y: 260 },
    { x: 2360, y: 320 },
    { x: 2440, y: 320 },
  ]);
  addCoinGrid(level, 140, 2660, 450, 140);

  level.enemies.push({
    x: 560,
    y: 0,
    w: 38,
    h: 30,
    vx: -90,
    vy: 0,
    minX: 420,
    maxX: 880,
    alive: true,
  });
  level.enemies.push({
    x: 1560,
    y: 0,
    w: 38,
    h: 30,
    vx: 85,
    vy: 0,
    minX: 1280,
    maxX: 1840,
    alive: true,
  });
  level.enemies.push({
    x: 2240,
    y: 0,
    w: 38,
    h: 30,
    vx: -95,
    vy: 0,
    minX: 1960,
    maxX: 2500,
    alive: true,
  });

  return level;
}

function buildLevel3() {
  const level = createLevelBase(3600);
  level.spawn = { x: 80, y: 360 };
  level.goal = { x: 3460, y: 300, w: 70, h: 180 };

  level.platforms.push({ x: 260, y: 400, w: 220, h: 24, kind: "brick" });
  level.platforms.push({ x: 520, y: 320, w: 160, h: 24, kind: "brick" });
  level.platforms.push({ x: 760, y: 240, w: 150, h: 24, kind: "brick" });
  level.platforms.push({ x: 980, y: 340, w: 220, h: 24, kind: "brick" });
  level.platforms.push({ x: 1320, y: 380, w: 220, h: 24, kind: "brick" });
  level.platforms.push({ x: 1640, y: 320, w: 220, h: 24, kind: "brick" });
  level.platforms.push({ x: 1980, y: 260, w: 200, h: 24, kind: "brick" });
  level.platforms.push({ x: 2300, y: 200, w: 180, h: 24, kind: "brick" });
  level.platforms.push({ x: 2580, y: 280, w: 220, h: 24, kind: "brick" });
  level.platforms.push({ x: 2940, y: 360, w: 240, h: 24, kind: "brick" });
  level.platforms.push({ x: 3280, y: 280, w: 200, h: 24, kind: "brick" });

  addCoins(level, [
    { x: 300, y: 360 },
    { x: 360, y: 360 },
    { x: 560, y: 280 },
    { x: 620, y: 280 },
    { x: 800, y: 200 },
    { x: 860, y: 200 },
    { x: 1040, y: 300 },
    { x: 1120, y: 300 },
    { x: 1380, y: 340 },
    { x: 1460, y: 340 },
    { x: 1700, y: 280 },
    { x: 1780, y: 280 },
    { x: 2020, y: 220 },
    { x: 2100, y: 220 },
    { x: 2340, y: 160 },
    { x: 2420, y: 160 },
    { x: 2640, y: 240 },
    { x: 2720, y: 240 },
    { x: 3000, y: 320 },
    { x: 3080, y: 320 },
    { x: 3320, y: 240 },
    { x: 3400, y: 240 },
  ]);
  addCoinGrid(level, 140, 3440, 450, 140);

  level.enemies.push({
    x: 980,
    y: 0,
    w: 38,
    h: 30,
    vx: -95,
    vy: 0,
    minX: 940,
    maxX: 1200,
    alive: true,
  });
  level.enemies.push({
    x: 1780,
    y: 0,
    w: 38,
    h: 30,
    vx: 95,
    vy: 0,
    minX: 1520,
    maxX: 1860,
    alive: true,
  });
  level.enemies.push({
    x: 2680,
    y: 0,
    w: 38,
    h: 30,
    vx: -110,
    vy: 0,
    minX: 2580,
    maxX: 2800,
    alive: true,
  });
  level.enemies.push({
    x: 3120,
    y: 0,
    w: 38,
    h: 30,
    vx: 110,
    vy: 0,
    minX: 2940,
    maxX: 3180,
    alive: true,
  });

  return level;
}

function buildLevel4() {
  const level = createLevelBase(3400);
  level.spawn = { x: 80, y: 360 };
  level.goal = { x: 3280, y: 260, w: 70, h: 220 };

  level.platforms.push({ x: 220, y: 420, w: 200, h: 24, kind: "brick" });
  level.platforms.push({ x: 520, y: 360, w: 200, h: 24, kind: "brick" });
  level.platforms.push({ x: 820, y: 300, w: 160, h: 24, kind: "brick" });
  level.platforms.push({ x: 1060, y: 240, w: 160, h: 24, kind: "brick" });
  level.platforms.push({ x: 1320, y: 320, w: 220, h: 24, kind: "brick" });
  level.platforms.push({ x: 1660, y: 380, w: 240, h: 24, kind: "brick" });
  level.platforms.push({ x: 2020, y: 320, w: 200, h: 24, kind: "brick" });
  level.platforms.push({ x: 2320, y: 260, w: 180, h: 24, kind: "brick" });
  level.platforms.push({ x: 2600, y: 340, w: 240, h: 24, kind: "brick" });
  level.platforms.push({ x: 2960, y: 380, w: 200, h: 24, kind: "brick" });

  addCoins(level, [
    { x: 260, y: 380 },
    { x: 340, y: 380 },
    { x: 560, y: 320 },
    { x: 640, y: 320 },
    { x: 860, y: 260 },
    { x: 920, y: 260 },
    { x: 1100, y: 200 },
    { x: 1160, y: 200 },
    { x: 1380, y: 280 },
    { x: 1460, y: 280 },
    { x: 1720, y: 340 },
    { x: 1800, y: 340 },
    { x: 2060, y: 280 },
    { x: 2140, y: 280 },
    { x: 2360, y: 220 },
    { x: 2440, y: 220 },
    { x: 2660, y: 300 },
    { x: 2740, y: 300 },
  ]);
  addCoinGrid(level, 160, 3180, 450, 120);

  level.enemies.push({
    x: 740,
    y: 0,
    w: 38,
    h: 30,
    vx: -110,
    vy: 0,
    minX: 520,
    maxX: 980,
    alive: true,
  });
  level.enemies.push({
    x: 1980,
    y: 0,
    w: 38,
    h: 30,
    vx: 105,
    vy: 0,
    minX: 1660,
    maxX: 2220,
    alive: true,
  });
  level.enemies.push({
    x: 2920,
    y: 0,
    w: 38,
    h: 30,
    vx: -115,
    vy: 0,
    minX: 2600,
    maxX: 3160,
    alive: true,
  });

  return level;
}

function buildLevel5() {
  const level = createLevelBase(3000);
  level.spawn = { x: 80, y: 360 };
  level.goal = { x: 2880, y: 300, w: 70, h: 180 };

  level.platforms.push({ x: 240, y: 390, w: 210, h: 24, kind: "brick" });
  level.platforms.push({ x: 520, y: 320, w: 190, h: 24, kind: "brick" });
  level.platforms.push({ x: 780, y: 250, w: 170, h: 24, kind: "brick" });
  level.platforms.push({ x: 1020, y: 330, w: 230, h: 24, kind: "brick" });
  level.platforms.push({ x: 1380, y: 410, w: 260, h: 24, kind: "brick" });
  level.platforms.push({ x: 1760, y: 340, w: 210, h: 24, kind: "brick" });
  level.platforms.push({ x: 2060, y: 270, w: 200, h: 24, kind: "brick" });
  level.platforms.push({ x: 2340, y: 350, w: 220, h: 24, kind: "brick" });
  level.platforms.push({ x: 2640, y: 290, w: 220, h: 24, kind: "brick" });

  addCoins(level, [
    { x: 280, y: 350 },
    { x: 360, y: 350 },
    { x: 560, y: 280 },
    { x: 640, y: 280 },
    { x: 820, y: 210 },
    { x: 900, y: 210 },
    { x: 1080, y: 290 },
    { x: 1160, y: 290 },
    { x: 1440, y: 370 },
    { x: 1520, y: 370 },
    { x: 1820, y: 300 },
    { x: 1900, y: 300 },
    { x: 2100, y: 230 },
    { x: 2180, y: 230 },
    { x: 2400, y: 310 },
    { x: 2480, y: 310 },
    { x: 2700, y: 250 },
    { x: 2780, y: 250 },
  ]);
  addCoinGrid(level, 160, 2860, 450, 120);

  level.enemies.push({
    x: 940,
    y: 0,
    w: 38,
    h: 30,
    vx: -120,
    vy: 0,
    minX: 520,
    maxX: 1250,
    alive: true,
  });
  level.enemies.push({
    x: 1980,
    y: 0,
    w: 38,
    h: 30,
    vx: 120,
    vy: 0,
    minX: 1760,
    maxX: 2260,
    alive: true,
  });
  level.enemies.push({
    x: 2680,
    y: 0,
    w: 38,
    h: 30,
    vx: -125,
    vy: 0,
    minX: 2340,
    maxX: 2860,
    alive: true,
  });

  return level;
}

function buildLevel6() {
  const level = createLevelBase(3800);
  level.spawn = { x: 80, y: 360 };
  level.goal = { x: 3680, y: 260, w: 70, h: 220 };

  level.platforms.push({ x: 260, y: 420, w: 220, h: 24, kind: "brick" });
  level.platforms.push({ x: 560, y: 360, w: 200, h: 24, kind: "brick" });
  level.platforms.push({ x: 840, y: 300, w: 200, h: 24, kind: "brick" });
  level.platforms.push({ x: 1120, y: 240, w: 190, h: 24, kind: "brick" });
  level.platforms.push({ x: 1380, y: 320, w: 240, h: 24, kind: "brick" });
  level.platforms.push({ x: 1720, y: 260, w: 210, h: 24, kind: "brick" });
  level.platforms.push({ x: 2020, y: 340, w: 240, h: 24, kind: "brick" });
  level.platforms.push({ x: 2380, y: 400, w: 260, h: 24, kind: "brick" });
  level.platforms.push({ x: 2740, y: 340, w: 220, h: 24, kind: "brick" });
  level.platforms.push({ x: 3040, y: 280, w: 220, h: 24, kind: "brick" });
  level.platforms.push({ x: 3360, y: 360, w: 260, h: 24, kind: "brick" });

  addCoins(level, [
    { x: 300, y: 380 },
    { x: 380, y: 380 },
    { x: 600, y: 320 },
    { x: 680, y: 320 },
    { x: 880, y: 260 },
    { x: 960, y: 260 },
    { x: 1160, y: 200 },
    { x: 1240, y: 200 },
    { x: 1440, y: 280 },
    { x: 1520, y: 280 },
    { x: 1760, y: 220 },
    { x: 1840, y: 220 },
    { x: 2080, y: 300 },
    { x: 2160, y: 300 },
    { x: 2440, y: 360 },
    { x: 2520, y: 360 },
    { x: 2800, y: 300 },
    { x: 2880, y: 300 },
    { x: 3100, y: 240 },
    { x: 3180, y: 240 },
    { x: 3420, y: 320 },
    { x: 3500, y: 320 },
  ]);
  addCoinGrid(level, 160, 3660, 450, 120);

  level.enemies.push({
    x: 980,
    y: 0,
    w: 38,
    h: 30,
    vx: -135,
    vy: 0,
    minX: 560,
    maxX: 1310,
    alive: true,
  });
  level.enemies.push({
    x: 1820,
    y: 0,
    w: 38,
    h: 30,
    vx: 130,
    vy: 0,
    minX: 1380,
    maxX: 2260,
    alive: true,
  });
  level.enemies.push({
    x: 2900,
    y: 0,
    w: 38,
    h: 30,
    vx: -140,
    vy: 0,
    minX: 2740,
    maxX: 3260,
    alive: true,
  });
  level.enemies.push({
    x: 3460,
    y: 0,
    w: 38,
    h: 30,
    vx: 140,
    vy: 0,
    minX: 3360,
    maxX: 3620,
    alive: true,
  });

  return level;
}

const LEVEL_BUILDERS = [buildLevel1, buildLevel2, buildLevel3, buildLevel4, buildLevel5, buildLevel6];
const LEVEL_COUNT = 30;
const HANDMADE_LEVEL_COUNT = LEVEL_BUILDERS.length;

function mulberry32(seed) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randInt(rng, min, max) {
  return Math.floor(rng() * (max - min + 1)) + min;
}

function randChoice(rng, arr) {
  return arr[randInt(rng, 0, arr.length - 1)];
}

function buildGeneratedLevel(index) {
  const levelNo = index + 1;
  const rng = mulberry32(0x9e3779b9 ^ (levelNo * 2654435761));

  const tier = Math.floor((levelNo - 1) / 10); // 0: 1-10 dễ, 1: 11-20 trung bình, 2: 21-30 khó
  const width = 2600 + randInt(rng, 0, 1700) + index * 25 + tier * 220;
  const level = createLevelBase(width);
  level.spawn = { x: 80, y: 360 };
  level.goal = { x: width - 120, y: randChoice(rng, [240, 260, 280, 300]), w: 70, h: 220 };

  level.platforms.push({ x: 200, y: 420, w: 220, h: 24, kind: "brick" });
  level.platforms.push({ x: 520, y: 360, w: 180, h: 24, kind: "brick" });

  let x = 780;
  const yOptions =
    tier === 0 ? [440, 420, 380, 340, 300] : tier === 1 ? [420, 380, 340, 300, 260, 220] : [400, 360, 320, 280, 240, 200, 180];
  const gapMin = tier === 0 ? 170 : tier === 1 ? 220 : 260;
  const gapMax = tier === 0 ? 260 : tier === 1 ? 340 : 430;
  const platMinW = tier === 0 ? 190 : tier === 1 ? 160 : 140;
  const platMaxW = tier === 0 ? 320 : tier === 1 ? 280 : 240;
  while (x < width - 520) {
    const w = randInt(rng, platMinW, platMaxW);
    const y = randChoice(rng, yOptions);
    level.platforms.push({ x, y, w, h: 24, kind: "brick" });

    const extraChance = tier === 0 ? 0.22 : tier === 1 ? 0.28 : 0.36;
    if (rng() < extraChance) {
      const w2 = randInt(rng, 120, tier === 2 ? 170 : 190);
      const y2 = clamp(y - randInt(rng, tier === 0 ? 70 : 90, tier === 2 ? 170 : 150), 150, 380);
      const x2 = x + randInt(rng, 30, Math.max(30, w - w2 - 30));
      level.platforms.push({ x: x2, y: y2, w: w2, h: 24, kind: "brick" });
    }

    x += randInt(rng, gapMin, gapMax);
  }

  const coinPoints = [];

  const groundStepMin = tier === 0 ? 70 : tier === 1 ? 85 : 100;
  const groundStepMax = tier === 0 ? 110 : tier === 1 ? 130 : 150;
  for (let cx = 220; cx < width - 220; cx += randInt(rng, groundStepMin, groundStepMax)) {
    coinPoints.push({ x: cx, y: 450 });
    if (rng() < 0.32) coinPoints.push({ x: cx + 26, y: 420 });
    if (rng() < 0.14) coinPoints.push({ x: cx + 52, y: 390 });
  }

  for (const p of level.platforms) {
    if (p.kind !== "brick") continue;
    const count = randInt(rng, tier === 0 ? 4 : 5, tier === 2 ? 8 : 7);
    const spacing = 30;
    const start = p.x + randInt(rng, 20, Math.max(20, p.w - 20 - (count - 1) * spacing));
    for (let i = 0; i < count; i++) {
      coinPoints.push({ x: start + i * spacing, y: p.y - randInt(rng, 26, 40) });
    }
    coinPoints.push({ x: p.x + p.w * 0.5, y: p.y - 70 });
    if (rng() < 0.35) coinPoints.push({ x: p.x + p.w * 0.5 + 40, y: p.y - 70 });
  }

  addCoins(level, coinPoints);

  const enemyCount = tier === 0 ? randInt(rng, 1, 2) : tier === 1 ? randInt(rng, 2, 4) : randInt(rng, 4, 6);
  for (let i = 0; i < enemyCount; i++) {
    const ex = randInt(rng, 650, width - 650);
    const range = randInt(rng, tier === 0 ? 220 : tier === 1 ? 240 : 280, tier === 0 ? 420 : tier === 1 ? 500 : 620);
    const speedMin = tier === 0 ? 60 : tier === 1 ? 80 : 110;
    const speedMax = tier === 0 ? 110 : tier === 1 ? 140 : 175;
    const speed = randInt(rng, speedMin, speedMax) * (rng() < 0.5 ? -1 : 1);
    level.enemies.push({
      x: ex,
      y: 0,
      w: 38,
      h: 30,
      vx: speed,
      vy: 0,
      minX: clamp(ex - range, 0, width - 1),
      maxX: clamp(ex + range, 1, width),
      alive: true,
    });
  }

  return level;
}

function makeLevel(index) {
  const safeIndex = clamp(index, 0, LEVEL_COUNT - 1);
  const level =
    safeIndex < HANDMADE_LEVEL_COUNT ? LEVEL_BUILDERS[safeIndex]() : buildGeneratedLevel(safeIndex);
  level.levelIndex = safeIndex;
  level.levelCount = LEVEL_COUNT;
  return level;
}

function makePlayer(spawn) {
  return {
    x: spawn.x,
    y: spawn.y,
    w: 34,
    h: 44,
    vx: 0,
    vy: 0,
    onGround: false,
    invuln: 0,
    lives: 3,
    score: 0,
    coins: 0,
    levelCoins: 0,
    facing: 1,
  };
}

const PHYS = {
  gravity: 2200,
  accel: 2400,
  maxSpeed: 360,
  jumpSpeed: 780,
  friction: 0.82,
};

let levelIndex = 0;
let level = makeLevel(levelIndex);
let player = makePlayer(level.spawn);
let camX = 0;
let gameOver = false;
let gameWon = false;
let levelCleared = false;
let levelClearTimer = 0;
let animTime = 0;
let toastText = "";
let toastTimer = 0;
let uiMode = "none";
let shopIndex = 0;
let questNudgeQuestId = "";
let saveDirty = false;
let saveCooldown = 0;
let questClaimConfirmUntil = 0;
let lastTime = performance.now();

function startLevel(index, preserveStats) {
  const prev = player
    ? { score: player.score, coins: player.coins, lives: player.lives }
    : { score: 0, coins: 0, lives: 3 };

  levelIndex = clamp(index, 0, LEVEL_COUNT - 1);
  level = makeLevel(levelIndex);
  player = makePlayer(level.spawn);
  if (preserveStats) {
    player.score = prev.score;
    player.coins = prev.coins;
    player.lives = prev.lives;
  }
  player.levelCoins = 0;

  camX = 0;
  gameOver = false;
  gameWon = false;
  levelCleared = false;
  levelClearTimer = 0;
  toastText = "";
  toastTimer = 0;
  uiMode = "none";
  shopIndex = 0;
  questClaimConfirmUntil = 0;
}

function resetGame() {
  startLevel(0, false);
}

function resolvePlayerCollisionsX(prevX) {
  for (const p of level.platforms) {
    if (!rectsIntersect(player, p)) continue;
    if (player.x > prevX) {
      player.x = p.x - player.w;
    } else if (player.x < prevX) {
      player.x = p.x + p.w;
    }
    player.vx = 0;
  }
}

function resolvePlayerCollisionsY(prevY) {
  player.onGround = false;
  for (const p of level.platforms) {
    if (!rectsIntersect(player, p)) continue;
    if (player.y > prevY) {
      player.y = p.y - player.h;
      player.vy = 0;
      player.onGround = true;
    } else if (player.y < prevY) {
      player.y = p.y + p.h;
      player.vy = 0;
    }
  }
}

function resolveEnemyCollisionsX(enemy, prevX) {
  for (const p of level.platforms) {
    if (!rectsIntersect(enemy, p)) continue;
    if (enemy.x > prevX) enemy.x = p.x - enemy.w;
    else if (enemy.x < prevX) enemy.x = p.x + p.w;
    enemy.vx *= -1;
  }
}

function resolveEnemyCollisionsY(enemy, prevY) {
  for (const p of level.platforms) {
    if (!rectsIntersect(enemy, p)) continue;
    if (enemy.y > prevY) enemy.y = p.y - enemy.h;
    else if (enemy.y < prevY) enemy.y = p.y + p.h;
    enemy.vy = 0;
  }
}

function update(dt) {
  if (INPUT.restart) {
    resetGame();
    INPUT.restart = false;
  }

  if (INPUT.toggleQuest) {
    uiMode = uiMode === "quest" ? "none" : "quest";
    questClaimConfirmUntil = 0;
    INPUT.toggleQuest = false;
    INPUT.left = false;
    INPUT.right = false;
    INPUT.jumpQueued = false;
  }
  if (INPUT.toggleShop) {
    uiMode = uiMode === "shop" ? "none" : "shop";
    INPUT.toggleShop = false;
    INPUT.left = false;
    INPUT.right = false;
    INPUT.jumpQueued = false;
  }

  if (gameOver || gameWon) {
    return;
  }

  if (player.invuln > 0) player.invuln = Math.max(0, player.invuln - dt);
  animTime += dt;
  if (toastTimer > 0) toastTimer = Math.max(0, toastTimer - dt);
  if (saveCooldown > 0) saveCooldown = Math.max(0, saveCooldown - dt);
  if (questClaimConfirmUntil > 0) questClaimConfirmUntil = Math.max(0, questClaimConfirmUntil - dt);
  if (saveDirty && saveCooldown <= 0) {
    persistGame();
    saveDirty = false;
    saveCooldown = 0.75;
  }

  if (uiMode !== "none") {
    if (INPUT.uiBack) {
      uiMode = "none";
      questClaimConfirmUntil = 0;
      INPUT.uiBack = false;
    }
    if (uiMode === "shop") {
      if (INPUT.uiUp) {
        shopIndex = clamp(shopIndex - 1, 0, SKINS.length - 1);
        INPUT.uiUp = false;
      }
      if (INPUT.uiDown) {
        shopIndex = clamp(shopIndex + 1, 0, SKINS.length - 1);
        INPUT.uiDown = false;
      }
      if (INPUT.uiAction) {
        const skin = SKINS[shopIndex];
        if (isSkinOwned(skin.id)) {
          equipSkin(skin.id);
          toastText = `Đã chọn nhân vật: ${skin.name}`;
          toastTimer = 1.15;
        } else {
          const res = buySkin(skin.id);
          if (res.ok) {
            toastText = `Mua thành công: ${skin.name}`;
            toastTimer = 1.25;
          } else {
            toastText = "Không đủ kim cương";
            toastTimer = 1.1;
          }
        }
        INPUT.uiAction = false;
      }
    } else if (uiMode === "quest") {
      if (INPUT.uiAction) {
        const q = getQuest();
        if (isQuestCompleted(player) && !isQuestClaimed()) {
          if (questClaimConfirmUntil > 0) {
            claimQuestReward(player);
            toastText = `Nhận ${q.reward} kim cương!`;
            toastTimer = 1.25;
            questClaimConfirmUntil = 0;
          } else {
            questClaimConfirmUntil = 1.2;
            toastText = "Nhấn Enter lần nữa để nhận thưởng";
            toastTimer = 1.2;
          }
        } else if (isQuestClaimed()) {
          advanceQuest();
          toastText = "Đã đổi nhiệm vụ mới";
          toastTimer = 1.1;
          questClaimConfirmUntil = 0;
        } else {
          toastText = "Chưa hoàn thành nhiệm vụ";
          toastTimer = 1.1;
          questClaimConfirmUntil = 0;
        }
        INPUT.uiAction = false;
      }
    }
    INPUT.uiUp = false;
    INPUT.uiDown = false;
    return;
  }

  if (levelCleared) {
    levelClearTimer = Math.max(0, levelClearTimer - dt);
    if (levelClearTimer <= 0) {
      if (levelIndex < level.levelCount - 1) startLevel(levelIndex + 1, true);
      else gameWon = true;
    }
    return;
  }

  let ax = 0;
  if (INPUT.left) ax -= PHYS.accel;
  if (INPUT.right) ax += PHYS.accel;

  if (ax !== 0) {
    player.vx += ax * dt;
    player.vx = clamp(player.vx, -PHYS.maxSpeed, PHYS.maxSpeed);
    player.facing = player.vx >= 0 ? 1 : -1;
  } else {
    player.vx *= Math.pow(PHYS.friction, dt * 60);
    if (Math.abs(player.vx) < 4) player.vx = 0;
  }

  if (INPUT.jumpQueued && player.onGround) {
    player.vy = -PHYS.jumpSpeed;
    player.onGround = false;
  }
  INPUT.jumpQueued = false;

  const prevX = player.x;
  player.x += player.vx * dt;
  resolvePlayerCollisionsX(prevX);

  const prevY = player.y;
  player.vy += PHYS.gravity * dt;
  player.y += player.vy * dt;
  resolvePlayerCollisionsY(prevY);

  player.x = clamp(player.x, 0, level.width - player.w);
  if (player.y > level.height + 200) {
    player.lives -= 1;
    if (player.lives <= 0) gameOver = true;
    else {
      player.x = level.spawn.x;
      player.y = level.spawn.y;
      player.vx = 0;
      player.vy = 0;
      player.invuln = 1.2;
    }
  }

  for (const c of level.coins) {
    if (c.collected) continue;
    if (circleRectIntersect(c, player)) {
      c.collected = true;
      player.coins += 1;
      player.levelCoins += 1;
      player.score += 10;
      GAME.stats.totalCoins += 1;
      saveDirty = true;
    }
  }

  const qNow = getQuest();
  if (isQuestCompleted(player) && !isQuestClaimed() && questNudgeQuestId !== qNow.id) {
    questNudgeQuestId = qNow.id;
    toastText = "Nhiệm vụ xong! Nhấn Q để nhận kim cương";
    toastTimer = 1.6;
  }

  if (rectsIntersect(player, level.goal)) {
    GAME.stats.levelsCleared += 1;
    persistGame();
    levelCleared = true;
    levelClearTimer = 0.9;
    return;
  }

  const playerWasAboveEnemy = (enemy) => prevY + player.h <= enemy.y + 10;

  for (const e of level.enemies) {
    if (!e.alive) continue;

    const ePrevX = e.x;
    e.x += e.vx * dt;
    resolveEnemyCollisionsX(e, ePrevX);

    if (e.x < e.minX) {
      e.x = e.minX;
      e.vx = Math.abs(e.vx);
    } else if (e.x + e.w > e.maxX) {
      e.x = e.maxX - e.w;
      e.vx = -Math.abs(e.vx);
    }

    const ePrevY = e.y;
    e.vy += PHYS.gravity * dt;
    e.y += e.vy * dt;
    resolveEnemyCollisionsY(e, ePrevY);

    if (e.y > level.height + 200) e.alive = false;

    if (rectsIntersect(player, e)) {
      if (player.vy > 0 && playerWasAboveEnemy(e)) {
        e.alive = false;
        player.vy = -PHYS.jumpSpeed * 0.55;
        player.score += 50;
      } else if (player.invuln <= 0) {
        player.lives -= 1;
        player.invuln = 1.2;
        player.vx = (player.x + player.w / 2 < e.x + e.w / 2 ? -1 : 1) * 280;
        player.vy = -520;
        if (player.lives <= 0) gameOver = true;
      }
    }
  }

  camX = clamp(player.x - canvas.width * 0.42, 0, level.width - canvas.width);
}

function drawBackground() {
  const skyGrad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  skyGrad.addColorStop(0, "#79b7ff");
  skyGrad.addColorStop(0.55, "#bfe3ff");
  skyGrad.addColorStop(1, "#eef7ff");
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const hills = [
    { x: 80, y: 450, r: 190, c: "#7fcf90" },
    { x: 350, y: 470, r: 230, c: "#63b975" },
    { x: 680, y: 455, r: 200, c: "#7fcf90" },
    { x: 980, y: 475, r: 250, c: "#63b975" },
  ];

  const parallaxX = camX * 0.35;
  for (let i = 0; i < 9; i++) {
    for (const h of hills) {
      const hx = h.x + i * 520 - (parallaxX % 520);
      ctx.fillStyle = h.c;
      ctx.beginPath();
      ctx.arc(hx, h.y, h.r, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
    }
  }
}

function drawPlayerWithImage() {
  const speed01 = clamp(Math.abs(player.vx) / PHYS.maxSpeed, 0, 1);
  const bob = Math.sin(animTime * 12) * speed01 * 1.8;
  const x = player.x;
  const y = player.y;
  const w = player.w;
  const h = player.h;

  const img = playerSpriteImg;
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  const aspect = iw / Math.max(1, ih);

  const drawH = h * 2.1;
  const drawW = drawH * aspect;

  ctx.save();
  ctx.translate(x + w / 2, y + h + 2 + bob);
  ctx.scale(player.facing, 1);
  ctx.drawImage(img, -drawW / 2, -drawH, drawW, drawH);
  ctx.restore();
}

function drawWorld() {
  ctx.save();
  ctx.translate(-camX, 0);

  const goal = level.goal;
  const poleX = goal.x + goal.w * 0.32;
  ctx.fillStyle = "rgba(0,0,0,0.18)";
  ctx.fillRect(goal.x - 10, goal.y + goal.h - 18, goal.w + 22, 22);
  ctx.fillStyle = "#c9d3e3";
  ctx.fillRect(poleX, goal.y, 6, goal.h);
  ctx.fillStyle = "#ff3b3b";
  ctx.beginPath();
  ctx.moveTo(poleX + 6, goal.y + 8);
  ctx.lineTo(poleX + 54, goal.y + 26);
  ctx.lineTo(poleX + 6, goal.y + 44);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#3a2a1f";
  ctx.fillRect(goal.x + 8, goal.y + goal.h - 40, goal.w - 10, 34);

  for (const p of level.platforms) {
    if (p.kind === "ground") {
      ctx.fillStyle = "#2f8a3a";
      ctx.fillRect(p.x, p.y, p.w, p.h);
      ctx.fillStyle = "rgba(255,255,255,0.16)";
      ctx.fillRect(p.x, p.y, p.w, 6);
    } else {
      ctx.fillStyle = "#b56b3e";
      ctx.fillRect(p.x, p.y, p.w, p.h);
      ctx.fillStyle = "rgba(0,0,0,0.12)";
      for (let x = p.x; x < p.x + p.w; x += 24) {
        ctx.fillRect(x + 11, p.y, 2, p.h);
      }
      ctx.fillRect(p.x, p.y + 10, p.w, 2);
    }
  }

  for (const c of level.coins) {
    if (c.collected) continue;
    ctx.fillStyle = "#ffce3a";
    ctx.beginPath();
    ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,0.25)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(c.x, c.y, c.r - 3, 0, Math.PI * 2);
    ctx.stroke();
  }

  for (const e of level.enemies) {
    if (!e.alive) continue;
    ctx.fillStyle = "#7c3a2a";
    ctx.fillRect(e.x, e.y, e.w, e.h);
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.fillRect(e.x + 8, e.y + 8, 7, 7);
    ctx.fillRect(e.x + e.w - 15, e.y + 8, 7, 7);
  }

  const flashing = player.invuln > 0 && Math.floor(player.invuln * 18) % 2 === 0;
  if (!flashing) {
    if (playerSpriteReady && playerSpriteImg) {
      drawPlayerWithImage();
    } else {
      const palette = getEquippedSkin().palette;
      const speed01 = clamp(Math.abs(player.vx) / PHYS.maxSpeed, 0, 1);
      const walk = Math.sin(animTime * 12) * speed01;
      const x = player.x;
      const y = player.y;
      const w = player.w;
      const h = player.h;

      ctx.save();
      ctx.translate(x + w / 2, y);
      ctx.scale(player.facing, 1);
      ctx.translate(-w / 2, 0);

      ctx.fillStyle = palette.shoes;
      ctx.fillRect(8, h - 8, 10, 6);
      ctx.fillRect(w - 18, h - 8, 10, 6);

      ctx.fillStyle = palette.shirt;
      ctx.fillRect(8, 18, w - 16, 18);

      ctx.fillStyle = palette.face;
      ctx.fillRect(10, 8, w - 20, 14);

      ctx.fillStyle = palette.hat;
      ctx.fillRect(8, 0, w - 16, 10);
      ctx.fillRect(6, 8, 10, 4);

      ctx.fillStyle = palette.outline;
      ctx.fillRect(14, 16, 10, 2);

      ctx.fillStyle = "rgba(255,255,255,0.95)";
      ctx.fillRect(w - 18, 12, 6, 6);
      ctx.fillStyle = "rgba(0,0,0,0.7)";
      ctx.fillRect(w - 15, 14, 2, 2);

      ctx.fillStyle = palette.pants;
      const legA = 10 + walk * 2;
      const legB = w - 20 - walk * 2;
      ctx.fillRect(10, 36, 8, 10);
      ctx.fillRect(w - 18, 36, 8, 10);
      ctx.fillRect(10, 34, 8, 4);
      ctx.fillRect(w - 18, 34, 8, 4);
      ctx.fillRect(legA, 34, 8, 12);
      ctx.fillRect(legB, 34, 8, 12);

      ctx.restore();
    }
  }

  ctx.restore();
}

function drawHud() {
  ctx.save();
  ctx.fillStyle = "rgba(0,0,0,0.18)";
  ctx.fillRect(12, 12, 460, 112);

  ctx.fillStyle = "#0d1b2a";
  ctx.font = "600 16px system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif";
  ctx.fillText(`Điểm: ${player.score}`, 24, 36);
  ctx.fillText(`Coin: ${player.coins}`, 24, 58);
  ctx.fillText(`Màn: ${levelIndex + 1}/${level.levelCount}`, 24, 80);

  const q = getQuest();
  const prog = clamp(getQuestProgress(player), 0, 999999);
  const done = prog >= q.target;
  const status = isQuestClaimed() ? "✓ Đã nhận" : done ? "✓ Hoàn thành" : "";
  ctx.font = "700 13px system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif";
  const progLabel =
    q.kind === "coins_total"
      ? `Tổng ${prog}/${q.target}`
      : q.kind === "levels_cleared"
        ? `Tổng ${prog}/${q.target}`
        : `${prog}/${q.target}`;
  ctx.fillText(`Nhiệm vụ: ${q.title} (${progLabel})`, 24, 104);
  if (status) {
    ctx.textAlign = "right";
    ctx.fillText(status, 460, 104);
    ctx.textAlign = "left";
  } else if (done) {
    ctx.textAlign = "right";
    ctx.fillText(`Nhấn Q để nhận +${q.reward}`, 460, 104);
    ctx.textAlign = "left";
  }

  ctx.textAlign = "right";
  ctx.fillText(`Mạng: ${player.lives}`, 460, 36);
  ctx.textAlign = "left";

  drawDiamondIcon(320, 50, 10);
  ctx.fillText(`${GAME.diamonds}`, 336, 58);

  ctx.font = "600 12px system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif";
  ctx.fillStyle = "rgba(13, 27, 42, 0.85)";
  ctx.fillText("Q: nhiệm vụ  •  B: shop", 320, 80);

  if (toastTimer > 0 && toastText) {
    const alpha = clamp(toastTimer / 1.25, 0, 1);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = "rgba(0,0,0,0.45)";
    ctx.fillRect(canvas.width - 330, 18, 312, 40);
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.font = "700 16px system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif";
    ctx.fillText(toastText, canvas.width - 174, 44);
    ctx.restore();
  }
  ctx.restore();
}

function drawDiamondIcon(x, y, size) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = "#3dd7ff";
  ctx.beginPath();
  ctx.moveTo(0, -size);
  ctx.lineTo(size * 0.9, 0);
  ctx.lineTo(0, size);
  ctx.lineTo(-size * 0.9, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(0,0,0,0.22)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

function drawPanel(x, y, w, h, title) {
  ctx.save();
  ctx.fillStyle = "rgba(0,0,0,0.55)";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "rgba(255,255,255,0.92)";
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = "rgba(0,0,0,0.2)";
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, w, h);
  ctx.fillStyle = "#0d1b2a";
  ctx.font = "800 20px system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif";
  ctx.fillText(title, x + 18, y + 34);
  ctx.restore();
}

function drawQuestPanel() {
  const x = 140;
  const y = 90;
  const w = 680;
  const h = 360;
  drawPanel(x, y, w, h, "Nhiệm vụ");

  const q = getQuest();
  const prog = getQuestProgress(player);
  const done = prog >= q.target;

  ctx.save();
  ctx.fillStyle = "#0d1b2a";
  ctx.font = "700 16px system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif";
  ctx.fillText(q.title, x + 18, y + 78);

  ctx.font = "600 14px system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif";
  ctx.fillText(`Tiến độ: ${prog}/${q.target}`, x + 18, y + 110);
  ctx.fillStyle = "rgba(13, 27, 42, 0.75)";
  ctx.font = "600 12px system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif";
  if (q.kind === "coins_total") ctx.fillText("Ghi chú: tính theo tổng coin đã nhặt (tích lũy)", x + 18, y + 132);
  else if (q.kind === "levels_cleared") ctx.fillText("Ghi chú: tính theo tổng màn đã qua (tích lũy)", x + 18, y + 132);
  else if (q.kind === "coins_in_level") ctx.fillText("Ghi chú: tính theo coin nhặt trong màn hiện tại", x + 18, y + 132);

  drawDiamondIcon(x + 22, y + 158, 12);
  ctx.fillStyle = "#0d1b2a";
  ctx.font = "600 14px system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif";
  ctx.fillText(`Thưởng: ${q.reward} kim cương`, x + 44, y + 164);

  const claimable = done && !isQuestClaimed();
  const claimed = isQuestClaimed();
  ctx.fillStyle = claimable ? "#0d1b2a" : "rgba(13, 27, 42, 0.75)";
  ctx.font = "700 15px system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif";
  if (claimable && questClaimConfirmUntil > 0) ctx.fillText("Enter lần 2: Xác nhận nhận thưởng", x + 18, y + 210);
  else if (claimable) ctx.fillText("Enter lần 1: Chuẩn bị nhận thưởng", x + 18, y + 210);
  else if (claimed) ctx.fillText("Enter: Đổi nhiệm vụ mới", x + 18, y + 210);
  else ctx.fillText("Hoàn thành nhiệm vụ để nhận thưởng", x + 18, y + 210);

  ctx.fillStyle = "rgba(13, 27, 42, 0.8)";
  ctx.font = "600 13px system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif";
  ctx.fillText("Esc: đóng", x + 18, y + 240);

  ctx.textAlign = "right";
  drawDiamondIcon(x + w - 110, y + 30, 10);
  ctx.fillStyle = "#0d1b2a";
  ctx.font = "800 16px system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif";
  ctx.fillText(`${GAME.diamonds}`, x + w - 24, y + 36);
  ctx.textAlign = "left";
  ctx.restore();
}

function drawShopPanel() {
  const x = 120;
  const y = 70;
  const w = 720;
  const h = 400;
  drawPanel(x, y, w, h, "Shop nhân vật");

  ctx.save();
  ctx.fillStyle = "rgba(13, 27, 42, 0.8)";
  ctx.font = "600 13px system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif";
  ctx.fillText("↑ ↓ chọn • Enter mua/chọn • Esc đóng", x + 18, y + 62);

  ctx.textAlign = "right";
  drawDiamondIcon(x + w - 110, y + 30, 10);
  ctx.fillStyle = "#0d1b2a";
  ctx.font = "800 16px system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif";
  ctx.fillText(`${GAME.diamonds}`, x + w - 24, y + 36);
  ctx.textAlign = "left";

  const startY = y + 92;
  const rowH = 44;
  for (let i = 0; i < SKINS.length; i++) {
    const skin = SKINS[i];
    const rowY = startY + i * rowH;
    const selected = i === shopIndex;
    const owned = isSkinOwned(skin.id);
    const equipped = GAME.equippedSkin === skin.id;

    if (selected) {
      ctx.fillStyle = "rgba(61, 215, 255, 0.22)";
      ctx.fillRect(x + 14, rowY - 28, w - 28, 40);
    }

    ctx.fillStyle = "#0d1b2a";
    ctx.font = "800 15px system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif";
    ctx.fillText(skin.name, x + 22, rowY);

    ctx.fillStyle = "rgba(13, 27, 42, 0.8)";
    ctx.font = "600 13px system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif";
    const tag = equipped ? "Đang dùng" : owned ? "Đã mua" : "";
    if (tag) ctx.fillText(tag, x + 140, rowY);

    if (!owned && skin.cost > 0) {
      drawDiamondIcon(x + w - 140, rowY - 8, 10);
      ctx.textAlign = "right";
      ctx.fillStyle = "#0d1b2a";
      ctx.font = "800 14px system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif";
      ctx.fillText(`${skin.cost}`, x + w - 24, rowY);
      ctx.textAlign = "left";
    } else {
      ctx.textAlign = "right";
      ctx.fillStyle = "rgba(13, 27, 42, 0.8)";
      ctx.font = "700 13px system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif";
      ctx.fillText(owned ? "Enter: chọn" : "Miễn phí", x + w - 24, rowY);
      ctx.textAlign = "left";
    }
  }

  ctx.restore();
}

function drawOverlay() {
  if (uiMode === "quest") drawQuestPanel();
  else if (uiMode === "shop") drawShopPanel();

  if (!gameOver && !gameWon && !levelCleared) return;
  ctx.save();
  ctx.fillStyle = "rgba(0,0,0,0.55)";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";

  if (gameOver) {
    ctx.font = "700 42px system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif";
    ctx.fillText("GAME OVER", canvas.width / 2, canvas.height / 2 - 10);
    ctx.font = "500 16px system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif";
    ctx.fillText("Nhấn R để chơi lại", canvas.width / 2, canvas.height / 2 + 24);
  } else if (gameWon) {
    ctx.font = "800 40px system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif";
    ctx.fillText("BẠN ĐÃ THẮNG!", canvas.width / 2, canvas.height / 2 - 12);
    ctx.font = "600 16px system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif";
    ctx.fillText(
      `Tổng điểm: ${player.score} | Coin: ${player.coins} | Kim cương: ${GAME.diamonds}`,
      canvas.width / 2,
      canvas.height / 2 + 18
    );
    ctx.fillText("Nhấn R để chơi lại", canvas.width / 2, canvas.height / 2 + 42);
  } else if (levelCleared) {
    ctx.font = "800 34px system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif";
    const next = levelIndex < level.levelCount - 1 ? `MÀN ${levelIndex + 2}` : "KẾT THÚC";
    ctx.fillText("HOÀN THÀNH!", canvas.width / 2, canvas.height / 2 - 10);
    ctx.font = "600 16px system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif";
    ctx.fillText(`Chuẩn bị sang ${next}...`, canvas.width / 2, canvas.height / 2 + 18);
  }

  ctx.restore();
}

function render() {
  drawBackground();
  drawWorld();
  drawHud();
  drawOverlay();
}

function tick(now) {
  const dt = clamp((now - lastTime) / 1000, 0, 1 / 24);
  lastTime = now;
  update(dt);
  render();
  requestAnimationFrame(tick);
}

window.addEventListener("keydown", (e) => {
  const k = typeof e.key === "string" ? e.key.toLowerCase() : "";
  if (k === "q" || e.code === "KeyQ") {
    INPUT.toggleQuest = true;
    e.preventDefault();
    return;
  }
  if (k === "b" || e.code === "KeyB") {
    INPUT.toggleShop = true;
    e.preventDefault();
    return;
  }

  if (uiMode !== "none") {
    if (e.code === "ArrowUp") {
      INPUT.uiUp = true;
      e.preventDefault();
      return;
    }
    if (e.code === "ArrowDown") {
      INPUT.uiDown = true;
      e.preventDefault();
      return;
    }
    if (e.code === "Enter") {
      INPUT.uiAction = true;
      e.preventDefault();
      return;
    }
    if (e.code === "Escape") {
      INPUT.uiBack = true;
      e.preventDefault();
      return;
    }
  }

  if (isLeftKey(e.code)) {
    INPUT.left = true;
    e.preventDefault();
  }
  if (isRightKey(e.code)) {
    INPUT.right = true;
    e.preventDefault();
  }
  if (isJumpKey(e.code)) {
    INPUT.jumpHeld = true;
    INPUT.jumpQueued = true;
    e.preventDefault();
  }
  if (e.code === "KeyR") {
    INPUT.restart = true;
    e.preventDefault();
  }
});

window.addEventListener("keyup", (e) => {
  if (isLeftKey(e.code)) {
    INPUT.left = false;
    e.preventDefault();
  }
  if (isRightKey(e.code)) {
    INPUT.right = false;
    e.preventDefault();
  }
  if (isJumpKey(e.code)) {
    INPUT.jumpHeld = false;
    e.preventDefault();
  }
});

resetGame();
loadPlayerSprite();
requestAnimationFrame(tick);
