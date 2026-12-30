import * as THREE from './vendor/three.module.js';
import { createSim } from './sim.js';
import { makeVehicle, makeHero, makeWorks, makeRock, makeOil, makeCapsule } from './models.js';
import { buildWorld } from './world.js';
import { createColon } from './colon.js';

(function () {
'use strict';
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;

const DATA = window.DSY_LEVELS;
if (!DATA || !DATA.worlds) throw new Error('levels.js mancante');
DATA.laneWidth = 3.4;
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
const camera = new THREE.PerspectiveCamera(62, 1, 0.3, 600);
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
  // FOV verticale ampio in verticale per vedere lontano
  camera.fov = W < H ? 64 : 55;
  camera.updateProjectionMatrix();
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
  world = buildWorld(scene, theme); worldTheme = theme;
  clearObjects();
}

// particelle
const particles = [];
const partGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
function spawnParticles(x, y, z, colors, n, speed) {
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(partGeo, new THREE.MeshBasicMaterial({ color: colors[i % colors.length] }));
    m.position.set(x, y, z); scene.add(m);
    const a = Math.random() * Math.PI * 2, s = speed * (0.4 + Math.random());
    particles.push({ m, vx: Math.cos(a) * s, vy: 2 + Math.random() * s, vz: Math.sin(a) * s - 4, t: 0.7 + Math.random() * 0.4, rv: Math.random() * 10 });
  }
}
function updateParticles(dt) {
  for (const p of particles) { p.t -= dt; p.vy -= 14 * dt; p.m.position.x += p.vx * dt; p.m.position.y += p.vy * dt; p.m.position.z += p.vz * dt; p.m.rotation.x += p.rv * dt; p.m.rotation.y += p.rv * dt; if (p.m.position.y < 0.05) { p.m.position.y = 0.05; p.vy *= -0.3; } p.m.scale.setScalar(clamp(p.t * 1.5, 0, 1)); }
  for (let i = particles.length - 1; i >= 0; i--) if (particles[i].t <= 0) { scene.remove(particles[i].m); particles.splice(i, 1); }
}

// linee di vento
const windLines = [];
{
  const geo = new THREE.BoxGeometry(0.04, 0.04, 3.5);
  for (let i = 0; i < 26; i++) {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.0 }));
    scene.add(m); windLines.push({ m, x: 0, y: 0, z: 0, life: 0 });
  }
}
function updateWind(dt, active) {
  for (const w of windLines) {
    w.life -= dt;
    if (w.life <= 0) {
      if (!active || Math.random() < 0.3) { w.m.material.opacity = 0; w.life = 0.2; continue; }
      const side = Math.random() < 0.5 ? -1 : 1;
      w.x = side * (3 + Math.random() * 7); w.y = 0.5 + Math.random() * 4; w.z = -30 - Math.random() * 30;
      w.life = 0.8;
    }
    w.z += (DATA.speed + 25) * dt;
    w.m.position.set(w.x + hero.position.x * 0.5, w.y, hero.position.z + w.z);
    w.m.material.opacity = active ? 0.35 * clamp(w.life / 0.4, 0, 1) * clamp((-w.z) / 10, 0.2, 1) : 0;
    if (w.z > 6) w.life = 0;
  }
}

// fascio fari notturno
const beamTex = (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 128; const x = c.getContext('2d'); const g = x.createLinearGradient(0, 128, 0, 0); g.addColorStop(0, 'rgba(255,240,190,.55)'); g.addColorStop(1, 'rgba(255,240,190,0)'); x.fillStyle = g; x.beginPath(); x.moveTo(22, 128); x.lineTo(42, 128); x.lineTo(64, 0); x.lineTo(0, 0); x.fill(); return new THREE.CanvasTexture(c); })();
const beams = new THREE.Group();
for (const sx of [-1, 1]) { const b = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 22), new THREE.MeshBasicMaterial({ map: beamTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); b.rotation.x = -Math.PI / 2; b.position.set(sx * 0.6, 0.06, -12.5); beams.add(b); }
hero.add(beams);

// ---------------------------------------------------------------- camera
const cam = { x: 0, y: 3.3, z: 8.2, roll: 0, shake: 0 };
function updateCamera(dt, menuMode) {
  if (menuMode) {
    const t = clock * 0.25;
    camera.position.set(hero.position.x + Math.sin(t) * 0.6, 2.2, hero.position.z + 8.2);
    camera.lookAt(hero.position.x, 1.2, hero.position.z - 12);
    camera.setViewOffset(W, H, 0, H * 0.30, W, H);
    camera.clearViewOffset();
    return;
  }
  const tx = hero.position.x * 0.75;
  cam.x += (tx - cam.x) * Math.min(1, dt * 5);
  const targetZ = hero.position.z + 8.6;
  cam.z += (targetZ - cam.z) * Math.min(1, dt * 8);
  camera.position.set(cam.x, cam.y, cam.z);
  if (G.shake > 0) { const s = G.shake * 0.5; camera.position.x += (Math.random() - 0.5) * s; camera.position.y += (Math.random() - 0.5) * s; }
  // punta in basso così la macchina sta tutta sopra il pannello del colon
  camera.lookAt(hero.position.x * 0.85, 1.1, hero.position.z - 18);
  // sposta l'inquadratura in alto: vista bassa da dietro, ma la macchina resta sopra il colon
  camera.setViewOffset(W, H, 0, H * 0.13, W, H);
  const rollTarget = -G.steer * 0.035;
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
      const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 320;
      const g = this.ctx.createGain(); g.gain.value = 0.06;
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
  nearmiss(combo) { const b = 700 + Math.min(combo, 8) * 80; this.tone(b, b * 1.5, 0.12, 'triangle', 0.18); this.burst(0.25, 0.18, 1500, 4000, 1.5); },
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
  sigh() {
    if (!this.ctx) return;
    const t = this.t, dur = 1.3;
    const s = this.ctx.createBufferSource(); s.buffer = this.noise;
    const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.2; bp.frequency.setValueAtTime(1500, t); bp.frequency.exponentialRampToValueAtTime(550, t + dur);
    const g = this.ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35, t + 0.18); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(bp); bp.connect(g); g.connect(this.master); s.start(t); s.stop(t + dur + 0.1);
    this.tone(230, 150, dur * 0.9, 'triangle', 0.08, 0.05);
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
      while (m.next < this.t + 0.15) { this.musicStep(m.step, m.next); m.step = (m.step + 1) % 64; m.next += 60 / 150 / 4; }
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
  if (G.state === 'play' && m === 'touch' && G.time < 6) {
    h.classList.remove('hidden');
    h.textContent = tilt.permission === 'denied' ? 'Sensore di movimento negato: guida trascinando il dito (o con le frecce)' : (tilt.permission === 'pending' ? 'In attesa del sensore… intanto trascina il dito' : 'Trascina il dito per guidare (o usa le frecce)');
  } else h.classList.add('hidden');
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
  A.engineStart(); A.engineLevel(0.06); A.musicStart(); A.musicLevel(0.55);
  updateCtrlUI();
}
function handleEvents() {
  for (const ev of G.events) {
    if (ev.type === 'hit') {
      A.crash(); A.horn(); setTimeout(() => { if (G.state === 'play' || G.state === 'ending') A.voice('porca'); }, 180);
      popup('Porca puttana!', '#e0301e', 1.2);
      spawnParticles(hero.position.x, 0.8, hero.position.z, ['#ffd23f', '#ff8a1c', '#ffffff', '#888888'], 18, 7);
      haptic(80);
    } else if (ev.type === 'capsule') {
      A.pickup(); popup(ev.risky ? 'Preso al volo! Imodium!' : 'Imodium!', '#1f9a4a', 1.0);
      spawnParticles(ev.x, 1.2, hero.position.z, ['#7dffb0', '#ffffff', '#2fbf5a'], 14, 5);
      haptic(30);
    } else if (ev.type === 'nearmiss') {
      A.nearmiss(ev.combo); popup(ev.combo > 1 ? 'Per un pelo! x' + ev.combo : 'Per un pelo!', '#ffd23f', 0.9);
    } else if (ev.type === 'honk') { A.horn(); }
    else if (ev.type === 'slip') { popup('Che sbandata!', '#3a5fa8', 0.9); A.burst(0.5, 0.2, 2000, 600, 1); }
    else if (ev.type === 'lose') {
      A.engineLevel(0.02); A.musicLevel(0.1); A.fart(true); setTimeout(() => A.voice('nooo'), 700); haptic([100, 50, 200]);
    } else if (ev.type === 'win') { win(); }
  }
  G.events = [];
}
function popup(text, color, dur) { ui.popups.push({ text, color, t: dur, dur }); }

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
function cutEvent(name, fn) { const c = G.cut; if (!c.ev[name]) { c.ev[name] = 1; fn(); } }
const CUT_LEN = 5.5;
function updateCut(dt) {
  const c = G.cut; if (!c) return; c.t += dt;
  if (c.t > 1.0) cutEvent('sit', () => A.plop());
  if (c.t > 1.9) cutEvent('p1', () => A.fart(false));
  if (c.t > 2.5) cutEvent('p2', () => { A.plop(); setTimeout(() => A.fart(false), 120); });
  if (c.t > 3.3) cutEvent('sigh', () => A.sigh());
  if (c.t > 4.2) cutEvent('smile', () => A.reliefJingle());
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
function resumeGame() { if (G.state !== 'pause') return; calibrate(); setState('play'); A.engineLevel(0.06); A.musicLevel(0.55); }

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
  if (G.inv > 0 && G.state === 'play') hero.visible = Math.floor(G.inv * 12) % 2 === 0;
  hero.userData.setBrake(G.stumble > 0);
  for (const w of hero.userData.wheels) w.rotation.x -= dt * DATA.speed * 2.5 * (G.state === 'pause' ? 0 : 1);
  if (world) world.update(dist, inGame ? G.length : 1e9);

  if (inGame) {
    const seen = new Set();
    for (const o of G.objs) {
      const rel = o.d - G.dist;
      if (rel < -25 || rel > 320) continue;
      if (o.type === 'capsule' && o.got) continue;
      const m = meshFor(o); seen.add(o.id);
      // dietro la macchina il veicolo arriva sulla camera: lo si nasconde prima che ci entri dentro
      m.visible = rel > -5.2;
      m.position.set(sim.laneX(o.lane), 0, -rel);
      if (o.type === 'capsule') { m.userData.inner.rotation.y += dt * 2.5; m.position.y = 1.1 + Math.sin(clock * 3 + o.id) * 0.15; }
      if (m.userData.setBrake) m.userData.setBrake(o.brake > 0.3 || o.hit);
      if (o.hit && o.type !== 'oil') m.rotation.z = Math.sin(clock * 30) * 0.03;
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
    colon.draw({ t: clock, turd: Math.min(G.turd, 1), squeeze: G.squeeze > 0 ? G.squeeze / 0.8 : 0, pushBack: G.pushBack, annoyed: G.annoyed, exit });
  }
  hctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (G.state === 'cutscene') drawCutscene();
  // popup
  for (const p of ui.popups) p.t -= dt;
  ui.popups = ui.popups.filter(p => p.t > 0);
  let k = 0;
  for (const p of ui.popups) {
    const age = 1 - p.t / p.dur;
    hctx.globalAlpha = clamp(p.t / 0.25, 0, 1);
    const size = 22 + (age < 0.15 ? (0.15 - age) * 60 : 0);
    hctx.font = '900 ' + Math.round(size) + 'px sans-serif'; hctx.textAlign = 'center'; hctx.textBaseline = 'middle';
    const tw = hctx.measureText(p.text).width;
    const x = W * 0.5, y = H * 0.36 - age * 40 - k * 40;
    hctx.fillStyle = 'rgba(255,255,255,.92)'; rr(hctx, x - tw / 2 - 14, y - 20, tw + 28, 40, 18); hctx.fill();
    hctx.lineWidth = 3; hctx.strokeStyle = p.color; hctx.stroke();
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
    $('vignette').classList.toggle('danger', G.turd > 0.75 && G.state === 'play');
    if (G.time > 6) $('ctrlHint').classList.add('hidden');
  }
}
function rr(ctx, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
function ell(ctx, x, y, rx, ry, rot) { ctx.beginPath(); ctx.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot || 0, 0, Math.PI * 2); }

// ---------------------------------------------------------------- scenetta del bagno (2D, stile nuovo)
function drawBathroomPerson(ctx, x, y, s, phase, t) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  const skin = '#f1c39a';
  // ombra
  ctx.fillStyle = '#2f6fd1'; rr(ctx, -28, -72, 56, 64, 18); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.15)'; rr(ctx, -24, -68, 16, 56, 8); ctx.fill();
  let hy = -100; if (phase === 'sigh') hy += 3;
  ctx.fillStyle = skin; ell(ctx, 0, hy, 28, 29); ctx.fill();
  ctx.fillStyle = '#5a3418'; ell(ctx, -27, hy + 4, 5, 8); ctx.fill(); ell(ctx, 27, hy + 4, 5, 8); ctx.fill();
  ctx.fillStyle = '#d8322a'; ctx.beginPath(); ctx.arc(0, hy - 4, 28, Math.PI, 0); ctx.fill();
  ctx.fillStyle = '#a81f1a'; rr(ctx, -2, hy - 12, 38, 8, 4); ctx.fill();
  ctx.fillStyle = '#5a3418'; ell(ctx, -21, hy - 2, 7, 4); ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = '#2a1a10'; ctx.fillStyle = '#2a1a10';
  if (phase === 'busy') {
    ctx.beginPath(); ctx.moveTo(-16, hy + 2); ctx.lineTo(-6, hy + 5); ctx.moveTo(16, hy + 2); ctx.lineTo(6, hy + 5); ctx.stroke();
    ctx.fillStyle = '#7a2a20'; ell(ctx, 0, hy + 17, 5, 4 + Math.sin(t * 20) * 1.5); ctx.fill();
    ctx.fillStyle = 'rgba(240,90,70,.35)'; ell(ctx, -17, hy + 12, 6, 4); ctx.fill(); ell(ctx, 17, hy + 12, 6, 4); ctx.fill();
  } else if (phase === 'smile') {
    ctx.beginPath(); ctx.arc(-10, hy + 4, 5, Math.PI, 0); ctx.stroke(); ctx.beginPath(); ctx.arc(10, hy + 4, 5, Math.PI, 0); ctx.stroke();
    ctx.fillStyle = '#7a2a20'; ctx.beginPath(); ctx.arc(0, hy + 12, 11, 0.1, Math.PI - 0.1); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.fillRect(-8, hy + 12, 16, 3);
    ctx.fillStyle = 'rgba(240,120,100,.35)'; ell(ctx, -17, hy + 12, 6, 4); ctx.fill(); ell(ctx, 17, hy + 12, 6, 4); ctx.fill();
  } else if (phase === 'sigh') {
    ctx.beginPath(); ctx.arc(-10, hy + 2, 5, 0, Math.PI); ctx.stroke(); ctx.beginPath(); ctx.arc(10, hy + 2, 5, 0, Math.PI); ctx.stroke();
    ctx.fillStyle = '#7a2a20'; ell(ctx, 0, hy + 16, 5, 7); ctx.fill();
  } else {
    ell(ctx, -10, hy + 3, 3.5, 4.5); ctx.fill(); ell(ctx, 10, hy + 3, 3.5, 4.5); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-7, hy + 16); ctx.quadraticCurveTo(0, hy + 12, 7, hy + 16); ctx.stroke();
  }
  ctx.strokeStyle = skin; ctx.lineWidth = 9; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-25, -58); ctx.lineTo(-35, -22); ctx.moveTo(25, -58); ctx.lineTo(35, -22); ctx.stroke();
  ctx.restore();
}
function drawCutscene() {
  const ctx = hctx;
  const c = G.cut, t = c ? c.t : 0, w2 = c && c.world2;
  const wg = ctx.createLinearGradient(0, 0, 0, H * 0.62);
  if (w2) { wg.addColorStop(0, '#243a5c'); wg.addColorStop(1, '#34507a'); } else { wg.addColorStop(0, '#a9dcf5'); wg.addColorStop(1, '#d4effb'); }
  ctx.fillStyle = wg; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = w2 ? 'rgba(255,255,255,.05)' : 'rgba(255,255,255,.35)';
  for (let y = 0; y < H * 0.62; y += 30) for (let x = (y / 30) % 2 ? 15 : 0; x < W; x += 30) ctx.fillRect(x, y, 14, 14);
  ctx.fillStyle = w2 ? '#6b5a4a' : '#e8d9bf'; ctx.fillRect(0, H * 0.62, W, H * 0.38);
  ctx.strokeStyle = 'rgba(0,0,0,.1)'; ctx.lineWidth = 2; for (let x = 0; x < W; x += 50) { ctx.beginPath(); ctx.moveTo(x, H * 0.62); ctx.lineTo(x - 30, H); ctx.stroke(); }
  const wx = W * 0.66, wy = H * 0.1, ww = W * 0.26, wh = H * 0.2;
  ctx.fillStyle = '#fff'; rr(ctx, wx - 5, wy - 5, ww + 10, wh + 10, 4); ctx.fill();
  if (w2) { ctx.fillStyle = '#0c1c3a'; ctx.fillRect(wx, wy, ww, wh); ctx.fillStyle = '#f4f0c8'; ell(ctx, wx + ww * 0.7, wy + wh * 0.3, 9, 9); ctx.fill(); ctx.fillStyle = '#12305a'; ctx.fillRect(wx, wy + wh * 0.65, ww, wh * 0.35); }
  else { ctx.fillStyle = '#8fd0f5'; ctx.fillRect(wx, wy, ww, wh); ctx.fillStyle = '#fff'; ell(ctx, wx + ww * 0.35, wy + wh * 0.4, 14, 7); ctx.fill(); ctx.fillStyle = '#7cc36a'; ctx.fillRect(wx, wy + wh * 0.75, ww, wh * 0.25); }
  ctx.fillStyle = '#fff'; ctx.fillRect(wx + ww / 2 - 2, wy, 4, wh); ctx.fillRect(wx, wy + wh / 2 - 2, ww, 4);
  // lavandino
  ctx.fillStyle = '#f7f7f7'; ell(ctx, W * 0.15, H * 0.44, W * 0.1, H * 0.025); ctx.fill();
  ctx.fillStyle = '#e4e4e4'; rr(ctx, W * 0.12, H * 0.45, W * 0.06, H * 0.12, 4); ctx.fill();
  ctx.strokeStyle = '#aaa'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(W * 0.15, H * 0.43); ctx.lineTo(W * 0.15, H * 0.40); ctx.lineTo(W * 0.17, H * 0.40); ctx.stroke();
  ctx.fillStyle = '#fff'; rr(ctx, W * 0.8, H * 0.45, 26, 30, 6); ctx.fill();

  const cx = W * 0.5, floor = H * 0.8;
  ctx.fillStyle = '#f4f4f4'; rr(ctx, cx - 40, floor - 150, 80, 70, 8); ctx.fill(); ctx.strokeStyle = '#9aa'; ctx.lineWidth = 2; ctx.stroke();
  const runP = clamp(t / 1.0, 0, 1);
  const px = lerp(-60, cx, runP);
  const sit = clamp((t - 1.0) / 0.45, 0, 1);
  let phase = 'run';
  if (t >= 1.45 && t < 3.2) phase = 'busy'; else if (t >= 3.2 && t < 4.2) phase = 'sigh'; else if (t >= 4.2) phase = 'smile'; else if (t >= 1.0) phase = 'sit';
  const bob = runP < 1 ? Math.abs(Math.sin(t * 14)) * 6 : (phase === 'busy' ? Math.sin(t * 18) * 1.5 : 0);
  const py = floor - 62 + sit * 22 - bob;
  if (runP < 1) { ctx.strokeStyle = '#34405a'; ctx.lineWidth = 11; ctx.lineCap = 'round'; const sw = Math.sin(t * 14) * 12; ctx.beginPath(); ctx.moveTo(px - 8, py - 12); ctx.lineTo(px - 8 + sw, floor); ctx.moveTo(px + 8, py - 12); ctx.lineTo(px + 8 - sw, floor); ctx.stroke(); }
  drawBathroomPerson(ctx, px, py, 1, phase, t);
  if (sit >= 1) {
    ctx.fillStyle = '#34405a'; rr(ctx, cx - 22, floor - 22, 44, 16, 5); ctx.fill();
    ctx.fillStyle = '#f1c39a'; rr(ctx, cx - 20, floor - 40, 12, 20, 5); ctx.fill(); rr(ctx, cx + 8, floor - 40, 12, 20, 5); ctx.fill();
    ctx.fillStyle = '#3a2a20'; rr(ctx, cx - 24, floor - 8, 18, 8, 3); ctx.fill(); rr(ctx, cx + 6, floor - 8, 18, 8, 3); ctx.fill();
  }
  ctx.fillStyle = '#fbfbfb'; rr(ctx, cx - 48, floor - 62, 96, 34, 16); ctx.fill(); ctx.strokeStyle = '#9aa'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#e6e6e6'; rr(ctx, cx - 34, floor - 34, 68, 40, 10); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#d8d8d8'; ell(ctx, cx, floor + 6, 40, 7); ctx.fill();
  ctx.fillStyle = '#f4f4f4'; rr(ctx, cx + 44, floor - 130, 12, 72, 6); ctx.fill(); ctx.stroke();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if (t > 1.9 && t < 3.3) {
    const k = (t * 2) % 1;
    ctx.font = '900 26px sans-serif'; ctx.fillStyle = '#6b3f1d';
    ctx.globalAlpha = 1 - k * 0.6; ctx.fillText('♪', cx - 70 - k * 10, floor - 60 - k * 40); ctx.fillText('♫', cx + 75 + k * 8, floor - 70 - k * 30); ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(150,220,150,.55)'; for (let i = 0; i < 3; i++) { const q = (t * 1.5 + i / 3) % 1; ell(ctx, cx - 60 + i * 60, floor - 20 - q * 50, 8 + q * 8, 6 + q * 6); ctx.fill(); }
  }
  if (t > 3.3 && t < 4.4) {
    const k = clamp((t - 3.3) / 1.0, 0, 1);
    ctx.font = 'italic 900 ' + Math.round(22 + k * 10) + 'px sans-serif'; ctx.fillStyle = '#2b5d8a'; ctx.globalAlpha = 1 - k * 0.5;
    ctx.fillText('Ahhh...', cx + 70 + k * 20, py - 120 - k * 20); ctx.globalAlpha = 1;
  }
  if (t > 4.2) {
    ctx.fillStyle = '#ffd23f';
    for (let i = 0; i < 5; i++) { const a = i * 1.3 + t; const sx = cx + Math.cos(a) * (60 + i * 6), sy = py - 110 + Math.sin(a * 1.3) * 30; star(sx, sy, 6 + 3 * Math.sin(t * 6 + i)); }
  }
}
function star(x, y, r) { hctx.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r2 = i % 2 ? r * 0.45 : r; hctx.lineTo(x + Math.cos(a) * r2, y + Math.sin(a) * r2); } hctx.closePath(); hctx.fill(); }

// ---------------------------------------------------------------- loop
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
    syncScene(dt);
    updateParticles(dt);
    updateWind(dt, G.state === 'play');
    updateCamera(dt, menuMode || G.state === 'cutscene' || G.state === 'win');
    renderer.render(scene, camera);
    drawHud(dt);
  } catch (e) { console.error(e); window.__lastError = String(e && e.stack || e); }
  requestAnimationFrame(frame);
}
function tensionAudio(dt) {
  if (G.turd > 0.7) {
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
  G, LEVELS, tilt, settings, sim,
  startLevel, setState, controlMode,
  save: () => save,
  setSim(v) { G.sim = !!v; },
  step(dt) {
    if (G.state === 'play') { sim.update(dt, readInput()); handleEvents(); }
    else if (G.state === 'ending') { G.endTimer += dt; if (G.endTimer > 3.2) { setState('lose'); A.engineStop(); } }
    else if (G.state === 'cutscene') updateCut(dt);
  },
  snapshot() { return { state: G.state, level: G.level, dist: G.dist, length: G.length, time: G.time, turd: G.turd, hits: G.hits, caps: G.caps, riskyTotal: G.capsRiskyTotal, riskyGot: G.capsRiskyGot, px: G.px, lostBy: G.lostBy, cutT: G.cut ? G.cut.t : null, unlocked: save.unlocked, done: save.done.slice(), seed: G.seed, score: Math.round(G.score), nearMisses: G.nearMisses }; },
  objs() { return G.objs.map(o => ({ id: o.id, type: o.type, lane: o.lane, x: sim.laneX(o.lane), rel: o.d - G.dist, d: o.d, v: o.v, l: o.l, w: o.w, risky: !!o.risky, got: !!o.got, hit: !!o.hit, guard: o.guard ? { rel: o.guard.d - G.dist, lane: o.guard.lane, l: o.guard.l } : null })); },
  laneX: sim.laneX,
  setTurd(v) { G.turd = v; },
  botTo(x) { G.botX = x; },
  skipCutscene,
  perf() { const s = ftSamples.slice().sort((a, b) => a - b); return { avg: s.reduce((a, b) => a + b, 0) / (s.length || 1), p95: s[Math.floor(s.length * 0.95)] || 0, n: s.length, pixelRatio, quality, calls: renderer.info.render.calls, tris: renderer.info.render.triangles }; },
  resetPerf() { ftSamples = []; },
  renderer, scene, camera, world: () => world
};
})();
