// 《없는 아이》 — PART 1 도입부 (3 scenes) & PART 3 결말 (4 scenes) 3D cinematic cutscenes.
import * as THREE from '../vendor/three.module.min.js';
import { T, makeCanvas, makeRng, makeCrayonDrawing, cloneRepeat } from './textures.js';
import { createHumanFigure, createGhost } from './ghosts.js';

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smooth = (t) => { t = clamp01(t); return t * t * (3 - 2 * t); };
function lerp(a, b, t) { return a + (b - a) * t; }
const SERIF = '"Nanum Myeongjo","Batang","Noto Serif KR","Gungseo","Apple SD Gothic Neo",serif';

function makeTextTexture(text, { w = 512, h = 128, bg = '#10161c', fg = '#cfd8d8', font = `bold 56px ${SERIF}`, glow = null } = {}) {
  const c = makeCanvas(w, h); const ctx = c.getContext('2d');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = fg; ctx.font = font; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if (glow) { ctx.shadowColor = glow; ctx.shadowBlur = 20; }
  ctx.fillText(text, w / 2, h / 2 + 4);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function repTex(tex, rx, ry) { return cloneRepeat(tex, rx, ry); }
function keyframeCam(keys, p) {
  let i = 0;
  while (i < keys.length - 2 && p > keys[i + 1][0]) i++;
  const a = keys[i], b = keys[i + 1];
  const k = smooth((p - a[0]) / Math.max(1e-5, b[0] - a[0]));
  const pos = [lerp(a[1][0], b[1][0], k), lerp(a[1][1], b[1][1], k), lerp(a[1][2], b[1][2], k)];
  const look = [lerp(a[2][0], b[2][0], k), lerp(a[2][1], b[2][1], k), lerp(a[2][2], b[2][2], k)];
  return { pos, look };
}
function box(parent, w, h, d, mat, x, y, z, ry = 0, rx = 0, rz = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); parent.add(m); return m;
}
function plane(parent, w, h, mat, x, y, z, ry = 0, rx = 0) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); parent.add(m); return m;
}
function stdMat(color, rough = 0.8, extra = {}) { return new THREE.MeshStandardMaterial({ color, roughness: rough, ...extra }); }

// ====================================================================== PART 1 : OPENING
export const OPENING_SUBS = [
  { t0: 0.000, t1: 0.070, text: '그날 저녁. 다섯 살 동생이 사라졌다.' },
  { t0: 0.070, t1: 0.130, text: '“서준아? 어디 있니?”' },
  { t0: 0.130, t1: 0.200, text: '장난감과 작은 신발만 남은 빈 집.' },
  { t0: 0.200, t1: 0.260, text: '나는 집 밖으로 뛰쳐나갔다.' },
  { t0: 0.260, t1: 0.340, text: '“아까 작은 아이 하나가 저쪽 학교 방향으로 가는 걸 봤는데? 혹시 네 동생 아니야?”', who: '이웃' },
  { t0: 0.340, t1: 0.400, text: '“세마고등학교…?”' },
  { t0: 0.400, t1: 0.500, text: '정적뿐인 세마고등학교. 그런데 어디선가 —' },
  { t0: 0.500, t1: 0.600, text: '작은 아이 웃음소리가 들렸다.' },
  { t0: 0.600, t1: 0.740, text: '나는 건물 안으로 발을 들였다.' },
  { t0: 0.740, t1: 0.820, text: '쿵 — 등 뒤의 문이 저절로 닫혔다.' },
  { t0: 0.820, t1: 0.900, text: '“형…?”' },
  { t0: 0.900, t1: 1.001, text: 'CH.1 아무도 없는 학교' }
];
// audio / visual cues: game plays these when p crosses them
export const PART1_CUES = [
  { p: 0.50, name: 'giggle' }, { p: 0.74, name: 'slam' }, { p: 0.82, name: 'whisper' }, { p: 0.86, name: 'dark' }
];

export function createOpeningScene() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x05080f);
  const camera = new THREE.PerspectiveCamera(52, 16 / 9, 0.05, 160);
  const rng = makeRng(777);

  // ============================================ SCENE 1 — HOME (dusk)
  const home = new THREE.Group(); scene.add(home);
  {
    const g = home;
    g.add(new THREE.HemisphereLight(0x9aa6c2, 0x3a3228, 6));
    const lamp = new THREE.PointLight(0xffc68a, 120, 14, 1.5); lamp.position.set(0.2, 2.3, 0.4); g.add(lamp);
    const dusk = new THREE.PointLight(0x6f8fc8, 64, 14, 1.5); dusk.position.set(-2.8, 1.8, -1.0); g.add(dusk);
    // floor & walls (room x -3.4..3.4, z -2.6..2.6, h 2.7)
    plane(g, 6.8, 5.2, stdMat(0x6a4c34, 0.75), 0, 0, 0, 0, -Math.PI / 2);
    const wallMat = stdMat(0xa89a82, 0.9);
    plane(g, 6.8, 2.7, wallMat, 0, 1.35, -2.6);
    plane(g, 5.2, 2.7, wallMat, -3.4, 1.35, 0, Math.PI / 2);
    plane(g, 5.2, 2.7, wallMat, 3.4, 1.35, 0, -Math.PI / 2);
    plane(g, 6.8, 2.7, wallMat, 0, 1.35, 2.6, Math.PI);
    plane(g, 6.8, 5.2, stdMat(0xcfc8ba, 0.95), 0, 2.7, 0, 0, Math.PI / 2);
    // window (left/back wall) with evening sky
    const skyTex = (() => { const c = makeCanvas(256, 256); const x = c.getContext('2d'); const gr = x.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#1a2a4a'); gr.addColorStop(0.55, '#5a4a6a'); gr.addColorStop(0.8, '#c06a4a'); gr.addColorStop(1, '#2a2030'); x.fillStyle = gr; x.fillRect(0, 0, 256, 256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
    plane(g, 1.9, 1.5, new THREE.MeshBasicMaterial({ map: skyTex }), -3.38, 1.7, -0.4, Math.PI / 2);
    box(g, 2.05, 0.09, 0.09, stdMat(0x4a3a2c, 0.8), -3.36, 2.48, -0.4); box(g, 2.05, 0.09, 0.09, stdMat(0x4a3a2c, 0.8), -3.36, 0.92, -0.4);
    box(g, 0.09, 1.65, 0.09, stdMat(0x4a3a2c, 0.8), -3.36, 1.7, -1.36); box(g, 0.09, 1.65, 0.09, stdMat(0x4a3a2c, 0.8), -3.36, 1.7, 0.56);
    box(g, 0.06, 1.5, 0.06, stdMat(0x4a3a2c, 0.8), -3.36, 1.7, -0.4);
    // sofa against back wall
    box(g, 2.4, 0.45, 0.9, stdMat(0x4a5560, 0.95), 0.4, 0.26, -2.05);
    box(g, 2.4, 0.62, 0.24, stdMat(0x4a5560, 0.95), 0.4, 0.7, -2.45);
    for (const sx of [-0.75, 1.55]) box(g, 0.24, 0.52, 0.9, stdMat(0x4a5560, 0.95), sx, 0.42, -2.05);
    // low table
    box(g, 1.5, 0.07, 0.75, stdMat(0x5a4028, 0.7), 0.4, 0.42, -0.5);
    for (const sx of [-0.25, 1.05]) for (const sz of [-0.8, -0.2]) box(g, 0.07, 0.42, 0.07, stdMat(0x3c2a1a, 0.8), sx, 0.21, sz);
    // TV cabinet + dark TV
    box(g, 1.7, 0.5, 0.45, stdMat(0x3a3028, 0.8), 0.4, 0.25, 2.35);
    box(g, 1.35, 0.8, 0.08, stdMat(0x0d0f12, 0.3), 0.4, 1.0, 2.4);
    // toy shelf + scattered toys & small slippers on floor (child is gone; things remain)
    box(g, 1.8, 1.3, 0.4, stdMat(0x7a5a3a, 0.8), 2.4, 0.65, -2.36);
    // bright yellow toy car & a pair of tiny slippers in the middle of the room
    const toyMat = stdMat(0xe0b42a, 0.6, { emissive: 0x2a2204, emissiveIntensity: 0.6 });
    box(g, 0.26, 0.12, 0.16, toyMat, -0.35, 0.08, 0.85, 0.4);
    box(g, 0.14, 0.09, 0.14, toyMat, -0.33, 0.17, 0.85, 0.4);
    for (const [wx, wz] of [[-0.44, 0.93], [-0.26, 0.98], [-0.42, 0.77], [-0.24, 0.82]]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.03, 10), stdMat(0x111111, 0.8)); w.rotation.x = Math.PI / 2; w.position.set(wx, 0.04, wz); g.add(w); }
    for (const sx of [-0.85, -0.6]) { box(g, 0.11, 0.04, 0.22, stdMat(0xe2ddc8, 0.6), sx, 0.025, 1.05, 0.5); box(g, 0.115, 0.08, 0.13, stdMat(0xd8b02a, 0.7, { emissive: 0x2a2204, emissiveIntensity: 0.5 }), sx, 0.07, 1.0, 0.5); }
    // open child's bedroom door at the back-right
    box(g, 0.06, 2.1, 0.95, stdMat(0x4a3222, 0.8), 1.55, 1.05, -2.55);
    plane(g, 0.85, 2.0, new THREE.MeshBasicMaterial({ color: 0x0a0c10 }), 2.0, 1.0, -2.58);

    // characters: brother (player, teen) + neighbour flashback not here
    const brother = createHumanFigure({ height: 1.72, jacketColor: 0x2a3444, skinColor: 0xc8b49c });
    brother.position.set(0.9, 0, 1.5); brother.rotation.y = -0.5; g.add(brother);
    g.userData.brother = brother;
    g.userData.lamp = lamp;
  }

  // ============================================ SCENE 2 — NEIGHBOURHOOD STREET
  const street = new THREE.Group(); scene.add(street); street.visible = false;
  {
    const g = street;
    g.add(new THREE.HemisphereLight(0x4a5e8a, 0x14161e, 7));
    const moon = new THREE.DirectionalLight(0x8fb4e8, 5); moon.position.set(-6, 12, 6); g.add(moon);
    // wet asphalt road
    plane(g, 40, 26, new THREE.MeshStandardMaterial({ map: repTex(T.floor('concrete').map, 12, 8), roughnessMap: repTex(T.floor('concrete').roughnessMap, 12, 8), roughness: 0.72, metalness: 0.0, color: 0xa8b2c0 }), 0, 0, 6, 0, -Math.PI / 2);
    // houses along both sides (boxes with dark roofs and few lit windows)
    const houseCols = [0x6a6258, 0x585a60, 0x70645a, 0x4e5458];
    for (let i = 0; i < 5; i++) {
      for (const side of [-1, 1]) {
        const x = side * (7.5 + i * 4.6);
        const h = 4.2 + (i % 2) * 1.2;
        box(g, 3.8, h, 6.5, stdMat(houseCols[(i + (side > 0 ? 1 : 0)) % 4], 0.9), x, h / 2, 2 + i * 1.2);
        box(g, 4.2, 0.5, 7.0, stdMat(0x2c2a2c, 0.8), x, h + 0.25, 2 + i * 1.2);
        for (let w = 0; w < 2; w++) {
          const lit = (i === 1 && side === -1 && w === 0) || (i === 3 && side === 1 && w === 1);
          plane(g, 1.0, 1.1, new THREE.MeshBasicMaterial({ color: lit ? 0xffc880 : 0x0c1018 }), x - side * 1.95, 2.2 + w * 0.1, 0.8 + i * 1.2 + w * 2.2, side > 0 ? -Math.PI / 2 : Math.PI / 2);
        }
        // gate/fence segment
        for (let b = 0; b < 10; b++) { const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.2, 6), stdMat(0x3a444a, 0.6)); bar.position.set(x - side * 2.4, 0.6, -1.2 + b * 0.7); g.add(bar); }
      }
    }
    // street lamps
    const lamps = [];
    for (const [lx, lz] of [[-4.2, 3.0], [4.4, 8.0], [-4.6, 12.5]]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 4.6, 10), stdMat(0x555e64, 0.6)); pole.position.set(lx, 2.3, lz); g.add(pole);
      box(g, 0.9, 0.07, 0.07, stdMat(0x555e64, 0.6), lx + (lx < 0 ? 0.4 : -0.4), 4.55, lz);
      const head = box(g, 0.5, 0.12, 0.25, new THREE.MeshStandardMaterial({ color: 0x2a3236, emissive: 0x9fe0ff, emissiveIntensity: 2.2, roughness: 0.4 }), lx + (lx < 0 ? 0.8 : -0.8), 4.48, lz);
      const pl = new THREE.PointLight(0x8fd0f8, 170, 20, 1.5); pl.position.set(lx + (lx < 0 ? 0.8 : -0.8), 4.2, lz); g.add(pl); lamps.push({ l: pl, s: rng() * 10 });
      void head;
    }
    // far school silhouette at the end of the road (z = 20)
    box(g, 16, 10, 5, stdMat(0x181e26, 0.9), 0, 5, 22);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 8; c++) plane(g, 1.0, 1.3, new THREE.MeshBasicMaterial({ color: (r === 1 && c === 5) ? 0xbfe6ff : 0x0c1218 }), -7 + c * 2.0, 2.4 + r * 2.6, 19.45);
    const schoolSign = plane(g, 4.2, 0.9, new THREE.MeshBasicMaterial({ map: makeTextTexture('세마고등학교', { w: 768, h: 160, bg: '#0c1218', fg: '#9fb0b4', font: `bold 92px ${SERIF}`, glow: '#2a6a8a' }), toneMapped: false }), 0, 9.4, 19.4);
    void schoolSign;

    // brother runs up the road; neighbour stands under lamp
    const brother = createHumanFigure({ height: 1.72, jacketColor: 0x2a3444, skinColor: 0xc8b49c });
    brother.position.set(0.4, 0, -2.6); g.add(brother);
    const neighbour = createHumanFigure({ height: 1.62, jacketColor: 0x5a4a3a, skinColor: 0xc0aa90 });
    neighbour.position.set(-2.4, 0, 4.2); neighbour.rotation.y = 2.4; g.add(neighbour);
    g.userData = { brother, neighbour, lamps };
  }

  // ============================================ SCENE 3 — SCHOOL GATE & ENTRANCE
  const gate = new THREE.Group(); scene.add(gate); gate.visible = false;
  {
    const g = gate;
    g.add(new THREE.HemisphereLight(0x3a4e78, 0x0c1018, 6));
    const moon = new THREE.DirectionalLight(0x8fb4e8, 5); moon.position.set(-8, 16, 8); g.add(moon);
    plane(g, 60, 50, stdMat(0x7a848c, 0.7), 0, 0, 0, 0, -Math.PI / 2);
    const puddleMat = new THREE.MeshStandardMaterial({ color: 0x2a4058, roughness: 0.08, metalness: 0.0, emissive: 0x16283c, emissiveIntensity: 0.7, transparent: true, opacity: 0.75 });
    for (let i = 0; i < 7; i++) { const p = new THREE.Mesh(new THREE.CircleGeometry(0.6 + rng() * 1.1, 20), puddleMat); p.rotation.x = -Math.PI / 2; p.scale.y = 0.55; p.position.set((rng() - 0.5) * 10, 0.012, 3 + rng() * 5); g.add(p); }
    // facade
    const wallKind = T.wall('lobby');
    const facade = box(g, 20, 11, 5, new THREE.MeshStandardMaterial({ map: repTex(wallKind.map, 7, 3), bumpMap: repTex(wallKind.bumpMap, 7, 3), bumpScale: 0.4, roughness: 0.92, color: 0x8a9098 }), 0, 5.5, -11.5);
    void facade;
    // entrance doorway (black maw) with tall doorway frame; the door leaf that slams
    plane(g, 3.0, 3.4, new THREE.MeshBasicMaterial({ color: 0x020305 }), 0, 1.7, -8.9);
    box(g, 3.6, 0.35, 0.5, stdMat(0x2a2622, 0.8), 0, 3.55, -8.85);
    box(g, 0.35, 3.6, 0.5, stdMat(0x2a2622, 0.8), -1.7, 1.8, -8.85); box(g, 0.35, 3.6, 0.5, stdMat(0x2a2622, 0.8), 1.7, 1.8, -8.85);
    // door leaf (hinged) — behind the player after entering; slams
    const doorLeaf = new THREE.Group(); doorLeaf.position.set(-1.5, 0, -8.8); g.add(doorLeaf);
    box(doorLeaf, 1.5, 3.3, 0.12, new THREE.MeshStandardMaterial({ color: 0x2c2620, roughness: 0.75, side: THREE.DoubleSide }), 0.75, 1.65, 0);
    const doorLeaf2 = new THREE.Group(); doorLeaf2.position.set(1.5, 0, -8.8); g.add(doorLeaf2);
    box(doorLeaf2, 1.5, 3.3, 0.12, new THREE.MeshStandardMaterial({ color: 0x2c2620, roughness: 0.75, side: THREE.DoubleSide }), -0.75, 1.65, 0);
    // steps
    for (let i = 0; i < 3; i++) box(g, 4.4 - i * 0.4, 0.16, 0.55, stdMat(0x3a4046, 0.8), 0, 0.08 + i * 0.16, -8.2 + i * 0.45);
    // school sign above entrance
    plane(g, 4.8, 1.0, new THREE.MeshBasicMaterial({ map: makeTextTexture('세마고등학교', { w: 768, h: 160, bg: '#0b1116', fg: '#9fb0b4', font: `bold 96px ${SERIF}`, glow: '#2a6a8a' }), toneMapped: false }), 0, 6.4, -8.96);
    // windows grid
    const winTex = T.window(); const flick = [];
    for (let r = 0; r < 3; r++) for (let c = 0; c < 9; c++) {
      const lit = (r === 1 && c === 6);
      const mat = new THREE.MeshStandardMaterial({ map: winTex, emissive: new THREE.Color(lit ? 0x6fc8ff : 0x24486a), emissiveMap: winTex, emissiveIntensity: lit ? 1.5 : 0.3, color: 0x223244, roughness: 0.15 });
      if (lit) flick.push(mat);
      const w = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.55), mat);
      w.position.set(-8.2 + c * 2.05, [2.6, 5.6, 8.4][r], -8.97);
      if (r === 0 && (c === 3 || c === 4)) w.visible = false; // doorway gap
      g.add(w);
    }
    // gate pillars + fence + gate sign
    const pillarMat = stdMat(0x565c60, 0.9);
    for (const s of [-1, 1]) { box(g, 0.8, 3.1, 0.8, pillarMat, s * 2.2, 1.55, 2.6); box(g, 1.0, 0.22, 1.0, pillarMat, s * 2.2, 3.2, 2.6); }
    plane(g, 1.8, 0.46, new THREE.MeshBasicMaterial({ map: makeTextTexture('세마고등학교 정문', { w: 640, h: 150, bg: '#1a1410', fg: '#d8c8a8', font: `bold 72px ${SERIF}` }), toneMapped: false }), 0, 3.1, 3.05);
    const fenceMat = stdMat(0x3a444a, 0.6);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 24; i++) { const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.2, 6), fenceMat); bar.position.set(s * (2.8 + i * 0.5), 1.1, 2.6); g.add(bar); }
      box(g, 12, 0.07, 0.07, fenceMat, s * 8.6, 2.1, 2.6); box(g, 12, 0.07, 0.07, fenceMat, s * 8.6, 0.4, 2.6);
    }
    // street lamp
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 4.8, 10), fenceMat); pole.position.set(-2.8, 2.4, 3.6); g.add(pole);
    box(g, 0.9, 0.07, 0.07, fenceMat, -2.4, 4.75, 3.6);
    box(g, 0.5, 0.12, 0.25, new THREE.MeshStandardMaterial({ color: 0x2a3236, emissive: 0x9fe0ff, emissiveIntensity: 2.4, roughness: 0.4 }), -2.05, 4.68, 3.6);
    const lamp = new THREE.PointLight(0x7fc4f8, 260, 28, 1.4); lamp.position.set(-2.05, 4.4, 3.6); g.add(lamp);

    // brother figure walking in
    const brother = createHumanFigure({ height: 1.72, jacketColor: 0x2a3444, skinColor: 0xc8b49c });
    brother.position.set(0.2, 0, 4.6); brother.rotation.y = Math.PI; g.add(brother);
    // a tiny child silhouette glimpsed deep inside the doorway (vanishes)
    const child = createHumanFigure({ height: 0.98, child: true, raincoat: true, skinColor: 0xd0d4d0 });
    child.position.set(0.0, 0, -8.4); child.visible = false; g.add(child);
    // rain
    const RAIN = 480; const rainPos = new Float32Array(RAIN * 6); const drops = [];
    for (let i = 0; i < RAIN; i++) drops.push({ x: (rng() - 0.5) * 26, y: rng() * 12, z: -8 + rng() * 16, v: 14 + rng() * 10, len: 0.25 + rng() * 0.35 });
    const rainGeo = new THREE.BufferGeometry(); rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
    const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: 0x9fc4e8, transparent: true, opacity: 0.4 })); rain.frustumCulled = false; g.add(rain);
    g.userData = { brother, child, doorLeaf, doorLeaf2, lamp, flick, rainGeo, drops, RAIN };
  }

  // camera keys per scene (local p within scene)
  const cam1 = [[0, [2.4, 1.55, 2.2], [0.2, 1.0, -0.6]], [0.5, [1.0, 1.5, 1.6], [-0.2, 0.9, -1.0]], [1, [0.2, 1.4, 1.3], [0.15, 0.55, 0.8]]];
  const cam2 = [[0, [0.8, 1.6, -3.6], [0.2, 1.2, 4.5]], [0.45, [0.3, 1.5, -0.6], [-0.8, 1.2, 4.2]], [1, [0.0, 1.5, 1.0], [0.0, 1.4, 16.0]]];
  const cam3 = [[0, [1.4, 1.7, 6.4], [0, 2.6, -9]], [0.35, [0.6, 1.65, 3.6], [0, 2.2, -9]], [0.62, [0.2, 1.62, 0.4], [0, 1.8, -9]], [0.8, [0.0, 1.62, -6.2], [0, 1.5, -9.5]], [1, [0.0, 1.6, -8.2], [0, 1.6, -12]]];

  let flash = 0;
  function update(p, dt, elapsed) {
    // ---- scene switching
    const s1 = p < 0.24, s2 = p >= 0.24 && p < 0.46, s3 = p >= 0.46;
    home.visible = s1; street.visible = s2; gate.visible = s3;
    scene.background.setRGB(0.02, 0.03, 0.055);
    if (s1) {
      const lp = p / 0.24;
      const { pos, look } = keyframeCam(cam1, lp);
      camera.position.set(pos[0], pos[1] + Math.sin(elapsed * 0.9) * 0.015, pos[2]);
      camera.lookAt(look[0], look[1], look[2]);
      const b = home.userData.brother;
      // brother walks in from right, stops, turns toward the empty child's room, then runs out
      const walkIn = smooth(clamp01(lp / 0.45));
      b.position.set(lerp(1.8, 0.3, walkIn), 0, lerp(1.2, -0.3, walkIn));
      b.rotation.y = lerp(-0.5, Math.PI * 0.9, smooth(clamp01((lp - 0.45) / 0.2)));
      const runOut = clamp01((lp - 0.72) / 0.28);
      if (runOut > 0) { b.position.z = lerp(-0.3, 2.6, runOut); b.rotation.y = Math.PI; }
      const sw = Math.sin(elapsed * 14) * 0.7 * (runOut > 0 ? 1 : 0);
      if (b.userData.legs) { b.userData.legs[0].rotation.x = sw; b.userData.legs[1].rotation.x = -sw; }
      home.userData.lamp.intensity = 112 + Math.sin(elapsed * 9) * 6;
    } else if (s2) {
      const lp = (p - 0.24) / 0.22;
      const { pos, look } = keyframeCam(cam2, lp);
      camera.position.set(pos[0], pos[1] + Math.sin(elapsed * 1.1) * 0.012, pos[2]);
      camera.lookAt(look[0], look[1], look[2]);
      const u = street.userData;
      const rb = smooth(clamp01(lp / 0.5));
      u.brother.position.set(lerp(0.4, -1.5, rb), 0, lerp(-2.6, 3.2, rb));
      u.brother.rotation.y = Math.PI + 0.2;
      const sw = Math.sin(elapsed * 15) * 0.8 * (lp < 0.5 || lp > 0.7 ? 1 : 0);
      if (u.brother.userData.legs) { u.brother.userData.legs[0].rotation.x = sw; u.brother.userData.legs[1].rotation.x = -sw; }
      if (lp > 0.58) {
        const r2 = smooth(clamp01((lp - 0.58) / 0.42));
        u.brother.position.set(lerp(-1.5, 0.0, r2), 0, lerp(3.2, 8.4, r2));
        u.brother.rotation.y = Math.PI;
      }
      u.neighbour.rotation.y = Math.atan2(u.brother.position.x - u.neighbour.position.x, u.brother.position.z - u.neighbour.position.z);
      for (const l of u.lamps) l.l.intensity = 160 + Math.sin(elapsed * 27 + l.s) * 18 + (Math.random() < 0.03 ? -90 : 0);
    } else {
      const lp = (p - 0.46) / 0.54;
      const { pos, look } = keyframeCam(cam3, lp);
      const shake = (lp > 0.6 && lp < 0.74) ? 0.05 : 0;
      camera.position.set(pos[0] + (rng() - 0.5) * shake, pos[1] + (rng() - 0.5) * shake, pos[2]);
      camera.lookAt(look[0], look[1], look[2]);
      const u = gate.userData;
      // brother walks into the building; door slams behind him at lp 0.6
      const walk = smooth(clamp01(lp / 0.56));
      u.brother.position.set(lerp(0.2, 0.0, walk), 0, lerp(4.6, -8.0, walk));
      u.brother.rotation.y = Math.PI;
      const sw = Math.sin(elapsed * 12) * 0.6 * (lp < 0.56 ? 1 : 0);
      if (u.brother.userData.legs) { u.brother.userData.legs[0].rotation.x = sw; u.brother.userData.legs[1].rotation.x = -sw; }
      u.brother.visible = lp < 0.74;
      // child silhouette in the dark doorway
      u.child.visible = lp > 0.15 && lp < 0.42;
      if (u.child.visible) u.child.position.x = Math.sin(elapsed * 0.8) * 0.2;
      // door slam
      const slamT = clamp01((lp - 0.6) / 0.07);
      u.doorLeaf.rotation.y = -1.45 * (1 - slamT); u.doorLeaf2.rotation.y = 1.45 * (1 - slamT);
      // light flicker / dimming after slam
      u.lamp.intensity = (250 + Math.sin(elapsed * 31) * 30) * (lp > 0.6 ? Math.max(0.3, 1 - (lp - 0.6)) : 1);
      for (const m of u.flick) m.emissiveIntensity = Math.random() < 0.3 ? 0.2 : 1.5;
      // rain
      for (let i = 0; i < u.RAIN; i++) { const d = u.drops[i]; d.y -= d.v * dt; if (d.y < 0) { d.y = 11 + Math.random() * 2; d.x = (Math.random() - 0.5) * 26; d.z = -8 + Math.random() * 16; } u.rainGeo.attributes.position.array[i * 6] = d.x; u.rainGeo.attributes.position.array[i * 6 + 1] = d.y; u.rainGeo.attributes.position.array[i * 6 + 2] = d.z; u.rainGeo.attributes.position.array[i * 6 + 3] = d.x + 0.04; u.rainGeo.attributes.position.array[i * 6 + 4] = d.y - d.len; u.rainGeo.attributes.position.array[i * 6 + 5] = d.z; }
      u.rainGeo.attributes.position.needsUpdate = true;
      // fade to black at the very end (암전)
      const dark = clamp01((lp - 0.86) / 0.12);
      scene.background.setRGB(0.02 * (1 - dark), 0.03 * (1 - dark), 0.055 * (1 - dark));
    }
  }
  return { scene, camera, update, subtitles: OPENING_SUBS, cues: PART1_CUES, duration: 38.0, fastDuration: 2.2 };
}

// ====================================================================== PART 3 : ENDING
export const ENDING_SUBS = [
  // scene 1 — lights back on in the basement corridor, the 5-year-old ghost appears
  { t0: 0.000, t1: 0.045, text: '불이 다시 켜졌다. 복도 끝에 — 서준이가 서 있었다.' },
  { t0: 0.045, t1: 0.095, text: '“서준아…? 형이 왔어. 이제 집에 가자.”' },
  { t0: 0.095, t1: 0.150, text: '“형…”' },
  { t0: 0.150, t1: 0.205, text: '동생의 몸이 기괴하게 뒤틀렸다. “형은… 나를… 본 적… 없잖아…”' },
  { t0: 0.205, t1: 0.260, text: '“크아아악—!”' },
  // scene 2 — flashbacks 4 cuts
  { t0: 0.260, t1: 0.320, text: '기억: 노란 장난감을 손에 쥔 작은 손.' },
  { t0: 0.320, t1: 0.375, text: '기억: 내 손을 꼭 잡던 작은 손.' },
  { t0: 0.375, t1: 0.430, text: '기억: “형!” 하고 나를 부르던 목소리.' },
  { t0: 0.430, t1: 0.490, text: '기억: 어두운 방에 혼자 앉아 있던 아이. — “형은 나를 본 적이 없잖아.”' },
  // scene 3 — last message in the dark
  { t0: 0.490, t1: 0.545, text: '“나는 한 번도 앞을 본 적이 없어…”' },
  { t0: 0.545, t1: 0.610, text: '“형, 나 여기 있어…”' },
  { t0: 0.610, t1: 0.680, text: '“이제 나를 찾지 않아도 돼.”' },
  // scene 4 — morning
  { t0: 0.700, t1: 0.750, text: '아침 햇살이 눈부셨다.' },
  { t0: 0.750, t1: 0.800, text: '거실에는 동생의 신발도, 장난감도, 방도, 가족사진 속 동생도 없었다.' },
  { t0: 0.800, t1: 0.850, text: '“무슨 소리야? 너 혼자잖아.”', who: '가족' },
  { t0: 0.850, t1: 0.915, text: '책상 위에 낯익은 그림 한 장이 놓여 있었다.' },
  { t0: 0.915, t1: 0.985, text: '“형, 나 여기 있어.”' },
  { t0: 0.985, t1: 1.001, text: 'THE END' }
];
export const PART3_CUES = [
  { p: 0.02, name: 'lightback' }, { p: 0.15, name: 'twist' }, { p: 0.20, name: 'rush' }, { p: 0.24, name: 'jumpscare' },
  { p: 0.30, name: 'flashback' }, { p: 0.375, name: 'flashback' }, { p: 0.43, name: 'flashback' },
  { p: 0.50, name: 'sadwhisper' }, { p: 0.66, name: 'fade' }, { p: 0.75, name: 'morning' }, { p: 0.90, name: 'endreveal' }
];

export function createEndingScene() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x04060a);
  const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.05, 120);
  const rng = makeRng(909);

  // ============================================ SCENE 1 — BASEMENT (lights back on, child ghost)
  const base = new THREE.Group(); scene.add(base);
  let childGhost = null;
  {
    const g = base;
    g.add(new THREE.HemisphereLight(0x3a4f70, 0x0a0e14, 6));
    const flick = new THREE.PointLight(0x7fd0ff, 170, 20, 1.5); flick.position.set(0, 2.4, 1.5); g.add(flick);
    const red = new THREE.PointLight(0xff5a3a, 90, 14, 1.5); red.position.set(0, 0.4, 5.0); g.add(red);
    plane(g, 8, 22, stdMat(0x34393a, 0.85), 0, 0, 0, 0, -Math.PI / 2);
    const wallKind = T.wall('basement');
    const wm = new THREE.MeshStandardMaterial({ map: repTex(wallKind.map, 6, 2), bumpMap: repTex(wallKind.bumpMap, 6, 2), bumpScale: 0.4, roughness: 0.95, color: 0x9aa0a0 });
    plane(g, 22, 2.8, wm, -4, 1.4, 0, Math.PI / 2); plane(g, 22, 2.8, wm, 4, 1.4, 0, -Math.PI / 2);
    plane(g, 8, 2.8, wm, 0, 1.4, 10.5, Math.PI);
    plane(g, 8, 22, stdMat(0x1a1d1e, 0.95), 0, 2.8, 0, 0, Math.PI / 2);
    // hanging pipes & chains along corridor
    for (let i = 0; i < 8; i++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.0 + rng() * 0.6, 6), stdMat(0x555e64, 0.6)); c.position.set(-3.4 + i * 0.95, 2.3, 2.5 + (i % 2) * 1.5); g.add(c); }
    // crayon drawings along walls (black-eyed child)
    for (let i = 0; i < 5; i++) {
      const tex = makeCrayonDrawing({ seed: 5100 + i * 7, w: 420, h: 540, title: ['우리 가족', '학교', '손잡기', '내 방', '형'][i], figures: i % 2 ? 1 : 2, blackEyes: true, note: i === 4 ? '형은 나를 기억할까?' : '' });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.4), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, emissive: 0x18150f, emissiveIntensity: 0.85 }));
      const side = i % 2 ? -1 : 1; m.position.set(side * 3.97, 1.55, -1.5 + i * 2.1); m.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2; m.rotation.z = (rng() - 0.5) * 0.1; g.add(m);
    }
    // child ghost (5-year-old, yellow coat, pale stained face, half-lidded cloudy eyes)
    childGhost = createGhost('child');
    childGhost.root.position.set(0, 0, 6.2); childGhost.root.rotation.y = Math.PI; childGhost.setJaw(0.28);
    g.add(childGhost.root);
    // a small chair & toy behind him
    box(g, 0.8, 0.05, 0.8, stdMat(0x5a4028, 0.8), 0.2, 0.36, 8.4);
    box(g, 0.8, 0.45, 0.05, stdMat(0x5a4028, 0.8), 0.2, 0.6, 8.75);
    g.userData = { childGhost, flick, red };
  }

  // ============================================ SCENE 2 — FLASHBACKS (4 cuts)
  const flash = new THREE.Group(); scene.add(flash); flash.visible = false;
  {
    const g = flash;
    g.add(new THREE.HemisphereLight(0xffe8c8, 0x2a2018, 5));
    const pl = new THREE.PointLight(0xffd8a8, 50, 9, 1.5); pl.position.set(0, 1.6, 1.8); g.add(pl);
    const canvases = [];
    const titles = ['노란 장난감', '손잡기', '부르기', '어두운 방'];
    for (let i = 0; i < 4; i++) {
      const c = makeCanvas(512, 640); const x = c.getContext('2d'); const rr = makeRng(600 + i * 13);
      // faded polaroid-like memory frame drawn procedurally
      const bg = x.createLinearGradient(0, 0, 0, 640); bg.addColorStop(0, ['#2a241c', '#3a2a20', '#1c2028', '#080a10'][i]); bg.addColorStop(1, '#0a0808');
      x.fillStyle = bg; x.fillRect(0, 0, 512, 640);
      if (i === 0) { // toy car in small hand
        x.fillStyle = '#d8b02a'; x.fillRect(190, 250, 150, 80); x.fillRect(220, 210, 80, 50);
        x.fillStyle = '#111'; x.beginPath(); x.arc(220, 340, 26, 0, 6.28); x.fill(); x.beginPath(); x.arc(320, 340, 26, 0, 6.28); x.fill();
        x.fillStyle = '#c8a890'; x.beginPath(); x.ellipse(360, 320, 60, 80, 0.4, 0, 6.28); x.fill();
      } else if (i === 1) { // holding hands
        x.fillStyle = '#c8a890'; x.beginPath(); x.ellipse(180, 380, 52, 70, 0.3, 0, 6.28); x.fill();
        x.fillStyle = '#d8b898'; x.beginPath(); x.ellipse(300, 330, 34, 48, -0.2, 0, 6.28); x.fill();
        x.fillStyle = '#2a3444'; x.fillRect(120, 420, 120, 200);
      } else if (i === 2) { // calling out in the dark house
        x.fillStyle = '#d8c8a8'; x.font = `700 90px ${SERIF}`; x.textAlign = 'center'; x.fillText('“형!”', 256, 260);
        x.fillStyle = '#c8a890'; x.beginPath(); x.ellipse(256, 420, 70, 96, 0, 0, 6.28); x.fill();
      } else { // child sitting alone in dark room
        x.fillStyle = '#101216'; x.fillRect(0, 0, 512, 640);
        x.fillStyle = '#1a1e24'; x.fillRect(0, 0, 512, 640);
        x.fillStyle = '#d8b02a'; x.beginPath(); x.ellipse(256, 430, 60, 78, 0, 0, 6.28); x.fill();
        x.fillStyle = '#c8b0a0'; x.beginPath(); x.arc(256, 330, 48, 0, 6.28); x.fill();
        x.fillStyle = '#050507'; x.beginPath(); x.arc(238, 322, 13, 0, 6.28); x.fill(); x.beginPath(); x.arc(274, 322, 13, 0, 6.28); x.fill();
        x.fillStyle = 'rgba(0,0,0,0.75)'; x.fillRect(0, 0, 512, 640);
      }
      // vignette + scratches
      const vg = x.createRadialGradient(256, 320, 80, 256, 320, 420); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.88)'); x.fillStyle = vg; x.fillRect(0, 0, 512, 640);
      for (let k = 0; k < 30; k++) { x.strokeStyle = `rgba(240,230,210,${0.03 + rr() * 0.08})`; x.lineWidth = 1; const px = rr() * 512, py = rr() * 640; x.beginPath(); x.moveTo(px, py); x.lineTo(px + (rr() - 0.5) * 40, py + (rr() - 0.5) * 8); x.stroke(); }
      x.fillStyle = 'rgba(240,232,210,0.85)'; x.font = `700 34px ${SERIF}`; x.textAlign = 'center'; x.fillText(`기억 ${i + 1} · ${titles[i]}`, 256, 600);
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0 });
      const p = plane(g, 3.2, 4.0, mat, 0, 2.0, -0.5 - i * 0.01, 0, 0);
      p.rotation.z = (rr() - 0.5) * 0.05;
      canvases.push({ mesh: p, mat });
    }
    g.userData = { canvases };
  }

  // ============================================ SCENE 3 — LAST MESSAGE IN THE DARK
  const voidSc = new THREE.Group(); scene.add(voidSc); voidSc.visible = false;
  {
    const g = voidSc;
    g.add(new THREE.AmbientLight(0x1a2230, 0.4));
    const spot = new THREE.SpotLight(0xbcd8ee, 220, 16, 0.52, 0.75, 1.3); spot.position.set(0, 3.2, 5.5); spot.target.position.set(0, 0.9, 3.0); g.add(spot); g.add(spot.target);
    const ghost2 = createGhost('child');
    ghost2.root.position.set(0, 0, 3.0); ghost2.root.rotation.y = Math.PI; ghost2.setJaw(0.12);
    g.add(ghost2.root);
    const mist = new THREE.Mesh(new THREE.PlaneGeometry(10, 6), new THREE.MeshBasicMaterial({ color: 0x0a1018, transparent: true, opacity: 0.5, depthWrite: false }));
    mist.position.set(0, 1.5, 4.5); g.add(mist);
    g.userData = { ghost2, spot };
  }

  // ============================================ SCENE 4 — MORNING (bedroom + living room, no child)
  const morning = new THREE.Group(); scene.add(morning); morning.visible = false;
  let deskDrawing = null;
  {
    const g = morning;
    g.add(new THREE.HemisphereLight(0xfff0d8, 0x5a5048, 6.5));
    const sun = new THREE.DirectionalLight(0xffe8c0, 6); sun.position.set(-5, 6, 2); g.add(sun);
    // room 7 x 5.5
    plane(g, 7, 5.5, new THREE.MeshStandardMaterial({ map: repTex(T.floor('wood').map, 4, 3), roughness: 0.7, color: 0xc8b498 }), 0, 0, 0, 0, -Math.PI / 2);
    const wallMaps = T.wall('classroom');
    const wm = new THREE.MeshStandardMaterial({ map: repTex(wallMaps.map, 3, 2), roughness: 0.95, color: 0xe8dfcf });
    plane(g, 7, 2.8, wm, 0, 1.4, -2.75); plane(g, 5.5, 2.8, wm, -3.5, 1.4, 0, Math.PI / 2); plane(g, 5.5, 2.8, wm, 3.5, 1.4, 0, -Math.PI / 2); plane(g, 7, 2.8, wm, 0, 1.4, 2.75, Math.PI);
    plane(g, 7, 5.5, stdMat(0xe0dbd0, 0.95), 0, 2.8, 0, 0, Math.PI / 2);
    // sunlit window on left wall
    plane(g, 1.9, 1.7, new THREE.MeshBasicMaterial({ color: 0xfff3d8, toneMapped: false }), -3.47, 1.7, 0.2, Math.PI / 2);
    box(g, 2.06, 0.1, 0.1, stdMat(0x6a5a48, 0.8), -3.45, 2.58, 0.2); box(g, 2.06, 0.1, 0.1, stdMat(0x6a5a48, 0.8), -3.45, 0.82, 0.2);
    box(g, 0.1, 1.86, 0.1, stdMat(0x6a5a48, 0.8), -3.45, 1.7, -0.82); box(g, 0.1, 1.86, 0.1, stdMat(0x6a5a48, 0.8), -3.45, 1.7, 1.22);
    const shaft = plane(g, 4.2, 2.2, new THREE.MeshBasicMaterial({ color: 0xfff0d0, transparent: true, opacity: 0.12, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }), -1.2, 1.4, 0.6, 0, 0);
    shaft.rotation.set(0, Math.PI / 2, -0.5);
    // bed at right
    box(g, 1.9, 0.3, 2.5, stdMat(0x7a5a3a, 0.8), 2.2, 0.22, -1.2); box(g, 1.78, 0.2, 2.4, stdMat(0xd8d4c8, 0.9), 2.2, 0.48, -1.2);
    box(g, 1.8, 0.14, 1.5, stdMat(0x5a6e88, 0.9), 2.2, 0.56, -0.7); box(g, 1.0, 0.14, 0.5, stdMat(0xe6e2d8, 0.9), 2.2, 0.62, -2.05);
    // desk at back wall with the drawing (revealed at the end) + lamp + photo frame (only 3 people)
    box(g, 1.9, 0.08, 0.75, stdMat(0x6a4e36, 0.8), -0.7, 0.78, -2.3); box(g, 1.7, 0.72, 0.65, stdMat(0x4a3826, 0.8), -0.7, 0.4, -2.3);
    // family photo: 3 people, no child
    const photoTex = (() => { const c = makeCanvas(384, 288); const x = c.getContext('2d'); const gr = x.createLinearGradient(0, 0, 0, 288); gr.addColorStop(0, '#c8b48a'); gr.addColorStop(1, '#8c7a58'); x.fillStyle = gr; x.fillRect(0, 0, 384, 288); const person = (px, py, s, shirt) => { x.fillStyle = shirt; x.beginPath(); x.ellipse(px, py + 62 * s, 34 * s, 52 * s, 0, 0, 6.28); x.fill(); x.fillStyle = '#d8b898'; x.beginPath(); x.arc(px, py, 26 * s, 0, 6.28); x.fill(); x.fillStyle = '#1c1814'; x.beginPath(); x.arc(px, py - 8 * s, 27 * s, Math.PI, 0); x.fill(); }; person(82, 100, 1.0, '#4a5a6a'); person(190, 104, 0.95, '#8a5a5a'); person(294, 112, 0.86, '#3a4a5e'); x.fillStyle = 'rgba(240,220,180,0.18)'; x.fillRect(0, 0, 384, 288); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
    const photo = plane(g, 0.72, 0.54, new THREE.MeshStandardMaterial({ map: photoTex, roughness: 0.5, emissive: 0x2a2418, emissiveIntensity: 0.6 }), -1.25, 1.1, -2.68, 0, -0.14); void photo;
    box(g, 0.8, 0.6, 0.04, stdMat(0x2a2018, 0.6), -1.25, 1.1, -2.7, 0, -0.14);
    // only ONE pair of shoes near the door, toys all belong to the brother (no yellow child's things)
    box(g, 0.28, 0.1, 0.42, stdMat(0x2a2e36, 0.8), 2.6, 0.06, 2.1, 0.4); box(g, 0.28, 0.1, 0.42, stdMat(0x2a2e36, 0.8), 2.9, 0.06, 2.15, 0.3);
    box(g, 0.42, 0.34, 0.22, stdMat(0x1c2636, 0.85), 2.3, 0.17, 1.7, -0.5); // school bag
    // desk lamp + mug + clock
    const lb = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.04, 12), stdMat(0x3a4044, 0.4, { metalness: 0.6 })); lb.position.set(-0.05, 0.84, -2.2); g.add(lb);
    const lp = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.45, 8), stdMat(0x3a4044, 0.4, { metalness: 0.6 })); lp.position.set(-0.05, 1.06, -2.2); g.add(lp);
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.2, 12, 1, true), new THREE.MeshStandardMaterial({ color: 0xd8b48a, side: THREE.DoubleSide, emissive: 0xffb060, emissiveIntensity: 0.6 })); shade.position.set(-0.05, 1.3, -2.14); shade.rotation.x = 0.5; g.add(shade);
    // the drawing on the desk (same black-eyed child drawing from the basement) — hidden behind the frame, revealed at the end
    const drawingTex = makeCrayonDrawing({ seed: 3121, w: 460, h: 580, title: '형', figures: 2, blackEyes: true, note: '형, 나 여기 있어' });
    deskDrawing = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.78), new THREE.MeshStandardMaterial({ map: drawingTex, roughness: 0.9, emissive: 0x221e14, emissiveIntensity: 0.9, side: THREE.DoubleSide }));
    deskDrawing.position.set(-0.85, 0.84, -2.3); deskDrawing.rotation.x = -Math.PI / 2 + 0.14; deskDrawing.rotation.z = -0.06; g.add(deskDrawing);
    // wall calendar & morning dust motes
    plane(g, 0.7, 0.9, new THREE.MeshStandardMaterial({ map: makeTextTexture('3월', { w: 256, h: 300, bg: '#e8e2d2', fg: '#8a2a2a', font: `bold 120px ${SERIF}` }), roughness: 0.9 }), -2.3, 1.85, -2.73);
    g.userData = {};
  }

  const cam1 = [[0, [0.0, 1.7, 0.4], [0, 1.15, 6.2]], [0.12, [-0.2, 1.4, 2.4], [0, 1.0, 6.2]], [0.2, [0.0, 1.3, 4.7], [0, 1.0, 6.2]], [1, [0.0, 1.3, 4.7], [0, 1.0, 6.2]]];
  const cam4 = [[0, [0.6, 1.7, 2.2], [0.8, 1.0, -1.4]], [0.2, [-1.0, 1.55, 1.2], [-1.2, 1.05, -2.6]], [0.42, [0.2, 1.45, 1.4], [-0.8, 1.0, -2.6]], [0.62, [-0.82, 1.28, -1.3], [-0.85, 0.84, -2.3]], [0.85, [-0.86, 1.12, -1.85], [-0.85, 0.84, -2.3]], [1, [-0.86, 1.08, -1.95], [-0.85, 0.84, -2.3]]];

  let fade = 0;
  function update(p, dt, elapsed) {
    const s1 = p < 0.26, s2 = p >= 0.26 && p < 0.49, s3 = p >= 0.49 && p < 0.70, s4 = p >= 0.70;
    base.visible = s1; flash.visible = s2; voidSc.visible = s3; morning.visible = s4;
    if (s1) {
      const lp = p / 0.26;
      const { pos, look } = keyframeCam(cam1, lp);
      // rush & shake near the end of scene 1
      const sh = lp > 0.78 ? (lp - 0.78) * 0.55 : 0.01;
      camera.position.set(pos[0] + (rng() - 0.5) * sh, pos[1] + (rng() - 0.5) * sh, pos[2]);
      camera.lookAt(look[0], look[1], look[2]);
      const u = base.userData; const gh = u.childGhost;
      const t = lp;
      // child standing; at 0.55..0.85 grotesque contortion, then rush at the camera 0.85..1
      const twist = clamp01((t - 0.55) / 0.3);
      const rush = smooth(clamp01((t - 0.82) / 0.16));
      gh.root.position.set(Math.sin(elapsed * 13) * 0.08 * twist, 0, 6.2 - rush * 5.4);
      gh.root.rotation.z = Math.sin(elapsed * 9) * 0.08 * twist;
      gh.root.rotation.x = 0.02 + rush * 0.18;
      gh.headPivot.rotation.z = 0.2 + twist * (0.85 + Math.sin(elapsed * 22) * 0.2);
      gh.headPivot.rotation.y = Math.sin(elapsed * 7) * 0.25 * twist;
      gh.setJaw(0.28 + twist * 0.65 + Math.sin(elapsed * 30) * 0.1 * twist);
      gh.update(dt, elapsed, { phase: elapsed * 2 });
      u.flick.intensity = (160 + Math.sin(elapsed * 41) * 50 + (Math.random() < 0.15 ? -120 : 0)) * (1 - rush * 0.45);
      u.red.intensity = 80 + twist * 130 + Math.sin(elapsed * 24) * 22;
      if (lp > 0.92) scene.background.setRGB(0.5 * (lp - 0.92) * 10, 0.05, 0.05);
      else scene.background.setRGB(0.015, 0.02, 0.03);
    } else if (s2) {
      const lp = (p - 0.26) / 0.23;
      const u = flash.userData;
      const idx = Math.min(3, Math.floor(lp * 4));
      u.canvases.forEach((c, i) => {
        c.mat.opacity = i === idx ? Math.min(1, (lp * 4 - i) * 3) * (1 - clamp01((lp * 4 - i - 0.9) * 8)) : 0;
        c.mesh.position.z = -0.5 - i * 0.01 + (i === idx ? -0.2 : 0);
        c.mesh.rotation.z = Math.sin(elapsed * 0.8 + i) * 0.01;
      });
      camera.position.set(Math.sin(elapsed * 0.5) * 0.06, 2.0 + Math.cos(elapsed * 0.4) * 0.03, 2.4);
      camera.lookAt(0, 2.0, -0.5);
      scene.background.setRGB(0.01, 0.01, 0.012);
    } else if (s3) {
      const lp = (p - 0.49) / 0.21;
      const u = voidSc.userData;
      camera.position.set(0, 1.35, 6.6 - lp * 0.9);
      camera.lookAt(0, 1.05, 3.0);
      u.ghost2.root.position.set(0, 0, 3.0);
      u.ghost2.setJaw(0.12 + Math.sin(elapsed * 2.2) * 0.04);
      u.ghost2.update(dt, elapsed, { phase: elapsed });
      const fadeOut = clamp01((lp - 0.78) / 0.2);
      u.ghost2.root.visible = fadeOut < 0.98;
      scene.background.setRGB(0.015 * (1 - fadeOut), 0.02 * (1 - fadeOut), 0.03 * (1 - fadeOut));
      voidSc.visible = true;
      u.spot.intensity = 210 * (1 - fadeOut * 0.7) + Math.sin(elapsed * 18) * 12;
    } else {
      const lp = (p - 0.70) / 0.30;
      const { pos, look } = keyframeCam(cam4, lp);
      camera.position.set(pos[0], pos[1] + Math.sin(elapsed * 0.8) * 0.015, pos[2]);
      camera.lookAt(look[0], look[1], look[2]);
      scene.background.setRGB(0.9, 0.86, 0.76);
    }
  }
  return { scene, camera, update, subtitles: ENDING_SUBS, cues: PART3_CUES, duration: 54.0, fastDuration: 3.2 };
}
