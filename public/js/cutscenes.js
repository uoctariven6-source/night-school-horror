// 「어둠의 학교」 — opening / ending 3D cinematic cutscenes (camera moves, subtitles, effects).
import * as THREE from '../vendor/three.module.min.js';
import { T, makeCanvas, makeRng } from './textures.js';
import { createHumanFigure } from './ghosts.js';

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smooth = (t) => { t = clamp01(t); return t * t * (3 - 2 * t); };
function lerp(a, b, t) { return a + (b - a) * t; }

function makeTextTexture(text, { w = 512, h = 128, bg = '#10161c', fg = '#cfd8d8', font = 'bold 56px "Apple SD Gothic Neo","Malgun Gothic",sans-serif', glow = null } = {}) {
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = fg; ctx.font = font; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if (glow) { ctx.shadowColor = glow; ctx.shadowBlur = 20; }
  ctx.fillText(text, w / 2, h / 2 + 4);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function repTex(tex, rx, ry) {
  const t = tex.clone(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.needsUpdate = true; return t;
}
function keyframeCam(keys, p) {
  // keys: [[t, [x,y,z], [lx,ly,lz]], ...]
  let i = 0;
  while (i < keys.length - 2 && p > keys[i + 1][0]) i++;
  const a = keys[i], b = keys[i + 1];
  const k = smooth((p - a[0]) / Math.max(1e-5, b[0] - a[0]));
  const pos = [lerp(a[1][0], b[1][0], k), lerp(a[1][1], b[1][1], k), lerp(a[1][2], b[1][2], k)];
  const look = [lerp(a[2][0], b[2][0], k), lerp(a[2][1], b[2][1], k), lerp(a[2][2], b[2][2], k)];
  return { pos, look };
}

// ====================================================================== OPENING
export const OPENING_SUBS = [
  { t0: 0.00, t1: 0.17, text: '그날 밤. 나는 세 살 동생과 크게 다퉜다.' },
  { t0: 0.17, t1: 0.34, text: '“저리 가! 엄마한테 다 이를 거야!”' },
  { t0: 0.34, t1: 0.52, text: '동생은 울면서 어두운 학교 안으로 뛰어들어갔다…' },
  { t0: 0.52, t1: 0.70, text: '“동생이… 혼자 들어갔어?”' },
  { t0: 0.70, t1: 0.88, text: '학교는 칠흑처럼 어두웠고, 안에서 작은 발소리가 들렸다.' },
  { t0: 0.88, t1: 1.01, text: '1장 — 어둠의 학교' }
];

export function createOpeningScene() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x04070d);
  scene.fog = new THREE.FogExp2(0x050a14, 0.032);
  const camera = new THREE.PerspectiveCamera(52, 16 / 9, 0.1, 200);
  const rng = makeRng(777);

  // --- lighting
  const hemi = new THREE.HemisphereLight(0x27406a, 0x05070c, 0.55);
  scene.add(hemi);
  const moon = new THREE.DirectionalLight(0x7fa8e0, 0.55);
  moon.position.set(-8, 16, 8); scene.add(moon);
  const lamp = new THREE.PointLight(0x4da6ff, 3.2, 22, 1.8);
  lamp.position.set(-2.6, 4.4, 2.8); scene.add(lamp);

  // --- wet asphalt ground
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 60), new THREE.MeshStandardMaterial({
    map: repTex(T.floor('concrete').map, 16, 12), roughnessMap: repTex(T.floor('concrete').roughnessMap, 16, 12),
    roughness: 0.55, metalness: 0.35, color: 0x6a7480
  }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(0, 0, -6); scene.add(ground);
  // puddles reflecting cold light
  const puddleMat = new THREE.MeshStandardMaterial({ color: 0x0c1622, roughness: 0.03, metalness: 0.5, transparent: true, opacity: 0.85 });
  for (let i = 0; i < 8; i++) {
    const p = new THREE.Mesh(new THREE.CircleGeometry(0.6 + rng() * 1.1, 20), puddleMat);
    p.rotation.x = -Math.PI / 2; p.scale.y = 0.55; p.position.set((rng() - 0.5) * 10, 0.012, 4 + rng() * 5 - 6); scene.add(p);
  }

  // --- school building facade at z=-10
  const wallKind = T.wall('lobby');
  const facade = new THREE.Mesh(new THREE.BoxGeometry(18, 10, 5), new THREE.MeshStandardMaterial({
    map: repTex(wallKind.map, 6, 3), bumpMap: repTex(wallKind.bumpMap, 6, 3), bumpScale: 0.4, roughness: 0.92, color: 0x8a9098
  }));
  facade.position.set(0, 5, -12.5); scene.add(facade);
  // entrance recess + dark doorway
  const doorway = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3.2, 0.4), new THREE.MeshStandardMaterial({ color: 0x05080c, roughness: 0.9 }));
  doorway.position.set(0, 1.6, -9.9); scene.add(doorway);
  const doorGlow = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 2.4), new THREE.MeshBasicMaterial({ color: 0x1a3448 }));
  doorGlow.position.set(0, 1.35, -9.68); scene.add(doorGlow);
  // steps
  for (let i = 0; i < 3; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(4 - i * 0.4, 0.16, 0.5), new THREE.MeshStandardMaterial({ color: 0x3a4046, roughness: 0.8 })); s.position.set(0, 0.08 + i * 0.16, -9.2 + i * 0.45); scene.add(s); }
  // school sign
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 1.0), new THREE.MeshBasicMaterial({ map: makeTextTexture('어등중학교', { w: 768, h: 160, bg: '#0c1218', fg: '#9fb0b4', font: 'bold 96px "Apple SD Gothic Neo","Malgun Gothic",sans-serif', glow: '#2a6a8a' }), toneMapped: false }));
  sign.position.set(0, 6.2, -9.86); scene.add(sign);
  // windows grid (some dim, one eerily flickering)
  const winTex = T.window();
  const winMats = [];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 8; c++) {
    const lit = (r === 1 && c === 5);
    const mat = new THREE.MeshStandardMaterial({ map: winTex, emissive: new THREE.Color(lit ? 0x6fc8ff : 0x24486a), emissiveMap: winTex, emissiveIntensity: lit ? 1.5 : 0.32, color: 0x223244, roughness: 0.15 });
    if (lit) winMats.push(mat);
    const w = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.5), mat);
    w.position.set(-7 + c * 2.0, 5.4 + r * 0 + (r === 0 ? 2.6 : 0) - 0, -9.97);
    // rows: ground floor 2.6? place rows at y 2.6, 5.4, 8.2? building height 10 → rows 2.6,5.6,8.0 max; use r-based y
    w.position.y = [2.4, 5.4, 8.0][r];
    w.position.x = -7.3 + c * 2.08;
    if (r === 0 && (c === 3 || c === 4)) { w.visible = false; }
    scene.add(w);
  }

  // --- gate pillars & iron fence
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0x565c60, roughness: 0.9 });
  for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.7, 2.9, 0.7), pillarMat); p.position.set(s * 1.9, 1.45, 1.4); scene.add(p); const cap = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.2, 0.9), pillarMat); cap.position.set(s * 1.9, 2.98, 1.4); scene.add(cap); }
  const gateSign = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.34), new THREE.MeshBasicMaterial({ map: makeTextTexture('어둠의 학교', { w: 512, h: 128, bg: '#1a1410', fg: '#d8c8a8', font: 'bold 60px "Apple SD Gothic Neo","Malgun Gothic",sans-serif' }) }));
  gateSign.position.set(0, 2.9, 1.78); gateSign.rotation.x = 0.05; scene.add(gateSign);
  // fence
  const fenceMat = new THREE.MeshStandardMaterial({ color: 0x161c20, roughness: 0.6, metalness: 0.7 });
  for (const s of [-1, 1]) {
    for (let i = 0; i < 26; i++) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.2, 6), fenceMat);
      bar.position.set(s * (2.4 + i * 0.5), 1.1, 1.4); scene.add(bar);
    }
    const railTop = new THREE.Mesh(new THREE.BoxGeometry(13, 0.07, 0.07), fenceMat); railTop.position.set(s * 8.7, 2.1, 1.4); scene.add(railTop);
    const railMid = new THREE.Mesh(new THREE.BoxGeometry(13, 0.07, 0.07), fenceMat); railMid.position.set(s * 8.7, 0.4, 1.4); scene.add(railMid);
  }
  // gate leaf open inward (one side creaking)
  const gateLeaf = new THREE.Group(); gateLeaf.position.set(1.9, 0, 1.4); gateLeaf.rotation.y = 1.1; scene.add(gateLeaf);
  for (let i = 0; i < 10; i++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 2.2, 6), fenceMat); b.position.set(0.25 + i * 0.19, 1.1, 0); gateLeaf.add(b); }
  { const rt = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.07, 0.07), fenceMat); rt.position.set(1.1, 2.1, 0); gateLeaf.add(rt); const rm = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.07, 0.07), fenceMat); rm.position.set(1.1, 0.4, 0); gateLeaf.add(rm); }

  // --- street lamp
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 4.6, 10), fenceMat); pole.position.set(-2.6, 2.3, 2.8); scene.add(pole);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.07, 0.07), fenceMat); arm.position.set(-2.2, 4.55, 2.8); scene.add(arm);
  const lampHead = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.12, 0.25), new THREE.MeshStandardMaterial({ color: 0x2a3236, emissive: 0x9fe0ff, emissiveIntensity: 2.4, roughness: 0.4 })); lampHead.position.set(-1.85, 4.48, 2.8); scene.add(lampHead);

  // --- characters
  const brother = createHumanFigure({ height: 1.76, jacketColor: 0x18202e, skinColor: 0xb8c2c6 });
  brother.position.set(0.9, 0, 4.4); brother.rotation.y = Math.PI; scene.add(brother);
  const sibling = createHumanFigure({ height: 0.98, child: true, raincoat: true, skinColor: 0xc4d0d4 });
  sibling.position.set(-0.5, 0, 3.9); sibling.rotation.y = Math.PI; scene.add(sibling);
  // little doll in sibling hand
  const doll = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), new THREE.MeshStandardMaterial({ color: 0x8c7c66, roughness: 0.9 }));
  doll.scale.set(0.8, 1.1, 0.8); doll.position.set(0.2, 0.42, 0.06); sibling.add(doll);

  // --- rain (line segments)
  const RAIN = 520;
  const rainPos = new Float32Array(RAIN * 6);
  const rainDrop = [];
  for (let i = 0; i < RAIN; i++) {
    const x = (rng() - 0.5) * 24, y = rng() * 12, z = -8 + rng() * 18;
    rainDrop.push({ x, y, z, v: 14 + rng() * 10, len: 0.25 + rng() * 0.35 });
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: 0x9fc4e8, transparent: true, opacity: 0.42 }));
  rain.frustumCulled = false; scene.add(rain);

  const camKeys = [
    [0.00, [1.6, 1.7, 9.6], [0.2, 1.3, 3.5]],
    [0.22, [0.9, 1.55, 8.2], [-0.3, 1.2, 3.0]],
    [0.42, [0.4, 1.5, 6.2], [0.0, 1.2, -1.0]],
    [0.62, [0.1, 1.62, 3.6], [0.0, 1.8, -9.0]],
    [0.82, [0.0, 1.72, 2.4], [0.0, 2.4, -9.8]],
    [1.00, [0.0, 1.78, 1.1], [0.0, 2.6, -9.9]]
  ];
  const sibStart = [sibling.position.x, sibling.position.z], sibEnd = [0.0, -9.7];
  const broStart = [brother.position.x, brother.position.z], broEnd = [0.35, 2.7];

  let flash = 0;
  function update(p, dt, elapsed) {
    const { pos, look } = keyframeCam(camKeys, p);
    // camera shake near flashes & running
    const shake = (flash > 0 ? flash * 0.05 : 0);
    camera.position.set(pos[0] + (rng() - 0.5) * shake, pos[1] + (rng() - 0.5) * shake, pos[2]);
    camera.lookAt(look[0], look[1], look[2]);

    // lightning flashes at p≈0.52 and 0.82
    for (const fp of [0.52, 0.80]) { if (p >= fp && p < fp + 0.05) flash = Math.max(flash, 1 - (p - fp) / 0.05); }
    flash = Math.max(0, flash - dt * 2.2);
    hemi.intensity = 0.55 + flash * 3.2;
    moon.intensity = 0.55 + flash * 4.0;
    scene.background.setRGB(0.016 + flash * 0.25, 0.027 + flash * 0.32, 0.05 + flash * 0.42);

    // sibling runs into the school between p 0.16..0.60
    const runT = clamp01((p - 0.16) / 0.44);
    const ease = runT;
    sibling.position.z = lerp(sibStart[1], sibEnd[1], ease);
    sibling.position.x = lerp(sibStart[0], sibEnd[0], ease) + Math.sin(ease * 14) * 0.04;
    sibling.visible = p < 0.60;
    const swing = Math.sin(elapsed * 16) * 0.8 * (runT > 0 && runT < 1 ? 1 : 0);
    if (sibling.userData.legs) { sibling.userData.legs[0].rotation.x = swing; sibling.userData.legs[1].rotation.x = -swing; }
    if (sibling.userData.arms) { sibling.userData.arms[0].rotation.x = -swing * 0.8; sibling.userData.arms[1].rotation.x = swing * 0.8; }
    sibling.rotation.x = 0.08;
    // brother runs a few steps then stops at the gate
    const bT = clamp01((p - 0.48) / 0.22);
    brother.position.z = lerp(broStart[1], broEnd[1], smooth(bT));
    brother.position.x = lerp(broStart[0], broEnd[0], smooth(bT));
    const bsw = Math.sin(elapsed * 15) * 0.7 * (bT > 0 && bT < 1 ? 1 : 0);
    if (brother.userData.legs) { brother.userData.legs[0].rotation.x = bsw; brother.userData.legs[1].rotation.x = -bsw; }
    if (brother.userData.arms) { brother.userData.arms[0].rotation.x = -bsw * 0.6; brother.userData.arms[1].rotation.x = bsw * 0.6; }
    // lamp flicker
    lamp.intensity = 2.8 + Math.sin(elapsed * 31) * 0.4 + (Math.random() < 0.04 ? -1.8 : 0);
    // flickering window
    for (const m of winMats) m.emissiveIntensity = Math.random() < 0.25 ? 0.2 : 1.5;

    // rain
    for (let i = 0; i < RAIN; i++) {
      const d = rainDrop[i];
      d.y -= d.v * dt;
      if (d.y < 0) { d.y = 11 + Math.random() * 2; d.x = (Math.random() - 0.5) * 24; d.z = -8 + Math.random() * 18; }
      rainPos[i * 6] = d.x; rainPos[i * 6 + 1] = d.y; rainPos[i * 6 + 2] = d.z;
      rainPos[i * 6 + 3] = d.x + 0.04; rainPos[i * 6 + 4] = d.y - d.len; rainPos[i * 6 + 5] = d.z;
    }
    rainGeo.attributes.position.needsUpdate = true;
  }
  return { scene, camera, update, subtitles: OPENING_SUBS, duration: 14.0, fastDuration: 5.5 };
}

// ====================================================================== ENDING
export const ENDING_SUBS = [
  { t0: 0.00, t1: 0.14, text: '…푹 잤던 것 같다.' },
  { t0: 0.14, t1: 0.30, text: '꿈이었을까. 학교, 귀신… 그리고 동생.' },
  { t0: 0.30, t1: 0.46, text: '“엄마, 동생은요?”' },
  { t0: 0.46, t1: 0.62, text: '“무슨 동생? 너 혼자였잖아.”' },
  { t0: 0.62, t1: 0.78, text: '동생은… 애초에 태어난 적이 없었다.' },
  { t0: 0.78, t1: 0.90, text: '그림일기의 아이도, 인형도, 노란 우비도 — 전부 내가 만들어낸 기억이었다.' },
  { t0: 0.90, t1: 1.01, text: '“오빠, 이제 나를 놓아줘…”' }
];

function makeFamilyPhotoTexture() {
  const W = 384, H = 288;
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#c8b48a'); g.addColorStop(1, '#8c7a58');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // sky/backdrop + floor
  ctx.fillStyle = '#a89870'; ctx.fillRect(0, 200, W, 88);
  const person = (x, y, s, shirt, hair) => {
    ctx.fillStyle = shirt; ctx.beginPath(); ctx.ellipse(x, y + 62 * s, 34 * s, 52 * s, 0, 0, 6.28); ctx.fill();
    ctx.fillStyle = '#d8b898'; ctx.beginPath(); ctx.arc(x, y, 26 * s, 0, 6.28); ctx.fill();
    ctx.fillStyle = hair; ctx.beginPath(); ctx.arc(x, y - 8 * s, 27 * s, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#2a2018'; ctx.beginPath(); ctx.arc(x - 9 * s, y + 2 * s, 2.4 * s, 0, 6.28); ctx.fill(); ctx.beginPath(); ctx.arc(x + 9 * s, y + 2 * s, 2.4 * s, 0, 6.28); ctx.fill();
    ctx.strokeStyle = '#6a4a38'; ctx.lineWidth = 2 * s; ctx.beginPath(); ctx.arc(x, y + 8 * s, 8 * s, 0.2, Math.PI - 0.2); ctx.stroke();
  };
  person(86, 96, 1.0, '#4a5a6a', '#221c18'); // father
  person(190, 100, 0.95, '#8a5a5a', '#2a1c14'); // mother
  person(292, 112, 0.86, '#3a4a5e', '#1c1814'); // older son (player) — only child
  ctx.fillStyle = 'rgba(240,220,180,0.18)'; ctx.fillRect(0, 0, W, H);
  // sepia scratches
  const rng = makeRng(909);
  for (let i = 0; i < 40; i++) { ctx.strokeStyle = `rgba(60,40,20,${0.05 + rng() * 0.1})`; ctx.beginPath(); const x = rng() * W, y = rng() * H; ctx.moveTo(x, y); ctx.lineTo(x + (rng() - 0.5) * 40, y + (rng() - 0.5) * 6); ctx.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function createEndingScene() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0a0d12);
  scene.fog = new THREE.FogExp2(0x141a24, 0.02);
  const camera = new THREE.PerspectiveCamera(48, 16 / 9, 0.05, 100);

  const hemi = new THREE.HemisphereLight(0xc4d8f0, 0x2a2620, 0.9); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff0d8, 1.6); sun.position.set(-6, 6, -3); scene.add(sun);
  const lamp = new THREE.PointLight(0xffc890, 1.4, 6, 2); lamp.position.set(1.6, 1.2, -1.2); scene.add(lamp);

  // room: 6 wide (x -3..3), depth 5 (z -2.5..2.5), height 2.8
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(6, 5), new THREE.MeshStandardMaterial({ map: repTex(T.floor('wood').map, 4, 3), roughness: 0.7, color: 0xb0a088 }));
  floor.rotation.x = -Math.PI / 2; scene.add(floor);
  const wallMaps = T.wall('office');
  const wallMat = new THREE.MeshStandardMaterial({ map: repTex(wallMaps.map, 3, 2), roughness: 0.95, color: 0xd8d0c0 });
  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(6, 2.8), wallMat); backWall.position.set(0, 1.4, -2.5); scene.add(backWall);
  const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(5, 2.8), wallMat); leftWall.rotation.y = Math.PI / 2; leftWall.position.set(-3, 1.4, 0); scene.add(leftWall);
  const rightWall = new THREE.Mesh(new THREE.PlaneGeometry(5, 2.8), wallMat); rightWall.rotation.y = -Math.PI / 2; rightWall.position.set(3, 1.4, 0); scene.add(rightWall);
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(6, 5), new THREE.MeshStandardMaterial({ color: 0xd8d4cc, roughness: 0.95 })); ceiling.rotation.x = Math.PI / 2; ceiling.position.y = 2.8; scene.add(ceiling);

  // window on left wall with morning light
  const winTex = T.window();
  const windowGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.5), new THREE.MeshBasicMaterial({ color: 0xbcd8f0, toneMapped: false }));
  windowGlass.rotation.y = Math.PI / 2; windowGlass.position.set(-2.97, 1.65, 0.4); scene.add(windowGlass);
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x5a4a3a, roughness: 0.8 });
  for (const dy of [-0.8, 0.8]) { const f = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 1.9), frameMat); f.position.set(-2.94, 1.65 + dy, 0.4); scene.add(f); }
  for (const dz of [-0.88, 0, 0.88]) { const f = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.7, 0.08), frameMat); f.position.set(-2.94, 1.65, 0.4 + dz); scene.add(f); }
  // light shaft through window
  const shaft = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 2.2), new THREE.MeshBasicMaterial({ color: 0xbcd8f0, transparent: true, opacity: 0.10, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  shaft.rotation.set(0, Math.PI / 2, -0.5); shaft.position.set(-1.2, 1.3, 0.6); scene.add(shaft);

  // bed at right-back corner: frame [0.6..2.4] x [-2.3..0.4], height 0.5
  const wood = new THREE.MeshStandardMaterial({ color: 0x6a4e36, roughness: 0.8 });
  const bed = new THREE.Group(); scene.add(bed);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.32, 2.6), wood); frame.position.set(1.5, 0.22, -1.0); bed.add(frame);
  const mattress = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.2, 2.5), new THREE.MeshStandardMaterial({ color: 0xc8c4b8, roughness: 0.9 })); mattress.position.set(1.5, 0.48, -1.0); bed.add(mattress);
  const blanket = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.14, 1.6), new THREE.MeshStandardMaterial({ color: 0x4a5e78, roughness: 0.9 })); blanket.position.set(1.5, 0.56, -0.55); bed.add(blanket);
  const pillow = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.14, 0.5), new THREE.MeshStandardMaterial({ color: 0xdedad0, roughness: 0.9 })); pillow.position.set(1.5, 0.6, -2.0); bed.add(pillow);
  // player sitting on the bed (torso & head visible above blanket)
  const sleeper = createHumanFigure({ height: 1.76, jacketColor: 0x8a9098, skinColor: 0xc8b49c });
  sleeper.position.set(1.5, 0.0, -1.55); sleeper.rotation.y = 0.4;
  // hide legs under blanket by scaling? legs are below blanket top; keep torso
  scene.add(sleeper);
  // desk at back wall (x -1.6..0.4, z=-2.3)
  const desk = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.08, 0.8), wood); desk.position.set(-0.6, 0.78, -2.05); scene.add(desk);
  for (const s of [-1, 1]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.76, 0.72), wood); leg.position.set(-0.6 + s * 0.9, 0.39, -2.05); scene.add(leg); }
  // family photo frame (only 3 people — no sibling)
  const photo = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 0.58), new THREE.MeshStandardMaterial({ map: makeFamilyPhotoTexture(), roughness: 0.5, emissive: 0x2a2418, emissiveIntensity: 0.7 }));
  photo.position.set(-1.15, 1.12, -1.96); photo.rotation.set(-0.18, 0.22, 0); scene.add(photo);
  const photoFrame = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.66, 0.04), new THREE.MeshStandardMaterial({ color: 0x2a2018, roughness: 0.6 })); photoFrame.position.set(-1.15, 1.12, -1.985); photoFrame.rotation.set(-0.18, 0.22, 0); scene.add(photoFrame);
  // desk lamp, mug, notebook, alarm clock
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.04, 12), new THREE.MeshStandardMaterial({ color: 0x3a4044, metalness: 0.6, roughness: 0.4 })); lampBase.position.set(0.1, 0.84, -1.9); scene.add(lampBase);
  const lampPole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.45, 8), new THREE.MeshStandardMaterial({ color: 0x3a4044, metalness: 0.6, roughness: 0.4 })); lampPole.position.set(0.1, 1.06, -1.9); scene.add(lampPole);
  const lampShade = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.2, 12, 1, true), new THREE.MeshStandardMaterial({ color: 0xd8b48a, side: THREE.DoubleSide, emissive: 0xffb060, emissiveIntensity: 0.9 })); lampShade.position.set(0.1, 1.3, -1.84); lampShade.rotation.x = 0.5; scene.add(lampShade);
  const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.055, 0.13, 14), new THREE.MeshStandardMaterial({ color: 0xc8c0b0, roughness: 0.5 })); mug.position.set(-0.4, 0.88, -1.95); scene.add(mug);
  const clock = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.1), new THREE.MeshStandardMaterial({ color: 0x2a2c30, roughness: 0.5, emissive: 0x3a1414, emissiveIntensity: 0.6 })); clock.position.set(0.55, 0.87, -2.0); clock.rotation.y = -0.4; scene.add(clock);
  // wall calendar
  const cal = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.9), new THREE.MeshStandardMaterial({ map: makeTextTexture('3월', { w: 256, h: 288, bg: '#e8e2d2', fg: '#8a2a2a', font: 'bold 120px "Apple SD Gothic Neo",sans-serif' }), roughness: 0.9 })); cal.position.set(-2.2, 1.8, -2.48); scene.add(cal);
  // slippers & school bag — only ONE person's things
  const bag = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.34, 0.22), new THREE.MeshStandardMaterial({ color: 0x1c2636, roughness: 0.85 })); bag.position.set(-1.8, 0.17, 0.6); bag.rotation.y = 0.5; scene.add(bag);
  // dust motes in the morning light
  const motes = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ color: 0xfff0d8, size: 0.03, transparent: true, opacity: 0.5 }));
  const mPos = new Float32Array(160 * 3);
  for (let i = 0; i < 160; i++) { mPos[i * 3] = (Math.random() - 0.5) * 2.6 - 0.6; mPos[i * 3 + 1] = 0.4 + Math.random() * 1.8; mPos[i * 3 + 2] = -0.5 + (Math.random() - 0.5) * 2.2; }
  motes.geometry.setAttribute('position', new THREE.BufferAttribute(mPos, 3)); scene.add(motes);

  const camKeys = [
    [0.00, [0.2, 1.7, 2.2], [0.6, 1.0, -1.0]],
    [0.16, [-1.0, 1.55, 0.9], [1.3, 1.0, -1.6]],
    [0.34, [-0.4, 1.35, -0.4], [-0.9, 1.1, -2.0]],
    [0.52, [-0.9, 1.2, -1.05], [-1.15, 1.12, -1.96]],   // photo close-up
    [0.70, [-1.2, 1.25, -1.15], [-1.15, 1.12, -1.96]],
    [0.86, [-0.4, 1.5, 0.6], [-2.9, 1.65, 0.4]],       // toward the bright window
    [1.00, [0.0, 1.6, 1.4], [-2.9, 1.75, 0.4]]
  ];
  function update(p, dt, elapsed) {
    const { pos, look } = keyframeCam(camKeys, p);
    camera.position.set(pos[0], pos[1] + Math.sin(elapsed * 0.8) * 0.02, pos[2]);
    camera.lookAt(look[0], look[1], look[2]);
    // sleeper breathes
    sleeper.rotation.x = Math.sin(elapsed * 1.2) * 0.02;
    sleeper.position.y = 0.02 + Math.sin(elapsed * 1.2) * 0.01;
    // warm light & motes
    lamp.intensity = 1.3 + Math.sin(elapsed * 5.2) * 0.08;
    const arr = motes.geometry.attributes.position.array;
    for (let i = 0; i < 160; i++) { arr[i * 3 + 1] += Math.sin(elapsed * 0.4 + i) * dt * 0.03; arr[i * 3] += Math.cos(elapsed * 0.3 + i * 0.7) * dt * 0.02; }
    motes.geometry.attributes.position.needsUpdate = true;
    // window glow builds toward the end
    windowGlass.material.color.setRGB(0.74 + p * 0.24, 0.85 + p * 0.14, 0.94 + p * 0.06);
  }
  return { scene, camera, update, subtitles: ENDING_SUBS, duration: 20.0, fastDuration: 8.0 };
}
