// Pannello del colon in basso: sezione anatomica lucida, bordo zigrinato (haustre), retto e ano. Nessuna scritta.
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;

export function createColon(canvas) {
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0, DPR = 1;
  function resize(w, h, dpr) { W = w; H = h; DPR = dpr; canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
  const P = { top: 0, bottom: 0, height: 0 };
  function layout(safeBot) {
    P.height = clamp(H * 0.23, 130, 210);
    P.bottom = H - safeBot;
    P.top = P.bottom - P.height;
  }

  const U_ANUS = 1.32;
  function cy() { return P.top + P.height * 0.52; }
  function path(u) {
    const x0 = W * 0.035, x1 = W * 0.64;
    const y = cy() + Math.sin(u * 2.2) * P.height * 0.025;
    if (u <= 1) return { x: lerp(x0, x1, u), y };
    const k = (u - 1) / (U_ANUS - 1);
    const x = lerp(x1, W * 0.79, k);
    const yy = cy() + Math.sin(2.2) * P.height * 0.025 + k * k * P.height * 0.08;
    return { x, y: yy };
  }
  function radius(u) {
    const base = P.height * 0.30;
    if (u < 0.98) return base;
    if (u < 1.14) return lerp(base, base * 1.05, (u - 0.98) / 0.16);
    return lerp(base * 1.05, base * 0.62, clamp((u - 1.14) / 0.18, 0, 1));
  }
  function tangent(u) {
    const a = path(u - 0.01), b = path(u + 0.01);
    return Math.atan2(b.y - a.y, b.x - a.x);
  }
  function buttCenter() {
    const p = path(U_ANUS);
    const R = P.height * 0.40;
    return { x: Math.min(p.x + R * 0.10, W - R * 1.06), y: p.y, R };
  }

  function tubeEdges(extra, scallop, t, squeeze) {
    const N = 120;
    const top = [], bot = [];
    for (let i = 0; i <= N; i++) {
      const u = (i / N) * U_ANUS;
      const p = path(u), a = tangent(u);
      let r = radius(u);
      if (scallop && u < 1.0) {
        const ph = u * Math.PI * 2 * 7.5;
        const lobe = Math.pow(Math.max(0, Math.cos(ph)), 0.7);
        const wave = 0.75 + 0.25 * Math.sin(t * 2.4 - u * 9);
        r += P.height * 0.075 * lobe * wave;
        r *= 1 - squeeze * 0.10;
      }
      r += extra;
      top.push({ x: p.x + Math.cos(a - Math.PI / 2) * r, y: p.y + Math.sin(a - Math.PI / 2) * r });
      bot.push({ x: p.x + Math.cos(a + Math.PI / 2) * r, y: p.y + Math.sin(a + Math.PI / 2) * r });
    }
    return { top, bot };
  }
  function fillEdges(e, color) {
    ctx.beginPath();
    e.top.forEach((q, i) => i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y));
    for (let i = e.bot.length - 1; i >= 0; i--) ctx.lineTo(e.bot[i].x, e.bot[i].y);
    ctx.closePath();
    ctx.fillStyle = color; ctx.fill();
  }
  function strokeEdges(e, color, lw) {
    ctx.beginPath();
    e.top.forEach((q, i) => i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y));
    ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.beginPath();
    e.bot.forEach((q, i) => i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y));
    ctx.stroke();
  }
  function lerpColor(a, b, t) {
    const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
    const r = Math.round(lerp(pa >> 16, pb >> 16, t)), g = Math.round(lerp((pa >> 8) & 255, (pb >> 8) & 255, t)), bl = Math.round(lerp(pa & 255, pb & 255, t));
    return 'rgb(' + r + ',' + g + ',' + bl + ')';
  }

  function drawButt(t, danger, strain, exitK) {
    const { x: cx, y: cyy, R } = buttCenter();
    const red = clamp((danger - 0.5) / 0.5, 0, 1);
    const pulse = danger > 0.72 ? 1 + 0.035 * Math.sin(t * 10) : 1;
    ctx.save();
    ctx.translate(cx, cyy); ctx.scale(pulse, pulse);
    for (const s of [-1, 1]) {
      const g = ctx.createRadialGradient(s * R * 0.45 - R * 0.1, -R * 0.35, R * 0.1, s * R * 0.42, 0, R * 1.05);
      const light = red > 0 ? lerpColor('#f8b2a6', '#ef7d72', red) : '#f8b2a6';
      const dark = red > 0 ? lerpColor('#d9706e', '#c9484c', red) : '#d9706e';
      g.addColorStop(0, light); g.addColorStop(1, dark);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.ellipse(s * R * 0.40, 0, R * 0.62, R * 0.92, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#7a2e3a'; ctx.lineWidth = 3; ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(122,46,58,.55)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, -R * 0.9); ctx.quadraticCurveTo(-R * 0.06, -R * 0.45, 0, -R * 0.28); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, R * 0.9); ctx.quadraticCurveTo(R * 0.06, R * 0.5, 0, R * 0.3); ctx.stroke();
    const open = exitK != null ? 0.9 : strain * 0.45;
    const ar = R * 0.30;
    const ring = ctx.createRadialGradient(0, 0, ar * 0.2, 0, 0, ar * 1.25);
    ring.addColorStop(0, red > 0 ? '#c9555a' : '#c86a6c'); ring.addColorStop(1, '#a8484e');
    ctx.fillStyle = ring;
    ctx.beginPath(); ctx.ellipse(0, 0, ar * (1.05 + open * 0.25), ar * (1.25 + open * 0.2), 0, 0, Math.PI * 2); ctx.fill();
    // pieghe laterali corte, non a raggiera: l'ano deve leggersi come una fessura verticale increspata
    ctx.strokeStyle = '#6e2a33'; ctx.lineWidth = 2.0; ctx.lineCap = 'round';
    const slitW = ar * (0.10 + open * 0.55);
    for (const s of [-1, 1]) {
      for (let i = -2; i <= 2; i++) {
        const yy = i * ar * 0.28;
        const x1 = s * (slitW + ar * 0.16);
        const x2 = s * ar * (0.78 - Math.abs(i) * 0.08);
        ctx.beginPath();
        ctx.moveTo(x1, yy * 0.7);
        ctx.quadraticCurveTo(s * ar * 0.45, yy, x2, yy * 1.15);
        ctx.stroke();
      }
    }
    ctx.fillStyle = '#3a1018';
    const ow = ar * (0.09 + open * 0.62), oh = ar * (0.72 + open * 0.25);
    ctx.beginPath();
    ctx.moveTo(0, -oh);
    ctx.quadraticCurveTo(ow * 1.6, -oh * 0.35, ow, oh * 0.15);
    ctx.quadraticCurveTo(ow * 0.6, oh * 0.85, 0, oh);
    ctx.quadraticCurveTo(-ow * 0.6, oh * 0.85, -ow, oh * 0.15);
    ctx.quadraticCurveTo(-ow * 1.6, -oh * 0.35, 0, -oh);
    ctx.fill();
    ctx.strokeStyle = 'rgba(70,22,28,.95)'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(0, -oh); ctx.quadraticCurveTo(ow * 1.3, 0, 0, oh); ctx.quadraticCurveTo(-ow * 1.3, 0, 0, -oh); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.28)';
    ctx.beginPath(); ctx.ellipse(-R * 0.55, -R * 0.45, R * 0.18, R * 0.09, -0.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(R * 0.5, -R * 0.48, R * 0.16, R * 0.08, 0.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawTube(t, danger, squeeze) {
    const sh = tubeEdges(6, true, t, squeeze);
    ctx.save(); ctx.translate(0, 4); fillEdges(sh, 'rgba(90,30,40,.18)'); ctx.restore();
    fillEdges(tubeEdges(4.5, true, t, squeeze), '#7a2e3a');
    const g = ctx.createLinearGradient(0, cy() - P.height * 0.42, 0, cy() + P.height * 0.42);
    g.addColorStop(0, '#fbc0b4'); g.addColorStop(0.35, '#f29a90'); g.addColorStop(0.75, '#e07a78'); g.addColorStop(1, '#c96064');
    fillEdges(tubeEdges(0, true, t, squeeze), g);
    const inner = tubeEdges(0, false, t, squeeze);
    const shrink = (e, k) => ({
      top: e.top.map((q, i) => { const u = (i / (e.top.length - 1)) * U_ANUS; const p = path(u); return { x: lerp(p.x, q.x, k), y: lerp(p.y, q.y, k) }; }),
      bot: e.bot.map((q, i) => { const u = (i / (e.bot.length - 1)) * U_ANUS; const p = path(u); return { x: lerp(p.x, q.x, k), y: lerp(p.y, q.y, k) }; }),
    });
    const lumen = shrink(inner, 0.62 * (1 - squeeze * 0.12));
    const ig = ctx.createLinearGradient(0, cy() - P.height * 0.2, 0, cy() + P.height * 0.22);
    ig.addColorStop(0, '#c4605f'); ig.addColorStop(0.5, '#9c3f49'); ig.addColorStop(1, '#742c38');
    fillEdges(lumen, ig);
    ctx.save();
    ctx.beginPath();
    lumen.top.forEach((q, i) => i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y));
    for (let i = lumen.bot.length - 1; i >= 0; i--) ctx.lineTo(lumen.bot[i].x, lumen.bot[i].y);
    ctx.closePath(); ctx.clip();
    for (let b = 0; b < 8; b++) {
      const u = (b + 0.5) / 7.5;
      const p = path(u);
      const w = P.height * 0.05;
      ctx.fillStyle = 'rgba(246,170,160,.55)';
      ctx.beginPath(); ctx.ellipse(p.x, p.y - radius(u) * 0.62, w, radius(u) * 0.28, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(p.x, p.y + radius(u) * 0.62, w, radius(u) * 0.28, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(110,42,51,.35)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(p.x, p.y - radius(u) * 0.62); ctx.quadraticCurveTo(p.x + 4, p.y, p.x, p.y + radius(u) * 0.62); ctx.stroke();
    }
    ctx.restore();
    strokeEdges(lumen, 'rgba(122,46,58,.8)', 2);
    const gloss = shrink(tubeEdges(0, true, t, squeeze), 0.84);
    ctx.beginPath();
    gloss.top.forEach((q, i) => i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y));
    ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 3.5; ctx.lineCap = 'round'; ctx.stroke();
  }

  function drawTurd(headU, t, mood, squeeze, wobble) {
    const len = 0.52;
    const M = 40;
    const pts = [];
    for (let i = 0; i <= M; i++) {
      const s = i / M;
      const u = headU - len * s;
      const p = path(Math.max(u, -0.05));
      pts.push({ u, p: { x: p.x, y: p.y + Math.sin(s * 9 + t * 3) * wobble }, s });
    }
    const baseR = P.height * 0.17;
    const rad = (s, side) => {
      let prof;
      if (s < 0.12) prof = 0.9 + s * 0.8;
      else if (s < 0.66) prof = 1.0;
      else prof = 1.0 - (s - 0.66) * 1.35;
      prof = Math.max(0.42, prof);
      const lump = Math.sin(s * 17 + 0.7 + side * 0.8) * 0.10 + Math.sin(s * 29 + 2.1) * 0.05;
      let r = baseR * prof * (1 + lump);
      r *= 1 - squeeze * 0.08;
      return r;
    };
    const ang = (i) => { const a = pts[Math.min(M, i + 1)].p, b = pts[Math.max(0, i - 1)].p; return Math.atan2(b.y - a.y, b.x - a.x); };
    const sidePt = (i, side, k = 1) => {
      const q = pts[i]; const a = ang(i); const r = rad(q.s, side) * k;
      return { x: q.p.x + Math.cos(a + side * Math.PI / 2) * r, y: q.p.y + Math.sin(a + side * Math.PI / 2) * r };
    };
    const trace = () => {
      const outline = [];
      for (let i = 0; i <= M; i++) outline.push(sidePt(i, -1));
      {
        const q = pts[0]; const a = ang(0); const r = (rad(0, -1) + rad(0, 1)) / 2;
        for (let k = 1; k < 10; k++) { const an = a - Math.PI / 2 + (k / 10) * Math.PI; outline.push({ x: q.p.x + Math.cos(an) * r, y: q.p.y + Math.sin(an) * r }); }
      }
      for (let i = M; i >= 0; i--) outline.push(sidePt(i, 1));
      {
        const q = pts[M]; const a = ang(M); const r = (rad(1, -1) + rad(1, 1)) / 2;
        for (let k = 1; k < 8; k++) { const an = a + Math.PI / 2 + (k / 8) * Math.PI; outline.push({ x: q.p.x + Math.cos(an) * r, y: q.p.y + Math.sin(an) * r }); }
      }
      ctx.beginPath();
      outline.forEach((q, i) => i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y));
      ctx.closePath();
    };
    ctx.save(); ctx.translate(2, 4); trace(); ctx.fillStyle = 'rgba(50,15,15,.35)'; ctx.fill(); ctx.restore();
    trace();
    const bg = ctx.createLinearGradient(0, cy() - baseR * 1.4, 0, cy() + baseR * 1.4);
    bg.addColorStop(0, '#a86a34'); bg.addColorStop(0.28, '#8a5224'); bg.addColorStop(0.62, '#6a3c18'); bg.addColorStop(1, '#45240e');
    ctx.fillStyle = bg; ctx.fill();
    ctx.strokeStyle = '#2c1608'; ctx.lineWidth = 2.6; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.save(); trace(); ctx.clip();
    for (let i = 4; i < M - 2; i += 4) {
      const q = pts[i]; const a = ang(i);
      const wob = Math.sin(i * 1.7) * 4;
      ctx.strokeStyle = 'rgba(35,16,6,.5)'; ctx.lineWidth = 2.2;
      const t1 = sidePt(i, -1, 0.95), t2 = sidePt(i, 1, 0.95);
      ctx.beginPath(); ctx.moveTo(t1.x, t1.y); ctx.quadraticCurveTo(q.p.x + Math.cos(a) * (6 + wob), q.p.y + Math.sin(a) * (6 + wob), t2.x, t2.y); ctx.stroke();
      ctx.strokeStyle = 'rgba(190,130,70,.28)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(t1.x + 3, t1.y); ctx.quadraticCurveTo(q.p.x + Math.cos(a) * (9 + wob), q.p.y, t2.x + 3, t2.y); ctx.stroke();
    }
    for (let i = 3; i < M - 1; i += 3) {
      const q = pts[i];
      const off = Math.sin(i * 2.3) * baseR * 0.35;
      ctx.fillStyle = i % 2 ? 'rgba(176,116,58,.45)' : 'rgba(50,26,10,.35)';
      ctx.beginPath(); ctx.ellipse(q.p.x, q.p.y + off, baseR * (0.22 + (i % 3) * 0.06), baseR * 0.16, 0.4, 0, Math.PI * 2); ctx.fill();
    }
    ctx.beginPath();
    for (let i = 2; i <= M - 3; i++) { const q = sidePt(i, -1, 0.55); i === 2 ? ctx.moveTo(q.x, q.y) : ctx.lineTo(q.x, q.y); }
    ctx.strokeStyle = 'rgba(255,214,150,.5)'; ctx.lineWidth = 3.2; ctx.lineCap = 'round'; ctx.stroke();
    ctx.restore();

    const h = pts[0].p;
    const fr = baseR;
    ctx.save(); ctx.translate(h.x + fr * 0.02, h.y);
    const eyeY = -fr * 0.30;
    const blink = (Math.sin(t * 1.7) > 0.97) ? 0.15 : 1;
    for (const ex of [-fr * 0.28, fr * 0.30]) {
      ctx.fillStyle = '#fffaf0';
      ctx.beginPath(); ctx.ellipse(ex, eyeY, fr * 0.20, fr * 0.24 * blink, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#2c1608'; ctx.lineWidth = 1.4; ctx.stroke();
      ctx.fillStyle = '#1a0e06';
      const look = mood === 'annoyed' ? -fr * 0.07 : fr * 0.05;
      ctx.beginPath(); ctx.ellipse(ex + look, eyeY + fr * 0.03, fr * 0.10, fr * 0.12 * blink, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = '#2a1206'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
    if (mood === 'annoyed') {
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(-fr * 0.52, eyeY - fr * 0.30); ctx.lineTo(-fr * 0.10, eyeY - fr * 0.46); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(fr * 0.54, eyeY - fr * 0.30); ctx.lineTo(fr * 0.12, eyeY - fr * 0.46); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-fr * 0.30, fr * 0.46); ctx.quadraticCurveTo(fr * 0.02, fr * 0.22, fr * 0.36, fr * 0.44); ctx.stroke();
    } else if (mood === 'grin') {
      ctx.fillStyle = '#3a1208';
      ctx.beginPath(); ctx.moveTo(-fr * 0.40, fr * 0.20); ctx.quadraticCurveTo(fr * 0.02, fr * 0.82, fr * 0.46, fr * 0.20); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.moveTo(-fr * 0.32, fr * 0.24); ctx.quadraticCurveTo(fr * 0.02, fr * 0.40, fr * 0.38, fr * 0.24); ctx.lineTo(fr * 0.34, fr * 0.32); ctx.quadraticCurveTo(fr * 0.02, fr * 0.46, -fr * 0.28, fr * 0.32); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e0605a'; ctx.beginPath(); ctx.ellipse(fr * 0.04, fr * 0.56, fr * 0.16, fr * 0.08, 0, 0, Math.PI); ctx.fill();
    } else {
      ctx.beginPath(); ctx.moveTo(-fr * 0.34, fr * 0.26); ctx.quadraticCurveTo(fr * 0.02, fr * 0.58, fr * 0.42, fr * 0.18); ctx.stroke();
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(fr * 0.10, eyeY - fr * 0.40); ctx.quadraticCurveTo(fr * 0.32, eyeY - fr * 0.56, fr * 0.52, eyeY - fr * 0.38); ctx.stroke();
    }
    ctx.restore();
  }

  function draw(st) {
    const t = st.t || 0;
    const danger = clamp(st.turd == null ? 0 : st.turd, 0, 1.2);
    const peek = st.peek ? clamp(st.peek, 0, 1) : 0;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, P.top - 30, W, H - P.top + 30);
    const top = P.top;
    const squeeze = st.squeeze || 0;
    // tremolio del colon ad alto pericolo, nella zona limite (punta fuori) o agli urti
    const shk = (danger > 0.72 ? (danger - 0.72) * 8 : 0) + peek * 4.8 + squeeze * 5;
    const sx = shk > 0 ? Math.sin(t * (peek > 0 ? 74 : 58)) * shk : 0;
    const sy = shk > 0 ? Math.cos(t * (peek > 0 ? 61 : 47)) * shk * 0.65 : 0;

    ctx.save();
    ctx.beginPath(); ctx.moveTo(0, top + 16); ctx.quadraticCurveTo(W / 2, top - 12, W, top + 16); ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath();
    const bg = ctx.createLinearGradient(0, top, 0, H);
    const pulse = peek > 0 ? (0.5 + 0.5 * Math.sin(t * (10 + peek * 12))) * (0.25 + peek * 0.35) : 0;
    const rT = clamp((danger > 0.7 ? (danger - 0.7) / 0.3 : 0) + pulse, 0, 1.35);
    bg.addColorStop(0, rT > 0 ? `rgb(255,${Math.round(Math.max(155, 233 - rT * 52))},${Math.round(Math.max(145, 223 - rT * 52))})` : '#ffe9df');
    bg.addColorStop(1, rT > 0 ? `rgb(244,${Math.round(Math.max(125, 207 - rT * 60))},${Math.round(Math.max(115, 196 - rT * 60))})` : '#f4cfc4');
    ctx.fillStyle = bg; ctx.fill();
    ctx.strokeStyle = peek > 0 ? '#cc1420' : rT > 0.3 ? '#a8202a' : '#7a3040'; ctx.lineWidth = peek > 0 ? 4 : 3; ctx.stroke();
    ctx.clip();
    ctx.translate(sx, sy);

    const strain = peek > 0 ? 1 : clamp((danger - 0.68) / 0.32, 0, 1);
    // Ease-in visivo nell'ultimo tratto verso la bocca dell'ano (0.78..1.0)
    const dClamped = clamp(danger, 0, 1);
    let easedD = dClamped;
    if (dClamped > 0.78) {
      const k = (dClamped - 0.78) / 0.22;
      easedD = 0.78 + 0.22 * (1 - Math.pow(1 - k, 1.65));
    }
    let headU = lerp(0.48, 1.18, easedD);
    if (st.pushBack > 0) headU -= Math.sin(clamp(st.pushBack, 0, 1) * Math.PI) * 0.06;
    let exitK = null;
    if (st.exit != null) {
      exitK = clamp(st.exit, 0, 1);
      headU = lerp(1.38, 1.58, exitK);
    } else if (peek > 0) {
      // Sulla bocca dell'ano: la punta sorridente spunta fuori e spinge sempre di più finché scade il tempo
      headU = lerp(1.29, 1.38, peek) + Math.sin(t * 14) * 0.012;
    }
    const mood = st.annoyed > 0 ? 'annoyed' : (peek > 0 || danger > 0.75) ? 'grin' : 'smug';
    const c = buttCenter();

    drawButt(t, danger, 0, null);
    drawTube(t, danger, squeeze);

    if (exitK == null && peek <= 0) {
      // Prima le natiche, poi lo stronzo SOPRA: la faccia resta sempre leggibile, a ogni livello di pericolo
      drawButt(t, danger, strain, null);
      drawTurd(headU, t, mood, squeeze, 0.6);
    } else {
      // PUNTA FUORI (zona limite) oppure USCITA COMPLETA (sconfitta):
      // la coda resta nel colon, lo stronzo passa DENTRO l'ano dilatato e la punta/faccia spunta fuori!
      const isExit = exitK != null;
      const stretch = isExit ? clamp(0.58 + exitK * 0.57, 0, 1.15) : lerp(0.30, 0.58, peek);

      // 1) coda ancora dentro il colon (a sinistra delle natiche)
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, c.x - c.R * 0.62, H); ctx.clip();
      drawTurd(headU, t, mood, isExit ? 0 : squeeze, 0.4);
      ctx.restore();

      // 2) natiche con ano che si dilata
      drawButt(t, 1, 1, stretch);

      // 3) punta/faccia che attraversa e spunta dal foro verso destra
      const ar = c.R * 0.30;
      const holeRx = ar * (0.35 + stretch * 0.65);
      const holeRy = ar * (0.78 + stretch * 0.35);
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, holeRx * 0.95, holeRy * 1.02, 0, Math.PI * 0.5, Math.PI * 1.5);
      ctx.lineTo(W + 40, 0);
      ctx.lineTo(W + 40, H);
      ctx.closePath();
      ctx.clip();
      drawTurd(headU, t, mood, isExit ? 0 : squeeze * 0.4, isExit ? 0.35 : 0.75);
      ctx.restore();

      // 4) bordo sinistro dello sfintere che avvolge la base della punta
      ctx.save();
      ctx.strokeStyle = '#7a2632';
      ctx.lineWidth = 4.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, holeRx * 0.98, holeRy * 1.04, 0, Math.PI * 0.62, Math.PI * 1.38);
      ctx.stroke();
      ctx.strokeStyle = '#e58684';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.ellipse(c.x - 2, c.y, holeRx * 1.08, holeRy * 1.12, 0, Math.PI * 0.66, Math.PI * 1.34);
      ctx.stroke();
      ctx.restore();

      // 5) gocce di sudore nervoso sulle natiche durante la zona limite (nessuna scritta!)
      if (!isExit && peek > 0) {
        ctx.save();
        for (let i = 0; i < 4; i++) {
          const ph = (t * (1.8 + peek * 1.4) + i * 0.27) % 1;
          const ang = -2.3 + i * 0.52;
          const dist = c.R * (0.92 + ph * 0.42);
          const dx = c.x + Math.cos(ang) * dist;
          const dy = c.y + Math.sin(ang) * dist * 0.85 + ph * 6;
          ctx.globalAlpha = (1 - ph) * 0.88;
          ctx.fillStyle = '#7dd3fc';
          ctx.strokeStyle = '#0369a1';
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(dx, dy - 5);
          ctx.quadraticCurveTo(dx + 4, dy + 1, dx, dy + 4.5);
          ctx.quadraticCurveTo(dx - 4, dy + 1, dx, dy - 5);
          ctx.fill(); ctx.stroke();
        }
        ctx.restore();
      }

      if (isExit && exitK > 0.55) {
        ctx.fillStyle = '#6b3f1d';
        for (let i = 0; i < 8; i++) {
          const an = -1.0 + i * 0.30;
          const d = (exitK - 0.55) * P.height * (1.0 + (i % 3) * 0.42);
          ctx.beginPath(); ctx.ellipse(c.x + holeRx * 0.5 + Math.cos(an) * d * 0.55 + d * 0.3, c.y + Math.sin(an) * d, 5, 3.5, an, 0, Math.PI * 2); ctx.fill();
        }
      }
    }
    ctx.restore();
  }
  return { resize, layout, draw, P };
}
