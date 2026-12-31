// ======================= SIMULAZIONE (logica di gioco, indipendente dalla grafica) =======================
export function createSim(DATA) {
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const lerp = (a, b, t) => a + (b - a) * t;
  function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const LEVELS = [];
  DATA.worlds.forEach((w, wi) => w.levels.forEach((l, li) => LEVELS.push(Object.assign({}, l, { wi, li, idx: LEVELS.length, world: w, label: (wi + 1) + '-' + (li + 1) }))));
  const LW = DATA.laneWidth || 2.65;
  const laneX = (l) => (l - (DATA.lanes - 1) / 2) * LW;
  const CAR = { w: 1.90, l: 4.1 };
  const DIMS = {
    car: { w: 1.92, l: 4.2 }, taxi: { w: 1.92, l: 4.3 }, van: { w: 2.08, l: 5.2 }, truck: { w: 2.38, l: 8.8 }, bus: { w: 2.42, l: 9.8 },
    camper: { w: 2.18, l: 6.8 }, scooter: { w: 1.05, l: 2.2 }, pickup: { w: 2.02, l: 5.0 }, works: { w: 2.32, l: 1.6 }, rock: { w: 2.05, l: 1.8 }, oil: { w: 2.15, l: 3.2 }, capsule: { w: 1.25, l: 1.25 }
  };
  const G = {
    state: 'menu', level: 0, seed: 1, rng: Math.random,
    dist: 0, length: 1000, time: 0, turd: 0.14, hits: 0, caps: 0, capsRiskyTotal: 0, capsRiskyGot: 0,
    px: 0, pvx: 0, objs: [], nextRowD: 0, pathLane: 1, inv: 0, shake: 0, kick: 0, stumble: 0, slip: 0, slipDir: 1,
    events: [], score: 0, combo: 0, comboT: 0, nearMisses: 0, hitstop: 0, dip: -1, speedK: 1, flash: 0, lastHitRecent: 0,
    endTimer: 0, endKind: null, lostBy: null, steer: 0, botX: null, sim: false, squeeze: 0, pushBack: 0, annoyed: 0,
    cut: null, brakeFlash: 0, fart78: false, fart90: false, peeking: false, peek: 0, peekFart: false, riskyStreak: 0
  };
  function emit(type, data) { G.events.push(Object.assign({}, data || {}, { type })); }

  function startLevel(idx, seed) {
    idx = clamp(idx | 0, 0, LEVELS.length - 1);
    const lv = LEVELS[idx];
    G.level = idx; G.seed = seed || ((Math.random() * 1e9) | 0); G.rng = mulberry32(G.seed);
    G.dist = 0; G.time = 0; G.length = DATA.speed * lv.seconds; G.turd = DATA.startTurd;
    G.hits = 0; G.caps = 0; G.capsRiskyTotal = 0; G.capsRiskyGot = 0;
    G.px = 0; G.pvx = 0; G.inv = 0; G.shake = 0; G.kick = 0; G.stumble = 0; G.slip = 0; G.events = [];
    G.score = 0; G.combo = 0; G.comboT = 0; G.nearMisses = 0; G.hitstop = 0; G.dip = -1; G.speedK = 1; G.flash = 0; G.lastHitRecent = 0;
    G.objs = []; G.pathLane = 1 + (G.rng() < 0.5 ? 0 : 1); G.nextRowD = 76; // prima fila vicina: il traffico arriva entro ~2 s
    G.endTimer = 0; G.endKind = null; G.lostBy = null;
    G.squeeze = 0; G.pushBack = 0; G.annoyed = 0; G.capNextD = 0; G.botX = null;
    G.fart78 = false; G.fart90 = false; G.peeking = false; G.peek = 0; G.peekFart = false; G.riskyStreak = 0;
    generateUpTo(G.dist + 380);
  }

  function pickWeighted(w) { let tot = 0; for (const k in w) tot += w[k]; let r = G.rng() * tot; for (const k in w) { r -= w[k]; if (r <= 0) return k; } return 'two'; }
  function trafficType(theme) {
    const r = G.rng();
    if (theme === 'city') return r < 0.46 ? 'car' : r < 0.60 ? 'taxi' : r < 0.76 ? 'van' : r < 0.88 ? 'scooter' : 'truck';
    return r < 0.34 ? 'car' : r < 0.50 ? 'scooter' : r < 0.68 ? 'pickup' : r < 0.84 ? 'camper' : 'bus';
  }

  function generateUpTo(limit) {
    const lv = LEVELS[G.level], theme = lv.world.theme;
    const threatRate = lv.threatRate || 0.2;
    let nextCapD = G.capNextD ? G.capNextD : 155;
    while (G.nextRowD < Math.min(limit, G.length - 45)) {
      const encD = G.nextRowD;
      // Percorso sempre passabile: si sposta di al massimo 1 corsia alla volta
      if (G.rng() < 0.55) {
        const dir = G.rng() < 0.5 ? -1 : 1;
        G.pathLane = clamp(G.pathLane + dir, 0, DATA.lanes - 1);
      }
      const kind = pickWeighted(lv.weights);
      const lanes = [0, 1, 2, 3].filter(l => l !== G.pathLane);
      for (let i = lanes.length - 1; i > 0; i--) { const j = (G.rng() * (i + 1)) | 0; [lanes[i], lanes[j]] = [lanes[j], lanes[i]]; }
      const count = kind === 'one' ? 1 : kind === 'two' ? 2 : kind === 'three' ? 3 : kind === 'truck' ? (G.rng() < 0.55 ? 2 : 1) : 1;
      const occ = lanes.slice(0, count);
      const rowObjs = [];

      for (let oi = 0; oi < occ.length; oi++) {
        const l = occ[oi];
        let type;
        if (kind === 'truck') type = theme === 'city' ? (oi === 0 || G.rng() < 0.65 ? 'truck' : 'van') : (G.rng() < 0.55 ? 'bus' : 'camper');
        else if (kind === 'works') type = theme === 'city' ? 'works' : (G.rng() < 0.5 ? 'works' : 'rock');
        else if (kind === 'oil') type = 'oil';
        else type = trafficType(theme);
        const stat = type === 'works' || type === 'rock' || type === 'oil';
        const baseV = stat ? 0 : DATA.trafficSpeed * (0.95 + G.rng() * 0.10);
        const vehEncD = encD + (kind === 'truck' && oi === 1 ? 4 : (G.rng() - 0.5) * 2.2);
        const tEnc = Math.max(0, (vehEncD - G.dist) / DATA.speed);
        const o = {
          id: G.objs.length, type, lane: l, fromLane: l, toLane: l,
          d: vehEncD - baseV * tEnc, encD: vehEncD,
          v: baseV, baseV, w: DIMS[type].w, l: DIMS[type].l,
          color: (G.rng() * 1000) | 0, hit: false, passed: false, near: false,
          brake: 0, signal: 0, threat: null, threatDone: false, changeT: 0,
          weaveAmp: 0, weavePhase: G.rng() * Math.PI * 2, lean: 0
        };
        // Minacce dinamiche telegrafate (mai invadono pathLane!)
        if (!stat && G.rng() < threatRate) {
          if (type === 'scooter') {
            o.threat = 'weave';
            o.weaveAmp = 0.28; // ondeggia visibilmente nella sua corsia
          } else if (o.type === 'car' || o.type === 'taxi' || o.type === 'van' || o.type === 'pickup') {
            // Controlla se una corsia adiacente è libera e NON è pathLane
            const adj = [l - 1, l + 1].filter(nl => nl >= 0 && nl < DATA.lanes && nl !== G.pathLane && !occ.includes(nl));
            if (adj.length && G.rng() < 0.52) {
              o.threat = 'change';
              o.toLane = adj[(G.rng() * adj.length) | 0];
              o.signal = o.toLane > l ? 1 : -1;
            } else {
              o.threat = 'brake';
            }
          }
        }
        G.objs.push(o); rowObjs.push(o);
      }

      if (encD >= nextCapD) {
        const risky = G.riskyStreak < 2 && G.rng() < lv.risky;
        const vehicles = rowObjs.filter(o => o.v > 0 && o.threat !== 'change');
        if (risky && vehicles.length) {
          const v = vehicles[(G.rng() * vehicles.length) | 0];
          const GAP = 16;
          const capD = v.encD + v.l / 2 + GAP;
          G.objs.push({ id: G.objs.length, type: 'capsule', lane: v.lane, d: capD, v: 0, w: 1.25, l: 1.25, risky: true, guard: v, got: false });
          G.capsRiskyTotal++; G.riskyStreak++;
        } else {
          const open = [0, 1, 2, 3].filter(l => !occ.includes(l));
          const l = open[(G.rng() * open.length) | 0];
          G.objs.push({ id: G.objs.length, type: 'capsule', lane: l, d: encD + lv.rowGap * 0.5, v: 0, w: 1.25, l: 1.25, risky: false, got: false }); G.riskyStreak = 0;
        }
        nextCapD = encD + lv.capsuleEvery * (0.85 + G.rng() * 0.3);
      }
      const relFactor = 1 / (1 - DATA.trafficSpeed / DATA.speed);
      G.nextRowD += lv.rowGap * relFactor * (0.88 + G.rng() * 0.24);
    }
    G.capNextD = nextCapD;
  }

  function update(dt, input) {
    if (G.state !== 'play') return;
    // Solo un urto vero rallenta l'auto: calo reale di velocità, poi ritorno esatto alla velocità fissa.
    // I "per un pelo" non toccano mai il tempo né la velocità.
    if (G.dip >= 0) {
      G.dip += dt;
      const T = 0.66, DOWN = 0.16, HOLD = 0.24, LOW = 0.42;
      if (G.dip >= T) { G.dip = -1; G.speedK = 1; }
      else if (G.dip < DOWN) { const u = G.dip / DOWN; G.speedK = 1 - (1 - LOW) * (u * u * (3 - 2 * u)); }
      else if (G.dip < HOLD) G.speedK = LOW;
      else { const u = (G.dip - HOLD) / (T - HOLD); G.speedK = LOW + (1 - LOW) * (u * u * (3 - 2 * u)); }
    } else G.speedK = 1;
    if (G.flash > 0) G.flash = Math.max(0, G.flash - dt * 3.5);
    if (G.kick > 0) G.kick = Math.max(0, G.kick - dt * 3.2);

    const lv = LEVELS[G.level];
    G.time += dt;
    G.dist += DATA.speed * G.speedK * dt;
    generateUpTo(G.dist + 380);
    G.score += dt * 12;

    let steer = input.steer || 0;
    if (input.targetX != null) { const dx = input.targetX - G.px; steer = Math.abs(dx) < 0.10 ? 0 : clamp(dx / (LW * 0.48), -1, 1); }
    if (G.stumble > 0) G.stumble -= dt;
    if (G.slip > 0) { G.slip -= dt; steer = steer * 0.28 + G.slipDir * 0.72; }
    const maxLat = LW * 3.6;
    const target = steer * maxLat * (G.stumble > 0 ? 0.45 : 1);
    G.pvx += (target - G.pvx) * Math.min(1, dt * 15);
    G.px += G.pvx * dt;
    G.steer += (steer - G.steer) * Math.min(1, dt * 11);
    const lim = LW * (DATA.lanes / 2) - 0.92;
    if (G.px < -lim) { G.px = -lim; G.pvx = 0; } if (G.px > lim) { G.px = lim; G.pvx = 0; }

    for (const o of G.objs) {
      // Comportamenti dinamici telegrafati
      if (o.type !== 'capsule' && o.v > 0) {
        const relPre = o.d - G.dist;
        if (o.threat === 'change') {
          // Freccia accesa tra 95 m e 10 m; inizia lo spostamento a 58 m (circa 1.1 s di preavviso!)
          if (relPre < 58 && relPre > -5 && o.changeT < 1) {
            o.changeT = Math.min(1, o.changeT + dt * 1.15);
            const ease = o.changeT * o.changeT * (3 - 2 * o.changeT);
            o.lane = lerp(o.fromLane, o.toLane, ease);
            o.lean = o.signal * Math.sin(o.changeT * Math.PI) * 0.16;
          } else {
            o.lean *= 0.85;
          }
        } else if (o.threat === 'brake') {
          if (relPre < 62 && relPre > 8) {
            o.brake = 1;
            o.v = Math.max(o.baseV * 0.68, o.v - 12 * dt);
          } else if (relPre <= 8) {
            o.brake = Math.max(0, o.brake - dt * 1.5);
          }
        } else if (o.threat === 'weave') {
          const wv = Math.sin(G.time * 3.4 + o.weavePhase);
          o.lane = o.fromLane + wv * o.weaveAmp;
          o.lean = Math.cos(G.time * 3.4 + o.weavePhase) * 0.22;
        }
      }

      o.d += o.v * dt;
      const rel = o.d - G.dist;
      if (rel < -30 || rel > 400) continue;
      const ox = laneX(o.lane);
      if (o.type === 'capsule') {
        if (!o.got && Math.abs(rel) < 2.8 && Math.abs(ox - G.px) < LW * 0.48) {
          o.got = true; G.caps++; if (o.risky) G.capsRiskyGot++;
          const saved = G.peeking;
          if (G.peeking) {
            G.peeking = false; G.peek = 0; G.peekFart = false;
            G.turd = Math.max(0.02, 1 - lv.capsulePull * 0.78);
          } else {
            G.turd = Math.max(0.02, G.turd - lv.capsulePull);
          }
          G.score += saved ? 260 : 180; G.pushBack = 1; G.annoyed = 1.4;
          emit('capsule', { x: ox, risky: o.risky, saved });
        }
        continue;
      }
      const halfL = (o.l + CAR.l) / 2 * (o.type === 'oil' ? 0.80 : 0.87);
      const lat = Math.abs(ox - G.px);
      const hitLat = (o.w + CAR.w) / 2 * 0.87;
      if (Math.abs(rel) < halfL && !o.hit) {
        if (lat < hitLat) {
          if (o.type === 'oil') { o.hit = true; G.slip = 0.85; G.slipDir = ox > G.px ? -1 : 1; emit('slip'); }
          else if (G.inv <= 0) onHit(o);
        }
      }
      // Sorpasso ravvicinato: SOLO punteggio + effetti frenetici (non tocca lo stronzo)
      if (!o.passed && o.type !== 'oil' && rel < -(o.l + CAR.l) / 2 + 0.6) {
        o.passed = true;
        if (!o.hit && lat < hitLat + 1.05 && lat >= hitLat) {
          G.nearMisses++; G.combo = G.comboT > 0 ? G.combo + 1 : 1; G.comboT = 3.2;
          const pts = 75 * G.combo; G.score += pts;
          G.flash = 0.65;
          emit('nearmiss', { combo: G.combo, pts, x: ox });
          if (o.v > 0 && G.rng() < 0.72) emit('honk');
        }
      }
      // Il traffico frena se il giocatore gli arriva addosso
      if (o.v > 0 && o.threat !== 'brake') {
        o.brake = (rel > 0 && rel < 16 && lat < 1.4) ? 1 : Math.max(0, o.brake - dt * 2);
      }
    }
    const wasInv = G.inv > 0;
    if (G.inv > 0) G.inv -= dt;
    if (wasInv && G.inv <= 0) {
      for (const o of G.objs) {
        if (o.type === 'capsule' || o.type === 'oil' || o.hit) continue;
        const rel = o.d - G.dist;
        const halfL = (o.l + CAR.l) / 2 * 0.87;
        if (Math.abs(rel) < halfL && Math.abs(laneX(o.lane) - G.px) < (o.w + CAR.w) / 2 * 0.87) { G.inv = 0.12; break; }
      }
    }
    if (G.shake > 0) G.shake -= dt;
    if (G.comboT > 0) { G.comboT -= dt; if (G.comboT <= 0) G.combo = 0; }
    if (G.squeeze > 0) G.squeeze -= dt;
    if (G.pushBack > 0) G.pushBack -= dt;
    if (G.annoyed > 0) G.annoyed -= dt;
    if (G.lastHitRecent > 0) G.lastHitRecent -= dt;

    const PEEK_DUR = 3.2;
    if (G.peeking) {
      G.turd = 1;
      G.peek += dt / PEEK_DUR;
      if (G.peek > 0.48 && !G.peekFart) { G.peekFart = true; emit('minifart'); }
    } else {
      // Rallenta avvicinandosi alla bocca dell'ano (ease-in nell'ultimo tratto 0.78..1.0)
      const approachK = G.turd > 0.78 ? lerp(1.0, 0.52, clamp((G.turd - 0.78) / 0.22, 0, 1)) : 1.0;
      G.turd += lv.turdRate * approachK * dt;
      if (G.turd >= 1) {
        G.turd = 1; G.peeking = true; G.peek = Math.max(G.peek, 0.02); G.peekFart = false;
        emit('peekStart');
      }
    }
    // Piccoli peti nervosi ad alto pericolo
    if (G.turd > 0.78 && !G.fart78) { G.fart78 = true; emit('minifart'); }
    if (G.turd > 0.90 && !G.fart90) { G.fart90 = true; emit('minifart'); }
    if (G.turd < 0.70) { G.fart78 = false; G.fart90 = false; }

    if (G.peeking && G.peek >= 1) { lose(G.lastHitRecent > 0 ? 'hit' : 'time'); return; }
    if (G.dist >= G.length) { G.state = 'won'; emit('win'); return; }
  }
  function onHit(o) {
    const lv = LEVELS[G.level];
    o.hit = true; G.hits++; G.inv = 1.35; G.shake = 0.65; G.kick = 1.0; G.stumble = 0.5; G.lastHitRecent = 2.6; G.hitstop = 0; G.dip = 0; G.speedK = 1; G.squeeze = 0.9;
    if (G.peeking) {
      // Un urto nella zona limite spinge fuori la punta e accorcia il tempo rimasto
      G.peek += 0.42;
    } else if (G.turd + lv.hitPush >= 1) {
      const over = G.turd + lv.hitPush - 1;
      G.turd = 1; G.peeking = true; G.peek = clamp(0.15 + over * 1.1, 0.15, 0.72); G.peekFart = false;
      emit('peekStart');
    } else {
      G.turd += lv.hitPush;
    }
    G.combo = 0; G.comboT = 0;
    const dir = laneX(o.lane) > G.px ? -1 : 1; G.pvx = dir * LW * 1.1;
    emit('hit', { x: G.px, type: o.type });
  }
  function lose(by) { G.state = 'ending'; G.endKind = 'lose'; G.endTimer = 0; G.lostBy = by; emit('lose', { by }); }

  return { G, LEVELS, LW, laneX, CAR, DIMS, startLevel, update, generateUpTo };
}
