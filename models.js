import * as THREE from './vendor/three.module.js';

// ---------- geometrie low-poly scolpite e smussate ----------
const geoCache = new Map();
function cached(key, fn) {
  if (!geoCache.has(key)) geoCache.set(key, fn());
  return geoCache.get(key);
}

export function roundedBox(w, h, d, r, seg) {
  const key = 'rb:' + [w, h, d, r, seg || 3].join(',');
  return cached(key, () => {
    const rr = Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001);
    const g = new THREE.BoxGeometry(w, h, d, seg || 3, seg || 3, seg || 3);
    const p = g.attributes.position;
    const hx = w / 2 - rr, hy = h / 2 - rr, hz = d / 2 - rr;
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const cx = THREE.MathUtils.clamp(v.x, -hx, hx);
      const cy = THREE.MathUtils.clamp(v.y, -hy, hy);
      const cz = THREE.MathUtils.clamp(v.z, -hz, hz);
      const dx = v.x - cx, dy = v.y - cy, dz = v.z - cz;
      const len = Math.hypot(dx, dy, dz) || 1;
      p.setXYZ(i, cx + dx / len * rr, cy + dy / len * rr, cz + dz / len * rr);
    }
    g.computeVertexNormals();
    return g;
  });
}

// Estrude un profilo laterale (punti [z, y]) lungo l'asse X con smussatura morbida.
// Il muso guarda verso -z, il retro verso +z.
function profileGeo(key, pts, width, bevel) {
  return cached('pr:' + key, () => {
    const shape = new THREE.Shape();
    shape.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i][0], pts[i][1]);
    shape.closePath();
    const b = bevel == null ? 0.12 : bevel;
    const depth = Math.max(0.05, width - b * 2);
    const g = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: b > 0,
      bevelThickness: b,
      bevelSize: b,
      bevelSegments: 3,
      curveSegments: 6
    });
    // Shape (x=z_car, y=y_car) estrusa su +Z_geo -> ruotiamo per allineare Z_geo su X_car e X_geo su Z_car
    g.translate(0, 0, -depth / 2);
    g.rotateY(-Math.PI / 2);
    g.computeVertexNormals();
    return g;
  });
}

const matCache = new Map();
export function mat(color, opts) {
  const key = 'l:' + color + JSON.stringify(opts || {});
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshLambertMaterial(Object.assign({ color }, opts || {})));
  return matCache.get(key);
}
export function paint(color, opts) {
  const key = 'p:' + color + JSON.stringify(opts || {});
  if (!matCache.has(key)) {
    matCache.set(key, new THREE.MeshPhongMaterial(Object.assign({
      color, specular: '#fff5e6', shininess: 55
    }, opts || {})));
  }
  return matCache.get(key);
}
function glassMat(night) {
  return night
    ? paint('#1c2a44', { emissive: '#0c1628', specular: '#a8c8f0', shininess: 90 })
    : paint('#2d527a', { specular: '#dff2ff', shininess: 110 });
}
function glow(color) { return new THREE.MeshBasicMaterial({ color }); }

function mesh(geo, m, x, y, z, parent) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x || 0, y || 0, z || 0);
  if (parent) parent.add(o);
  return o;
}

// Ruota tonda con pneumatico smussato, cerchione e borchia
const TIRE_GEO = (() => {
  const g = new THREE.CylinderGeometry(0.36, 0.36, 0.28, 16);
  g.rotateZ(Math.PI / 2);
  return g;
})();
const RIM_GEO = (() => {
  const g = new THREE.CylinderGeometry(0.22, 0.22, 0.30, 12);
  g.rotateZ(Math.PI / 2);
  return g;
})();
const HUB_GEO = (() => {
  const g = new THREE.CylinderGeometry(0.09, 0.09, 0.32, 8);
  g.rotateZ(Math.PI / 2);
  return g;
})();
const ARCH_GEO = (() => {
  const g = new THREE.TorusGeometry(0.41, 0.075, 6, 12, Math.PI);
  g.rotateY(Math.PI / 2);
  return g;
})();

const TIRE_MAT = mat('#1c1e24');
const RIM_MAT = paint('#cfd6e2', { shininess: 90 });
const HUB_MAT = paint('#5a6270', { shininess: 60 });
const ARCH_MAT = mat('#222630');

function wheel(parent, x, y, z, s, withArch) {
  const grp = new THREE.Group();
  grp.position.set(x, y, z);
  if (s) grp.scale.set(1, s, s);
  mesh(TIRE_GEO, TIRE_MAT, 0, 0, 0, grp);
  mesh(RIM_GEO, RIM_MAT, 0, 0, 0, grp);
  mesh(HUB_GEO, HUB_MAT, 0, 0, 0, grp);
  parent.add(grp);
  if (withArch) {
    const a = mesh(ARCH_GEO, ARCH_MAT, x + (x > 0 ? 0.04 : -0.04), y + 0.02, z, parent);
    if (s) a.scale.set(1, s, s);
  }
  return grp;
}

function blobShadow(parent, w, l, opacity) {
  const g = cached('sh:' + w + ',' + l, () => new THREE.PlaneGeometry(w, l));
  const m = new THREE.MeshBasicMaterial({ map: shadowTex(), transparent: true, opacity: opacity == null ? 0.55 : opacity, depthWrite: false });
  const s = new THREE.Mesh(g, m); s.rotation.x = -Math.PI / 2; s.position.y = 0.03; parent.add(s); return s;
}
let _shadowTex = null;
export function shadowTex() {
  if (_shadowTex) return _shadowTex;
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 4, 32, 32, 32); g.addColorStop(0, 'rgba(0,0,0,.9)'); g.addColorStop(0.6, 'rgba(0,0,0,.45)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  _shadowTex = new THREE.CanvasTexture(c); return _shadowTex;
}

const TAIL_OFF = new THREE.MeshBasicMaterial({ color: '#9c1b14' });
const TAIL_ON = new THREE.MeshBasicMaterial({ color: '#ff3422' });
const SIG_OFF = new THREE.MeshBasicMaterial({ color: '#6a4a10' });
const SIG_ON = new THREE.MeshBasicMaterial({ color: '#ffb81c' });
const HEAD_MAT = new THREE.MeshBasicMaterial({ color: '#fff4c8' });
const PLATE_MAT = mat('#f3f1e8');
const CHROME_MAT = paint('#d8dfe8', { shininess: 100 });
const BUMPER_MAT = paint('#252a36', { shininess: 35 });

// Veicoli del traffico: muso verso -z, retro verso +z.
export function makeVehicle(type, color, night) {
  const g = new THREE.Group();
  const body = paint(color);
  const dark = BUMPER_MAT;
  const glass = glassMat(night);
  const tails = [];
  const sigs = { L: null, R: null };
  const addTail = (x, y, z, w, h) => {
    const t = mesh(cached('tl:' + w + ',' + h, () => roundedBox(w, h, 0.08, 0.03, 1)), TAIL_OFF, x, y, z, g);
    tails.push(t);
    if (x < -0.1 && !sigs.L) sigs.L = mesh(cached('sg', () => roundedBox(0.18, 0.16, 0.10, 0.03, 1)), SIG_OFF, x - w * 0.52, y, z + 0.01, g);
    if (x > 0.1 && !sigs.R) sigs.R = mesh(cached('sg', () => roundedBox(0.18, 0.16, 0.10, 0.03, 1)), SIG_OFF, x + w * 0.52, y, z + 0.01, g);
    return t;
  };
  const addHead = (x, y, z, w, h) => {
    mesh(cached('hl:' + w + ',' + h, () => roundedBox(w, h, 0.08, 0.03, 1)), HEAD_MAT, x, y, z, g);
  };

  if (type === 'car' || type === 'taxi') {
    // Hatchback / berlina italiana arrotondata: profilo laterale scolpito
    const bodyG = profileGeo('car-body', [
      [-2.05, 0.36], [-2.02, 0.72], [-1.72, 0.96], [-1.05, 1.02],
      [1.45, 1.02], [1.96, 0.92], [2.05, 0.66], [2.02, 0.36]
    ], 1.82, 0.14);
    mesh(bodyG, body, 0, 0, 0, g);
    // Abitacolo bombato e rastremato
    const cabG = profileGeo('car-cab', [
      [-1.08, 0.98], [-0.55, 1.54], [0.78, 1.54], [1.46, 1.02]
    ], 1.54, 0.14);
    mesh(cabG, body, 0, 0, 0, g);
    // Vetri laterali + parabrezza + lunotto
    const winG = profileGeo('car-win', [
      [-0.96, 1.04], [-0.52, 1.46], [0.74, 1.46], [1.34, 1.06]
    ], 1.59, 0.06);
    mesh(winG, glass, 0, 0, 0, g);
    // Paraurti anteriore e posteriore smussati
    mesh(roundedBox(1.90, 0.22, 0.24, 0.08, 2), dark, 0, 0.42, 2.14, g);
    mesh(roundedBox(1.82, 0.20, 0.22, 0.08, 2), dark, 0, 0.42, -2.00, g);
    mesh(cached('pl', () => new THREE.BoxGeometry(0.48, 0.14, 0.04)), PLATE_MAT, 0, 0.60, 2.21, g);
    for (const sx of [-1, 1]) {
      wheel(g, sx * 0.86, 0.36, -1.28, 1, true);
      wheel(g, sx * 0.86, 0.36, 1.28, 1, true);
      addTail(sx * 0.64, 0.78, 2.18, 0.44, 0.20);
      if (night) addHead(sx * 0.64, 0.74, -2.06, 0.38, 0.16);
      // specchietti
      mesh(roundedBox(0.18, 0.11, 0.14, 0.04, 1), body, sx * 0.96, 1.08, -0.58, g);
    }
    if (type === 'taxi') {
      mesh(roundedBox(0.62, 0.20, 0.26, 0.07, 2), glow('#fff0a8'), 0, 1.72, 0.12, g);
      mesh(roundedBox(1.88, 0.10, 3.3, 0.02, 1), mat('#1f1f24'), 0, 0.72, 0.0, g);
    }
    blobShadow(g, 2.6, 5.0);
  } else if (type === 'van' || type === 'camper') {
    const isCamper = type === 'camper';
    const L = isCamper ? 6.8 : 5.2;
    const hL = L / 2;
    // Furgone europeo arrotondato con muso spiovente, tetto bombato e fianchi scolpiti
    const bodyG = isCamper
      ? profileGeo('camper-body', [
          [-hL, 0.42], [-hL + 0.06, 0.98], [-hL + 0.52, 1.22], [-hL + 0.95, 1.98],
          [-hL + 0.35, 2.20], [-hL + 0.45, 2.75], [hL - 0.18, 2.75], [hL, 2.50], [hL, 0.42]
        ], 2.12, 0.18)
      : profileGeo('van-body', [
          [-hL, 0.40], [-hL + 0.05, 0.96], [-hL + 0.42, 1.18], [-hL + 0.95, 2.16],
          [hL - 0.22, 2.18], [hL, 1.96], [hL, 0.40]
        ], 2.02, 0.18);
    mesh(bodyG, body, 0, 0, 0, g);
    // Fascia vetri cabina e lunotto posteriore smussato
    mesh(roundedBox(1.66, 0.58, 0.12, 0.05, 2), glass, 0, isCamper ? 2.05 : 1.72, hL + 0.16, g);
    mesh(roundedBox(2.08, 0.58, 1.35, 0.06, 1), glass, 0, 1.66, -hL + 1.35, g);
    // Fascia paracolpi laterale + paraurti posteriore
    mesh(roundedBox(2.08, 0.20, L - 0.4, 0.05, 1), dark, 0, 0.52, 0, g);
    mesh(roundedBox(2.12, 0.24, 0.26, 0.08, 2), dark, 0, 0.44, hL + 0.14, g);
    // Linea centrale portellone posteriore
    mesh(cached('vseam:' + (isCamper ? 1 : 0), () => new THREE.BoxGeometry(0.03, 1.45, 0.04)), dark, 0, 1.25, hL + 0.19, g);
    mesh(cached('pl', () => new THREE.BoxGeometry(0.48, 0.14, 0.04)), PLATE_MAT, 0, 0.72, hL + 0.20, g);
    for (const sx of [-1, 1]) {
      wheel(g, sx * 0.96, 0.39, -hL + 1.05, 1.06, true);
      wheel(g, sx * 0.96, 0.39, hL - 1.15, 1.06, true);
      addTail(sx * 0.78, 1.04, hL + 0.18, 0.26, 0.58);
      if (night) addHead(sx * 0.72, 0.86, -hL - 0.02, 0.36, 0.20);
    }
    if (isCamper) {
      mesh(roundedBox(1.3, 0.24, 1.5, 0.09, 2), paint('#f4f4f0'), 0, 2.94, 0.4, g);
      mesh(roundedBox(2.16, 0.26, L * 0.65, 0.04, 1), paint('#e07838'), 0, 1.38, 0.6, g);
    }
    blobShadow(g, 2.9, L + 0.8);
  } else if (type === 'pickup') {
    const bodyG = profileGeo('pickup-body', [
      [-2.48, 0.42], [-2.44, 0.96], [-1.95, 1.12], [-1.32, 1.14],
      [-0.95, 1.76], [0.18, 1.76], [0.35, 1.16], [2.46, 1.16], [2.48, 0.42]
    ], 1.98, 0.14);
    mesh(bodyG, body, 0, 0, 0, g);
    mesh(roundedBox(1.86, 0.50, 1.18, 0.08, 2), glass, 0, 1.48, -0.45, g);
    // Cassone incassato scuro
    mesh(roundedBox(1.66, 0.14, 1.95, 0.04, 1), dark, 0, 1.14, 1.38, g);
    mesh(roundedBox(2.06, 0.24, 0.26, 0.08, 2), CHROME_MAT, 0, 0.46, 2.58, g);
    mesh(cached('pl', () => new THREE.BoxGeometry(0.48, 0.14, 0.04)), PLATE_MAT, 0, 0.72, 2.64, g);
    for (const sx of [-1, 1]) {
      wheel(g, sx * 0.96, 0.42, -1.55, 1.16, true);
      wheel(g, sx * 0.96, 0.42, 1.50, 1.16, true);
      addTail(sx * 0.82, 0.90, 2.61, 0.26, 0.42);
      if (night) addHead(sx * 0.72, 0.88, -2.50, 0.36, 0.20);
    }
    blobShadow(g, 2.9, 5.8);
  } else if (type === 'truck') {
    // Cassone arrotondato con fascia colorata
    mesh(roundedBox(2.38, 2.75, 6.1, 0.18, 2), paint('#f0ebe0'), 0, 2.02, 1.25, g);
    mesh(roundedBox(2.44, 0.42, 6.0, 0.06, 1), paint('#d24932'), 0, 1.05, 1.25, g);
    // Cabina arrotondata
    const cabG = profileGeo('truck-cab', [
      [-4.35, 0.48], [-4.32, 1.48], [-4.05, 2.46], [-2.12, 2.52], [-2.05, 0.48]
    ], 2.24, 0.16);
    mesh(cabG, body, 0, 0, 0, g);
    mesh(roundedBox(2.04, 0.76, 0.12, 0.04, 1), glass, 0, 1.98, -4.34, g);
    // Paraurti posteriore e fascia catarifrangente
    mesh(roundedBox(2.32, 0.22, 0.22, 0.06, 1), CHROME_MAT, 0, 0.48, 4.30, g);
    mesh(cached('tbar', () => new THREE.BoxGeometry(2.26, 0.12, 0.06)), glow('#ffba38'), 0, 3.22, 4.31, g);
    for (const sx of [-1, 1]) {
      wheel(g, sx * 1.10, 0.45, -3.15, 1.24, false);
      wheel(g, sx * 1.10, 0.45, 1.65, 1.24, false);
      wheel(g, sx * 1.10, 0.45, 2.85, 1.24, false);
      addTail(sx * 0.92, 0.84, 4.32, 0.34, 0.28);
      if (night) addHead(sx * 0.82, 0.95, -4.36, 0.42, 0.22);
    }
    blobShadow(g, 3.3, 9.6);
  } else if (type === 'bus') {
    const busG = profileGeo('bus-body', [
      [-4.88, 0.48], [-4.82, 1.55], [-4.52, 3.16], [4.62, 3.18], [4.88, 2.86], [4.88, 0.48]
    ], 2.44, 0.22);
    mesh(busG, body, 0, 0, 0, g);
    // Finestrini laterali e lunotto
    const winMat = night ? glow('#ffe3a0') : glass;
    mesh(roundedBox(2.50, 0.92, 8.2, 0.06, 1), winMat, 0, 2.38, 0.05, g);
    mesh(roundedBox(2.14, 0.96, 0.12, 0.05, 1), glass, 0, 2.38, 5.08, g);
    mesh(roundedBox(2.50, 0.34, 9.4, 0.05, 1), paint('#f4ebd0'), 0, 1.58, 0, g);
    // Unità aria condizionata sul tetto
    mesh(roundedBox(1.4, 0.24, 2.2, 0.08, 1), paint('#dfe5ee'), 0, 3.38, -0.4, g);
    mesh(roundedBox(2.46, 0.26, 0.24, 0.08, 2), dark, 0, 0.54, 5.04, g);
    for (const sx of [-1, 1]) {
      wheel(g, sx * 1.14, 0.48, -3.15, 1.30, true);
      wheel(g, sx * 1.14, 0.48, 3.05, 1.30, true);
      addTail(sx * 0.96, 1.12, 5.09, 0.30, 0.58);
      if (night) addHead(sx * 0.88, 0.96, -4.88, 0.40, 0.22);
    }
    blobShadow(g, 3.4, 10.6);
  } else if (type === 'scooter') {
    // Vespa italiana arrotondata
    const scootG = profileGeo('vespa', [
      [-0.90, 0.42], [-0.72, 1.06], [-0.52, 1.04], [-0.36, 0.46],
      [0.24, 0.46], [0.58, 0.88], [0.95, 0.82], [0.92, 0.44]
    ], 0.56, 0.10);
    mesh(scootG, body, 0, 0, 0, g);
    mesh(roundedBox(0.46, 0.22, 0.72, 0.09, 2), dark, 0, 0.96, 0.42, g);
    mesh(roundedBox(0.84, 0.08, 0.10, 0.03, 1), CHROME_MAT, 0, 1.16, -0.62, g);
    if (night) addHead(0, 1.14, -0.74, 0.18, 0.16);
    // Pilota con giacca e casco tondo
    mesh(roundedBox(0.50, 0.66, 0.38, 0.16, 2), paint('#2c4476'), 0, 1.34, 0.26, g);
    mesh(cached('helm', () => new THREE.SphereGeometry(0.24, 14, 12)), paint('#f0ead8'), 0, 1.88, 0.22, g);
    mesh(cached('sw', () => { const c = new THREE.CylinderGeometry(0.28, 0.28, 0.16, 14); c.rotateZ(Math.PI / 2); return c; }), TIRE_MAT, 0, 0.28, -0.72, g);
    mesh(cached('sw', () => { const c = new THREE.CylinderGeometry(0.28, 0.28, 0.16, 14); c.rotateZ(Math.PI / 2); return c; }), TIRE_MAT, 0, 0.28, 0.72, g);
    addTail(0, 0.86, 1.00, 0.20, 0.14);
    blobShadow(g, 1.3, 2.5);
  }

  g.userData.tails = tails;
  g.userData.setBrake = (on) => { for (const t of tails) t.material = on ? TAIL_ON : TAIL_OFF; };
  g.userData.setSignal = (dir, on) => {
    if (sigs.L) sigs.L.material = (dir < 0 && on) ? SIG_ON : SIG_OFF;
    if (sigs.R) sigs.R.material = (dir > 0 && on) ? SIG_ON : SIG_OFF;
  };
  return g;
}

// Macchina del giocatore: cabriolet sportiva arrotondata con guidatore seduto dentro l'abitacolo aperto
export function makeHero() {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshPhongMaterial({ color: '#ff7e1a', specular: '#fff4dc', shininess: 75 });
  const stripeMat = new THREE.MeshPhongMaterial({ color: '#fff6e0', specular: '#ffffff', shininess: 65 });
  const darkMat = new THREE.MeshPhongMaterial({ color: '#222836', specular: '#68748a', shininess: 40 });
  const interiorMat = new THREE.MeshLambertMaterial({ color: '#3b2418' });
  const chromeMat = new THREE.MeshPhongMaterial({ color: '#dde5f0', specular: '#ffffff', shininess: 120 });
  const glassM = new THREE.MeshPhongMaterial({ color: '#3a6a9c', specular: '#e8f6ff', shininess: 120, transparent: true, opacity: 0.78 });
  const flashMats = [bodyMat, stripeMat, darkMat];

  // Scocca cabriolet scolpita: cofano filante, abitacolo ribassato aperto, coda sinuosa
  const bodyG = profileGeo('hero-roadster', [
    [-2.08, 0.36], [-2.04, 0.72], [-1.72, 0.96], [-0.88, 1.02],
    [-0.58, 0.84], [0.78, 0.84], [1.10, 1.04], [1.86, 1.00], [2.06, 0.74], [2.02, 0.36]
  ], 1.88, 0.16);
  mesh(bodyG, bodyMat, 0, 0, 0, g);

  // Fiancate/portiere laterali che abbracciano l'abitacolo aperto
  for (const sx of [-1, 1]) {
    mesh(roundedBox(0.24, 0.36, 1.56, 0.08, 2), bodyMat, sx * 0.84, 0.96, 0.10, g);
    // Specchietti sportivi
    mesh(roundedBox(0.20, 0.11, 0.15, 0.04, 1), bodyMat, sx * 1.02, 1.08, -0.58, g);
  }
  // Vasca interna scura + schienale sedile
  mesh(roundedBox(1.42, 0.14, 1.46, 0.04, 1), interiorMat, 0, 0.78, 0.10, g);
  mesh(roundedBox(0.74, 0.56, 0.18, 0.07, 2), interiorMat, 0, 1.12, 0.56, g);
  // Poggiatesta / roll-bar cromati dietro l'abitacolo
  for (const sx of [-0.46, 0.46]) {
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.035, 8, 14, Math.PI), chromeMat);
    hoop.position.set(sx, 1.10, 0.88);
    g.add(hoop);
  }

  // Parabrezza inclinato da cabriolet (cornice + vetro trasparente)
  const ws = new THREE.Group();
  ws.position.set(0, 1.14, -0.66);
  ws.rotation.x = 0.48;
  mesh(roundedBox(1.60, 0.48, 0.05, 0.02, 1), glassM, 0, 0.16, 0, ws);
  mesh(roundedBox(1.66, 0.07, 0.08, 0.02, 1), chromeMat, 0, 0.41, 0, ws);
  for (const sx of [-1, 1]) mesh(roundedBox(0.07, 0.48, 0.08, 0.02, 1), chromeMat, sx * 0.81, 0.16, 0, ws);
  g.add(ws);

  // Doppia striscia da corsa sul cofano e sulla coda
  for (const sx of [-0.17, 0.17]) {
    mesh(roundedBox(0.16, 0.03, 1.15, 0.01, 1), stripeMat, sx, 1.16, -1.32, g);
    mesh(roundedBox(0.16, 0.03, 0.88, 0.01, 1), stripeMat, sx, 1.18, 1.48, g);
  }

  // Alettone posteriore basso e filante
  mesh(roundedBox(1.76, 0.08, 0.32, 0.03, 2), darkMat, 0, 1.32, 1.92, g);
  for (const sx of [-1, 1]) {
    mesh(roundedBox(0.08, 0.30, 0.18, 0.02, 1), darkMat, sx * 0.62, 1.15, 1.92, g);
    mesh(roundedBox(0.06, 0.16, 0.36, 0.02, 1), bodyMat, sx * 0.88, 1.32, 1.92, g);
  }

  // Guidatore seduto DENTRO la cabriolet (spalle + braccia + testa + cappellino rosso)
  const shirtM = paint('#2a6fd8');
  const skinM = paint('#f2c49b', { shininess: 25 });
  const capM = paint('#dc2e26');
  const brimM = paint('#a81d18');
  mesh(roundedBox(0.64, 0.48, 0.34, 0.15, 2), shirtM, 0, 1.16, 0.28, g);
  // Braccia verso il volante
  for (const sx of [-1, 1]) {
    const arm = mesh(roundedBox(0.14, 0.14, 0.48, 0.05, 1), skinM, sx * 0.32, 1.18, -0.02, g);
    arm.rotation.x = 0.22; arm.rotation.y = -sx * 0.18;
  }
  // Volante
  const steerW = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.03, 8, 14), darkMat);
  steerW.position.set(0, 1.16, -0.26); steerW.rotation.x = 0.35; g.add(steerW);
  // Testa e cappellino rosso (ben proporzionati nell'abitacolo)
  mesh(new THREE.SphereGeometry(0.25, 16, 14), skinM, 0, 1.56, 0.26, g);
  mesh(new THREE.SphereGeometry(0.27, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), capM, 0, 1.59, 0.26, g);
  // Visiera girata di lato/indietro leggermente per stile
  mesh(roundedBox(0.24, 0.045, 0.22, 0.02, 1), brimM, 0, 1.59, 0.50, g);

  // Ruote con passaruota
  const wheels = [];
  for (const sx of [-1, 1]) {
    wheels.push(wheel(g, sx * 0.92, 0.36, -1.30, 1.02, true));
    wheels.push(wheel(g, sx * 0.92, 0.36, 1.30, 1.02, true));
  }

  // Fanali posteriori arrotondati + luci freno + targa + doppio scarico cromato
  const tails = [];
  const tailOff = new THREE.MeshBasicMaterial({ color: '#b01c12' });
  const tailOn = new THREE.MeshBasicMaterial({ color: '#ff3624' });
  for (const sx of [-1, 1]) {
    const t = mesh(roundedBox(0.48, 0.20, 0.09, 0.04, 1), tailOff, sx * 0.60, 0.82, 2.21, g);
    t.userData.off = tailOff; t.userData.on = tailOn; tails.push(t);
    // Fari anteriori
    mesh(roundedBox(0.38, 0.18, 0.09, 0.04, 1), HEAD_MAT, sx * 0.60, 0.74, -2.22, g);
    // Doppio scarico cromato
    const ex = mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.24, 10), chromeMat, sx * 0.54, 0.36, 2.24, g);
    ex.rotation.x = Math.PI / 2;
  }
  mesh(roundedBox(1.94, 0.22, 0.26, 0.08, 2), darkMat, 0, 0.42, 2.18, g);
  mesh(roundedBox(1.90, 0.20, 0.24, 0.08, 2), darkMat, 0, 0.42, -2.18, g);
  mesh(new THREE.BoxGeometry(0.54, 0.17, 0.04), PLATE_MAT, 0, 0.64, 2.24, g);

  blobShadow(g, 2.8, 5.0, 0.62);

  g.userData.wheels = wheels;
  g.userData.tails = tails;
  g.userData.setBrake = (on) => { for (const t of tails) t.material = on ? t.userData.on : t.userData.off; };
  // Dopo un urto la macchina NON sparisce mai: lampeggia con un bagliore rosso-arancio caldo
  g.userData.setHitFlash = (inv) => {
    if (inv <= 0) {
      for (const m of flashMats) { m.emissive.setHex(0x000000); m.emissiveIntensity = 0; }
      return;
    }
    const pulse = 0.5 + 0.5 * Math.sin(inv * 28);
    bodyMat.emissive.setHex(0xff3018); bodyMat.emissiveIntensity = 0.25 + pulse * 0.55;
    stripeMat.emissive.setHex(0xff6030); stripeMat.emissiveIntensity = 0.15 + pulse * 0.40;
    darkMat.emissive.setHex(0xff2814); darkMat.emissiveIntensity = 0.15 + pulse * 0.35;
  };
  return g;
}

export function makeWorks() {
  const g = new THREE.Group();
  mesh(roundedBox(2.4, 0.7, 0.18, 0.04, 1), paint('#f4f0e6'), 0, 0.95, 0, g);
  for (let i = 0; i < 4; i++) { mesh(new THREE.BoxGeometry(0.3, 0.72, 0.2), paint('#e23b2e'), -0.9 + i * 0.6, 0.95, 0, g); }
  for (const sx of [-1, 1]) { mesh(new THREE.BoxGeometry(0.1, 0.9, 0.1), mat('#555'), sx * 1.0, 0.45, 0, g); mesh(new THREE.BoxGeometry(0.5, 0.08, 0.6), mat('#555'), sx * 1.0, 0.04, 0, g); }
  const lamp = mesh(new THREE.SphereGeometry(0.13, 10, 8), glow('#ffb02e'), 0, 1.42, 0, g);
  g.userData.lamp = lamp;
  blobShadow(g, 2.8, 1.6, 0.4);
  return g;
}
export function makeRock() {
  const g = new THREE.Group();
  const r = mesh(new THREE.DodecahedronGeometry(1.0, 1), mat('#6d6a66'), 0, 0.7, 0, g); r.scale.set(1.1, 0.8, 0.95); r.rotation.set(0.3, 0.5, 0.1);
  mesh(new THREE.DodecahedronGeometry(0.55, 1), mat('#7d7a75'), 0.8, 0.4, 0.3, g);
  blobShadow(g, 2.8, 2.4, 0.45);
  return g;
}
let _oilTex = null;
export function makeOil() {
  if (!_oilTex) {
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
    const g = x.createRadialGradient(64, 64, 10, 64, 64, 58);
    g.addColorStop(0, 'rgba(18,16,28,.95)'); g.addColorStop(0.55, 'rgba(35,28,55,.85)'); g.addColorStop(0.8, 'rgba(60,90,110,.55)'); g.addColorStop(1, 'rgba(18,16,28,0)');
    x.fillStyle = g; x.beginPath(); x.ellipse(64, 64, 58, 44, 0.2, 0, Math.PI * 2); x.fill();
    x.fillStyle = 'rgba(160,220,255,.35)'; x.beginPath(); x.ellipse(48, 50, 18, 8, -0.3, 0, Math.PI * 2); x.fill();
    _oilTex = new THREE.CanvasTexture(c);
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 3.6), new THREE.MeshBasicMaterial({ map: _oilTex, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.04;
  return m;
}
export function makeCapsule() {
  const g = new THREE.Group();
  const inner = new THREE.Group(); g.add(inner);
  const topM = paint('#22c55e', { emissive: '#0c5a28', shininess: 100 });
  const botM = paint('#f8fafc', { emissive: '#3a4a55', shininess: 100 });
  const cylT = mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.55, 14), topM, 0, 0.28, 0, inner);
  const capT = mesh(new THREE.SphereGeometry(0.42, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), topM, 0, 0.55, 0, inner);
  const cylB = mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.55, 14), botM, 0, -0.28, 0, inner);
  const capB = mesh(new THREE.SphereGeometry(0.42, 14, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), botM, 0, -0.55, 0, inner);
  inner.rotation.z = 0.35;
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.65, 0.95, 18), new THREE.MeshBasicMaterial({ color: '#7dffb0', transparent: true, opacity: 0.65, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = -0.95; g.add(ring);
  g.userData.inner = inner; g.userData.ring = ring;
  return g;
}
