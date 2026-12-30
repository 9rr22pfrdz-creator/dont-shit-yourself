/* Don't Shit Yourself - gioco web mobile, grafica e suoni originali generati via codice. */
(function () {
'use strict';

// ---------------------------------------------------------------- util
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function rr(ctx, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
function ell(ctx, x, y, rx, ry, rot) { ctx.beginPath(); ctx.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot || 0, 0, Math.PI * 2); }

// ---------------------------------------------------------------- storage (mai bloccante)
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
};
const SAVE_KEY = 'dsy-progress-v1', SET_KEY = 'dsy-settings-v1';

const DATA = window.DSY_LEVELS;
if (!DATA || !DATA.worlds) throw new Error('levels.js mancante');
const LEVELS = [];
DATA.worlds.forEach((w, wi) => w.levels.forEach((l, li) => LEVELS.push(Object.assign({}, l, { wi, li, idx: LEVELS.length, world: w, label: (wi + 1) + '-' + (li + 1) }))));
const N = LEVELS.length;

let save = store.get(SAVE_KEY, null);
if (!save || typeof save !== 'object') save = {};
save.unlocked = clamp(save.unlocked | 0, 0, N - 1);
save.stars = Array.isArray(save.stars) ? save.stars : [];
save.done = Array.isArray(save.done) ? save.done : [];
function persist() { store.set(SAVE_KEY, save); }

let settings = Object.assign({ ctrl: 'auto', sens: 1, invert: 0, mute: 0 }, store.get(SET_KEY, {}) || {});
function persistSettings() { store.set(SET_KEY, settings); }

// ---------------------------------------------------------------- canvas
const canvas = $('c'), ctx = canvas.getContext('2d');
let W = 0, H = 0, DPR = 1;
let safeTop = 0, safeBot = 0;
function readSafe() {
  try { const cs = getComputedStyle(document.documentElement); safeTop = parseFloat(cs.getPropertyValue('--sat')) || 0; } catch (e) {}
}
function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2.5);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  const land = W > H && Math.min(W, H) < 600;
  $('rotate').classList.toggle('hidden', !land);
  if (land && G.state === 'play') pauseGame('Ruota il telefono in verticale per giocare.');
  layout();
  drawMenuArt();
}

// ---------------------------------------------------------------- layout
const L = { roadX: 0, roadW: 0, laneW: 0, playerY: 0, ppm: 10, colX: 0, colW: 0, colTop: 0, colBot: 0 };
function layout() {
  L.colW = clamp(W * 0.2, 70, 92);
  L.colX = 4;
  const rx0 = L.colW + 8;
  L.sideW = clamp(W * 0.15, 44, 90);
  L.roadW = Math.min(W - rx0 - L.sideW, 340);
  L.roadX = rx0;
  L.laneW = L.roadW / DATA.lanes;
  L.playerY = H * 0.79;
  L.ppm = clamp(L.laneW / 3.1, 10, 22);
  L.colTop = safeTop + 118;
  L.colBot = H - safeBot - 26;
}
const laneX = (l) => L.roadX + (l + 0.5) * L.laneW;
function projY(d) { const k = 0.55; return d >= 0 ? L.playerY - (L.playerY + 80) * (1 - Math.exp(-d * L.ppm / (L.playerY + 80))) * 1.0 * (1) + 0 * k : L.playerY - d * L.ppm; }
function projS(d) { return d >= 0 ? Math.exp(-d * L.ppm / (L.playerY + 80)) : 1; }

// ---------------------------------------------------------------- audio
const A = {
  ctx: null, master: null, noise: null, engine: null, unlocked: false,
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain(); this.master.gain.value = settings.mute ? 0 : 0.9; this.master.connect(this.ctx.destination);
      const len = this.ctx.sampleRate * 2, buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate), ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
      this.noise = buf;
      // iOS: sblocca con un buffer muto
      const s = this.ctx.createBufferSource(); s.buffer = this.ctx.createBuffer(1, 1, 22050); s.connect(this.ctx.destination); s.start(0);
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      this.unlocked = true;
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
    if (!this.ctx) return null; const t = this.t + (delay || 0);
    const s = this.ctx.createBufferSource(); s.buffer = this.noise; s.loop = true;
    const bp = this.ctx.createBiquadFilter(); bp.type = type || 'bandpass'; bp.Q.value = q || 1; bp.frequency.setValueAtTime(f0, t); if (f1) bp.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = this.ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(bp); bp.connect(g); g.connect(this.master); s.start(t); s.stop(t + dur + 0.05);
    return { filter: bp, gain: g, t };
  },
  engineStart() {
    if (!this.ctx || this.engine) return;
    try {
      const o = this.ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 58;
      const o2 = this.ctx.createOscillator(); o2.type = 'square'; o2.frequency.value = 29;
      const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 260;
      const g = this.ctx.createGain(); g.gain.value = 0.07;
      o.connect(f); o2.connect(f); f.connect(g); g.connect(this.master); o.start(); o2.start();
      this.engine = { o, o2, g };
    } catch (e) {}
  },
  engineStop() { if (this.engine) { try { this.engine.o.stop(); this.engine.o2.stop(); } catch (e) {} this.engine = null; } },
  engineLevel(v) { if (this.engine) this.engine.g.gain.setTargetAtTime(v, this.t, 0.1); },
  horn() { this.tone(420, 400, 0.22, 'square', 0.08); this.tone(520, 500, 0.22, 'square', 0.06); },
  crash() { this.burst(0.35, 0.6, 900, 120, 0.8); this.tone(140, 50, 0.3, 'triangle', 0.5); },
  pickup() { [660, 880, 1320].forEach((f, i) => this.tone(f, f, 0.14, 'sine', 0.25, i * 0.07)); },
  click() { this.tone(700, 500, 0.06, 'square', 0.08); },
  fart(big) {
    if (!this.ctx) return;
    const dur = big ? 2.3 : 0.6;
    // sorgente "a pernacchia": dente di sega grave con tremolio irregolare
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
    // inviluppo a spruzzi
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(big ? 0.55 : 0.35, t + 0.05);
    if (big) { for (let i = 0; i < 7; i++) { const tt = t + 0.3 + i * 0.27; g.gain.setTargetAtTime(0.25 + Math.random() * 0.35, tt, 0.06); } }
    g.gain.setTargetAtTime(0.0001, t + dur - 0.25, 0.1);
    o.start(t); lfo.start(t); o.stop(t + dur + 0.1); lfo.stop(t + dur + 0.1);
    // parte liquida: bolle
    const nb = big ? 26 : 6;
    for (let i = 0; i < nb; i++) {
      const d = Math.random() * dur * 0.9;
      const f = 180 + Math.random() * 700;
      this.tone(f, f * (0.4 + Math.random() * 0.4), 0.05 + Math.random() * 0.06, 'sine', big ? 0.22 : 0.12, d);
    }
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
  // Voce sintetica a formanti: "Nooo" (n -> o lunga discendente) e "Porca puttana!"
  voice(kind) {
    if (!this.ctx) return;
    try {
      const sr = this.ctx.sampleRate;
      const seq = kind === 'nooo'
        ? [{ d: 0.12, f: [[300, 80], [1200, 100], [2400, 150]], nasal: 1, p: 150 }, { d: 1.7, f: [[520, 90], [880, 110], [2500, 160]], p: 165, pEnd: 95, vib: 1 }]
        : [ // p o r c a  p u tt a n a
          { d: 0.05, sil: 1 }, { d: 0.05, burst: 800 }, { d: 0.11, f: [[520, 90], [880, 110], [2500, 160]], p: 150 },
          { d: 0.05, f: [[450, 90], [1300, 120], [1700, 160]], p: 150 }, { d: 0.07, noise: 3500 },
          { d: 0.11, f: [[750, 110], [1250, 120], [2500, 160]], p: 160 },
          { d: 0.05, sil: 1 }, { d: 0.05, burst: 800 }, { d: 0.10, f: [[350, 80], [750, 110], [2400, 160]], p: 165 },
          { d: 0.05, sil: 1 }, { d: 0.04, burst: 3000 }, { d: 0.12, f: [[750, 110], [1250, 120], [2500, 160]], p: 175 },
          { d: 0.09, f: [[300, 80], [1200, 100], [2400, 150]], nasal: 1, p: 165 }, { d: 0.22, f: [[750, 110], [1250, 120], [2500, 160]], p: 160, pEnd: 120 }
        ];
      let total = 0; seq.forEach(s => total += s.d);
      const n = Math.ceil(sr * (total + 0.05)), buf = this.ctx.createBuffer(1, n, sr), out = buf.getChannelData(0);
      let phase = 0, idx = 0, tSeg = 0, tAll = 0;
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
        else {
          // impulso glottale semplice
          const gl = phase < 0.6 ? Math.sin(Math.PI * phase / 0.6) : -0.25 * Math.sin(Math.PI * (phase - 0.6) / 0.4);
          v = gl;
          if (s.nasal) v = gl * 0.6 + Math.sin(2 * Math.PI * 280 * t) * 0.2;
        }
        // inviluppo del segmento
        const env = Math.min(1, lt / 0.015, (s.d - lt) / 0.02 + 0.001);
        out[i] = v * Math.max(0, env);
      }
      // filtraggio a formanti (3 risonatori in parallelo) fatto a mano, coefficienti aggiornati per segmento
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
      // normalizza
      let mx = 0; for (let i = 0; i < n; i++) mx = Math.max(mx, Math.abs(dst[i])); if (mx > 0) for (let i = 0; i < n; i++) dst[i] = dst[i] / mx * 0.9;
      const src = this.ctx.createBufferSource(); src.buffer = o2;
      const g = this.ctx.createGain(); g.gain.value = kind === 'nooo' ? 0.9 : 0.8;
      src.connect(g); g.connect(this.master); src.start(this.t);
    } catch (e) {}
  }
};
function setMute(m) { settings.mute = m ? 1 : 0; persistSettings(); if (A.master) A.master.gain.value = m ? 0 : 0.9; $('muteBtn').textContent = m ? '🔇' : '🔊'; $('muteBtn2').textContent = m ? '🔇 Audio' : '🔊 Audio'; }

// ---------------------------------------------------------------- input: inclinazione / dito / frecce
const tilt = { supported: false, permission: 'unknown', gotEvent: false, raw: 0, neutral: null, filt: 0, value: 0, calibrated: false };
function screenAngle() { try { if (screen.orientation && typeof screen.orientation.angle === 'number') return screen.orientation.angle; } catch (e) {} return typeof window.orientation === 'number' ? window.orientation : 0; }
function onOrient(e) {
  if (e.beta == null && e.gamma == null) return;
  const firstOrient = !tilt.gotEvent;
  tilt.gotEvent = true; tilt.supported = true;
  const b = (e.beta || 0) * Math.PI / 180, g = (e.gamma || 0) * Math.PI / 180;
  // inclinazione sinistra/destra rispetto allo schermo, indipendente da quanto è piegato il telefono in avanti
  let lr = Math.atan2(Math.sin(g) * Math.cos(b), Math.cos(g));
  const a = screenAngle();
  if (a === 90) lr = Math.atan2(Math.sin(b), Math.cos(b) * Math.cos(g));
  else if (a === 270 || a === -90) lr = -Math.atan2(Math.sin(b), Math.cos(b) * Math.cos(g));
  else if (a === 180) lr = -lr;
  tilt.raw = lr * 180 / Math.PI;
  if (firstOrient) updateCtrlUI();
  if (tilt.neutral == null) tilt.neutral = tilt.raw;
}
window.addEventListener('deviceorientation', onOrient);
function requestTiltPermission() {
  // deve partire direttamente dal tocco su iOS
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
const touch = { active: false, targetX: null, id: null };
canvas.addEventListener('pointerdown', e => {
  if (G.state === 'cutscene') { skipCutscene(); return; }
  if (G.state !== 'play') return;
  touch.active = true; touch.id = e.pointerId; touch.targetX = e.clientX; G.usedTouch = true;
  try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
});
canvas.addEventListener('pointermove', e => { if (touch.active && e.pointerId === touch.id) touch.targetX = e.clientX; });
const endTouch = e => { if (e.pointerId === touch.id) { touch.active = false; touch.targetX = null; } };
canvas.addEventListener('pointerup', endTouch); canvas.addEventListener('pointercancel', endTouch);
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

// ---------------------------------------------------------------- game state
const G = {
  state: 'menu', level: 0, seed: 1, rng: Math.random,
  dist: 0, length: 1000, time: 0, turd: 0.12, hits: 0, caps: 0, capsRiskyTotal: 0, capsRiskyGot: 0,
  px: 0, pvx: 0, objs: [], rows: [], nextRowD: 0, pathLane: 1, inv: 0, shake: 0, stumble: 0, slip: 0, slipDir: 1,
  bubbles: [], parts: [], roadOff: 0, endTimer: 0, paused: false, usedTouch: false, flash: 0, endKind: null,
  cut: null, steerVis: 0, lostBy: null, rain: [], decor: []
};
const CAR = { w: 1.8, l: 4.2 };
const DIMS = {
  car: { w: 1.8, l: 4.3 }, taxi: { w: 1.8, l: 4.4 }, van: { w: 2.0, l: 5.2 }, truck: { w: 2.3, l: 8.6 }, bus: { w: 2.35, l: 9.5 },
  camper: { w: 2.2, l: 6.8 }, scooter: { w: 0.9, l: 2.2 }, pickup: { w: 2.0, l: 5.0 }, works: { w: 2.4, l: 2.2 }, rock: { w: 1.9, l: 1.7 }, oil: { w: 2.2, l: 3.2 }, capsule: { w: 1.2, l: 1.2 }
};
const isObstacle = (o) => o.type !== 'capsule' && o.type !== 'oil';

function startLevel(idx, seed) {
  idx = clamp(idx | 0, 0, N - 1);
  const lv = LEVELS[idx];
  G.level = idx; G.seed = seed || ((Math.random() * 1e9) | 0); G.rng = mulberry32(G.seed);
  G.dist = 0; G.time = 0; G.length = DATA.speed * lv.seconds; G.turd = DATA.startTurd;
  G.hits = 0; G.caps = 0; G.capsRiskyTotal = 0; G.capsRiskyGot = 0;
  G.px = laneX(1.5); G.pvx = 0; G.inv = 0; G.shake = 0; G.stumble = 0; G.slip = 0; G.bubbles = []; G.parts = []; G.flash = 0;
  G.objs = []; G.rows = []; G.pathLane = 1 + (G.rng() < 0.5 ? 0 : 1); G.nextRowD = 110; G.endTimer = 0; G.endKind = null; G.lostBy = null;
  G.decor = []; G.decorD = 0;
  generateUpTo(G.length + 200);
  touch.active = false; touch.targetX = null;
  calibrate();
  setState('play');
  A.engineStart(); A.engineLevel(0.07);
  updateCtrlUI();
}

// Generazione a file: ogni fila lascia libera la corsia del "percorso", che si sposta al massimo di una corsia.
function pickWeighted(w) { let tot = 0; for (const k in w) tot += w[k]; let r = G.rng() * tot; for (const k in w) { r -= w[k]; if (r <= 0) return k; } return 'one'; }
function trafficType(theme) {
  const r = G.rng();
  if (theme === 'city') return r < 0.55 ? 'car' : r < 0.68 ? 'taxi' : r < 0.86 ? 'van' : 'truck';
  return r < 0.4 ? 'car' : r < 0.55 ? 'scooter' : r < 0.72 ? 'pickup' : r < 0.86 ? 'camper' : 'bus';
}
function generateUpTo(limit) {
  const lv = LEVELS[G.level], theme = lv.world.theme;
  let nextCapD = G.capNextD && G.rows.length ? G.capNextD : 170;
  while (G.nextRowD < Math.min(limit, G.length - 45)) {
    const d = G.nextRowD;
    // il percorso si sposta ogni tanto
    if (G.rng() < 0.45) { const dir = G.rng() < 0.5 ? -1 : 1; G.pathLane = clamp(G.pathLane + dir, 0, DATA.lanes - 1); }
    let kind = pickWeighted(lv.weights);
    const lanes = [0, 1, 2, 3].filter(l => l !== G.pathLane);
    const occ = [];
    const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = (G.rng() * (i + 1)) | 0;[a[i], a[j]] = [a[j], a[i]]; } return a; };
    shuffle(lanes);
    let count = kind === 'one' ? 1 : kind === 'two' ? 2 : kind === 'three' ? 3 : 1;
    for (let i = 0; i < count; i++) occ.push(lanes[i]);
    const rowObjs = [];
    for (const l of occ) {
      let type;
      if (kind === 'truck') type = theme === 'city' ? 'truck' : (G.rng() < 0.5 ? 'bus' : 'camper');
      else if (kind === 'works') type = theme === 'city' ? 'works' : (G.rng() < 0.5 ? 'works' : 'rock');
      else if (kind === 'oil') type = 'oil';
      else type = trafficType(theme);
      if (kind !== 'truck' && kind !== 'works' && kind !== 'oil' && type === 'truck' && G.rng() < 0.5) type = 'van';
      const stat = type === 'works' || type === 'rock' || type === 'oil';
      const o = { type, lane: l, d, v: stat ? 0 : DATA.trafficSpeed * (0.85 + G.rng() * 0.3), w: DIMS[type].w, l: DIMS[type].l, color: (G.rng() * 1000) | 0, hit: false, row: G.rows.length };
      G.objs.push(o); rowObjs.push(o);
    }
    G.rows.push({ d, path: G.pathLane, objs: rowObjs, kind });
    // capsule
    if (d >= nextCapD) {
      const risky = G.rng() < lv.risky;
      const vehicles = rowObjs.filter(o => o.v > 0);
      if (risky && vehicles.length) {
        const v = vehicles[(G.rng() * vehicles.length) | 0];
        // capsula ferma sulla strada, davanti al veicolo: quando il giocatore la raggiunge sta GAP metri davanti al muso
        const GAP = 14;
        const T = d / DATA.speed;
        const capD = (d + v.l / 2 + GAP) / (1 - v.v / DATA.speed);
        G.objs.push({ type: 'capsule', lane: v.lane, d: capD, v: 0, w: 1.2, l: 1.2, risky: true, guard: v, got: false, missed: false });
        G.capsRiskyTotal++;
      } else {
        const open = [0, 1, 2, 3].filter(l => !occ.includes(l));
        const l = open[(G.rng() * open.length) | 0];
        G.objs.push({ type: 'capsule', lane: l, d: d + lv.rowGap * 0.5, v: 0, w: 1.2, l: 1.2, risky: false, got: false, missed: false });
      }
      nextCapD = d + lv.capsuleEvery * (0.85 + G.rng() * 0.3);
    }
    G.nextRowD += lv.rowGap * (0.85 + G.rng() * 0.3);
  }
  G.capNextD = nextCapD;
}

// ---------------------------------------------------------------- update
function playerHalfW() { return CAR.w / 2; }
function update(dt) {
  const lv = LEVELS[G.level];
  G.time += dt;
  G.dist += DATA.speed * dt;
  G.roadOff = (G.roadOff + DATA.speed * dt) % 1000;

  // sterzo
  let steer = 0;
  const mode = controlMode();
  if (mode === 'tilt') {
    const dz = 1.6, range = 17 / (settings.sens || 1);
    let a = tilt.raw - (tilt.neutral == null ? tilt.raw : tilt.neutral);
    if (settings.invert) a = -a;
    tilt.filt += (a - tilt.filt) * Math.min(1, dt * 12);
    const m = Math.abs(tilt.filt);
    steer = m < dz ? 0 : Math.sign(tilt.filt) * Math.min(1, (m - dz) / range);
  }
  if (G.botX != null) { const dx = G.botX - G.px; steer = Math.abs(dx) < 3 ? 0 : clamp(dx / (L.laneW * 0.5), -1, 1); }
  if (touch.active && touch.targetX != null) {
    const dx = touch.targetX - G.px; steer = Math.abs(dx) < 4 ? 0 : clamp(dx / (L.laneW * 0.6), -1, 1);
  }
  if (keys.left) steer = -1; if (keys.right) steer = 1;
  if (G.stumble > 0) { G.stumble -= dt; }
  if (G.slip > 0) { G.slip -= dt; steer = steer * 0.3 + G.slipDir * 0.7; }
  const maxLat = L.laneW * 3.4; // px/s
  const target = steer * maxLat * (G.stumble > 0 ? 0.45 : 1);
  G.pvx += (target - G.pvx) * Math.min(1, dt * 14);
  G.px += G.pvx * dt;
  G.steerVis += (steer - G.steerVis) * Math.min(1, dt * 10);
  const minX = L.roadX + L.laneW * 0.3, maxX = L.roadX + L.roadW - L.laneW * 0.3;
  if (G.px < minX) { G.px = minX; G.pvx = 0; } if (G.px > maxX) { G.px = maxX; G.pvx = 0; }

  // oggetti
  for (const o of G.objs) {
    o.d += o.v * dt;
    const rel = o.d - G.dist;
    if (o.type === 'capsule') {
      if (!o.got && Math.abs(rel) < 2.6 && Math.abs(laneX(o.lane) - G.px) < L.laneW * 0.42) {
        o.got = true; G.caps++; if (o.risky) G.capsRiskyGot++;
        G.turd = Math.max(0.02, G.turd - lv.capsulePull);
        A.pickup(); bubble('Imodium!', '#2f8f4e', 1.0); burstParts(laneX(o.lane), projY(rel), '#7fe0a0', 10);
      }
      continue;
    }
    if (o.hit) continue;
    const halfL = (o.l + CAR.l) / 2 * (o.type === 'oil' ? 0.8 : 0.86);
    if (Math.abs(rel) < halfL) {
      const ox = laneX(o.lane), ow = o.w * (L.laneW / 3.1);
      const overlap = Math.abs(ox - G.px) < (ow / 2 + L.laneW * 0.27);
      if (overlap) {
        if (o.type === 'oil') { o.hit = true; G.slip = 0.8; G.slipDir = ox > G.px ? -1 : 1; if (G.slipDir === 0) G.slipDir = 1; bubble('Che sbandata!', '#3a5fa8', 0.9); A.burst(0.5, 0.2, 2000, 600, 1); }
        else if (G.inv <= 0) onHit(o);
      }
    }
  }
  if (G.inv > 0) G.inv -= dt;
  if (G.shake > 0) G.shake -= dt;
  if (G.flash > 0) G.flash -= dt;

  // cacca: avanza sempre
  G.turd += lv.turdRate * dt;

  // bolle e particelle
  for (const b of G.bubbles) b.t -= dt; G.bubbles = G.bubbles.filter(b => b.t > 0);
  for (const p of G.parts) { p.t -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 300 * dt; } G.parts = G.parts.filter(p => p.t > 0);

  if (G.turd >= 1) { lose(G.lastHitRecent > 0 ? 'hit' : 'time'); return; }
  if (G.lastHitRecent > 0) G.lastHitRecent -= dt;
  if (G.dist >= G.length) { win(); return; }
}
function onHit(o) {
  const lv = LEVELS[G.level];
  o.hit = true; G.hits++; G.inv = 1.4; G.shake = 0.45; G.stumble = 0.5; G.flash = 0.2; G.lastHitRecent = 1.0;
  G.turd += lv.hitPush;
  const dir = laneX(o.lane) > G.px ? -1 : 1; G.pvx = dir * L.laneW * 0.9; // piccolo contraccolpo, senza spostare di corsia
  A.crash(); A.horn();
  setTimeout(() => { if (G.state === 'play' || G.state === 'ending') A.voice('porca'); }, 180);
  bubble('Porca puttana!', '#c8281e', 1.3);
  burstParts(G.px, L.playerY - 20, '#ffd23f', 12);
  try { if (navigator.vibrate) navigator.vibrate(80); } catch (e) {}
}
function bubble(text, color, dur) { G.bubbles.push({ text, color, t: dur, dur }); }
function burstParts(x, y, col, n) { for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, s = 80 + Math.random() * 180; G.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 80, t: 0.6, col }); } }

function lose(by) {
  G.state = 'ending'; G.endKind = 'lose'; G.endTimer = 0; G.lostBy = by;
  A.engineLevel(0.02);
  A.fart(true);
  setTimeout(() => A.voice('nooo'), 700);
}
function win() {
  setState('cutscene'); G.endKind = 'win';
  A.engineStop();
  const idx = G.level;
  if (idx + 1 < N) save.unlocked = Math.max(save.unlocked, idx + 1); else save.unlocked = Math.max(save.unlocked, idx);
  if (!save.done.includes(idx)) save.done.push(idx);
  const stars = G.hits === 0 ? 3 : G.hits <= 2 ? 2 : 1;
  save.stars[idx] = Math.max(save.stars[idx] || 0, stars);
  persist();
  startCutscene(stars);
}

// ---------------------------------------------------------------- cutscene del bagno
function startCutscene(stars) {
  G.cut = { t: 0, stars, ev: {}, world2: LEVELS[G.level].wi === 1, lastWorld: LEVELS[G.level].li === LEVELS[G.level].world.levels.length - 1 };
}
function cutEvent(name, fn) { if (!G.cut.ev[name]) { G.cut.ev[name] = 1; fn(); } }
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
  const last = G.level === N - 1;
  const worldEnd = lv.li === lv.world.levels.length - 1;
  $('winStars').textContent = '★★★'.slice(0, c.stars) + '☆☆☆'.slice(0, 3 - c.stars);
  if (last) { $('winTitle').textContent = 'Hai finito tutto!'; $('winSub').textContent = 'Sei riuscito a non cacarti sotto, in tutti i livelli!'; A.fanfare(); }
  else if (worldEnd) { $('winTitle').textContent = 'Mondo completato!'; $('winSub').textContent = 'Sei riuscito a non cacarti sotto! Si parte per ' + DATA.worlds[lv.wi + 1].name + '.'; A.fanfare(); }
  else { $('winTitle').textContent = 'Livello completato!'; $('winSub').textContent = 'Sei riuscito a non cacarti sotto!'; }
  $('winStat').textContent = lv.world.name.split(' · ')[1] + ' · ' + lv.label + ' ' + lv.name + '\nUrti: ' + G.hits + ' · Capsule: ' + G.caps + ' · Tempo: ' + Math.round(G.time) + ' s';
  $('nextBtn').classList.toggle('hidden', last);
  $('nextBtn').textContent = worldEnd ? 'Prossimo mondo' : 'Prossimo livello';
}

// ---------------------------------------------------------------- screens
const SCREENS = ['menu', 'levels', 'settings', 'pause', 'lose', 'win'];
function setState(s) {
  G.state = s;
  SCREENS.forEach(id => $(id).classList.add('hidden'));
  $('hud').classList.add('hidden'); $('skipHint').classList.add('hidden');
  if (s === 'menu') { $('menu').classList.remove('hidden'); showMenuBest(); A.engineStop(); }
  if (s === 'levels') { $('levels').classList.remove('hidden'); buildLevelSelect(); }
  if (s === 'settings') $('settings').classList.remove('hidden');
  if (s === 'pause') $('pause').classList.remove('hidden');
  if (s === 'lose') $('lose').classList.remove('hidden');
  if (s === 'win') $('win').classList.remove('hidden');
  if (s === 'play' || s === 'pause' || s === 'ending' || s === 'cutscene') $('hud').classList.remove('hidden');
  if (s === 'cutscene') { $('hud').classList.add('hidden'); $('skipHint').classList.remove('hidden'); }
  if (s !== 'play') { $('recalBtn').classList.add('hidden'); $('ctrlHint').classList.add('hidden'); }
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
    const h = document.createElement('h3'); h.innerHTML = ''; h.textContent = w.name; const sub = document.createElement('span'); sub.className = 'wsub'; sub.textContent = w.sub; h.appendChild(sub); div.appendChild(h);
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
function pauseGame(why) { if (G.state !== 'play') return; G.paused = true; $('pauseWhy').textContent = why || ''; setState('pause'); A.engineLevel(0); }
function resumeGame() { if (G.state !== 'pause') return; calibrate(); G.paused = false; setState('play'); A.engineLevel(0.07); }

// ---------------------------------------------------------------- drawing helpers
const CITY_CARS = ['#d94b3d', '#3d7fd9', '#e8e3d5', '#f2c230', '#4faa5a', '#8a8f99', '#e07b2a'];
const NIGHT_CARS = ['#b9c2d6', '#7d8aa8', '#c9b27a', '#8fa6b8', '#a35d5d', '#d8dbe3'];
function shade(hex, k) { const n = parseInt(hex.slice(1), 16); let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255; r = clamp(Math.round(r * k), 0, 255); g = clamp(Math.round(g * k), 0, 255); b = clamp(Math.round(b * k), 0, 255); return 'rgb(' + r + ',' + g + ',' + b + ')'; }

// Il guidatore: testolina vista dall'alto con cappellino rosso e ciuffo, riconoscibile anche nel bagno
function drawDriverTop(x, y, s, panic) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.fillStyle = '#f1c39a'; ell(ctx, 0, 0, 7, 6.5); ctx.fill();
  ctx.fillStyle = '#5a3418'; ell(ctx, -6.5, 1.5, 2, 2.5); ctx.fill(); ell(ctx, 6.5, 1.5, 2, 2.5); ctx.fill();
  ctx.fillStyle = '#d8322a'; ell(ctx, 0, -1, 6.5, 5.8); ctx.fill();
  ctx.fillStyle = '#a81f1a'; rr(ctx, -4.5, -9.5, 9, 4, 2); ctx.fill();
  if (panic) { ctx.fillStyle = '#7fd3ff'; ell(ctx, 6, -5, 1.5, 2.2); ctx.fill(); }
  ctx.restore();
}

function drawVehicle(o, x, y, s, theme) {
  const lw = L.laneW / 3.1; // px per metro laterale
  const wpx = o.w * lw * s, lpx = o.l * L.ppm * s;
  const night = theme === 'coast';
  ctx.save(); ctx.translate(x, y);
  if (o.type === 'works') { drawWorks(wpx, lpx, night); ctx.restore(); return; }
  if (o.type === 'rock') { drawRock(wpx, lpx); ctx.restore(); return; }
  if (o.type === 'oil') { ctx.fillStyle = night ? 'rgba(10,10,30,.75)' : 'rgba(20,20,30,.6)'; ell(ctx, 0, 0, wpx / 2, lpx / 2, 0.2); ctx.fill(); ctx.fillStyle = 'rgba(160,120,255,.25)'; ell(ctx, -wpx * 0.1, -lpx * 0.1, wpx * 0.25, lpx * 0.2, 0.3); ctx.fill(); ctx.restore(); return; }
  const pal = night ? NIGHT_CARS : CITY_CARS;
  let col = pal[o.color % pal.length];
  if (o.type === 'taxi') col = '#f6c21a';
  if (o.type === 'bus') col = '#3b8f8a';
  if (o.type === 'truck') col = '#e6e1d3';
  if (o.type === 'scooter') col = ['#e04b3a', '#3a7be0', '#f0f0f0'][o.color % 3];
  // ombra
  ctx.fillStyle = 'rgba(0,0,0,.28)'; rr(ctx, -wpx / 2 + 3 * s, -lpx / 2 + 4 * s, wpx, lpx, 6 * s); ctx.fill();
  // corpo
  ctx.fillStyle = col; rr(ctx, -wpx / 2, -lpx / 2, wpx, lpx, (o.type === 'truck' || o.type === 'bus' ? 4 : 8) * s); ctx.fill();
  ctx.lineWidth = Math.max(1, 1.5 * s); ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.stroke();
  const glass = night ? '#2a3550' : '#9fd3f0';
  if (o.type === 'truck') {
    ctx.fillStyle = shade(col, 0.92); rr(ctx, -wpx / 2 + 2 * s, -lpx * 0.12, wpx - 4 * s, lpx * 0.6, 3 * s); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#c8452f'; rr(ctx, -wpx / 2, -lpx / 2, wpx, lpx * 0.32, 4 * s); ctx.fill();
    ctx.fillStyle = glass; rr(ctx, -wpx / 2 + 3 * s, -lpx / 2 + 3 * s, wpx - 6 * s, lpx * 0.12, 2 * s); ctx.fill();
  } else if (o.type === 'bus') {
    ctx.fillStyle = '#f2e7c9'; rr(ctx, -wpx / 2 + 2 * s, -lpx / 2 + 2 * s, wpx - 4 * s, lpx - 4 * s, 4 * s); ctx.fill();
    ctx.fillStyle = night ? '#ffe7a0' : glass; for (let i = 0; i < 4; i++) { rr(ctx, -wpx / 2 + 4 * s, -lpx / 2 + (6 + i * 0.22 * lpx / s) * s, wpx - 8 * s, lpx * 0.14, 2 * s); ctx.fill(); }
    ctx.fillStyle = '#3b8f8a'; rr(ctx, -wpx * 0.3, -lpx * 0.1, wpx * 0.6, lpx * 0.25, 3 * s); ctx.fill();
  } else if (o.type === 'scooter') {
    ctx.fillStyle = '#222'; ell(ctx, 0, -lpx * 0.42, wpx * 0.25, lpx * 0.12); ctx.fill(); ell(ctx, 0, lpx * 0.42, wpx * 0.25, lpx * 0.12); ctx.fill();
    ctx.fillStyle = '#2b3a67'; ell(ctx, 0, lpx * 0.08, wpx * 0.45, lpx * 0.22); ctx.fill(); // casco
    ctx.fillStyle = '#f1c39a'; rr(ctx, -wpx * 0.7, -lpx * 0.05, wpx * 1.4, lpx * 0.08, 2); ctx.fill();
  } else {
    // tetto e vetri
    ctx.fillStyle = glass; rr(ctx, -wpx / 2 + 3 * s, -lpx * 0.30, wpx - 6 * s, lpx * 0.16, 3 * s); ctx.fill();
    ctx.fillStyle = shade(col, 1.08); rr(ctx, -wpx / 2 + 3 * s, -lpx * 0.13, wpx - 6 * s, lpx * 0.32, 3 * s); ctx.fill();
    ctx.fillStyle = glass; rr(ctx, -wpx / 2 + 3 * s, lpx * 0.19, wpx - 6 * s, lpx * 0.12, 3 * s); ctx.fill();
    if (o.type === 'taxi') { ctx.fillStyle = '#222'; rr(ctx, -wpx * 0.2, -lpx * 0.05, wpx * 0.4, lpx * 0.1, 2); ctx.fill(); }
    if (o.type === 'camper') { ctx.fillStyle = '#ffffffaa'; rr(ctx, -wpx * 0.25, -lpx * 0.02, wpx * 0.5, lpx * 0.2, 2); ctx.fill(); }
  }
  // fanali posteriori (in basso, verso il giocatore che arriva da dietro)
  ctx.fillStyle = night ? '#ff3b30' : '#b3201a';
  rr(ctx, -wpx / 2 + 1 * s, lpx / 2 - 4 * s, wpx * 0.22, 3 * s, 1); ctx.fill(); rr(ctx, wpx / 2 - wpx * 0.22 - 1 * s, lpx / 2 - 4 * s, wpx * 0.22, 3 * s, 1); ctx.fill();
  if (night) { ctx.fillStyle = 'rgba(255,60,40,.18)'; ell(ctx, 0, lpx / 2 + 6 * s, wpx * 0.7, 8 * s); ctx.fill(); }
  ctx.restore();
}
function drawWorks(w, h, night) {
  ctx.fillStyle = 'rgba(0,0,0,.25)'; rr(ctx, -w / 2 + 2, -h / 2 + 3, w, h, 3); ctx.fill();
  ctx.fillStyle = '#f4f0e6'; rr(ctx, -w / 2, -h * 0.25, w, h * 0.5, 3); ctx.fill();
  ctx.save(); rr(ctx, -w / 2, -h * 0.25, w, h * 0.5, 3); ctx.clip(); ctx.fillStyle = '#e23b2e'; for (let i = -3; i < 4; i++) { ctx.beginPath(); ctx.moveTo(i * w / 4, h * 0.25); ctx.lineTo(i * w / 4 + w / 8, h * 0.25); ctx.lineTo(i * w / 4 + w / 8 + h * 0.5, -h * 0.25); ctx.lineTo(i * w / 4 + h * 0.5, -h * 0.25); ctx.fill(); } ctx.restore();
  ctx.strokeStyle = '#333'; ctx.lineWidth = 1.5; rr(ctx, -w / 2, -h * 0.25, w, h * 0.5, 3); ctx.stroke();
  ctx.fillStyle = night ? '#ffb02e' : '#ff8a1f'; ctx.beginPath(); ctx.moveTo(w * 0.32, h * 0.45); ctx.lineTo(w * 0.46, -h * 0.1); ctx.lineTo(w * 0.18, -h * 0.1); ctx.closePath(); ctx.fill();
  if (night) { ctx.fillStyle = '#fff3b0'; ell(ctx, 0, -h * 0.3, 3, 3); ctx.fill(); }
}
function drawRock(w, h) {
  ctx.fillStyle = 'rgba(0,0,0,.3)'; ell(ctx, 2, 3, w / 2, h / 2); ctx.fill();
  ctx.fillStyle = '#6d6a66'; ctx.beginPath(); ctx.moveTo(-w / 2, h * 0.2); ctx.lineTo(-w * 0.3, -h / 2); ctx.lineTo(w * 0.15, -h * 0.4); ctx.lineTo(w / 2, 0); ctx.lineTo(w * 0.3, h / 2); ctx.lineTo(-w * 0.25, h * 0.45); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#8b8782'; ctx.beginPath(); ctx.moveTo(-w * 0.3, -h / 2); ctx.lineTo(w * 0.15, -h * 0.4); ctx.lineTo(0, -h * 0.05); ctx.closePath(); ctx.fill();
}

function drawCapsule(x, y, s, t) {
  const pulse = 1 + 0.08 * Math.sin(t * 6);
  ctx.save(); ctx.translate(x, y); ctx.rotate(-0.6); ctx.scale(s * pulse, s * pulse);
  ctx.fillStyle = 'rgba(120,255,170,.35)'; ell(ctx, 0, 0, 20, 14); ctx.fill();
  ctx.fillStyle = '#1f7a3a'; rr(ctx, -13, -6.5, 26, 13, 6.5); ctx.fill();
  ctx.save(); rr(ctx, -12, -5.5, 24, 11, 5.5); ctx.clip();
  ctx.fillStyle = '#f7f3e6'; ctx.fillRect(-12, -6, 12, 12); ctx.fillStyle = '#2faa55'; ctx.fillRect(0, -6, 12, 12); ctx.restore();
  ctx.fillStyle = 'rgba(255,255,255,.7)'; rr(ctx, -9, -4.2, 7, 2.2, 1); ctx.fill();
  ctx.restore();
}

function drawPlayer(x, y, s) {
  const lw = L.laneW / 3.1;
  const w = CAR.w * lw * s, l = CAR.l * L.ppm * s;
  ctx.save(); ctx.translate(x, y);
  ctx.rotate(G.steerVis * 0.12 + (G.stumble > 0 ? Math.sin(G.time * 40) * 0.12 : 0) + (G.slip > 0 ? Math.sin(G.time * 25) * 0.2 : 0));
  if (G.inv > 0 && Math.floor(G.inv * 12) % 2 === 0) ctx.globalAlpha = 0.45;
  // fascio dei fari di notte
  if (LEVELS[G.level].world.theme === 'coast') { const g = ctx.createLinearGradient(0, -l / 2, 0, -l * 3.2); g.addColorStop(0, 'rgba(255,240,180,.35)'); g.addColorStop(1, 'rgba(255,240,180,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-w * 0.4, -l / 2); ctx.lineTo(-w * 1.3, -l * 3.2); ctx.lineTo(w * 1.3, -l * 3.2); ctx.lineTo(w * 0.4, -l / 2); ctx.fill(); }
  ctx.fillStyle = 'rgba(0,0,0,.3)'; rr(ctx, -w / 2 + 3, -l / 2 + 5, w, l, 9); ctx.fill();
  // ruote
  ctx.fillStyle = '#1a1a1a'; rr(ctx, -w / 2 - 2, -l * 0.36, 4, l * 0.2, 2); ctx.fill(); rr(ctx, w / 2 - 2, -l * 0.36, 4, l * 0.2, 2); ctx.fill(); rr(ctx, -w / 2 - 2, l * 0.16, 4, l * 0.2, 2); ctx.fill(); rr(ctx, w / 2 - 2, l * 0.16, 4, l * 0.2, 2); ctx.fill();
  ctx.fillStyle = '#f28c1e'; rr(ctx, -w / 2, -l / 2, w, l, 10); ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = '#5a2c05'; ctx.stroke();
  ctx.fillStyle = '#dff3ff'; rr(ctx, -w / 2 + 3, -l * 0.32, w - 6, l * 0.17, 3); ctx.fill(); // parabrezza
  ctx.fillStyle = '#ffd27a'; rr(ctx, -w / 2 + 3, -l * 0.14, w - 6, l * 0.36, 4); ctx.fill(); // abitacolo aperto? tetto
  ctx.fillStyle = '#e07a10'; rr(ctx, -w / 2 + 4, -l * 0.12, w - 8, l * 0.3, 4); ctx.fill();
  drawDriverTop(0, l * 0.02, s * 1.05, G.turd > 0.6);
  ctx.fillStyle = '#bfe6ff'; rr(ctx, -w / 2 + 3, l * 0.2, w - 6, l * 0.1, 3); ctx.fill();
  ctx.fillStyle = '#fff7c0'; rr(ctx, -w / 2 + 2, -l / 2, w * 0.22, 4, 1); ctx.fill(); rr(ctx, w / 2 - w * 0.22 - 2, -l / 2, w * 0.22, 4, 1); ctx.fill();
  ctx.fillStyle = '#c81e1e'; rr(ctx, -w / 2 + 2, l / 2 - 4, w * 0.2, 3, 1); ctx.fill(); rr(ctx, w / 2 - w * 0.2 - 2, l / 2 - 4, w * 0.2, 3, 1); ctx.fill();
  // gocce di sudore se la situazione è critica
  if (G.turd > 0.7) { ctx.fillStyle = '#7fd3ff'; const k = (G.time * 3) % 1; ell(ctx, w * 0.55, -l * 0.1 - k * 10, 2.5, 3.5); ctx.fill(); }
  ctx.restore();
}

// ---------------------------------------------------------------- scenery
function drawWorldBg(theme, scroll) {
  const left = L.roadX, right = L.roadX + L.roadW;
  if (theme === 'city') {
    ctx.fillStyle = '#b9b3a6'; ctx.fillRect(0, 0, W, H); // marciapiedi
    ctx.fillStyle = '#a9a396';
    for (let y = -40 + (scroll * L.ppm) % 40; y < H; y += 40) { ctx.fillRect(0, y, left, 2); ctx.fillRect(right, y, W - right, 2); }
    ctx.fillStyle = '#8f897c'; ctx.fillRect(left - 5, 0, 5, H); ctx.fillRect(right, 0, 5, H);
    // palazzi e alberi ai lati, scorrimento
    const step = 150, off = (scroll * L.ppm) % step;
    const rnd = mulberry32(7);
    for (let i = -1; i < H / step + 2; i++) {
      const y = i * step + off - step;
      const k = Math.floor((scroll * L.ppm - y) / step);
      const r1 = ((Math.sin(k * 12.9898) * 43758.5453) % 1 + 1) % 1, r2 = ((Math.sin(k * 78.233) * 12345.678) % 1 + 1) % 1;
      // sinistra: dietro il pannello del colon si vede poco
      if (r1 < 0.55) drawTree(right + (W - right) * 0.5, y + 40, 1);
      else { ctx.fillStyle = ['#d98b6a', '#e6c27a', '#c9d6a3'][Math.floor(r2 * 3)]; ctx.fillRect(right + 8, y, Math.max(10, W - right - 12), step * 0.7); ctx.fillStyle = '#ffffff66'; for (let wy = y + 8; wy < y + step * 0.65; wy += 18) ctx.fillRect(right + 14, wy, 8, 10); }
      if (r2 < 0.5) drawTree(left * 0.5, y + 90, 0.9); else { ctx.fillStyle = ['#c98f7a', '#d9c48a'][Math.floor(r1 * 2)]; ctx.fillRect(0, y + 30, Math.max(4, left - 10), step * 0.6); }
      if (r1 > 0.8) { // auto parcheggiate
        ctx.fillStyle = '#6b7f99'; rr(ctx, right + 6, y + 80, 14, 30, 4); ctx.fill();
      }
    }
    // strada
    ctx.fillStyle = '#4a4d55'; ctx.fillRect(left, 0, L.roadW, H);
  } else {
    // costa di notte: mare a destra, scogliera a sinistra
    const sea = ctx.createLinearGradient(right, 0, W, 0); sea.addColorStop(0, '#0d2340'); sea.addColorStop(1, '#07152b');
    ctx.fillStyle = '#1c1e26'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = sea; ctx.fillRect(right + 10, 0, W - right - 10, H);
    const step = 60, off = (scroll * L.ppm * 0.6) % step;
    ctx.strokeStyle = 'rgba(170,210,255,.25)'; ctx.lineWidth = 1.5;
    for (let y = -step + off; y < H; y += step) { ctx.beginPath(); ctx.moveTo(right + 18, y); ctx.quadraticCurveTo(right + 30, y + 6, right + 44, y); ctx.stroke(); }
    // riflesso della luna
    ctx.fillStyle = 'rgba(240,240,200,.18)'; ctx.fillRect(W - 26, 0, 10, H);
    // guard rail
    ctx.fillStyle = '#aeb6c4'; ctx.fillRect(right + 3, 0, 3, H);
    const po = (scroll * L.ppm) % 50; ctx.fillStyle = '#6d7484'; for (let y = -50 + po; y < H; y += 50) ctx.fillRect(right + 1, y, 7, 4);
    // scogliera a sinistra
    ctx.fillStyle = '#2a2724'; ctx.fillRect(0, 0, left - 2, H);
    const st2 = 120, o2 = (scroll * L.ppm) % st2;
    for (let i = -1; i < H / st2 + 2; i++) {
      const y = i * st2 + o2;
      const k = Math.floor((scroll * L.ppm - y) / st2);
      const r1 = ((Math.sin(k * 45.1) * 9999.1) % 1 + 1) % 1;
      ctx.fillStyle = '#3a3530'; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(left * 0.7, y + 20); ctx.lineTo(left * 0.5, y + 70); ctx.lineTo(0, y + 90); ctx.fill();
      if (r1 > 0.5) drawPalm(right + (W - right) * 0.45, y + 50);
      // lampione
      ctx.fillStyle = '#cfd3dc'; ctx.fillRect(left - 9, y + 30, 3, 14);
      const g = ctx.createRadialGradient(left - 7, y + 30, 2, left - 7, y + 30, 70); g.addColorStop(0, 'rgba(255,220,140,.45)'); g.addColorStop(1, 'rgba(255,220,140,0)');
      ctx.fillStyle = g; ell(ctx, left - 7, y + 30, 70, 70); ctx.fill();
    }
    ctx.fillStyle = '#262a36'; ctx.fillRect(left, 0, L.roadW, H);
  }
  // segnaletica corsie
  ctx.fillStyle = theme === 'city' ? '#f2f2f2' : '#d8d2b0';
  const dash = 4 * L.ppm, gap = 4 * L.ppm, per = dash + gap, o = (scroll * L.ppm) % per;
  for (let l = 1; l < DATA.lanes; l++) { const x = L.roadX + l * L.laneW; for (let y = -per + o; y < H; y += per) ctx.fillRect(x - 2, y, 4, dash); }
  ctx.fillStyle = theme === 'city' ? '#ffffff' : '#e8e0b8'; ctx.fillRect(L.roadX, 0, 3, H); ctx.fillRect(L.roadX + L.roadW - 3, 0, 3, H);
}
function drawTree(x, y, s) { ctx.fillStyle = 'rgba(0,0,0,.18)'; ell(ctx, x + 3, y + 4, 18 * s, 16 * s); ctx.fill(); ctx.fillStyle = '#3f8f3a'; ell(ctx, x, y, 18 * s, 17 * s); ctx.fill(); ctx.fillStyle = '#5cb04a'; ell(ctx, x - 4 * s, y - 4 * s, 10 * s, 9 * s); ctx.fill(); }
function drawPalm(x, y) { ctx.strokeStyle = '#5a4632'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x, y + 14); ctx.quadraticCurveTo(x + 3, y + 4, x, y - 4); ctx.stroke(); ctx.strokeStyle = '#1f4a33'; ctx.lineWidth = 3; for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + 0.3; ctx.beginPath(); ctx.moveTo(x, y - 4); ctx.quadraticCurveTo(x + Math.cos(a) * 10, y - 4 + Math.sin(a) * 10 - 3, x + Math.cos(a) * 18, y - 4 + Math.sin(a) * 14); ctx.stroke(); } }

function drawFinish() {
  const rel = G.length - G.dist;
  if (rel > 160 || rel < -20) return;
  const y = projY(rel), s = projS(rel);
  const h = 26 * s;
  const n = 10, cw = L.roadW / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) { ctx.fillStyle = (i + j) % 2 ? '#111' : '#fff'; ctx.fillRect(L.roadX + i * cw, y - h + j * h / 2, cw + 0.5, h / 2); }
  // striscione CASA
  ctx.fillStyle = '#c8281e'; rr(ctx, L.roadX, y - h - 24 * s, L.roadW, 22 * s, 4); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = '900 ' + Math.round(16 * s) + 'px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('🏠 CASA', L.roadX + L.roadW / 2, y - h - 13 * s);
}

// ---------------------------------------------------------------- colon (libro di scienze)
function colonGeom() {
  const x0 = L.colX, w = L.colW, top = L.colTop, bot = L.colBot;
  return { x0, w, top, bot, cx: x0 + w * 0.5 };
}
// percorso della cacca: da dentro il colon, giù nel retto, fino all'ano
function colonPoint(u, g) {
  // u 0..1 lungo il percorso; il tubo scende con una curva a S
  const y = lerp(g.top + 34, g.bot - 30, clamp(u, 0, 1.25));
  const x = g.cx + Math.sin(u * Math.PI * 2.2) * g.w * 0.13;
  return { x, y };
}
function drawColon(turd, t, exitAnim) {
  const g = colonGeom();
  ctx.save();
  // foglio da libro
  ctx.fillStyle = 'rgba(252,247,232,.94)'; rr(ctx, g.x0, g.top, g.w, g.bot - g.top, 12); ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = '#3b2f24'; ctx.stroke();
  ctx.fillStyle = '#3b2f24'; ctx.font = '800 10px Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('INTESTINO', g.cx, g.top + 11);
  // tubo
  const pts = []; for (let i = 0; i <= 40; i++) pts.push(colonPoint(i / 40, g));
  const tubeW = g.w * 0.46;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const stroke = (wd, col) => { ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.lineWidth = wd; ctx.strokeStyle = col; ctx.stroke(); };
  stroke(tubeW + 4, '#8d4a4a');
  stroke(tubeW, '#f2b8a8');
  stroke(tubeW * 0.62, '#f8d3c6');
  // haustrature (pieghe)
  ctx.strokeStyle = '#c98074'; ctx.lineWidth = 1.5;
  for (let i = 2; i < 30; i += 3) { const p = pts[i]; ctx.beginPath(); ctx.moveTo(p.x - tubeW * 0.5, p.y - 2); ctx.quadraticCurveTo(p.x, p.y + 3, p.x + tubeW * 0.5, p.y - 2); ctx.stroke(); }
  // retto: allargamento in basso
  const rp = colonPoint(0.86, g);
  ctx.fillStyle = '#f4c2b3'; ell(ctx, rp.x, rp.y, tubeW * 0.62, tubeW * 0.75); ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#8d4a4a'; ctx.stroke();
  ctx.fillStyle = '#f8d3c6'; ell(ctx, rp.x, rp.y, tubeW * 0.38, tubeW * 0.5); ctx.fill();
  // ano
  const ap = { x: colonPoint(1.0, g).x, y: g.bot - 22 };
  ctx.fillStyle = '#b5655a'; ell(ctx, ap.x, ap.y, tubeW * 0.34, 5); ctx.fill();
  ctx.fillStyle = '#6e3530'; ell(ctx, ap.x, ap.y, tubeW * 0.18, 2.5); ctx.fill();
  // etichette con linee
  ctx.font = 'italic 9px Georgia, serif'; ctx.fillStyle = '#3b2f24'; ctx.textAlign = 'left';
  const lab = (txt, p, side) => { const lx = side < 0 ? g.x0 + 3 : g.x0 + g.w - 3; ctx.textAlign = side < 0 ? 'left' : 'right'; ctx.strokeStyle = '#3b2f24'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(p.x + side * tubeW * 0.45, p.y); ctx.lineTo(lx + (side < 0 ? 2 : -2), p.y + 7); ctx.stroke(); ctx.fillText(txt, lx, p.y + 12); };
  lab('colon', colonPoint(0.2, g), -1);
  lab('retto', rp, 1);
  ctx.textAlign = 'center'; ctx.fillText('ano', ap.x, ap.y + 14);
  // cacca
  let u = turd;
  if (exitAnim != null) u = 1 + exitAnim * 0.28;
  const tp = colonPoint(Math.min(u, 1), g);
  let tx = tp.x, ty = tp.y;
  if (u > 1) ty = lerp(colonPoint(1, g).y, ap.y + 16, (u - 1) / 0.28);
  drawTurd(tx, ty, g.w / 80, t, turd);
  // indicatore di pericolo
  if (turd > 0.75 && Math.floor(t * 4) % 2 === 0) { ctx.fillStyle = '#d8201a'; ctx.font = '900 16px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('!', g.x0 + g.w - 10, g.top + 26); }
  ctx.restore();
}
function drawTurd(x, y, s, t, level) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  const wob = Math.sin(t * 5) * 0.6;
  ctx.fillStyle = '#6b3f1d';
  ell(ctx, 0, 7, 12, 5.5); ctx.fill();
  ell(ctx, wob * 0.5, 1.5, 9.5, 5.5); ctx.fill();
  ell(ctx, wob, -4, 7, 5); ctx.fill();
  ctx.beginPath(); ctx.moveTo(wob - 3, -7); ctx.quadraticCurveTo(wob + 2, -14, wob + 4, -8); ctx.quadraticCurveTo(wob + 1, -6, wob - 3, -7); ctx.fill();
  ctx.fillStyle = '#8a5528'; ell(ctx, -3, 6, 5, 2); ctx.fill();
  // faccina preoccupata
  ctx.fillStyle = '#fff'; ell(ctx, wob - 2.8, -4, 2.2, 2.4); ctx.fill(); ell(ctx, wob + 2.8, -4, 2.2, 2.4); ctx.fill();
  ctx.fillStyle = '#111'; ell(ctx, wob - 2.5, -3.6, 1.1, 1.2); ctx.fill(); ell(ctx, wob + 3.1, -3.6, 1.1, 1.2); ctx.fill();
  ctx.strokeStyle = '#2a1608'; ctx.lineWidth = 1; ctx.beginPath();
  if (level > 0.7) { ell(ctx, wob, 0.5, 1.8, 2.2); ctx.stroke(); } else { ctx.moveTo(wob - 2.5, 0.5); ctx.quadraticCurveTo(wob, -1, wob + 2.5, 0.5); ctx.stroke(); }
  ctx.restore();
}

// ---------------------------------------------------------------- draw frame
let lastT = 0, clock = 0;
function draw() {
  ctx.save();
  if (G.shake > 0) ctx.translate((Math.random() - 0.5) * 12 * G.shake * 2, (Math.random() - 0.5) * 12 * G.shake * 2);
  const inGame = ['play', 'pause', 'ending', 'lose'].includes(G.state);
  if (G.state === 'cutscene' || G.state === 'win') { drawCutscene(); ctx.restore(); return; }
  const theme = inGame ? LEVELS[G.level].world.theme : 'city';
  drawWorldBg(theme, inGame ? G.dist : clock * 10);
  if (inGame) {
    drawFinish();
    const list = G.objs.map(o => ({ o, rel: o.d - G.dist })).filter(e => e.rel > -25 && e.rel < 220);
    list.sort((a, b) => b.rel - a.rel);
    for (const { o, rel } of list) {
      if (o.type === 'capsule' && o.got) continue;
      const y = projY(rel), s = projS(rel), x = laneX(o.lane);
      if (o.type === 'capsule') drawCapsule(x, y, Math.max(0.45, s) * (L.laneW / 36), clock);
      else drawVehicle(o, x, y, s, theme);
    }
    // casa oltre il traguardo
    drawPlayer(G.px, L.playerY, 1);
    for (const p of G.parts) { ctx.globalAlpha = clamp(p.t / 0.6, 0, 1); ctx.fillStyle = p.col; ell(ctx, p.x, p.y, 4, 4); ctx.fill(); } ctx.globalAlpha = 1;
    // bolle
    for (const b of G.bubbles) {
      const a = clamp(b.t / 0.3, 0, 1); ctx.globalAlpha = a;
      ctx.font = '900 17px sans-serif'; const tw = ctx.measureText(b.text).width;
      const bx = clamp(G.px - tw / 2 - 10, L.roadX, W - tw - 24), by = L.playerY - CAR.l * L.ppm - 40;
      ctx.fillStyle = '#fff'; rr(ctx, bx, by, tw + 20, 28, 12); ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = b.color; ctx.stroke();
      ctx.fillStyle = b.color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(b.text, bx + tw / 2 + 10, by + 14);
      ctx.globalAlpha = 1;
    }
    let exitAnim = null;
    if (G.state === 'ending' || G.state === 'lose') exitAnim = clamp(G.endTimer / 1.6, 0, 1);
    drawColon(Math.min(G.turd, 1), clock, exitAnim);
    if (G.flash > 0) { ctx.fillStyle = 'rgba(255,40,30,' + (G.flash * 1.2) + ')'; ctx.fillRect(0, 0, W, H); }
    // HUD distanza
    const left = Math.max(0, G.length - G.dist);
    $('distFill').style.width = (100 * clamp(G.dist / G.length, 0, 1)) + '%';
    $('distTxt').textContent = 'Casa: ' + (left / 1000).toFixed(2).replace('.', ',') + ' km';
    if (G.time > 6 && G.state === 'play') $('ctrlHint').classList.add('hidden');
  } else {
    // sfondo menu: colon decorativo
    drawColon(0.35 + 0.05 * Math.sin(clock), clock, null);
  }
  ctx.restore();
}

// ---------------------------------------------------------------- cutscene drawing
function drawBathroomPerson(x, y, s, phase, t) {
  // phase: 'run' 0..1, 'sit', 'busy', 'sigh', 'smile'
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  const skin = '#f1c39a';
  // corpo (maglietta blu)
  ctx.fillStyle = '#2f6fd1'; rr(ctx, -26, -70, 52, 62, 16); ctx.fill();
  // testa
  let hy = -98; if (phase === 'sigh') hy += 3;
  ctx.fillStyle = skin; ell(ctx, 0, hy, 27, 28); ctx.fill();
  ctx.fillStyle = '#5a3418'; ell(ctx, -26, hy + 4, 5, 8); ctx.fill(); ell(ctx, 26, hy + 4, 5, 8); ctx.fill();
  // cappellino rosso
  ctx.fillStyle = '#d8322a'; ctx.beginPath(); ctx.arc(0, hy - 4, 27, Math.PI, 0); ctx.fill();
  ctx.fillStyle = '#a81f1a'; rr(ctx, -2, hy - 12, 36, 8, 4); ctx.fill();
  ctx.fillStyle = '#5a3418'; ell(ctx, -20, hy - 2, 7, 4); ctx.fill();
  // faccia
  ctx.lineWidth = 3; ctx.strokeStyle = '#2a1a10'; ctx.fillStyle = '#2a1a10';
  if (phase === 'busy') {
    // occhi strizzati per lo sforzo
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
  // braccia
  ctx.strokeStyle = skin; ctx.lineWidth = 9; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-24, -58); ctx.lineTo(-34, -22); ctx.moveTo(24, -58); ctx.lineTo(34, -22); ctx.stroke();
  ctx.restore();
}
function drawCutscene() {
  const c = G.cut, t = c ? c.t : 0, w2 = c && c.world2;
  // stanza
  ctx.fillStyle = w2 ? '#2f4a6b' : '#bfe3f2'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = w2 ? '#243a55' : '#a9d4e8'; for (let y = 0; y < H * 0.62; y += 28) for (let x = (y / 28) % 2 ? 14 : 0; x < W; x += 28) ctx.fillRect(x, y, 13, 13);
  ctx.fillStyle = w2 ? '#6b5a4a' : '#e8d9bf'; ctx.fillRect(0, H * 0.62, W, H * 0.38);
  ctx.strokeStyle = 'rgba(0,0,0,.12)'; ctx.lineWidth = 2; for (let x = 0; x < W; x += 50) { ctx.beginPath(); ctx.moveTo(x, H * 0.62); ctx.lineTo(x - 30, H); ctx.stroke(); }
  // finestra
  const wx = W * 0.66, wy = H * 0.1, ww = W * 0.26, wh = H * 0.2;
  ctx.fillStyle = '#fff'; rr(ctx, wx - 5, wy - 5, ww + 10, wh + 10, 4); ctx.fill();
  if (w2) { ctx.fillStyle = '#0c1c3a'; ctx.fillRect(wx, wy, ww, wh); ctx.fillStyle = '#f4f0c8'; ell(ctx, wx + ww * 0.7, wy + wh * 0.3, 9, 9); ctx.fill(); ctx.fillStyle = '#12305a'; ctx.fillRect(wx, wy + wh * 0.65, ww, wh * 0.35); }
  else { ctx.fillStyle = '#8fd0f5'; ctx.fillRect(wx, wy, ww, wh); ctx.fillStyle = '#fff'; ell(ctx, wx + ww * 0.35, wy + wh * 0.4, 14, 7); ctx.fill(); ctx.fillStyle = '#7cc36a'; ctx.fillRect(wx, wy + wh * 0.75, ww, wh * 0.25); }
  ctx.fillStyle = '#fff'; ctx.fillRect(wx + ww / 2 - 2, wy, 4, wh); ctx.fillRect(wx, wy + wh / 2 - 2, ww, 4);
  // lavandino
  ctx.fillStyle = '#f7f7f7'; rr(ctx, W * 0.05, H * 0.42, W * 0.2, H * 0.05, 6); ctx.fill(); ctx.fillRect(W * 0.12, H * 0.47, W * 0.06, H * 0.12);
  // carta igienica
  ctx.fillStyle = '#fff'; rr(ctx, W * 0.8, H * 0.45, 26, 30, 6); ctx.fill();

  const cx = W * 0.5, floor = H * 0.8;
  // water: cassetta dietro
  ctx.fillStyle = '#f4f4f4'; rr(ctx, cx - 40, floor - 150, 80, 70, 8); ctx.fill(); ctx.strokeStyle = '#9aa'; ctx.lineWidth = 2; ctx.stroke();
  // personaggio che entra e si siede
  const runP = clamp(t / 1.0, 0, 1);
  const px = lerp(-60, cx, runP);
  const sit = clamp((t - 1.0) / 0.45, 0, 1);
  let phase = 'run';
  if (t >= 1.45 && t < 3.2) phase = 'busy'; else if (t >= 3.2 && t < 4.2) phase = 'sigh'; else if (t >= 4.2) phase = 'smile'; else if (t >= 1.0) phase = 'sit';
  const bob = runP < 1 ? Math.abs(Math.sin(t * 14)) * 6 : (phase === 'busy' ? Math.sin(t * 18) * 1.5 : 0);
  const py = floor - 62 + sit * 22 - bob;
  // gambe
  ctx.save();
  if (runP < 1) { ctx.strokeStyle = '#34405a'; ctx.lineWidth = 11; ctx.lineCap = 'round'; const sw = Math.sin(t * 14) * 12; ctx.beginPath(); ctx.moveTo(px - 8, py - 12); ctx.lineTo(px - 8 + sw, floor); ctx.moveTo(px + 8, py - 12); ctx.lineTo(px + 8 - sw, floor); ctx.stroke(); }
  drawBathroomPerson(px, py, 1, phase, t);
  if (sit >= 1) {
    // pantaloni calati alle caviglie (comico, niente di esplicito)
    ctx.fillStyle = '#34405a'; rr(ctx, cx - 22, floor - 22, 44, 16, 5); ctx.fill();
    ctx.fillStyle = '#f1c39a'; rr(ctx, cx - 20, floor - 40, 12, 20, 5); ctx.fill(); rr(ctx, cx + 8, floor - 40, 12, 20, 5); ctx.fill();
    ctx.fillStyle = '#3a2a20'; rr(ctx, cx - 24, floor - 8, 18, 8, 3); ctx.fill(); rr(ctx, cx + 6, floor - 8, 18, 8, 3); ctx.fill();
  }
  ctx.restore();
  // tazza davanti (copre il bacino: seduto, niente di esplicito)
  ctx.fillStyle = '#fbfbfb'; rr(ctx, cx - 48, floor - 62, 96, 34, 16); ctx.fill(); ctx.strokeStyle = '#9aa'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#e6e6e6'; rr(ctx, cx - 34, floor - 34, 68, 40, 10); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#d8d8d8'; ell(ctx, cx, floor + 6, 40, 7); ctx.fill();
  // coperchio alzato
  ctx.fillStyle = '#f4f4f4'; rr(ctx, cx + 44, floor - 130, 12, 72, 6); ctx.fill(); ctx.stroke();

  // effetti comici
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
    ctx.fillText('Ahhh...', cx + 70 + k * 20, py0(py) - 120 - k * 20); ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(120,170,220,.8)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(cx + 20, py - 90); ctx.quadraticCurveTo(cx + 40, py - 100 - k * 10, cx + 60 + k * 10, py - 92); ctx.stroke();
  }
  if (t > 4.2) {
    ctx.fillStyle = '#ffd23f'; const k = (t * 3) % 1;
    for (let i = 0; i < 5; i++) { const a = i * 1.3 + t; const sx = cx + Math.cos(a) * (60 + i * 6), sy = py - 110 + Math.sin(a * 1.3) * 30; star(sx, sy, 6 + 3 * Math.sin(t * 6 + i)); }
  }
  if (c && c.lastWorld && t > 4.4) { ctx.font = '900 22px sans-serif'; ctx.fillStyle = '#c8281e'; ctx.fillText('Mondo completato!', W / 2, H * 0.06 + 10); }
}
function py0(v) { return v; }
function star(x, y, r) { ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr2 = i % 2 ? r * 0.45 : r; ctx.lineTo(x + Math.cos(a) * rr2, y + Math.sin(a) * rr2); } ctx.closePath(); ctx.fill(); }

// ---------------------------------------------------------------- menu art
function drawMenuArt() {
  const mc = $('menuArt'); if (!mc) return; const m = mc.getContext('2d');
  m.clearRect(0, 0, 300, 150);
  m.fillStyle = '#4a4d55'; m.fillRect(90, 0, 120, 150);
  m.strokeStyle = '#fff'; m.setLineDash([12, 10]); m.lineWidth = 3; m.beginPath(); m.moveTo(150, 0); m.lineTo(150, 150); m.stroke(); m.setLineDash([]);
  // macchinina arancione
  m.save(); m.translate(125, 95); m.rotate(-0.15);
  m.fillStyle = '#f28c1e'; rr(m, -16, -34, 32, 68, 9); m.fill(); m.strokeStyle = '#5a2c05'; m.lineWidth = 2; m.stroke();
  m.fillStyle = '#dff3ff'; rr(m, -12, -22, 24, 11, 3); m.fill();
  m.fillStyle = '#e07a10'; rr(m, -12, -8, 24, 20, 4); m.fill();
  m.fillStyle = '#d8322a'; m.beginPath(); m.arc(0, 0, 8, Math.PI, 0); m.fill(); m.fillStyle = '#f1c39a'; m.beginPath(); m.arc(0, 3, 7, 0, Math.PI); m.fill();
  m.restore();
  // capsula
  m.save(); m.translate(180, 40); m.rotate(-0.6); m.fillStyle = '#f7f3e6'; rr(m, -13, -6, 13, 12, 6); m.fill(); m.fillStyle = '#2faa55'; rr(m, 0, -6, 13, 12, 6); m.fill(); m.restore();
  // vignetta fumetto
  m.fillStyle = '#fff'; rr(m, 215, 80, 80, 34, 12); m.fill(); m.fillStyle = '#c8281e'; m.font = '900 13px sans-serif'; m.textAlign = 'center'; m.fillText('Devo fare!', 255, 101);
}

// ---------------------------------------------------------------- loop
function frame(ts) {
  const dt = Math.min(0.05, lastT ? (ts - lastT) / 1000 : 0.016); lastT = ts; clock += dt;
  try {
    if (G.state === 'play' && !G.sim) update(dt);
    else if (G.state === 'ending' && !G.sim) {
      G.endTimer += dt;
      // la macchina rallenta e si ferma
      for (const b of G.bubbles) b.t -= dt;
      if (G.endTimer > 3.2) {
        setState('lose');
        const lv = LEVELS[G.level];
        $('loseStat').textContent = lv.world.name.split(' · ')[1] + ' · ' + lv.label + ' ' + lv.name + '\nPercorso fatto: ' + Math.round(100 * clamp(G.dist / G.length, 0, 1)) + '% · Urti: ' + G.hits + ' · Capsule: ' + G.caps;
        A.engineStop();
      }
    } else if (G.state === 'cutscene' && !G.sim) updateCut(dt);
    draw();
  } catch (e) { console.error(e); window.__lastError = String(e && e.stack || e); }
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------- UI events
function onPlayTap() {
  A.init(); A.click();
  requestTiltIfNeeded();
  startLevel(firstUnfinished());
}
$('playBtn').addEventListener('click', onPlayTap);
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
$('recalBtn').addEventListener('click', () => { calibrate(); bubble('Centrato!', '#2f6fd1', 0.8); });
$('loseRetry').addEventListener('click', () => { A.init(); startLevel(G.level); });
$('loseLevels').addEventListener('click', () => setState('levels'));
$('winRetry').addEventListener('click', () => { A.init(); startLevel(G.level); });
$('winLevels').addEventListener('click', () => setState('levels'));
$('nextBtn').addEventListener('click', () => { A.init(); startLevel(Math.min(N - 1, G.level + 1)); });
function refreshSettings() {
  document.querySelectorAll('#segCtrl button').forEach(b => b.classList.toggle('on', b.dataset.v === settings.ctrl));
  document.querySelectorAll('#segInv button').forEach(b => b.classList.toggle('on', +b.dataset.v === (settings.invert ? 1 : 0)));
  $('sens').value = settings.sens; $('sensV').textContent = Math.round(settings.sens * 100) + '%';
}
document.querySelectorAll('#segCtrl button').forEach(b => b.addEventListener('click', () => { settings.ctrl = b.dataset.v; persistSettings(); refreshSettings(); }));
document.querySelectorAll('#segInv button').forEach(b => b.addEventListener('click', () => { settings.invert = +b.dataset.v; persistSettings(); refreshSettings(); }));
$('sens').addEventListener('input', e => { settings.sens = +e.target.value; persistSettings(); refreshSettings(); });

document.addEventListener('visibilitychange', () => { if (document.hidden) { if (G.state === 'play') pauseGame('Il gioco si è messo in pausa.'); if (A.ctx && A.ctx.state === 'running') A.ctx.suspend().catch(() => {}); } else if (A.ctx && A.ctx.state === 'suspended' && !settings.mute) A.ctx.resume().catch(() => {}); });
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 200));

// ---------------------------------------------------------------- boot
try {
  // safe area letta con un elemento di prova
  const probe = document.createElement('div'); probe.style.cssText = 'position:absolute;top:0;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom);visibility:hidden'; document.body.appendChild(probe);
  const pcs = getComputedStyle(probe); safeTop = parseFloat(pcs.paddingTop) || 0; safeBot = parseFloat(pcs.paddingBottom) || 0; probe.remove();
} catch (e) {}
setMute(settings.mute);
resize();
setState('menu');
$('ver').textContent = 'v. ' + (window.APP_VERSION || '');
requestAnimationFrame(frame);
window.__gameReady = true;

// API per i test automatici
window.DSY = {
  G, L, LEVELS, tilt, settings,
  startLevel, setState, controlMode,
  save: () => save,
  setSim(v) { G.sim = !!v; },
  step(dt) {
    if (G.state === 'play') update(dt);
    else if (G.state === 'ending') { G.endTimer += dt; if (G.endTimer > 3.2) { setState('lose'); A.engineStop(); } }
    else if (G.state === 'cutscene') updateCut(dt);
  },
  snapshot() { return { state: G.state, level: G.level, dist: G.dist, length: G.length, time: G.time, turd: G.turd, hits: G.hits, caps: G.caps, riskyTotal: G.capsRiskyTotal, riskyGot: G.capsRiskyGot, px: G.px, lostBy: G.lostBy, cutT: G.cut ? G.cut.t : null, unlocked: save.unlocked, done: save.done.slice(), seed: G.seed }; },
  objs() { return G.objs.map(o => ({ type: o.type, lane: o.lane, rel: o.d - G.dist, d: o.d, v: o.v, l: o.l, w: o.w, risky: !!o.risky, got: !!o.got, hit: !!o.hit, guard: o.guard ? { rel: o.guard.d - G.dist, lane: o.guard.lane, l: o.guard.l } : null })); },
  laneX,
  setTurd(v) { G.turd = v; },
  botTo(x) { G.botX = x; },
  skipCutscene
};
})();
