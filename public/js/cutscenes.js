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
function cyl(parent, rt, rb, h, mat, x, y, z, seg = 12, ry = 0, rx = 0, rz = 0) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); parent.add(m); return m;
}
function sph(parent, r, mat, x, y, z, sx = 1, sy = 1, sz = 1, ws = 14, hs = 10) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, ws, hs), mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); parent.add(m); return m;
}
function stdMat(color, rough = 0.8, extra = {}) { return new THREE.MeshStandardMaterial({ color, roughness: rough, ...extra }); }
function simpleMetal(col) { return new THREE.MeshStandardMaterial({ color: col, roughness: 0.45, metalness: 0.6, emissive: 0x06080a, emissiveIntensity: 0.5 }); }

// ====================================================================== PART 1 : OPENING (v2.1.0 — full cinematic overhaul)
export const OPENING_SUBS = [
  { t0: 0.000, t1: 0.070, text: '그날 저녁. 다섯 살 동생이 사라졌다.' },
  { t0: 0.070, t1: 0.130, text: '“서준아? 어디 있니?”' },
  { t0: 0.130, t1: 0.200, text: '장난감과 작은 신발만 남은 빈 집.' },
  { t0: 0.200, t1: 0.260, text: '나는 집 밖으로 뛰쳐나갔다.' },
  { t0: 0.260, t1: 0.340, text: '“아까 작은 아이 하나가 저쪽 학교 방향으로 가는 걸 봤는데? 혹시 네 동생 아니야?”', who: '이웃' },
  { t0: 0.340, t1: 0.400, text: '“피클고등학교…?”' },
  { t0: 0.400, t1: 0.500, text: '정적뿐인 피클고등학교. 그런데 어디선가 —' },
  { t0: 0.500, t1: 0.600, text: '작은 아이 웃음소리가 들렸다.' },
  { t0: 0.600, t1: 0.740, text: '나는 건물 안으로 발을 들였다.' },
  { t0: 0.740, t1: 0.820, text: '쿵 — 등 뒤의 문이 저절로 닫혔다.' },
  { t0: 0.820, t1: 0.900, text: '“형…?”' },
  { t0: 0.900, t1: 1.001, text: 'CH.1 아무도 없는 학교' }
];
// audio / visual cues: game plays these when p crosses them (v2.1.0 sounds: scream/thunder/gateCreak/flickerBuzz)
export const PART1_CUES = [
  { p: 0.040, name: 'tick' },
  { p: 0.152, name: 'giggle' },
  { p: 0.232, name: 'creak' },
  { p: 0.300, name: 'heartbeat' },
  { p: 0.396, name: 'thunder' },
  { p: 0.505, name: 'thunder' },
  { p: 0.558, name: 'creak' },
  { p: 0.572, name: 'giggle' },
  { p: 0.640, name: 'heartbeat' },
  { p: 0.784, name: 'slam' },
  { p: 0.850, name: 'whisper' },
  { p: 0.888, name: 'whisper' },
  { p: 0.905, name: 'dark' }
];

export function createOpeningScene() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x05080f);
  scene.fog = new THREE.FogExp2(0x140f0c, 0.03);
  const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.05, 180);
  const rng = makeRng(777);
  const winTexShared = T.window();

  // ------------------------------------------------------------ shared texture helpers (cutscene only)
  const glowTex = (() => {
    const c = makeCanvas(128); const x = c.getContext('2d');
    const gr = x.createRadialGradient(64, 64, 1, 64, 64, 62);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  })();
  function glowSprite(parent, rgb, x, y, z, sx, sy = sx, opacity = 0.7) {
    const m = new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color(rgb), transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending });
    const s = new THREE.Sprite(m); s.position.set(x, y, z); s.scale.set(sx, sy, 1); parent.add(s); return s;
  }
  function makeAgedSign(text, { w = 1024, h = 224, bg = '#131a1a', fg = '#cfc7a8', accent = '#8a3a30', fontPx = 150, seed = 3, sub = '' } = {}) {
    const c = makeCanvas(w, h); const x = c.getContext('2d'); const rng2 = makeRng(seed);
    const grd = x.createLinearGradient(0, 0, 0, h); grd.addColorStop(0, bg); grd.addColorStop(0.5, '#1d2422'); grd.addColorStop(1, bg);
    x.fillStyle = grd; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) { x.fillStyle = `rgba(${rng2() < 0.5 ? '255,250,230' : '0,0,0'},${0.02 + rng2() * 0.05})`; x.fillRect(rng2() * w, rng2() * h, 8 + rng2() * 60, 1 + rng2() * 4); }
    // water streaks from top
    for (let i = 0; i < 10; i++) { const sx = rng2() * w, len = h * (0.3 + rng2() * 0.6); const g2 = x.createLinearGradient(sx, 0, sx, len); g2.addColorStop(0, 'rgba(20,16,10,0.5)'); g2.addColorStop(1, 'rgba(20,16,10,0)'); x.fillStyle = g2; x.fillRect(sx, 0, 5 + rng2() * 18, len); }
    const vg = x.createRadialGradient(w / 2, h / 2, h * 0.25, w / 2, h / 2, w * 0.6); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.62)'); x.fillStyle = vg; x.fillRect(0, 0, w, h);
    x.strokeStyle = 'rgba(200,190,160,0.35)'; x.lineWidth = Math.max(3, h * 0.025); x.strokeRect(h * 0.05, h * 0.06, w - h * 0.1, h - h * 0.12);
    const chars = [...text]; const per = Math.min(w * 0.84 / chars.length, fontPx * 1.12); const startX = w / 2 - per * (chars.length - 1) / 2;
    x.textAlign = 'center'; x.textBaseline = 'middle';
    chars.forEach((ch, i) => {
      if (ch === ' ') return;
      const cx = startX + i * per + (rng2() - 0.5) * fontPx * 0.05, cy = h * (sub ? 0.47 : 0.54) + (rng2() - 0.5) * fontPx * 0.06;
      x.save(); x.translate(cx, cy); x.rotate((rng2() - 0.5) * 0.05);
      x.font = `700 ${fontPx * (0.94 + rng2() * 0.1)}px ${SERIF}`;
      x.shadowColor = 'rgba(0,0,0,0.85)'; x.shadowBlur = 10;
      x.fillStyle = `rgba(220,210,180,0.2)`; x.fillText(ch, 2.5, 2.5);
      x.fillStyle = fg; x.globalAlpha = 0.8 + rng2() * 0.2; x.fillText(ch, 0, 0);
      if (rng2() < 0.35) { x.globalAlpha = 0.7; x.strokeStyle = bg; x.lineWidth = 2 + rng2() * 3; x.beginPath(); x.moveTo(-fontPx * 0.4, (rng2() - 0.5) * 30); x.lineTo(fontPx * 0.4, (rng2() - 0.5) * 30); x.stroke(); }
      x.restore();
    });
    if (sub) { x.fillStyle = 'rgba(206,198,172,0.8)'; x.font = `600 ${Math.round(fontPx * 0.26)}px ${SERIF}`; x.textAlign = 'center'; x.fillText(sub, w / 2, h * 0.84); }
    for (const [sx, sy] of [[h * 0.07, h * 0.12], [w - h * 0.07, h * 0.12], [h * 0.07, h - h * 0.12], [w - h * 0.07, h - h * 0.12]]) {
      const rg = x.createRadialGradient(sx, sy, 1, sx, sy, h * 0.06); rg.addColorStop(0, '#8a6a48'); rg.addColorStop(1, 'rgba(40,20,10,0)'); x.fillStyle = rg; x.beginPath(); x.arc(sx, sy, h * 0.06, 0, 6.28); x.fill();
    }
    for (let i = 0; i < 18; i++) { x.fillStyle = rng2() < 0.5 ? bg : 'rgba(80,76,66,0.6)'; x.beginPath(); x.ellipse(rng2() * w, h * 0.25 + rng2() * h * 0.5, 3 + rng2() * 9, 2 + rng2() * 5, rng2() * 3, 0, 6.28); x.fill(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  }
  function makeNightSkyTex(top = '#0a1226', mid = '#1a2a48', low = '#3a4a6a', warm = null) {
    const c = makeCanvas(512, 512); const x = c.getContext('2d');
    const gr = x.createLinearGradient(0, 0, 0, 512); gr.addColorStop(0, top); gr.addColorStop(0.55, mid); gr.addColorStop(1, low); x.fillStyle = gr; x.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 90; i++) { x.fillStyle = `rgba(220,235,255,${0.15 + Math.random() * 0.4})`; x.fillRect(Math.random() * 512, Math.random() * 280, 1.6, 1.6); }
    if (warm) { const wg = x.createRadialGradient(380, 400, 10, 380, 400, 240); wg.addColorStop(0, warm); wg.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = wg; x.fillRect(0, 0, 512, 512); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  function makePhotoTex(people = 4, warm = true) {
    const c = makeCanvas(256, 192); const x = c.getContext('2d');
    const gr = x.createLinearGradient(0, 0, 0, 192); gr.addColorStop(0, warm ? '#c8a878' : '#8a8474'); gr.addColorStop(1, warm ? '#6a5030' : '#3a3a34'); x.fillStyle = gr; x.fillRect(0, 0, 256, 192);
    const shirts = ['#3a4a5e', '#7a4a48', '#4a5a4a', '#c8a030'];
    for (let i = 0; i < people; i++) {
      const px = 52 + i * (152 / Math.max(1, people - 1)), s = i === people - 1 ? 0.7 : 0.95;
      x.fillStyle = shirts[i % shirts.length]; x.beginPath(); x.ellipse(px, 142 - (s < 0.8 ? 18 : 0), 24 * s, 34 * s, 0, 0, 6.28); x.fill();
      x.fillStyle = '#d4b090'; x.beginPath(); x.arc(px, 94 - (s < 0.8 ? 24 : 0), 17 * s, 0, 6.28); x.fill();
      x.fillStyle = '#1a1410'; x.beginPath(); x.arc(px, 88 - (s < 0.8 ? 24 : 0), 18 * s, Math.PI, 0); x.fill();
    }
    const vg = x.createRadialGradient(128, 96, 40, 128, 96, 170); vg.addColorStop(0, 'rgba(255,220,160,0.12)'); vg.addColorStop(1, 'rgba(0,0,0,0.55)'); x.fillStyle = vg; x.fillRect(0, 0, 256, 192);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  function makeBeamTex() {
    const c = makeCanvas(128, 256); const x = c.getContext('2d'); const img = x.createImageData(128, 256);
    for (let yy = 0; yy < 256; yy++) for (let xx = 0; xx < 128; xx++) {
      const vy = yy / 255, vx = xx / 127; const a = Math.pow(Math.sin(vx * Math.PI), 1.6) * Math.pow(1 - vy, 1.2) * 255; const i = (yy * 128 + xx) * 4;
      img.data[i] = 255; img.data[i + 1] = 255; img.data[i + 2] = 255; img.data[i + 3] = a * 0.85;
    }
    x.putImageData(img, 0, 0); return new THREE.CanvasTexture(c);
  }
  const beamTex = makeBeamTex();

  // ------------------------------------------------------------ improved human figure (walk-cycle joints, jacket, hair, face hint)
  function makePerson({ height = 1.72, child = false, jacket = 0x2a3444, skin = 0xc8b49c, pants = 0x14181f, hair = 0x0c0c10, hood = false, bag = false } = {}) {
    const g = new THREE.Group(); const s = height / 1.72;
    const skinMat = new THREE.MeshStandardMaterial({ color: skin, roughness: 0.82, emissive: 0x0e0a08, emissiveIntensity: 0.22 });
    const jacketMat = new THREE.MeshStandardMaterial({ color: jacket, roughness: 0.82, emissive: 0x060a12, emissiveIntensity: 0.4 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: pants, roughness: 0.88 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0x101012, roughness: 0.5 });
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.155 * s, 0.40 * s, 6, 14), jacketMat); torso.position.y = 1.11 * s; g.add(torso);
    const hips = new THREE.Mesh(new THREE.CapsuleGeometry(0.15 * s, 0.08 * s, 4, 12), pantsMat); hips.position.y = 0.84 * s; hips.rotation.z = Math.PI / 2; hips.scale.set(1, 1, 0.85); g.add(hips);
    // zipper / collar
    box(g, 0.022 * s, 0.4 * s, 0.012, stdMat(0x101418, 0.5), 0, 1.1 * s, 0.158 * s);
    if (hood) { const h = new THREE.Mesh(new THREE.SphereGeometry(0.135 * s, 14, 10, 0, Math.PI * 2, 0, 1.5), jacketMat); h.scale.set(1.05, 0.9, 1.0); h.position.set(0, 1.56 * s, -0.05 * s); g.add(h); }
    // head
    const head = new THREE.Group(); head.position.y = 1.56 * s; g.add(head);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.118 * s, 22, 16), skinMat); skull.scale.set(0.92, 1.08, 0.98); head.add(skull);
    const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.126 * s, 20, 12, 0, Math.PI * 2, 0, 1.45), new THREE.MeshStandardMaterial({ color: hair, roughness: 0.6 })); hairCap.position.y = 0.012 * s; hairCap.scale.set(0.95, 1.02, 1.02); head.add(hairCap);
    const fringe = box(head, 0.19 * s, 0.045 * s, 0.05 * s, new THREE.MeshStandardMaterial({ color: hair, roughness: 0.65 }), 0, 0.058 * s, 0.09 * s); fringe.rotation.x = 0.3;
    for (const sd of [-1, 1]) { const ear = new THREE.Mesh(new THREE.SphereGeometry(0.022 * s, 8, 8), skinMat); ear.position.set(sd * 0.108 * s, -0.005 * s, 0); ear.scale.set(0.6, 1, 0.8); head.add(ear); const eye = new THREE.Mesh(new THREE.SphereGeometry(0.012 * s, 8, 8), new THREE.MeshStandardMaterial({ color: 0x0a0a0c, roughness: 0.35 })); eye.position.set(sd * 0.04 * s, 0.008 * s, 0.107 * s); eye.scale.set(1.25, 0.85, 0.5); head.add(eye); }
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.045 * s, 0.05 * s, 0.08 * s, 10), skinMat); neck.position.y = 1.45 * s; g.add(neck);
    // arms (pivot at shoulder)
    function arm(sd) {
      const piv = new THREE.Group(); piv.position.set(sd * 0.195 * s, 1.36 * s, 0); g.add(piv);
      const a = new THREE.Mesh(new THREE.CapsuleGeometry(0.052 * s, 0.46 * s, 4, 10), jacketMat); a.position.y = -0.26 * s; piv.add(a);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.048 * s, 10, 8), skinMat); hand.position.y = -0.54 * s; hand.scale.set(0.8, 1.1, 0.9); piv.add(hand);
      piv.rotation.z = sd * 0.07; return piv;
    }
    const armL = arm(-1), armR = arm(1);
    // legs (pivot at hip)
    function leg(sd) {
      const piv = new THREE.Group(); piv.position.set(sd * 0.085 * s, 0.84 * s, 0); g.add(piv);
      const l = new THREE.Mesh(new THREE.CapsuleGeometry(0.068 * s, 0.56 * s, 4, 10), pantsMat); l.position.y = -0.37 * s; piv.add(l);
      const shoe = box(piv, 0.105 * s, 0.075 * s, 0.24 * s, shoeMat, 0, -0.735 * s, 0.055 * s);
      return piv;
    }
    const legL = leg(-1), legR = leg(1);
    if (bag) { box(g, 0.3 * s, 0.36 * s, 0.16 * s, stdMat(0x1c2636, 0.85), 0.02, 1.08 * s, -0.2 * s, 0, 0.08); box(g, 0.03 * s, 0.42 * s, 0.02 * s, stdMat(0x14181e, 0.7), -0.13 * s, 1.3 * s, -0.14 * s, 0, 0.1); box(g, 0.03 * s, 0.42 * s, 0.02 * s, stdMat(0x14181e, 0.7), 0.13 * s, 1.3 * s, -0.14 * s, 0, 0.1); }
    g.userData = { head, armL, armR, legL, legR, torso, s, height };
    return g;
  }
  function walkPose(p, phase, swing = 0.6, armSwing = 0.5) {
    const u = p.userData;
    u.legL.rotation.x = Math.sin(phase) * swing; u.legR.rotation.x = -Math.sin(phase) * swing;
    u.armL.rotation.x = -Math.sin(phase) * armSwing; u.armR.rotation.x = Math.sin(phase) * armSwing;
  }
  function resetPose(p) { const u = p.userData; u.legL.rotation.x = 0; u.legR.rotation.x = 0; u.armL.rotation.x = 0; u.armR.rotation.x = 0; }
  function pathPos(keys, t) {
    // keys: [[t, x, z], ...] smooth piecewise
    let i = 0; while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
    const a = keys[i], b = keys[i + 1]; const k = smooth(clamp01((t - a[0]) / Math.max(1e-6, b[0] - a[0])));
    return [lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
  }

  // ============================================ SCENE 1 — HOME (dusk → night, missing child)
  const home = new THREE.Group(); scene.add(home);
  const homeU = {};
  {
    const g = home;
    const floorMaps = T.floor('wood');
    const floorMat = new THREE.MeshStandardMaterial({ map: repTex(floorMaps.map, 4.5, 3.5), bumpMap: repTex(floorMaps.bumpMap, 4.5, 3.5), bumpScale: 0.22, roughnessMap: repTex(floorMaps.roughnessMap, 4.5, 3.5), roughness: 0.7, color: 0x8a6a4c });
    const wallMaps = T.wall('classroom');
    const wallMat = new THREE.MeshStandardMaterial({ map: repTex(wallMaps.map, 2.6, 1.8), bumpMap: repTex(wallMaps.bumpMap, 2.6, 1.8), bumpScale: 0.25, roughness: 0.94, color: 0xb8a88e, emissive: 0x0c0a08, emissiveIntensity: 0.7 });
    const ceilMat = stdMat(0x8a8378, 0.96, { emissive: 0x0a0908, emissiveIntensity: 0.6 });
    const trimMat = stdMat(0x3c2c1e, 0.8);
    const woodMat = stdMat(0x5e4128, 0.78);
    const woodDark = stdMat(0x36261a, 0.82);
    const sofaMat = stdMat(0x39465a, 0.96);
    const sofaCushMat = stdMat(0x4c5c74, 0.96);
    const rugTex = (() => {
      const c = makeCanvas(512, 384); const x = c.getContext('2d');
      x.fillStyle = '#4a2a28'; x.fillRect(0, 0, 512, 384);
      for (let i = 0; i < 7; i++) { x.strokeStyle = i % 2 ? '#7a5a3a' : '#2e3a48'; x.lineWidth = 14; x.strokeRect(26 + i * 24, 22 + i * 18, 512 - 52 - i * 48, 384 - 44 - i * 36); }
      for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(0,0,0,${Math.random() * 0.08})`; x.fillRect(Math.random() * 512, Math.random() * 384, 2, 2); }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    })();
    // ---- floor / ceiling / walls (room x -3.6..3.6, z -2.7..2.7, h 2.75)
    plane(g, 7.2, 5.4, floorMat, 0, 0, 0, 0, -Math.PI / 2);
    plane(g, 7.2, 5.4, ceilMat, 0, 2.75, 0, 0, Math.PI / 2);
    plane(g, 7.2, 2.75, wallMat, 0, 1.375, -2.7);                       // back wall (faces +Z)
    plane(g, 5.4, 2.75, wallMat, -3.6, 1.375, 0, Math.PI / 2);          // left wall (faces +X)
    plane(g, 5.4, 2.75, wallMat, 3.6, 1.375, 0, -Math.PI / 2);          // right wall (faces -X)
    plane(g, 7.2, 2.75, wallMat, 0, 1.375, 2.7, Math.PI);               // front wall (faces -Z)
    // baseboards & crown molding
    box(g, 7.2, 0.13, 0.05, trimMat, 0, 0.065, -2.67); box(g, 7.2, 0.1, 0.05, trimMat, 0, 0.05, 2.67);
    box(g, 0.05, 0.13, 5.4, trimMat, -3.57, 0.065, 0); box(g, 0.05, 0.13, 5.4, trimMat, 3.57, 0.065, 0);
    box(g, 7.2, 0.09, 0.07, trimMat, 0, 2.7, -2.66); box(g, 0.07, 0.09, 5.4, trimMat, -3.56, 2.7, 0); box(g, 0.07, 0.09, 5.4, trimMat, 3.56, 2.7, 0);
    // rug
    const rug = plane(g, 2.9, 2.05, new THREE.MeshStandardMaterial({ map: rugTex, roughness: 0.98, color: 0x9a8a86 }), 1.15, 0.006, 0.15, 0, -Math.PI / 2);

    // ---- window (left wall) with night sky, moon, sheer curtains, moonlight shaft
    {
      const skyTex = makeNightSkyTex('#060b1a', '#12203c', '#2a3a5a');
      // moon disc
      const mc = makeCanvas(128, 128); const mx = mc.getContext('2d'); const mg = mx.createRadialGradient(64, 64, 4, 64, 64, 60); mg.addColorStop(0, 'rgba(235,240,255,1)'); mg.addColorStop(0.35, 'rgba(190,210,245,0.85)'); mg.addColorStop(1, 'rgba(140,170,220,0)'); mx.fillStyle = mg; mx.fillRect(0, 0, 128, 128); const moonTex = new THREE.CanvasTexture(mc);
      plane(g, 2.05, 1.6, new THREE.MeshBasicMaterial({ map: skyTex }), -3.585, 1.78, 0.55, Math.PI / 2);
      const moon = new THREE.Mesh(new THREE.CircleGeometry(0.17, 24), new THREE.MeshBasicMaterial({ map: moonTex, transparent: true, depthWrite: false })); moon.position.set(-3.57, 2.12, 0.25); moon.rotation.y = Math.PI / 2; g.add(moon);
      // far roof silhouettes outside
      box(g, 0.02, 0.5, 0.8, new THREE.MeshBasicMaterial({ color: 0x05080e }), -3.572, 0.72, 1.1);
      box(g, 0.02, 0.35, 0.9, new THREE.MeshBasicMaterial({ color: 0x05080e }), -3.572, 0.8, 0.0);
      // window frame & mullions
      const wf = woodDark;
      box(g, 0.12, 0.12, 2.25, wf, -3.55, 2.62, 0.55); box(g, 0.14, 0.1, 2.3, wf, -3.52, 0.93, 0.55); // top/bottom (sill)
      box(g, 0.12, 1.78, 0.12, wf, -3.55, 1.78, -0.51); box(g, 0.12, 1.78, 0.12, wf, -3.55, 1.78, 1.61);
      box(g, 0.07, 1.62, 0.07, wf, -3.56, 1.78, 0.55); box(g, 0.07, 0.07, 2.05, wf, -3.56, 1.78, 0.55);
      // sheer curtains (two panels, slightly translucent) + curtain rod
      const curtMat = new THREE.MeshStandardMaterial({ color: 0x9aa4b4, roughness: 0.95, transparent: true, opacity: 0.55, side: THREE.DoubleSide, emissive: 0x0a1220, emissiveIntensity: 0.5 });
      const cg1 = new THREE.PlaneGeometry(0.55, 1.72, 6, 1); { const p = cg1.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 16) * 0.035); cg1.computeVertexNormals(); }
      const c1 = new THREE.Mesh(cg1, curtMat); c1.position.set(-3.47, 1.78, -0.32); c1.rotation.y = Math.PI / 2; g.add(c1);
      const c2 = new THREE.Mesh(cg1, curtMat); c2.position.set(-3.47, 1.78, 1.42); c2.rotation.y = Math.PI / 2; g.add(c2);
      homeU.curtains = [c1, c2];
      cyl(g, 0.02, 0.02, 2.6, simpleMetal(0x3a3a3a), -3.44, 2.66, 0.55, 8, 0, 0, Math.PI / 2);
      // moonlight shaft (additive sheet from the window across the floor)
      const beamMat = new THREE.MeshBasicMaterial({ map: beamTex, color: 0x86b0f0, transparent: true, opacity: 0.17, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
      const beam1 = plane(g, 2.6, 2.5, beamMat, -2.1, 1.15, 0.55, 0, 0); beam1.rotation.z = -1.02; beam1.rotation.y = 0.06;
      const beam2 = plane(g, 2.3, 2.2, beamMat, -2.05, 0.95, 0.35, 0, 0); beam2.rotation.z = -1.08; beam2.rotation.y = 0.1; beam2.material = beamMat.clone(); beam2.material.opacity = 0.1;
      homeU.beams = [beam1, beam2];
    }
    // ---- sofa along right wall (faces -X toward window) + cushions + throw
    {
      const sx = 2.82;
      box(g, 0.92, 0.36, 2.3, sofaMat, sx, 0.3, -0.35);                   // seat base
      box(g, 0.86, 0.2, 2.16, sofaCushMat, sx - 0.05, 0.52, -0.35);       // seat cushions base
      for (const cz of [-0.9, -0.35, 0.2]) box(g, 0.84, 0.16, 0.64, sofaCushMat, sx - 0.08, 0.62, cz, 0, 0, 0); // cushion segments
      box(g, 0.3, 0.86, 2.3, sofaMat, sx + 0.34, 0.78, -0.35);            // backrest
      for (const az of [-1.52, 0.82]) box(g, 0.92, 0.62, 0.2, sofaMat, sx, 0.56, az); // arms
      for (const [cz, col] of [[-1.05, 0x5a4a48], [-0.15, 0x4a5a54], [0.45, 0x6a5a3a]]) { const pil = box(g, 0.34, 0.34, 0.34, stdMat(col, 0.96), sx + 0.02, 0.84, cz, 0, 0, 0.12); pil.rotation.x = 0.15; }
      box(g, 0.72, 0.05, 0.9, stdMat(0x6a4a3a, 0.96), sx - 0.1, 0.72, 0.12, 0, 0, 0.02); // folded throw
      for (const [lx, lz] of [[sx - 0.35, -1.4], [sx - 0.35, 0.7]]) cyl(g, 0.03, 0.025, 0.14, woodDark, lx, 0.07, lz, 8);
    }
    // armchair near front-right
    {
      const ax = 2.5, az = 1.95;
      box(g, 0.9, 0.4, 0.88, sofaMat, ax, 0.32, az); box(g, 0.8, 0.15, 0.72, sofaCushMat, ax, 0.56, az);
      box(g, 0.9, 0.72, 0.22, sofaMat, ax, 0.76, az - 0.42); for (const sx of [ax - 0.46, ax + 0.46]) box(g, 0.16, 0.6, 0.86, sofaMat, sx, 0.56, az);
    }
    // coffee table + pendant lamp above it
    {
      const tx = 1.15, tz = 0.05;
      box(g, 0.78, 0.06, 1.35, woodMat, tx, 0.44, tz); box(g, 0.68, 0.05, 1.22, woodDark, tx, 0.17, tz);
      for (const [px, pz] of [[tx - 0.32, tz - 0.58], [tx + 0.32, tz - 0.58], [tx - 0.32, tz + 0.58], [tx + 0.32, tz + 0.58]]) box(g, 0.06, 0.42, 0.06, woodDark, px, 0.23, pz);
      // items on table: mugs, picture book, crayons, remote, frame
      cyl(g, 0.045, 0.04, 0.1, stdMat(0xc8c0b0, 0.6), tx - 0.18, 0.52, tz - 0.35, 12); cyl(g, 0.045, 0.04, 0.1, stdMat(0x8a3a32, 0.6), tx + 0.14, 0.52, tz + 0.28, 12);
      const book = box(g, 0.42, 0.035, 0.32, stdMat(0xd8c898, 0.85), tx + 0.1, 0.49, tz - 0.05, 0.25); void book;
      plane(g, 0.38, 0.28, new THREE.MeshStandardMaterial({ map: (() => { const c = makeCanvas(256, 192); const x = c.getContext('2d'); x.fillStyle = '#e6d8b0'; x.fillRect(0, 0, 256, 192); x.fillStyle = '#c88a3a'; x.beginPath(); x.arc(180, 70, 30, 0, 6.28); x.fill(); x.fillStyle = '#3a5a48'; x.fillRect(30, 130, 200, 16); x.fillStyle = '#7a3a32'; x.font = '700 30px ' + SERIF; x.fillText('토끼와 달', 36, 60); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })(), roughness: 0.85, emissive: 0x1a160e, emissiveIntensity: 0.5 }), tx + 0.1, 0.512, tz - 0.05, 0.25, -Math.PI / 2);
      for (let i = 0; i < 4; i++) cyl(g, 0.012, 0.012, 0.14, stdMat([0xb04030, 0x3a6a9a, 0xd0b040, 0x4a8a4a][i], 0.6), tx - 0.25 + i * 0.07, 0.49, tz + 0.35 + i * 0.03, 6, 0, 0, Math.PI / 2);
      box(g, 0.2, 0.025, 0.06, stdMat(0x1a1c20, 0.6), tx + 0.25, 0.49, tz + 0.1, -0.3);
      // pendant lamp
      const lampG = new THREE.Group(); lampG.position.set(tx, 0, tz); g.add(lampG);
      cyl(lampG, 0.006, 0.006, 0.6, simpleMetal(0x2a2a2a), 0, 2.45, 0, 6);
      const shadeMat = new THREE.MeshStandardMaterial({ color: 0xd8b888, roughness: 0.8, emissive: 0xffb060, emissiveIntensity: 0.85, side: THREE.DoubleSide });
      const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.34, 0.26, 22, 1, true), shadeMat); shade.position.set(0, 2.06, 0); lampG.add(shade);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 10), new THREE.MeshBasicMaterial({ color: 0xffd9a0 })); bulb.position.set(0, 2.0, 0); lampG.add(bulb);
      const lampLight = new THREE.PointLight(0xffbe78, 24, 9, 1.8); lampLight.position.set(0, 1.92, 0); lampG.add(lampLight);
      const lampGlow = glowSprite(lampG, 0xffc27a, 0, 2.0, 0, 1.5, 1.5, 0.5);
      homeU.lamp = lampLight; homeU.lampMat = shadeMat; homeU.lampBulb = bulb; homeU.lampGlow = lampGlow;
    }
    // ---- TV cabinet + TV + family photos + clock (back wall, z=-2.7)
    {
      box(g, 1.85, 0.48, 0.46, woodDark, 0.55, 0.26, -2.44); box(g, 1.92, 0.05, 0.5, woodMat, 0.55, 0.52, -2.44);
      for (const sx of [0.15, 0.95]) box(g, 0.7, 0.3, 0.03, stdMat(0x261a12, 0.8), sx, 0.28, -2.2);
      box(g, 0.06, 0.2, 0.06, woodDark, 0.55, 0.62, -2.44); box(g, 0.62, 0.04, 0.24, woodDark, 0.55, 0.72, -2.44);
      const screenMat = new THREE.MeshStandardMaterial({ color: 0x070b10, roughness: 0.12, metalness: 0.5, emissive: 0x0a1018, emissiveIntensity: 0.5 });
      box(g, 1.55, 0.88, 0.08, simpleMetal(0x0c0d10), 0.55, 1.22, -2.48);
      plane(g, 1.42, 0.76, screenMat, 0.55, 1.22, -2.435);
      const tvLed = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff3030 })); tvLed.position.set(1.22, 0.86, -2.42); g.add(tvLed);
      // family photos (4 people incl. small child) & 3-person old photo
      const f1 = plane(g, 0.44, 0.33, new THREE.MeshStandardMaterial({ map: makePhotoTex(4, true), roughness: 0.4, emissive: 0x2a2014, emissiveIntensity: 0.7 }), -1.1, 1.9, -2.68);
      box(g, 0.5, 0.39, 0.03, woodDark, -1.1, 1.9, -2.695);
      plane(g, 0.34, 0.26, new THREE.MeshStandardMaterial({ map: makePhotoTex(3, false), roughness: 0.4, emissive: 0x1e1810, emissiveIntensity: 0.7 }), -1.62, 1.62, -2.68);
      box(g, 0.4, 0.32, 0.03, woodDark, -1.62, 1.62, -2.695);
      // wall clock (stopped late)
      const clockTex = (() => { const c = makeCanvas(256); const x = c.getContext('2d'); x.fillStyle = '#b8b2a0'; x.beginPath(); x.arc(128, 128, 118, 0, 6.28); x.fill(); x.strokeStyle = '#1e1a16'; x.lineWidth = 9; x.beginPath(); x.arc(128, 128, 114, 0, 6.28); x.stroke(); x.lineWidth = 5; for (let i = 0; i < 12; i++) { const a = i / 12 * 6.28; x.beginPath(); x.moveTo(128 + Math.cos(a) * 94, 128 + Math.sin(a) * 94); x.lineTo(128 + Math.cos(a) * 108, 128 + Math.sin(a) * 108); x.stroke(); } x.lineWidth = 8; x.beginPath(); x.moveTo(128, 128); x.lineTo(128 + Math.cos(-1.2) * 60, 128 + Math.sin(-1.2) * 60); x.stroke(); x.beginPath(); x.moveTo(128, 128); x.lineTo(128 + Math.cos(0.7) * 88, 128 + Math.sin(0.7) * 88); x.stroke(); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
      const clock = new THREE.Mesh(new THREE.CircleGeometry(0.24, 28), new THREE.MeshStandardMaterial({ map: clockTex, roughness: 0.5, emissive: 0x181612, emissiveIntensity: 0.7 })); clock.position.set(1.9, 1.95, -2.67); g.add(clock);
      cyl(g, 0.26, 0.26, 0.03, woodDark, 1.9, 1.95, -2.685, 24, 0, Math.PI / 2);
    }
    // ---- bookshelf (back-left) with books, plush, frames
    {
      const bx = -2.55, bz = -2.42;
      box(g, 1.35, 1.95, 0.42, woodDark, bx, 0.975, bz);
      for (let r = 0; r < 5; r++) {
        box(g, 1.25, 0.035, 0.4, woodMat, bx, 0.24 + r * 0.38, bz + 0.03);
        if (r === 4) continue;
        let px = bx - 0.56;
        for (let c = 0; c < 9; c++) { const w = 0.06 + rng() * 0.05, h = 0.2 + rng() * 0.1; if (rng() < 0.15) { px += w + 0.02; continue; } const col = [0x3a2a24, 0x2a3a4a, 0x4a3a2a, 0x2e3c30, 0x4a2a30][Math.floor(rng() * 5)]; box(g, w, h, 0.24, stdMat(col, 0.85), px + w / 2, 0.26 + r * 0.38 + h / 2, bz + 0.06, 0, 0, rng() < 0.12 ? 0.18 : 0); px += w + 0.008; }
      }
      // plush bunny on a shelf + storage baskets on top
      const plushMat = stdMat(0xb89a80, 0.95);
      sph(g, 0.09, plushMat, bx + 0.35, 0.83, bz + 0.12, 0.9, 1.05, 0.8); sph(g, 0.06, plushMat, bx + 0.35, 0.95, bz + 0.12);
      for (const sd of [-1, 1]) sph(g, 0.022, plushMat, bx + 0.35 + sd * 0.035, 1.03, bz + 0.1, 0.7, 2.4, 0.5);
      box(g, 0.42, 0.26, 0.32, stdMat(0x6a5a48, 0.95), bx - 0.35, 2.08, bz); box(g, 0.36, 0.22, 0.3, stdMat(0x4a5a62, 0.95), bx + 0.1, 2.06, bz);
    }
    // ---- child's bedroom door (back wall, right) — ajar, dark room, nightlight + tiny silhouette
    {
      const dx = 2.5, dz = -2.7;
      box(g, 0.12, 2.2, 0.16, woodDark, dx - 0.55, 1.1, dz + 0.02); box(g, 0.12, 2.2, 0.16, woodDark, dx + 0.55, 1.1, dz + 0.02); box(g, 1.22, 0.14, 0.16, woodDark, dx, 2.2, dz + 0.02);
      // dark interior (in front of the wall plane so it reads as an open doorway) + door leaf ajar outward
      plane(g, 1.04, 2.12, new THREE.MeshBasicMaterial({ color: 0x04050a }), dx, 1.05, dz + 0.012);
      const leaf = new THREE.Group(); leaf.position.set(dx - 0.5, 0, dz + 0.02); leaf.rotation.y = 1.38; g.add(leaf);
      box(leaf, 0.98, 2.08, 0.06, stdMat(0x4a3524, 0.8), 0.49, 1.04, 0);
      box(leaf, 0.34, 0.5, 0.02, stdMat(0x3a2818, 0.8), 0.27, 1.5, 0.04); box(leaf, 0.34, 0.5, 0.02, stdMat(0x3a2818, 0.8), 0.7, 1.5, 0.04); box(leaf, 0.34, 0.5, 0.02, stdMat(0x3a2818, 0.8), 0.27, 0.7, 0.04); box(leaf, 0.34, 0.5, 0.02, stdMat(0x3a2818, 0.8), 0.7, 0.7, 0.04);
      sph(leaf, 0.028, simpleMetal(0x9a9a90), 0.86, 1.02, 0.06);
      // faint warm nightlight glow inside the dark room + a sliver of a small bed
      box(g, 0.9, 0.24, 0.3, stdMat(0x2a3444, 0.9), dx - 0.05, 0.14, dz - 0.55);
      const nl = new THREE.PointLight(0xffa860, 2.4, 2.2, 1.8); nl.position.set(dx + 0.3, 0.35, dz - 0.3); g.add(nl);
      homeU.nightlight = nl;
      glowSprite(g, 0xffb070, dx + 0.3, 0.35, dz - 0.25, 0.7, 0.7, 0.55);
      // small yellow raincoat jacket on the back of the door
      box(g, 0.26, 0.34, 0.06, stdMat(0xd0a62a, 0.8, { emissive: 0x2a2004, emissiveIntensity: 0.7 }), dx - 0.18, 1.2, dz - 0.62, 0.2);
      // peeking shadow child (only visible for a beat) — dark figure + two pale eyes
      const peek = new THREE.Group(); peek.position.set(dx + 0.12, 0, dz + 0.09); g.add(peek);
      const shadow = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.5, 4, 10), new THREE.MeshBasicMaterial({ color: 0x040508 })); shadow.position.y = 0.55; peek.add(shadow);
      const pHead = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 10), new THREE.MeshBasicMaterial({ color: 0x040508 })); pHead.position.y = 0.98; peek.add(pHead);
      const eyeMat = new THREE.MeshBasicMaterial({ color: 0xdfe8ee }); const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), eyeMat); eyeL.position.set(-0.05, 0.99, 0.13); peek.add(eyeL); const eyeR = eyeL.clone(); eyeR.position.x = 0.05; peek.add(eyeR);
      peek.visible = false; homeU.peek = peek; homeU.peekEyes = [eyeL, eyeR];
    }
    // ---- entrance door (front wall, left) + shoe cabinet + coat hooks with tiny yellow coat
    {
      const ex = -2.25, ez = 2.7;
      box(g, 0.14, 2.2, 0.16, woodDark, ex - 0.55, 1.1, ez - 0.02); box(g, 0.14, 2.2, 0.16, woodDark, ex + 0.55, 1.1, ez - 0.02); box(g, 1.24, 0.14, 0.16, woodDark, ex, 2.2, ez - 0.02);
      const eleaf = new THREE.Group(); eleaf.position.set(ex - 0.5, 0, ez - 0.02); eleaf.rotation.y = 0.55; g.add(eleaf);
      box(eleaf, 0.98, 2.08, 0.07, stdMat(0x3c2c1e, 0.8), 0.49, 1.04, 0); sph(eleaf, 0.03, simpleMetal(0x9a9a90), 0.86, 1.02, -0.06);
      plane(g, 1.0, 2.08, new THREE.MeshBasicMaterial({ color: 0x080a12 }), ex + 0.02, 1.04, ez + 0.05, Math.PI);
      // shoe cabinet + shoes (grown-ups' + tiny yellow slippers)
      box(g, 0.42, 0.85, 1.0, woodDark, -3.32, 0.43, 2.0); box(g, 0.46, 0.05, 1.05, woodMat, -3.32, 0.87, 2.0);
      box(g, 0.12, 0.1, 0.26, stdMat(0x2a2e36, 0.8), -2.95, 0.06, 2.25, 0.15); box(g, 0.12, 0.1, 0.26, stdMat(0x2a2e36, 0.8), -2.78, 0.06, 2.28, 0.1);
      // coat hooks rail with small yellow raincoat & child's bag
      box(g, 1.05, 0.06, 0.05, woodMat, -1.15, 1.7, 2.66);
      for (const hx of [-1.55, -1.15, -0.75]) sph(g, 0.025, simpleMetal(0x8a8a80), hx, 1.68, 2.62);
      const ycoat = new THREE.Group(); ycoat.position.set(-1.15, 0, 2.64); g.add(ycoat);
      box(ycoat, 0.36, 0.48, 0.12, stdMat(0xd2a82a, 0.82, { emissive: 0x2a2204, emissiveIntensity: 0.7 }), 0, 1.25, 0);
      box(ycoat, 0.1, 0.34, 0.1, stdMat(0xd2a82a, 0.82, { emissive: 0x2a2204, emissiveIntensity: 0.7 }), -0.2, 1.28, 0, 0, 0, 0.3);
      box(ycoat, 0.1, 0.34, 0.1, stdMat(0xd2a82a, 0.82, { emissive: 0x2a2204, emissiveIntensity: 0.7 }), 0.2, 1.28, 0, 0, 0, -0.3);
      box(g, 0.24, 0.28, 0.12, stdMat(0x2a6a8a, 0.85), -0.78, 1.28, 2.64); // small blue school bag
    }
    // ---- child's drawings on the right wall & back wall
    {
      for (const [px, pz, ry, seed, title, figs, note] of [[3.56, 0.1, -Math.PI / 2, 4101, '우리 가족', 4, ''], [3.56, -0.75, -Math.PI / 2, 4102, '학교', 2, '형'], [-0.15, -2.66, 0, 4103, '노란 자동차', 1, '']]) {
        const tex = makeCrayonDrawing({ seed, w: 420, h: 520, title, figures: figs, blackEyes: true, note });
        const m = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.62), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92, color: 0xb8b0a0 })); m.position.set(px, 1.62, pz); m.rotation.y = ry; g.add(m);
        box(g, 0.52, 0.03, 0.02, stdMat(0xcfc6a0, 0.8), px, 1.94, pz, ry);
      }
    }
    // ---- scattered toys & tiny slippers on the floor (the missing child's traces)
    {
      // yellow toy car (hero prop)
      const car = new THREE.Group(); car.position.set(-0.62, 0.055, 0.98); car.rotation.y = 0.55; g.add(car);
      const yel = stdMat(0xd8b02a, 0.55, { emissive: 0x3a2e06, emissiveIntensity: 0.75 });
      box(car, 0.3, 0.11, 0.17, yel, 0, 0.08, 0); box(car, 0.15, 0.09, 0.15, yel, 0.02, 0.17, 0);
      for (const [wx, wz] of [[-0.09, 0.09], [0.09, 0.09], [-0.09, -0.09], [0.09, -0.09]]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.035, 12), stdMat(0x0e0e10, 0.8)); w.rotation.x = Math.PI / 2; w.position.set(wx, 0.045, wz); car.add(w); }
      box(car, 0.06, 0.03, 0.19, simpleMetal(0x9a9a94), 0.12, 0.09, 0); // bumper
      // tiny yellow slippers (a pair, one toppled)
      for (const [sx, sz, rot] of [[-1.75, 1.5, 0.4], [-1.5, 1.62, -0.25]]) {
        const sl = new THREE.Group(); sl.position.set(sx, 0.002, sz); sl.rotation.y = rot; g.add(sl);
        box(sl, 0.1, 0.035, 0.2, stdMat(0xe2ddca, 0.65), 0, 0.02, 0);
        const up = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 10), stdMat(0xd6ac2a, 0.75, { emissive: 0x2a2204, emissiveIntensity: 0.75 })); up.scale.set(0.82, 0.7, 1.45); up.position.set(0, 0.055, -0.02); sl.add(up);
      }
      // wooden blocks
      for (const [bx, bz, col, ry, rzz] of [[-0.2, 0.55, 0xb04a3a, 0.3, 0], [0.02, 0.48, 0x3a6a9a, 0.8, 0], [0.1, 0.7, 0xd0a83a, 0.1, 0], [-0.35, 0.72, 0x4a8a5a, 0.6, 0], [-0.1, 0.86, 0xc86a3a, 1.1, 0.5]]) box(g, 0.085, 0.085, 0.085, stdMat(col, 0.75), bx, 0.045, bz, ry, 0, rzz);
      // plush bunny on the floor near the coffee table
      const pl = new THREE.Group(); pl.position.set(0.32, 0.12, 1.28); pl.rotation.y = -0.7; g.add(pl);
      const plMat = stdMat(0xc0a48a, 0.96);
      sph(pl, 0.105, plMat, 0, 0.02, 0, 0.95, 1.0, 0.85); sph(pl, 0.075, plMat, 0, 0.15, 0.02);
      for (const sd of [-1, 1]) sph(pl, 0.028, plMat, sd * 0.045, 0.255, 0, 0.7, 2.5, 0.5);
      for (const sd of [-1, 1]) sph(pl, 0.04, plMat, sd * 0.09, 0.03, 0.05, 0.8, 0.8, 1.3);
      // red ball
      sph(g, 0.085, stdMat(0x9a3030, 0.7, { emissive: 0x200606, emissiveIntensity: 0.5 }), -1.25, 0.085, 0.42);
      // crayons on the floor near table
      for (let i = 0; i < 5; i++) cyl(g, 0.011, 0.011, 0.12, stdMat([0xb04030, 0x3a6a9a, 0xd0b040, 0x4a8a4a, 0x8a4a9a][i], 0.6), 0.35 + rng() * 0.5, 0.012, 0.55 + rng() * 0.4, 6, rng() * 3, 0, Math.PI / 2);
    }
    // ---- lighting
    g.add(new THREE.HemisphereLight(0x3a4a6e, 0x1c1610, 1.05));
    const moonLight = new THREE.PointLight(0x7ea8ea, 18, 8.5, 1.8); moonLight.position.set(-2.95, 1.95, 0.55); g.add(moonLight);
    const fillWarm = new THREE.PointLight(0xffb070, 5, 6, 1.8); fillWarm.position.set(-0.6, 1.2, 1.6); g.add(fillWarm);
    homeU.moonLight = moonLight; homeU.hemi = g.children[g.children.length - 1];
    // window spill glow on floor (subtle rectangle)
    const spill = plane(g, 1.9, 1.35, new THREE.MeshBasicMaterial({ map: glowTex, color: 0x6f9be0, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending }), -2.2, 0.012, 0.55, 0, -Math.PI / 2); void spill;
    // ---- dust motes in the room (warm/cool)
    {
      const N = 220; const pos = new Float32Array(N * 3); const seed = [];
      for (let i = 0; i < N; i++) { pos[i * 3] = -3.3 + rng() * 6.6; pos[i * 3 + 1] = 0.15 + rng() * 2.4; pos[i * 3 + 2] = -2.4 + rng() * 4.8; seed.push({ ph: rng() * 6.28, sp: 0.02 + rng() * 0.05, y: pos[i * 3 + 1] }); }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const pts = new THREE.Points(geo, new THREE.PointsMaterial({ map: glowTex, color: 0xd8c8a8, size: 0.028, transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true })); pts.frustumCulled = false; g.add(pts);
      homeU.dust = { geo, seed, N };
    }
    // ---- brother
    const brother = makePerson({ height: 1.72, jacket: 0x27354a, skin: 0xa8907a, pants: 0x14181f, hair: 0x0c0c10, bag: false });
    brother.position.set(-2.1, 0, 2.3); g.add(brother); homeU.brother = brother;
  }

  // ============================================ SCENE 2 — NEIGHBOURHOOD STREET AT NIGHT (rain, lamps, utility poles, houses, neighbour)
  const street = new THREE.Group(); scene.add(street); street.visible = false;
  const streetU = {};
  {
    const g = street;
    g.add(new THREE.HemisphereLight(0x2a3e64, 0x0a0e16, 1.1));
    const moonDir = new THREE.DirectionalLight(0x6f96d8, 0.9); moonDir.position.set(-10, 18, 6); g.add(moonDir);
    // wet asphalt road x -3.6..3.6, z -10..38
    const roadMaps = T.floor('concrete');
    const roadMat = new THREE.MeshStandardMaterial({ map: repTex(roadMaps.map, 5, 16), bumpMap: repTex(roadMaps.bumpMap, 5, 16), bumpScale: 0.12, roughnessMap: repTex(roadMaps.roughnessMap, 5, 16), roughness: 0.38, metalness: 0.22, color: 0x3c4858 });
    plane(g, 7.4, 48, roadMat, 0, 0, 14, 0, -Math.PI / 2);
    // sidewalks & curbs
    const walkMaps = T.floor('terrazzo');
    const walkMat = new THREE.MeshStandardMaterial({ map: repTex(walkMaps.map, 2, 20), roughness: 0.55, metalness: 0.08, color: 0x566070 });
    for (const sd of [-1, 1]) {
      plane(g, 3.2, 48, walkMat, sd * 5.3, 0.09, 14, 0, -Math.PI / 2);
      box(g, 0.16, 0.18, 48, stdMat(0x4a5560, 0.8), sd * 3.72, 0.09, 14);
    }
    // lane dashes (wet sheen)
    for (let z = -6; z < 36; z += 3.2) plane(g, 0.14, 1.5, new THREE.MeshStandardMaterial({ color: 0x8a9298, roughness: 0.4, emissive: 0x2a3238, emissiveIntensity: 0.6 }), 0, 0.008, z, 0, -Math.PI / 2);
    // ---- houses & boundary walls
    const houseCols = [0x4a4238, 0x3c4048, 0x4a3e36, 0x383e44, 0x443c3a];
    const winTex = T.window();
    streetU.litWindows = [];
    for (let i = 0; i < 6; i++) {
      for (const sd of [-1, 1]) {
        const zc = 0 + i * 5.6, x = sd * (8.6 + (i % 2) * 0.35), h = 4.1 + ((i * 3 + (sd > 0 ? 1 : 0)) % 3) * 0.7;
        const wmap = T.wall(i % 2 ? 'classroom' : 'lobby');
        const hm = new THREE.MeshStandardMaterial({ map: repTex(wmap.map, 2.2, 2), bumpMap: repTex(wmap.bumpMap, 2.2, 2), bumpScale: 0.25, roughness: 0.95, color: houseCols[(i + (sd > 0 ? 1 : 0)) % 5] });
        box(g, 4.6, h, 4.6, hm, x + sd * 1.2, h / 2, zc);                              // house body
        // hip roof
        const roof = new THREE.Mesh(new THREE.ConeGeometry(3.45, 1.5, 4), stdMat(0x181c22, 0.85)); roof.position.set(x + sd * 1.2, h + 0.75, zc); roof.rotation.y = Math.PI / 4; roof.scale.set(1.08, 1, 1.08); g.add(roof);
        // facing windows (toward road side)
        for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) {
          const lit = (i === 1 && sd === 1 && c === 0 && r === 0) || (i === 3 && sd === -1 && c === 1 && r === 1) || (i === 5 && sd === 1 && c === 1 && r === 0);
          const colHex = lit ? (i === 3 ? 0xffc274 : 0x9fd0ff) : 0x0a1018;
          const fx = x + sd * 1.2 - sd * 2.32, fz = zc - 0.9 + c * 1.8, fy = 1.55 + r * 1.65;
          box(g, 0.1, 1.15, 1.02, woodMatDark(), fx, fy, fz);
          const wm = new THREE.MeshStandardMaterial({ map: winTex, emissive: new THREE.Color(colHex), emissiveMap: winTex, emissiveIntensity: lit ? 1.5 : 0.16, color: lit ? 0x8a7a5a : 0x1a2a3a, roughness: 0.15 });
          const wplane = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 0.96), wm); wplane.position.set(fx - sd * 0.06, fy, fz); wplane.rotation.y = sd > 0 ? -Math.PI / 2 : Math.PI / 2; g.add(wplane);
          if (lit) { const lt = new THREE.PointLight(colHex, 9, 6, 1.8); lt.position.set(fx - sd * 0.7, fy, fz); g.add(lt); glowSprite(g, colHex, fx - sd * 0.15, fy, fz, 1.4, 1.4, 0.4); streetU.litWindows.push({ mat: wm, light: lt, base: 1.5 }); }
        }
        // door + porch light
        const dx = x + sd * 1.2 - sd * 2.33, dz = zc + 0.4;
        box(g, 0.08, 1.9, 0.86, stdMat(0x241c16, 0.8), dx, 0.98, dz);
        // boundary wall along sidewalk with pillar & fence
        const wx = sd * 6.55;
        const bw = box(g, 0.42, 1.35, 5.4, new THREE.MeshStandardMaterial({ map: repTex(T.wall('lobby').map, 1.8, 0.8), roughness: 0.95, color: 0x4a4640 }), wx, 0.72, zc);
        void bw;
        box(g, 0.5, 0.1, 5.5, stdMat(0x3a3e42, 0.9), wx, 1.45, zc);
        for (const pz of [zc - 2.7, zc + 2.7]) box(g, 0.62, 1.75, 0.62, stdMat(0x44484c, 0.92), wx, 0.92, pz);
        for (let b = 0; b < 10; b++) cyl(g, 0.018, 0.018, 0.75, simpleMetal(0x30383c), wx, 1.86, zc - 2.45 + b * 0.54, 5);
        box(g, 0.03, 0.035, 5.3, simpleMetal(0x30383c), wx, 2.2, zc); box(g, 0.03, 0.035, 5.3, simpleMetal(0x30383c), wx, 1.62, zc);
      }
    }
    function woodMatDark() { return stdMat(0x2e241a, 0.85); }
    // ---- street lamps with glow, cone, ground pool & point lights
    function addLamp(x, z, armDir = 1, color = 0x9fd4ff) {
      const lg = new THREE.Group(); lg.position.set(x, 0, z); g.add(lg);
      cyl(lg, 0.07, 0.12, 5.4, simpleMetal(0x3a4248), 0, 2.7, 0, 10);
      cyl(lg, 0.05, 0.06, 1.05, simpleMetal(0x3a4248), armDir * 0.48, 5.38, 0, 8, 0, 0, Math.PI / 2);
      const hx = armDir * 0.95;
      box(lg, 0.52, 0.12, 0.26, stdMat(0x22282c, 0.6), hx, 5.35, 0);
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.04, 0.18), new THREE.MeshBasicMaterial({ color: color })); lens.position.set(hx, 5.28, 0); lg.add(lens);
      const pl = new THREE.PointLight(color, 44, 19, 1.7); pl.position.set(hx, 5.05, 0); lg.add(pl);
      const spr = glowSprite(lg, color, hx, 5.25, 0, 2.2, 2.2, 0.75);
      const coneMat = new THREE.MeshBasicMaterial({ map: beamTex, color, transparent: true, opacity: 0.06, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
      const cone = new THREE.Mesh(new THREE.ConeGeometry(2.8, 5.2, 20, 1, true), coneMat); cone.position.set(hx, 2.62, 0); lg.add(cone);
      const pool = plane(lg, 6.2, 4.6, new THREE.MeshBasicMaterial({ map: glowTex, color, transparent: true, opacity: 0.28, depthWrite: false, blending: THREE.AdditiveBlending }), hx, 0.02, 0, 0, -Math.PI / 2); void pool;
      streetU.lamps.push({ light: pl, spr, lens, z: 0, seed: rng() * 10, base: 44 });
    }
    streetU.lamps = [];
    addLamp(4.15, 2.2, -1); addLamp(-4.1, 10.0, 1); addLamp(4.15, 17.5, -1); addLamp(-4.1, 25.0, 1);
    // ---- utility poles & sagging wires
    const poleMat = stdMat(0x241f1a, 0.9);
    const wirePts = [];
    for (const [px, pz] of [[-5.9, 4.5], [5.9, 11.5], [-5.9, 19.5], [5.9, 27.5]]) {
      cyl(g, 0.11, 0.15, 7.8, poleMat, px, 3.9, pz, 8);
      for (const cy of [7.1, 6.6]) box(g, 1.5, 0.08, 0.08, poleMat, px, cy, pz);
      for (const ox of [-0.6, -0.2, 0.2, 0.6]) box(g, 0.08, 0.14, 0.08, simpleMetal(0x5a6064), px + ox, 7.2, pz);
      if (px > 0) cyl(g, 0.2, 0.2, 0.55, simpleMetal(0x3a4044), px + 0.32, 5.6, pz, 10);
    }
    for (let p = 0; p < 3; p++) {
      const a = [[-5.9, 4.5], [5.9, 11.5], [-5.9, 19.5], [5.9, 27.5]][p], b = [[-5.9, 4.5], [5.9, 11.5], [-5.9, 19.5], [5.9, 27.5]][p + 1];
      for (const w of [-0.55, 0, 0.55]) {
        const pts = []; for (let i = 0; i <= 12; i++) { const k = i / 12; pts.push(new THREE.Vector3(lerp(a[0], b[0], k) + w * 0.4, 7.15 - Math.sin(k * Math.PI) * 0.55, lerp(a[1], b[1], k))); }
        const geo = new THREE.BufferGeometry().setFromPoints(pts); const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0x0a0d12 })); g.add(line); wirePts.push(line);
      }
    }
    // ---- trees (dark silhouettes) + hedge
    function addTree(x, z, h = 5.5) {
      const tg = new THREE.Group(); tg.position.set(x, 0, z); g.add(tg);
      cyl(tg, 0.16, 0.24, h * 0.55, stdMat(0x1a1612, 0.95), 0, h * 0.275, 0, 8);
      for (const [ox, oy, oz, r] of [[0, h * 0.68, 0, h * 0.3], [0.7, h * 0.58, 0.3, h * 0.22], [-0.6, h * 0.6, -0.3, h * 0.24], [0.2, h * 0.85, -0.2, h * 0.2]]) {
        const fol = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), stdMat(0x0c1814, 0.98)); fol.position.set(ox, oy, oz); fol.scale.y = 0.8; fol.rotation.set(rng() * 3, rng() * 3, 0); tg.add(fol);
      }
    }
    addTree(-7.6, 6.5, 5.2); addTree(7.9, 14.2, 5.8); addTree(-7.8, 21.5, 5.5); addTree(7.7, 30, 5.2);
    // distant school silhouette at the end of the road (z 31..35)
    {
      const sg = new THREE.Group(); sg.position.set(0, 0, 31); sg.rotation.y = Math.PI; g.add(sg);
      const facMat = new THREE.MeshStandardMaterial({ map: repTex(T.wall('lobby').map, 9, 4.5), bumpMap: repTex(T.wall('lobby').bumpMap, 9, 4.5), bumpScale: 0.35, roughness: 0.9, color: 0x6f89a8, emissive: 0x0c1626, emissiveIntensity: 1.1 });
      const rimL = new THREE.DirectionalLight(0x8fb8f0, 0.9); rimL.position.set(5, 14, 18); g.add(rimL);
      const wash = new THREE.SpotLight(0x9fc6f0, 150, 70, 0.52, 0.6, 1.2); wash.position.set(3, 16, 21); wash.target.position.set(0, 5.5, 31); g.add(wash); g.add(wash.target);
      box(sg, 21, 10.5, 4, facMat, 0, 5.25, 0); box(sg, 6.4, 12.6, 4.4, facMat, 0, 6.3, 0.3);
      const sgn = new THREE.Mesh(new THREE.PlaneGeometry(8.0, 1.5), new THREE.MeshBasicMaterial({ map: makeAgedSign('피클고등학교', { w: 768, h: 170, fontPx: 116, bg: '#243640', fg: '#fff8dc', seed: 77 }), toneMapped: false })); sgn.position.set(0, 10.4, 2.56); sg.add(sgn);
      glowSprite(sg, 0xbfe0ff, 0, 10.4, 2.9, 7.0, 1.7, 0.35);
      for (let r = 0; r < 3; r++) for (let c = 0; c < 9; c++) {
        if (Math.abs(-8.8 + c * 2.2) < 3.4 && r < 2) continue;
        const lit = (r === 1 && c === 6) || (r === 2 && c === 1) || (r === 0 && c === 2) || (r === 0 && c === 5) || (r === 2 && c === 6);
        box(sg, 1.42, 1.72, 0.08, new THREE.MeshBasicMaterial({ color: 0x0a121c }), -8.8 + c * 2.2, 2.4 + r * 2.7, 2.04);
        const wm = new THREE.MeshBasicMaterial({ color: lit ? 0xc4e6ff : 0x2e4a68 });
        const wp = new THREE.Mesh(new THREE.PlaneGeometry(1.24, 1.54), wm); wp.position.set(-8.8 + c * 2.2, 2.4 + r * 2.7, 2.1); sg.add(wp);
        if (lit) glowSprite(sg, 0x9fd4ff, -8.8 + c * 2.2, 2.4 + r * 2.7, 2.3, 2.2, 2.2, 0.5);
      }
      const clockR = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.64, 24), new THREE.MeshBasicMaterial({ color: 0xa8b8c8, side: THREE.DoubleSide })); clockR.position.set(0, 8.3, 2.52); sg.add(clockR);
      const clockF = new THREE.Mesh(new THREE.CircleGeometry(0.5, 24), new THREE.MeshBasicMaterial({ color: 0x1a2836 })); clockF.position.set(0, 8.3, 2.51); sg.add(clockF);
      box(sg, 0.06, 0.36, 0.02, new THREE.MeshBasicMaterial({ color: 0xd8e0e8 }), 0.0, 8.42, 2.53);
      box(sg, 0.3, 0.06, 0.02, new THREE.MeshBasicMaterial({ color: 0xd8e0e8 }), 0.12, 8.3, 2.53);
      // gate silhouette
      for (const sd of [-1, 1]) box(sg, 0.8, 3.0, 0.8, facMat, sd * 2.8, 1.5, -2.6);
    }
    // puddles + light reflections on wet road
    const puddleMat = new THREE.MeshStandardMaterial({ color: 0x0a1626, roughness: 0.04, metalness: 0.55, transparent: true, opacity: 0.82 });
    for (let i = 0; i < 12; i++) { const p = new THREE.Mesh(new THREE.CircleGeometry(0.5 + rng() * 1.1, 20), puddleMat); p.rotation.x = -Math.PI / 2; p.scale.y = 0.5; p.position.set((rng() - 0.5) * 6.4, 0.012, -6 + rng() * 24); g.add(p); }
    for (const [rx, rz, col] of [[-1.2, 2.2, 0x6fa8e0], [1.0, 10, 0x6fa8e0], [-0.8, 17.5, 0x6fa8e0], [0.6, 25, 0x6fa8e0]]) plane(g, 1.1, 5.2, new THREE.MeshBasicMaterial({ map: glowTex, color: col, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending }), rx, 0.016, rz, 0, -Math.PI / 2);
    // rain mist near school
    for (let i = 0; i < 3; i++) plane(g, 26, 6, new THREE.MeshBasicMaterial({ map: glowTex, color: 0x5f7fa8, transparent: true, opacity: 0.05, depthWrite: false, blending: THREE.AdditiveBlending }), 0, 3.2, 30 + i * 2.5);
    // ---- characters
    const brother = makePerson({ height: 1.72, jacket: 0x27354a, skin: 0xc8b49c, pants: 0x14181f, hair: 0x0c0c10, bag: true });
    brother.position.set(0.8, 0, -5.5); g.add(brother);
    const neighbour = makePerson({ height: 1.6, jacket: 0x5a4a3a, skin: 0xc4a88a, pants: 0x1e2026, hair: 0x1a1512, hood: false });
    neighbour.position.set(4.55, 0.09, 8.1); g.add(neighbour);
    // umbrella over the neighbour
    const um = new THREE.Group(); um.position.set(4.55, 0.09, 8.1); g.add(um);
    cyl(um, 0.014, 0.014, 1.25, simpleMetal(0x22262a), 0.18, 1.42, 0.02, 8);
    const canopy = new THREE.Mesh(new THREE.ConeGeometry(0.78, 0.32, 16, 1, true), stdMat(0x2a2e38, 0.85, { side: THREE.DoubleSide })); canopy.position.set(0.18, 2.12, 0.02); um.add(canopy);
    // child glimpse across the far road (yellow raincoat)
    const kid = makePerson({ height: 0.95, jacket: 0xd2a82a, skin: 0xd0c0b0, pants: 0x2a2a30, hair: 0x0c0c10 });
    kid.position.set(-3.2, 0, 22); kid.visible = false; g.add(kid);
    streetU.brother = brother; streetU.neighbour = neighbour; streetU.umbrella = um; streetU.kid = kid;
  }

  // ============================================ SCENE 3 — PICKLE HIGH SCHOOL GATE & ENTRANCE (night, rain, lightning, gate/door slam)
  const gate = new THREE.Group(); scene.add(gate); gate.visible = false;
  const gateU = {};
  {
    const g = gate;
    g.add(new THREE.HemisphereLight(0x22365a, 0x070a10, 0.95));
    const moonDir = new THREE.DirectionalLight(0x6f96d8, 1.1); moonDir.position.set(-12, 22, 10); g.add(moonDir);
    // wet ground: courtyard paving x -30..30, z -24..14
    const gm = T.floor('terrazzo');
    const groundMat = new THREE.MeshStandardMaterial({ map: repTex(gm.map, 26, 20), bumpMap: repTex(gm.bumpMap, 26, 20), bumpScale: 0.1, roughnessMap: repTex(gm.roughnessMap, 26, 20), roughness: 0.34, metalness: 0.22, color: 0x4a5562 });
    plane(g, 70, 60, groundMat, 0, 0, -6, 0, -Math.PI / 2);
    // main path (lighter stone tiles) from gate to steps
    const pm = T.floor('concrete');
    plane(g, 4.4, 14.4, new THREE.MeshStandardMaterial({ map: repTex(pm.map, 3, 9), roughness: 0.36, metalness: 0.2, color: 0x5c6672 }), 0, 0.008, -6.4, 0, -Math.PI / 2);
    for (const sd of [-1, 1]) { box(g, 0.16, 0.12, 14.2, stdMat(0x3a424a, 0.8), sd * 2.3, 0.06, -6.4); }
    // grass strips & low hedges along the path
    const grassMat = stdMat(0x0e1a14, 0.98);
    for (const sd of [-1, 1]) { plane(g, 6.5, 13.5, grassMat, sd * 5.9, 0.012, -6.6, 0, -Math.PI / 2); }
    for (let i = 0; i < 7; i++) { const hz = -1.8 - i * 1.7; if (i === 3) continue; for (const sd of [-1, 1]) box(g, 0.65, 0.62, 1.35, stdMat(0x14241a, 0.98), sd * 2.85, 0.31, hz); }
    // puddles with lamp reflections
    const puddleMat = new THREE.MeshStandardMaterial({ color: 0x0a1626, roughness: 0.03, metalness: 0.6, transparent: true, opacity: 0.8 });
    for (let i = 0; i < 14; i++) { const p = new THREE.Mesh(new THREE.CircleGeometry(0.45 + rng() * 1.15, 20), puddleMat); p.rotation.x = -Math.PI / 2; p.scale.y = 0.5; p.position.set((rng() - 0.5) * 11, 0.014, -13 + rng() * 16); g.add(p); }
    // ---- boundary wall & pillars either side of the gate (z=0)
    const brick = T.wall('lobby');
    const wallMatG = new THREE.MeshStandardMaterial({ map: repTex(brick.map, 6, 1.2), bumpMap: repTex(brick.bumpMap, 6, 1.2), bumpScale: 0.3, roughness: 0.95, color: 0x4a5058 });
    for (const sd of [-1, 1]) {
      box(g, 12.6, 2.35, 0.5, wallMatG, sd * 9.9, 1.175, 0);
      box(g, 12.7, 0.14, 0.62, stdMat(0x3a4048, 0.9), sd * 9.9, 2.42, 0);
      for (let i = 0; i < 6; i++) { const px = sd * (4.2 + i * 2.35); box(g, 0.66, 2.65, 0.66, stdMat(0x414852, 0.92), px, 1.32, 0); box(g, 0.78, 0.14, 0.78, stdMat(0x363c44, 0.9), px, 2.72, 0); }
      // iron fence on the wall
      for (let i = 0; i < 22; i++) cyl(g, 0.018, 0.018, 0.95, simpleMetal(0x2a3036), sd * (3.8 + i * 0.55), 2.98, 0, 5);
      box(g, 12.2, 0.045, 0.045, simpleMetal(0x2a3036), sd * 9.7, 3.45, 0); box(g, 12.2, 0.045, 0.045, simpleMetal(0x2a3036), sd * 9.7, 2.6, 0);
    }
    // gate pillars
    for (const sd of [-1, 1]) {
      const pmat = new THREE.MeshStandardMaterial({ map: repTex(brick.map, 1.2, 1.6), bumpMap: repTex(brick.bumpMap, 1.2, 1.6), bumpScale: 0.3, roughness: 0.95, color: 0x4e5660 });
      box(g, 1.05, 3.5, 1.05, pmat, sd * 3.05, 1.75, 0.1); box(g, 1.3, 0.3, 1.3, stdMat(0x3c444e, 0.9), sd * 3.05, 0.15, 0.1);
      box(g, 1.28, 0.22, 1.28, stdMat(0x3c444e, 0.9), sd * 3.05, 3.62, 0.1); box(g, 0.9, 0.16, 0.9, stdMat(0x343a42, 0.9), sd * 3.05, 3.8, 0.1);
      // ball lamp on pillars
      sph(g, 0.17, new THREE.MeshStandardMaterial({ color: 0x55584e, emissive: 0xffc480, emissiveIntensity: 1.1, roughness: 0.4 }), sd * 3.05, 4.05, 0.1);
      glowSprite(g, 0xffc480, sd * 3.05, 4.05, 0.1, 1.5, 1.5, 0.45);
    }
    // gate name plaque on right pillar (facing outside +Z)
    const plaque = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.42), new THREE.MeshBasicMaterial({ map: makeAgedSign('피클고등학교 정문', { w: 640, h: 260, fontPx: 100, bg: '#1c1610', fg: '#d8c8a0', seed: 9 }), toneMapped: false }));
    plaque.position.set(3.05, 2.55, 0.64); g.add(plaque);
    const plaqueIn = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.42), new THREE.MeshBasicMaterial({ map: makeAgedSign('피클고등학교 정문', { w: 640, h: 260, fontPx: 100, bg: '#161c1a', fg: '#c8c8b0', seed: 10 }), toneMapped: false }));
    plaqueIn.position.set(3.05, 2.55, -0.44); plaqueIn.rotation.y = Math.PI; g.add(plaqueIn);
    // ---- iron double gate (hinged at x = ∓2.52, z=0.1); built extending +X then mirrored
    function makeGateLeaf() {
      const lg = new THREE.Group(); const iron = simpleMetal(0x20262c);
      const W = 2.46;
      for (let i = 0; i < 11; i++) { const x = 0.1 + i * (W - 0.12) / 10; cyl(lg, 0.026, 0.026, 2.35, iron, x, 1.45, 0, 6); const tip = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.2, 6), iron); tip.position.set(x, 2.72, 0); lg.add(tip); }
      for (const ry of [0.42, 1.42, 2.42]) box(lg, W, 0.075, 0.05, iron, W / 2, ry, 0);
      box(lg, W, 0.04, 0.04, iron, W / 2, 0.95, 0); box(lg, W, 0.04, 0.04, iron, W / 2, 1.9, 0);
      // decorative scroll rings
      for (const cx of [0.62, 1.23, 1.84]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.022, 6, 18), iron); ring.position.set(cx, 1.42, 0); lg.add(ring); }
      // hinge barrels
      for (const hy of [0.45, 2.35]) cyl(lg, 0.05, 0.05, 0.22, iron, 0, hy, 0, 8);
      return lg;
    }
    const gateL = new THREE.Group(); gateL.position.set(-2.52, 0, 0.1); g.add(gateL); gateL.add(makeGateLeaf());
    const gateR = new THREE.Group(); gateR.position.set(2.52, 0, 0.1); gateR.rotation.y = Math.PI; g.add(gateR); gateR.add(makeGateLeaf());
    gateL.rotation.y = 0.06; gateU.gateL = gateL; gateU.gateR = gateR;
    // chain & padlock hanging on the left pillar
    const chainMat = simpleMetal(0x50565c);
    for (let i = 0; i < 7; i++) { const link = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.011, 5, 10), chainMat); link.position.set(-2.42 + i * 0.03, 1.4 - i * 0.075, 0.22); link.rotation.y = i % 2 ? Math.PI / 2 : 0.2; g.add(link); }
    box(g, 0.13, 0.17, 0.06, stdMat(0x7a6024, 0.4, { metalness: 0.5 }), -2.3, 0.86, 0.22);

    // ---- school building facade (front face at z = -16)
    const facMat = new THREE.MeshStandardMaterial({ map: repTex(T.wall('lobby').map, 9, 4), bumpMap: repTex(T.wall('lobby').bumpMap, 9, 4), bumpScale: 0.4, roughness: 0.95, color: 0x5a6878 });
    const facDark = new THREE.MeshStandardMaterial({ color: 0x2a323c, roughness: 0.95 });
    box(g, 27, 11, 6, facMat, 0, 5.5, -19);                 // main block: front z=-16
    box(g, 27.6, 0.3, 6.6, facDark, 0, 11.12, -19);          // parapet
    box(g, 7.6, 12.7, 1.3, facMat, 0, 6.35, -15.5);          // central risalit front z=-14.85
    box(g, 8.0, 0.34, 1.6, facDark, 0, 12.85, -15.4);        // risalit parapet
    for (const sd of [-1, 1]) { box(g, 0.5, 12.6, 0.35, stdMat(0x46525f, 0.92), sd * 3.65, 6.3, -14.82); box(g, 0.9, 0.3, 0.9, facDark, sd * 3.65, 12.95, -14.8); }
    // corner pilasters
    for (const sx of [-13.3, 13.3]) box(g, 0.7, 11, 0.4, stdMat(0x46525f, 0.92), sx, 5.5, -16.0);
    // roof clutter: water tank + antenna + stair house
    cyl(g, 1.1, 1.1, 2.2, stdMat(0x2a3138, 0.85), -8.5, 12.35, -19, 16); cyl(g, 1.15, 1.15, 0.25, facDark, -8.5, 13.5, -19, 16);
    box(g, 3.4, 2.0, 3.2, facDark, 6.5, 12.25, -19.6); box(g, 3.8, 0.24, 3.6, facDark, 6.5, 13.4, -19.6);
    for (const ax of [-2, 0, 2]) cyl(g, 0.03, 0.03, 2.6, simpleMetal(0x2a3036), 0 + ax, 14.2, -19, 5);
    // ---- big school nameplate + clock on risalit
    const bigSignTex = makeAgedSign('피클고등학교', { w: 1024, h: 224, bg: '#0e1618', fg: '#d8d0b0', fontPx: 150, seed: 31, sub: 'PICKLE HIGH SCHOOL' });
    box(g, 6.0, 1.34, 0.18, stdMat(0x1a2226, 0.8), 0, 7.55, -14.78);
    const bigSign = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 1.22), new THREE.MeshBasicMaterial({ map: bigSignTex, toneMapped: false })); bigSign.position.set(0, 7.55, -14.67); g.add(bigSign);
    gateU.signGlow = glowSprite(g, 0x9fc8e8, 0, 7.55, -14.6, 6.4, 2.2, 0.18);
    // clock above sign
    {
      const c = makeCanvas(256); const x = c.getContext('2d'); x.fillStyle = '#c8c4b2'; x.beginPath(); x.arc(128, 128, 118, 0, 6.28); x.fill(); x.strokeStyle = '#1a1814'; x.lineWidth = 10; x.beginPath(); x.arc(128, 128, 112, 0, 6.28); x.stroke(); x.lineWidth = 6; for (let i = 0; i < 12; i++) { const a = i / 12 * 6.28; x.beginPath(); x.moveTo(128 + Math.cos(a) * 90, 128 + Math.sin(a) * 90); x.lineTo(128 + Math.cos(a) * 106, 128 + Math.sin(a) * 106); x.stroke(); } x.lineWidth = 9; x.beginPath(); x.moveTo(128, 128); x.lineTo(128 + Math.cos(-1.2) * 56, 128 + Math.sin(-1.2) * 56); x.stroke(); x.beginPath(); x.moveTo(128, 128); x.lineTo(128 + Math.cos(0.6) * 84, 128 + Math.sin(0.6) * 84); x.stroke(); const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      const cmesh = new THREE.Mesh(new THREE.CircleGeometry(0.72, 30), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5, emissive: 0x1a1814, emissiveIntensity: 0.75 })); cmesh.position.set(0, 9.95, -14.8); g.add(cmesh);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.06, 8, 30), simpleMetal(0x20262a)); ring.position.set(0, 9.95, -14.83); g.add(ring);
    }
    // ---- facade windows
    function addFacadeWin(x, y, z, w, h, { lit = false, color = 0x8fd0ff, flick = false } = {}) {
      box(g, w + 0.22, h + 0.22, 0.12, stdMat(0x2c343c, 0.9), x, y, z - 0.03);
      box(g, w + 0.34, 0.12, 0.2, stdMat(0x3c444c, 0.9), x, y - h / 2 - 0.12, z + 0.04); // sill
      const wm = new THREE.MeshStandardMaterial({ map: winTexShared, emissive: new THREE.Color(lit ? color : 0x1a3248), emissiveMap: winTexShared, emissiveIntensity: lit ? 1.5 : 0.22, color: lit ? 0x8a7a5c : 0x1a2a3c, roughness: 0.12, metalness: 0.2 });
      const wp = new THREE.Mesh(new THREE.PlaneGeometry(w, h), wm); wp.position.set(x, y, z + 0.04); g.add(wp);
      box(g, 0.05, h, 0.05, stdMat(0x20262c, 0.8), x, y, z + 0.06); box(g, w, 0.05, 0.05, stdMat(0x20262c, 0.8), x, y, z + 0.06);
      if (lit) { const lt = new THREE.PointLight(color, 16, 9, 1.7); lt.position.set(x, y, z + 0.8); g.add(lt); glowSprite(g, color, x, y, z + 0.2, 2.6, 2.2, 0.4); gateU.litWins = gateU.litWins || []; gateU.litWins.push({ mat: wm, light: lt, flick, base: 1.5 }); }
    }
    winTexShared; // (shared window texture)
    for (let r = 0; r < 3; r++) {
      const y = 2.5 + r * 3.0;
      for (let c = 0; c < 10; c++) {
        const x = -11.4 + c * 2.53;
        if (Math.abs(x) < 4.3) continue;
        const lit = (r === 1 && c === 7) || (r === 2 && c === 2);
        addFacadeWin(x, y, -15.94, 1.25, 1.55, { lit, color: (r === 2 && c === 2) ? 0xffb068 : 0x8fd0ff, flick: r === 1 && c === 7 });
      }
    }
    // risalit side windows + top windows
    addFacadeWin(-2.45, 9.95, -14.82, 0.95, 1.3, {}); addFacadeWin(2.45, 9.95, -14.82, 0.95, 1.3, {});
    addFacadeWin(-2.45, 4.15, -14.82, 0.95, 1.5, {}); addFacadeWin(2.45, 4.15, -14.82, 0.95, 1.5, { lit: true, color: 0xffb26a });
    // ---- entrance: steps, landing, portico columns + canopy, wall lanterns
    for (let i = 0; i < 4; i++) box(g, 5.6 - i * 0.3, 0.09, 0.62, stdMat(0x4a545e, 0.88), 0, 0.045 + i * 0.085, -12.9 - i * 0.56);
    box(g, 4.7, 0.1, 2.2, stdMat(0x4a545e, 0.88), 0, 0.38, -14.6);
    for (const sd of [-1, 1]) {
      box(g, 0.52, 3.55, 0.52, stdMat(0x46505a, 0.9), sd * 2.25, 2.2, -13.65);
      box(g, 0.72, 0.22, 0.72, facDark, sd * 2.25, 0.46, -13.65); box(g, 0.7, 0.2, 0.7, facDark, sd * 2.25, 3.98, -13.65);
    }
    box(g, 5.8, 0.34, 2.9, facDark, 0, 4.18, -14.15);
    box(g, 5.9, 0.12, 3.0, stdMat(0x3a444e, 0.9), 0, 4.4, -14.15);
    // doorway surround (frame posts + lintel only — the opening itself stays clear) & dark interior + double doors
    // NOTE: risalit front face is at z = -14.85, so the black interior, doors and frame sit IN FRONT of it.
    for (const sd of [-1, 1]) box(g, 0.62, 3.9, 0.34, stdMat(0x2e363e, 0.92), sd * 1.92, 1.98, -14.82);
    box(g, 4.46, 0.52, 0.34, stdMat(0x2e363e, 0.92), 0, 3.76, -14.82);
    box(g, 3.6, 0.3, 0.42, stdMat(0x1e262c, 0.9), 0, 3.56, -14.72);
    plane(g, 3.34, 3.44, new THREE.MeshBasicMaterial({ color: 0x020306 }), 0, 1.72, -14.842);
    for (const sd of [-1, 1]) box(g, 0.14, 3.4, 0.3, stdMat(0x161c22, 0.9), sd * 1.62, 2.14, -14.8);
    const doorWood = stdMat(0x2a1f16, 0.75);
    function makeDoorLeaf() {
      const dg = new THREE.Group(); const W = 1.56, H = 3.3;
      box(dg, W, H, 0.1, doorWood, W / 2, H / 2 + 0.02, 0);
      for (const [py, ph] of [[0.75, 1.15], [2.05, 1.3]]) { box(dg, W * 0.72, ph, 0.03, stdMat(0x1c1410, 0.8), W / 2, py, 0.056); box(dg, W * 0.72, ph, 0.03, stdMat(0x1c1410, 0.8), W / 2, py, -0.056); }
      box(dg, 0.48, 0.5, 0.035, new THREE.MeshStandardMaterial({ color: 0x0a1018, roughness: 0.1, metalness: 0.4, emissive: 0x0a1420, emissiveIntensity: 0.5 }), W / 2, 2.45, 0.058);
      sph(dg, 0.034, simpleMetal(0x8a8a80), W - 0.14, 1.55, 0.075);
      return dg;
    }
    const doorL = new THREE.Group(); doorL.position.set(-1.6, 0.44, -14.79); g.add(doorL); doorL.add(makeDoorLeaf());
    const doorR = new THREE.Group(); doorR.position.set(1.6, 0.44, -14.79); doorR.rotation.y = Math.PI; g.add(doorR); doorR.add(makeDoorLeaf());
    gateU.doorL = doorL; gateU.doorR = doorR;
    // wall lanterns beside the door
    gateU.lanterns = [];
    for (const sd of [-1, 1]) {
      const lx = sd * 2.55, ly = 2.75, lz = -14.78;
      box(g, 0.2, 0.34, 0.14, simpleMetal(0x1a1e22), lx, ly, lz + 0.02);
      const glass = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 0.1), new THREE.MeshStandardMaterial({ color: 0x6a5a3a, emissive: 0xffb060, emissiveIntensity: 1.5, roughness: 0.4 })); glass.position.set(lx, ly - 0.03, lz + 0.1); g.add(glass);
      const pl = new THREE.PointLight(0xffb060, 13, 7, 1.8); pl.position.set(lx, ly - 0.05, lz + 0.45); g.add(pl);
      glowSprite(g, 0xffb870, lx, ly - 0.02, lz + 0.15, 1.5, 1.5, 0.55);
      gateU.lanterns.push({ light: pl, mat: glass });
    }
    // ---- courtyard trees, security booth, notice board, sign stone
    function tree2(x, z, h) {
      const tg = new THREE.Group(); tg.position.set(x, 0, z); g.add(tg);
      cyl(tg, 0.2, 0.3, h * 0.55, stdMat(0x15120f, 0.95), 0, h * 0.275, 0, 8);
      for (const [ox, oy, oz, r] of [[0, h * 0.7, 0, h * 0.3], [0.9, h * 0.58, 0.4, h * 0.24], [-0.8, h * 0.62, -0.4, h * 0.25], [0.3, h * 0.88, -0.3, h * 0.2]]) { const f = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), stdMat(0x0b1612, 0.98)); f.position.set(ox, oy, oz); f.scale.y = 0.8; f.rotation.set(rng() * 3, rng() * 3, 0); tg.add(f); }
    }
    tree2(-8.2, -5.2, 6.6); tree2(8.6, -7.4, 7.2); tree2(-10.5, -10.5, 6.0); tree2(9.8, -12.5, 6.4);
    // security booth inside right of gate
    box(g, 2.1, 2.5, 2.1, stdMat(0x3a424a, 0.9), 6.2, 1.25, -2.5); box(g, 2.5, 0.18, 2.5, facDark, 6.2, 2.6, -2.5);
    plane(g, 1.2, 0.9, new THREE.MeshStandardMaterial({ color: 0x0a1218, roughness: 0.15, emissive: 0x22384a, emissiveIntensity: 0.6 }), 6.2, 1.55, -1.43);
    signPlaneSmall(g, '경비실', 6.2, 2.25, -1.44, 0.8, 0.24);
    // stone sign monument (교명석) left inside gate
    box(g, 1.5, 0.5, 0.5, stdMat(0x3c444c, 0.9), -5.6, 0.25, -1.6); box(g, 1.3, 1.45, 0.32, stdMat(0x4a545c, 0.9), -5.6, 1.2, -1.6);
    const mon = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.25), new THREE.MeshBasicMaterial({ map: makeAgedSign('피클고', { w: 384, h: 420, fontPx: 120, bg: '#2a3138', fg: '#c8c0a0', seed: 41 }), toneMapped: false })); mon.position.set(-5.6, 1.2, -1.42); g.add(mon);
    function signPlaneSmall(parent, text, x, y, z, w, h) {
      const c = makeCanvas(256, 96); const ctx = c.getContext('2d'); ctx.fillStyle = '#141c1c'; ctx.fillRect(0, 0, 256, 96); ctx.fillStyle = '#cfc8a8'; ctx.font = `700 54px ${SERIF}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, 128, 52); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t })); m.position.set(x, y, z); parent.add(m); return m;
    }
    // ---- street lamps: one outside gate, one inside courtyard
    gateU.lamps = [];
    function lampG(x, z, armDir, color = 0x9fd0ff, intensity = 46) {
      const lg = new THREE.Group(); lg.position.set(x, 0, z); g.add(lg);
      cyl(lg, 0.08, 0.13, 5.6, simpleMetal(0x323a40), 0, 2.8, 0, 10);
      cyl(lg, 0.055, 0.065, 1.15, simpleMetal(0x323a40), armDir * 0.52, 5.58, 0, 8, 0, 0, Math.PI / 2);
      const hx = armDir * 1.02;
      box(lg, 0.58, 0.13, 0.3, stdMat(0x1e2428, 0.6), hx, 5.55, 0);
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.04, 0.2), new THREE.MeshBasicMaterial({ color })); lens.position.set(hx, 5.47, 0); lg.add(lens);
      const pl = new THREE.PointLight(color, intensity, 22, 1.65); pl.position.set(hx, 5.2, 0); lg.add(pl);
      const spr = glowSprite(lg, color, hx, 5.45, 0, 2.6, 2.6, 0.75);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(3.1, 5.3, 22, 1, true), new THREE.MeshBasicMaterial({ map: beamTex, color, transparent: true, opacity: 0.055, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); cone.position.set(hx, 2.78, 0); lg.add(cone);
      plane(lg, 7.2, 5.4, new THREE.MeshBasicMaterial({ map: glowTex, color, transparent: true, opacity: 0.26, depthWrite: false, blending: THREE.AdditiveBlending }), hx, 0.025, 0, 0, -Math.PI / 2);
      gateU.lamps.push({ light: pl, spr, lens, base: intensity, seed: rng() * 10 });
    }
    lampG(4.7, 4.6, -1, 0x9fd0ff, 48);
    lampG(-5.2, -7.6, 1, 0x9fd0ff, 40);
    // pale reflection shafts on wet ground
    for (const [rx, rz, col] of [[1.7, -6.2, 0x5f9ad8], [-4.2, -7.9, 0x5f9ad8], [1.9, -12.6, 0xffb068]]) plane(g, 1.3, 6.5, new THREE.MeshBasicMaterial({ map: glowTex, color: col, transparent: true, opacity: 0.17, depthWrite: false, blending: THREE.AdditiveBlending }), rx, 0.02, rz, 0, -Math.PI / 2);
    // ---- child ghost (appears in the open doorway, then again on the landing after the slam)
    const childGhost = createGhost('child'); childGhost.root.position.set(0.05, 0.44, -14.55); childGhost.root.rotation.y = Math.PI; childGhost.setJaw(0.28); childGhost.root.visible = false; g.add(childGhost.root);
    gateU.child = childGhost;
    const ghostLight = new THREE.PointLight(0xbcd8f0, 0, 6, 1.7); ghostLight.position.set(0.1, 1.5, -13.0); g.add(ghostLight); gateU.ghostLight = ghostLight;
    // tiny yellow silhouette near the hedge (darts away at the start)
    const farKid = makePerson({ height: 0.95, jacket: 0xd2a82a, skin: 0xd0c0b0, pants: 0x2a2a30, hair: 0x0c0c10 });
    farKid.position.set(-2.4, 0, -6.2); farKid.visible = false; g.add(farKid);
    gateU.farKid = farKid;
    // ---- brother
    const brother = makePerson({ height: 1.72, jacket: 0x27354a, skin: 0xc8b49c, pants: 0x14181f, hair: 0x0c0c10, bag: true });
    brother.position.set(0.5, 0, 6.8); g.add(brother); gateU.brother = brother;
    // ground mist near facade
    for (let i = 0; i < 4; i++) plane(g, 30, 5, new THREE.MeshBasicMaterial({ map: glowTex, color: 0x6f8fb8, transparent: true, opacity: 0.055, depthWrite: false, blending: THREE.AdditiveBlending }), 0, 1.4 + i * 0.4, -14 - i * 1.6);
  }

  // ============================================ RAIN (shared LineSegments pools per outdoor scene)
  function makeRain(parent, count, x0, x1, yMax, z0, z1, opacity = 0.42) {
    const pos = new Float32Array(count * 6); const drops = [];
    for (let i = 0; i < count; i++) drops.push({ x: x0 + rng() * (x1 - x0), y: rng() * yMax, z: z0 + rng() * (z1 - z0), v: 15 + rng() * 12, len: 0.3 + rng() * 0.45 });
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const rain = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0xa8c8ee, transparent: true, opacity })); rain.frustumCulled = false; parent.add(rain);
    return { geo, drops, count, x0, x1, yMax, z0, z1 };
  }
  function updateRain(r, dt) {
    const arr = r.geo.attributes.position.array;
    for (let i = 0; i < r.count; i++) {
      const d = r.drops[i]; d.y -= d.v * dt;
      if (d.y < 0) { d.y = r.yMax + Math.random() * 2; d.x = r.x0 + Math.random() * (r.x1 - r.x0); d.z = r.z0 + Math.random() * (r.z1 - r.z0); }
      arr[i * 6] = d.x; arr[i * 6 + 1] = d.y; arr[i * 6 + 2] = d.z;
      arr[i * 6 + 3] = d.x + 0.045; arr[i * 6 + 4] = d.y - d.len; arr[i * 6 + 5] = d.z + 0.01;
    }
    r.geo.attributes.position.needsUpdate = true;
  }
  const streetRain = makeRain(street, 760, -12, 12, 11, -8, 32, 0.4);
  const gateRain = makeRain(gate, 900, -14, 14, 11, -16, 9, 0.45);

  // ============================================ CAMERA KEYS
  const cam1 = [[0, [2.9, 1.45, 2.05], [-0.9, 0.9, -0.4]], [0.25, [1.95, 1.32, 1.62], [-1.25, 0.42, 0.85]], [0.45, [0.62, 1.28, 1.5], [-0.95, 0.35, 0.9]], [0.6, [0.55, 1.36, 1.35], [2.42, 0.95, -2.5]], [0.78, [1.2, 1.42, 0.75], [2.48, 0.9, -2.6]], [0.86, [0.9, 1.44, 1.0], [-1.4, 1.05, 1.9]], [1, [-0.7, 1.5, 1.45], [-2.35, 1.05, 2.6]]];
  const cam2 = [[0, [1.15, 1.5, -7.0], [0.4, 1.2, 2]], [0.3, [1.35, 1.5, -0.4], [1.6, 1.2, 7]], [0.52, [1.85, 1.48, 5.2], [4.4, 1.3, 8.6]], [0.78, [1.1, 1.62, 9.4], [0.2, 2.4, 25]], [1, [0.3, 1.8, 11.4], [0, 4.4, 31.5]]];
  const cam3 = [[0, [1.9, 1.18, 8.4], [0, 3.5, -10]], [0.12, [0.95, 1.5, 3.4], [0, 2.9, -12]], [0.28, [0.5, 1.62, -1.1], [0, 2.3, -15]], [0.44, [0.32, 1.72, -8.4], [0, 1.95, -15.5]], [0.55, [-1.25, 1.62, -12.0], [0, 1.55, -15.0]], [0.63, [0.0, 1.5, -11.4], [0, 1.55, -15.0]], [0.75, [0.05, 1.45, -12.2], [0, 1.2, -15.0]], [0.9, [0.0, 1.4, -13.0], [0, 1.12, -15.2]], [1, [0.0, 1.35, -13.8], [0, 1.05, -16.2]]];

  const fogHome = new THREE.FogExp2(0x120e0c, 0.028);
  const fogStreet = new THREE.FogExp2(0x070d1a, 0.018);
  const fogGate = new THREE.FogExp2(0x070d18, 0.024);
  const bgHome = new THREE.Color(0x05070d), bgStreet = new THREE.Color(0x060b16), bgGate = new THREE.Color(0x050a14);

  function update(p, dt, elapsed) {
    const s1 = p < 0.26, s2 = p >= 0.26 && p < 0.50, s3 = p >= 0.50;
    home.visible = s1; street.visible = s2; gate.visible = s3;
    scene.fog = s1 ? fogHome : s2 ? fogStreet : fogGate;
    scene.background.copy(s1 ? bgHome : s2 ? bgStreet : bgGate);
    // ------------------------------------------------------------ SCENE 1 : HOME
    if (s1) {
      const lp = p / 0.26;
      const { pos, look } = keyframeCam(cam1, lp);
      camera.fov = 50; camera.updateProjectionMatrix();
      camera.position.set(pos[0] + Math.sin(elapsed * 0.7) * 0.02, pos[1] + Math.sin(elapsed * 1.1) * 0.012, pos[2]);
      camera.lookAt(look[0], look[1], look[2]);
      camera.rotation.z += Math.sin(elapsed * 0.5) * 0.008;
      const u = homeU; const b = u.brother;
      // brother walks in, searches, checks the child's room, then bolts out of the front door
      const [bx, bz] = pathPos([[0, -2.1, 2.3], [0.22, -1.25, 1.55], [0.42, -0.55, 1.05], [0.5, 0.35, 0.45], [0.58, 2.0, -1.5], [0.64, 2.95, -1.9], [0.76, 2.95, -1.9], [0.83, 1.9, 0.35], [0.9, 0.15, 1.35], [0.96, -1.5, 2.05], [1, -2.3, 2.5]], lp);
      b.position.set(bx, 0, bz);
      const moving = (lp < 0.64) || (lp > 0.76);
      // facing: toward movement direction except while staring into the child's room
      let faceYaw;
      if (lp < 0.22) faceYaw = 0.5; else if (lp < 0.42) faceYaw = 0.35; else if (lp < 0.5) faceYaw = -0.3; else if (lp < 0.6) faceYaw = -0.9; else if (lp < 0.76) faceYaw = -0.55; else faceYaw = 2.9;
      b.rotation.y = lerp(b.rotation.y || faceYaw, faceYaw, 0.25);
      if (moving) walkPose(b, elapsed * (lp > 0.76 ? 17 : 9.5), lp > 0.76 ? 0.85 : 0.55, lp > 0.76 ? 0.75 : 0.42); else resetPose(b);
      if (lp > 0.64 && lp < 0.76) { b.userData.head.rotation.y = Math.sin(elapsed * 5) * 0.4; b.userData.armR.rotation.x = -0.9 - Math.sin(elapsed * 7) * 0.2; } else b.userData.head.rotation.y = Math.sin(elapsed * 1.3) * 0.25;
      // lamps flicker slightly; moonlight breathes; curtains sway
      u.lamp.intensity = 23 + Math.sin(elapsed * 8.5) * 2.2 + (Math.random() < 0.03 ? -6 : 0);
      u.lampGlow.material.opacity = 0.42 + Math.sin(elapsed * 7.2) * 0.08;
      u.moonLight.intensity = 17.5 + Math.sin(elapsed * 0.8) * 1.2;
      u.nightlight.intensity = 2.2 + Math.sin(elapsed * 2.4) * 0.9;
      if (u.curtains) { u.curtains[0].rotation.z = 0.02 + Math.sin(elapsed * 1.3) * 0.06; u.curtains[1].rotation.z = -0.015 + Math.sin(elapsed * 1.1 + 1) * 0.05; }
      if (u.beams) { u.beams[0].material.opacity = 0.15 + Math.sin(elapsed * 0.9) * 0.025; }
      // peeking child silhouette in the dark room (global p 0.135..0.178 → lp 0.52..0.685)
      const showPeek = p > 0.132 && p < 0.182;
      u.peek.visible = showPeek;
      if (showPeek) { u.peek.position.set(2.3 + Math.sin(elapsed * 2.2) * 0.015, 0, -2.62); u.peek.rotation.y = 0; u.peekEyes.forEach((e, i) => { e.scale.setScalar(0.85 + Math.sin(elapsed * 13 + i * 2) * 0.25); }); }
      // dust
      const arr = u.dust.geo.attributes.position.array;
      for (let i = 0; i < u.dust.N; i++) { const s = u.dust.seed[i]; arr[i * 3] += Math.sin(elapsed * 0.3 + s.ph) * dt * s.sp; arr[i * 3 + 1] = s.y + Math.sin(elapsed * 0.5 + s.ph) * 0.12; arr[i * 3 + 2] += Math.cos(elapsed * 0.27 + s.ph) * dt * s.sp; }
      u.dust.geo.attributes.position.needsUpdate = true;
    } else if (s2) {
      // ------------------------------------------------------------ SCENE 2 : STREET
      const lp = (p - 0.26) / 0.24;
      const { pos, look } = keyframeCam(cam2, lp);
      camera.fov = 50; camera.updateProjectionMatrix();
      camera.position.set(pos[0] + Math.sin(elapsed * 0.8) * 0.02, pos[1] + Math.sin(elapsed * 1.5) * 0.012, pos[2]);
      camera.lookAt(look[0], look[1], look[2]);
      const u = streetU;
      // brother runs past the neighbour toward the school
      const [bx, bz] = pathPos([[0, 0.8, -5.0], [0.3, 1.3, 5.4], [0.48, 2.25, 7.2], [0.68, 1.0, 9.6], [1, 0.1, 26.5]], lp);
      u.brother.position.set(bx, 0, bz);
      u.brother.rotation.y = Math.PI + (lp > 0.3 && lp < 0.52 ? 0.6 * Math.sin((lp - 0.3) / 0.22 * Math.PI) : 0);
      if (lp > 0.3 && lp < 0.52) { walkPose(u.brother, elapsed * 4, 0.12, 0.08); } else walkPose(u.brother, elapsed * 15, 0.72, 0.6);
      // neighbour turns toward him and points up the road
      const n = u.neighbour; const lookAtBro = Math.atan2(bx - n.position.x, bz - n.position.z);
      n.rotation.y += (lookAtBro - n.rotation.y) * Math.min(1, dt * 4);
      n.userData.head.rotation.y = Math.sin(elapsed * 1.2) * 0.15 + (lp > 0.18 && lp < 0.7 ? 0.25 : 0);
      u.umbrella.rotation.y = n.rotation.y; u.umbrella.rotation.z = Math.sin(elapsed * 1.1) * 0.03;
      const point = smooth(clamp01((lp - 0.16) / 0.12)) * (1 - smooth(clamp01((lp - 0.62) / 0.15)));
      n.userData.armR.rotation.x = -0.15 - point * 1.75 + Math.sin(elapsed * 2.2) * 0.08 * point;
      n.userData.armL.rotation.x = 0;
      // far child in the rain (glimpse crossing road at lp 0.58..0.72)
      const kidOn = lp > 0.56 && lp < 0.73;
      u.kid.visible = kidOn;
      if (kidOn) { const k = (lp - 0.56) / 0.17; u.kid.position.set(lerp(-4.0, 3.4, k), 0, 22.5); u.kid.rotation.y = Math.PI / 2; walkPose(u.kid, elapsed * 12, 0.6, 0.5); }
      // lamps breathe / occasional flicker; lit windows flicker
      for (const l of u.lamps) l.light.intensity = l.base + Math.sin(elapsed * 23 + l.seed) * 5 + (Math.random() < 0.025 ? -24 : 0);
      for (const w of u.litWindows) { const f = Math.random() < 0.05 ? 0.35 : 1; w.mat.emissiveIntensity = w.base * f; w.light.intensity = 9 * f; }
      updateRain(streetRain, dt);
    } else {
      // ------------------------------------------------------------ SCENE 3 : GATE & ENTRANCE
      const lp = (p - 0.50) / 0.50;
      const { pos, look } = keyframeCam(cam3, lp);
      camera.fov = 50; camera.updateProjectionMatrix();
      const shake = (lp > 0.575 && lp < 0.66) ? 0.055 * (1 - (lp - 0.575) / 0.085) : 0;
      camera.position.set(pos[0] + (rng() - 0.5) * shake + Math.sin(elapsed * 0.7) * 0.015, pos[1] + (rng() - 0.5) * shake + Math.sin(elapsed * 1.2) * 0.01, pos[2]);
      camera.lookAt(look[0] + (rng() - 0.5) * shake, look[1] + (rng() - 0.5) * shake, look[2]);
      const u = gateU;
      // iron gate creaks open as the brother arrives (lp 0.08..0.26)
      const gOpenA = smooth(clamp01((lp - 0.075) / 0.18)) * 1.22;
      u.gateL.rotation.y = 0.06 + gOpenA;
      u.gateR.rotation.y = Math.PI - gOpenA * 0.94;
      // brother runs through the gate, up the path, up the steps and into the school
      const [bx, bz] = pathPos([[0, 0.8, 6.4], [0.1, 0.45, 0.4], [0.3, 0.05, -8.6], [0.42, 0.0, -13.1], [0.48, 0.0, -14.0], [0.56, 0.0, -15.7], [1, 0.0, -15.7]], lp);
      const by = lp > 0.42 ? 0.44 : (lp > 0.36 ? 0.3 : 0);
      u.brother.position.set(bx, by, bz);
      u.brother.rotation.y = Math.PI;
      u.brother.visible = lp < 0.565;
      const runPhase = lp > 0.1 && lp < 0.56 ? elapsed * 15 : elapsed * 3;
      walkPose(u.brother, runPhase, lp > 0.1 && lp < 0.56 ? 0.75 : 0.2, 0.6);
      // entrance doors: ajar → swing wide (lp .43...51) → SLAM shut (lp .55...61) with bounce
      let dA;
      if (lp < 0.43) dA = 0.42 + Math.sin(elapsed * 1.6) * 0.03;
      else if (lp < 0.52) dA = lerp(0.42, 1.36, smooth((lp - 0.43) / 0.09));
      else if (lp < 0.555) dA = 1.36;
      else if (lp < 0.605) dA = lerp(1.36, 0.0, smooth((lp - 0.555) / 0.05));
      else dA = Math.max(0, 0.022 * Math.sin((lp - 0.605) * 55) * Math.exp(-(lp - 0.605) * 40));
      u.doorL.rotation.y = dA; u.doorR.rotation.y = Math.PI - dA;
      // child ghost: visible in the open doorway behind the brother as the doors are about to slam, then again on the landing after the slam
      const cg = u.child;
      let ghostGlow = 0;
      if (lp > 0.49 && lp < 0.60) {
        cg.root.visible = true; cg.root.position.set(0.05, 0.44, -14.45); cg.root.rotation.y = Math.PI;
        cg.setJaw(0.3 + Math.sin(elapsed * 9) * 0.08); cg.headPivot.rotation.z = 0.16 + Math.sin(elapsed * 4) * 0.1;
        cg.update(dt, elapsed, { phase: elapsed, baseY: 0.44 }); ghostGlow = 0.55;
      } else if (lp > 0.655 && lp < 0.80) {
        cg.root.visible = true;
        const k = smooth(clamp01((lp - 0.655) / 0.09));
        cg.root.position.set(0.02, 0.44, lerp(-14.35, -13.25, k));
        cg.root.rotation.y = Math.PI;
        cg.setJaw(0.24 + k * 0.42 + Math.sin(elapsed * 11) * 0.08);
        cg.headPivot.rotation.z = 0.12 + Math.sin(elapsed * 3.2) * 0.25 * k + (k > 0.6 ? Math.sin(elapsed * 24) * 0.12 : 0);
        cg.update(dt, elapsed, { phase: elapsed * 1.4, baseY: 0.44 }); ghostGlow = Math.sin(Math.min(1, k * 1.2) * Math.PI) * 0.85 + 0.15;
      } else cg.root.visible = false;
      u.ghostLight.intensity = ghostGlow * 9;
      // far kid darting behind the hedges at the very start (lp 0.015..0.075)
      const fkOn = lp > 0.012 && lp < 0.08;
      u.farKid.visible = fkOn;
      if (fkOn) { const k = (lp - 0.012) / 0.068; u.farKid.position.set(lerp(-1.9, -4.4, k), 0, -6.4); u.farKid.rotation.y = -Math.PI / 2; walkPose(u.farKid, elapsed * 13, 0.6, 0.5); }
      // lanterns / lamps flicker; one window strobes; sign glows
      const dim = lp > 0.6 ? Math.max(0.5, 1 - (lp - 0.6) * 1.3) : 1;
      for (const [i, ln] of u.lanterns.entries()) { const f = (Math.random() < 0.06 ? 0.35 : 1); ln.light.intensity = 13 * f * dim; ln.mat.emissiveIntensity = 1.5 * f * Math.min(1, dim + 0.25); }
      for (const l of u.lamps) l.light.intensity = (l.base + Math.sin(elapsed * 21 + l.seed) * 5 + (Math.random() < 0.03 ? -26 : 0)) * (lp > 0.6 ? Math.max(0.55, 1 - (lp - 0.6) * 0.9) : 1);
      if (u.litWins) for (const w of u.litWins) { const f = w.flick ? (Math.random() < 0.45 ? 0.15 : 1.4) : (Math.random() < 0.08 ? 0.4 : 1); w.mat.emissiveIntensity = w.base * f; w.light.intensity = 16 * f; }
      u.signGlow.material.opacity = 0.14 + Math.sin(elapsed * 2.1) * 0.04 + (Math.random() < 0.04 ? 0.12 : 0);
      // fog thickens & darkness swallows the frame at the very end
      fogGate.density = 0.024 + clamp01((lp - 0.66) / 0.2) * 0.014;
      const dark = clamp01((lp - 0.94) / 0.06);
      scene.background.setRGB(0.02 * (1 - dark), 0.04 * (1 - dark), 0.08 * (1 - dark));
      updateRain(gateRain, dt);
    }
  }
  return { scene, camera, update, subtitles: OPENING_SUBS, cues: PART1_CUES, duration: 44.0, fastDuration: 2.4 };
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
