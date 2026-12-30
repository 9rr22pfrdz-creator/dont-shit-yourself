// ======================= SIMULAZIONE (logica di gioco, indipendente dalla grafica) =======================
export function createSim(DATA) {
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const LEVELS = [];
  DATA.worlds.forEach((w, wi) => w.levels.forEach((l, li) => LEVELS.push(Object.assign({}, l, { wi, li, idx: LEVELS.length, world: w, label: (wi + 1) + '-' + (li + 1) }))));
  const LW = DATA.laneWidth || 3.4;
  const laneX = (l) => (l - (DATA.lanes - 1) / 2) * LW;
  const CAR = { w: 1.85, l: 4.1 };
  const DIMS = {
    car: { w: 1.8, l: 4.2 }, taxi: { w: 1.8, l: 4.3 }, van: { w: 2.0, l: 5.2 }, truck: { w: 2.4, l: 8.8 }, bus: { w: 2.45, l: 9.8 },
    camper: { w: 2.25, l: 6.8 }, scooter: { w: 0.9, l: 2.2 }, pickup: { w: 2.0, l: 5.0 }, works: { w: 2.4, l: 1.6 }, rock: { w: 2.0, l: 1.8 }, oil: { w: 2.2, l: 3.2 }, capsule: { w: 1.2, l: 1.2 }
  };
  const G = {
    state: 'menu', level: 0, seed: 1, rng: Math.random,
    dist: 0, length: 1000, time: 0, turd: 0.12, hits: 0, caps: 0, capsRiskyTotal: 0, capsRiskyGot: 0,
    px: 0, pvx: 0, objs: [], nextRowD: 0, pathLane: 1, inv: 0, shake: 0, stumble: 0, slip: 0, slipDir: 1,
    events: [], score: 0, combo: 0, comboT: 0, nearMisses: 0, hitstop: 0, lastHitRecent: 0,
    endTimer: 0, endKind: null, lostBy: null, steer: 0, botX: null, sim: false, squeeze: 0, pushBack: 0, annoyed: 0,
    cut: null, brakeFlash: 0
  };
  function emit(type, data) { G.events.push(Object.assign({ type }, data || {})); }

  function startLevel(idx, seed) {
    idx = clamp(idx | 0, 0, LEVELS.length - 1);
    const lv = LEVELS[idx];
    G.level = idx; G.seed = seed || ((Math.random() * 1e9) | 0); G.rng = mulberry32(G.seed);
    G.dist = 0; G.time = 0; G.length = DATA.speed * lv.seconds; G.turd = DATA.startTurd;
    G.hits = 0; G.caps = 0; G.capsRiskyTotal = 0; G.capsRiskyGot = 0;
    G.px = 0; G.pvx = 0; G.inv = 0; G.shake = 0; G.stumble = 0; G.slip = 0; G.events = [];
    G.score = 0; G.combo = 0; G.comboT = 0; G.nearMisses = 0; G.hitstop = 0; G.lastHitRecent = 0;
    G.objs = []; G.pathLane = 1 + (G.rng() < 0.5 ? 0 : 1); G.nextRowD = 120; G.endTimer = 0; G.endKind = null; G.lostBy = null;
    G.squeeze = 0; G.pushBack = 0; G.annoyed = 0; G.capNextD = 0; G.botX = null;
    generateUpTo(G.length + 250);
  }

  function pickWeighted(w) { let tot = 0; for (const k in w) tot += w[k]; let r = G.rng() * tot; for (const k in w) { r -= w[k]; if (r <= 0) return k; } return 'one'; }
  function trafficType(theme) {
    const r = G.rng();
    if (theme === 'city') return r < 0.55 ? 'car' : r < 0.68 ? 'taxi' : r < 0.86 ? 'van' : 'truck';
    return r < 0.4 ? 'car' : r < 0.55 ? 'scooter' : r < 0.72 ? 'pickup' : r < 0.86 ? 'camper' : 'bus';
  }
  function generateUpTo(limit) {
    const lv = LEVELS[G.level], theme = lv.world.theme;
    let nextCapD = G.capNextD ? G.capNextD : 170;
    while (G.nextRowD < Math.min(limit, G.length - 45)) {
      const d = G.nextRowD;
      if (G.rng() < 0.45) { const dir = G.rng() < 0.5 ? -1 : 1; G.pathLane = clamp(G.pathLane + dir, 0, DATA.lanes - 1); }
      const kind = pickWeighted(lv.weights);
      const lanes = [0, 1, 2, 3].filter(l => l !== G.pathLane);
      for (let i = lanes.length - 1; i > 0; i--) { const j = (G.rng() * (i + 1)) | 0;[lanes[i], lanes[j]] = [lanes[j], lanes[i]]; }
      const count = kind === 'one' ? 1 : kind === 'two' ? 2 : kind === 'three' ? 3 : 1;
      const occ = lanes.slice(0, count);
      const rowObjs = [];
      for (const l of occ) {
        let type;
        if (kind === 'truck') type = theme === 'city' ? 'truck' : (G.rng() < 0.5 ? 'bus' : 'camper');
        else if (kind === 'works') type = theme === 'city' ? 'works' : (G.rng() < 0.5 ? 'works' : 'rock');
        else if (kind === 'oil') type = 'oil';
        else type = trafficType(theme);
        const stat = type === 'works' || type === 'rock' || type === 'oil';
        const o = { id: G.objs.length, type, lane: l, d, v: stat ? 0 : DATA.trafficSpeed * (0.85 + G.rng() * 0.3), w: DIMS[type].w, l: DIMS[type].l, color: (G.rng() * 1000) | 0, hit: false, passed: false, near: false, brake: 0 };
        G.objs.push(o); rowObjs.push(o);
      }
      if (d >= nextCapD) {
        const risky = G.rng() < lv.risky;
        const vehicles = rowObjs.filter(o => o.v > 0);
        if (risky && vehicles.length) {
          const v = vehicles[(G.rng() * vehicles.length) | 0];
          const GAP = 14;
          const capD = (d + v.l / 2 + GAP) / (1 - v.v / DATA.speed);
          G.objs.push({ id: G.objs.length, type: 'capsule', lane: v.lane, d: capD, v: 0, w: 1.2, l: 1.2, risky: true, guard: v, got: false });
          G.capsRiskyTotal++;
        } else {
          const open = [0, 1, 2, 3].filter(l => !occ.includes(l));
          const l = open[(G.rng() * open.length) | 0];
          G.objs.push({ id: G.objs.length, type: 'capsule', lane: l, d: d + lv.rowGap * 0.5, v: 0, w: 1.2, l: 1.2, risky: false, got: false });
        }
        nextCapD = d + lv.capsuleEvery * (0.85 + G.rng() * 0.3);
      }
      G.nextRowD += lv.rowGap * (0.85 + G.rng() * 0.3);
    }
    G.capNextD = nextCapD;
  }

  // input: steer in [-1,1] oppure targetX (dito / bot) in metri
  function update(dt, input) {
    if (G.state !== 'play') return;
    if (G.hitstop > 0) { G.hitstop -= dt; dt *= 0.08; }
    const lv = LEVELS[G.level];
    G.time += dt;
    G.dist += DATA.speed * dt;
    G.score += dt * 10;

    let steer = input.steer || 0;
    if (input.targetX != null) { const dx = input.targetX - G.px; steer = Math.abs(dx) < 0.12 ? 0 : clamp(dx / (LW * 0.5), -1, 1); }
    if (G.stumble > 0) G.stumble -= dt;
    if (G.slip > 0) { G.slip -= dt; steer = steer * 0.3 + G.slipDir * 0.7; }
    const maxLat = LW * 3.4;
    const target = steer * maxLat * (G.stumble > 0 ? 0.45 : 1);
    G.pvx += (target - G.pvx) * Math.min(1, dt * 14);
    G.px += G.pvx * dt;
    G.steer += (steer - G.steer) * Math.min(1, dt * 10);
    const lim = LW * (DATA.lanes / 2) - 0.95;
    if (G.px < -lim) { G.px = -lim; G.pvx = 0; } if (G.px > lim) { G.px = lim; G.pvx = 0; }

    for (const o of G.objs) {
      o.d += o.v * dt;
      const rel = o.d - G.dist;
      if (rel < -30 || rel > 400) continue;
      const ox = laneX(o.lane);
      if (o.type === 'capsule') {
        if (!o.got && Math.abs(rel) < 2.6 && Math.abs(ox - G.px) < LW * 0.44) {
          o.got = true; G.caps++; if (o.risky) G.capsRiskyGot++;
          G.turd = Math.max(0.02, G.turd - lv.capsulePull);
          G.score += 150; G.pushBack = 1; G.annoyed = 1.4;
          emit('capsule', { x: ox, risky: o.risky });
        }
        continue;
      }
      const halfL = (o.l + CAR.l) / 2 * (o.type === 'oil' ? 0.8 : 0.86);
      const lat = Math.abs(ox - G.px);
      const hitLat = (o.w + CAR.w) / 2 * 0.86;
      if (Math.abs(rel) < halfL && !o.hit) {
        if (lat < hitLat) {
          if (o.type === 'oil') { o.hit = true; G.slip = 0.8; G.slipDir = ox > G.px ? -1 : 1; emit('slip'); }
          else if (G.inv <= 0) onHit(o);
        }
      }
      // sorpasso ravvicinato: solo punteggio
      if (!o.passed && o.type !== 'oil' && rel < -(o.l + CAR.l) / 2 + 0.5) {
        o.passed = true;
        if (!o.hit && lat < hitLat + 1.25 && lat >= hitLat) {
          G.nearMisses++; G.combo = G.comboT > 0 ? G.combo + 1 : 1; G.comboT = 3.0;
          const pts = 50 * G.combo; G.score += pts;
          emit('nearmiss', { combo: G.combo, pts, x: ox });
          if (o.v > 0 && G.rng() < 0.6) emit('honk');
        }
      }
      // il traffico frena se il giocatore gli arriva addosso
      if (o.v > 0) o.brake = (rel > 0 && rel < 14 && lat < 1.6) ? 1 : Math.max(0, o.brake - dt * 2);
    }
    if (G.inv > 0) G.inv -= dt;
    if (G.shake > 0) G.shake -= dt;
    if (G.comboT > 0) { G.comboT -= dt; if (G.comboT <= 0) G.combo = 0; }
    if (G.squeeze > 0) G.squeeze -= dt;
    if (G.pushBack > 0) G.pushBack -= dt;
    if (G.annoyed > 0) G.annoyed -= dt;
    if (G.lastHitRecent > 0) G.lastHitRecent -= dt;

    G.turd += lv.turdRate * dt;
    if (G.turd >= 1) { lose(G.lastHitRecent > 0 ? 'hit' : 'time'); return; }
    if (G.dist >= G.length) { G.state = 'won'; emit('win'); return; }
  }
  function onHit(o) {
    const lv = LEVELS[G.level];
    o.hit = true; G.hits++; G.inv = 1.4; G.shake = 0.5; G.stumble = 0.5; G.lastHitRecent = 1.0; G.hitstop = 0.12; G.squeeze = 0.8;
    G.turd += lv.hitPush; G.combo = 0; G.comboT = 0;
    const dir = laneX(o.lane) > G.px ? -1 : 1; G.pvx = dir * LW * 0.9;
    emit('hit', { x: G.px, type: o.type });
  }
  function lose(by) { G.state = 'ending'; G.endKind = 'lose'; G.endTimer = 0; G.lostBy = by; emit('lose', { by }); }

  return { G, LEVELS, LW, laneX, CAR, DIMS, startLevel, update, generateUpTo };
}
