import * as THREE from './vendor/three.module.js';
import { roundedBox, mat, shadowTex } from './models.js';

function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.anisotropy = 4;
  return t;
}

// texture della strada: asfalto pulito con grana leggera (le strisce sono geometria 3D nitida)
function roadTexture(night) {
  return canvasTex(256, 256, (x, w, h) => {
    x.fillStyle = night ? '#333948' : '#484b54'; x.fillRect(0, 0, w, h);
    // leggere fasce di usura corsie
    const lw = w / 4;
    x.fillStyle = night ? 'rgba(0,0,0,.08)' : 'rgba(0,0,0,.05)';
    for (let l = 0; l < 4; l++) x.fillRect(l * lw + lw * 0.22, 0, lw * 0.56, h);
    for (let i = 0; i < 1800; i++) {
      const v = Math.random();
      x.fillStyle = v < 0.5 ? 'rgba(255,255,255,.03)' : 'rgba(0,0,0,.055)';
      x.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
  }, true);
}

function facadeTexture(base, night, rows, cols) {
  return canvasTex(128, 256, (x, w, h) => {
    x.fillStyle = base; x.fillRect(0, 0, w, h);
    x.fillStyle = 'rgba(0,0,0,.08)'; x.fillRect(0, h - 30, w, 30);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const wx = 12 + c * ((w - 24) / cols), wy = 12 + r * ((h - 50) / rows);
      const ww = (w - 24) / cols - 10, wh = (h - 50) / rows - 14;
      const lit = Math.random() < (night ? 0.55 : 0.0);
      x.fillStyle = night ? (lit ? '#ffd98a' : '#1c2338') : '#3d5a78';
      x.fillRect(wx, wy, ww, wh);
      if (!night) { x.fillStyle = 'rgba(255,255,255,.25)'; x.fillRect(wx, wy, ww, wh * 0.35); }
      // persiane
      if (!night && Math.random() < 0.5) { x.fillStyle = '#3f6b3a'; x.fillRect(wx - 5, wy, 4, wh); x.fillRect(wx + ww + 1, wy, 4, wh); }
    }
    // portone
    x.fillStyle = night ? '#2a2030' : '#5a3a22'; x.fillRect(w / 2 - 12, h - 30, 24, 30);
  });
}

export function buildWorld(scene, theme) {
  const night = theme === 'coast';
  const root = new THREE.Group(); scene.add(root);
  const ROAD_W = 13.6;
  const disposables = []; let seaRef = null;

  // cielo
  const skyTex = canvasTex(8, 256, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h);
    if (night) { g.addColorStop(0, '#050a1e'); g.addColorStop(0.55, '#14204a'); g.addColorStop(1, '#2c3a66'); }
    else { g.addColorStop(0, '#2f86e0'); g.addColorStop(0.55, '#7fc0f2'); g.addColorStop(1, '#d8eefb'); }
    x.fillStyle = g; x.fillRect(0, 0, w, h);
  });
  scene.background = skyTex;
  scene.fog = new THREE.Fog(night ? '#1a2448' : '#cfe6f5', night ? 90 : 110, night ? 280 : 330);

  // sole / luna
  const orb = new THREE.Mesh(new THREE.SphereGeometry(night ? 9 : 12, 20, 14), new THREE.MeshBasicMaterial({ color: night ? '#f6f1cf' : '#fff6c8', fog: false }));
  orb.position.set(night ? 60 : -70, night ? 70 : 90, -300); root.add(orb);
  if (night) {
    const halo = new THREE.Mesh(new THREE.SphereGeometry(16, 20, 14), new THREE.MeshBasicMaterial({ color: '#f6f1cf', transparent: true, opacity: 0.15, fog: false }));
    halo.position.copy(orb.position); root.add(halo);
    // stelle
    const n = 300, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { pos[i * 3] = (Math.random() - 0.5) * 700; pos[i * 3 + 1] = 40 + Math.random() * 250; pos[i * 3 + 2] = -350 - Math.random() * 50; }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    root.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: '#ffffff', size: 1.6, fog: false })));
  } else {
    // nuvole
    const cloudMat = new THREE.MeshLambertMaterial({ color: '#ffffff', fog: false });
    for (let i = 0; i < 7; i++) {
      const c = new THREE.Group();
      for (let k = 0; k < 4; k++) { const s = new THREE.Mesh(new THREE.SphereGeometry(6 + Math.random() * 5, 10, 8), cloudMat); s.position.set(k * 7 - 10, Math.random() * 2, 0); s.scale.y = 0.6; c.add(s); }
      c.position.set(-160 + i * 50, 55 + Math.random() * 30, -320); root.add(c);
    }
  }

  // luci
  const hemi = new THREE.HemisphereLight(night ? '#6a7cb0' : '#cfe6ff', night ? '#2a2a38' : '#8a7a60', night ? 1.6 : 1.1); root.add(hemi);
  const sun = new THREE.DirectionalLight(night ? '#9fb4ff' : '#fff1d6', night ? 0.7 : 2.2);
  sun.position.set(-30, 60, 20); root.add(sun);
  const heroLight = new THREE.PointLight('#ffe2b0', night ? 60 : 0, 40, 1.6); heroLight.position.set(0, 6, 4); root.add(heroLight);
  const frontLight = new THREE.SpotLight('#fff0c8', night ? 70 : 0, 90, 0.55, 0.6, 1.2); frontLight.position.set(0, 2, -1); frontLight.target.position.set(0, 0, -40); root.add(frontLight); root.add(frontLight.target);
  if (night) { const fill = new THREE.DirectionalLight('#ffd9a0', 0.25); fill.position.set(20, 20, 30); root.add(fill); }

  // strada
  const rTex = roadTexture(night);
  const ROAD_LEN = 700;
  rTex.repeat.set(1, ROAD_LEN / 8);
  const road = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_W, ROAD_LEN), new THREE.MeshLambertMaterial({ map: rTex, emissive: night ? '#3c4258' : '#000000', emissiveMap: night ? rTex : null, emissiveIntensity: night ? 0.75 : 0 }));
  road.rotation.x = -Math.PI / 2; road.position.set(0, 0, -ROAD_LEN / 2 + 40); root.add(road);

  // segnaletica orizzontale 3D nitida fino all'orizzonte (nessuna sfocatura da mipmap)
  const markMat = new THREE.MeshBasicMaterial({ color: night ? '#e5dfb8' : '#f7f7f5', polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  for (const sx of [-1, 1]) {
    const edge = new THREE.Mesh(new THREE.PlaneGeometry(0.22, ROAD_LEN), markMat);
    edge.rotation.x = -Math.PI / 2;
    edge.position.set(sx * (ROAD_W / 2 - 0.28), 0.02, -ROAD_LEN / 2 + 40);
    root.add(edge);
  }
  const DASH_STEP = 10, N_DASH = 38;
  const dashGeo = new THREE.PlaneGeometry(0.18, 3.6);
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
        _dummy.updateMatrix();
        dashInst.setMatrixAt(idx++, _dummy.matrix);
      }
    }
    dashInst.instanceMatrix.needsUpdate = true;
  }
  updateDashes(0);

  const scrollers = []; // oggetti che scorrono e si ripetono
  const SEG = 24; // lunghezza segmento scenario

  if (!night) {
    // marciapiedi
    for (const sx of [-1, 1]) {
      const sw = new THREE.Mesh(new THREE.PlaneGeometry(5, ROAD_LEN), new THREE.MeshLambertMaterial({ color: '#c9c1b0' }));
      sw.rotation.x = -Math.PI / 2; sw.position.set(sx * (ROAD_W / 2 + 2.5), 0.12, -ROAD_LEN / 2 + 40); root.add(sw);
      const curb = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.14, ROAD_LEN), mat('#e2dccd'));
      curb.position.set(sx * (ROAD_W / 2 + 0.15), 0.07, -ROAD_LEN / 2 + 40); root.add(curb);
      // terreno oltre
      const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, ROAD_LEN), new THREE.MeshLambertMaterial({ color: '#b7ad98' }));
      ground.rotation.x = -Math.PI / 2; ground.position.set(sx * (ROAD_W / 2 + 105), 0.05, -ROAD_LEN / 2 + 40); root.add(ground);
    }
    // palazzi ai lati
    const colors = ['#e2a07a', '#e8c77e', '#d98b6a', '#c9d6a3', '#e6b89c', '#d7a3a3', '#f0d9a0'];
    const facades = colors.map(c => new THREE.MeshLambertMaterial({ map: facadeTexture(c, false, 4, 3) }));
    const N = 22;
    for (const sx of [-1, 1]) {
      for (let i = 0; i < N; i++) {
        const w = 12 + Math.random() * 6, h = 12 + Math.random() * 16, d = 14 + Math.random() * 6;
        const f = facades[(Math.random() * facades.length) | 0];
        const side = f;
        const m = [side, side, mat('#b0705a'), mat('#b0705a'), side, side];
        const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
        const frontX = ROAD_W / 2 + 5.1 + Math.random() * 0.6;
        b.position.set(sx * (frontX + w / 2), h / 2, 0);
        const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 0.5, d + 0.6), mat('#9c5a42')); roof.position.y = h / 2 + 0.25; b.add(roof);
        const grp = new THREE.Group(); grp.add(b);
        // tende dei negozi attaccate alla facciata del palazzo
        if (Math.random() < 0.6) {
          const aw = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.24, d * 0.55), mat(['#d8402f', '#2f7fd8', '#3f9a4a', '#f0c030'][(Math.random() * 4) | 0]));
          aw.position.set(sx * (frontX - 0.65), 3.3, 0);
          aw.rotation.z = sx * 0.26;
          grp.add(aw);
        }
        grp.userData.z0 = i * SEG + (sx > 0 ? 0 : SEG / 2);
        grp.position.z = -grp.userData.z0;
        root.add(grp); scrollers.push({ obj: grp, span: N * SEG });
      }
    }
    // alberi, lampioni, auto parcheggiate sul marciapiede
    const treeTrunk = new THREE.CylinderGeometry(0.18, 0.25, 2.2, 6);
    const treeTop = new THREE.SphereGeometry(1.8, 8, 6);
    const NT = 16;
    for (const sx of [-1, 1]) for (let i = 0; i < NT; i++) {
      const grp = new THREE.Group();
      const kind = Math.random();
      if (kind < 0.55) {
        const t = new THREE.Mesh(treeTrunk, mat('#6b4a2a')); t.position.y = 1.1; grp.add(t);
        const top = new THREE.Mesh(treeTop, mat(Math.random() < 0.5 ? '#3f8f3a' : '#4f9f3f')); top.position.y = 3.2; top.scale.set(1, 1.25, 1); grp.add(top);
        const top2 = new THREE.Mesh(treeTop, mat('#5cb04a')); top2.position.set(0.6, 3.8, 0.3); top2.scale.set(0.7, 0.8, 0.7); grp.add(top2);
      } else if (kind < 0.8) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 6, 6), mat('#3a3f48')); pole.position.y = 3; grp.add(pole);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.1, 0.1), mat('#3a3f48')); arm.position.set(-sx * 0.8, 5.9, 0); grp.add(arm);
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), mat('#fff7d0')); lamp.position.set(-sx * 1.5, 5.75, 0); grp.add(lamp);
      } else {
        // auto parcheggiata parallela al marciapiede
        const col = ['#d94b3d', '#3d7fd9', '#e8e3d5', '#8a8f99', '#4faa5a'][(Math.random() * 5) | 0];
        const b = new THREE.Mesh(roundedBox(1.75, 0.62, 4.0, 0.22, 2), mat(col)); b.position.y = 0.62; grp.add(b);
        const cab = new THREE.Mesh(roundedBox(1.48, 0.56, 2.0, 0.22, 2), mat('#2c4a6e')); cab.position.set(0, 1.15, 0.1); grp.add(cab);
      }
      grp.position.set(sx * (ROAD_W / 2 + 2.2), 0.12, 0);
      grp.userData.z0 = i * (SEG * 1.3) + (sx > 0 ? 5 : 0);
      root.add(grp); scrollers.push({ obj: grp, span: NT * SEG * 1.3 });
    }
    // colline lontane
    for (let i = 0; i < 6; i++) {
      const hill = new THREE.Mesh(new THREE.SphereGeometry(60 + Math.random() * 40, 12, 8), new THREE.MeshLambertMaterial({ color: '#7fae7a', fog: true }));
      hill.position.set(-200 + i * 80, -25, -340); hill.scale.y = 0.5; root.add(hill);
    }
  } else {
    // costa di notte: mare a destra, scogliera a sinistra
    const seaTex = canvasTex(128, 256, (x, w, h) => {
      const g = x.createLinearGradient(0, 0, w, 0); g.addColorStop(0, '#0e2748'); g.addColorStop(1, '#061226');
      x.fillStyle = g; x.fillRect(0, 0, w, h);
      for (let i = 0; i < 60; i++) { x.fillStyle = 'rgba(170,210,255,' + (0.05 + Math.random() * 0.12) + ')'; x.fillRect(Math.random() * w, Math.random() * h, 10 + Math.random() * 30, 1.5); }
      // riflesso lunare
      x.fillStyle = 'rgba(246,241,207,.22)'; x.fillRect(w * 0.72, 0, 8, h);
    }, true);
    seaTex.repeat.set(1, ROAD_LEN / 30);
    seaRef = new THREE.Mesh(new THREE.PlaneGeometry(260, ROAD_LEN), new THREE.MeshLambertMaterial({ map: seaTex, emissive: '#0a1a33', emissiveIntensity: 0.6 }));
    seaRef.rotation.x = -Math.PI / 2; seaRef.position.set(ROAD_W / 2 + 6 + 130, -1.2, -ROAD_LEN / 2 + 40); root.add(seaRef);
    const beach = new THREE.Mesh(new THREE.PlaneGeometry(6, ROAD_LEN), new THREE.MeshLambertMaterial({ color: '#6b6252' }));
    beach.rotation.x = -Math.PI / 2; beach.position.set(ROAD_W / 2 + 3, -0.6, -ROAD_LEN / 2 + 40); root.add(beach);
    const cliff = new THREE.Mesh(new THREE.PlaneGeometry(120, ROAD_LEN), new THREE.MeshLambertMaterial({ color: '#23201d' }));
    cliff.rotation.x = -Math.PI / 2; cliff.position.set(-(ROAD_W / 2 + 60), 0.0, -ROAD_LEN / 2 + 40); root.add(cliff);

    // guard rail a destra
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.3, ROAD_LEN), mat('#aeb6c4'));
    rail.position.set(ROAD_W / 2 + 0.6, 0.75, -ROAD_LEN / 2 + 40); root.add(rail);
    // pali del guard rail che scorrono
    const NP = 40;
    for (let i = 0; i < NP; i++) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.8, 0.12), mat('#6d7484'));
      p.position.set(ROAD_W / 2 + 0.6, 0.4, 0); root.add(p); scrollers.push({ obj: p, span: NP * 6, z0: i * 6 });
    }
    // lampioni
    const NL = 14;
    const lampGlowTex = canvasTex(64, 64, (x) => { const g = x.createRadialGradient(32, 32, 2, 32, 32, 32); g.addColorStop(0, 'rgba(255,220,140,.8)'); g.addColorStop(1, 'rgba(255,220,140,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); });
    const poolTex = canvasTex(64, 64, (x) => { const g = x.createRadialGradient(32, 32, 2, 32, 32, 32); g.addColorStop(0, 'rgba(255,210,130,.45)'); g.addColorStop(1, 'rgba(255,210,130,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); });
    for (let i = 0; i < NL; i++) {
      const grp = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 7.5, 6), mat('#4a5060')); pole.position.y = 3.75; grp.add(pole);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 0.12), mat('#4a5060')); arm.position.set(1.0, 7.4, 0); grp.add(arm);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffe6a8' })); lamp.position.set(2.0, 7.25, 0); grp.add(lamp);
      const glowS = new THREE.Sprite(new THREE.SpriteMaterial({ map: lampGlowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); glowS.scale.set(5, 5, 1); glowS.position.copy(lamp.position); grp.add(glowS);
      const pool = new THREE.Mesh(new THREE.PlaneGeometry(16, 18), new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      pool.rotation.x = -Math.PI / 2; pool.position.set(3.5, 0.05, 0); grp.add(pool);
      grp.position.set(-(ROAD_W / 2 + 1.2), 0, 0);
      root.add(grp); scrollers.push({ obj: grp, span: NL * 28, z0: i * 28 });
    }
    // palme sul lato mare e rocce sulla scogliera
    const NPALM = 12;
    for (let i = 0; i < NPALM; i++) {
      const grp = new THREE.Group();
      if (i % 2 === 0) {
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.3, 6, 6), mat('#4a3a2a')); trunk.position.y = 3; trunk.rotation.z = 0.12; grp.add(trunk);
        for (let k = 0; k < 6; k++) {
          const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.55, 3.6, 4), mat('#1f4a33'));
          leaf.position.set(0.35, 6.0, 0); leaf.rotation.z = Math.PI / 2 + 0.35; leaf.rotation.y = k * Math.PI / 3;
          leaf.translateY(1.6);
          grp.add(leaf);
        }
        grp.position.set(ROAD_W / 2 + 3.2, -0.5, 0);
      } else {
        const r = new THREE.Mesh(new THREE.DodecahedronGeometry(2 + Math.random() * 2, 0), mat('#34302b')); r.position.y = 1; grp.add(r);
        const r2 = new THREE.Mesh(new THREE.DodecahedronGeometry(3 + Math.random() * 3, 0), mat('#2c2925')); r2.position.set(-5, 2, 3); grp.add(r2);
        grp.position.set(-(ROAD_W / 2 + 5), 0, 0);
      }
      root.add(grp); scrollers.push({ obj: grp, span: NPALM * 22, z0: i * 22 });
    }
    // promontorio lontano con luci
    const cape = new THREE.Mesh(new THREE.ConeGeometry(70, 40, 8), new THREE.MeshLambertMaterial({ color: '#0e1630' }));
    cape.position.set(120, 10, -340); root.add(cape);
  }

  // traguardo / casa
  const finish = new THREE.Group();
  {
    const tex = canvasTex(256, 32, (x, w, h) => { const n = 16; for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) { x.fillStyle = (i + j) % 2 ? '#111' : '#fff'; x.fillRect(i * w / n, j * h / 2, w / n, h / 2); } });
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_W, 1.6), new THREE.MeshBasicMaterial({ map: tex }));
    strip.rotation.x = -Math.PI / 2; strip.position.y = 0.02; finish.add(strip);
    for (const sx of [-1, 1]) { const post = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 6.5, 8), mat('#eeeeee')); post.position.set(sx * (ROAD_W / 2 + 0.8), 3.25, 0); finish.add(post); }
    const bannerTex = canvasTex(512, 96, (x, w, h) => { x.fillStyle = '#c8281e'; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; x.font = '900 64px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('🏠  CASA', w / 2, h / 2 + 2); });
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_W + 1.6, 1.8), new THREE.MeshBasicMaterial({ map: bannerTex, side: THREE.DoubleSide }));
    banner.position.y = 5.6; finish.add(banner);
    // casa dietro il traguardo
    const house = new THREE.Group();
    const hb = new THREE.Mesh(new THREE.BoxGeometry(8, 5, 6), mat(night ? '#8a7a66' : '#f0d2a0')); hb.position.y = 2.5; house.add(hb);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(6.2, 3, 4), mat('#b5503a')); roof.position.y = 6.5; roof.rotation.y = Math.PI / 4; house.add(roof);
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.6, 0.1), mat('#5a3a22')); door.position.set(0, 1.3, 3.05); house.add(door);
    for (const sx of [-1, 1]) { const win = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.2, 0.1), new THREE.MeshBasicMaterial({ color: '#ffe6a0' })); win.position.set(sx * 2.5, 3, 3.05); house.add(win); }
    house.position.set(-(ROAD_W / 2 + 9), 0, -14); finish.add(house);
    finish.visible = false;
    root.add(finish);
  }

  function update(dist, finishDist) {
    // texture asfalto e mare: scorrono verso la camera (+Z)
    rTex.offset.y = ((dist / 8) % 1 + 1) % 1;
    if (seaTexRef) seaTexRef.offset.y = ((dist / 30) % 1 + 1) % 1;
    updateDashes(dist);
    for (const s of scrollers) {
      const z0 = s.z0 != null ? s.z0 : s.obj.userData.z0;
      // raw cresce con dist: position.z cresce da (30 - span) fino a +30 (verso la camera), poi riparte in fondo
      const raw = ((z0 + dist) % s.span + s.span) % s.span;
      s.obj.position.z = (30 - s.span) + raw;
    }
    const rel = finishDist - dist;
    finish.visible = rel < 330 && rel > -30;
    finish.position.z = -rel;
  }
  const seaTexRef = night ? seaRef.material.map : null;
  return { root, update, night, sun, scrollers, dashZ };
}
