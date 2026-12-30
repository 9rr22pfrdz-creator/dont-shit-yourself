import * as THREE from './vendor/three.module.js';

// ---------- geometrie low-poly smussate ----------
export function roundedBox(w, h, d, r, seg) {
  r = Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001);
  const g = new THREE.BoxGeometry(w, h, d, seg || 3, seg || 3, seg || 3);
  const p = g.attributes.position;
  const hx = w / 2 - r, hy = h / 2 - r, hz = d / 2 - r;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const cx = THREE.MathUtils.clamp(v.x, -hx, hx), cy = THREE.MathUtils.clamp(v.y, -hy, hy), cz = THREE.MathUtils.clamp(v.z, -hz, hz);
    const dx = v.x - cx, dy = v.y - cy, dz = v.z - cz;
    const len = Math.hypot(dx, dy, dz) || 1;
    p.setXYZ(i, cx + dx / len * r, cy + dy / len * r, cz + dz / len * r);
  }
  g.computeVertexNormals();
  return g;
}

const matCache = new Map();
export function mat(color, opts) {
  const key = color + JSON.stringify(opts || {});
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshLambertMaterial(Object.assign({ color }, opts || {})));
  return matCache.get(key);
}
function glow(color, intensity) { return new THREE.MeshBasicMaterial({ color }); }

function mesh(geo, m, x, y, z, parent) { const o = new THREE.Mesh(geo, m); o.position.set(x || 0, y || 0, z || 0); if (parent) parent.add(o); return o; }

const WHEEL_GEO = new THREE.CylinderGeometry(0.36, 0.36, 0.28, 14);
const HUB_GEO = new THREE.CylinderGeometry(0.18, 0.18, 0.3, 8);
function wheel(parent, x, y, z, s) {
  const w = mesh(WHEEL_GEO, mat('#1b1b1f'), x, y, z, parent); w.rotation.z = Math.PI / 2; if (s) w.scale.set(s, 1, s);
  const h = mesh(HUB_GEO, mat('#b8bcc6'), x + (x > 0 ? 0.01 : -0.01), y, z, parent); h.rotation.z = Math.PI / 2;
  return w;
}
function blobShadow(parent, w, l, opacity) {
  const g = new THREE.PlaneGeometry(w, l);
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

// Veicoli: il muso guarda verso -z (direzione di marcia), quindi da dietro si vede il retro (+z).
export function makeVehicle(type, color, night) {
  const g = new THREE.Group();
  const body = mat(color);
  const dark = mat('#1d2330');
  const glass = night ? mat('#1a2438', { emissive: '#0a1020' }) : mat('#2c4a6e');
  const tail = new THREE.MeshBasicMaterial({ color: '#7a1410' });
  const tailOn = new THREE.MeshBasicMaterial({ color: '#ff2a1a' });
  const tails = [];
  const addTail = (x, y, z, w, h) => { const t = mesh(new THREE.BoxGeometry(w, h, 0.06), tail, x, y, z, g); t.userData.off = tail; t.userData.on = tailOn; tails.push(t); return t; };
  const plate = () => { mesh(new THREE.BoxGeometry(0.5, 0.14, 0.04), mat('#f2f2ea'), 0, 0.48, 0, g); };

  if (type === 'car' || type === 'taxi') {
    mesh(roundedBox(1.8, 0.62, 4.2, 0.24, 3), body, 0, 0.66, 0, g);
    mesh(roundedBox(1.6, 0.62, 2.2, 0.26, 3), body, 0, 1.2, 0.15, g);
    mesh(roundedBox(1.5, 0.46, 2.0, 0.2, 2), glass, 0, 1.22, 0.16, g);
    mesh(roundedBox(1.62, 0.1, 1.2, 0.04, 1), body, 0, 1.52, 0.2, g);
    for (const sx of [-1, 1]) { wheel(g, sx * 0.86, 0.36, -1.3); wheel(g, sx * 0.86, 0.36, 1.3); addTail(sx * 0.62, 0.78, 2.1, 0.42, 0.2); }
    mesh(new THREE.BoxGeometry(1.84, 0.16, 0.2), dark, 0, 0.42, 2.08, g);
    if (type === 'taxi') { mesh(roundedBox(0.6, 0.2, 0.25, 0.06, 1), mat('#fff4c0'), 0, 1.66, 0.1, g); }
    blobShadow(g, 2.6, 5.0);
  } else if (type === 'van' || type === 'camper') {
    const L = type === 'van' ? 5.2 : 6.8, H = type === 'van' ? 2.1 : 2.6;
    mesh(roundedBox(2.0, H, L, 0.22, 2), body, 0, H / 2 + 0.3, 0, g);
    mesh(roundedBox(1.86, 0.6, 0.1, 0.04, 1), glass, 0, H - 0.1, L / 2 + 0.01, g);
    for (const sx of [-1, 1]) { mesh(new THREE.BoxGeometry(0.04, 0.5, 1.2), glass, sx * 1.01, H - 0.1, L / 2 - 1.0, g); wheel(g, sx * 0.95, 0.38, -L / 2 + 0.9); wheel(g, sx * 0.95, 0.38, L / 2 - 1.0); addTail(sx * 0.8, 1.0, L / 2 + 0.02, 0.22, 0.6); }
    if (type === 'camper') { mesh(roundedBox(1.2, 0.3, 1.6, 0.1, 1), mat('#f4f4f4'), 0, H + 0.4, 0.5, g); mesh(new THREE.BoxGeometry(0.04, 0.7, 0.9), glass, 1.01, 1.7, -0.8, g); }
    blobShadow(g, 2.9, L + 0.8);
  } else if (type === 'pickup') {
    mesh(roundedBox(2.0, 0.7, 5.0, 0.2, 2), body, 0, 0.75, 0, g);
    mesh(roundedBox(1.85, 0.75, 1.7, 0.2, 2), body, 0, 1.4, -1.2, g);
    mesh(roundedBox(1.7, 0.55, 1.5, 0.15, 2), glass, 0, 1.45, -1.2, g);
    mesh(new THREE.BoxGeometry(1.8, 0.4, 2.4), mat(color), 0, 1.25, 1.1, g);
    mesh(new THREE.BoxGeometry(1.6, 0.05, 2.2), dark, 0, 1.46, 1.1, g);
    for (const sx of [-1, 1]) { wheel(g, sx * 0.96, 0.42, -1.6, 1.15); wheel(g, sx * 0.96, 0.42, 1.6, 1.15); addTail(sx * 0.82, 0.85, 2.5, 0.24, 0.4); }
    blobShadow(g, 2.9, 5.8);
  } else if (type === 'truck') {
    mesh(roundedBox(2.4, 2.9, 6.2, 0.15, 2), mat('#ece7da'), 0, 2.0, 1.2, g);
    mesh(roundedBox(2.3, 2.0, 2.3, 0.25, 2), body, 0, 1.5, -3.2, g);
    mesh(roundedBox(2.1, 0.8, 0.1, 0.04, 1), glass, 0, 1.95, -4.36, g);
    mesh(new THREE.BoxGeometry(2.42, 0.5, 6.22), mat('#c8452f'), 0, 0.75, 1.2, g);
    for (const sx of [-1, 1]) { wheel(g, sx * 1.1, 0.45, -3.2, 1.25); wheel(g, sx * 1.1, 0.45, 1.6, 1.25); wheel(g, sx * 1.1, 0.45, 2.8, 1.25); addTail(sx * 0.95, 0.8, 4.32, 0.3, 0.3); }
    mesh(new THREE.BoxGeometry(2.44, 0.12, 0.1), mat('#888'), 0, 3.1, 4.31, g);
    blobShadow(g, 3.3, 9.6);
  } else if (type === 'bus') {
    mesh(roundedBox(2.45, 2.9, 9.8, 0.35, 3), body, 0, 1.95, 0, g);
    for (const sx of [-1, 1]) { mesh(new THREE.BoxGeometry(0.05, 0.9, 8.4), night ? glow('#ffe2a0') : glass, sx * 1.23, 2.55, 0, g); wheel(g, sx * 1.12, 0.48, -3.2, 1.3); wheel(g, sx * 1.12, 0.48, 3.1, 1.3); addTail(sx * 0.95, 1.0, 4.91, 0.3, 0.5); }
    mesh(roundedBox(2.2, 1.0, 0.08, 0.04, 1), glass, 0, 2.5, 4.91, g);
    mesh(new THREE.BoxGeometry(2.47, 0.35, 9.82), mat('#f2e7c9'), 0, 1.75, 0, g);
    blobShadow(g, 3.4, 10.6);
  } else if (type === 'scooter') {
    mesh(roundedBox(0.5, 0.5, 1.9, 0.2, 2), body, 0, 0.62, 0.1, g);
    mesh(roundedBox(0.55, 0.25, 0.7, 0.1, 2), dark, 0, 0.92, 0.45, g);
    mesh(new THREE.BoxGeometry(0.8, 0.06, 0.06), dark, 0, 1.15, -0.65, g);
    mesh(roundedBox(0.5, 0.7, 0.12, 0.05, 1), body, 0, 0.8, -0.75, g);
    // pilota
    mesh(roundedBox(0.5, 0.7, 0.4, 0.18, 2), mat('#2b3a67'), 0, 1.35, 0.25, g);
    const head = mesh(new THREE.SphereGeometry(0.22, 12, 10), mat('#e8e2d0'), 0, 1.9, 0.2, g);
    for (const z of [-0.75, 0.75]) { const w = mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.14, 12), mat('#1b1b1f'), 0, 0.28, z, g); w.rotation.z = Math.PI / 2; }
    addTail(0, 0.85, 1.06, 0.2, 0.12);
    blobShadow(g, 1.3, 2.6);
  }
  g.userData.tails = tails;
  g.userData.setBrake = (on) => { for (const t of tails) t.material = on ? t.userData.on : t.userData.off; };
  return g;
}

export function makeHero() {
  const g = new THREE.Group();
  const body = mat('#ff8a1c');
  const dark = mat('#1d2330');
  mesh(roundedBox(1.85, 0.6, 4.1, 0.26, 3), body, 0, 0.64, 0, g);
  // abitacolo
  mesh(roundedBox(1.62, 0.66, 2.1, 0.28, 3), body, 0, 1.2, 0.25, g);
  mesh(roundedBox(1.5, 0.5, 1.9, 0.2, 2), mat('#33557a'), 0, 1.22, 0.26, g);
  mesh(roundedBox(1.66, 0.12, 1.3, 0.05, 1), body, 0, 1.55, 0.35, g);
  // lunotto posteriore ben visibile dalla camera
  mesh(roundedBox(1.28, 0.42, 0.06, 0.04, 1), mat('#243e5c'), 0, 1.24, 1.31, g);
  mesh(new THREE.BoxGeometry(0.9, 0.06, 0.02), mat('#9fc4e6'), -0.1, 1.34, 1.35, g);
  // striscia da corsa
  mesh(new THREE.BoxGeometry(0.36, 0.02, 4.0), mat('#fff4dc'), 0, 0.95, 0, g);
  // spoiler
  mesh(new THREE.BoxGeometry(1.7, 0.08, 0.36), dark, 0, 1.25, 1.85, g);
  for (const sx of [-1, 1]) { mesh(new THREE.BoxGeometry(0.08, 0.3, 0.2), dark, sx * 0.65, 1.08, 1.85, g); }
  // guidatore con cappellino rosso, visto da dietro
  mesh(roundedBox(0.62, 0.5, 0.36, 0.16, 2), mat('#2f6fd1'), 0, 1.42, 0.35, g);
  mesh(new THREE.SphereGeometry(0.27, 14, 12), mat('#f1c39a'), 0, 1.86, 0.35, g);
  const cap = mesh(new THREE.SphereGeometry(0.29, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat('#d8322a'), 0, 1.9, 0.35, g);
  mesh(roundedBox(0.26, 0.05, 0.26, 0.02, 1), mat('#a81f1a'), 0, 1.9, 0.62, g);
  const wheels = [];
  for (const sx of [-1, 1]) { wheels.push(wheel(g, sx * 0.9, 0.36, -1.3)); wheels.push(wheel(g, sx * 0.9, 0.36, 1.3)); }
  const tails = [];
  const tail = new THREE.MeshBasicMaterial({ color: '#a01810' }), tailOn = new THREE.MeshBasicMaterial({ color: '#ff3020' });
  for (const sx of [-1, 1]) { const t = mesh(new THREE.BoxGeometry(0.46, 0.18, 0.06), tail, sx * 0.62, 0.78, 2.06, g); t.userData.off = tail; t.userData.on = tailOn; tails.push(t); }
  mesh(new THREE.BoxGeometry(1.9, 0.16, 0.2), dark, 0, 0.4, 2.02, g);
  mesh(new THREE.BoxGeometry(0.5, 0.16, 0.04), mat('#f2f2ea'), 0, 0.58, 2.07, g);
  // scarico
  const ex = mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.2, 8), mat('#888'), 0.55, 0.36, 2.1, g); ex.rotation.x = Math.PI / 2;
  blobShadow(g, 2.8, 5.0, 0.6);
  g.userData.wheels = wheels; g.userData.tails = tails;
  g.userData.setBrake = (on) => { for (const t of tails) t.material = on ? t.userData.on : t.userData.off; };
  // fari anteriori (per il fascio notturno)
  return g;
}

export function makeWorks() {
  const g = new THREE.Group();
  mesh(new THREE.BoxGeometry(2.4, 0.7, 0.18), mat('#f4f0e6'), 0, 0.95, 0, g);
  for (let i = 0; i < 4; i++) { const s = mesh(new THREE.BoxGeometry(0.3, 0.72, 0.2), mat('#e23b2e'), -0.9 + i * 0.6, 0.95, 0, g); s.rotation.z = 0.0; }
  for (const sx of [-1, 1]) { mesh(new THREE.BoxGeometry(0.1, 0.9, 0.1), mat('#555'), sx * 1.0, 0.45, 0, g); mesh(new THREE.BoxGeometry(0.5, 0.08, 0.6), mat('#555'), sx * 1.0, 0.04, 0, g); }
  const lamp = mesh(new THREE.SphereGeometry(0.12, 8, 6), glow('#ffb02e'), 0, 1.42, 0, g);
  g.userData.lamp = lamp;
  blobShadow(g, 2.8, 1.6, 0.4);
  return g;
}
export function makeRock() {
  const g = new THREE.Group();
  const r = mesh(new THREE.DodecahedronGeometry(1.0, 0), mat('#6d6a66'), 0, 0.7, 0, g); r.scale.set(1.1, 0.8, 0.95); r.rotation.set(0.3, 0.5, 0.1);
  const r2 = mesh(new THREE.DodecahedronGeometry(0.55, 0), mat('#7d7a75'), 0.8, 0.4, 0.3, g);
  blobShadow(g, 2.8, 2.4, 0.45);
  return g;
}
let _oilTex = null;
export function makeOil() {
  if (!_oilTex) {
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
    const g = x.createRadialGradient(64, 64, 10, 64, 64, 62); g.addColorStop(0, 'rgba(15,10,30,.95)'); g.addColorStop(0.7, 'rgba(25,15,45,.8)'); g.addColorStop(1, 'rgba(25,15,45,0)');
    x.fillStyle = g; x.beginPath(); x.ellipse(64, 64, 60, 50, 0.3, 0, Math.PI * 2); x.fill();
    x.fillStyle = 'rgba(150,110,255,.28)'; x.beginPath(); x.ellipse(50, 55, 22, 12, 0.4, 0, Math.PI * 2); x.fill();
    x.fillStyle = 'rgba(90,200,220,.22)'; x.beginPath(); x.ellipse(80, 75, 16, 9, -0.3, 0, Math.PI * 2); x.fill();
    _oilTex = new THREE.CanvasTexture(c);
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 3.6), new THREE.MeshBasicMaterial({ map: _oilTex, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.04;
  const g = new THREE.Group(); g.add(m); return g;
}

export function makeCapsule() {
  const g = new THREE.Group();
  const half1 = new THREE.CapsuleGeometry(0.32, 0.45, 4, 12);
  const a = mesh(half1, new THREE.MeshLambertMaterial({ color: '#f7f3e6' }), 0, 0, 0, g);
  // due metà: uso cilindro + sfere
  g.remove(a);
  const c1 = mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.5, 14), new THREE.MeshLambertMaterial({ color: '#fbf8ee' }), 0, 0.25, 0, g);
  const s1 = mesh(new THREE.SphereGeometry(0.32, 14, 10), new THREE.MeshLambertMaterial({ color: '#fbf8ee' }), 0, 0.5, 0, g);
  const c2 = mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.5, 14), new THREE.MeshLambertMaterial({ color: '#2fbf5a', emissive: '#0d4a20' }), 0, -0.25, 0, g);
  const s2 = mesh(new THREE.SphereGeometry(0.32, 14, 10), new THREE.MeshLambertMaterial({ color: '#2fbf5a', emissive: '#0d4a20' }), 0, -0.5, 0, g);
  g.rotation.z = Math.PI / 2.6;
  const outer = new THREE.Group(); outer.add(g);
  // alone
  const halo = new THREE.Mesh(new THREE.SphereGeometry(1.1, 12, 10), new THREE.MeshBasicMaterial({ color: '#7dffb0', transparent: true, opacity: 0.22, depthWrite: false }));
  outer.add(halo);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.15, 24), new THREE.MeshBasicMaterial({ color: '#9dffc0', transparent: true, opacity: 0.7, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = -0.9; outer.add(ring);
  outer.userData.inner = g;
  return outer;
}
