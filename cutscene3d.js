import * as THREE from './vendor/three.module.js';
import { roundedBox, mat, paint } from './models.js';

function makeTileTex(c1, c2) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = c1; x.fillRect(0, 0, 128, 128);
  x.fillStyle = c2;
  for (let r = 0; r < 4; r++) for (let col = 0; col < 4; col++) {
    if ((r + col) % 2 === 0) x.fillRect(col * 32 + 2, r * 32 + 2, 28, 28);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(4, 3);
  return t;
}

function makeWoodTex(c1, c2) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = c1; x.fillRect(0, 0, 128, 128);
  x.fillStyle = c2;
  for (let i = 0; i < 8; i++) x.fillRect(0, i * 16, 128, 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3, 3);
  return t;
}

function makeFaceTex() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  let lastKey = '';
  function draw(phase, t) {
    const key = phase === 'busy' ? 'busy' + ((t * 8) | 0) % 2 : phase;
    if (key === lastKey) return;
    lastKey = key;
    ctx.fillStyle = '#f2c49b';
    ctx.fillRect(0, 0, 256, 128);
    // centro faccia a u=0.5 (x=128)
    const cx = 128, cy = 66;
    ctx.strokeStyle = '#2a180d'; ctx.fillStyle = '#2a180d'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    if (phase === 'busy') {
      // occhi strizzati dallo sforzo
      ctx.beginPath(); ctx.moveTo(cx - 32, cy - 12); ctx.lineTo(cx - 12, cy - 4); ctx.lineTo(cx - 30, cy + 4); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx + 32, cy - 12); ctx.lineTo(cx + 12, cy - 4); ctx.lineTo(cx + 30, cy + 4); ctx.stroke();
      // guance rosse
      ctx.fillStyle = 'rgba(235,80,60,.45)';
      ctx.beginPath(); ctx.ellipse(cx - 34, cy + 12, 12, 8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(cx + 34, cy + 12, 12, 8, 0, 0, Math.PI * 2); ctx.fill();
      // bocca tesa
      ctx.fillStyle = '#7a251a';
      ctx.beginPath(); ctx.ellipse(cx, cy + 20, 10, 7 + (key.endsWith('1') ? 3 : 0), 0, 0, Math.PI * 2); ctx.fill();
    } else if (phase === 'sigh') {
      // occhi chiusi sereni
      ctx.beginPath(); ctx.arc(cx - 20, cy - 4, 10, 0, Math.PI); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx + 20, cy - 4, 10, 0, Math.PI); ctx.stroke();
      ctx.fillStyle = '#7a251a';
      ctx.beginPath(); ctx.ellipse(cx, cy + 20, 8, 12, 0, 0, Math.PI * 2); ctx.fill();
    } else if (phase === 'smile') {
      // occhi felici ad arco + sorrisone di sollievo
      ctx.beginPath(); ctx.arc(cx - 20, cy - 2, 10, Math.PI, 0); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx + 20, cy - 2, 10, Math.PI, 0); ctx.stroke();
      ctx.fillStyle = 'rgba(245,110,95,.42)';
      ctx.beginPath(); ctx.ellipse(cx - 34, cy + 10, 11, 7, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(cx + 34, cy + 10, 11, 7, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#7a251a';
      ctx.beginPath(); ctx.arc(cx, cy + 12, 22, 0.08, Math.PI - 0.08); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(cx - 17, cy + 13, 34, 6);
    } else {
      // corsa verso il WC: occhi spalancati
      ctx.beginPath(); ctx.arc(cx - 18, cy - 6, 6, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(cx + 18, cy - 6, 6, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(cx - 14, cy + 22); ctx.quadraticCurveTo(cx, cy + 12, cx + 14, cy + 22); ctx.stroke();
    }
    tex.needsUpdate = true;
  }
  draw('run', 0);
  return { tex, draw };
}

export function createCutscene3D() {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(46, 0.6, 0.1, 60);
  let builtWorld2 = null;
  let root = null;
  let hero = null, head = null, legL = null, legR = null, armL = null, armR = null;
  let puffs = [], stars = [], sighCloud = null, warmLight = null;
  const face = makeFaceTex();

  function build(world2) {
    if (root && builtWorld2 === world2) return;
    if (root) scene.remove(root);
    builtWorld2 = world2;
    root = new THREE.Group();
    scene.add(root);

    scene.background = new THREE.Color(world2 ? '#1a2742' : '#bfe3f7');

    // Luci calde da bagno
    root.add(new THREE.HemisphereLight(world2 ? '#8ba8e0' : '#ffffff', world2 ? '#3a3028' : '#b89a7a', 1.15));
    const key = new THREE.DirectionalLight(world2 ? '#ffe5b8' : '#fff7e4', 1.6);
    key.position.set(3, 7, 5); root.add(key);
    warmLight = new THREE.PointLight('#ffd86b', 0, 12, 1.5);
    warmLight.position.set(0, 3.2, 1.6); root.add(warmLight);

    // Pareti piastrellate + pavimento
    const wallTex = world2 ? makeTileTex('#293f63', '#314c75') : makeTileTex('#b4e2f8', '#d2f0fc');
    const wallMat = new THREE.MeshLambertMaterial({ map: wallTex });
    const backWall = new THREE.Mesh(new THREE.PlaneGeometry(10, 8), wallMat);
    backWall.position.set(0, 3.8, -1.5); root.add(backWall);
    const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), wallMat);
    leftWall.rotation.y = Math.PI / 2; leftWall.position.set(-3.2, 3.8, 1.5); root.add(leftWall);
    const rightWall = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), wallMat);
    rightWall.rotation.y = -Math.PI / 2; rightWall.position.set(3.2, 3.8, 1.5); root.add(rightWall);

    const floorTex = world2 ? makeWoodTex('#6b5342', '#574234') : makeWoodTex('#e4cca8', '#d0b58e');
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshLambertMaterial({ map: floorTex }));
    floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, 2); root.add(floor);

    // Tappetino da bagno
    const rug = new THREE.Mesh(roundedBox(1.8, 0.05, 1.1, 0.02, 1), mat(world2 ? '#3d6a9c' : '#e87858'));
    rug.position.set(0, 0.03, 1.25); root.add(rug);

    // Finestra sulla parete di fondo
    const winGrp = new THREE.Group();
    winGrp.position.set(1.45, 3.45, -1.46);
    const frameM = paint('#ffffff', { shininess: 40 });
    winGrp.add(new THREE.Mesh(new THREE.BoxGeometry(1.65, 1.95, 0.08), frameM));
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 1.72), new THREE.MeshBasicMaterial({ color: world2 ? '#0b1838' : '#7ac8f8' }));
    pane.position.z = 0.05; winGrp.add(pane);
    if (world2) {
      const moon = new THREE.Mesh(new THREE.CircleGeometry(0.18, 14), new THREE.MeshBasicMaterial({ color: '#f7f1c8' }));
      moon.position.set(0.32, 0.42, 0.06); winGrp.add(moon);
    } else {
      const sun = new THREE.Mesh(new THREE.CircleGeometry(0.20, 14), new THREE.MeshBasicMaterial({ color: '#fff3a8' }));
      sun.position.set(-0.28, 0.42, 0.06); winGrp.add(sun);
    }
    const barV = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.78, 0.06), frameM); barV.position.z = 0.06; winGrp.add(barV);
    const barH = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.08, 0.06), frameM); barH.position.z = 0.06; winGrp.add(barH);
    root.add(winGrp);

    // Lavandino + specchio a sinistra
    const porc = paint('#fbfbfd', { shininess: 95, specular: '#ffffff' });
    const chrome = paint('#d5dde8', { shininess: 120 });
    const sink = new THREE.Group(); sink.position.set(-2.2, 0, -0.5);
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 1.45, 12), porc); ped.position.y = 0.72; sink.add(ped);
    const basin = new THREE.Mesh(roundedBox(1.0, 0.30, 0.72, 0.12, 2), porc); basin.position.y = 1.50; sink.add(basin);
    const tap = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.28, 8), chrome); tap.position.set(0, 1.76, -0.22); sink.add(tap);
    const mirror = new THREE.Mesh(roundedBox(1.05, 1.35, 0.06, 0.03, 1), paint('#a8d8f0', { shininess: 140 })); mirror.position.set(0, 2.75, -0.92); sink.add(mirror);
    root.add(sink);

    // WC 3D al centro
    const wc = new THREE.Group(); wc.position.set(0, 0, -0.55);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.50, 0.62, 16), porc); base.position.set(0, 0.31, 0.22); wc.add(base);
    const bowl = new THREE.Mesh(roundedBox(1.10, 0.44, 1.18, 0.20, 3), porc); bowl.position.set(0, 0.72, 0.25); wc.add(bowl);
    const tank = new THREE.Mesh(roundedBox(1.02, 1.15, 0.48, 0.12, 2), porc); tank.position.set(0, 1.42, -0.44); wc.add(tank);
    const lid = new THREE.Mesh(roundedBox(0.96, 0.92, 0.10, 0.04, 2), porc); lid.position.set(0, 1.35, -0.14); lid.rotation.x = -0.12; wc.add(lid);
    const flush = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.08, 12), chrome); flush.position.set(0, 2.02, -0.44); wc.add(flush);
    // Porta carta igienica a destra
    const tp = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.24, 14), paint('#ffffff', { shininess: 20 }));
    tp.rotation.z = Math.PI / 2; tp.position.set(1.25, 1.15, -0.75); wc.add(tp);
    root.add(wc);

    // Personaggio 3D (stesso guidatore col cappellino rosso e maglietta blu!)
    hero = new THREE.Group();
    const shirtM = paint('#2a6fd8');
    const pantsM = mat('#323e58');
    const shoeM = mat('#382418');
    const skinM = paint('#f2c49b', { shininess: 20 });
    const capM = paint('#dc2e26');
    const brimM = paint('#a81d18');

    const torso = new THREE.Mesh(roundedBox(0.84, 0.92, 0.52, 0.20, 2), shirtM);
    torso.position.set(0, 1.36, 0); hero.add(torso);

    // Testa con faccia espressiva
    head = new THREE.Group(); head.position.set(0, 2.15, 0.02);
    const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.42, 18, 14), new THREE.MeshLambertMaterial({ map: face.tex }));
    headMesh.rotation.y = -Math.PI / 2; // porta u=0.5 davanti (+Z)
    head.add(headMesh);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.44, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.54), capM);
    cap.position.y = 0.04; head.add(cap);
    const brim = new THREE.Mesh(roundedBox(0.44, 0.07, 0.34, 0.03, 1), brimM);
    brim.position.set(0.18, 0.05, 0.34); brim.rotation.y = 0.3; head.add(brim);
    hero.add(head);

    armL = new THREE.Mesh(roundedBox(0.22, 0.68, 0.22, 0.08, 2), skinM); armL.position.set(-0.54, 1.24, 0.14); hero.add(armL);
    armR = new THREE.Mesh(roundedBox(0.22, 0.68, 0.22, 0.08, 2), skinM); armR.position.set(0.54, 1.24, 0.14); hero.add(armR);

    legL = new THREE.Group(); legL.position.set(-0.22, 0.86, 0.10);
    const l1 = new THREE.Mesh(roundedBox(0.26, 0.72, 0.26, 0.08, 2), pantsM); l1.position.y = -0.36; legL.add(l1);
    const s1 = new THREE.Mesh(roundedBox(0.28, 0.16, 0.42, 0.05, 1), shoeM); s1.position.set(0, -0.74, 0.08); legL.add(s1);
    hero.add(legL);

    legR = new THREE.Group(); legR.position.set(0.22, 0.86, 0.10);
    const l2 = new THREE.Mesh(roundedBox(0.26, 0.72, 0.26, 0.08, 2), pantsM); l2.position.y = -0.36; legR.add(l2);
    const s2 = new THREE.Mesh(roundedBox(0.28, 0.16, 0.42, 0.05, 1), shoeM); s2.position.set(0, -0.74, 0.08); legR.add(s2);
    hero.add(legR);

    root.add(hero);

    // Nuvoletta verde cartoon per la fase "sforzo"
    puffs = [];
    const puffGeo = new THREE.SphereGeometry(0.22, 10, 8);
    const puffMat = new THREE.MeshLambertMaterial({ color: '#9ee08a', transparent: true, opacity: 0.72 });
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(puffGeo, puffMat);
      m.visible = false; root.add(m); puffs.push(m);
    }

    // Nuvola soffice del sospiro "Ahhh..."
    sighCloud = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.55 }));
    sighCloud.visible = false; root.add(sighCloud);

    // Stelline dorate 3D che ruotano intorno alla testa nel sorriso finale
    stars = [];
    const starGeo = new THREE.OctahedronGeometry(0.16, 0);
    const starMat = new THREE.MeshBasicMaterial({ color: '#ffd43b' });
    for (let i = 0; i < 6; i++) {
      const s = new THREE.Mesh(starGeo, starMat);
      s.visible = false; root.add(s); stars.push(s);
    }
  }

  function render(renderer, aspect, t, world2) {
    build(!!world2);
    camera.aspect = aspect;
    camera.updateProjectionMatrix();

    // Timeline 5.2s: 0..0.9 corsa & seduta, 0.9..2.7 sforzo, 2.7..3.7 sospiro, 3.7..5.2 sorriso e stelle
    const runK = Math.min(1, t / 0.9);
    const ease = runK * runK * (3 - 2 * runK);
    let phase = 'run';
    if (t >= 0.9 && t < 2.7) phase = 'busy';
    else if (t >= 2.7 && t < 3.7) phase = 'sigh';
    else if (t >= 3.7) phase = 'smile';

    face.draw(phase, t);

    // Posizione e posa del personaggio
    if (runK < 1) {
      hero.position.set(-2.4 + 2.4 * ease, Math.abs(Math.sin(t * 16)) * 0.16, 0.25 - 0.35 * ease);
      hero.rotation.y = (1 - ease) * 0.9;
      legL.rotation.x = Math.sin(t * 16) * 0.6;
      legR.rotation.x = -Math.sin(t * 16) * 0.6;
      armL.rotation.x = -Math.sin(t * 16) * 0.5;
      armR.rotation.x = Math.sin(t * 16) * 0.5;
      head.rotation.set(0, 0, 0);
    } else {
      const shake = phase === 'busy' ? Math.sin(t * 36) * 0.035 : 0;
      const drop = phase === 'sigh' || phase === 'smile' ? -0.06 : 0;
      hero.position.set(shake, 0.04 + drop, -0.10);
      hero.rotation.y = 0;
      // Seduto sul WC: gambe piegate in avanti
      legL.rotation.x = -1.15; legR.rotation.x = -1.15;
      legL.position.set(-0.26, 0.88, 0.36); legR.position.set(0.26, 0.88, 0.36);
      armL.rotation.x = -0.45; armR.rotation.x = -0.45;
      head.rotation.x = phase === 'busy' ? 0.18 : phase === 'sigh' ? -0.22 : -0.06;
      head.rotation.z = phase === 'smile' ? Math.sin(t * 5) * 0.08 : 0;
    }

    // Puff verdi in fase sforzo
    for (let i = 0; i < puffs.length; i++) {
      const p = puffs[i];
      if (phase === 'busy' && t > 1.2) {
        p.visible = true;
        const k = ((t - 1.2) * 1.1 + i / puffs.length) % 1;
        const side = i % 2 ? 1 : -1;
        p.position.set(side * (0.55 + k * 0.75), 0.75 + k * 1.35, -0.15 + Math.sin(i + t) * 0.2);
        p.scale.setScalar(0.5 + k * 1.1);
      } else p.visible = false;
    }

    // Nuvola del sospiro
    if (phase === 'sigh') {
      const k = (t - 2.7) / 1.0;
      sighCloud.visible = true;
      sighCloud.position.set(0.35 + k * 0.55, 2.05 + k * 0.45, 0.55 + k * 0.3);
      sighCloud.scale.setScalar(0.5 + k * 1.1);
    } else sighCloud.visible = false;

    // Stelle dorate + luce calda nel sorriso finale
    const smileOn = phase === 'smile';
    warmLight.intensity = smileOn ? 18 : 0;
    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      s.visible = smileOn;
      if (smileOn) {
        const a = t * 2.6 + i * (Math.PI * 2 / stars.length);
        s.position.set(Math.cos(a) * 0.95, 2.55 + Math.sin(t * 4 + i) * 0.16, -0.05 + Math.sin(a) * 0.55);
        s.rotation.y = t * 4 + i; s.rotation.x = t * 2;
      }
    }

    // Camera 3D morbida che si avvicina leggermente
    const zoom = Math.min(1, t / 3.8);
    camera.position.set(0.25 - zoom * 0.15, 2.35 - zoom * 0.20, 5.2 - zoom * 1.0);
    camera.lookAt(0, 1.55, -0.35);
    if (renderer) renderer.render(scene, camera);
  }

  function resize(w, h) {
    camera.aspect = (w || 1) / (h || 1);
    camera.fov = w < h ? 52 : 44;
    camera.updateProjectionMatrix();
  }
  function update(t, world2) { render(null, camera.aspect, 1, t, world2); }

  return { scene, camera, resize, update, render };
}
