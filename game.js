import * as THREE from './vendor/three.module.js';
import { createSim } from './sim.js';
import { makeVehicle, makeHero, makeWorks, makeRock, makeOil, makeCapsule } from './models.js';
import { buildWorld } from './world.js';
import { createColon } from './colon.js';
import { createCutscene3D } from './cutscene3d.js';

(function () {
'use strict';
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;

const DATA = window.DSY_LEVELS;
if (!DATA || !DATA.worlds) throw new Error('levels.js mancante');
const sim = createSim(DATA);
const G = sim.G, LEVELS = sim.LEVELS, N = LEVELS.length;

// ---------------------------------------------------------------- storage
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
};
const SAVE_KEY = 'dsy-progress-v1', SET_KEY = 'dsy-settings-v1';
let save = store.get(SAVE_KEY, null);
if (!save || typeof save !== 'object') save = {};
save.unlocked = clamp(save.unlocked | 0, 0, N - 1);
save.stars = Array.isArray(save.stars) ? save.stars : [];
save.done = Array.isArray(save.done) ? save.done : [];
save.best = save.best && typeof save.best === 'object' ? save.best : {};
function persist() { store.set(SAVE_KEY, save); }
let settings = Object.assign({ ctrl: 'auto', sens: 1, invert: 0, mute: 0, quality: 'auto' }, store.get(SET_KEY, {}) || {});
function persistSettings() { store.set(SET_KEY, settings); }

// ---------------------------------------------------------------- renderer 3D
const glCanvas = $('gl');
let renderer = null, webglOK = true;
try {
  renderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: true, powerPreference: 'high-performance' });
} catch (e) { webglOK = false; }
if (!webglOK || !renderer) {
  const e = $('bootErr'); e.classList.remove('hidden');
  $('bootErrTxt').textContent = 'Questo browser non riesce ad avviare la grafica 3D (WebGL). Prova ad aggiornare iOS o a riaprire la pagina.';
  throw new Error('WebGL non disponibile');
}
glCanvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); const b = $('bootErr'); b.classList.remove('hidden'); $('bootErrTxt').textContent = 'La grafica si è interrotta.'; }, false);

let W = 0, H = 0, DPR = 1, pixelRatio = 1.5;
let safeTop = 0, safeBot = 0;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(66, 1, 0.3, 600);
const cut3d = createCutscene3D();
const hudCanvas = $('hud2d');
const colon = createColon(hudCanvas);
const hctx = hudCanvas.getContext('2d');

let quality = 'high';
function applyQuality() {
  const q = settings.quality === 'auto' ? quality : settings.quality;
  const cap = q === 'low' ? 1.0 : 1.35;
  pixelRatio = Math.min(window.devicePixelRatio || 1, cap);
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(W, H, false);
}
function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth; H = window.innerHeight;
  const land = W > H && Math.min(W, H) < 600;
  $('rotate').classList.toggle('hidden', !land);
  if (land && G.state === 'play') pauseGame('Ruota il telefono in verticale per giocare.');
  applyQuality();
  camera.aspect = W / H;
  camera.fov = W < H ? 68 : 58;
  camera.updateProjectionMatrix();
  cut3d.resize(W, H);
  hudCanvas.width = Math.round(W * DPR); hudCanvas.height = Math.round(H * DPR);
  colon.resize(W, H, DPR);
  colon.layout(safeBot);
}
try {
  const probe = document.createElement('div'); probe.style.cssText = 'position:absolute;top:0;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom);visibility:hidden'; document.body.appendChild(probe);
  const pcs = getComputedStyle(probe); safeTop = parseFloat(pcs.paddingTop) || 0; safeBot = parseFloat(pcs.paddingBottom) || 0; probe.remove();
} catch (e) {}

// ---------------------------------------------------------------- mondo e oggetti
let world = null, worldTheme = null;
const hero = makeHero(); scene.add(hero);
const objMeshes = new Map();
const CITY_CARS = ['#d94b3d', '#3d7fd9', '#e8e3d5', '#f2c230', '#4faa5a', '#8a8f99', '#e07b2a', '#7a4fb0'];
const NIGHT_CARS = ['#b9c2d6', '#7d8aa8', '#c9b27a', '#8fa6b8', '#a35d5d', '#d8dbe3', '#5f7f9a'];
function vehicleColor(o, night) {
  if (o.type === 'taxi') return '#f6c21a';
  if (o.type === 'bus') return '#2f8f8a';
  if (o.type === 'truck') return '#d8452f';
  const pal = night ? NIGHT_CARS : CITY_CARS; return pal[o.color % pal.length];
}
function meshFor(o) {
  let m = objMeshes.get(o.id);
  if (m) return m;
  const night = worldTheme === 'coast';
  if (o.type === 'capsule') m = makeCapsule();
  else if (o.type === 'works') m = makeWorks();
  else if (o.type === 'rock') m = makeRock();
  else if (o.type === 'oil') m = makeOil();
  else m = makeVehicle(o.type, vehicleColor(o, night), night);
  m.userData.oid = o.id;
  scene.add(m); objMeshes.set(o.id, m);
  return m;
}
function clearObjects() { for (const m of objMeshes.values()) scene.remove(m); objMeshes.clear(); }
function setWorld(theme) {
  if (worldTheme === theme) return;
  if (world) { scene.remove(world.root); }
  world = buildWorld(scene, theme, DATA.lanes * DATA.laneWidth); worldTheme = theme;
  clearObjects();
}

// particelle instanziate (scintille, detriti, fumo gomme, scie di vento = 3 draw call totali)
const _fxDummy = new THREE.Object3D();
const _fxCol = new THREE.Color();

const MAX_PARTS = 84;
const partMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.20, 0.20, 0.20), new THREE.MeshBasicMaterial({ color: 0xffffff }), MAX_PARTS);
partMesh.frustumCulled = false;
scene.add(partMesh);
const parts = Array.from({ length: MAX_PARTS }, () => ({ t: 0, maxT: 1, x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, rv: 0, s: 1 }));
let partCursor = 0;
function spawnParticles(x, y, z, colors, n, speed) {
  for (let i = 0; i < n; i++) {
    const idx = partCursor; partCursor = (partCursor + 1) % MAX_PARTS;
    const p = parts[idx];
    const a = Math.random() * Math.PI * 2, s = speed * (0.45 + Math.random() * 0.9);
    p.x = x; p.y = y; p.z = z; p.vx = Math.cos(a) * s; p.vy = 2.4 + Math.random() * s * 0.85; p.vz = Math.sin(a) * s - 2;
    p.rx = Math.random() * 6; p.ry = Math.random() * 6; p.rv = 6 + Math.random() * 10;
    p.maxT = p.t = 0.55 + Math.random() * 0.45; p.s = 0.8 + Math.random() * 0.9;
    partMesh.setColorAt(idx, _fxCol.set(colors[i % colors.length]));
  }
  if (partMesh.instanceColor) partMesh.instanceColor.needsUpdate = true;
}

const MAX_SMOKE = 48;
const smokeMesh = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.28, 0), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.48 }), MAX_SMOKE);
smokeMesh.frustumCulled = false;
scene.add(smokeMesh);
const smokes = Array.from({ length: MAX_SMOKE }, () => ({ t: 0, maxT: 0.5, x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0, s0: 0.5 }));
let smokeCursor = 0;
function spawnSmoke(x, y, z, color, count, spread) {
  for (let i = 0; i < count; i++) {
    const idx = smokeCursor; smokeCursor = (smokeCursor + 1) % MAX_SMOKE;
    const p = smokes[idx];
    p.x = x + (Math.random() - 0.5) * spread; p.y = y; p.z = z + (Math.random() - 0.5) * 0.4;
    p.vx = (Math.random() - 0.5) * 1.4; p.vy = 0.8 + Math.random() * 1.2; p.vz = 14 + Math.random() * 8;
    p.maxT = p.t = 0.36 + Math.random() * 0.25; p.s0 = 0.55 + Math.random() * 0.5;
    smokeMesh.setColorAt(idx, _fxCol.set(color));
  }
  if (smokeMesh.instanceColor) smokeMesh.instanceColor.needsUpdate = true;
}

function updateParticles(dt) {
  for (let i = 0; i < MAX_PARTS; i++) {
    const p = parts[i];
    if (p.t > 0) {
      p.t -= dt; p.vy -= 16 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.rx += p.rv * dt; p.ry += p.rv * dt;
      if (p.y < 0.08) { p.y = 0.08; p.vy *= -0.35; }
      const sc = p.s * clamp(p.t / p.maxT * 1.5, 0, 1);
      _fxDummy.position.set(p.x, p.y, p.z); _fxDummy.rotation.set(p.rx, p.ry, 0); _fxDummy.scale.setScalar(sc);
    } else { _fxDummy.position.set(0, -99, 0); _fxDummy.scale.setScalar(0.001); }
    _fxDummy.updateMatrix(); partMesh.setMatrixAt(i, _fxDummy.matrix);
  }
  partMesh.instanceMatrix.needsUpdate = true;

  for (let i = 0; i < MAX_SMOKE; i++) {
    const p = smokes[i];
    if (p.t > 0) {
      p.t -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const k = 1 - p.t / p.maxT;
      const sc = p.s0 * (0.6 + k * 1.7) * clamp(p.t * 4, 0, 1);
      _fxDummy.position.set(p.x, p.y, p.z); _fxDummy.rotation.set(k * 2, k * 1.5, 0); _fxDummy.scale.setScalar(sc);
    } else { _fxDummy.position.set(0, -99, 0); _fxDummy.scale.setScalar(0.001); }
    _fxDummy.updateMatrix(); smokeMesh.setMatrixAt(i, _fxDummy.matrix);
  }
  smokeMesh.instanceMatrix.needsUpdate = true;
}

// scie di vento (1 sola InstancedMesh da 44 linee!)
const WIND_N = 44;
const windMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.055, 0.055, 5.2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.42 }), WIND_N);
windMesh.frustumCulled = false;
scene.add(windMesh);
const windLines = Array.from({ length: WIND_N }, () => ({ x: 0, y: -99, z: 0, life: 0, spd: 1 }));
function updateWind(dt, active) {
  const boost = active ? 1 + clamp((G.turd - 0.5) * 0.9, 0, 0.5) : 0;
  for (let i = 0; i < WIND_N; i++) {
    const w = windLines[i];
    w.life -= dt;
    if (w.life <= 0) {
      if (!active || Math.random() < 0.14) { w.y = -99; w.life = 0.12; }
      else {
        const side = Math.random() < 0.5 ? -1 : 1;
        w.x = side * (2.6 + Math.random() * 6.5); w.y = 0.4 + Math.random() * 3.8; w.z = -38 - Math.random() * 35;
        w.spd = 0.9 + Math.random() * 0.5; w.life = 0.75;
      }
    }
    if (w.y > -50 && active) {
      w.z += (DATA.speed * 1.45 + 26) * w.spd * boost * dt;
      if (w.z > 8) { w.life = 0; w.y = -99; }
      const sc = clamp(w.life / 0.25, 0, 1);
      _fxDummy.position.set(w.x + hero.position.x * 0.45, w.y, hero.position.z + w.z);
      _fxDummy.rotation.set(0, 0, 0);
      _fxDummy.scale.set(1, 1, sc * boost);
    } else { _fxDummy.position.set(0, -99, 0); _fxDummy.scale.setScalar(0.001); }
    _fxDummy.updateMatrix(); windMesh.setMatrixAt(i, _fxDummy.matrix);
  }
  windMesh.instanceMatrix.needsUpdate = true;
}

// fascio fari notturno
const beamTex = (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 128; const x = c.getContext('2d'); const g = x.createLinearGradient(0, 128, 0, 0); g.addColorStop(0, 'rgba(255,240,190,.55)'); g.addColorStop(1, 'rgba(255,240,190,0)'); x.fillStyle = g; x.beginPath(); x.moveTo(22, 128); x.lineTo(42, 128); x.lineTo(64, 0); x.lineTo(0, 0); x.fill(); return new THREE.CanvasTexture(c); })();
const beams = new THREE.Group();
for (const sx of [-1, 1]) { const b = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 22), new THREE.MeshBasicMaterial({ map: beamTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); b.rotation.x = -Math.PI / 2; b.position.set(sx * 0.6, 0.06, -12.5); beams.add(b); }
beams.visible = false; hero.add(beams);

// ---------------------------------------------------------------- camera (3/4 leggero, bassa e dinamica)
const cam = { x: 0.9, y: 3.1, z: 7.9, roll: 0, side: 0.85, fov: 68 };
function updateCamera(dt, menuMode) {
  if (menuMode) {
    const t = clock * 0.38;
    camera.position.set(hero.position.x + 1.35 + Math.sin(t) * 0.55, 2.35, hero.position.z + 7.2);
    camera.lookAt(hero.position.x * 0.6, 1.0, hero.position.z - 6);
    camera.setViewOffset(W, H, 0, H * 0.04, W, H);
    return;
  }
  const sideTarget = 0.82 + G.steer * 0.62;
  cam.side += (sideTarget - cam.side) * Math.min(1, dt * 4.5);
  const tx = hero.position.x * 0.78 + cam.side;
  cam.x += (tx - cam.x) * Math.min(1, dt * 6);
  const kick = G.kick || 0;
  const targetZ = hero.position.z + 7.9 + kick * 1.4;
  cam.z += (targetZ - cam.z) * Math.min(1, dt * 9);
  const targetY = 3.05 + kick * 0.38;
  cam.y += (targetY - cam.y) * Math.min(1, dt * 8);
  camera.position.set(cam.x, cam.y, cam.z);

  const baseFov = W < H ? 68 : 58;
  const wantFov = baseFov + clamp((G.turd - 0.55) * 6, 0, 3.5) + kick * 3.5;
  if (Math.abs(wantFov - cam.fov) > 0.05) {
    cam.fov += (wantFov - cam.fov) * Math.min(1, dt * 8);
    camera.fov = cam.fov; camera.updateProjectionMatrix();
  }

  if (G.shake > 0) { const s = G.shake * 0.62; camera.position.x += (Math.random() - 0.5) * s; camera.position.y += (Math.random() - 0.5) * s; }
  const wob = G.state === 'play' && G.turd > 0.74 ? (G.turd - 0.74) / 0.26 : 0;
  if (wob > 0) {
    camera.position.x += Math.sin(clock * 15) * 0.09 * wob;
    camera.position.y += Math.cos(clock * 19) * 0.06 * wob;
  }

  camera.lookAt(hero.position.x * 0.88 - cam.side * 0.14, 1.05, hero.position.z - 20);
  camera.setViewOffset(W, H, 0, H * 0.13, W, H);
  const rollTarget = -G.steer * 0.048 + Math.sin(clock * 11) * 0.014 * wob;
  cam.roll += (rollTarget - cam.roll) * Math.min(1, dt * 6);
  camera.rotation.z += cam.roll;
}

// ---------------------------------------------------------------- audio
const A = {
  ctx: null, master: null, noise: null, engine: null, music: null, heart: null,
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain(); this.master.gain.value = settings.mute ? 0 : 0.9; this.master.connect(this.ctx.destination);
      const len = this.ctx.sampleRate * 2, buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate), ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
      this.noise = buf;
      const s = this.ctx.createBufferSource(); s.buffer = this.ctx.createBuffer(1, 1, 22050); s.connect(this.ctx.destination); s.start(0);
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    } catch (e) { this.ctx = null; }
  },
  get t() { return this.ctx.currentTime; },
  tone(f0, f1, dur, type, vol, delay, dest) {
    if (!this.ctx) return; const t = this.t + (delay || 0);
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(f0, t); if (f1) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.3, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest || this.master); o.start(t); o.stop(t + dur + 0.05);
  },
  burst(dur, vol, f0, f1, q, delay, type) {
    if (!this.ctx) return; const t = this.t + (delay || 0);
    const s = this.ctx.createBufferSource(); s.buffer = this.noise; s.loop = true;
    const bp = this.ctx.createBiquadFilter(); bp.type = type || 'bandpass'; bp.Q.value = q || 1; bp.frequency.setValueAtTime(f0, t); if (f1) bp.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = this.ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(bp); bp.connect(g); g.connect(this.master); s.start(t); s.stop(t + dur + 0.05);
  },
  engineStart() {
    if (!this.ctx || this.engine) return;
    try {
      const o = this.ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 62;
      const o2 = this.ctx.createOscillator(); o2.type = 'square'; o2.frequency.value = 31;
      const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 460;
      const g = this.ctx.createGain(); g.gain.value = 0.11;
      const wind = this.ctx.createBufferSource(); wind.buffer = this.noise; wind.loop = true;
      const wf = this.ctx.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 700; wf.Q.value = 0.5;
      const wg = this.ctx.createGain(); wg.gain.value = 0.05;
      o.connect(f); o2.connect(f); f.connect(g); g.connect(this.master); o.start(); o2.start();
      wind.connect(wf); wf.connect(wg); wg.connect(this.master); wind.start();
      this.engine = { o, o2, g, wind, wg };
    } catch (e) {}
  },
  engineStop() { if (this.engine) { try { this.engine.o.stop(); this.engine.o2.stop(); this.engine.wind.stop(); } catch (e) {} this.engine = null; } },
  engineLevel(v) { if (this.engine) { this.engine.g.gain.setTargetAtTime(v, this.t, 0.1); this.engine.wg.gain.setTargetAtTime(v * 0.8, this.t, 0.1); } },
  horn() { this.tone(420, 400, 0.25, 'square', 0.07); this.tone(520, 500, 0.25, 'square', 0.05); },
  crash() { this.burst(0.35, 0.6, 900, 120, 0.8); this.tone(140, 50, 0.3, 'triangle', 0.5); this.burst(0.2, 0.3, 4000, 2000, 2); },
  pickup() { [660, 880, 1320, 1760].forEach((f, i) => this.tone(f, f, 0.16, 'sine', 0.22, i * 0.06)); this.tone(200, 120, 0.25, 'sine', 0.25); },
  nearmiss(combo) { this.pling(combo); },
  // "Pling" brillante e corto, sale di un semitono per ogni combo
  pling(combo) {
    if (!this.ctx) return;
    const n = Math.max(0, Math.min((combo || 1) - 1, 10));
    const f = 1046.5 * Math.pow(2, n / 12);
    const t = this.t;
    const partials = [[1, 0.34, 0.22], [2.0, 0.14, 0.14], [3.01, 0.07, 0.09], [4.2, 0.035, 0.06]];
    for (const [m, v, d] of partials) {
      const o = this.ctx.createOscillator(), gg = this.ctx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(f * m, t);
      gg.gain.setValueAtTime(0.0001, t); gg.gain.exponentialRampToValueAtTime(v, t + 0.004); gg.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(gg); gg.connect(this.master); o.start(t); o.stop(t + d + 0.03);
    }
    this.cutLog && this.cutLog.push({ k: 'pling', combo: combo || 1, f });
  },
  click() { this.tone(700, 500, 0.06, 'square', 0.08); },
  heartbeat() { this.tone(70, 45, 0.12, 'sine', 0.55); this.tone(65, 40, 0.14, 'sine', 0.45, 0.18); },
  gurgle() { for (let i = 0; i < 5; i++) { const f = 90 + Math.random() * 120; this.tone(f, f * 0.6, 0.12, 'sine', 0.18, i * 0.09); } },
  fart(big) {
    if (!this.ctx) return;
    const dur = big ? 2.3 : 0.6;
    const t = this.t;
    const o = this.ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(big ? 78 : 95, t); o.frequency.exponentialRampToValueAtTime(big ? 42 : 60, t + dur);
    const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = big ? 700 : 900; lp.Q.value = 3;
    const g = this.ctx.createGain(); g.gain.value = 0;
    const lfo = this.ctx.createOscillator(); lfo.type = 'square'; lfo.frequency.setValueAtTime(big ? 19 : 26, t); lfo.frequency.exponentialRampToValueAtTime(big ? 9 : 18, t + dur);
    const lg = this.ctx.createGain(); lg.gain.value = 0.5;
    const base = this.ctx.createGain(); base.gain.value = 0.5;
    const amp = this.ctx.createGain(); amp.gain.value = 1;
    lfo.connect(lg); lg.connect(amp.gain); base.connect(amp.gain);
    o.connect(lp); lp.connect(g); g.connect(amp); amp.connect(this.master);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(big ? 0.55 : 0.35, t + 0.05);
    if (big) { for (let i = 0; i < 7; i++) { const tt = t + 0.3 + i * 0.27; g.gain.setTargetAtTime(0.25 + Math.random() * 0.35, tt, 0.06); } }
    g.gain.setTargetAtTime(0.0001, t + dur - 0.25, 0.1);
    o.start(t); lfo.start(t); o.stop(t + dur + 0.1); lfo.stop(t + dur + 0.1);
    const nb = big ? 26 : 6;
    for (let i = 0; i < nb; i++) { const d = Math.random() * dur * 0.9; const f = 180 + Math.random() * 700; this.tone(f, f * (0.4 + Math.random() * 0.4), 0.05 + Math.random() * 0.06, 'sine', big ? 0.22 : 0.12, d); }
    this.burst(dur, big ? 0.25 : 0.12, 500, 200, 0.7);
  },
  plop() { this.tone(300, 90, 0.12, 'sine', 0.3); },
  // "aaaaahh" di sollievo: voce sintetizzata a formanti (sorgente glottale + rumore di fiato),
  // intonazione che scende, vibrato leggero. Dura ~1.05 s, finisce prima del sorriso.
  sigh() {
    if (!this.ctx) return;
    const ctx = this.ctx, t = this.t, dur = 1.05;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(0.9, t + 0.10);
    out.gain.setValueAtTime(0.9, t + 0.55);
    out.gain.exponentialRampToValueAtTime(0.55, t + 0.82);
    out.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    out.connect(this.master);

    // sorgente glottale: dente di sega con caduta di tono e un po' di vibrato
    const src = ctx.createOscillator(); src.type = 'sawtooth';
    src.frequency.setValueAtTime(196, t);
    src.frequency.linearRampToValueAtTime(208, t + 0.12);
    src.frequency.exponentialRampToValueAtTime(150, t + 0.62);
    src.frequency.exponentialRampToValueAtTime(112, t + dur);
    const vib = ctx.createOscillator(); vib.type = 'sine'; vib.frequency.value = 5.2;
    const vibG = ctx.createGain(); vibG.gain.setValueAtTime(0.5, t); vibG.gain.linearRampToValueAtTime(4.5, t + dur);
    vib.connect(vibG); vibG.connect(src.frequency);
    const tilt = ctx.createBiquadFilter(); tilt.type = 'lowpass'; tilt.frequency.value = 3200; tilt.Q.value = 0.7;
    src.connect(tilt);

    // formanti della "a" aperta: F1 ~730, F2 ~1150, F3 ~2600, con leggera discesa verso la fine
    const formants = [[730, 620, 7, 1.0], [1180, 1020, 9, 0.62], [2600, 2400, 11, 0.22], [3400, 3200, 12, 0.08]];
    for (const [f0, f1, q, amp] of formants) {
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = q;
      bp.frequency.setValueAtTime(f0, t); bp.frequency.exponentialRampToValueAtTime(f1, t + dur);
      const fg = ctx.createGain(); fg.gain.value = amp;
      tilt.connect(bp); bp.connect(fg); fg.connect(out);
    }

    // fiato: rumore filtrato sulle stesse formanti, più presente all'inizio e in coda
    const br = ctx.createBufferSource(); br.buffer = this.noise; br.loop = true;
    const bmix = ctx.createGain();
    bmix.gain.setValueAtTime(0.55, t); bmix.gain.linearRampToValueAtTime(0.22, t + 0.25); bmix.gain.linearRampToValueAtTime(0.6, t + dur);
    for (const [f0, f1, q, amp] of formants.slice(0, 3)) {
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = q * 0.8;
      bp.frequency.setValueAtTime(f0, t); bp.frequency.exponentialRampToValueAtTime(f1, t + dur);
      const fg = ctx.createGain(); fg.gain.value = amp * 0.35;
      br.connect(bp); bp.connect(fg); fg.connect(bmix);
    }
    bmix.connect(out);
    // soffio largo iniziale "hh"
    const hh = ctx.createBiquadFilter(); hh.type = 'bandpass'; hh.frequency.value = 1800; hh.Q.value = 0.6;
    const hg = ctx.createGain(); hg.gain.setValueAtTime(0.25, t); hg.gain.exponentialRampToValueAtTime(0.02, t + 0.3);
    br.connect(hh); hh.connect(hg); hg.connect(out);

    src.start(t); vib.start(t); br.start(t);
    src.stop(t + dur + 0.05); vib.stop(t + dur + 0.05); br.stop(t + dur + 0.05);

    // la musica si abbassa durante il sospiro e torna su prima del sorriso
    if (this.music) {
      const mg = this.music.gain.gain;
      mg.cancelScheduledValues(t);
      mg.setTargetAtTime(0.04, t, 0.05);
      mg.setTargetAtTime(0.15, t + dur, 0.12);
    }
  },
  reliefJingle() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, f, 0.25, 'triangle', 0.18, i * 0.11)); },
  fanfare() { [392, 523, 659, 784, 659, 784, 1046].forEach((f, i) => this.tone(f, f, 0.3, 'square', 0.1, i * 0.13)); },
  voice(kind) {
    if (!this.ctx) return;
    try {
      const sr = this.ctx.sampleRate;
      const seq = kind === 'nooo'
        ? [{ d: 0.12, f: [[300, 80], [1200, 100], [2400, 150]], nasal: 1, p: 150 }, { d: 1.7, f: [[520, 90], [880, 110], [2500, 160]], p: 165, pEnd: 95, vib: 1 }]
        : [
          { d: 0.05, sil: 1 }, { d: 0.05, burst: 800 }, { d: 0.11, f: [[520, 90], [880, 110], [2500, 160]], p: 150 },
          { d: 0.05, f: [[450, 90], [1300, 120], [1700, 160]], p: 150 }, { d: 0.07, noise: 3500 },
          { d: 0.11, f: [[750, 110], [1250, 120], [2500, 160]], p: 160 },
          { d: 0.05, sil: 1 }, { d: 0.05, burst: 800 }, { d: 0.10, f: [[350, 80], [750, 110], [2400, 160]], p: 165 },
          { d: 0.05, sil: 1 }, { d: 0.04, burst: 3000 }, { d: 0.12, f: [[750, 110], [1250, 120], [2500, 160]], p: 175 },
          { d: 0.09, f: [[300, 80], [1200, 100], [2400, 150]], nasal: 1, p: 165 }, { d: 0.22, f: [[750, 110], [1250, 120], [2500, 160]], p: 160, pEnd: 120 }
        ];
      let total = 0; seq.forEach(s => total += s.d);
      const n = Math.ceil(sr * (total + 0.05)), buf = this.ctx.createBuffer(1, n, sr), out = buf.getChannelData(0);
      let phase = 0, idx = 0;
      const starts = []; let acc = 0; seq.forEach(s => { starts.push(acc); acc += s.d; });
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        while (idx < seq.length - 1 && t >= starts[idx + 1]) idx++;
        const s = seq[idx]; const lt = t - starts[idx];
        let v = 0;
        const p = s.pEnd ? lerp(s.p, s.pEnd, lt / s.d) : (s.p || 150);
        const pv = p * (s.vib ? 1 + 0.03 * Math.sin(t * 2 * Math.PI * 5.5) * Math.min(1, lt * 2) : 1);
        phase += pv / sr; if (phase >= 1) phase -= 1;
        if (s.sil) v = 0;
        else if (s.burst) { v = (Math.random() * 2 - 1) * 0.5 * Math.exp(-lt * 60); }
        else if (s.noise) { v = (Math.random() * 2 - 1) * 0.35; }
        else { const gl = phase < 0.6 ? Math.sin(Math.PI * phase / 0.6) : -0.25 * Math.sin(Math.PI * (phase - 0.6) / 0.4); v = gl; if (s.nasal) v = gl * 0.6 + Math.sin(2 * Math.PI * 280 * t) * 0.2; }
        const env = Math.min(1, lt / 0.015, (s.d - lt) / 0.02 + 0.001);
        out[i] = v * Math.max(0, env);
      }
      const res = [0, 1, 2].map(() => ({ y1: 0, y2: 0 }));
      const o2 = this.ctx.createBuffer(1, n, sr), dst = o2.getChannelData(0);
      for (let i = 0; i < n; i++) {
        const t = i / sr; let idx2 = 0; while (idx2 < seq.length - 1 && t >= starts[idx2 + 1]) idx2++;
        const s = seq[idx2]; let y = 0;
        if (s.f) {
          for (let k = 0; k < 3; k++) {
            const [fc, bw] = s.f[k]; const r = Math.exp(-Math.PI * bw / sr); const th = 2 * Math.PI * fc / sr;
            const rr2 = res[k]; const yn = out[i] * (1 - r) + 2 * r * Math.cos(th) * rr2.y1 - r * r * rr2.y2; rr2.y2 = rr2.y1; rr2.y1 = yn;
            y += yn * [1, 0.6, 0.3][k];
          }
        } else y = out[i];
        dst[i] = y;
      }
      let mx = 0; for (let i = 0; i < n; i++) mx = Math.max(mx, Math.abs(dst[i])); if (mx > 0) for (let i = 0; i < n; i++) dst[i] = dst[i] / mx * 0.9;
      const src = this.ctx.createBufferSource(); src.buffer = o2;
      const g = this.ctx.createGain(); g.gain.value = kind === 'nooo' ? 0.9 : 0.8;
      src.connect(g); g.connect(this.master); src.start(this.t);
    } catch (e) {}
  },
  // musica originale: sequencer a 16esimi, basso + batteria + melodia
  musicStart() {
    if (!this.ctx || this.music) return;
    this.music = { step: 0, next: this.t + 0.1, gain: this.ctx.createGain(), timer: null };
    this.music.gain.gain.value = 0.55; this.music.gain.connect(this.master);
    const m = this.music;
    const tick = () => {
      if (!this.music) return;
      const bpm = G.state === 'play' ? 154 + clamp((G.turd - 0.3) / 0.7, 0, 1) * 32 : 146;
      while (m.next < this.t + 0.15) { this.musicStep(m.step, m.next); m.step = (m.step + 1) % 64; m.next += 60 / bpm / 4; }
    };
    m.timer = setInterval(tick, 40);
  },
  musicStop() { if (this.music) { clearInterval(this.music.timer); try { this.music.gain.disconnect(); } catch (e) {} this.music = null; } },
  musicLevel(v) { if (this.music) this.music.gain.gain.setTargetAtTime(v, this.t, 0.2); },
  musicStep(step, t) {
    const dest = this.music.gain;
    const night = worldTheme === 'coast';
    // progressione: Am F C G (notte: Dm Bb F C)
    const roots = night ? [38, 34, 41, 36] : [45, 41, 48, 43];
    const bar = (step >> 4) % 4, s = step % 16;
    const root = roots[bar];
    const f = (n) => 440 * Math.pow(2, (n - 69) / 12);
    const note = (freq, dur, type, vol, when, lp) => {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.type = type; o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, when); g.gain.exponentialRampToValueAtTime(vol, when + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
      let node = o; if (lp) { const fl = this.ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = lp; o.connect(fl); node = fl; }
      node.connect(g); g.connect(dest); o.start(when); o.stop(when + dur + 0.05);
    };
    // basso
    if (s % 2 === 0) note(f(root + (s % 4 === 2 ? 12 : 0)), 0.18, 'sawtooth', 0.16, t, 500);
    // cassa
    if (s % 4 === 0) { const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.15); g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.2); o.connect(g); g.connect(dest); o.start(t); o.stop(t + 0.25); }
    // rullante
    if (s % 8 === 4) { const n = this.ctx.createBufferSource(); n.buffer = this.noise; const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1800; const g = this.ctx.createGain(); g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.15); n.connect(bp); bp.connect(g); g.connect(dest); n.start(t); n.stop(t + 0.2); }
    // charleston
    if (s % 2 === 1) { const n = this.ctx.createBufferSource(); n.buffer = this.noise; const hp = this.ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 7000; const g = this.ctx.createGain(); g.gain.setValueAtTime(0.08, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.05); n.connect(hp); hp.connect(g); g.connect(dest); n.start(t); n.stop(t + 0.08); }
    // melodia
    const scale = [0, 3, 5, 7, 10, 12, 15];
    const mel = [0, -1, 2, -1, 4, 3, -1, 2, 5, -1, 4, -1, 3, 2, 1, -1];
    const mi = mel[(step + bar) % 16];
    if (mi >= 0 && s % 2 === 0) note(f(root + 24 + scale[mi % scale.length]), 0.16, 'square', 0.05, t, 2500);
  }
};
function setMute(m) { settings.mute = m ? 1 : 0; persistSettings(); if (A.master) A.master.gain.value = m ? 0 : 0.9; $('muteBtn').textContent = m ? '🔇' : '🔊'; $('muteBtn2').textContent = m ? '🔇 Audio' : '🔊 Audio'; }
function haptic(ms) { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {} }

// ---------------------------------------------------------------- input
const tilt = { supported: false, permission: 'unknown', gotEvent: false, raw: 0, neutral: null, filt: 0 };
function screenAngle() { try { if (screen.orientation && typeof screen.orientation.angle === 'number') return screen.orientation.angle; } catch (e) {} return typeof window.orientation === 'number' ? window.orientation : 0; }
function onOrient(e) {
  if (e.beta == null && e.gamma == null) return;
  const first = !tilt.gotEvent;
  tilt.gotEvent = true; tilt.supported = true;
  const b = (e.beta || 0) * Math.PI / 180, g = (e.gamma || 0) * Math.PI / 180;
  let lr = Math.atan2(Math.sin(g) * Math.cos(b), Math.cos(g));
  const a = screenAngle();
  if (a === 90) lr = Math.atan2(Math.sin(b), Math.cos(b) * Math.cos(g));
  else if (a === 270 || a === -90) lr = -Math.atan2(Math.sin(b), Math.cos(b) * Math.cos(g));
  else if (a === 180) lr = -lr;
  tilt.raw = lr * 180 / Math.PI;
  if (tilt.neutral == null) tilt.neutral = tilt.raw;
  if (first) updateCtrlUI();
}
window.addEventListener('deviceorientation', onOrient);
function requestTiltPermission() {
  try {
    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
      tilt.permission = 'pending';
      DeviceOrientationEvent.requestPermission().then(r => { tilt.permission = r === 'granted' ? 'granted' : 'denied'; updateCtrlUI(); })
        .catch(() => { tilt.permission = 'denied'; updateCtrlUI(); });
    } else tilt.permission = 'na';
  } catch (e) { tilt.permission = 'denied'; }
}
function calibrate() { tilt.neutral = tilt.raw; tilt.filt = 0; }
const keys = { left: false, right: false };
window.addEventListener('keydown', e => { if (e.key === 'ArrowLeft' || e.key === 'a') keys.left = true; if (e.key === 'ArrowRight' || e.key === 'd') keys.right = true; if (e.key === 'Escape' && G.state === 'play') pauseGame(''); });
window.addEventListener('keyup', e => { if (e.key === 'ArrowLeft' || e.key === 'a') keys.left = false; if (e.key === 'ArrowRight' || e.key === 'd') keys.right = false; });
const touch = { active: false, targetX: null, id: null, startX: 0, startPx: 0 };
glCanvas.addEventListener('pointerdown', e => {
  if (G.state === 'cutscene') { skipCutscene(); return; }
  if (G.state !== 'play') return;
  touch.active = true; touch.id = e.pointerId; touch.startX = e.clientX; touch.startPx = G.px; touch.targetX = G.px;
  try { glCanvas.setPointerCapture(e.pointerId); } catch (err) {}
});
glCanvas.addEventListener('pointermove', e => {
  if (touch.active && e.pointerId === touch.id) {
    // trascinamento relativo: il dito sposta la macchina in proporzione
    const roadPx = W * 0.9;
    touch.targetX = touch.startPx + (e.clientX - touch.startX) / roadPx * (sim.LW * 4) * 1.3;
  }
});
const endTouch = e => { if (e.pointerId === touch.id) { touch.active = false; touch.targetX = null; } };
glCanvas.addEventListener('pointerup', endTouch); glCanvas.addEventListener('pointercancel', endTouch);
document.addEventListener('pointerdown', e => { if (G.state === 'cutscene' && !e.target.closest('button')) skipCutscene(); }, true);
['gesturestart', 'gesturechange', 'gestureend'].forEach(n => document.addEventListener(n, e => e.preventDefault()));
document.addEventListener('dblclick', e => e.preventDefault());
document.addEventListener('touchmove', e => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });

function controlMode() {
  if (settings.ctrl === 'touch') return 'touch';
  if (settings.ctrl === 'tilt') return tilt.permission === 'denied' ? 'touch' : 'tilt';
  if (tilt.permission === 'denied') return 'touch';
  if (tilt.gotEvent) return 'tilt';
  return 'touch';
}
function updateCtrlUI() {
  const m = controlMode();
  $('recalBtn').classList.toggle('hidden', !(G.state === 'play' && m === 'tilt'));
  const h = $('ctrlHint');
  if (G.state === 'play' && m === 'touch' && G.time < 1.9 && Math.abs(G.px) < 0.45) {
    h.classList.remove('hidden'); h.classList.remove('fadeOut');
    h.textContent = tilt.permission === 'denied' ? 'Sensore negato: trascina il dito' : 'Trascina il dito per guidare';
  } else h.classList.add('fadeOut');
}
function readInput() {
  let steer = 0;
  if (controlMode() === 'tilt') {
    const dz = 1.6, range = 17 / (settings.sens || 1);
    let a = tilt.raw - (tilt.neutral == null ? tilt.raw : tilt.neutral);
    if (settings.invert) a = -a;
    tilt.filt += (a - tilt.filt) * 0.2;
    const m = Math.abs(tilt.filt);
    steer = m < dz ? 0 : Math.sign(tilt.filt) * Math.min(1, (m - dz) / range);
  }
  let targetX = null;
  if (touch.active && touch.targetX != null) targetX = touch.targetX;
  if (G.botX != null) targetX = G.botX;
  if (keys.left) { steer = -1; targetX = null; } if (keys.right) { steer = 1; targetX = null; }
  return { steer, targetX };
}

// ---------------------------------------------------------------- flusso
const ui = { popups: [], dangerPulse: 0, heartT: 0, gurgleT: 0 };
function startLevel(idx, seed) {
  const lv = LEVELS[clamp(idx | 0, 0, N - 1)];
  setWorld(lv.world.theme);
  clearObjects();
  sim.startLevel(idx, seed);
  beams.visible = lv.world.theme === 'coast';
  hero.position.set(0, 0, 0);
  ui.popups = [];
  touch.active = false; touch.targetX = null;
  calibrate();
  setState('play');
  A.engineStart(); A.engineLevel(0.11); A.musicStart(); A.musicLevel(0.62);
  updateCtrlUI();
}
const HIT_SHOUTS = ['PORCA PUTTANA!', 'OH! MA CHE FAI?!', 'MA GUARDI?!', 'NOOO! LA PANCIA!'];
const HONK_SHOUTS = ['BEEP BEEP!', 'LEVATI!', 'OH!!', 'STRONZO!'];
function handleEvents() {
  for (const ev of G.events) {
    if (ev.type === 'hit') {
      A.crash(); A.horn(); setTimeout(() => { if (G.state === 'play' || G.state === 'ending') A.voice('porca'); }, 180);
      popup(HIT_SHOUTS[G.hits % HIT_SHOUTS.length], '#e0301e', 1.15, true, true);
      spawnParticles(hero.position.x, 0.9, hero.position.z - 0.8, ['#ffd23f', '#ff6a1c', '#ffffff', '#ff2200', '#666666'], 28, 9.5);
      spawnSmoke(hero.position.x, 0.35, hero.position.z + 0.8, '#d8d8d8', 8, 1.1);
      haptic(85);
    } else if (ev.type === 'capsule') {
      A.pickup(); popup(ev.saved ? 'RIENTRATA! IMODIUM!' : ev.risky ? 'PRESO AL VOLO! IMODIUM!' : 'IMODIUM!', '#189c46', 1.05, false, true);
      spawnParticles(ev.x, 1.2, hero.position.z, ['#7dffb0', '#ffffff', '#2fbf5a'], ev.saved ? 26 : 18, 6.5);
      haptic(ev.saved ? [30, 30, 45] : 30);
    } else if (ev.type === 'peekStart') {
      A.fart(false);
      popup('STA USCENDO!!', '#d61c1c', 1.45, true, true);
      spawnSmoke(hero.position.x, 0.45, hero.position.z + 1.8, '#8a9a3a', 7, 0.65);
      haptic([60, 40, 60]);
    } else if (ev.type === 'nearmiss') {
      A.nearmiss(ev.combo);
      popup(ev.combo > 1 ? 'PER UN PELO! x' + ev.combo : 'PER UN PELO!', '#ffb800', 0.95, false, ev.combo > 1);
      spawnParticles(hero.position.x + (ev.side || 1) * 0.9, 0.7, hero.position.z, ['#fff6b0', '#ffd23f', '#ffffff'], 8, 5);
    } else if (ev.type === 'honk') {
      A.horn();
      if (Math.random() < 0.65) popup(HONK_SHOUTS[(Math.random() * HONK_SHOUTS.length) | 0], '#2a3860', 0.75, true, false);
    } else if (ev.type === 'minifart') {
      A.fart(false);
      popup('pff…!', '#7a5a20', 0.7, true, false);
      spawnSmoke(hero.position.x, 0.45, hero.position.z + 1.8, '#8a9a3a', 5, 0.5);
    } else if (ev.type === 'slip') {
      popup('CHE SBANDATA!', '#2e5eb8', 0.9, true, false);
      A.burst(0.5, 0.24, 2000, 600, 1);
      spawnSmoke(hero.position.x, 0.2, hero.position.z + 1.2, '#cfd6e0', 10, 1.0);
    } else if (ev.type === 'lose') {
      A.engineLevel(0.02); A.musicLevel(0.1); A.fart(true); setTimeout(() => A.voice('nooo'), 700); haptic([100, 50, 200]);
    } else if (ev.type === 'win') { win(); }
  }
  G.events = [];
}
function popup(text, color, dur, bubble, big) { ui.popups.push({ text, color, t: dur, dur, bubble: !!bubble, big: !!big }); }

function win() {
  A.engineStop(); A.musicLevel(0.15);
  const idx = G.level;
  save.unlocked = Math.max(save.unlocked, Math.min(N - 1, idx + 1));
  if (!save.done.includes(idx)) save.done.push(idx);
  const stars = G.hits === 0 ? 3 : G.hits <= 2 ? 2 : 1;
  save.stars[idx] = Math.max(save.stars[idx] || 0, stars);
  save.best[idx] = Math.max(save.best[idx] || 0, Math.round(G.score));
  persist();
  G.cut = { t: 0, stars, ev: {}, world2: LEVELS[idx].wi === 1 };
  setState('cutscene');
}
function cutEvent(name, fn) { const c = G.cut; if (!c.ev[name]) { c.ev[name] = 1; (window.__cutAudio = window.__cutAudio || []).push({ name, t: +c.t.toFixed(3) }); fn(); } }
const CUT_LEN = 5.5;
function updateCut(dt) {
  const c = G.cut; if (!c) return; c.t += dt;
  if (c.t > 1.0) cutEvent('sit', () => A.plop());
  if (c.t > 1.55) cutEvent('p1', () => A.fart(false));
  if (c.t > 2.1) cutEvent('p2', () => { A.plop(); A.fart(false); });
  if (c.t >= 2.8) cutEvent('sigh', () => A.sigh());
  if (c.t > 3.95) cutEvent('smile', () => A.reliefJingle());
  if (c.t >= CUT_LEN) finishCutscene();
}
function skipCutscene() { if (G.state === 'cutscene') finishCutscene(); }
function finishCutscene() {
  const c = G.cut; const lv = LEVELS[G.level];
  setState('win');
  A.musicStop();
  const last = G.level === N - 1;
  const worldEnd = lv.li === lv.world.levels.length - 1;
  $('winStars').textContent = '★★★'.slice(0, c.stars) + '☆☆☆'.slice(0, 3 - c.stars);
  if (last) { $('winTitle').textContent = 'Hai finito tutto!'; $('winSub').textContent = 'Sei riuscito a non cacarti sotto, in tutti i livelli!'; A.fanfare(); }
  else if (worldEnd) { $('winTitle').textContent = 'Mondo completato!'; $('winSub').textContent = 'Sei riuscito a non cacarti sotto! Si parte per ' + DATA.worlds[lv.wi + 1].name + '.'; A.fanfare(); }
  else { $('winTitle').textContent = 'Livello completato!'; $('winSub').textContent = 'Sei riuscito a non cacarti sotto!'; }
  $('winStat').textContent = lv.world.name.split(' · ')[1] + ' · ' + lv.label + ' ' + lv.name + '\nPunti: ' + Math.round(G.score) + ' · Per un pelo: ' + G.nearMisses + '\nUrti: ' + G.hits + ' · Capsule: ' + G.caps;
  $('nextBtn').classList.toggle('hidden', last);
  $('nextBtn').textContent = worldEnd ? 'Prossimo mondo' : 'Prossimo livello';
}

// ---------------------------------------------------------------- screens
const SCREENS = ['menu', 'levels', 'settings', 'pause', 'lose', 'win'];
let menuLevel = 0;
function setState(s) {
  G.state = s;
  SCREENS.forEach(id => $(id).classList.add('hidden'));
  $('hud').classList.add('hidden'); $('skipHint').classList.add('hidden');
  if (s === 'menu') { $('menu').classList.remove('hidden'); showMenuBest(); A.engineStop(); A.musicStart(); A.musicLevel(0.35); }
  if (s === 'levels') { $('levels').classList.remove('hidden'); buildLevelSelect(); }
  if (s === 'settings') $('settings').classList.remove('hidden');
  if (s === 'pause') $('pause').classList.remove('hidden');
  if (s === 'lose') $('lose').classList.remove('hidden');
  if (s === 'win') $('win').classList.remove('hidden');
  if (s === 'play' || s === 'pause' || s === 'ending') $('hud').classList.remove('hidden');
  if (s === 'cutscene') $('skipHint').classList.remove('hidden');
  if (s !== 'play') { $('recalBtn').classList.add('hidden'); $('ctrlHint').classList.add('hidden'); $('vignette').classList.remove('danger'); }
  if (s === 'play') updateCtrlUI();
  const lv = LEVELS[G.level];
  $('lvlName').textContent = lv.world.name.split(' · ')[1] + ' · ' + lv.label + ' ' + lv.name;
}
function showMenuBest() {
  const done = save.done.length, stars = save.stars.reduce((a, b) => a + (b || 0), 0);
  $('menuBest').textContent = done ? 'Livelli completati: ' + done + '/' + N + ' · Stelle: ' + stars + '/' + (N * 3) : '';
}
function buildLevelSelect() {
  const box = $('worldList'); box.innerHTML = '';
  DATA.worlds.forEach((w, wi) => {
    const div = document.createElement('div'); div.className = 'world w' + wi;
    const h = document.createElement('h3'); h.textContent = w.name; const sub = document.createElement('span'); sub.className = 'wsub'; sub.textContent = w.sub; h.appendChild(sub); div.appendChild(h);
    const row = document.createElement('div'); row.className = 'lvls';
    w.levels.forEach((l, li) => {
      const idx = LEVELS.findIndex(x => x.wi === wi && x.li === li);
      const b = document.createElement('button'); b.className = 'lvl' + (idx > save.unlocked ? ' locked' : '');
      const st = save.stars[idx] || 0;
      b.innerHTML = (idx > save.unlocked ? '🔒' : (wi + 1) + '-' + (li + 1)) + '<small>' + (idx > save.unlocked ? '&nbsp;' : (st ? '★'.repeat(st) : '☆')) + '</small>';
      b.dataset.idx = idx;
      b.addEventListener('click', () => { A.init(); if (idx > save.unlocked) { A.click(); return; } requestTiltIfNeeded(); startLevel(idx); });
      row.appendChild(b);
    });
    div.appendChild(row); box.appendChild(div);
  });
}
function requestTiltIfNeeded() { if (settings.ctrl !== 'touch' && tilt.permission !== 'granted') requestTiltPermission(); }
function firstUnfinished() { for (let i = 0; i <= save.unlocked; i++) if (!save.done.includes(i)) return i; return save.unlocked; }
function pauseGame(why) { if (G.state !== 'play') return; $('pauseWhy').textContent = why || ''; setState('pause'); A.engineLevel(0); A.musicLevel(0.15); }
function resumeGame() { if (G.state !== 'pause') return; calibrate(); setState('play'); A.engineLevel(0.11); A.musicLevel(0.62); }

// ---------------------------------------------------------------- sincronizzazione grafica
function syncScene(dt) {
  const inGame = ['play', 'pause', 'ending', 'lose'].includes(G.state);
  const menuMode = !inGame;
  if (menuMode && worldTheme == null) setWorld('city');
  const dist = inGame ? G.dist : menuDist;
  hero.position.x = inGame ? G.px : Math.sin(clock * 0.5) * 2;
  hero.position.z = 0;
  const lean = inGame ? G.steer : 0;
  hero.rotation.z = lerp(hero.rotation.z, -lean * 0.12 + (G.slip > 0 ? Math.sin(clock * 25) * 0.1 : 0), Math.min(1, dt * 10));
  hero.rotation.y = lerp(hero.rotation.y, -lean * 0.18, Math.min(1, dt * 10));
  hero.visible = G.state !== 'cutscene' && G.state !== 'win';
  if (hero.userData.setHitFlash) hero.userData.setHitFlash(G.state === 'play' ? G.inv : 0);
  hero.userData.setBrake(G.stumble > 0);
  for (const w of hero.userData.wheels) w.rotation.x -= dt * DATA.speed * (G.state === 'play' || G.state === 'ending' ? (G.speedK == null ? 1 : G.speedK) : 1) * 2.5 * (G.state === 'pause' ? 0 : 1);
  if (G.state === 'play' && (Math.abs(G.steer) > 0.72 || G.slip > 0) && Math.random() < dt * 26) {
    spawnSmoke(hero.position.x - 0.65, 0.16, hero.position.z + 1.45, '#e8ecf2', 1, 0.12);
    spawnSmoke(hero.position.x + 0.65, 0.16, hero.position.z + 1.45, '#e8ecf2', 1, 0.12);
  }
  if (world) world.update(dist, inGame ? G.length : 1e9);

  if (inGame) {
    const seen = new Set();
    const blinkOn = Math.floor(clock * 9) % 2 === 0;
    for (const o of G.objs) {
      const rel = o.d - G.dist;
      if (rel < -20 || rel > 225) continue;
      if (o.type === 'capsule' && o.got) continue;
      const m = meshFor(o); seen.add(o.id);
      m.visible = rel > -5.2;
      m.position.set(sim.laneX(o.lane), 0, -rel);
      if (o.type === 'capsule') { m.userData.inner.rotation.y += dt * 2.5; m.position.y = 1.1 + Math.sin(clock * 3 + o.id) * 0.15; }
      if (m.userData.setBrake) m.userData.setBrake(o.brake > 0.25 || o.hit);
      if (m.userData.setSignal) m.userData.setSignal(o.signal || 0, blinkOn);
      if (o.hit && o.type !== 'oil') m.rotation.z = Math.sin(clock * 30) * 0.04;
      else if (o.lean) m.rotation.z = o.lean;
      else m.rotation.z = 0;
    }
    for (const [id, m] of objMeshes) if (!seen.has(id)) m.visible = false;
  } else {
    for (const m of objMeshes.values()) m.visible = false;
  }
}

// ---------------------------------------------------------------- HUD 2D: colon, popup
function drawHud(dt) {
  hctx.setTransform(1, 0, 0, 1, 0, 0); hctx.clearRect(0, 0, hudCanvas.width, hudCanvas.height);
  const inGame = ['play', 'pause', 'ending', 'lose'].includes(G.state);
  if (inGame) {
    let exit = null;
    if (G.state === 'ending' || G.state === 'lose') exit = clamp(G.endTimer / 1.6, 0, 1);
    colon.draw({ t: clock, turd: Math.min(G.turd, 1), peek: G.peeking ? G.peek : 0, squeeze: G.squeeze > 0 ? G.squeeze / 0.8 : 0, pushBack: G.pushBack, annoyed: G.annoyed, exit });
  }
  hctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (G.flash > 0 && inGame) {
    hctx.fillStyle = G.flashColor === 'hit' ? `rgba(255,70,20,${(G.flash * 0.34).toFixed(3)})` : `rgba(255,245,190,${(G.flash * 0.28).toFixed(3)})`;
    hctx.fillRect(0, 0, W, H);
  }
  if (G.state === 'play' && G.turd > 0.70) {
    const dk = clamp((G.turd - 0.70) / 0.30, 0, 1);
    hctx.fillStyle = `rgba(135,215,255,${(0.45 + dk * 0.42).toFixed(2)})`;
    hctx.strokeStyle = 'rgba(255,255,255,.75)'; hctx.lineWidth = 1.5;
    for (let i = 0; i < 6; i++) {
      const ph = ((clock * (1.2 + (i % 3) * 0.35) + i * 0.41) % 1);
      const sx = i % 2 === 0 ? 16 + (i * 7) % 18 : W - 16 - (i * 7) % 18;
      const sy = H * 0.16 + ph * H * 0.46;
      const r = 4.5 + dk * 3.5;
      hctx.beginPath(); hctx.moveTo(sx, sy - r * 1.6); hctx.quadraticCurveTo(sx + r, sy, sx, sy + r); hctx.quadraticCurveTo(sx - r, sy, sx, sy - r * 1.6); hctx.fill(); hctx.stroke();
    }
  }
  if (G.state === 'cutscene') drawCutsceneOverlay();
  for (const p of ui.popups) p.t -= dt;
  ui.popups = ui.popups.filter(p => p.t > 0);
  let k = 0;
  for (const p of ui.popups) {
    const age = 1 - p.t / p.dur;
    hctx.globalAlpha = clamp(p.t / 0.22, 0, 1);
    const baseSz = p.big ? 26 : 20;
    const size = baseSz + (age < 0.16 ? (0.16 - age) * (p.big ? 90 : 55) : 0);
    hctx.font = '900 ' + Math.round(size) + 'px sans-serif'; hctx.textAlign = 'center'; hctx.textBaseline = 'middle';
    const tw = hctx.measureText(p.text).width;
    const x = W * 0.5 + (p.bubble ? (k % 2 ? 22 : -22) : 0), y = H * 0.34 - age * 46 - k * 42;
    const bw = tw + 30, bh = p.big ? 46 : 38;
    hctx.fillStyle = 'rgba(255,255,255,.95)'; rr(hctx, x - bw / 2, y - bh / 2, bw, bh, 18); hctx.fill();
    if (p.bubble) {
      hctx.beginPath(); hctx.moveTo(x - 8, y + bh / 2 - 2); hctx.lineTo(x + 2, y + bh / 2 + 11); hctx.lineTo(x + 10, y + bh / 2 - 2); hctx.closePath(); hctx.fill();
    }
    hctx.lineWidth = p.big ? 4 : 3; hctx.strokeStyle = p.color; hctx.stroke();
    hctx.fillStyle = p.color; hctx.fillText(p.text, x, y + 1);
    hctx.globalAlpha = 1; k++;
  }
  if (inGame) {
    const left = Math.max(0, G.length - G.dist);
    $('distFill').style.width = (100 * clamp(G.dist / G.length, 0, 1)) + '%';
    $('distTxt').textContent = 'Casa: ' + (left / 1000).toFixed(2).replace('.', ',') + ' km';
    $('scoreVal').textContent = Math.round(G.score);
    const cv = $('comboVal');
    if (G.combo > 1) { cv.classList.remove('hidden'); cv.textContent = 'COMBO x' + G.combo; } else cv.classList.add('hidden');
    $('vignette').classList.toggle('danger', G.turd > 0.72 && G.state === 'play');
    if (G.time > 1.9 || Math.abs(G.px) > 0.45) $('ctrlHint').classList.add('fadeOut');
    if (G.time > 2.5) $('ctrlHint').classList.add('hidden');
  }
}
function rr(ctx, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
function ell(ctx, x, y, rx, ry, rot) { ctx.beginPath(); ctx.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot || 0, 0, Math.PI * 2); }

// ---------------------------------------------------------------- overlay testo scenetta 3D
function drawCutsceneOverlay() {
  const c = G.cut, t = c ? c.t : 0;
  let txt = '', col = '#1f7a3a';
  if (t > 1.4 && t < 2.8) { txt = 'HNGGG…!'; col = '#a83820'; }
  else if (t >= 2.8 && t < 3.9) { txt = 'Ahhh…!'; col = '#2a6cb8'; }
  else if (t >= 3.9) { txt = 'CE L’HO FATTA!!'; col = '#1c8a3e'; }
  if (!txt) return;
  hctx.save();
  hctx.font = '900 28px sans-serif'; hctx.textAlign = 'center'; hctx.textBaseline = 'middle';
  const tw = hctx.measureText(txt).width;
  const x = W * 0.5, y = H * 0.16;
  hctx.fillStyle = 'rgba(255,255,255,.94)'; rr(hctx, x - tw / 2 - 18, y - 24, tw + 36, 48, 20); hctx.fill();
  hctx.lineWidth = 3.5; hctx.strokeStyle = col; hctx.stroke();
  hctx.fillStyle = col; hctx.fillText(txt, x, y + 1);
  hctx.restore();
}

let lastT = 0, clock = 0, menuDist = 0;
let ftAvg = 16, ftSamples = [], fpsInfo = { avg: 16, p95: 16 };
function frame(ts) {
  const rawDt = lastT ? (ts - lastT) / 1000 : 0.016; lastT = ts;
  const dt = Math.min(0.05, rawDt); clock += dt;
  if (rawDt < 0.2) { ftSamples.push(rawDt * 1000); if (ftSamples.length > 240) ftSamples.shift(); }
  ftAvg += (rawDt * 1000 - ftAvg) * 0.05;
  try {
    // qualità adattiva
    if (settings.quality === 'auto' && ftSamples.length >= 200 && ftAvg > 24 && quality === 'high') { quality = 'low'; applyQuality(); }
    if (G.state === 'play' && !G.sim) { sim.update(dt, readInput()); handleEvents(); tensionAudio(dt); }
    else if (G.state === 'ending' && !G.sim) {
      G.endTimer += dt;
      if (G.endTimer > 3.2) {
        setState('lose');
        const lv = LEVELS[G.level];
        $('loseStat').textContent = lv.world.name.split(' · ')[1] + ' · ' + lv.label + ' ' + lv.name + '\nPercorso fatto: ' + Math.round(100 * clamp(G.dist / G.length, 0, 1)) + '% · Punti: ' + Math.round(G.score) + '\nUrti: ' + G.hits + ' · Capsule: ' + G.caps;
        A.engineStop(); A.musicLevel(0.3);
      }
    } else if (G.state === 'cutscene' && !G.sim) updateCut(dt);
    if (G.state === 'menu' || G.state === 'levels' || G.state === 'settings') menuDist += dt * 12;
    const menuMode = ['menu', 'levels', 'settings'].includes(G.state);
    if (G.state === 'cutscene') {
      cut3d.update(G.cut ? G.cut.t : 0, G.cut && G.cut.world2);
      renderer.render(cut3d.scene, cut3d.camera);
    } else {
      syncScene(dt);
      updateParticles(dt);
      updateWind(dt, G.state === 'play');
      updateCamera(dt, menuMode || G.state === 'win');
      renderer.render(scene, camera);
    }
    drawHud(dt);
  } catch (e) { console.error(e); window.__lastError = String(e && e.stack || e); }
  requestAnimationFrame(frame);
}
function tensionAudio(dt) {
  if (G.peeking) {
    ui.heartT -= dt;
    if (ui.heartT <= 0) {
      A.heartbeat();
      A.tone(540 + G.peek * 340, 620 + G.peek * 380, 0.08, 'triangle', 0.14);
      ui.heartT = lerp(0.46, 0.24, G.peek);
    }
    ui.gurgleT -= dt; if (ui.gurgleT <= 0) { A.gurgle(); ui.gurgleT = 1.4 + Math.random() * 0.9; }
  } else if (G.turd > 0.7) {
    ui.heartT -= dt; if (ui.heartT <= 0) { A.heartbeat(); ui.heartT = lerp(0.9, 0.5, clamp((G.turd - 0.7) / 0.3, 0, 1)); }
    ui.gurgleT -= dt; if (ui.gurgleT <= 0) { A.gurgle(); ui.gurgleT = 2.5 + Math.random() * 2; }
  }
}

// ---------------------------------------------------------------- UI events
$('playBtn').addEventListener('click', () => { A.init(); A.click(); requestTiltIfNeeded(); startLevel(firstUnfinished()); });
$('levelsBtn').addEventListener('click', () => { A.init(); A.click(); requestTiltIfNeeded(); setState('levels'); });
$('levelsBack').addEventListener('click', () => setState('menu'));
$('settingsBtn').addEventListener('click', () => { A.init(); refreshSettings(); setState('settings'); });
$('settingsBack').addEventListener('click', () => setState('menu'));
$('muteBtn').addEventListener('click', () => setMute(!settings.mute));
$('muteBtn2').addEventListener('click', () => { A.init(); setMute(!settings.mute); });
$('pauseBtn').addEventListener('click', () => pauseGame(''));
$('resumeBtn').addEventListener('click', () => { A.init(); resumeGame(); });
$('pauseRetry').addEventListener('click', () => { A.init(); startLevel(G.level); });
$('pauseLevels').addEventListener('click', () => { A.engineStop(); setState('levels'); });
$('recalBtn').addEventListener('click', () => { calibrate(); popup('Centrato!', '#2f6fd1', 0.8); });
$('loseRetry').addEventListener('click', () => { A.init(); startLevel(G.level); });
$('loseLevels').addEventListener('click', () => setState('levels'));
$('winRetry').addEventListener('click', () => { A.init(); startLevel(G.level); });
$('winLevels').addEventListener('click', () => setState('levels'));
$('nextBtn').addEventListener('click', () => { A.init(); startLevel(Math.min(N - 1, G.level + 1)); });
function refreshSettings() {
  document.querySelectorAll('#segCtrl button').forEach(b => b.classList.toggle('on', b.dataset.v === settings.ctrl));
  document.querySelectorAll('#segInv button').forEach(b => b.classList.toggle('on', +b.dataset.v === (settings.invert ? 1 : 0)));
  document.querySelectorAll('#segQ button').forEach(b => b.classList.toggle('on', b.dataset.v === settings.quality));
  $('sens').value = settings.sens; $('sensV').textContent = Math.round(settings.sens * 100) + '%';
}
document.querySelectorAll('#segCtrl button').forEach(b => b.addEventListener('click', () => { settings.ctrl = b.dataset.v; persistSettings(); refreshSettings(); }));
document.querySelectorAll('#segInv button').forEach(b => b.addEventListener('click', () => { settings.invert = +b.dataset.v; persistSettings(); refreshSettings(); }));
document.querySelectorAll('#segQ button').forEach(b => b.addEventListener('click', () => { settings.quality = b.dataset.v; persistSettings(); refreshSettings(); applyQuality(); }));
$('sens').addEventListener('input', e => { settings.sens = +e.target.value; persistSettings(); refreshSettings(); });

document.addEventListener('visibilitychange', () => { if (document.hidden) { if (G.state === 'play') pauseGame('Il gioco si è messo in pausa.'); if (A.ctx && A.ctx.state === 'running') A.ctx.suspend().catch(() => {}); } else if (A.ctx && A.ctx.state === 'suspended' && !settings.mute) A.ctx.resume().catch(() => {}); });
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 200));

// ---------------------------------------------------------------- boot
setMute(settings.mute);
resize();
setWorld('city');
setState('menu');
$('ver').textContent = 'v. ' + (window.APP_VERSION || '');
requestAnimationFrame(frame);
window.__gameReady = true;

window.DSY = {
  audio: A,
  G, LEVELS, tilt, settings, sim,
  startLevel, setState, controlMode,
  save: () => save,
  setSim(v) { G.sim = !!v; },
  step(dt) {
    if (G.state === 'play') { sim.update(dt, readInput()); handleEvents(); }
    else if (G.state === 'ending') { G.endTimer += dt; if (G.endTimer > 3.2) { setState('lose'); A.engineStop(); } }
    else if (G.state === 'cutscene') updateCut(dt);
  },
  snapshot() { return { state: G.state, level: G.level, dist: G.dist, length: G.length, time: G.time, turd: G.turd, peeking: G.peeking, peek: G.peek, hits: G.hits, caps: G.caps, riskyTotal: G.capsRiskyTotal, riskyGot: G.capsRiskyGot, px: G.px, lostBy: G.lostBy, cutT: G.cut ? G.cut.t : null, unlocked: save.unlocked, done: save.done.slice(), seed: G.seed, score: Math.round(G.score), nearMisses: G.nearMisses }; },
  objs() { return G.objs.map(o => ({ id: o.id, type: o.type, lane: o.lane, x: sim.laneX(o.lane), rel: o.d - G.dist, d: o.d, v: o.v, l: o.l, w: o.w, risky: !!o.risky, got: !!o.got, hit: !!o.hit, guard: o.guard ? { rel: o.guard.d - G.dist, lane: o.guard.lane, l: o.guard.l } : null })); },
  laneX: sim.laneX,
  setTurd(v) { G.turd = v; },
  botTo(x) { G.botX = x; },
  skipCutscene,
  perf() { const s = ftSamples.slice().sort((a, b) => a - b); return { avg: s.reduce((a, b) => a + b, 0) / (s.length || 1), p95: s[Math.floor(s.length * 0.95)] || 0, n: s.length, pixelRatio, quality, calls: renderer.info.render.calls, tris: renderer.info.render.triangles }; },
  resetPerf() { ftSamples = []; },
  renderer, scene, camera, world: () => world, cut3d
};
})();
