import { playCue, setMusicTheme, setMusicEnabled, getMusicTheme, getAudioState, unlockAudio } from './sound.js';

const $ = (sel) => document.querySelector(sel);
const stage = $('#stage');
const canvas = $('#world');
const ctx = canvas.getContext('2d');
const mapFxCanvas = $('#map-fx');
const mctx = mapFxCanvas ? mapFxCanvas.getContext('2d') : null;

const kernel = window.GAKernel(window.GAME_RULES);
const G = kernel.api;
const RULES = window.GAME_RULES;
const query = new URLSearchParams(location.search);
const initialSeed = (Number(query.get('seed')) >>> 0) || 1;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

function loadImg(src) {
  const img = new Image();
  img.src = src;
  return img;
}
function loadSprite(name) {
  return loadImg(`assets/gen/${name}.png`);
}

const backdrops = {
  meadow: loadImg('assets/gen/keyart.png'),
  storm: loadImg('assets/gen/bg-storm-woods.png'),
  kitchen: loadImg('assets/gen/bg-kitchen.png'),
  boss: loadImg('assets/gen/bg-boss-castle.png'),
};

const sprites = {
  heroIdle: loadSprite('hero-idle'),
  heroRun1: loadSprite('hero-run1'),
  heroRun2: loadSprite('hero-run2'),
  heroJump: loadSprite('hero-jump'),
  propArch: loadSprite('prop-arch'),
  propWall: loadSprite('prop-wall'),
  propExact: loadSprite('prop-exact'),
  propGate: loadSprite('prop-gate'),
  propFlag: loadSprite('prop-flag'),
  propCoin: loadSprite('prop-coin'),
  bossGolem: loadSprite('boss-golem'),
  itemBomb: loadSprite('item-bomb'),
  itemHeal: loadSprite('item-heal'),
  propSkyblock: loadSprite('prop-skyblock'),
  propPedestal: loadSprite('prop-pedestal'),
  propCrate: loadSprite('prop-crate'),
  monsterFoodie: loadSprite('monster-foodie'),
  monsterChaser: loadSprite('monster-chaser'),
  dishSteamed: loadSprite('dish-steamed'),
  dishTamago: loadSprite('dish-tamago'),
  dishBrulee: loadSprite('dish-brulee'),
  gearShield: loadSprite('gear-shield'),
  gearGloves: loadSprite('gear-gloves'),
};

const GROUND_Y = 668;
const PX_PER_CM = 1.6;
const BOSS_THROW_MS = 8500;

let dict = {};
let flow = 'ready'; // ready | playing | paused | ended
let soundOn = true;
let demoOn = false;
let demoUntilCleared = 2;
let toastTimer = null;
let runHistory = [];
let worldBest = {};
let unlockedWorld = 0;
let teacherUnlockAll = false;
let recordedThisRun = false;
let runCounter = 0;
let mapWalkTimer = null;
let mapWalkInterval = null;
let touchPadOn = typeof navigator !== 'undefined' && (matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0);
let userToggledPad = false;
let currentLayout = 'desktop';
let chaser = { x: 80, catchCooldown: 0, baseSpeed: 44, speed: 44, maxSpeed: 108, accelPerSec: 1.5 };
let endingAnim = null;
let interactivePlayPending = false;
let bossShards = [];
let bossBroken = false;
let guideOpen = false;

const WORLD_GUIDES = [
  {
    badge: 'WORLD 1 · RATIO BASICS',
    title: 'World 1 · Sunlit Meadow',
    sub: 'Pass 7 blocks by scaling your hero height!',
    items: [
      { icon: '🎯', label: 'Goal:', text: 'Clear all 7 blocks (holes, brick walls, exact laser gates, air jump blocks & speed gate) to reach the flag.' },
      { icon: '📐', label: 'Math Rule:', text: 'New height = Old height × (a / b). Shrink (a < b) for low holes & fast speed; grow (a > b) to smash walls.' },
      { icon: '🎮', label: 'Controls:', text: 'Move with ◀ ▶ / A D (or Touch Pad), Jump with Space, pick ratios with keys 1–4, then Go →.' },
    ],
  },
  {
    badge: 'WORLD 2 · 3-TERM RATIOS',
    title: 'World 2 · Stormy Woods',
    sub: 'Combine ratios & outrun the Storm Beast!',
    items: [
      { icon: '🐺', label: 'Storm Beast:', text: 'A Beast runs from start to finish and gradually speeds up! Clear blocks quickly to stay ahead.' },
      { icon: '📐', label: 'Math Rule:', text: 'Join two ratios (H : M and M : T) by matching M into H : M : T, then pick the ratio T : H.' },
      { icon: '⚡', label: 'Speed Tip:', text: 'Shorter heroes run faster (8 m/s)! Jump with Space at air blocks and press 1–4 to scale quickly.' },
    ],
  },
  {
    badge: 'WORLD 3 · COOKING RATIOS',
    title: 'World 3 · Monster Kitchen',
    sub: 'Mix exact Egg : Water : Milk recipes for the Monster!',
    items: [
      { icon: '🍳', label: 'Goal:', text: 'Cook 5 dishes with exact volumes (each scoop = 25 mL). Watch your hearts and total scoops!' },
      { icon: '📐', label: 'Math Rule:', text: 'Read the clue (Total, Given Part, Difference, or Combined Ratio) to find 1 part first, then find Egg, Water & Milk.' },
      { icon: '🥄', label: 'Controls:', text: 'Press +25 Egg [1], +25 Water [2], +25 Milk [3], Clear [4] to reset bowl, and Serve! [Enter].' },
    ],
  },
  {
    badge: 'WORLD 4 · BOSS BATTLE',
    title: 'World 4 · Boss Castle',
    sub: 'Defeat the Iron Scale Golem with exact ratio gear!',
    items: [
      { icon: '🛡', label: 'Switch Weapon:', text: 'Use Reflective Shield [Q] for incoming Bombs, and Absorb Gloves [E] for Healing Potions.' },
      { icon: '📐', label: 'Exact Target:', text: 'Scale each item to the exact Armor Weak Point (or Rate × Time) or Safe Dose — too strong overcharges (-12 HP)!' },
      { icon: '⚔', label: 'Controls:', text: 'Pick Shield [Q] or Gloves [E], scale with keys 1–4, then click Reflect! / Absorb! [Enter] before it hits.' },
    ],
  },
];

function nextRandomSeed() {
  if (query.has('seed')) return initialSeed;
  runCounter += 1;
  const cur = kernel.S?.seed || 1;
  let next = ((Date.now() ^ Math.imul(runCounter, 2654435761)) >>> 0);
  if (next <= 1 || next === cur) next = ((cur + 97 + runCounter * 131) >>> 0);
  if (next <= 1) next = 2;
  return next;
}

// Session timer state
let elapsedMs = 0;
let lastFrameTime = null;

// Platformer physics & juice state
const keys = { left: false, right: false, jump: false };
let hero = {
  x: 200,
  y: GROUND_Y,
  vx: 0,
  vy: 0,
  onGround: true,
  facing: 1,
  animH: 60,
  squash: 0,
  walkPhase: 0,
  bonkCooldown: 0,
  hurtFlash: 0,
};
let camX = 0;
let shake = 0;
let hitStopFrames = 0;
let particles = [];
let debris = [];
let shockwaves = [];
let dustClouds = [];
let wallShake = {};
let floaters = [];
let bonusCoins = [];

// World 2 Stormy Woods rain & lightning state
const raindrops = Array.from({ length: 85 }, (_, i) => ({
  x: (i * 173) % 1280,
  y: (i * 97) % 720,
  len: 16 + (i % 4) * 5,
  speed: 12 + (i % 5) * 2.4,
}));
let lightningTimerMs = 2400;
let lightningFlash = 0;
let lightningBolt = [];

// World 3 Kitchen animation state
let kitchenAnim = { monsterBounce: 0, monsterShake: 0, serveAnim: null };

// World 4 Moving Boss Battle state
let bossPosX = 920;
let bossThrowStartX = 920;
let bossThrowT = 0; // 0 (boss hand) -> 1 (reaches hero)
let bossAnim = { shake: 0, hurtFlash: 0, healGlow: 0, itemPop: 0, throwWindup: 0 };
let reflectedProj = null;

const HIST_KEY = 'scale-hopper:last5';
const BEST_KEY = 'scale-hopper:world-best';
const UNLOCK_KEY = 'scale-hopper:unlocked-world';

function loadJSON(key, fallback) {
  try {
    const raw = JSON.parse(localStorage.getItem(key) || 'null');
    return raw ?? fallback;
  } catch { return fallback; }
}
function saveHistory(entry) {
  runHistory = [entry, ...runHistory].slice(0, 5);
  try { localStorage.setItem(HIST_KEY, JSON.stringify(runHistory)); } catch {}
}
function saveWorldBest(worldId, stars, sec) {
  const cur = worldBest[worldId];
  worldBest[worldId] = {
    stars: Math.max(cur?.stars || 0, stars),
    bestSec: cur?.bestSec != null ? Math.min(cur.bestSec, sec) : sec,
  };
  try { localStorage.setItem(BEST_KEY, JSON.stringify(worldBest)); } catch {}
}
function saveUnlockedWorld(maxId) {
  unlockedWorld = Math.max(unlockedWorld, Math.min(3, maxId));
  try { localStorage.setItem(UNLOCK_KEY, String(unlockedWorld)); } catch {}
}
function maxAccessibleWorld() {
  return teacherUnlockAll ? 3 : unlockedWorld;
}

window.__GA__ = G;
window.__GA_READY__ = false;
const rawStep = G.step;
G.step = (action) => {
  if (flow === 'paused') return false;
  if (flow === 'ready') startRun(false, false);
  if (guideOpen) guideOpen = false;
  return rawStep(action);
};

const t = (key, vars = {}) =>
  (dict[key] ?? key).replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''));

function formatTime(ms) {
  const sec = Math.max(0, Math.floor(ms / 1000));
  const m = String(Math.floor(sec / 60)).padStart(2, '0');
  const s = String(sec % 60).padStart(2, '0');
  return `${m}:${s}`;
}

const THEME_BY_WORLD = ['meadow', 'storm', 'kitchen', 'boss'];

function syncMusic() {
  if (!soundOn || flow === 'paused' || flow === 'ending' || flow === 'ended') {
    setMusicEnabled(false);
    return;
  }
  setMusicEnabled(true);
  if (flow === 'ready') {
    setMusicTheme('map');
  } else {
    const wId = kernel.S?.worldId ?? 0;
    setMusicTheme(THEME_BY_WORLD[wId] || 'meadow');
  }
}

function syncResponsiveLayout(vw, vh) {
  let next = 'desktop';
  if (vh > vw && vw <= 820) next = 'portrait-deck';
  else if (vw > vh && vh <= 500) next = 'phone-land';

  if (next !== currentLayout) {
    currentLayout = next;
    document.documentElement.dataset.layout = next;
    const isMobileHost = next === 'portrait-deck' || next === 'phone-land';
    const topbar = $('#mobile-topbar');
    const deck = $('#mobile-deck');
    const modalHost = $('#modal-host');
    const readyEl = $('#ready');

    if (isMobileHost && topbar && deck && modalHost) {
      if (!userToggledPad) touchPadOn = true;
      topbar.append($('#hud-strip'));
      deck.append($('#btn-unlock-all'), $('#map-footer'), $('#objects'), $('#touch-controls'));
      modalHost.append($('#guide'), $('#menu'), $('#end'));
    } else if (readyEl) {
      stage.append($('#hud-strip'), $('#touch-controls'), $('#objects'), $('#guide'), $('#menu'), $('#end'));
      readyEl.append($('#btn-unlock-all'), $('#map-footer'));
    }
  }
  return currentLayout;
}

function fitStage() {
  const vp = $('#viewport');
  const vv = window.visualViewport;
  const vw = vv ? vv.width : (vp ? vp.clientWidth : window.innerWidth);
  const vh = vv ? vv.height : (vp ? vp.clientHeight : window.innerHeight);
  const layout = syncResponsiveLayout(vw, vh);

  if (layout === 'portrait-deck') {
    const scale = Math.max(0.2, Math.min(vw / 1280, (vh * 0.48) / 800));
    stage.style.transform = `scale(${scale})`;
    stage.style.marginBottom = `${Math.round((scale - 1) * 800)}px`;
  } else {
    const scale = Math.max(0.2, Math.min(vw / 1280, vh / 800));
    stage.style.transform = `translate(-50%, -50%) scale(${scale})`;
    stage.style.marginBottom = '';
  }

  if (vp) {
    const wId = kernel.S?.worldId ?? 0;
    vp.style.backgroundColor = flow === 'ready'
      ? '#1d2733'
      : wId === 1 ? '#152030' : wId === 2 ? '#291c15' : wId === 3 ? '#171224' : '#1b2b38';
  }
}

function showToast(msg, ok = true) {
  const el = $('#news');
  if (!msg) { el.hidden = true; return; }
  el.textContent = msg;
  const extra = flow === 'ready' ? ' map-active' : (demoOn ? ' demo-active' : '');
  el.className = (ok ? 'ok' : 'err') + extra;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 1900);
}

function initCoins(S) {
  bonusCoins = [];
  if (S.mode === 'boss' || S.mode === 'cook') return;
  S.obstacles.forEach((ob, idx) => {
    const baseX = ob.x - 240;
    for (let i = 0; i < 3; i++) {
      bonusCoins.push({
        x: baseX + i * 54,
        y: GROUND_Y - 125 - (i === 1 ? 34 : 0),
        taken: false,
        phase: idx + i * 0.7,
      });
    }
  });
}

function resetHeroToState(S) {
  if (S.mode === 'boss') {
    hero.x = 240;
    hero.y = GROUND_Y;
    hero.vx = 0;
    hero.vy = 0;
    hero.onGround = true;
    hero.facing = 1;
    hero.animH = 84;
    hero.squash = 0;
    hero.bonkCooldown = 0;
    hero.hurtFlash = 0;
    camX = 0;
    bossPosX = 920;
    bossThrowStartX = 920;
    bossThrowT = 0;
    bossAnim = { shake: 0, hurtFlash: 0, healGlow: 0, itemPop: 0, throwWindup: 14 };
    reflectedProj = null;
    bossBroken = false;
    bossShards = [];
  } else if (S.mode === 'cook') {
    hero.x = 240;
    hero.y = GROUND_Y;
    hero.animH = 75;
    camX = 0;
    kitchenAnim = { monsterBounce: 0, monsterShake: 0, serveAnim: null };
  } else {
    const cur = S.obstacles[S.index];
    const prevX = S.index > 0 ? S.obstacles[S.index - 1].x + 110 : (S.worldId === 1 ? 300 : 180);
    hero.x = cur ? Math.min(prevX, cur.x - 210) : (S.obstacles.at(-1)?.x || 520) + 180;
    hero.y = GROUND_Y;
    hero.vx = 0;
    hero.vy = 0;
    hero.onGround = true;
    hero.facing = 1;
    hero.animH = S.height;
    hero.squash = 0;
    hero.bonkCooldown = 0;
    hero.hurtFlash = 0;
    camX = Math.max(0, hero.x - 320);
    chaser = { x: 80, catchCooldown: 0, baseSpeed: 44, speed: 44, maxSpeed: 108, accelPerSec: 1.5 };
  }
  endingAnim = null;
  particles = [];
  debris = [];
  shockwaves = [];
  dustClouds = [];
  wallShake = {};
  floaters = [];
  initCoins(S);
}

function spawnWallCrash(x, y) {
  if (reducedMotion.matches) return;
  hitStopFrames = 4;
  shake = 18;
  shockwaves.push({ x, y: y - 110, r: 14, maxR: 165, life: 1.0, color: '#fff3d1' });
  shockwaves.push({ x, y: y - 110, r: 8, maxR: 115, life: 0.9, color: '#ffe066' });
  for (let i = 0; i < 36; i++) {
    const isCap = i < 6;
    const col = isCap ? '#9c96a4' : (i % 3 === 0 ? '#c45b3b' : i % 3 === 1 ? '#e07a52' : '#8f3923');
    debris.push({
      x: x + (Math.random() - 0.5) * 64,
      y: y - 20 - Math.random() * 200,
      vx: 2.0 + (Math.random() - 0.25) * 11,
      vy: -4.5 - Math.random() * 9.5,
      w: 12 + Math.floor(Math.random() * 10),
      h: 9 + Math.floor(Math.random() * 7),
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.38,
      color: col,
      bounces: 0,
      life: 1.35,
    });
  }
  for (let i = 0; i < 10; i++) {
    dustClouds.push({
      x: x + (Math.random() - 0.5) * 70,
      y: y - 25 - Math.random() * 170,
      vx: (Math.random() - 0.3) * 3.5,
      vy: -0.8 - Math.random() * 2.2,
      r: 14 + Math.random() * 18,
      life: 1.0,
    });
  }
}

function spawnBonkSparks(x, y) {
  if (reducedMotion.matches) return;
  shake = 11;
  hero.hurtFlash = 14;
  shockwaves.push({ x, y: y - 70, r: 10, maxR: 68, life: 0.8, color: '#ff8593' });
  for (let i = 0; i < 14; i++) {
    const ang = (Math.PI * 2 * i) / 14;
    particles.push({
      x, y: y - 70,
      vx: Math.cos(ang) * (2.5 + Math.random() * 4),
      vy: Math.sin(ang) * (2.5 + Math.random() * 4),
      size: 7 + Math.floor(Math.random() * 5),
      color: i % 2 === 0 ? '#ffe066' : '#ff6b7a',
      life: 0.75,
      gravity: 0.12,
    });
  }
}

function spawnBurst(x, y, color, count = 14) {
  if (reducedMotion.matches) return;
  for (let i = 0; i < count; i++) {
    const ang = (Math.PI * 2 * i) / count + Math.random() * 0.3;
    const sp = 1.6 + Math.random() * 4.2;
    particles.push({
      x, y,
      vx: Math.cos(ang) * sp,
      vy: Math.sin(ang) * sp - 1.5,
      size: 6 + Math.floor(Math.random() * 5),
      color,
      life: 0.9,
      gravity: 0.12,
    });
  }
}

function addFloater(x, y, text, color = '#fff3d1') {
  floaters.push({ x, y, text, color, life: 1.0 });
}

function triggerLightning() {
  if (reducedMotion.matches) return;
  lightningFlash = 12;
  const startX = 160 + Math.random() * 960;
  lightningBolt = [{ x: startX, y: 0 }];
  let cx = startX;
  let cy = 0;
  while (cy < 420) {
    cx += (Math.random() - 0.5) * 76;
    cy += 38 + Math.random() * 44;
    lightningBolt.push({ x: cx, y: cy });
  }
  if (soundOn && flow === 'playing') playCue('thunder');
}

// --- Overworld Map Rendering & Ambient Animation ---
const mapSmoke = Array.from({ length: 8 }, (_, i) => ({ phase: i * 0.125 }));
const mapRain = Array.from({ length: 34 }, (_, i) => ({
  x: 315 + ((i * 53) % 360),
  y: 120 + ((i * 41) % 190),
  len: 8 + (i % 3) * 4,
  speed: 3.6 + (i % 4) * 0.7,
}));
const mapSparkles = Array.from({ length: 22 }, (_, i) => ({
  x: (i < 12 ? 40 + ((i * 71) % 390) : 780 + ((i * 83) % 450)),
  y: (i < 12 ? 470 + ((i * 47) % 240) : 440 + ((i * 53) % 270)),
  phase: i * 0.65,
}));

function drawMapAmbient(now) {
  if (!mctx || flow !== 'ready' || reducedMotion.matches) return;
  mctx.clearRect(0, 0, 1280, 800);
  mctx.imageSmoothingEnabled = false;

  // 1. Coastal wave sparkles & sailboat ripples
  for (const s of mapSparkles) {
    const alpha = 0.25 + 0.55 * Math.max(0, Math.sin(now / 420 + s.phase));
    mctx.fillStyle = `rgba(255, 249, 235, ${alpha.toFixed(2)})`;
    mctx.fillRect(Math.round(s.x), Math.round(s.y), 6, 3);
  }
  for (const [bx, by, ph] of [[112, 344, 0], [92, 558, 1.8]]) {
    const rw = 16 + Math.round(Math.sin(now / 360 + ph) * 6);
    mctx.fillStyle = 'rgba(255, 249, 235, 0.45)';
    mctx.fillRect(bx - rw, by, rw * 2, 2);
  }

  // 2. Boss Castle waterfall shimmer (x ~ 810, y ~ 266..330)
  for (let i = 0; i < 6; i++) {
    const wy = 266 + ((now / 26 + i * 11) % 62);
    const wx = 806 + (i % 3) * 7;
    mctx.fillStyle = 'rgba(224, 248, 255, 0.75)';
    mctx.fillRect(Math.round(wx), Math.round(wy), 4, 8);
  }

  // 3. Stormy Woods rain & periodic lightning pulse (x = 300..690, y = 115..320)
  mctx.strokeStyle = 'rgba(205, 235, 255, 0.55)';
  mctx.lineWidth = 1.5;
  mctx.beginPath();
  for (const r of mapRain) {
    const rx = 315 + ((r.x - 315 + (now * r.speed * 0.015)) % 360);
    const ry = 122 + ((r.y - 122 + (now * r.speed * 0.045)) % 185);
    mctx.moveTo(rx, ry);
    mctx.lineTo(rx - 3, ry + r.len);
  }
  mctx.stroke();

  const boltCycle = now % 3400;
  if (boltCycle < 240) {
    const flashAlpha = (1 - boltCycle / 240) * 0.42;
    mctx.fillStyle = `rgba(255, 248, 185, ${flashAlpha.toFixed(2)})`;
    mctx.beginPath();
    mctx.ellipse(575, 185, 85, 45, 0, 0, Math.PI * 2);
    mctx.fill();
  }

  // 4. Kitchen cottage drifting chimney smoke (x ~ 862, y ~ 410)
  for (const sm of mapSmoke) {
    const p = ((now / 2800) + sm.phase) % 1;
    const sx = 860 + p * 34 + Math.sin(p * 6) * 4;
    const sy = 415 - p * 68;
    const sr = 5 + p * 8;
    mctx.fillStyle = `rgba(251, 246, 233, ${((1 - p) * 0.52).toFixed(2)})`;
    mctx.beginPath();
    mctx.arc(Math.round(sx), Math.round(sy), sr, 0, Math.PI * 2);
    mctx.fill();
  }

  // 5. Boss Castle flickering wall torches & rising embers
  const torches = [[895, 162], [952, 166], [998, 224], [1072, 236], [1144, 178]];
  for (let i = 0; i < torches.length; i++) {
    const [tx, ty] = torches[i];
    const r = 10 + Math.sin(now / 110 + i * 1.4) * 3;
    mctx.fillStyle = 'rgba(255, 204, 77, 0.36)';
    mctx.beginPath();
    mctx.arc(tx, ty, r, 0, Math.PI * 2);
    mctx.fill();
    const ey = ty - ((now / 30 + i * 9) % 24);
    mctx.fillStyle = 'rgba(255, 230, 128, 0.78)';
    mctx.fillRect(tx + ((i % 2) * 4 - 2), Math.round(ey), 3, 3);
  }

  // 6. Gliding pixel seabirds across upper left sky
  for (let i = 0; i < 3; i++) {
    const bx = 40 + ((now / 42 + i * 110) % 340);
    const by = 112 + i * 24 + Math.sin(now / 300 + i) * 5;
    const flap = Math.sin(now / 120 + i) > 0 ? -3 : 3;
    mctx.strokeStyle = '#3a2736';
    mctx.lineWidth = 2;
    mctx.beginPath();
    mctx.moveTo(bx - 7, by + flap);
    mctx.lineTo(bx, by);
    mctx.lineTo(bx + 7, by + flap);
    mctx.stroke();
  }

  // 7. Glowing trail bead gliding between unlocked plazas
  const limit = maxAccessibleWorld();
  if (limit >= 1) {
    const seg = Math.floor(now / 1800) % limit;
    const tBead = (now % 1800) / 1800;
    const a = RULES.WORLDS[seg].mapPos;
    const b = RULES.WORLDS[seg + 1].mapPos;
    const gx = ((a.x + (b.x - a.x) * tBead) / 100) * 1280;
    const gy = ((a.y + (b.y - a.y) * tBead) / 100) * 800 - 20;
    mctx.fillStyle = 'rgba(255, 224, 102, 0.85)';
    mctx.beginPath();
    mctx.arc(gx, gy, 5, 0, Math.PI * 2);
    mctx.fill();
  }
}

function animateMapHeroWalk() {
  const heroEl = $('#map-hero');
  if (!heroEl || reducedMotion.matches) return;
  clearInterval(mapWalkInterval);
  clearTimeout(mapWalkTimer);
  let step = 0;
  mapWalkInterval = setInterval(() => {
    step += 1;
    heroEl.src = step % 2 === 0 ? 'assets/gen/hero-run1.png' : 'assets/gen/hero-run2.png';
  }, 95);
  mapWalkTimer = setTimeout(() => {
    clearInterval(mapWalkInterval);
    heroEl.src = 'assets/gen/hero-idle.png';
  }, 380);
}

function selectWorld(worldId, randomize = true) {
  const prevWorld = RULES.selectedWorld;
  RULES.selectedWorld = worldId;
  elapsedMs = 0;
  G.reset(randomize ? nextRandomSeed() : initialSeed);
  resetHeroToState(kernel.S);
  const wMeta = RULES.WORLDS[worldId] ?? RULES.WORLDS[0];
  $('#start').textContent = worldId === 0 ? t('start') : t('startWorld');
  $('#mf-world-name').textContent = wMeta.name;
  const best = worldBest[wMeta.id];
  const bestText = best?.bestSec != null
    ? `Best: ${formatTime(best.bestSec * 1000)} (${'★'.repeat(best.stars)})`
    : `Target: 3★ ≤ ${wMeta.star3Sec}s`;
  $('#mf-world-sub').textContent = `${wMeta.sub} · ${bestText}`;
  renderWorldMap();
  if (randomize && prevWorld !== worldId) animateMapHeroWalk();
  renderUI();
}

function renderWorldMap() {
  const nodesWrap = $('#map-nodes');
  if (!nodesWrap) return;
  nodesWrap.replaceChildren();
  const limit = maxAccessibleWorld();

  RULES.WORLDS.forEach((w) => {
    const locked = w.id > limit;
    const selected = RULES.selectedWorld === w.id;
    const best = worldBest[w.id];
    const stars = best?.stars || 0;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = `map-node-${w.id}`;
    btn.className = 'map-node' + (selected ? ' selected' : '') + (locked ? ' locked' : '');
    btn.style.left = `${w.mapPos.x}%`;
    btn.style.top = `${w.mapPos.y}%`;
    btn.setAttribute('aria-disabled', String(locked));
    btn.innerHTML = `
      <div class="mn-top">${locked ? '🔒 ' : ''}${w.shortName}</div>
      <div class="mn-stars">${locked ? 'Locked' : '★'.repeat(stars) + '☆'.repeat(3 - stars)}</div>
    `;
    btn.onclick = () => {
      if (locked) {
        showToast(t('lockedMsg', { prev: w.id }), false);
        if (soundOn) playCue('bonk');
        return;
      }
      selectWorld(w.id, true);
    };
    nodesWrap.append(btn);
  });

  const activeWorld = RULES.WORLDS[RULES.selectedWorld] ?? RULES.WORLDS[0];
  const heroEl = $('#map-hero');
  if (heroEl && activeWorld) {
    heroEl.style.left = `${activeWorld.mapPos.x}%`;
    heroEl.style.top = `calc(${activeWorld.mapPos.y}% - 30px)`;
  }

  const unlockBtn = $('#btn-unlock-all');
  if (unlockBtn) {
    unlockBtn.textContent = teacherUnlockAll ? '🔓 All Open' : '🔒 Progression';
  }
}

function updateDemoGuide(S) {
  document.querySelectorAll('.demo-focus').forEach((el) => el.classList.remove('demo-focus'));
  const bar = $('#demo-bar');
  if (!demoOn || flow !== 'playing' || guideOpen || !S) {
    bar.hidden = true;
    return;
  }

  // World 3 Cooking Demo
  if (S.mode === 'cook') {
    if (S.good >= 1 || S.good >= S.target) {
      demoOn = false;
      bar.hidden = true;
      showToast(t('demoDone'), true);
      return;
    }
    const order = S.orders[S.orderIdx];
    if (!order) { bar.hidden = true; return; }
    let text = '';
    let focusEl = null;
    if (S.bowl.e > order.req.e || S.bowl.w > order.req.w || S.bowl.m > order.req.m) {
      focusEl = $('#btn-scale-3');
      text = 'Too much in the bowl! Click Clear ↺ to start fresh.';
    } else if (S.bowl.e < order.req.e) {
      focusEl = $('#btn-scale-0');
      text = `${order.clueLine1} (${order.clueLine2}) → Click +25 Egg (${S.bowl.e}/${order.req.e} mL)!`;
    } else if (S.bowl.w < order.req.w) {
      focusEl = $('#btn-scale-1');
      text = `Now add Water (${S.bowl.w}/${order.req.w} mL) → Click +25 Water!`;
    } else if (S.bowl.m < order.req.m) {
      focusEl = $('#btn-scale-2');
      text = `Now add Milk (${S.bowl.m}/${order.req.m} mL) → Click +25 Milk!`;
    } else {
      focusEl = $('#btn-advance');
      text = `Exact mix (${order.req.e}:${order.req.w}:${order.req.m})! Click Serve! →`;
    }
    $('#demo-text').textContent = text;
    bar.hidden = false;
    if (focusEl && !focusEl.disabled) focusEl.classList.add('demo-focus');
    return;
  }

  // World 4 Moving Boss Demo
  if (S.mode === 'boss') {
    if (S.bossTurn >= 2) {
      demoOn = false;
      bar.hidden = true;
      showToast(t('demoDone'), true);
      return;
    }
    const item = S.fallingItem;
    if (!item) { bar.hidden = true; return; }
    let text = '';
    let focusEl = null;
    const needShield = item.kind === 'bomb';
    const wrongGear = (needShield && S.gear !== 'shield') || (!needShield && S.gear !== 'gloves');
    if (wrongGear) {
      focusEl = needShield ? $('#btn-gear-shield') : $('#btn-gear-gloves');
      text = needShield
        ? 'Bomb incoming! Switch to Reflective Shield [Q]!'
        : 'Heal incoming! Switch to Absorb Gloves [E]!';
    } else if (item.curVal !== item.targetVal) {
      let bestSlot = 0;
      let bestDiff = Infinity;
      item.ratios.forEach(([n, d], i) => {
        const val = RULES.applyItemRatio(item.baseVal, n, d);
        const diff = Math.abs(val - item.targetVal);
        if (diff < bestDiff) { bestDiff = diff; bestSlot = i; }
      });
      const [n, d] = item.ratios[bestSlot];
      focusEl = $(`#btn-scale-${bestSlot}`);
      const hint = item.rateClue ? `${item.rateClue.rate}×${item.rateClue.time}=${item.targetVal}` : `${item.targetVal}`;
      text = `Need exact ${hint} HP (base ${item.baseVal})! Click ${n}:${d}!`;
    } else {
      focusEl = $('#btn-advance');
      text = needShield
        ? `Exact armor break ${item.curVal} HP! Click Reflect! →`
        : `Exact safe heal +${item.curVal} HP! Click Absorb! →`;
    }
    $('#demo-text').textContent = text;
    bar.hidden = false;
    if (focusEl && !focusEl.disabled) focusEl.classList.add('demo-focus');
    return;
  }

  // Worlds 1 & 2 Size Demo
  if (S.good >= demoUntilCleared || S.good >= S.target) {
    demoOn = false;
    bar.hidden = true;
    showToast(t('demoDone'), true);
    return;
  }

  const cur = S.obstacles[S.index];
  if (!cur) { bar.hidden = true; return; }
  const sat = RULES.obstacleSatisfied(S.height, cur);
  const unit = S.unit || 'cm';
  let text = '';
  let focusEl = null;

  if (sat) {
    if (cur.type === 'hole') text = `You are ${S.height} ${unit} (≤ ${cur.maxH})! Hold → or click Go →!`;
    else if (cur.type === 'wall') text = `You are ${S.height} ${unit}! Hold → or click Go → to SMASH!`;
    else if (cur.type === 'exact') text = `Exact ${S.height} ${unit}! Hold → or click Go →!`;
    else if (cur.type === 'air') text = `Ready at ${S.height} ${unit}! Press Space or click Go →!`;
    else text = `Fast ${S.speed} m/s! Hold → or click Go →!`;
    focusEl = $('#btn-advance');
  } else {
    const plan = RULES.shortestPlan(S.height, cur);
    if (plan && plan.length > 0) {
      const slot = plan[0];
      const [n, d] = cur.ratios[slot];
      const nextH = RULES.applyRatio(S.height, n, d);
      focusEl = $(`#btn-scale-${slot}`);
      if (cur.clue) {
        const [a, b] = cur.clue.hm;
        const [c, dd] = cur.clue.mt;
        const [x, y, z] = cur.clue.combined;
        text = `H:M=${a}:${b}, M:T=${c}:${dd} → H:M:T=${x}:${y}:${z}. Click ${n}:${d} → ${nextH} cm!`;
      } else if (cur.type === 'hole') {
        text = `Need ≤ ${cur.maxH} ${unit} (now ${S.height}). Click ${n} : ${d} → ${nextH} ${unit}!`;
      } else if (cur.type === 'wall') {
        text = `Need ≥ ${cur.minH} ${unit} (now ${S.height}). Click ${n} : ${d} → ${nextH} ${unit}!`;
      } else if (cur.type === 'exact' || (cur.type === 'air' && cur.exactH)) {
        text = `Need = ${cur.exactH} ${unit} (now ${S.height}). Click ${n} : ${d} → ${nextH} ${unit}!`;
      } else if (cur.type === 'air') {
        text = `Air block ≤ ${cur.maxH} ${unit}. Click ${n} : ${d} → ${nextH} ${unit}!`;
      } else {
        text = `Gate needs ${cur.minSpeed} m/s (${cur.dist}m / ${cur.time}s). Click ${n} : ${d}!`;
      }
    }
  }

  $('#demo-text').textContent = text;
  bar.hidden = false;
  if (focusEl && !focusEl.disabled) focusEl.classList.add('demo-focus');
}

function spawnBossBreakShards(bx) {
  bossBroken = true;
  bossShards = [];
  for (let i = 0; i < 28; i++) {
    const isGear = i % 3 === 0;
    bossShards.push({
      x: bx + (Math.random() - 0.5) * 110,
      y: GROUND_Y - 40 - Math.random() * 210,
      vx: (Math.random() - 0.5) * 11.5,
      vy: -4.5 - Math.random() * 9.5,
      size: isGear ? 16 + (i % 3) * 4 : 13 + (i % 4) * 3,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.36,
      isGear,
      color: isGear ? '#e8b931' : (i % 2 === 0 ? '#9c96a4' : '#6a627d'),
      bounces: 0,
    });
  }
  shockwaves.push({ x: bx, y: GROUND_Y - 145, r: 16, maxR: 220, life: 1.0, color: '#fff3d1' });
  shockwaves.push({ x: bx, y: GROUND_Y - 145, r: 10, maxR: 160, life: 0.95, color: '#ffe066' });
  for (let i = 0; i < 12; i++) {
    dustClouds.push({
      x: bx + (Math.random() - 0.5) * 120,
      y: GROUND_Y - 40 - Math.random() * 190,
      vx: (Math.random() - 0.5) * 2.8,
      vy: -0.9 - Math.random() * 2.2,
      r: 18 + Math.random() * 22,
      life: 1.2,
    });
  }
}

function triggerEndingAnimation(S, st) {
  const won = st === 'won';
  flow = 'ending';
  interactivePlayPending = false;
  demoOn = false;
  showToast('');
  const confetti = [];
  for (let i = 0; i < (won ? 64 : 24); i++) {
    confetti.push({
      x: 160 + Math.random() * 960,
      y: won ? -20 - Math.random() * 240 : 120 + Math.random() * 200,
      vx: (Math.random() - 0.5) * 4.5,
      vy: won ? (3.2 + Math.random() * 4.2) : (1.2 + Math.random() * 2.4),
      size: 7 + Math.floor(Math.random() * 6),
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.25,
      color: won
        ? ['#ffe066', '#5da657', '#7cc6e8', '#ff8593', '#fff3d1'][i % 5]
        : ['#ff6b7a', '#7d7985', '#ffe066'][i % 3],
    });
  }
  const isBossWin = S.mode === 'boss' && won;
  if (isBossWin) {
    shake = 22;
    spawnBossBreakShards(bossPosX);
  }
  endingAnim = {
    outcome: won ? 'won' : 'lost',
    t: 0,
    durMs: isBossWin ? 2400 : 1450,
    fireworkStep: 0,
    banner: won
      ? (S.mode === 'boss' ? '★ BOSS DEFEATED! ★' : S.mode === 'cook' ? '★ MONSTER HAPPY! ★' : '★ STAGE CLEAR! ★')
      : '✕ TRY AGAIN! ✕',
    confetti,
  };
  if (soundOn) playCue(won ? 'won' : 'lost');
}

function renderUI() {
  const S = kernel.S;
  if (!S) return;
  const st = G.status();
  if (st !== 'playing' && flow === 'playing') {
    if (interactivePlayPending && !query.has('fast') && !reducedMotion.matches) {
      triggerEndingAnimation(S, st);
    } else {
      interactivePlayPending = false;
      flow = 'ended';
      openEndScreen(S, st);
    }
  }
  document.documentElement.dataset.gaState = flow === 'ending' ? 'ended' : flow;
  document.documentElement.dataset.gaFlow = flow === 'playing' ? 'on' : 'off';

  const heartsStr = '♥'.repeat(S.hearts) + '♡'.repeat(Math.max(0, S.maxHearts - S.hearts));
  $('#val-hearts').textContent = heartsStr;
  $('#chip-hearts').dataset.gaLevel = S.hearts <= 1 ? 'danger' : 'ok';

  if (S.mode === 'cook') {
    const order = S.orders[S.orderIdx];
    const sum = S.bowl.e + S.bowl.w + S.bowl.m;
    const showsTotal = order && order.clueLine2.startsWith('Total');
    $('#val-height').textContent = showsTotal ? `${sum}/${order.totalMl} mL` : `${sum} mL`;
    $('#val-speed').textContent = order ? order.ratio.join(' : ') : 'Done!';
    $('#val-charges').textContent = String(S.charges);
    $('#val-progress').textContent = `${S.good}/${S.target}`;
  } else if (S.mode === 'boss') {
    $('#val-height').textContent = `♥ ${S.playerHp}`;
    $('#val-speed').textContent = `Boss ${S.bossHp}`;
    $('#val-charges').textContent = `${S.maxBossTurns - S.bossTurn}`;
    $('#val-progress').textContent = `${Math.max(0, S.maxBossHp - S.bossHp)}/${S.maxBossHp}`;
  } else {
    $('#val-height').textContent = `${S.height} ${S.unit || 'cm'}`;
    $('#val-speed').textContent = `${S.speed} m/s`;
    $('#val-charges').textContent = String(S.charges);
    $('#val-progress').textContent = `${S.good}/${S.target}`;
  }

  $('#chip-charges').dataset.gaLevel = S.charges <= 2 ? 'danger' : 'ok';
  $('#val-timer').textContent = formatTime(elapsedMs);
  $('#val-coins').textContent = String(S.coins);
  $('#btn-sound').textContent = soundOn ? '🔊' : '🔇';
  $('#btn-sound').setAttribute('aria-pressed', String(soundOn));
  const padChip = $('#btn-pad');
  if (padChip) {
    padChip.setAttribute('aria-pressed', String(touchPadOn));
    padChip.style.background = touchPadOn ? '#dff5e3' : '#fbf6e9';
  }
  const touchDock = $('#touch-controls');
  if (touchDock) {
    touchDock.hidden = !(touchPadOn && flow === 'playing' && !guideOpen && S.mode === 'size');
  }

  // Boss Weapon Switch Dock
  const gearDock = $('#gear-dock');
  if (gearDock) {
    gearDock.hidden = !(S.mode === 'boss' && flow === 'playing' && !guideOpen);
    $('#btn-gear-shield').classList.toggle('active', S.gear === 'shield');
    $('#btn-gear-gloves').classList.toggle('active', S.gear === 'gloves');
    $('#btn-gear-shield').setAttribute('aria-pressed', String(S.gear === 'shield'));
    $('#btn-gear-gloves').setAttribute('aria-pressed', String(S.gear === 'gloves'));
  }

  const legal = new Set(G.legalActions().map((a) => a.id));
  if (S.mode === 'cook') {
    const cookBtns = [
      { cls: 'cook-egg', label: '+25 Egg', key: '1' },
      { cls: 'cook-water', label: '+25 Water', key: '2' },
      { cls: 'cook-milk', label: '+25 Milk', key: '3' },
      { cls: 'cook-clear', label: 'Clear ↺', key: '4' },
    ];
    for (let i = 0; i < 4; i++) {
      const btn = $(`#btn-scale-${i}`);
      const cfg = cookBtns[i];
      btn.className = `ratio-btn ${cfg.cls}`;
      btn.innerHTML = `${cfg.label} <span class="ratio-key">${cfg.key}</span>`;
      btn.disabled = flow !== 'playing' || !legal.has(`scale-${i}`);
      btn.setAttribute('aria-label', cfg.label);
    }
    const order = S.orders[S.orderIdx];
    const readyCook = Boolean(order && RULES.cookMatched(S.bowl, order));
    const advBtn = $('#btn-advance');
    advBtn.textContent = 'Serve! →';
    advBtn.disabled = flow !== 'playing' || !legal.has('advance');
    advBtn.classList.toggle('ready-glow', readyCook && flow === 'playing');
  } else {
    const ratios = S.mode === 'boss' ? S.fallingItem?.ratios : S.obstacles[S.index]?.ratios;
    for (let i = 0; i < 4; i++) {
      const btn = $(`#btn-scale-${i}`);
      const pair = ratios?.[i];
      if (pair) {
        const [n, d] = pair;
        const isGrow = n > d;
        btn.className = 'ratio-btn ' + (isGrow ? 'grow' : 'shrink');
        btn.innerHTML = `${isGrow ? '↑' : '↓'} ${n} : ${d} <span class="ratio-key">${i + 1}</span>`;
        btn.disabled = flow !== 'playing' || !legal.has(`scale-${i}`);
        btn.setAttribute('aria-label', `${isGrow ? 'Grow' : 'Shrink'} by ratio ${n} to ${d}`);
      } else {
        btn.disabled = true;
      }
    }

    const advBtn = $('#btn-advance');
    const cur = S.obstacles[S.index];
    const item = S.fallingItem;
    const readyBoss = Boolean(
      item &&
      ((item.kind === 'bomb' && S.gear === 'shield' && item.curVal === item.targetVal) ||
        (item.kind === 'heal' && S.gear === 'gloves' && item.curVal === item.targetVal))
    );
    const readyToPass = S.mode === 'boss'
      ? readyBoss
      : (cur ? RULES.obstacleSatisfied(S.height, cur) : false);
    advBtn.textContent = S.mode === 'boss'
      ? (S.gear === 'shield' ? 'Reflect! →' : 'Absorb! →')
      : 'Go →';
    advBtn.disabled = flow !== 'playing' || !legal.has('advance');
    advBtn.classList.toggle('ready-glow', readyToPass && flow === 'playing');
  }

  $('#ready').hidden = flow !== 'ready';
  const guideEl = $('#guide');
  if (guideEl) guideEl.hidden = !(flow === 'playing' && guideOpen);
  $('#menu').hidden = flow !== 'paused';
  $('#end').hidden = flow !== 'ended';
  fitStage();
  const isMobileHost = currentLayout === 'portrait-deck' || currentLayout === 'phone-land';
  const topbar = $('#mobile-topbar');
  const deck = $('#mobile-deck');
  const modalHost = $('#modal-host');
  const objectsEl = $('#objects');
  const mapFooterEl = $('#map-footer');
  const unlockBtn = $('#btn-unlock-all');
  if (topbar) topbar.hidden = !isMobileHost || flow === 'ready';
  if (deck) deck.hidden = !isMobileHost;
  if (mapFooterEl) mapFooterEl.hidden = flow !== 'ready';
  if (unlockBtn) unlockBtn.hidden = flow !== 'ready';
  if (objectsEl) objectsEl.hidden = isMobileHost ? (flow !== 'playing' || guideOpen) : false;
  if (modalHost) {
    const anyModal = (flow === 'playing' && guideOpen) || flow === 'paused' || flow === 'ended';
    modalHost.hidden = !isMobileHost || !anyModal;
  }
  syncMusic();
  updateDemoGuide(S);
}

function openEndScreen(S, st) {
  const won = st === 'won';
  const wMeta = RULES.WORLDS[S.worldId] ?? RULES.WORLDS[0];
  const sec = Math.max(1, Math.round(elapsedMs / 1000));
  const timeStr = formatTime(elapsedMs);

  if (S.mode === 'cook') $('#end-title').textContent = won ? t('cookWin') : t('cookLoss');
  else if (S.mode === 'boss') $('#end-title').textContent = won ? t('bossWin') : t('bossLoss');
  else $('#end-title').textContent = won ? t('win') : t('loss');

  let cause = won ? t('goalMet', { time: timeStr }) : t('goalMissed', S);
  if (!won) {
    if (S.mode === 'cook') cause = S.hearts <= 0 ? t('causeCookHearts') : t('causeCookCharges');
    else if (S.mode === 'boss') cause = S.playerHp <= 0 ? t('causeBossHp') : t('causeBossTime');
    else if (S.notice === 'beastCaught') cause = t('causeBeast');
    else cause = S.hearts <= 0 ? t('causeHearts') : t('causeCharges');
  }
  $('#end-cause').textContent = cause;
  $('#star-target-note').textContent = `Star Targets: 3★ ≤ ${wMeta.star3Sec}s & Full ♥ · 2★ ≤ ${wMeta.star2Sec}s · 1★ Clear`;

  let stars = 0;
  if (won) {
    const fullHealth = S.mode === 'boss' ? S.playerHp >= 75 : S.hearts === S.maxHearts;
    if (sec <= wMeta.star3Sec && fullHealth) stars = 3;
    else if (sec <= wMeta.star2Sec && (S.mode === 'boss' ? S.playerHp >= 40 : S.hearts >= 2)) stars = 2;
    else stars = 1;
    saveWorldBest(wMeta.id, stars, sec);
    if (wMeta.id < 3) saveUnlockedWorld(wMeta.id + 1);
    renderWorldMap();
  }

  const nextBtn = $('#btn-next-world');
  if (nextBtn) {
    nextBtn.hidden = !(won && wMeta.id < 3);
  }

  $('#tally').innerHTML = `
    <div class="tally-item"><span>${t('statCleared')}</span><b>${S.good}/${S.target}</b></div>
    <div class="tally-item"><span>${t('statTime')}</span><b>${timeStr}</b></div>
    <div class="tally-item"><span>${t('statCoins')}</span><b>${S.coins}</b></div>
    <div class="tally-item"><span>${t('statStars')}</span><b>${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</b></div>
  `;

  if (!recordedThisRun) {
    recordedThisRun = true;
    saveHistory({
      world: wMeta.shortName || wMeta.name,
      outcome: won ? 'Clear' : 'Retry',
      time: timeStr,
      coins: S.coins,
      stars,
    });
  }
  const list = $('#run-history');
  list.replaceChildren();
  runHistory.forEach((r, idx) => {
    const li = document.createElement('li');
    li.innerHTML = `<span>#${idx + 1} · ${r.world} · ${r.outcome}</span><span>⏱${r.time} · ●${r.coins} · ${'★'.repeat(r.stars)}</span>`;
    list.append(li);
  });
}

function handleActionEffect(S) {
  if (S.mode === 'cook') {
    const c = S.lastCook;
    if (!c) return;
    if (c.action === 'add') {
      const col = c.ing === 'e' ? '#f5c23b' : c.ing === 'w' ? '#4db8e8' : '#fff9eb';
      spawnBurst(420, 480, col, 12);
      addFloater(420, 440, `+25 ${c.ing === 'e' ? 'Egg' : c.ing === 'w' ? 'Water' : 'Milk'}`, col);
      if (soundOn) playCue('pour');
    } else if (c.action === 'clear') {
      spawnBurst(420, 520, '#efe3cc', 10);
      addFloater(420, 450, t('bowlCleared'), '#fff3d1');
      if (soundOn) playCue('shrink');
    } else if (c.action === 'serve') {
      if (c.ok) {
        kitchenAnim.monsterBounce = 24;
        kitchenAnim.serveAnim = { sprite: c.sprite, t: 0 };
        spawnBurst(960, 460, '#7ef5c0', 22);
        addFloater(960, 340, 'YUM! +25', '#ffe066');
        showToast(t('dishServed'), true);
        if (soundOn) playCue(G.status() === 'won' ? 'won' : 'serve');
      } else {
        kitchenAnim.monsterShake = 18;
        shake = 9;
        spawnBurst(420, 500, '#ff8593', 14);
        showToast(t(c.reason), false);
        addFloater(420, 440, t(c.reason), '#ff8593');
        if (soundOn) playCue('wallBonk');
      }
    }
    return;
  }

  if (S.mode === 'boss') {
    if (S.notice === 'gearShield' || S.notice === 'gearGloves') {
      spawnBurst(275, GROUND_Y - 105, S.gear === 'shield' ? '#7cc6e8' : '#38d98c', 12);
      showToast(t(S.notice), true);
      if (soundOn) playCue('equip');
      return;
    }
    if (S.lastScale) {
      const { oldH, newH } = S.lastScale;
      bossAnim.itemPop = 14;
      const p = bossProjectilePos();
      spawnBurst(p.x, p.y, newH > oldH ? '#ffe066' : '#7cc6e8', 14);
      addFloater(p.x, p.y - 38, `${oldH} → ${newH}`, newH > oldH ? '#ffe066' : '#9ad4f5');
      if (soundOn) playCue(newH > oldH ? 'grow' : 'shrink');
      return;
    }
    if (S.lastBossHit) {
      const { action, amount } = S.lastBossHit;
      bossThrowStartX = bossPosX;
      bossThrowT = 0;
      bossAnim.throwWindup = 16;

      if (action === 'reflect') {
        reflectedProj = {
          x: 285,
          y: GROUND_Y - 110,
          t: 0,
          amount,
        };
        shockwaves.push({ x: 285, y: GROUND_Y - 110, r: 10, maxR: 88, life: 0.85, color: '#7cc6e8' });
        spawnBurst(285, GROUND_Y - 110, '#fff3d1', 14);
        showToast(t('bombReflected', { val: amount }), true);
        if (soundOn) playCue('reflect');
      } else if (action === 'overcharge') {
        shake = 14;
        hero.hurtFlash = 16;
        shockwaves.push({ x: 260, y: GROUND_Y - 105, r: 10, maxR: 120, life: 0.9, color: '#ffe066' });
        spawnBurst(260, GROUND_Y - 105, '#ff6b7a', 20);
        showToast(t('bombOvercharge'), false);
        addFloater(260, GROUND_Y - 165, 'OVERCHARGE -12!', '#ff8593');
        if (soundOn) playCue('overcharge');
      } else if (action === 'glanced') {
        shockwaves.push({ x: bossPosX, y: GROUND_Y - 140, r: 10, maxR: 75, life: 0.8, color: '#ffe066' });
        spawnBurst(bossPosX, GROUND_Y - 140, '#ffe066', 12);
        showToast(t('bombTooWeak'), false);
        addFloater(bossPosX, GROUND_Y - 250, 'ARMOR BLOCKED!', '#ffe066');
        if (soundOn) playCue('bonk');
      } else if (action === 'hitPlayer') {
        shake = 13;
        hero.hurtFlash = 16;
        shockwaves.push({ x: 245, y: GROUND_Y - 100, r: 10, maxR: 110, life: 0.9, color: '#ff6b7a' });
        spawnBurst(245, GROUND_Y - 100, '#ff6b35', 20);
        showToast(t('bombWrongGear', { val: amount }), false);
        addFloater(245, GROUND_Y - 165, `-${amount} HP!`, '#ff8593');
        if (soundOn) playCue('wallBonk');
      } else if (action === 'absorb') {
        shockwaves.push({ x: 250, y: GROUND_Y - 105, r: 10, maxR: 96, life: 0.85, color: '#38d98c' });
        spawnBurst(250, GROUND_Y - 105, '#38d98c', 20);
        showToast(t('healAbsorbed', { val: amount }), true);
        addFloater(250, GROUND_Y - 165, `+${amount} HP`, '#7ef5c0');
        if (soundOn) playCue('heal');
      } else if (action === 'weakHeal') {
        shockwaves.push({ x: 250, y: GROUND_Y - 105, r: 8, maxR: 65, life: 0.75, color: '#ffe066' });
        showToast(t(S.notice), false);
        addFloater(250, GROUND_Y - 165, '+5 HP (Mismatch)', '#ffe066');
        if (soundOn) playCue('bonk');
      } else if (action === 'reflectHeal') {
        bossAnim.healGlow = 18;
        shockwaves.push({ x: bossPosX, y: GROUND_Y - 140, r: 10, maxR: 96, life: 0.85, color: '#7ef5c0' });
        showToast(t('healReflectedBoss', { val: amount }), false);
        addFloater(bossPosX, GROUND_Y - 270, `+${amount} HP`, '#ff8593');
        if (soundOn) playCue('bonk');
      }
      return;
    }
  }

  // Worlds 1 & 2 Platformer effects
  if (S.lastScale) {
    const { oldH, newH } = S.lastScale;
    hero.squash = newH > oldH ? 0.32 : -0.28;
    spawnBurst(hero.x, hero.y - hero.animH * PX_PER_CM * 0.5, newH > oldH ? '#f5ce5b' : '#7cc6e8', 16);
    addFloater(hero.x, hero.y - hero.animH * PX_PER_CM - 24, `${oldH} → ${newH} cm`, newH > oldH ? '#ffd166' : '#9ad4f5');
    if (soundOn) playCue(newH > oldH ? 'grow' : 'shrink');
  } else if (S.notice === 'wallSmashed') {
    spawnWallCrash(S.lastEventPos, GROUND_Y);
    addFloater(S.lastEventPos, GROUND_Y - 185, t('wallSmashed'), '#ffe066');
    showToast(t('wallSmashed'), true);
    hero.x = S.lastEventPos + 104;
    if (soundOn) playCue(G.status() === 'won' ? 'won' : 'smash');
  } else if (S.notice === 'holePassed') {
    spawnBurst(S.lastEventPos + 40, GROUND_Y - 36, '#5da657', 14);
    addFloater(S.lastEventPos + 30, GROUND_Y - 95, '+15', '#c7f9cc');
    showToast(t('holePassed'), true);
    hero.x = S.lastEventPos + 110;
    if (soundOn) playCue(G.status() === 'won' ? 'won' : 'pass');
  } else if (S.notice === 'exactFit') {
    spawnBurst(S.lastEventPos + 30, GROUND_Y - 110, '#38d98c', 22);
    addFloater(S.lastEventPos + 30, GROUND_Y - 175, 'EXACT! +22', '#7ef5c0');
    showToast(t('exactFit'), true);
    hero.x = S.lastEventPos + 110;
    if (soundOn) playCue(G.status() === 'won' ? 'won' : 'pass');
  } else if (S.notice === 'airPassed') {
    if (hero.onGround) { hero.vy = -12; hero.onGround = false; }
    spawnBurst(S.lastEventPos + 20, GROUND_Y - 165, '#ffe066', 20);
    addFloater(S.lastEventPos + 20, GROUND_Y - 210, 'AIR PASS! +22', '#fff3d1');
    showToast(t('airPassed'), true);
    hero.x = S.lastEventPos + 110;
    if (soundOn) playCue(G.status() === 'won' ? 'won' : 'pass');
  } else if (S.notice === 'gateCleared') {
    spawnBurst(S.lastEventPos + 40, GROUND_Y - 70, '#e8b931', 16);
    addFloater(S.lastEventPos + 30, GROUND_Y - 120, 'FAST! +25', '#ffe066');
    showToast(t('gateCleared'), true);
    hero.x = S.lastEventPos + 110;
    if (soundOn) playCue(G.status() === 'won' ? 'won' : 'pass');
  } else if (['tooTall', 'tooSmall', 'tooSlow', 'exactTooTall', 'exactTooShort'].includes(S.notice)) {
    const curOb = S.obstacles[S.index];
    if (curOb) wallShake[curOb.id] = 18;
    spawnBonkSparks(S.lastEventPos - 28, GROUND_Y);
    hero.vx = -6.8;
    hero.vy = -6.2;
    hero.onGround = false;
    hero.x = Math.max(80, S.lastEventPos - 102);
    hero.bonkCooldown = 42;
    showToast(t(S.notice), false);
    addFloater(S.lastEventPos - 20, GROUND_Y - 125, t(S.notice), '#ff99a4');
    if (soundOn) playCue('wallBonk');
  }
}

function doAction(actionId) {
  if (flow !== 'playing') return;
  if (guideOpen) guideOpen = false;
  const S = kernel.S;
  if (actionId === 'advance' && S.mode === 'size' && S.obstacles[S.index]?.type === 'air' && hero.onGround) {
    hero.y = GROUND_Y - 120;
    hero.vy = -3.5;
    hero.onGround = false;
  }
  interactivePlayPending = true;
  if (!G.step(actionId)) {
    interactivePlayPending = false;
    return;
  }
  handleActionEffect(kernel.S);
  renderUI();
}

function setGear(targetGear) {
  const S = kernel.S;
  if (flow !== 'playing' || S?.mode !== 'boss' || S.gear === targetGear) return;
  doAction('toggle-gear');
}

function openWorldGuide(worldId) {
  const g = WORLD_GUIDES[worldId] || WORLD_GUIDES[0];
  const wMeta = RULES.WORLDS[worldId] || RULES.WORLDS[0];
  const badgeEl = $('#guide-badge');
  const starEl = $('#guide-star-hint');
  const titleEl = $('#guide-title');
  const subEl = $('#guide-sub');
  const listEl = $('#guide-list');
  if (badgeEl) badgeEl.textContent = g.badge;
  if (starEl) starEl.textContent = `3★ ≤ ${wMeta.star3Sec}s & Full ♥`;
  if (titleEl) titleEl.textContent = g.title;
  if (subEl) subEl.textContent = g.sub;
  if (listEl) {
    listEl.replaceChildren();
    for (const item of g.items) {
      const li = document.createElement('li');
      li.className = 'guide-item';
      const icon = document.createElement('span');
      icon.className = 'guide-icon';
      icon.textContent = item.icon;
      const body = document.createElement('div');
      const strong = document.createElement('b');
      strong.textContent = item.label;
      body.append(strong, ` ${item.text}`);
      li.append(icon, body);
      listEl.append(li);
    }
  }
  guideOpen = true;
}

function startRun(withDemo = true, showGuide = true) {
  flow = 'playing';
  endingAnim = null;
  interactivePlayPending = false;
  recordedThisRun = false;
  elapsedMs = 0;
  lastFrameTime = null;
  demoOn = Boolean(withDemo) && !query.has('fast');
  demoUntilCleared = 2;
  if (showGuide && !query.has('fast')) {
    openWorldGuide(kernel.S?.worldId ?? 0);
  } else {
    guideOpen = false;
  }
  showToast('');
  renderUI();
}

function resetToReady() {
  recordedThisRun = false;
  endingAnim = null;
  interactivePlayPending = false;
  guideOpen = false;
  demoOn = false;
  elapsedMs = 0;
  lastFrameTime = null;
  G.reset(nextRandomSeed());
  resetHeroToState(kernel.S);
  flow = 'ready';
  showToast('');
  renderWorldMap();
  renderUI();
}

function restartRun(newSeed) {
  recordedThisRun = false;
  endingAnim = null;
  interactivePlayPending = false;
  guideOpen = false;
  demoOn = false;
  elapsedMs = 0;
  lastFrameTime = null;
  G.reset(newSeed ?? nextRandomSeed());
  resetHeroToState(kernel.S);
  flow = 'playing';
  showToast('');
  renderUI();
}

function bossProjectilePos() {
  const p0x = bossThrowStartX - 64;
  const p0y = GROUND_Y - 210;
  const p1x = (p0x + 280) * 0.5;
  const p1y = 145;
  const p2x = 285;
  const p2y = GROUND_Y - 110;
  const u = Math.max(0, Math.min(1, bossThrowT));
  const inv = 1 - u;
  return {
    x: inv * inv * p0x + 2 * inv * u * p1x + u * u * p2x,
    y: inv * inv * p0y + 2 * inv * u * p1y + u * u * p2y,
  };
}

// --- 60fps Physics, Weather, Kitchen, Beast Chase & Moving Boss Loop ---
function updatePhysics(dtMs, now) {
  const S = kernel.S;
  if (!S) return;

  if (flow === 'ending' && endingAnim) {
    endingAnim.t += dtMs / endingAnim.durMs;
    if (reflectedProj) {
      reflectedProj.t += dtMs / 240;
      if (reflectedProj.t >= 1) {
        spawnBurst(bossPosX, GROUND_Y - 145, '#ff6b35', 22);
        reflectedProj = null;
      }
    }
    for (const sh of bossShards) {
      sh.x += sh.vx;
      sh.y += sh.vy;
      sh.vy += 0.42;
      sh.rot += sh.vrot;
      if (sh.y >= GROUND_Y - 6 && sh.vy > 0) {
        sh.y = GROUND_Y - 6;
        sh.vy = -sh.vy * 0.42;
        sh.vx *= 0.68;
        sh.vrot *= 0.58;
        sh.bounces++;
        if (sh.bounces >= 3) {
          sh.vy = 0;
          sh.vx = 0;
          sh.vrot = 0;
        }
      }
    }
    if (S.mode === 'boss' && endingAnim.outcome === 'won' && !reducedMotion.matches) {
      const thresholds = [0.22, 0.48, 0.74];
      if (endingAnim.fireworkStep < thresholds.length && endingAnim.t >= thresholds[endingAnim.fireworkStep]) {
        const fx = [360, 640, 880][endingAnim.fireworkStep];
        const fy = [190, 150, 210][endingAnim.fireworkStep];
        const col = ['#ffe066', '#7cc6e8', '#7ef5c0'][endingAnim.fireworkStep];
        spawnBurst(fx, fy, col, 22);
        shockwaves.push({ x: fx, y: fy, r: 8, maxR: 110, life: 0.85, color: col });
        endingAnim.fireworkStep += 1;
      }
    }
    for (const c of endingAnim.confetti) {
      c.x += c.vx;
      c.y += c.vy;
      c.rot += c.vrot;
    }
    if (shake > 0) shake *= 0.86;
    if (endingAnim.t >= 1) {
      const finalSt = G.status();
      endingAnim = null;
      flow = 'ended';
      openEndScreen(S, finalSt);
      renderUI();
    }
    return;
  }

  if (flow !== 'playing' || guideOpen) return;

  elapsedMs += dtMs;
  $('#val-timer').textContent = formatTime(elapsedMs);

  // Decay visual timers
  if (hero.hurtFlash > 0) hero.hurtFlash--;
  if (bossAnim.shake > 0) bossAnim.shake--;
  if (bossAnim.hurtFlash > 0) bossAnim.hurtFlash--;
  if (bossAnim.healGlow > 0) bossAnim.healGlow--;
  if (bossAnim.itemPop > 0) bossAnim.itemPop--;
  if (bossAnim.throwWindup > 0) bossAnim.throwWindup--;
  if (kitchenAnim.monsterBounce > 0) kitchenAnim.monsterBounce--;
  if (kitchenAnim.monsterShake > 0) kitchenAnim.monsterShake--;
  for (const id of Object.keys(wallShake)) {
    if (wallShake[id] > 0) wallShake[id]--;
  }

  // World 2 Storm Weather
  if (S.worldId === 1 && !reducedMotion.matches) {
    for (const r of raindrops) {
      r.x -= r.speed * 0.34;
      r.y += r.speed;
      if (r.y > GROUND_Y) {
        r.y = -20 - Math.random() * 40;
        r.x = Math.random() * 1420;
      }
    }
    if (lightningFlash > 0) lightningFlash--;
    lightningTimerMs -= dtMs;
    if (lightningTimerMs <= 0) {
      triggerLightning();
      lightningTimerMs = 3600 + Math.random() * 2600;
    }
  }

  // World 3 Kitchen animation
  if (S.mode === 'cook') {
    if (kitchenAnim.serveAnim) {
      kitchenAnim.serveAnim.t += dtMs / 650;
      if (kitchenAnim.serveAnim.t >= 1) kitchenAnim.serveAnim = null;
    }
    if (shake > 0) shake *= 0.82;
    return;
  }

  // World 4 Moving Boss + Thrown Parabolic Projectile
  if (S.mode === 'boss') {
    bossPosX = 925 + Math.sin(now / 650) * 145;
    if (reflectedProj) {
      reflectedProj.t += dtMs / 340;
      if (reflectedProj.t >= 1) {
        bossAnim.shake = 20;
        bossAnim.hurtFlash = 16;
        shake = 15;
        hitStopFrames = 3;
        shockwaves.push({ x: bossPosX, y: GROUND_Y - 145, r: 12, maxR: 145, life: 0.95, color: '#ff8a5b' });
        spawnBurst(bossPosX, GROUND_Y - 145, '#ff6b35', 24);
        addFloater(bossPosX, GROUND_Y - 295, `-${reflectedProj.amount} HP!`, '#ffe066');
        if (soundOn) playCue(G.status() === 'won' ? 'won' : 'bossBoom');
        reflectedProj = null;
      }
    }
    if (!query.has('fast') && !demoOn && S.fallingItem) {
      bossThrowT += dtMs / BOSS_THROW_MS;
      if (bossThrowT >= 1) {
        bossThrowT = 0;
        doAction('advance');
      }
    }
    if (shake > 0) shake *= 0.82;
    if (shake < 0.4) shake = 0;
    return;
  }

  // Worlds 1 & 2 Platformer Physics
  hero.animH += (S.height - hero.animH) * (reducedMotion.matches ? 1 : 0.22);
  hero.squash *= 0.84;
  if (hero.bonkCooldown > 0) hero.bonkCooldown--;

  const maxVx = 2.6 + S.speed * 0.65;
  if (keys.right) {
    hero.vx = Math.min(maxVx, hero.vx + 0.72);
    hero.facing = 1;
  } else if (keys.left) {
    hero.vx = Math.max(-maxVx, hero.vx - 0.72);
    hero.facing = -1;
  } else {
    hero.vx *= 0.78;
    if (Math.abs(hero.vx) < 0.15) hero.vx = 0;
  }

  if (keys.jump && hero.onGround) {
    hero.vy = S.height <= 40 ? -14.2 : S.height <= 80 ? -13.0 : -11.4;
    hero.onGround = false;
    hero.squash = -0.22;
    spawnBurst(hero.x, GROUND_Y, '#fff9eb', 6);
    if (soundOn) playCue('jump');
  }

  hero.vy += 0.64;
  hero.x += hero.vx;
  hero.y += hero.vy;

  if (hero.y >= GROUND_Y) {
    if (!hero.onGround && hero.vy > 4) hero.squash = 0.22;
    hero.y = GROUND_Y;
    hero.vy = 0;
    hero.onGround = true;
  }

  if (hero.x < 70) hero.x = 70;
  if (Math.abs(hero.vx) > 0.35 && hero.onGround) {
    hero.walkPhase += Math.abs(hero.vx) * 0.085;
  }

  const heroHpx = hero.animH * PX_PER_CM;
  const heroWpx = Math.max(26, heroHpx * 0.58);
  for (const c of bonusCoins) {
    if (c.taken) continue;
    const dx = Math.abs(hero.x - c.x);
    const dy = Math.abs((hero.y - heroHpx * 0.5) - c.y);
    if (dx < heroWpx * 0.65 + 16 && dy < heroHpx * 0.55 + 16) {
      c.taken = true;
      S.coins += 2;
      spawnBurst(c.x, c.y, '#e8b931', 8);
      addFloater(c.x, c.y - 12, '+2', '#ffe066');
      $('#val-coins').textContent = String(S.coins);
      if (soundOn) playCue('pass');
    }
  }

  const cur = S.obstacles[S.index];
  if (cur && hero.bonkCooldown === 0) {
    const triggerX = cur.x - (cur.type === 'wall' ? 42 : 24);
    if (hero.x + heroWpx * 0.48 >= triggerX) {
      if (cur.type === 'air' && hero.y > GROUND_Y - 38) {
        hero.vx = -5.0;
        hero.x = triggerX - heroWpx * 0.5 - 10;
        hero.bonkCooldown = 16;
        addFloater(cur.x, GROUND_Y - 120, t('airJumpHint'), '#fff3d1');
        if (soundOn) playCue('jump');
      } else {
        doAction('advance');
      }
    }
  }

  const targetCam = Math.max(0, hero.x - 320);
  camX += (targetCam - camX) * 0.14;

  // World 2 Storm Beast Gradually Accelerating Run (independent of hero passing blocks)
  if (S.worldId === 1) {
    if (chaser.catchCooldown > 0) chaser.catchCooldown -= 1;
    if (!demoOn && !query.has('fast')) {
      const dtSec = dtMs / 1000;
      chaser.speed = Math.min(chaser.maxSpeed, chaser.speed + chaser.accelPerSec * dtSec);
      const endX = (S.obstacles.at(-1)?.x || 520) + 320;
      chaser.x = Math.min(endX, chaser.x + chaser.speed * dtSec);
      if (chaser.catchCooldown === 0 && Math.abs(hero.x - chaser.x) < 62 && chaser.x <= hero.x + 24) {
        interactivePlayPending = true;
        RULES.applyBeastCatch(S);
        shake = 16;
        hero.hurtFlash = 18;
        shockwaves.push({ x: hero.x - 16, y: GROUND_Y - 58, r: 10, maxR: 110, life: 0.9, color: '#ff6b7a' });
        spawnBurst(hero.x - 16, GROUND_Y - 58, '#ff6b7a', 18);
        addFloater(hero.x, GROUND_Y - 140, '-1 ♥ BEAST!', '#ff8593');
        showToast(t('beastCaught'), false);
        if (soundOn) playCue('beastGrowl');
        chaser.catchCooldown = 120;
        renderUI();
      }
    }
  }

  if (shake > 0) shake *= 0.82;
  if (shake < 0.4) shake = 0;
}

// --- Shared Pixel Drawing Helpers ---
function drawBadge(x, y, text, textColor, bgColor, minW = 114) {
  ctx.font = '900 18px ui-monospace, monospace';
  const w = Math.max(minW, ctx.measureText(text).width + 24);
  ctx.fillStyle = bgColor;
  ctx.fillRect(Math.round(x - w / 2), Math.round(y), Math.round(w), 34);
  ctx.strokeStyle = '#261a24';
  ctx.lineWidth = 3;
  ctx.strokeRect(Math.round(x - w / 2), Math.round(y), Math.round(w), 34);
  ctx.fillStyle = textColor;
  ctx.textAlign = 'center';
  ctx.fillText(text, Math.round(x), Math.round(y + 23));
}

function drawPixelHero(sx, sy, heightCm, facing, walkPhase, squash, now, S) {
  const img = !hero.onGround
    ? sprites.heroJump
    : Math.abs(hero.vx) > 0.35
      ? (Math.floor(walkPhase) % 2 === 0 ? sprites.heroRun1 : sprites.heroRun2)
      : sprites.heroIdle;

  const baseH = Math.max(30, Math.round(heightCm * PX_PER_CM));
  const scaleY = 1 - squash * 0.22;
  const scaleX = 1 + squash * 0.18;
  const drawH = Math.max(28, Math.round(baseH * scaleY));
  const aspect = img.complete && img.naturalHeight > 0 ? img.naturalWidth / img.naturalHeight : 0.72;
  const drawW = Math.max(22, Math.round(drawH * aspect * scaleX));

  ctx.save();
  ctx.translate(Math.round(sx), Math.round(sy));

  const airRatio = Math.max(0.35, 1 - (GROUND_Y - sy) / 260);
  ctx.fillStyle = 'rgba(38, 26, 36, 0.32)';
  ctx.beginPath();
  ctx.ellipse(0, Math.round(GROUND_Y - sy - 1), drawW * 0.42 * airRatio, 6 * airRatio, 0, 0, Math.PI * 2);
  ctx.fill();

  if (heightCm >= 120 && S.mode === 'size') {
    const pulse = 0.28 + 0.14 * Math.sin(now / 180);
    ctx.strokeStyle = `rgba(255, 224, 102, ${pulse})`;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(0, -drawH * 0.5, drawW * 0.54, drawH * 0.52, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.scale(facing, 1);
  if (hero.hurtFlash > 0 && hero.hurtFlash % 4 < 2) {
    ctx.filter = 'brightness(1.7) saturate(1.4)';
  }
  if (img.complete && img.naturalWidth > 0) {
    ctx.drawImage(img, Math.round(-drawW / 2), Math.round(-drawH), drawW, drawH);
  }
  ctx.filter = 'none';
  ctx.restore();

  if (S.mode === 'size') {
    const tagY = sy - drawH - 14;
    const label = `${Math.round(heightCm)} cm`;
    drawBadge(sx, tagY - 22, label, '#261a24', heightCm >= 120 ? '#fff3d1' : '#fbf6e9', 76);
  }
}

function drawObstacle(ob, now, S) {
  const oxBase = Math.round(ob.x - camX);
  if (oxBase < -280 || oxBase > 1560) return;
  const shk = wallShake[ob.id] > 0 ? Math.sin(wallShake[ob.id] * 1.9) * 5 : 0;
  const ox = Math.round(oxBase + shk);
  const isCurrent = S.obstacles[S.index]?.id === ob.id;
  let badgeTopY = GROUND_Y - 200;

  if (ob.type === 'hole') {
    const gapH = Math.round(ob.maxH * PX_PER_CM) + 12;
    const archTop = GROUND_Y - gapH;
    const wallW = 122;
    const totalH = Math.max(140, archTop - 70);

    ctx.save();
    if (ob.cleared) ctx.globalAlpha = 0.45;
    if (sprites.propArch.complete && sprites.propArch.naturalWidth > 0) {
      ctx.drawImage(sprites.propArch, Math.round(ox - wallW / 2), 70, wallW, totalH);
    }
    ctx.restore();

    const satisfied = S.height <= ob.maxH;
    ctx.strokeStyle = isCurrent && satisfied ? '#5da657' : '#ffe066';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(ox - wallW / 2 - 14, GROUND_Y);
    ctx.lineTo(ox - wallW / 2 - 14, archTop);
    ctx.stroke();

    badgeTopY = archTop - 44;
    drawBadge(ox, badgeTopY, `≤ ${ob.maxH} cm`, satisfied ? '#1e5732' : '#261a24', ob.cleared || (isCurrent && satisfied) ? '#dff5e3' : '#fbf6e9');
  } else if (ob.type === 'wall') {
    if (ob.cleared) {
      for (let i = -3; i <= 3; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#c45b3b' : '#9c4026';
        ctx.fillRect(ox + i * 18 - 9, GROUND_Y - 14 + (Math.abs(i) % 2) * 4, 18, 12);
        ctx.strokeStyle = '#261a24';
        ctx.lineWidth = 2;
        ctx.strokeRect(ox + i * 18 - 9, GROUND_Y - 14 + (Math.abs(i) % 2) * 4, 18, 12);
      }
      return;
    }

    const wallH = Math.round(ob.minH * PX_PER_CM) + 38;
    const aspect = sprites.propWall.complete && sprites.propWall.naturalHeight > 0
      ? sprites.propWall.naturalWidth / sprites.propWall.naturalHeight : 0.58;
    const wallW = Math.round(wallH * aspect);
    const topY = GROUND_Y - wallH;
    const satisfied = S.height >= ob.minH;

    if (satisfied && isCurrent) {
      ctx.save();
      ctx.strokeStyle = `rgba(255, 224, 102, ${0.55 + 0.35 * Math.sin(now / 160)})`;
      ctx.lineWidth = 6;
      ctx.strokeRect(Math.round(ox - wallW / 2 - 4), topY - 4, wallW + 8, wallH + 4);
      ctx.restore();
    }

    if (sprites.propWall.complete && sprites.propWall.naturalWidth > 0) {
      ctx.drawImage(sprites.propWall, Math.round(ox - wallW / 2), topY, wallW, wallH);
    }

    const reqY = GROUND_Y - Math.round(ob.minH * PX_PER_CM);
    ctx.strokeStyle = satisfied ? '#5da657' : '#ffe066';
    ctx.setLineDash([7, 4]);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(ox - wallW / 2 - 18, reqY);
    ctx.lineTo(ox + wallW / 2 + 12, reqY);
    ctx.stroke();
    ctx.setLineDash([]);

    badgeTopY = topY - 42;
    drawBadge(ox, badgeTopY, `≥ ${ob.minH} cm`, satisfied ? '#1e5732' : '#9e1b32', isCurrent && satisfied ? '#dff5e3' : '#fbf6e9');
  } else if (ob.type === 'exact') {
    const exactPx = Math.round(ob.exactH * PX_PER_CM);
    const gateH = Math.max(210, exactPx + 74);
    const aspect = sprites.propExact.complete && sprites.propExact.naturalHeight > 0
      ? sprites.propExact.naturalWidth / sprites.propExact.naturalHeight : 0.7;
    const gateW = Math.round(gateH * aspect);
    const topY = GROUND_Y - gateH;
    const beamY = GROUND_Y - exactPx;
    const satisfied = S.height === ob.exactH;

    ctx.save();
    if (ob.cleared) ctx.globalAlpha = 0.55;
    if (sprites.propExact.complete && sprites.propExact.naturalWidth > 0) {
      ctx.drawImage(sprites.propExact, Math.round(ox - gateW / 2), topY, gateW, gateH);
    }
    ctx.restore();

    if (!ob.cleared) {
      const glow = 0.7 + 0.28 * Math.sin(now / 150);
      ctx.fillStyle = satisfied ? `rgba(56, 217, 140, ${glow})` : `rgba(53, 216, 232, ${glow})`;
      ctx.fillRect(Math.round(ox - gateW * 0.34), beamY - 3, Math.round(gateW * 0.68), 6);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(Math.round(ox - gateW * 0.34), beamY - 1, Math.round(gateW * 0.68), 2);
    }

    badgeTopY = topY - 42;
    drawBadge(ox, badgeTopY, `= ${ob.exactH} cm`, satisfied ? '#1e5732' : '#0f5c6e', ob.cleared || (isCurrent && satisfied) ? '#d6fceb' : '#fbf6e9');
  } else if (ob.type === 'air') {
    const pedH = 112;
    const pedW = 148;
    const reqH = ob.exactH || ob.maxH;
    const gapH = Math.round(reqH * PX_PER_CM) + 22;
    const skyBottom = GROUND_Y - pedH - gapH;
    const skyW = 210;
    const skyH = 104;
    const skyTop = skyBottom - skyH;
    const satisfied = ob.exactH ? S.height === ob.exactH : S.height <= ob.maxH;

    // Matching 16-bit mossy stone pedestal sprite grounded below the flying arch
    const pedX = Math.round(ox - pedW / 2);
    const pedY = GROUND_Y - pedH;
    if (sprites.propPedestal.complete && sprites.propPedestal.naturalWidth > 0) {
      ctx.drawImage(sprites.propPedestal, pedX, pedY, pedW, pedH);
      if (S.worldId === 1) {
        ctx.fillStyle = 'rgba(24, 38, 62, 0.22)';
        ctx.fillRect(pedX, pedY, pedW, pedH);
      }
    } else {
      ctx.fillStyle = '#736f7d';
      ctx.fillRect(pedX, pedY, pedW, pedH);
      ctx.strokeStyle = '#261a24';
      ctx.lineWidth = 3;
      ctx.strokeRect(pedX, pedY, pedW, pedH);
    }

    const hover = Math.sin(now / 360 + ob.id) * 4;
    ctx.save();
    if (ob.cleared) ctx.globalAlpha = 0.45;
    if (sprites.propSkyblock.complete && sprites.propSkyblock.naturalWidth > 0) {
      ctx.drawImage(sprites.propSkyblock, Math.round(ox - skyW / 2), Math.round(skyTop + hover), skyW, skyH);
    }
    ctx.restore();

    if (ob.exactH && !ob.cleared) {
      const beamY = GROUND_Y - pedH - Math.round(ob.exactH * PX_PER_CM);
      ctx.fillStyle = satisfied ? '#38d98c' : '#35d8e8';
      ctx.fillRect(ox - 54, beamY - 2, 108, 4);
    }

    if (!ob.cleared && isCurrent) {
      const bounce = Math.sin(now / 180) * 5;
      ctx.fillStyle = '#ffe066';
      ctx.strokeStyle = '#261a24';
      ctx.lineWidth = 4;
      ctx.font = '900 22px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.strokeText('↑ JUMP', ox - 102, GROUND_Y - 64 + bounce);
      ctx.fillText('↑ JUMP', ox - 102, GROUND_Y - 64 + bounce);
    }

    badgeTopY = skyTop - 40 + hover;
    const label = ob.exactH ? `↑ = ${ob.exactH} cm` : `↑ ≤ ${ob.maxH} cm`;
    drawBadge(ox, badgeTopY, label, satisfied ? '#1e5732' : '#0f5c6e', ob.cleared || (isCurrent && satisfied) ? '#d6fceb' : '#fff3d1');
  } else if (ob.type === 'gate') {
    const gateH = 228;
    const aspect = sprites.propGate.complete && sprites.propGate.naturalHeight > 0
      ? sprites.propGate.naturalWidth / sprites.propGate.naturalHeight : 0.8;
    const gateW = Math.round(gateH * aspect);
    const lift = ob.cleared ? -150 : Math.round(Math.sin(now / 320) * 6);
    const topY = GROUND_Y - gateH + lift;

    ctx.save();
    if (ob.cleared) ctx.globalAlpha = 0.45;
    if (sprites.propGate.complete && sprites.propGate.naturalWidth > 0) {
      ctx.drawImage(sprites.propGate, Math.round(ox - gateW / 2), topY, gateW, gateH);
    }
    ctx.restore();

    const satisfied = S.speed * ob.time >= ob.dist;
    badgeTopY = GROUND_Y - gateH - 56;
    ctx.fillStyle = isCurrent && satisfied ? '#dff5e3' : '#fbf6e9';
    ctx.fillRect(ox - 70, badgeTopY, 140, 48);
    ctx.strokeStyle = '#261a24';
    ctx.lineWidth = 3;
    ctx.strokeRect(ox - 70, badgeTopY, 140, 48);
    ctx.fillStyle = '#261a24';
    ctx.font = '900 16px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${ob.dist} m · ${ob.time} s`, ox, badgeTopY + 21);
    ctx.fillStyle = satisfied ? '#1e5732' : '#194f75';
    ctx.fillText(`⚡ ≥ ${ob.minSpeed} m/s`, ox, badgeTopY + 40);
  }

  // World 2 Stormy Woods 3-Term Combined Ratio Clue Plaque (H:M & M:T -> H:M:T)
  if (ob.clue && !ob.cleared) {
    const [a, b] = ob.clue.hm;
    const [c, d] = ob.clue.mt;
    const plaqueY = Math.max(92, badgeTopY - 40);
    drawBadge(ox, plaqueY, `H:M=${a}:${b} · M:T=${c}:${d}`, '#fff3d1', '#283652', 240);
  }
}

// --- World 3 Monster Kitchen Scene ---
function drawKitchenScene(S, now) {
  const order = S.orders[S.orderIdx];
  const bowlSum = S.bowl.e + S.bowl.w + S.bowl.m;

  // Hungry Pixel Foodie Monster on right side behind counter
  const bounceY = kitchenAnim.monsterBounce > 0
    ? -Math.abs(Math.sin(kitchenAnim.monsterBounce * 0.45)) * 18
    : Math.sin(now / 360) * 4;
  const shkX = kitchenAnim.monsterShake > 0 ? Math.sin(kitchenAnim.monsterShake * 1.8) * 8 : 0;
  const mx = 960 + shkX;
  const my = 562 + bounceY;

  ctx.save();
  if (sprites.monsterFoodie.complete && sprites.monsterFoodie.naturalWidth > 0) {
    const mh = 235;
    const mw = Math.round(mh * (sprites.monsterFoodie.naturalWidth / sprites.monsterFoodie.naturalHeight));
    ctx.drawImage(sprites.monsterFoodie, Math.round(mx - mw / 2), Math.round(my - mh), mw, mh);
  }
  ctx.restore();

  // Order Speech Bubble above Monster
  if (order) {
    const bx = 645;
    const by = 164;
    const bw = 420;
    const bh = 212;

    ctx.fillStyle = '#fbf6e9';
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = '#261a24';
    ctx.lineWidth = 4;
    ctx.strokeRect(bx, by, bw, bh);

    // Bubble pointer tail
    ctx.fillStyle = '#fbf6e9';
    ctx.beginPath();
    ctx.moveTo(920, by + bh);
    ctx.lineTo(955, by + bh + 30);
    ctx.lineTo(960, by + bh);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    const dishSpr = sprites[order.sprite];
    if (dishSpr && dishSpr.complete && dishSpr.naturalWidth > 0) {
      const dh = 96;
      const dw = Math.round(dh * (dishSpr.naturalWidth / dishSpr.naturalHeight));
      ctx.drawImage(dishSpr, bx + 18, by + 26, dw, dh);
    }

    ctx.textAlign = 'left';
    ctx.fillStyle = '#261a24';
    ctx.font = '900 22px ui-monospace, monospace';
    ctx.fillText(order.name, bx + 150, by + 40);

    ctx.fillStyle = '#194f75';
    ctx.font = '900 17px ui-monospace, monospace';
    ctx.fillText(order.clueLine1, bx + 150, by + 76);

    ctx.fillStyle = '#9e1b32';
    ctx.font = '900 18px ui-monospace, monospace';
    ctx.fillText(order.clueLine2, bx + 150, by + 110);

    ctx.fillStyle = '#5c3a28';
    ctx.font = '900 16px ui-monospace, monospace';
    ctx.fillText('Find 1 part first!  (1 scoop = 25 mL)', bx + 20, by + 154);

    // Proportional 3-color visual ratio bar
    const totalParts = order.ratio[0] + order.ratio[1] + order.ratio[2];
    const barX = bx + 20;
    const barY = by + 174;
    const barW = bw - 40;
    const colors = ['#f5c23b', '#4db8e8', '#fff3d1'];
    let curX = barX;
    for (let i = 0; i < 3; i++) {
      const segW = Math.round((order.ratio[i] / totalParts) * barW);
      if (segW > 0) {
        ctx.fillStyle = colors[i];
        ctx.fillRect(curX, barY, segW, 22);
        ctx.strokeStyle = '#261a24';
        ctx.lineWidth = 2;
        ctx.strokeRect(curX, barY, segW, 22);
        curX += segW;
      }
    }
  }

  // Crystal Mixing Bowl on left-center oak counter (x = 420, y = 570)
  const cx = 420;
  const cy = 576;
  const bowlW = 240;
  const bowlH = 148;
  const ready = Boolean(order && RULES.cookMatched(S.bowl, order));

  if (ready) {
    ctx.save();
    ctx.strokeStyle = `rgba(56, 217, 140, ${0.65 + 0.3 * Math.sin(now / 150)})`;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.ellipse(cx, cy - 58, bowlW * 0.56, bowlH * 0.48, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Bowl interior clip
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx - bowlW / 2, cy - bowlH);
  ctx.quadraticCurveTo(cx - bowlW / 2, cy, cx, cy);
  ctx.quadraticCurveTo(cx + bowlW / 2, cy, cx + bowlW / 2, cy - bowlH);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255, 249, 235, 0.42)';
  ctx.fill();
  ctx.clip();

  // Fill stacked Egg, Water, Milk layers
  const scalePx = bowlH / S.maxBowlMl;
  let fillY = cy;
  const layers = [
    { ml: S.bowl.e, color: '#f5c23b' },
    { ml: S.bowl.w, color: '#4db8e8' },
    { ml: S.bowl.m, color: '#fff9eb' },
  ];
  for (const lay of layers) {
    if (lay.ml <= 0) continue;
    const h = lay.ml * scalePx;
    ctx.fillStyle = lay.color;
    ctx.fillRect(cx - bowlW / 2, fillY - h, bowlW, h);
    fillY -= h;
  }
  ctx.restore();

  // Bowl outline & rim
  ctx.strokeStyle = '#261a24';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(cx - bowlW / 2, cy - bowlH);
  ctx.quadraticCurveTo(cx - bowlW / 2, cy, cx, cy);
  ctx.quadraticCurveTo(cx + bowlW / 2, cy, cx + bowlW / 2, cy - bowlH);
  ctx.stroke();
  ctx.fillStyle = '#fbf6e9';
  ctx.fillRect(cx - bowlW / 2 - 8, cy - bowlH - 10, bowlW + 16, 14);
  ctx.strokeRect(cx - bowlW / 2 - 8, cy - bowlH - 10, bowlW + 16, 14);

  // Target mL guide line on bowl ONLY when clue explicitly states Total
  if (order && order.clueLine2.startsWith('Total')) {
    const targetY = cy - order.totalMl * scalePx;
    ctx.strokeStyle = ready ? '#1e5732' : '#d93b48';
    ctx.setLineDash([6, 4]);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - bowlW * 0.48, targetY);
    ctx.lineTo(cx + bowlW * 0.48, targetY);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Crisp bowl readout below counter lip
  drawBadge(
    cx,
    cy + 18,
    `E:${S.bowl.e} · W:${S.bowl.w} · M:${S.bowl.m} (${bowlSum} mL)`,
    ready ? '#1e5732' : '#261a24',
    ready ? '#dff5e3' : '#fbf6e9',
    360
  );

  // Flying plated dish celebration on Serve
  if (kitchenAnim.serveAnim) {
    const u = kitchenAnim.serveAnim.t;
    const px = 420 + u * (920 - 420);
    const py = 500 - Math.sin(u * Math.PI) * 140;
    const spr = sprites[kitchenAnim.serveAnim.sprite];
    if (spr && spr.complete && spr.naturalWidth > 0) {
      ctx.drawImage(spr, Math.round(px - 54), Math.round(py - 54), 108, 108);
    }
  }
}

// --- World 4 Dynamic Moving Boss Castle Arena ---
function drawBossArena(S, now) {
  const isBossWinEnd = (flow === 'ending' && endingAnim?.outcome === 'won') || (S.bossHp <= 0);
  const heroBounce = (flow === 'ending' && endingAnim?.outcome === 'won')
    ? -Math.abs(Math.sin(endingAnim.t * Math.PI * 4)) * 58 : 0;
  const heroOldGround = hero.onGround;
  if (heroBounce < -6) hero.onGround = false;

  // Hero on left (x = 240)
  drawPixelHero(240, GROUND_Y + heroBounce, 84, 1, now / 200, 0, now, S);
  hero.onGround = heroOldGround;

  // Celebratory Golden Halo around Hero when Boss defeated
  if (isBossWinEnd) {
    ctx.save();
    ctx.strokeStyle = `rgba(255, 224, 102, ${0.45 + 0.3 * Math.sin(now / 120)})`;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(240, GROUND_Y + heroBounce - 64, 58, 72, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Equipped Weapon (Reflective Shield or Absorb Gloves) rendered beside Hero & scaled by active ratio!
  const item = S.fallingItem;
  const ratioFactor = item ? Math.max(0.75, Math.min(1.38, Math.sqrt(item.curVal / item.baseVal))) : 1;
  const gearSpr = S.gear === 'shield' ? sprites.gearShield : sprites.gearGloves;
  const gearH = Math.round(58 * ratioFactor);
  const gearAspect = gearSpr.complete && gearSpr.naturalHeight > 0
    ? gearSpr.naturalWidth / gearSpr.naturalHeight : 0.9;
  const gearW = Math.round(gearH * gearAspect);
  const gearX = 310;
  const gearY = GROUND_Y + heroBounce - (isBossWinEnd ? 92 : 62) + Math.sin(now / 220) * 3;

  ctx.save();
  ctx.shadowColor = S.gear === 'shield' ? '#7cc6e8' : '#38d98c';
  ctx.shadowBlur = 14;
  if (gearSpr.complete && gearSpr.naturalWidth > 0) {
    ctx.drawImage(gearSpr, Math.round(gearX - gearW / 2), Math.round(gearY - gearH / 2), gearW, gearH);
  }
  ctx.restore();

  // Player HP Bar above Hero
  const pW = 190;
  ctx.fillStyle = '#fbf6e9';
  ctx.fillRect(240 - pW / 2, GROUND_Y - 210, pW, 28);
  ctx.fillStyle = '#4d7c5b';
  ctx.fillRect(240 - pW / 2 + 4, GROUND_Y - 206, Math.round((pW - 8) * (S.playerHp / S.maxPlayerHp)), 20);
  ctx.strokeStyle = '#261a24';
  ctx.lineWidth = 3;
  ctx.strokeRect(240 - pW / 2, GROUND_Y - 210, pW, 28);
  ctx.fillStyle = '#fff3d1';
  ctx.strokeStyle = '#261a24';
  ctx.lineWidth = 4;
  ctx.font = '900 16px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.strokeText(`YOU ♥ ${S.playerHp}/${S.maxPlayerHp}`, 240, GROUND_Y - 220);
  ctx.fillText(`YOU ♥ ${S.playerHp}/${S.maxPlayerHp}`, 240, GROUND_Y - 220);

  // Moving Boss Iron Scale Golem (or Shattered Broken Golem when defeated!)
  const endT = endingAnim ? endingAnim.t : 1;
  const bossH = 290;
  const aspect = sprites.bossGolem.complete && sprites.bossGolem.naturalHeight > 0
    ? sprites.bossGolem.naturalWidth / sprites.bossGolem.naturalHeight : 0.87;
  const bossW = Math.round(bossH * aspect);

  if (bossBroken || S.bossHp <= 0) {
    const bx = bossPosX;
    if (endT < 0.22 && flow === 'ending') {
      const violentShk = Math.sin(now * 0.4) * 14;
      ctx.save();
      ctx.translate(Math.round(bx + violentShk), GROUND_Y);
      ctx.filter = 'brightness(2.2) contrast(1.2)';
      if (sprites.bossGolem.complete && sprites.bossGolem.naturalWidth > 0) {
        ctx.drawImage(sprites.bossGolem, Math.round(-bossW / 2), -bossH, bossW, bossH);
      }
      ctx.filter = 'none';
      // Jagged electric crack bolt across Golem
      ctx.strokeStyle = '#ffe066';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(-24, -bossH + 20);
      ctx.lineTo(18, -bossH * 0.6);
      ctx.lineTo(-16, -bossH * 0.35);
      ctx.lineTo(22, -16);
      ctx.stroke();
      ctx.restore();
    } else if (sprites.bossGolem.complete && sprites.bossGolem.naturalWidth > 0) {
      // Shattered into 3 fallen broken pieces resting on the arena floor!
      const sw = sprites.bossGolem.naturalWidth;
      const sh = sprites.bossGolem.naturalHeight;
      const fallT = Math.min(1, (endT - 0.22) / 0.25);

      ctx.fillStyle = 'rgba(20, 12, 32, 0.42)';
      ctx.beginPath();
      ctx.ellipse(bx, GROUND_Y - 2, bossW * 0.65, 11, 0, 0, Math.PI * 2);
      ctx.fill();

      // Piece 1: Lower legs/boots tilted left
      ctx.save();
      ctx.translate(Math.round(bx - 64 * fallT), GROUND_Y - 12);
      ctx.rotate(-0.55 * fallT);
      ctx.globalAlpha = 0.92;
      ctx.drawImage(sprites.bossGolem, 0, Math.round(sh * 0.66), sw, Math.round(sh * 0.34), -bossW * 0.48, -95, bossW * 0.96, 95);
      ctx.restore();

      // Piece 2: Cracked center chest/scales slumped
      ctx.save();
      ctx.translate(Math.round(bx), GROUND_Y - 10);
      ctx.rotate(0.28 * fallT);
      ctx.drawImage(sprites.bossGolem, 0, Math.round(sh * 0.33), sw, Math.round(sh * 0.35), -bossW * 0.48, -98, bossW * 0.96, 98);
      ctx.restore();

      // Piece 3: Crown & head toppled right
      ctx.save();
      ctx.translate(Math.round(bx + 78 * fallT), GROUND_Y - 8);
      ctx.rotate(0.95 * fallT);
      ctx.drawImage(sprites.bossGolem, 0, 0, sw, Math.round(sh * 0.35), -bossW * 0.46, -96, bossW * 0.92, 96);
      ctx.restore();

      // Flickering short-circuit sparks over fallen Boss
      if (!reducedMotion.matches && Math.floor(now / 120) % 2 === 0) {
        ctx.strokeStyle = '#7cc6e8';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(bx - 30, GROUND_Y - 45);
        ctx.lineTo(bx - 8, GROUND_Y - 72);
        ctx.lineTo(bx + 18, GROUND_Y - 38);
        ctx.stroke();
      }
    }
  } else {
    const bx = bossPosX + (bossAnim.shake > 0 ? Math.sin(bossAnim.shake * 2) * 8 : 0);
    const stepHop = Math.abs(Math.sin(now / 320)) * 12;
    const by = GROUND_Y - stepHop;

    ctx.save();
    ctx.fillStyle = 'rgba(20, 12, 32, 0.46)';
    ctx.beginPath();
    ctx.ellipse(bx, GROUND_Y - 2, bossW * 0.42, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.translate(Math.round(bx), Math.round(by));
    if (bossAnim.throwWindup > 0) ctx.rotate(-0.08 * (bossAnim.throwWindup / 16));
    if (bossAnim.hurtFlash > 0 && bossAnim.hurtFlash % 4 < 2) ctx.filter = 'brightness(1.9) saturate(1.8)';
    if (bossAnim.healGlow > 0) ctx.filter = 'drop-shadow(0 0 12px #38d98c)';
    if (sprites.bossGolem.complete && sprites.bossGolem.naturalWidth > 0) {
      ctx.drawImage(sprites.bossGolem, Math.round(-bossW / 2), Math.round(-bossH), bossW, bossH);
    }
    ctx.filter = 'none';
    ctx.restore();
  }

  // Boss HP Bar
  const bxBar = bossPosX;
  const bW = 240;
  ctx.fillStyle = '#fbf6e9';
  ctx.fillRect(bxBar - bW / 2, GROUND_Y - 344, bW, 30);
  ctx.fillStyle = '#d93b48';
  ctx.fillRect(bxBar - bW / 2 + 4, GROUND_Y - 340, Math.round((bW - 8) * (S.bossHp / S.maxBossHp)), 22);
  ctx.strokeStyle = '#261a24';
  ctx.lineWidth = 3;
  ctx.strokeRect(bxBar - bW / 2, GROUND_Y - 344, bW, 30);
  ctx.fillStyle = '#fff3d1';
  ctx.strokeStyle = '#261a24';
  ctx.lineWidth = 4;
  ctx.font = '900 17px ui-monospace, monospace';
  ctx.textAlign = 'center';
  const hpTitle = S.bossHp <= 0 ? 'IRON GOLEM · BROKEN!' : `IRON GOLEM ${S.bossHp}/${S.maxBossHp}`;
  ctx.strokeText(hpTitle, bxBar, GROUND_Y - 354);
  ctx.fillText(hpTitle, bxBar, GROUND_Y - 354);

  // Incoming parabolic projectile thrown by the Boss toward Hero
  if (item && flow === 'playing' && S.bossHp > 0) {
    const pos = bossProjectilePos();

    // Target Armor / Rate×Time Clue Plaque above Boss
    const clueLabel = item.rateClue
      ? (item.kind === 'bomb'
        ? `🎯 Armor: ${item.rateClue.rate} HP/s × ${item.rateClue.time} s`
        : `🎯 Safe Dose: ${item.rateClue.rate} × ${item.rateClue.time} HP`)
      : (item.kind === 'bomb' ? `🎯 Armor Break: = ${item.targetVal} HP` : `🎯 Safe Dose: = ${item.targetVal} HP`);
    drawBadge(bxBar, GROUND_Y - 404, clueLabel, '#fff3d1', '#283652', 260);

    // Dotted parabolic arc preview
    ctx.strokeStyle = item.kind === 'bomb' ? 'rgba(255, 110, 90, 0.55)' : 'rgba(90, 235, 165, 0.65)';
    ctx.setLineDash([7, 7]);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(bossThrowStartX - 64, GROUND_Y - 210);
    ctx.quadraticCurveTo((bossThrowStartX - 64 + 280) * 0.5, 145, 285, GROUND_Y - 110);
    ctx.stroke();
    ctx.setLineDash([]);

    const ratioScale = Math.max(0.58, Math.min(1.8, Math.sqrt(item.curVal / item.baseVal)));
    const popScale = bossAnim.itemPop > 0 ? 1 + (bossAnim.itemPop / 14) * 0.24 : 1;
    const spr = item.kind === 'bomb' ? sprites.itemBomb : sprites.itemHeal;
    const ih = Math.round(92 * ratioScale * popScale);
    const aspectI = spr.complete && spr.naturalHeight > 0 ? spr.naturalWidth / spr.naturalHeight : 0.85;
    const iw = Math.round(ih * aspectI);

    ctx.save();
    ctx.translate(Math.round(pos.x), Math.round(pos.y));
    ctx.rotate(Math.sin(now / 150) * 0.28);
    if (spr.complete && spr.naturalWidth > 0) {
      ctx.drawImage(spr, Math.round(-iw / 2), Math.round(-ih / 2), iw, ih);
    }
    ctx.restore();

    const exact = item.curVal === item.targetVal;
    let actionLabel = '';
    let badgeBg = '#ffe0e4';
    if (item.kind === 'bomb') {
      if (S.gear !== 'shield') {
        actionLabel = `⚠ Bomb ${item.baseVal} · Need Shield!`;
      } else if (exact) {
        actionLabel = `🛡 EXACT ${item.curVal} HP ✓`;
        badgeBg = '#dff5e3';
      } else if (item.curVal > item.targetVal) {
        actionLabel = `⚠ ${item.curVal} OVERCHARGE!`;
      } else {
        actionLabel = `🛡 ${item.curVal} HP (Base ${item.baseVal})`;
        badgeBg = '#fff3d1';
      }
    } else {
      if (S.gear !== 'gloves') {
        actionLabel = `⚠ Heal ${item.curVal} · Need Gloves!`;
      } else if (exact) {
        actionLabel = `🧤 EXACT +${item.curVal} HP ✓`;
        badgeBg = '#dff5e3';
      } else {
        actionLabel = `🧤 +${item.curVal} HP (Base ${item.baseVal})`;
        badgeBg = '#fff3d1';
      }
    }
    drawBadge(pos.x, pos.y - ih / 2 - 42, actionLabel, '#261a24', badgeBg, 220);
  }

  // Reflected blazing bomb flying back to Boss!
  if (reflectedProj) {
    const u = reflectedProj.t;
    const rx = 285 + (bossPosX - 285) * u;
    const ry = GROUND_Y - 135 - Math.sin(u * Math.PI) * 165;
    ctx.save();
    ctx.translate(Math.round(rx), Math.round(ry));
    ctx.rotate(u * 14);
    ctx.shadowColor = '#ffe066';
    ctx.shadowBlur = 18;
    if (sprites.itemBomb.complete && sprites.itemBomb.naturalWidth > 0) {
      ctx.drawImage(sprites.itemBomb, -46, -46, 92, 92);
    }
    ctx.restore();
  }
}

function drawStormBeast(S, now) {
  if (!S || S.worldId !== 1) return;
  const cx = Math.round(chaser.x - camX);
  const hopPeriod = Math.max(70, 175 - (chaser.speed - chaser.baseSpeed) * 1.4);
  const hop = flow === 'playing' && !guideOpen ? Math.abs(Math.sin(now / hopPeriod)) * 10 : 0;
  const cy = GROUND_Y - hop;
  const bh = 128;
  const aspect = sprites.monsterChaser.complete && sprites.monsterChaser.naturalHeight > 0
    ? sprites.monsterChaser.naturalWidth / sprites.monsterChaser.naturalHeight : 1.49;
  const bw = Math.round(bh * aspect);

  const rawGap = Math.round(hero.x - chaser.x);
  const absGap = Math.abs(rawGap);
  const spd = Math.round(chaser.speed);
  const closeThreat = rawGap >= -40 && rawGap < 160;
  if (closeThreat && flow === 'playing' && !reducedMotion.matches) {
    const pulse = 0.14 + 0.14 * Math.sin(now / 90);
    ctx.fillStyle = `rgba(217, 59, 72, ${pulse.toFixed(2)})`;
    ctx.fillRect(0, 0, 32, 800);
  }

  if (cx >= -140 && cx <= 1420) {
    ctx.save();
    ctx.fillStyle = 'rgba(20, 14, 30, 0.42)';
    ctx.beginPath();
    ctx.ellipse(cx, GROUND_Y - 2, bw * 0.42, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    if (chaser.catchCooldown > 0 && chaser.catchCooldown % 6 < 3) ctx.globalAlpha = 0.65;
    if (sprites.monsterChaser.complete && sprites.monsterChaser.naturalWidth > 0) {
      ctx.drawImage(sprites.monsterChaser, Math.round(cx - bw / 2), Math.round(cy - bh), bw, bh);
    }
    ctx.restore();

    drawBadge(
      Math.max(116, cx),
      cy - bh - 38,
      closeThreat ? `⚠ RUN! ${spd}px/s` : `Beast ${absGap}px · ${spd}px/s`,
      closeThreat ? '#9e1b32' : '#fff3d1',
      closeThreat ? '#ffe0e4' : '#283652',
      195
    );
  } else if (cx < -140 && flow === 'playing') {
    const fast = spd >= 75;
    drawBadge(152, GROUND_Y - 72, `◀ BEAST ${absGap}px · ${spd}px/s`, fast ? '#7a2e16' : '#dff5e3', fast ? '#fff3d1' : '#1e5732', 240);
  }
}

function drawEndingOverlay(now) {
  if (flow !== 'ending' || !endingAnim) return;
  const won = endingAnim.outcome === 'won';
  const u = Math.min(1, endingAnim.t);
  const pulse = 1 + Math.sin(now / 90) * 0.04;

  // Background tint
  ctx.fillStyle = won ? 'rgba(42, 92, 58, 0.24)' : 'rgba(130, 22, 36, 0.28)';
  ctx.fillRect(0, 0, 1280, 800);

  // Confetti / smoke squares
  for (const c of endingAnim.confetti) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - u * 0.35);
    ctx.translate(Math.round(c.x), Math.round(c.y));
    ctx.rotate(c.rot);
    ctx.fillStyle = c.color;
    ctx.fillRect(-c.size / 2, -c.size / 2, c.size, c.size);
    ctx.strokeStyle = '#261a24';
    ctx.lineWidth = 2;
    ctx.strokeRect(-c.size / 2, -c.size / 2, c.size, c.size);
    ctx.restore();
  }

  // Animated Pop-in Victory / Defeat Banner
  const pop = u < 0.22 ? (u / 0.22) * 1.12 : 1.0;
  ctx.save();
  ctx.translate(640, 200);
  ctx.scale(pop * pulse, pop * pulse);
  const bw = 540;
  const bh = 104;
  ctx.fillStyle = won ? '#fff3d1' : '#ffe0e4';
  ctx.fillRect(-bw / 2, -bh / 2, bw, bh);
  ctx.strokeStyle = '#261a24';
  ctx.lineWidth = 5;
  ctx.strokeRect(-bw / 2, -bh / 2, bw, bh);
  ctx.fillStyle = won ? '#1e5732' : '#9e1b32';
  ctx.font = '900 34px "Silkscreen", ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(endingAnim.banner, 0, 12);
  ctx.restore();
}

function drawFlagpole(x) {
  const fx = Math.round(x - camX);
  if (fx < -140 || fx > 1420) return;
  const flagH = 296;
  const aspect = sprites.propFlag.complete && sprites.propFlag.naturalHeight > 0
    ? sprites.propFlag.naturalWidth / sprites.propFlag.naturalHeight : 0.45;
  const flagW = Math.round(flagH * aspect);
  if (sprites.propFlag.complete && sprites.propFlag.naturalWidth > 0) {
    ctx.drawImage(sprites.propFlag, Math.round(fx - flagW * 0.28), GROUND_Y - flagH, flagW, flagH);
  }
}

function drawGround(S) {
  const theme = S?.worldId === 1 ? 'storm' : S?.worldId === 3 ? 'boss' : 'meadow';
  ctx.fillStyle = theme === 'boss' ? '#6a627d' : theme === 'storm' ? '#3f7349' : '#7ed957';
  ctx.fillRect(0, GROUND_Y, 1280, 7);
  ctx.fillStyle = theme === 'boss' ? '#494259' : theme === 'storm' ? '#2c5435' : '#5da657';
  ctx.fillRect(0, GROUND_Y + 7, 1280, 14);
  ctx.fillStyle = theme === 'boss' ? '#312b3d' : theme === 'storm' ? '#1c3823' : '#3b7a38';
  ctx.fillRect(0, GROUND_Y + 21, 1280, 7);
  ctx.fillStyle = theme === 'boss' ? '#3a3447' : theme === 'storm' ? '#453528' : '#8b5233';
  ctx.fillRect(0, GROUND_Y + 28, 1280, 108);

  const tile = 56;
  const offset = -(Math.floor(camX) % tile);
  for (let gx = offset - tile; gx < 1340; gx += tile) {
    ctx.fillStyle = theme === 'boss' ? '#4e4760' : theme === 'storm' ? '#594534' : '#a36440';
    ctx.fillRect(gx + 2, GROUND_Y + 36, tile - 5, 30);
    ctx.fillRect(gx + 28, GROUND_Y + 70, tile - 5, 30);
    ctx.fillStyle = theme === 'boss' ? '#262130' : theme === 'storm' ? '#2b1e16' : '#633720';
    ctx.fillRect(gx + 2, GROUND_Y + 63, tile - 5, 3);
    ctx.fillRect(gx + 28, GROUND_Y + 97, tile - 5, 3);
  }
  ctx.fillStyle = '#261a24';
  ctx.fillRect(0, GROUND_Y - 3, 1280, 3);
}

function drawFrame(now) {
  if (lastFrameTime === null) lastFrameTime = now;
  const rawDt = Math.min(64, Math.max(0, now - lastFrameTime));
  lastFrameTime = now;

  if (hitStopFrames > 0) hitStopFrames--;
  else updatePhysics(rawDt, now);

  drawMapAmbient(now);
  const S = kernel.S;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  if (shake > 0 && !reducedMotion.matches) {
    ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
  }

  // Backdrop by world
  const bg = S?.worldId === 1
    ? backdrops.storm
    : S?.worldId === 2
      ? backdrops.kitchen
      : S?.worldId === 3
        ? backdrops.boss
        : backdrops.meadow;
  ctx.fillStyle = S?.worldId === 1 ? '#1e2b3d' : S?.worldId === 3 ? '#1e192b' : '#7cc6e8';
  ctx.fillRect(0, 0, 1280, 800);

  if (bg && bg.complete && bg.naturalWidth > 0) {
    if (S?.mode === 'cook' || S?.mode === 'boss') {
      ctx.drawImage(bg, 0, 0, 1280, 800);
    } else {
      const bgW = 1420;
      const parallaxX = -((camX * 0.25) % bgW);
      ctx.drawImage(bg, parallaxX, 0, bgW, 740);
      ctx.drawImage(bg, parallaxX + bgW, 0, bgW, 740);
    }
  }

  // World 2 Animated Storm Rain + Lightning Bolt
  if (S?.worldId === 1 && !reducedMotion.matches) {
    if (lightningFlash > 0) {
      ctx.fillStyle = `rgba(220, 244, 255, ${(lightningFlash / 12) * 0.35})`;
      ctx.fillRect(0, 0, 1280, GROUND_Y);
      if (lightningBolt.length > 1) {
        ctx.strokeStyle = '#e0f8ff';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(lightningBolt[0].x, lightningBolt[0].y);
        for (let i = 1; i < lightningBolt.length; i++) {
          ctx.lineTo(lightningBolt[i].x, lightningBolt[i].y);
        }
        ctx.stroke();
      }
    }
    ctx.strokeStyle = 'rgba(180, 224, 255, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (const r of raindrops) {
      ctx.moveTo(r.x, r.y);
      ctx.lineTo(r.x - r.len * 0.32, r.y + r.len);
    }
    ctx.stroke();
  }

  if (S?.mode === 'cook') {
    drawKitchenScene(S, now);
  } else if (S?.mode === 'boss') {
    drawBossArena(S, now);
  } else {
    drawGround(S);
    if (S) {
      for (const c of bonusCoins) {
        if (c.taken) continue;
        const cx = Math.round(c.x - camX);
        if (cx < -40 || cx > 1320) continue;
        const bob = Math.sin(now / 260 + c.phase) * 5;
        const spinScale = Math.max(0.28, Math.abs(Math.cos(now / 240 + c.phase)));
        const coinH = 34;
        const coinW = Math.round(28 * spinScale);
        if (sprites.propCoin.complete && sprites.propCoin.naturalWidth > 0) {
          ctx.drawImage(sprites.propCoin, Math.round(cx - coinW / 2), Math.round(c.y + bob - coinH / 2), coinW, coinH);
        }
      }
      for (const ob of S.obstacles) drawObstacle(ob, now, S);
      drawFlagpole((S.obstacles.at(-1)?.x || 520) + 320);
      drawStormBeast(S, now);
      const endJump = (flow === 'ending' && endingAnim?.outcome === 'won')
        ? -Math.abs(Math.sin(endingAnim.t * Math.PI * 3)) * 46 : 0;
      drawPixelHero(hero.x - camX, hero.y + endJump, hero.animH, hero.facing, hero.walkPhase, hero.squash, now, S);
    }
  }

  // Shockwaves, Dust Clouds, Brick Debris, Particles & Floaters
  for (let i = shockwaves.length - 1; i >= 0; i--) {
    const sw = shockwaves[i];
    sw.r += (sw.maxR - sw.r) * 0.22;
    sw.life -= 0.06;
    if (sw.life <= 0) { shockwaves.splice(i, 1); continue; }
    ctx.save();
    ctx.globalAlpha = Math.max(0, sw.life * 0.85);
    ctx.strokeStyle = sw.color;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(Math.round(sw.x - camX), Math.round(sw.y), Math.round(sw.r), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  for (let i = dustClouds.length - 1; i >= 0; i--) {
    const d = dustClouds[i];
    d.x += d.vx; d.y += d.vy; d.r += 0.45; d.life -= 0.035;
    if (d.life <= 0) { dustClouds.splice(i, 1); continue; }
    ctx.save();
    ctx.globalAlpha = Math.max(0, d.life * 0.6);
    ctx.fillStyle = '#efe3cc';
    ctx.beginPath();
    ctx.arc(Math.round(d.x - camX), Math.round(d.y), Math.round(d.r), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  for (let i = debris.length - 1; i >= 0; i--) {
    const b = debris[i];
    b.x += b.vx; b.y += b.vy; b.vy += 0.44; b.rot += b.vrot;
    if (b.y >= GROUND_Y - 6 && b.vy > 0) {
      b.y = GROUND_Y - 6; b.vy = -b.vy * 0.42; b.vx *= 0.72; b.vrot *= 0.65; b.bounces++;
    }
    b.life -= 0.018;
    if (b.life <= 0 || b.bounces > 3) { debris.splice(i, 1); continue; }
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, b.life));
    ctx.translate(Math.round(b.x - camX), Math.round(b.y));
    ctx.rotate(b.rot);
    ctx.fillStyle = b.color;
    ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
    ctx.strokeStyle = '#261a24';
    ctx.lineWidth = 2;
    ctx.strokeRect(-b.w / 2, -b.h / 2, b.w, b.h);
    ctx.restore();
  }

  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx; p.y += p.vy; p.vy += p.gravity; p.life -= 0.025;
    if (p.life <= 0) { particles.splice(i, 1); continue; }
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
    ctx.fillStyle = p.color;
    ctx.fillRect(Math.round(p.x - camX), Math.round(p.y), p.size, p.size);
    ctx.strokeStyle = '#261a24';
    ctx.lineWidth = 2;
    ctx.strokeRect(Math.round(p.x - camX), Math.round(p.y), p.size, p.size);
  }
  ctx.globalAlpha = 1;

  // Broken Boss armor plates & gears
  for (const sh of bossShards) {
    ctx.save();
    ctx.translate(Math.round(sh.x - camX), Math.round(sh.y));
    ctx.rotate(sh.rot);
    ctx.fillStyle = sh.color;
    ctx.strokeStyle = '#261a24';
    ctx.lineWidth = 2;
    if (sh.isGear) {
      ctx.beginPath();
      ctx.arc(0, 0, sh.size * 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillRect(-sh.size * 0.65, -2, sh.size * 1.3, 4);
      ctx.fillRect(-2, -sh.size * 0.65, 4, sh.size * 1.3);
    } else {
      ctx.fillRect(-sh.size * 0.6, -sh.size * 0.4, sh.size * 1.2, sh.size * 0.8);
      ctx.strokeRect(-sh.size * 0.6, -sh.size * 0.4, sh.size * 1.2, sh.size * 0.8);
    }
    ctx.restore();
  }

  for (let i = floaters.length - 1; i >= 0; i--) {
    const f = floaters[i];
    f.y -= 1.1; f.life -= 0.02;
    if (f.life <= 0) { floaters.splice(i, 1); continue; }
    ctx.globalAlpha = Math.max(0, f.life);
    ctx.font = '900 20px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.strokeStyle = '#261a24';
    ctx.lineWidth = 5;
    ctx.strokeText(f.text, Math.round(f.x - camX), Math.round(f.y));
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, Math.round(f.x - camX), Math.round(f.y));
  }
  ctx.globalAlpha = 1;
  drawEndingOverlay(now);
  ctx.restore();

  requestAnimationFrame(drawFrame);
}

function wireEvents() {
  $('#start').onclick = () => startRun(true);
  $('#start-nodemo').onclick = () => startRun(false);
  const guideGoBtn = $('#btn-guide-go');
  if (guideGoBtn) {
    guideGoBtn.onclick = () => {
      guideOpen = false;
      lastFrameTime = performance.now();
      renderUI();
    };
  }
  const pauseGuideBtn = $('#btn-pause-guide');
  if (pauseGuideBtn) {
    pauseGuideBtn.onclick = () => {
      flow = 'playing';
      openWorldGuide(kernel.S?.worldId ?? 0);
      renderUI();
    };
  }
  $('#btn-skip-demo').onclick = () => { demoOn = false; renderUI(); };
  $('#btn-unlock-all').onclick = () => {
    teacherUnlockAll = !teacherUnlockAll;
    if (!teacherUnlockAll && RULES.selectedWorld > unlockedWorld) {
      selectWorld(unlockedWorld);
    } else {
      renderWorldMap();
    }
  };
  $('#btn-help').onclick = () => {
    if (flow !== 'playing') return;
    demoOn = !demoOn;
    demoUntilCleared = (kernel.S?.good || 0) + 1;
    renderUI();
  };
  $('#pause').onclick = () => {
    if (flow === 'playing') { flow = 'paused'; renderUI(); }
    else if (flow === 'paused') { flow = 'playing'; lastFrameTime = performance.now(); renderUI(); }
  };
  $('#resume').onclick = () => { flow = 'playing'; lastFrameTime = performance.now(); renderUI(); };
  $('#reset').onclick = resetToReady;
  $('#restart').onclick = () => restartRun();
  $('#end-reset').onclick = resetToReady;
  $('#btn-next-world').onclick = () => {
    const nextId = Math.min(3, (kernel.S?.worldId ?? 0) + 1);
    selectWorld(nextId, true);
    startRun(true);
  };
  $('#btn-sound').onclick = () => { soundOn = !soundOn; unlockAudio(); renderUI(); };
  $('#btn-pad').onclick = () => { userToggledPad = true; touchPadOn = !touchPadOn; renderUI(); };
  const wakeAudio = () => { unlockAudio(); syncMusic(); };
  window.addEventListener('pointerdown', wakeAudio, { passive: true });
  window.addEventListener('touchstart', wakeAudio, { passive: true });
  window.addEventListener('click', wakeAudio, { passive: true });
  window.addEventListener('keydown', wakeAudio);

  function bindTouchPad(btn, keyName) {
    if (!btn) return;
    const setDown = (e) => {
      e.preventDefault();
      try { btn.setPointerCapture(e.pointerId); } catch {}
      keys[keyName] = true;
      btn.classList.add('pressed');
    };
    const setUp = (e) => {
      e.preventDefault();
      keys[keyName] = false;
      btn.classList.remove('pressed');
    };
    btn.addEventListener('pointerdown', setDown);
    btn.addEventListener('pointerup', setUp);
    btn.addEventListener('pointercancel', setUp);
    btn.addEventListener('lostpointercapture', setUp);
  }
  bindTouchPad($('#btn-pad-left'), 'left');
  bindTouchPad($('#btn-pad-right'), 'right');
  bindTouchPad($('#btn-pad-jump'), 'jump');

  $('#btn-gear-shield').onclick = () => setGear('shield');
  $('#btn-gear-gloves').onclick = () => setGear('gloves');

  for (let i = 0; i < 4; i++) {
    $(`#btn-scale-${i}`).onclick = () => doAction(`scale-${i}`);
  }
  $('#btn-advance').onclick = () => doAction('advance');

  window.addEventListener('keydown', (e) => {
    if (flow === 'playing' && guideOpen) {
      if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) {
        e.preventDefault();
        guideOpen = false;
        lastFrameTime = performance.now();
        renderUI();
      } else if ((e.key.toLowerCase() === 'p' || e.key === 'Escape') && !e.repeat) {
        flow = 'paused';
        renderUI();
      }
      return;
    }
    if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'd') keys.right = true;
    if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'a') keys.left = true;
    if (e.key === ' ' || e.key === 'ArrowUp' || e.key.toLowerCase() === 'w') {
      if (flow === 'playing') e.preventDefault();
      keys.jump = true;
    }

    if (e.repeat) return;
    if (e.key === 'Enter' && flow === 'ready') { startRun(true); return; }
    if (e.key.toLowerCase() === 'p' || e.key === 'Escape') {
      if (flow === 'playing') { flow = 'paused'; renderUI(); }
      else if (flow === 'paused') { flow = 'playing'; lastFrameTime = performance.now(); renderUI(); }
      return;
    }
    if (e.key.toLowerCase() === 'r') { resetToReady(); return; }
    if (flow !== 'playing') return;
    if (e.key === '1') doAction('scale-0');
    else if (e.key === '2') doAction('scale-1');
    else if (e.key === '3') doAction('scale-2');
    else if (e.key === '4') doAction('scale-3');
    else if (e.key.toLowerCase() === 'q') setGear('shield');
    else if (e.key.toLowerCase() === 'e') setGear('gloves');
    else if (e.key === 'Enter') doAction('advance');
  });

  window.addEventListener('keyup', (e) => {
    if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'd') keys.right = false;
    if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'a') keys.left = false;
    if (e.key === ' ' || e.key === 'ArrowUp' || e.key.toLowerCase() === 'w') keys.jump = false;
  });

  window.addEventListener('resize', fitStage);
  window.addEventListener('orientationchange', fitStage);
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', fitStage);
  }
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(fitStage).observe($('#viewport'));
  }

  kernel.on((ev) => {
    if (ev === 'restore') {
      flow = G.status() === 'playing' ? 'playing' : 'ended';
      resetHeroToState(kernel.S);
    }
    if (ev === 'reset') resetHeroToState(kernel.S);
    if (ev === 'step') {
      const S = kernel.S;
      if (S.mode === 'size') {
        hero.animH = S.height;
        const cur = S.obstacles[S.index];
        if (cur && hero.x > cur.x - 160) hero.x = cur.x - 180;
      }
    }
    renderUI();
  });
}

async function boot() {
  runHistory = loadJSON(HIST_KEY, []);
  worldBest = loadJSON(BEST_KEY, {});
  try {
    const rawUnlock = Number(localStorage.getItem(UNLOCK_KEY) || '0');
    if (Number.isFinite(rawUnlock)) unlockedWorld = Math.max(0, Math.min(3, rawUnlock));
  } catch {}
  try {
    const res = await fetch('i18n/en.json');
    dict = await res.json();
  } catch { dict = {}; }

  fitStage();
  wireEvents();
  G.reset(initialSeed);
  resetHeroToState(kernel.S);

  $('#ready-title').textContent = t('mapTitle');
  $('#ready-goal').textContent = t('mapSubtitle');
  $('#ready-rules').textContent = t('rules');
  $('#start').textContent = t('start');
  $('#start-nodemo').textContent = t('startNoDemo');
  $('#pause-title').textContent = t('paused');
  $('#resume').textContent = t('resume');
  $('#reset').textContent = t('backToStart');
  $('#restart').textContent = t('restart');
  $('#end-reset').textContent = t('backToStart');
  $('#btn-next-world').textContent = t('nextWorld');
  $('#history-label').textContent = t('historyLabel');

  selectWorld(0, false);
  window.__GA_READY__ = true;
  window.__GA_UI__ = {
    getChaser: () => ({ ...chaser }),
    getMusicTheme,
    getAudioState,
    getLayout: () => currentLayout,
  };
  requestAnimationFrame(drawFrame);
}

boot();
