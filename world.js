import * as THREE from './vendor/three.module.js';
import { roundedBox, mat, paint } from './models.js';

function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.anisotropy = 4;
  return t;
}

// Texture asfalto pulito con usura corsie (la segnaletica è geometria 3D istanziata nitida)
function roadTexture(night) {
  return canvasTex(256, 256, (x, w, h) => {
    x.fillStyle = night ? '#313746' : '#454952'; x.fillRect(0, 0, w, h);
    const lw = w / 4;
    x.fillStyle = night ? 'rgba(0,0,0,.09)' : 'rgba(0,0,0,.055)';
    for (let l = 0; l < 4; l++) x.fillRect(l * lw + lw * 0.22, 0, lw * 0.56, h);
    for (let i = 0; i < 1800; i++) {
      const v = Math.random();
      x.fillStyle = v < 0.5 ? 'rgba(255,255,255,.032)' : 'rgba(0,0,0,.055)';
      x.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
  }, true);
}

// Facciata palazzo italiano: finestre con persiane, marcapiano e negozi al piano terra
function facadeTexture(base, rows, cols) {
  return canvasTex(128, 256, (x, w, h) => {
    x.fillStyle = base; x.fillRect(0, 0, w, h);
    // zoccolatura piano terra + vetrina negozio
    x.fillStyle = 'rgba(0,0,0,.10)'; x.fillRect(0, h - 42, w, 42);
    x.fillStyle = '#384b60'; x.fillRect(14, h - 34, w * 0.36, 30);
    x.fillStyle = 'rgba(255,235,190,.35)'; x.fillRect(16, h - 32, w * 0.32, 12);
    // portone
    x.fillStyle = '#5a361e'; x.fillRect(w * 0.60, h - 36, 26, 36);
    x.fillStyle = '#d4b068'; x.fillRect(w * 0.60 + 20, h - 18, 3, 4);
    // marcapiano
    x.fillStyle = 'rgba(255,255,255,.22)'; x.fillRect(0, h - 45, w, 3);
    // finestre piani superiori
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const wx = 12 + c * ((w - 24) / cols), wy = 14 + r * ((h - 68) / rows);
      const ww = (w - 24) / cols - 10, wh = (h - 68) / rows - 14;
      x.fillStyle = '#33506e'; x.fillRect(wx, wy, ww, wh);
      x.fillStyle = 'rgba(255,255,255,.26)'; x.fillRect(wx, wy, ww, wh * 0.35);
      // persiane verdi o marroni
      x.fillStyle = (r + c) % 2 ? '#3a6a38' : '#4a5a3a';
      x.fillRect(wx - 4, wy, 4, wh); x.fillRect(wx + ww, wy, 4, wh);
      // davanzale
      x.fillStyle = '#eee6d8'; x.fillRect(wx - 3, wy + wh, ww + 6, 3);
    }
  });
}

// Helper per gruppi istanziati che scorrono verso la camera (+Z cresce con dist)
function makeInstGroup(root, geo, material, items, span) {
  if (!items.length) return null;
  const inst = new THREE.InstancedMesh(geo, material, items.length);
  inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  inst.frustumCulled = false;
  const color = new THREE.Color();
  let hasCol = false;
  items.forEach((it, i) => {
    if (it.color) { hasCol = true; color.set(it.color); inst.setColorAt(i, color); }
  });
  if (hasCol && inst.instanceColor) inst.instanceColor.needsUpdate = true;
  root.add(inst);
  return { inst, items, span, lastZ: new Float32Array(items.length) };
}

export function buildWorld(scene, theme, roadW) {
  const night = theme === 'coast';
  const root = new THREE.Group(); scene.add(root);
  const ROAD_W = roadW || 10.6;
  const ROAD_LEN = 700;
  let seaRef = null;

  // Cielo
  const skyTex = canvasTex(8, 256, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h);
    if (night) { g.addColorStop(0, '#04091b'); g.addColorStop(0.55, '#121f48'); g.addColorStop(1, '#283966'); }
    else { g.addColorStop(0, '#2a82df'); g.addColorStop(0.55, '#7cc0f4'); g.addColorStop(1, '#d8eefc'); }
    x.fillStyle = g; x.fillRect(0, 0, w, h);
  });
  scene.background = skyTex;
  scene.fog = new THREE.Fog(night ? '#172348' : '#cfe7f7', night ? 85 : 105, night ? 265 : 310);

  // Sole / Luna
  const orb = new THREE.Mesh(new THREE.SphereGeometry(night ? 9 : 12, 18, 12), new THREE.MeshBasicMaterial({ color: night ? '#f7f1cd' : '#fff6c8', fog: false }));
  orb.position.set(night ? 58 : -68, night ? 68 : 88, -295); root.add(orb);
  if (night) {
    const halo = new THREE.Mesh(new THREE.SphereGeometry(16, 18, 12), new THREE.MeshBasicMaterial({ color: '#f7f1cd', transparent: true, opacity: 0.14, fog: false }));
    halo.position.copy(orb.position); root.add(halo);
    const n = 280, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { pos[i * 3] = (Math.random() - 0.5) * 680; pos[i * 3 + 1] = 35 + Math.random() * 240; pos[i * 3 + 2] = -345 - Math.random() * 40; }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    root.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: '#ffffff', size: 1.6, fog: false })));
  } else {
    // Nuvole istanziate (1 draw call)
    const cloudMat = new THREE.MeshLambertMaterial({ color: '#ffffff', fog: false });
    const cloudGeo = new THREE.SphereGeometry(7, 10, 8);
    const cloudInst = new THREE.InstancedMesh(cloudGeo, cloudMat, 21);
    const d0 = new THREE.Object3D();
    let ci = 0;
    for (let i = 0; i < 7; i++) {
      const bx = (i - 3) * 44 + (Math.random() - 0.5) * 18, by = 52 + Math.random() * 22, bz = -230 - Math.random() * 60;
      for (let k = 0; k < 3; k++) {
        d0.position.set(bx + (k - 1) * 7, by + (k === 1 ? 2 : 0), bz);
        d0.scale.set(1.2, 0.55, 0.85);
        d0.updateMatrix();
        cloudInst.setMatrixAt(ci++, d0.matrix);
      }
    }
    cloudInst.instanceMatrix.needsUpdate = true;
    root.add(cloudInst);
  }

  // Luci
  const hemi = new THREE.HemisphereLight(night ? '#6e84be' : '#eaf5ff', night ? '#262b3d' : '#7b6852', night ? 1.15 : 1.15);
  root.add(hemi);
  const sun = new THREE.DirectionalLight(night ? '#b8d0ff' : '#fff4d8', night ? 0.95 : 2.15);
  sun.position.set(-28, 58, 22); root.add(sun);
  const heroLight = new THREE.PointLight('#ffe2b0', night ? 55 : 0, 40, 1.6); heroLight.position.set(0, 6, 4); root.add(heroLight);
  const frontLight = new THREE.SpotLight('#fff0c8', night ? 68 : 0, 90, 0.55, 0.6, 1.2); frontLight.position.set(0, 2, -1); frontLight.target.position.set(0, 0, -40); root.add(frontLight); root.add(frontLight.target);
  if (night) { const fill = new THREE.DirectionalLight('#ffd9a0', 0.25); fill.position.set(20, 20, 30); root.add(fill); }

  // Strada
  const rTex = roadTexture(night);
  rTex.repeat.set(1, ROAD_LEN / 8);
  const road = new THREE.Mesh(
    new THREE.PlaneGeometry(ROAD_W, ROAD_LEN),
    new THREE.MeshLambertMaterial({ map: rTex, emissive: night ? '#383e54' : '#000000', emissiveMap: night ? rTex : null, emissiveIntensity: night ? 0.72 : 0 })
  );
  road.rotation.x = -Math.PI / 2; road.position.set(0, 0, -ROAD_LEN / 2 + 40); root.add(road);

  // Segnaletica orizzontale 3D nitida fino all'orizzonte
  const markMat = new THREE.MeshBasicMaterial({ color: night ? '#e5dfb8' : '#f8f8f5', polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  for (const sx of [-1, 1]) {
    const edge = new THREE.Mesh(new THREE.PlaneGeometry(0.20, ROAD_LEN), markMat);
    edge.rotation.x = -Math.PI / 2;
    edge.position.set(sx * (ROAD_W / 2 - 0.24), 0.02, -ROAD_LEN / 2 + 40);
    root.add(edge);
  }
  const DASH_STEP = 10, N_DASH = 36;
  const dashGeo = new THREE.PlaneGeometry(0.16, 3.6);
  dashGeo.rotateX(-Math.PI / 2);
  const dashInst = new THREE.InstancedMesh(dashGeo, markMat, N_DASH * 3);
  dashInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  dashInst.frustumCulled = false;
  root.add(dashInst);
  const _dummy = new THREE.Object3D();
  const dashZ = new Float32Array(N_DASH);
  function updateDashes(dist) {
    const shift = ((dist % DASH_STEP) + DASH_STEP) % DASH_STEP;
    const baseZ = 30 - N_DASH * DASH_STEP;
    const lw = ROAD_W / 4;
    let idx = 0;
    for (let i = 0; i < N_DASH; i++) {
      const z = baseZ + i * DASH_STEP + shift;
      dashZ[i] = z;
      for (let l = 1; l < 4; l++) {
        _dummy.position.set(-ROAD_W / 2 + l * lw, 0.025, z);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        dashInst.setMatrixAt(idx++, _dummy.matrix);
      }
    }
    dashInst.instanceMatrix.needsUpdate = true;
  }
  updateDashes(0);

  const scrollers = [];
  const instGroups = [];
  let pedGroup = null;
  let lighthouseBeam = null;

  if (!night) {
    // -------- MONDO 1: CITTÀ ITALIANA RICCA E ISTANZIATA --------
    for (const sx of [-1, 1]) {
      const sw = new THREE.Mesh(new THREE.PlaneGeometry(5.2, ROAD_LEN), new THREE.MeshLambertMaterial({ color: '#cfc6b4' }));
      sw.rotation.x = -Math.PI / 2; sw.position.set(sx * (ROAD_W / 2 + 2.6), 0.13, -ROAD_LEN / 2 + 40); root.add(sw);
      const curb = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, ROAD_LEN), mat('#e7e1d4'));
      curb.position.set(sx * (ROAD_W / 2 + 0.16), 0.08, -ROAD_LEN / 2 + 40); root.add(curb);
      const ground = new THREE.Mesh(new THREE.PlaneGeometry(180, ROAD_LEN), new THREE.MeshLambertMaterial({ color: '#b7ad98' }));
      ground.rotation.x = -Math.PI / 2; ground.position.set(sx * (ROAD_W / 2 + 95), 0.05, -ROAD_LEN / 2 + 40); root.add(ground);
    }

    // Strisce pedonali periodiche (1 draw call)
    const zebraItems = [];
    const ZEBRA_SPAN = 360;
    for (let z = 0; z < ZEBRA_SPAN; z += 90) {
      for (let s = -4; s <= 4; s++) {
        zebraItems.push({ x: s * 1.1, y: 0.022, z0: z, sx: 0.56, sy: 1, sz: 2.8 });
      }
    }
    const zGeo = new THREE.PlaneGeometry(1, 1); zGeo.rotateX(-Math.PI / 2);
    instGroups.push(makeInstGroup(root, zGeo, markMat, zebraItems, ZEBRA_SPAN));

    // Palazzi (raggruppati per 5 facciate condivise -> solo 5 InstancedMesh + dettagli istanziati!)
    const SEG = 22, NB = 18, B_SPAN = NB * SEG;
    const palette = ['#e4a27b', '#ecc97e', '#da8868', '#c8d6a2', '#e7b9a0'];
    const facadeMats = palette.map(c => new THREE.MeshLambertMaterial({ map: facadeTexture(c, 4, 3) }));
    const bBuckets = palette.map(() => []);
    const roofFlat = [], roofPitch = [], awnings = [], balconies = [], railings = [];
    const awnColors = ['#d8402f', '#2f7fd8', '#3c9a4a', '#e8a828'];

    for (const sx of [-1, 1]) {
      for (let i = 0; i < NB; i++) {
        const w = 11 + Math.random() * 5, h = 13 + Math.random() * 14, d = 15 + Math.random() * 5;
        const frontX = ROAD_W / 2 + 5.25;
        const z0 = i * SEG + (sx > 0 ? 0 : SEG * 0.5);
        const bi = (Math.random() * palette.length) | 0;
        bBuckets[bi].push({ x: sx * (frontX + w / 2), y: h / 2, z0, sx: w, sy: h, sz: d });

        // Tetti variati: a falde in terracotta o cornicione con parapetto
        if (Math.random() < 0.5) {
          roofPitch.push({ x: sx * (frontX + w / 2), y: h + 1.8, z0, sx: w * 0.72, sy: 3.6, sz: d * 0.72, ry: Math.PI / 4 });
        } else {
          roofFlat.push({ x: sx * (frontX + w / 2), y: h + 0.35, z0, sx: w + 0.6, sy: 0.7, sz: d + 0.6 });
        }
        // Tende da negozio attaccate alla facciata (nessuna barra sospesa!)
        if (Math.random() < 0.72) {
          awnings.push({
            x: sx * (frontX - 0.65), y: 3.4, z0,
            sx: 1.5, sy: 0.22, sz: d * 0.58, rz: sx * 0.28,
            color: awnColors[(Math.random() * awnColors.length) | 0]
          });
        }
        // Balconi con ringhiera attaccati alla facciata
        const floors = h > 19 ? [7.6, 12.6] : [7.6];
        for (const fy of floors) {
          if (Math.random() < 0.68) {
            balconies.push({ x: sx * (frontX - 0.45), y: fy, z0, sx: 1.0, sy: 0.22, sz: d * 0.38 });
            railings.push({ x: sx * (frontX - 0.90), y: fy + 0.52, z0, sx: 0.08, sy: 0.85, sz: d * 0.38 });
          }
        }
      }
    }
    const unitBox = new THREE.BoxGeometry(1, 1, 1);
    bBuckets.forEach((arr, bi) => {
      const g = makeInstGroup(root, unitBox, facadeMats[bi], arr, B_SPAN);
      if (g) instGroups.push(g);
    });
    instGroups.push(makeInstGroup(root, unitBox, mat('#a85b42'), roofFlat, B_SPAN));
    instGroups.push(makeInstGroup(root, new THREE.ConeGeometry(1, 1, 4), mat('#b65d40'), roofPitch, B_SPAN));
    instGroups.push(makeInstGroup(root, unitBox, new THREE.MeshLambertMaterial({ color: '#ffffff' }), awnings, B_SPAN));
    instGroups.push(makeInstGroup(root, unitBox, mat('#e4dac8'), balconies, B_SPAN));
    instGroups.push(makeInstGroup(root, unitBox, mat('#2d333d'), railings, B_SPAN));

    // Alberi, lampioni, auto parcheggiate (PARALLELE al marciapiede) e pedoni — TUTTO istanziato!
    const NT = 16, T_SPAN = NT * 24;
    const trunks = [], crowns = [], poles = [], arms = [], globes = [], parkBody = [], parkCab = [];
    const parkColors = ['#d94b3d', '#3a7ed9', '#ece6d8', '#7a8394', '#4da858', '#e6b832'];
    for (const sx of [-1, 1]) {
      for (let i = 0; i < NT; i++) {
        const z0 = i * 24 + (sx > 0 ? 6 : 0);
        const mod = i % 4;
        if (mod === 0 || mod === 2) {
          // Albero
          const tx = sx * (ROAD_W / 2 + 1.5);
          trunks.push({ x: tx, y: 1.25, z0, sx: 1, sy: 1, sz: 1 });
          crowns.push({ x: tx, y: 3.3, z0, sx: 1.15, sy: 1.35, sz: 1.15, color: mod === 0 ? '#3f913a' : '#4fa344' });
        } else if (mod === 1) {
          // Lampione
          const lx = sx * (ROAD_W / 2 + 1.1);
          poles.push({ x: lx, y: 3.1, z0, sx: 1, sy: 1, sz: 1 });
          arms.push({ x: lx - sx * 0.75, y: 6.0, z0, sx: 1.5, sy: 0.1, sz: 0.1 });
          globes.push({ x: lx - sx * 1.45, y: 5.85, z0, sx: 1, sy: 1, sz: 1 });
        } else {
          // Auto parcheggiata PARALLELA alla strada sul bordo del marciapiede
          const px = sx * (ROAD_W / 2 + 1.65);
          parkBody.push({ x: px, y: 0.56, z0, sx: 1, sy: 1, sz: 1, color: parkColors[(i + (sx > 0 ? 2 : 0)) % parkColors.length] });
          parkCab.push({ x: px, y: 1.08, z0: z0 + 0.1, sx: 1, sy: 1, sz: 1 });
        }
      }
    }
    instGroups.push(makeInstGroup(root, new THREE.CylinderGeometry(0.16, 0.22, 2.3, 6), mat('#6b4a2a'), trunks, T_SPAN));
    instGroups.push(makeInstGroup(root, new THREE.SphereGeometry(1.45, 8, 6), new THREE.MeshLambertMaterial({ color: '#ffffff' }), crowns, T_SPAN));
    instGroups.push(makeInstGroup(root, new THREE.CylinderGeometry(0.08, 0.11, 6.0, 6), mat('#3a3f48'), poles, T_SPAN));
    instGroups.push(makeInstGroup(root, unitBox, mat('#3a3f48'), arms, T_SPAN));
    instGroups.push(makeInstGroup(root, new THREE.SphereGeometry(0.24, 8, 6), new THREE.MeshBasicMaterial({ color: '#fff8d4' }), globes, T_SPAN));
    instGroups.push(makeInstGroup(root, roundedBox(1.65, 0.56, 3.8, 0.18, 2), new THREE.MeshPhongMaterial({ color: '#ffffff', shininess: 45 }), parkBody, T_SPAN));
    instGroups.push(makeInstGroup(root, roundedBox(1.40, 0.48, 1.9, 0.16, 2), paint('#2f4f74', { shininess: 80 }), parkCab, T_SPAN));

    // Pedoni che camminano sui marciapiedi (2 draw call: corpi + teste)
    const pedBody = [], pedHead = [];
    const pedColors = ['#e04538', '#2e78d4', '#f2b824', '#38a65c', '#c8509a', '#f2f0ec'];
    const PED_SPAN = 320;
    for (const sx of [-1, 1]) {
      for (let i = 0; i < 12; i++) {
        const z0 = i * (PED_SPAN / 12) + Math.random() * 14;
        const px = sx * (ROAD_W / 2 + 3.4 + (Math.random() - 0.5) * 0.9);
        const dir = Math.random() < 0.5 ? 1 : -1;
        pedBody.push({ x: px, y: 0.95, z0, sx: 1, sy: 1, sz: 1, color: pedColors[(Math.random() * pedColors.length) | 0], dir, phase: Math.random() * 6.28 });
        pedHead.push({ x: px, y: 1.62, z0, sx: 1, sy: 1, sz: 1, dir, phase: pedBody[pedBody.length - 1].phase });
      }
    }
    const pb = makeInstGroup(root, roundedBox(0.46, 0.86, 0.30, 0.12, 1), new THREE.MeshLambertMaterial({ color: '#ffffff' }), pedBody, PED_SPAN);
    const ph = makeInstGroup(root, new THREE.SphereGeometry(0.20, 8, 6), mat('#f0c29a'), pedHead, PED_SPAN);
    pedGroup = { pb, ph };

    // Colline liguri sullo sfondo (1 draw call)
    const hillGeo = new THREE.SphereGeometry(68, 10, 7);
    const hillInst = new THREE.InstancedMesh(hillGeo, new THREE.MeshLambertMaterial({ color: '#7fae7a', fog: true }), 6);
    for (let i = 0; i < 6; i++) {
      _dummy.position.set(-200 + i * 80, -25, -340);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(1.1, 0.5, 1.0);
      _dummy.updateMatrix();
      hillInst.setMatrixAt(i, _dummy.matrix);
    }
    hillInst.instanceMatrix.needsUpdate = true;
    root.add(hillInst);
  } else {
    // -------- MONDO 2: COSTA LIGURE DI NOTTE, RICCA E ISTANZIATA --------
    const seaTex = canvasTex(128, 256, (x, w, h) => {
      const g = x.createLinearGradient(0, 0, w, 0); g.addColorStop(0, '#0f2b50'); g.addColorStop(0.5, '#091b38'); g.addColorStop(1, '#040e20');
      x.fillStyle = g; x.fillRect(0, 0, w, h);
      for (let i = 0; i < 90; i++) {
        x.fillStyle = 'rgba(180,220,255,' + (0.06 + Math.random() * 0.14) + ')';
        x.fillRect(Math.random() * w, Math.random() * h, 10 + Math.random() * 34, 1.6);
      }
      // scia riflesso lunare brillante
      const mg = x.createLinearGradient(w * 0.55, 0, w * 0.85, 0);
      mg.addColorStop(0, 'rgba(248,242,200,0)'); mg.addColorStop(0.5, 'rgba(248,242,200,.32)'); mg.addColorStop(1, 'rgba(248,242,200,0)');
      x.fillStyle = mg; x.fillRect(w * 0.55, 0, w * 0.30, h);
    }, true);
    seaTex.repeat.set(1, ROAD_LEN / 26);
    seaRef = new THREE.Mesh(new THREE.PlaneGeometry(260, ROAD_LEN), new THREE.MeshLambertMaterial({ map: seaTex, emissive: '#0c203e', emissiveIntensity: 0.7 }));
    seaRef.rotation.x = -Math.PI / 2; seaRef.position.set(ROAD_W / 2 + 5.5 + 130, -1.2, -ROAD_LEN / 2 + 40); root.add(seaRef);

    const beach = new THREE.Mesh(new THREE.PlaneGeometry(5.5, ROAD_LEN), new THREE.MeshLambertMaterial({ color: '#585246' }));
    beach.rotation.x = -Math.PI / 2; beach.position.set(ROAD_W / 2 + 2.75, -0.5, -ROAD_LEN / 2 + 40); root.add(beach);
    const cliffFloor = new THREE.Mesh(new THREE.PlaneGeometry(120, ROAD_LEN), new THREE.MeshLambertMaterial({ color: '#201e1c' }));
    cliffFloor.rotation.x = -Math.PI / 2; cliffFloor.position.set(-(ROAD_W / 2 + 60), 0.0, -ROAD_LEN / 2 + 40); root.add(cliffFloor);

    // Guard rail dettagliato: doppia barra + pali e catarifrangenti istanziati (3 draw call totali)
    const railTop = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.28, ROAD_LEN), paint('#b8c2d2', { shininess: 70 }));
    railTop.position.set(ROAD_W / 2 + 0.55, 0.78, -ROAD_LEN / 2 + 40); root.add(railTop);
    const posts = [], refl = [];
    const NP = 42, P_SPAN = NP * 6;
    for (let i = 0; i < NP; i++) {
      posts.push({ x: ROAD_W / 2 + 0.58, y: 0.42, z0: i * 6, sx: 0.12, sy: 0.84, sz: 0.12 });
      if (i % 2 === 0) refl.push({ x: ROAD_W / 2 + 0.46, y: 0.80, z0: i * 6, sx: 0.05, sy: 0.14, sz: 0.22, color: '#ff4838' });
    }
    const unitBox = new THREE.BoxGeometry(1, 1, 1);
    instGroups.push(makeInstGroup(root, unitBox, mat('#6e7688'), posts, P_SPAN));
    instGroups.push(makeInstGroup(root, unitBox, new THREE.MeshBasicMaterial({ color: '#ffffff' }), refl, P_SPAN));

    // Lampioni notturni istanziati (pali, bracci, lampade, pozze di luce sull'asfalto)
    const NL = 14, L_SPAN = NL * 26;
    const poles = [], arms = [], bulbs = [], pools = [];
    const poolTex = canvasTex(64, 64, (x) => { const g = x.createRadialGradient(32, 32, 2, 32, 32, 32); g.addColorStop(0, 'rgba(255,212,132,.48)'); g.addColorStop(1, 'rgba(255,212,132,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); });
    for (let i = 0; i < NL; i++) {
      const z0 = i * 26, lx = -(ROAD_W / 2 + 1.1);
      poles.push({ x: lx, y: 3.75, z0, sx: 1, sy: 1, sz: 1 });
      arms.push({ x: lx + 1.0, y: 7.4, z0, sx: 2.2, sy: 0.12, sz: 0.12 });
      bulbs.push({ x: lx + 2.0, y: 7.25, z0, sx: 1, sy: 1, sz: 1 });
      pools.push({ x: lx + 4.2, y: 0.04, z0, sx: 14, sy: 16, sz: 1, rx: -Math.PI / 2 });
    }
    instGroups.push(makeInstGroup(root, new THREE.CylinderGeometry(0.09, 0.13, 7.5, 6), mat('#4a5060'), poles, L_SPAN));
    instGroups.push(makeInstGroup(root, unitBox, mat('#4a5060'), arms, L_SPAN));
    instGroups.push(makeInstGroup(root, new THREE.SphereGeometry(0.32, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffe8ad' }), bulbs, L_SPAN));
    instGroups.push(makeInstGroup(root, new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), pools, L_SPAN));

    // Scogliera rocciosa a sinistra + palme sul lato mare (tutte istanziate)
    const rocks = [], palmTrunks = [], palmTops = [];
    const C_SPAN = 280;
    for (let i = 0; i < 20; i++) {
      const z0 = i * (C_SPAN / 20);
      const s1 = 2.6 + Math.random() * 3.0;
      rocks.push({ x: -(ROAD_W / 2 + 4.5 + Math.random() * 3), y: s1 * 0.45, z0, sx: s1, sy: s1 * 1.1, sz: s1 * 1.2, ry: Math.random() * 3 });
      rocks.push({ x: -(ROAD_W / 2 + 10 + Math.random() * 5), y: s1 * 1.1, z0: z0 + 5, sx: s1 * 1.8, sy: s1 * 2.0, sz: s1 * 1.8, ry: Math.random() * 3 });
      if (i % 2 === 0) {
        const px = ROAD_W / 2 + 2.8;
        palmTrunks.push({ x: px, y: 2.6, z0, sx: 1, sy: 1, sz: 1, rz: 0.10 });
        palmTops.push({ x: px + 0.3, y: 5.5, z0, sx: 2.2, sy: 0.85, sz: 2.2 });
      }
    }
    instGroups.push(makeInstGroup(root, new THREE.DodecahedronGeometry(1, 0), mat('#302d2a'), rocks, C_SPAN));
    instGroups.push(makeInstGroup(root, new THREE.CylinderGeometry(0.16, 0.28, 5.6, 6), mat('#4b3a2a'), palmTrunks, C_SPAN));
    instGroups.push(makeInstGroup(root, new THREE.ConeGeometry(1, 1.4, 6), mat('#1c4a32'), palmTops, C_SPAN));

    // Promontorio lontano con luci del borgo sulla costa e faro
    const cape = new THREE.Mesh(new THREE.ConeGeometry(85, 46, 9), new THREE.MeshLambertMaterial({ color: '#0e1732' }));
    cape.position.set(115, 10, -320); root.add(cape);
    const cape2 = new THREE.Mesh(new THREE.ConeGeometry(60, 34, 8), new THREE.MeshLambertMaterial({ color: '#111d3a' }));
    cape2.position.set(62, 6, -295); root.add(cape2);
    // Luci calde del borgo costiero (1 draw call)
    const vn = 70, vpos = new Float32Array(vn * 3);
    for (let i = 0; i < vn; i++) {
      vpos[i * 3] = 35 + Math.random() * 110;
      vpos[i * 3 + 1] = 2 + Math.random() * 18;
      vpos[i * 3 + 2] = -275 - Math.random() * 45;
    }
    const vg = new THREE.BufferGeometry(); vg.setAttribute('position', new THREE.BufferAttribute(vpos, 3));
    root.add(new THREE.Points(vg, new THREE.PointsMaterial({ color: '#ffd984', size: 2.8, fog: false })));
    // Faro sul promontorio
    const lh = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.6, 12, 8), mat('#dde2ea'));
    lh.position.set(55, 16, -280); root.add(lh);
    lighthouseBeam = new THREE.Mesh(new THREE.SphereGeometry(2.2, 10, 8), new THREE.MeshBasicMaterial({ color: '#fff3b8', fog: false }));
    lighthouseBeam.position.set(55, 23, -280); root.add(lighthouseBeam);
  }

  // Traguardo / Casa
  const finish = new THREE.Group();
  {
    const tex = canvasTex(256, 32, (x, w, h) => { const n = 16; for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) { x.fillStyle = (i + j) % 2 ? '#111' : '#fff'; x.fillRect(i * w / n, j * h / 2, w / n, h / 2); } });
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_W, 1.6), new THREE.MeshBasicMaterial({ map: tex }));
    strip.rotation.x = -Math.PI / 2; strip.position.y = 0.03; finish.add(strip);
    for (const sx of [-1, 1]) { const post = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 6.5, 8), mat('#eeeeee')); post.position.set(sx * (ROAD_W / 2 + 0.8), 3.25, 0); finish.add(post); }
    const bannerTex = canvasTex(512, 96, (x, w, h) => { x.fillStyle = '#c8281e'; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; x.font = '900 64px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('🏠  CASA', w / 2, h / 2 + 2); });
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_W + 1.6, 1.8), new THREE.MeshBasicMaterial({ map: bannerTex, side: THREE.DoubleSide }));
    banner.position.y = 5.6; finish.add(banner);
    const house = new THREE.Group();
    const hb = new THREE.Mesh(new THREE.BoxGeometry(8, 5, 6), mat(night ? '#8a7a66' : '#f0d2a0')); hb.position.y = 2.5; house.add(hb);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(6.2, 3, 4), mat('#b5503a')); roof.position.y = 6.5; roof.rotation.y = Math.PI / 4; house.add(roof);
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.6, 0.1), mat('#5a3a22')); door.position.set(0, 1.3, 3.05); house.add(door);
    for (const sx of [-1, 1]) { const win = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.2, 0.1), new THREE.MeshBasicMaterial({ color: '#ffe6a0' })); win.position.set(sx * 2.5, 3, 3.05); house.add(win); }
    house.position.set(-(ROAD_W / 2 + 8), 0, -14); finish.add(house);
    finish.visible = false;
    root.add(finish);
  }

  function updateInstGroup(g, dist) {
    if (!g) return;
    const { inst, items, span, lastZ } = g;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const raw = ((it.z0 + dist) % span + span) % span;
      const z = (30 - span) + raw; // cresce con dist verso la camera (+Z)
      lastZ[i] = z;
      _dummy.position.set(it.x, it.y, z);
      _dummy.rotation.set(it.rx || 0, it.ry || 0, it.rz || 0);
      _dummy.scale.set(it.sx || 1, it.sy || 1, it.sz || 1);
      _dummy.updateMatrix();
      inst.setMatrixAt(i, _dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
  }

  const seaTexRef = night ? seaRef.material.map : null;

  function update(dist, finishDist) {
    rTex.offset.y = ((dist / 8) % 1 + 1) % 1;
    if (seaTexRef) seaTexRef.offset.y = ((dist / 26) % 1 + 1) % 1;
    updateDashes(dist);
    for (const g of instGroups) updateInstGroup(g, dist);
    if (pedGroup) {
      // Pedoni: scorrono verso la camera con leggero passo animato
      const { pb, ph } = pedGroup;
      for (let i = 0; i < pb.items.length; i++) {
        const it = pb.items[i];
        const raw = ((it.z0 + dist) % pb.span + pb.span) % pb.span;
        const z = (30 - pb.span) + raw;
        pb.lastZ[i] = z; ph.lastZ[i] = z;
        const bob = Math.abs(Math.sin(dist * 0.6 + it.phase)) * 0.08;
        _dummy.position.set(it.x, it.y + bob, z);
        _dummy.rotation.set(0, 0, Math.sin(dist * 0.6 + it.phase) * 0.06);
        _dummy.scale.set(1, 1, 1); _dummy.updateMatrix();
        pb.inst.setMatrixAt(i, _dummy.matrix);
        _dummy.position.set(it.x, 1.62 + bob, z);
        _dummy.rotation.set(0, 0, 0); _dummy.updateMatrix();
        ph.inst.setMatrixAt(i, _dummy.matrix);
      }
      pb.inst.instanceMatrix.needsUpdate = true;
      ph.inst.instanceMatrix.needsUpdate = true;
    }
    if (lighthouseBeam) {
      const s = 0.8 + 0.5 * Math.max(0, Math.sin(dist * 0.08));
      lighthouseBeam.scale.setScalar(s);
    }
    for (const s of scrollers) {
      const z0 = s.z0 != null ? s.z0 : s.obj.userData.z0;
      const raw = ((z0 + dist) % s.span + s.span) % s.span;
      s.obj.position.z = (30 - s.span) + raw;
    }
    const rel = finishDist - dist;
    finish.visible = rel < 330 && rel > -30;
    finish.position.z = -rel;
  }

  return { root, update, night, sun, scrollers, instGroups, dashZ };
}
