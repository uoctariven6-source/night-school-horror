// 《없는 아이》 — 피클고등학교 12구역 (1F·2F·3F·B1) procedural environment with bespoke horror props.
import * as THREE from '../vendor/three.module.min.js';
import { T, makeCanvas, makeRng, makeCrayonDrawing, cloneRepeat } from './textures.js';
import { DOORS, ITEMS, WALLS, STATIC_RECTS, STAIRS, PUZZLE_SPOTS, SPECIAL_SPOTS, HIDE_SPOTS, OBSTACLES, PUZZLE_DATA, CHAPTERS, ZONES } from './worldData.js';

function repTex(tex, rx, ry) { return cloneRepeat(tex, rx, ry); }
// --- v2.1.0 direct-touch: every interactive 3D object carries its interaction key(s) so THREE.Raycaster in game.js can map a tap/click/aim on the mesh to the same candidate as the 2D marker.
function tag(obj, ...keys) { obj.userData.interactKeys = [...new Set([...(obj.userData.interactKeys || []), ...keys])]; return obj; }
const DOOR_OPEN_ANGLE = 1.9; // rad (~109°) — leaf swings fully past perpendicular so the passage is completely clear
const SERIF = '"Nanum Myeongjo","Batang","Noto Serif KR","Gungseo","Apple SD Gothic Neo",serif';
const HAND = '"Nanum Pen Script","Nanum Myeongjo","Batang","Apple SD Gothic Neo",serif';

// Creepy aged school nameplate / sign (serif brush lettering, bleed, scratches, rusted screws, water stains).
function makeCreepySign(text, { w = 1024, h = 256, bg = '#1b1f1c', fg = '#d7cfb4', accent = '#7c2a24', fontPx = 150, seed = 7, warn = false, small = false } = {}) {
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  const rng = makeRng(seed + text.length * 31);
  // base: old painted metal / dark wood board
  ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
  // grain / enamel mottling
  for (let i = 0; i < 260; i++) {
    const x = rng() * w, y = rng() * h, lw = 1 + rng() * 3;
    ctx.strokeStyle = rng() < 0.5 ? `rgba(255,250,230,${0.02 + rng() * 0.04})` : `rgba(0,0,0,${0.05 + rng() * 0.08})`;
    ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (rng() - 0.5) * 90, y + (rng() - 0.5) * 5); ctx.stroke();
  }
  // grime vignette & water stains
  let g = ctx.createRadialGradient(w / 2, h / 2, h * 0.2, w / 2, h / 2, w * 0.62);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.55)'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 6; i++) {
    const x = rng() * w, len = h * (0.25 + rng() * 0.6), ww = 6 + rng() * 22;
    const lg = ctx.createLinearGradient(x, 0, x, len);
    lg.addColorStop(0, `rgba(40,34,22,${0.25 + rng() * 0.25})`); lg.addColorStop(1, 'rgba(40,34,22,0)');
    ctx.fillStyle = lg; ctx.fillRect(x, 0, ww, len);
  }
  // border line (worn)
  ctx.strokeStyle = warn ? 'rgba(160,52,44,0.75)' : 'rgba(200,190,160,0.38)';
  ctx.lineWidth = Math.max(3, h * 0.03); ctx.strokeRect(h * 0.06, h * 0.07, w - h * 0.12, h - h * 0.14);
  // chipped border paint
  for (let i = 0; i < 24; i++) {
    ctx.fillStyle = bg; ctx.fillRect(rng() * w, rng() < 0.5 ? h * 0.03 : h * 0.9, 8 + rng() * 40, h * 0.08);
  }
  // text: per-character jitter, uneven baseline, ink bleed & scratches
  const chars = [...text];
  const totalW = w * 0.84;
  const per = Math.min(totalW / chars.length, fontPx * 1.12);
  const startX = w / 2 - (per * (chars.length - 1)) / 2;
  const baseY = h * 0.62 + (small ? h * 0.03 : 0);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  chars.forEach((ch, i) => {
    if (ch === ' ') return;
    const x = startX + i * per + (rng() - 0.5) * fontPx * 0.04;
    const y = baseY + (rng() - 0.5) * fontPx * 0.06;
    const rot = (rng() - 0.5) * (warn ? 0.10 : 0.055);
    const size = fontPx * (0.94 + rng() * 0.10);
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    ctx.font = `700 ${size}px ${SERIF}`;
    // soft bleed / ghost echo
    ctx.fillStyle = warn ? 'rgba(150,36,30,0.35)' : 'rgba(220,210,180,0.16)';
    ctx.fillText(ch, rng() * 3 - 1.5, rng() * 3 - 1.5);
    // main ink with uneven alpha
    ctx.shadowColor = warn ? 'rgba(120,20,16,0.8)' : 'rgba(0,0,0,0.8)';
    ctx.shadowBlur = 8;
    ctx.fillStyle = warn ? accent : fg;
    ctx.globalAlpha = 0.78 + rng() * 0.22;
    ctx.fillText(ch, 0, 0);
    // scratch-out slashes across some glyphs (aging, not too many)
    if (rng() < 0.4) {
      ctx.globalAlpha = 0.7; ctx.strokeStyle = bg; ctx.lineWidth = 2 + rng() * 3;
      ctx.beginPath(); ctx.moveTo(-size * 0.42, (rng() - 0.5) * size * 0.5); ctx.lineTo(size * 42 / 100, (rng() - 0.5) * size * 0.5); ctx.stroke();
    }
    ctx.restore();
  });
  // peeled paint chips over letters
  for (let i = 0; i < 9; i++) {
    const x = rng() * w, y = h * 0.3 + rng() * h * 0.45, r = 3 + rng() * 10;
    ctx.fillStyle = rng() < 0.5 ? bg : 'rgba(94,90,80,0.65)';
    ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.6, rng() * 3, 0, 6.28); ctx.fill();
  }
  // rusted screws in the four corners
  for (const [cx2, cy2] of [[h * 0.1, h * 0.13], [w - h * 0.1, h * 0.13], [h * 0.1, h - h * 0.13], [w - h * 0.1, h - h * 0.13]]) {
    const rr = h * 0.035;
    const rg = ctx.createRadialGradient(cx2 - rr * 0.3, cy2 - rr * 0.3, 1, cx2, cy2, rr * 1.5);
    rg.addColorStop(0, '#8a6a48'); rg.addColorStop(0.5, '#4a2c18'); rg.addColorStop(1, 'rgba(40,20,10,0)');
    ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(cx2, cy2, rr * 1.5, 0, 6.28); ctx.fill();
    ctx.strokeStyle = 'rgba(20,12,8,0.9)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx2 - rr * 0.6, cy2 - rr * 0.3); ctx.lineTo(cx2 + rr * 0.6, cy2 + rr * 0.3); ctx.stroke();
    // rust streak below screw
    const st = ctx.createLinearGradient(cx2, cy2, cx2, cy2 + rr * 5);
    st.addColorStop(0, 'rgba(110,52,18,0.55)'); st.addColorStop(1, 'rgba(110,52,18,0)');
    ctx.fillStyle = st; ctx.fillRect(cx2 - rr * 0.4, cy2, rr * 0.8, rr * 5);
  }
  // dust / scratches
  for (let i = 0; i < 40; i++) {
    ctx.strokeStyle = `rgba(230,220,190,${0.04 + rng() * 0.08})`; ctx.lineWidth = 1;
    const x = rng() * w, y = rng() * h; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (rng() - 0.5) * 60, y + (rng() - 0.5) * 8); ctx.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
  return t;
}

function makePaperNote({ w = 512, h = 384, lines = [], title = '', bg = '#ddd5c0', ink = '#2a2620', seed = 3, fontScale = 0.075, tilt = 0, stamp = null } = {}) {
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  const rng = makeRng(seed);
  ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 500; i++) { ctx.fillStyle = `rgba(${rng() < 0.5 ? '255,250,235' : '70,60,44'},${0.03 + rng() * 0.05})`; ctx.fillRect(rng() * w, rng() * h, 2, 2); }
  const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.34, w / 2, h / 2, Math.max(w, h) * 0.72);
  g.addColorStop(0, 'rgba(110,84,40,0)'); g.addColorStop(1, 'rgba(110,84,40,0.34)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  // fold lines
  ctx.strokeStyle = 'rgba(255,252,240,0.4)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(w * 0.5, 0); ctx.lineTo(w * 0.5 + 2, h); ctx.stroke();
  ctx.strokeStyle = 'rgba(40,34,24,0.22)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(w * 0.5 + 3, 0); ctx.lineTo(w * 0.5 + 5, h); ctx.stroke();
  if (tilt) { ctx.translate(w / 2, h / 2); ctx.rotate(tilt); ctx.translate(-w / 2, -h / 2); }
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if (title) {
    ctx.fillStyle = ink; ctx.font = `700 ${Math.round(h * fontScale * 1.5)}px ${SERIF}`;
    ctx.fillText(title, w / 2, h * 0.16 + (rng() - 0.5) * 4);
    ctx.strokeStyle = 'rgba(60,50,40,0.5)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(w * 0.2, h * 0.24); ctx.lineTo(w * 0.8, h * 0.24); ctx.stroke();
  }
  ctx.font = `600 ${Math.round(h * fontScale)}px ${HAND}`;
  ctx.fillStyle = ink;
  let y = h * (title ? 0.35 : 0.2);
  for (const ln of lines) {
    ctx.globalAlpha = 0.85 + rng() * 0.15;
    ctx.fillText(ln, w / 2 + (rng() - 0.5) * 8, y + (rng() - 0.5) * 4);
    y += h * fontScale * 1.55;
  }
  ctx.globalAlpha = 1;
  if (stamp) {
    ctx.save(); ctx.translate(w * 0.78, h * 0.84); ctx.rotate(-0.2);
    ctx.strokeStyle = 'rgba(150,36,30,0.65)'; ctx.lineWidth = 4; ctx.strokeRect(-58, -26, 116, 52);
    ctx.fillStyle = 'rgba(150,36,30,0.72)'; ctx.font = `700 30px ${SERIF}`; ctx.fillText(stamp, 0, 2); ctx.restore();
  }
  for (let i = 0; i < 4; i++) { // tape
    ctx.fillStyle = 'rgba(205,190,140,0.5)'; const tx = i < 2 ? w * 0.1 : w * 0.9; const ty = i % 2 ? h - 12 : 12;
    ctx.fillRect(tx - 22, ty - 8, 44, 16);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function makeSymbolTexture(sym, label, seed) {
  const S = 512; const c = makeCanvas(S); const ctx = c.getContext('2d'); const rng = makeRng(seed);
  ctx.fillStyle = '#151b1e'; ctx.fillRect(0, 0, S, S);
  const g = ctx.createRadialGradient(S / 2, S / 2, 20, S / 2, S / 2, S * 0.7); g.addColorStop(0, 'rgba(120,160,170,0.16)'); g.addColorStop(1, 'rgba(0,0,0,0.5)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
  ctx.strokeStyle = 'rgba(200,190,150,0.5)'; ctx.lineWidth = 6; ctx.strokeRect(18, 18, S - 36, S - 36);
  // glassy sheen
  ctx.save(); ctx.translate(S / 2, S * 0.44);
  ctx.strokeStyle = '#d8c67a'; ctx.fillStyle = '#d8c67a'; ctx.lineWidth = 10; ctx.lineJoin = 'round';
  if (sym === 'sun') {
    ctx.beginPath(); ctx.arc(0, 0, 66, 0, 6.28); ctx.stroke();
    for (let i = 0; i < 12; i++) { const a = i / 12 * 6.28; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 84, Math.sin(a) * 84); ctx.lineTo(Math.cos(a) * 122, Math.sin(a) * 122); ctx.stroke(); }
  } else if (sym === 'moon') {
    ctx.beginPath(); ctx.arc(0, 0, 78, Math.PI * 0.35, Math.PI * 1.65); ctx.stroke();
    ctx.beginPath(); ctx.arc(24, -6, 58, Math.PI * 0.4, Math.PI * 1.6); ctx.stroke();
    ctx.fillStyle = 'rgba(220,210,150,0.8)'; ctx.beginPath(); ctx.arc(-36, -12, 8, 0, 6.28); ctx.fill();
  } else {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5; const r = i % 2 === 0 ? 104 : 44; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    ctx.closePath(); ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = '#d9cfae'; ctx.font = `700 84px ${SERIF}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.9)'; ctx.shadowBlur = 8;
  ctx.fillText(label, S / 2, S * 0.84);
  for (let i = 0; i < 16; i++) { ctx.fillStyle = 'rgba(10,12,12,0.35)'; ctx.fillRect(rng() * S, rng() * S, 3 + rng() * 20, 2 + rng() * 5); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function makeBookSpine(label, color = '#3a4a5a') {
  const w = 128, h = 512; const c = makeCanvas(w, h); const ctx = c.getContext('2d'); const rng = makeRng(label.length * 7 + 3);
  ctx.fillStyle = color; ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 40; i++) { ctx.fillStyle = `rgba(0,0,0,${0.05 + rng() * 0.12})`; ctx.fillRect(0, rng() * h, w, 1 + rng() * 3); }
  ctx.fillStyle = '#d8cfa8'; ctx.fillRect(14, 40, w - 28, 4); ctx.fillRect(14, h - 90, w - 28, 4);
  ctx.save(); ctx.translate(w / 2, h / 2); ctx.rotate(Math.PI / 2);
  ctx.fillStyle = '#e6dcb8'; ctx.font = `700 74px ${SERIF}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(label, 0, 0); ctx.restore();
  ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 4; ctx.strokeRect(3, 3, w - 6, h - 6);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function makeChildDrawingTex(seed, title, figures, note) {
  return makeCrayonDrawing({ seed, w: 460, h: 580, title, figures, blackEyes: true, note });
}

function glowSpriteTexture(color = '160,220,255') {
  const c = makeCanvas(128); const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  g.addColorStop(0, `rgba(${color},0.95)`); g.addColorStop(0.35, `rgba(${color},0.4)`); g.addColorStop(1, `rgba(${color},0)`);
  ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
function coneAlphaTexture() {
  const c = makeCanvas(64, 256); const ctx = c.getContext('2d'); const img = ctx.createImageData(64, 256);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 64; x++) {
    const v = y / 255; const edge = Math.sin((x / 63) * Math.PI); const a = Math.pow(edge, 1.5) * Math.pow(1 - v, 1.6) * 255;
    const i = (y * 64 + x) * 4; img.data[i] = 190; img.data[i + 1] = 230; img.data[i + 2] = 255; img.data[i + 3] = a * 0.9;
  }
  ctx.putImageData(img, 0, 0); return new THREE.CanvasTexture(c);
}

// ====================================================================== SCHOOL
export function buildSchool(scene) {
  const root = new THREE.Group(); root.name = 'school'; scene.add(root);
  const rng = makeRng(20260116);
  const anchors = {};       // id -> THREE.Vector3 (world anchor for direct-touch interaction)
  const floorY = 0;

  // ------------------------------------------------------------ materials
  const matCache = new Map();
  function wallMat(kind, len = 4, h = 3.4) {
    const key = `wall_${kind}_${len.toFixed(1)}_${h}`;
    if (matCache.has(key)) return matCache.get(key);
    const maps = T.wall(kind);
    const rx = Math.max(1, len / 2.6), ry = Math.max(1, h / 3.4);
    const m = new THREE.MeshStandardMaterial({
      map: repTex(maps.map, rx, ry), bumpMap: repTex(maps.bumpMap, rx, ry), bumpScale: 0.35,
      roughnessMap: repTex(maps.roughnessMap, rx, ry), roughness: 1, metalness: 0.0,
      emissive: new THREE.Color(0x05090d), emissiveIntensity: 1
    });
    matCache.set(key, m); return m;
  }
  function floorMat(kind, w, d) {
    const key = `floor_${kind}_${w.toFixed(1)}_${d.toFixed(1)}`;
    if (matCache.has(key)) return matCache.get(key);
    const maps = T.floor(kind); const rx = w / 2.2, ry = d / 2.2;
    const m = new THREE.MeshStandardMaterial({
      map: repTex(maps.map, rx, ry), bumpMap: repTex(maps.bumpMap, rx, ry), bumpScale: 0.3,
      roughnessMap: repTex(maps.roughnessMap, rx, ry), roughness: 1, metalness: 0.05,
      emissive: new THREE.Color(0x04080c), emissiveIntensity: 1
    });
    matCache.set(key, m); return m;
  }
  function ceilMat(kind, w, d) {
    const key = `ceil_${kind}_${w.toFixed(1)}_${d.toFixed(1)}`;
    if (matCache.has(key)) return matCache.get(key);
    const maps = T.ceiling(kind); const rx = w / 1.6, ry = d / 1.6;
    const m = new THREE.MeshStandardMaterial({ map: repTex(maps.map, rx, ry), bumpMap: repTex(maps.bumpMap, rx, ry), bumpScale: 0.25, roughness: 0.95, metalness: 0, emissive: new THREE.Color(0x03060a), emissiveIntensity: 1 });
    matCache.set(key, m); return m;
  }
  function simpleMat(color, rough = 0.75, opt = {}) {
    const key = `s_${color}_${rough}_${JSON.stringify(opt)}`;
    if (matCache.has(key)) return matCache.get(key);
    const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: opt.metal ?? 0, emissive: new THREE.Color(opt.emissive ?? 0x000000), emissiveIntensity: opt.ei ?? 1, transparent: opt.transparent ?? false, opacity: opt.opacity ?? 1, side: opt.double ? THREE.DoubleSide : THREE.FrontSide });
    matCache.set(key, m); return m;
  }
  const M = {
    wood: () => { const w = T.wood([84, 58, 34]); return new THREE.MeshStandardMaterial({ map: repTex(w.map, 1, 1), bumpMap: w.bumpMap, bumpScale: 0.3, roughness: 0.8, emissive: new THREE.Color(0x060402), emissiveIntensity: 1 }); },
    woodDark: () => { const w = T.wood([52, 36, 22]); return new THREE.MeshStandardMaterial({ map: repTex(w.map, 1, 1), bumpMap: w.bumpMap, bumpScale: 0.3, roughness: 0.8, emissive: new THREE.Color(0x040302), emissiveIntensity: 1 }); },
    metal: (base = [74, 82, 86], rust = 0.5, seed = 11) => { const mt = T.metal(base, rust, seed); return new THREE.MeshStandardMaterial({ map: mt.map, roughnessMap: mt.roughnessMap, roughness: 1, metalness: 0.65, emissive: new THREE.Color(0x030508), emissiveIntensity: 1 }); },
    paper: (seed, opts) => new THREE.MeshStandardMaterial({ map: T.paper(seed, opts), roughness: 0.9, side: THREE.DoubleSide, emissive: new THREE.Color(0x0a0a08), emissiveIntensity: 0.8 }),
    glass: (color = 0x9fd6e6, opacity = 0.35) => new THREE.MeshStandardMaterial({ color, roughness: 0.06, metalness: 0.1, transparent: true, opacity, side: THREE.DoubleSide }),
    plaster: () => simpleMat(0xc8c6ba, 0.85, { emissive: 0x101418, ei: 0.9 }),
    rubber: () => simpleMat(0x1a1c20, 0.9),
    red: () => simpleMat(0x6e1a1a, 0.5, { emissive: 0x150404, ei: 0.8 }),
    white: () => simpleMat(0xcfd2cc, 0.7, { emissive: 0x0c1014, ei: 0.9 })
  };

  // ------------------------------------------------------------ primitive helpers
  function box(parent, w, h, d, mat, x, y, z, ry = 0, rx = 0, rz = 0) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z); m.rotation.set(rx, ry, rz); parent.add(m); return m;
  }
  function cyl(parent, rt, rb, h, mat, x, y, z, seg = 14, ry = 0, rx = 0, rz = 0) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
    m.position.set(x, y, z); m.rotation.set(rx, ry, rz); parent.add(m); return m;
  }
  function sph(parent, r, mat, x, y, z, sx = 1, sy = 1, sz = 1, ws = 16, hs = 12) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, ws, hs), mat);
    m.position.set(x, y, z); m.scale.set(sx, sy, sz); parent.add(m); return m;
  }
  function plane(parent, w, h, mat, x, y, z, ry = 0, rx = 0) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.position.set(x, y, z); m.rotation.set(rx, ry, 0); parent.add(m); return m;
  }
  function signPlane(parent, text, x, y, z, ry, w = 1.5, h = 0.4, opts = {}) {
    const mat = new THREE.MeshBasicMaterial({ map: makeCreepySign(text, opts), toneMapped: false, transparent: true });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.position.set(x, y, z); m.rotation.y = ry; parent.add(m); return m;
  }
  function fakeGlow(parent, color, x, y, z, size = 0.6, opacity = 0.5) {
    const done = makeGlowSprite(color, opacity);
    const sp = new THREE.Sprite(done.mat); sp.position.set(x, y, z); sp.scale.set(size, size, 1); parent.add(sp); return sp;
  }
  const glowCache = {};
  function makeGlowSprite(color, opacity = 0.55) {
    if (!glowCache[color]) glowCache[color] = glowSpriteTexture(color);
    return { mat: new THREE.SpriteMaterial({ map: glowCache[color], color: 0xffffff, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }) };
  }

  // ==================================================== FLOORS / CEILINGS
  const slabs = [
    // 1F
    { rect: [-4.15, 2.0, 4.15, 8.15], floor: 'marble', ceil: 'panel', h: 3.4 },
    { rect: [-20.15, -2.0, 20.15, 2.0], floor: 'terrazzo', ceil: 'panel', h: 3.4 },
    { rect: [-19.85, -9.85, -12.15, -2.15], floor: 'wood', ceil: 'panel', h: 3.4 },
    { rect: [-10.85, -9.85, -3.15, -2.15], floor: 'wood', ceil: 'panel', h: 3.4 },
    { rect: [-1.85, -9.85, 5.85, -2.15], floor: 'tile', ceil: 'panel', h: 3.4 },
    { rect: [7.15, 2.15, 12.85, 7.85], floor: 'tile', ceil: 'panel', h: 3.4 },
    { rect: [-12.15, -10.0, -10.85, -2.0], floor: 'terrazzo', ceil: null, h: 3.4, noCeil: true },
    { rect: [-3.15, -10.0, -1.85, -2.0], floor: 'terrazzo', ceil: null, h: 3.4, noCeil: true },
    // 2F
    { rect: [59.85, -2.0, 100.15, 2.0], floor: 'terrazzo', ceil: 'panel', h: 3.4 },
    { rect: [66.15, -9.85, 76.85, -2.15], floor: 'tile', ceil: 'panel', h: 3.4 },
    { rect: [82.15, -9.85, 92.85, -2.15], floor: 'wood', ceil: 'panel', h: 3.4 },
    // 3F
    { rect: [139.85, -2.0, 180.15, 2.0], floor: 'terrazzo', ceil: 'panel', h: 3.4 },
    { rect: [148.15, -9.85, 159.85, -2.15], floor: 'wood', ceil: 'panel', h: 3.4 },
    { rect: [162.15, -9.85, 171.85, -2.15], floor: 'wood', ceil: 'panel', h: 3.4 },
    { rect: [159.85, -10.0, 162.15, -2.0], floor: 'terrazzo', ceil: null, h: 3.4, noCeil: true },
    // B1
    { rect: [228.15, -6.85, 251.85, 6.85], floor: 'concrete', ceil: 'basement', h: 2.8 }
  ];
  for (const s of slabs) {
    const [x1, z1, x2, z2] = s.rect; const w = x2 - x1, d = z2 - z1;
    plane(root, w, d, floorMat(s.floor, w, d), (x1 + x2) / 2, 0, (z1 + z2) / 2, 0, -Math.PI / 2);
    if (s.ceil) plane(root, w, d, ceilMat(s.ceil, w, d), (x1 + x2) / 2, s.h, (z1 + z2) / 2, 0, Math.PI / 2);
  }
  // doorway threshold floors — corridor slab and room slab end on different wall planes (z=-2.0 vs -2.15),
  // so every doorway gets its own floor piece spanning both walls (no dark/void strip in an open doorway).
  {
    const doorFloorKind = { classroom: 'wood', office: 'wood', infirmary: 'tile', bathroom: 'tile', science: 'tile', library: 'wood', music: 'wood', broadcast: 'wood', basement: 'concrete' };
    for (const d of DOORS) {
      if (d.innerBlock) continue;
      const [x1, z1, x2, z2] = d.doorway; const w = x2 - x1 + 0.06, dp = z2 - z1 + 0.2;
      plane(root, w, dp, floorMat(doorFloorKind[d.zone] || 'terrazzo', w, dp), (x1 + x2) / 2, 0.004, (z1 + z2) / 2, 0, -Math.PI / 2);
    }
  }

  // ==================================================== WALLS
  function wallKindAt(floor, cx, cz) {
    if (floor === 'B1') return 'basement';
    if (floor === '1F') {
      if (cz <= -2.1) { if (cx < -12.15) return 'classroom'; if (cx < -3.15) return 'office'; if (cx < 5.85) return 'infirmary'; return 'corridor'; }
      if (cz >= 2.1) { if (cx >= -4.2 && cx <= 4.2) return 'lobby'; if (cx >= 7.1) return 'bathroom'; return 'corridor'; }
      return 'lobby';
    }
    if (floor === '2F') {
      if (cz <= -2.1) { if (cx < 76.9) return 'science'; if (cx > 82.1) return 'library'; return 'corridor'; }
      return 'corridor';
    }
    if (floor === '3F') {
      if (cz <= -2.1) { if (cx < 159.9) return 'music'; if (cx > 162.1) return 'broadcast'; return 'stair'; }
      return 'stair';
    }
    return 'corridor';
  }
  for (const w of WALLS) {
    const [x1, z1] = w.a, [x2, z2] = w.b;
    const len = Math.hypot(x2 - x1, z2 - z1);
    const cx = (x1 + x2) / 2, cz = (z1 + z2) / 2;
    const kind = wallKindAt(w.floor, cx, cz);
    const horizontal = Math.abs(x2 - x1) >= Math.abs(z2 - z1);
    const mat = wallMat(kind, len + 0.3, w.h);
    box(root, horizontal ? len + 0.3 : 0.3, w.h, horizontal ? 0.3 : len + 0.3, mat, cx, w.h / 2, cz);
    box(root, horizontal ? len + 0.3 : 0.34, 0.14, horizontal ? 0.34 : len + 0.3, simpleMat(0x141a18, 0.8), cx, 0.07, cz);
  }

  // ==================================================== DOORS
  const doorObjects = {};
  const doorSeed = {};
  for (const d of DOORS) {
    const g = new THREE.Group(); root.add(g);
    const xOri = d.orientation === 'x';
    const [dx1, dz1, dx2, dz2] = d.doorway;
    const [cx, cz] = d.center;
    const dw = xOri ? dx2 - dx1 : dz2 - dz1;
    const leafW = Math.max(0.9, dw - 0.04), leafH = 2.36, leafT = 0.075;
    const frameMat = M.woodDark();
    if (xOri) {
      box(g, 0.14, 2.55, 0.4, frameMat, dx1, 1.275, cz); box(g, 0.14, 2.55, 0.4, frameMat, dx2, 1.275, cz); box(g, dw + 0.28, 0.16, 0.4, frameMat, cx, 2.55, cz);
    } else {
      box(g, 0.4, 2.55, 0.14, frameMat, cx, 1.275, dz1); box(g, 0.4, 2.55, 0.14, frameMat, cx, 1.275, dz2); box(g, 0.4, 0.16, dw + 0.28, frameMat, cx, 2.55, cz);
    }
    // creepy serif sign plate above door
    const signTex = makeCreepySign(d.name, { seed: 40 + d.id.length * 9, fontPx: 150, warn: d.id === 'd_basement' || d.id === 'd_locked', bg: d.id === 'd_locked' ? '#231412' : '#171d1a' });
    const signMat = new THREE.MeshBasicMaterial({ map: signTex, toneMapped: false });
    const signW = Math.min(1.5, Math.max(0.95, d.name.length * 0.26));
    const signMesh = new THREE.Mesh(new THREE.PlaneGeometry(signW, 0.38), signMat);
    if (xOri) { signMesh.position.set(cx, 2.92, cz + 0.17); } else { signMesh.position.set(cx - 0.17, 2.92, cz); signMesh.rotation.y = -Math.PI / 2; }
    g.add(signMesh);

    const hinge = new THREE.Group();
    if (xOri) hinge.position.set(cx - leafW / 2, 0, cz); else hinge.position.set(cx, 0, cz - leafW / 2);
    g.add(hinge);
    const label = { d_classroom: '1-1', d_office: '교무실', d_infirmary: '보건실', d_bathroom: '화장실', d_science: '과학실', d_library: '도서관', d_music: '음악실', d_broadcast: '방송실', d_locked: '잠김' }[d.id] || '';
    const doorTex = T.door(400 + Object.keys(doorSeed).length * 7, d.id === 'd_locked' ? [46, 38, 34] : [54, 42, 30], '');
    const leafMatFront = new THREE.MeshStandardMaterial({ map: doorTex, roughness: 0.78, emissive: new THREE.Color(0x05080c), emissiveIntensity: 1 });
    const leafMatSide = simpleMat(d.id === 'd_locked' ? 0x2c2420 : 0x34281c, 0.8);
    const leafMats = xOri ? [leafMatSide, leafMatSide, leafMatSide, leafMatSide, leafMatFront, leafMatFront] : [leafMatFront, leafMatFront, leafMatSide, leafMatSide, leafMatSide, leafMatSide];
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(xOri ? leafW : leafT, leafH, xOri ? leafT : leafW), leafMats);
    leaf.position.set(xOri ? leafW / 2 : 0, leafH / 2 + 0.02, xOri ? 0 : leafW / 2);
    hinge.add(leaf);
    // small serif label plate on the leaf itself
    {
      const plateMat = new THREE.MeshBasicMaterial({ map: makeCreepySign(label, { seed: 77 + label.length, w: 512, h: 192, fontPx: 120, bg: '#161c1a' }), transparent: true });
      const pm = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(leafW * 0.78, 0.8), 0.24), plateMat);
      if (xOri) { pm.position.set(leafW * 0.5, 1.62, 0.045); } else { pm.position.set(-0.045, 1.62, leafW * 0.5); pm.rotation.y = -Math.PI / 2; }
      hinge.add(pm);
    }
    sph(hinge, 0.03, simpleMat(0x9a9f9c, 0.35, { metal: 0.8 }), xOri ? leafW - 0.12 : 0.05, 1.08, xOri ? 0.05 : leafW - 0.12);
    if (d.id === 'd_locked' || d.id === 'd_basement') {
      const chainMat = simpleMat(0x4a4e50, 0.5, { metal: 0.8 });
      for (let i = 0; i < 5; i++) box(hinge, 0.03, 0.09, 0.03, chainMat, 0.05, 1.15 + (i % 2) * 0.03, (xOri ? 0.28 : 0.25) + i * 0.19);
      box(hinge, 0.1, 0.14, 0.06, simpleMat(0x7a5a22, 0.4, { metal: 0.8 }), 0.06, 1.12, 0.55);
    }
    doorObjects[d.id] = { hinge, leaf, g, open: false, angle: 0, dir: xOri ? (d.zone === 'bathroom' ? -1 : 1) : 1 };
    tag(g, `door:${d.id}`);
    anchors[d.id] = new THREE.Vector3(cx, 1.15, cz);
  }

  // ==================================================== FIXTURES / LIGHTS
  const fixtures = [];
  const fixtureGeo = new THREE.BoxGeometry(1.25, 0.09, 0.16);
  function addFixture(zone, x, y, z, { ry = 0, flicker = 0.6, cool = 0x8fdcff, intensity = 2.2, dist = 11, hanging = false, dead = false } = {}) {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; root.add(g);
    box(g, 1.35, 0.07, 0.26, simpleMat(0x3a4042, 0.6, { metal: 0.4 }), 0, 0.06, 0);
    const tubeMat = new THREE.MeshStandardMaterial({ color: 0x334244, emissive: new THREE.Color(cool), emissiveIntensity: 0, roughness: 0.4 });
    const tube = new THREE.Mesh(fixtureGeo, tubeMat); g.add(tube);
    if (hanging) { cyl(g, 0.008, 0.008, 0.5, simpleMat(0x2a2e30, 0.6), -0.5, 0.3, 0, 6); cyl(g, 0.008, 0.008, 0.3, simpleMat(0x2a2e30, 0.6), 0.5, 0.2, 0, 6); g.rotation.z = 0.1; g.rotation.x = 0.06; }
    const light = new THREE.PointLight(new THREE.Color(cool), 0, dist, 1.8); light.position.set(0, -0.15, 0); g.add(light);
    const fx = { zone, g, tube, tubeMat, light, baseI: dead ? 0 : intensity * 18, dead, flicker, timer: 0.2 + rng() * 1.2, on: !dead, burst: 0, seed: rng() * 100 };
    if (!dead) { light.intensity = fx.baseI * 0.9; tubeMat.emissiveIntensity = 1.9; }
    fixtures.push(fx); return fx;
  }
  // 1F
  addFixture('lobby', -13.5, 3.25, 0, { flicker: 0.55, intensity: 2.4, dist: 13 });
  addFixture('lobby', -1.5, 3.25, 0, { flicker: 0.7, intensity: 2.2, dist: 13, hanging: true });
  addFixture('lobby', 10.5, 3.25, 0, { flicker: 0.6, intensity: 2.2, dist: 13 });
  addFixture('lobby', 16.8, 3.25, 0, { flicker: 0.5, intensity: 1.7, dist: 10, cool: 0x6fd0ff });
  addFixture('lobby', 0, 3.25, 5.0, { flicker: 0.6, intensity: 2.0, dist: 10 });
  addFixture('classroom', -16, 3.2, -6.0, { flicker: 0.5, intensity: 2.0, dist: 13, hanging: true });
  addFixture('office', -7, 3.25, -6.0, { flicker: 0.5, intensity: 2.0, dist: 11 });
  addFixture('infirmary', 2, 3.25, -6.0, { flicker: 0.65, intensity: 1.9, dist: 11, cool: 0x8fe6d0 });
  addFixture('bathroom', 10, 3.25, 5.0, { flicker: 0.75, intensity: 1.7, dist: 10, cool: 0x9fe0d8 });
  // 2F
  addFixture('corridor2', 65, 3.25, 0, { flicker: 0.55, intensity: 2.2, dist: 12 });
  addFixture('corridor2', 73, 3.25, 0, { flicker: 0.7, intensity: 2.0, dist: 12, hanging: true });
  addFixture('corridor2', 82, 3.25, 0, { flicker: 0.65, intensity: 2.1, dist: 12 });
  addFixture('corridor2', 91, 3.25, 0, { flicker: 0.5, intensity: 2.1, dist: 12 });
  addFixture('corridor2', 97, 3.25, 0, { flicker: 0.6, intensity: 1.8, dist: 10 });
  addFixture('science', 71.5, 3.25, -6.0, { flicker: 0.6, intensity: 1.9, dist: 12, cool: 0x8fe6d0 });
  addFixture('library', 87.5, 3.25, -6.0, { flicker: 0.45, intensity: 1.8, dist: 12, cool: 0xe0c898 });
  // 3F
  addFixture('stair3', 144, 3.25, 0, { flicker: 0.8, intensity: 1.6, dist: 10, cool: 0xff8060 });
  addFixture('stair3', 154, 3.25, 0, { flicker: 0.6, intensity: 2.0, dist: 11 });
  addFixture('stair3', 167, 3.25, 0, { flicker: 0.55, intensity: 2.0, dist: 11 });
  addFixture('stair3', 176, 3.25, 0, { flicker: 0.7, intensity: 1.7, dist: 10, cool: 0x7fc8ff });
  addFixture('music', 154, 3.2, -6.0, { flicker: 0.5, intensity: 1.7, dist: 11, hanging: true, cool: 0xd8c8a8 });
  addFixture('broadcast', 167, 3.25, -6.0, { flicker: 0.4, intensity: 1.8, dist: 10, cool: 0x8fd8ff });
  // B1
  addFixture('basement', 232, 2.65, 0.5, { flicker: 0.7, intensity: 1.5, dist: 11, cool: 0x5fc8ff });
  addFixture('basement', 239, 2.65, 2.8, { flicker: 0.75, intensity: 1.2, dist: 10, cool: 0x6fd0ff });
  addFixture('basement', 247, 2.65, 2.0, { flicker: 0.8, intensity: 1.2, dist: 10, cool: 0x5fc8ff });
  addFixture('basement', 248.2, 2.5, -3.4, { flicker: 0.6, intensity: 1.4, dist: 6, cool: 0xffc890 });

  // ==================================================== WINDOWS
  const windowLights = [];
  function addWindow(x, y, z, w, h, ry) {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; root.add(g);
    const frame = M.woodDark();
    box(g, w + 0.18, 0.12, 0.14, frame, 0, h / 2 + 0.05, 0); box(g, w + 0.18, 0.12, 0.14, frame, 0, -h / 2 - 0.05, 0);
    box(g, 0.12, h + 0.2, 0.14, frame, -w / 2 - 0.04, 0, 0); box(g, 0.12, h + 0.2, 0.14, frame, w / 2 + 0.04, 0, 0);
    box(g, 0.05, h, 0.08, frame, 0, 0, 0.02); box(g, w, 0.05, 0.08, frame, 0, 0, 0.02);
    const glassMat = new THREE.MeshStandardMaterial({ map: T.window(), emissive: new THREE.Color(0x6f9fd8), emissiveMap: T.window(), emissiveIntensity: 0.55, roughness: 0.1, metalness: 0.1, color: 0x2a3a50 });
    plane(g, w, h, glassMat, 0, 0, -0.01);
    const spill = new THREE.PointLight(0x4f86c8, 15, 7, 2); spill.position.set(0, 0, 0.5); g.add(spill);
    windowLights.push({ light: spill, x, z });
  }
  addWindow(-19.82, 1.95, -4.6, 1.5, 1.9, Math.PI / 2);
  addWindow(-19.82, 1.95, -7.6, 1.5, 1.9, Math.PI / 2);
  addWindow(-5.6, 2.05, -9.82, 1.6, 1.5, 0);
  addWindow(3.4, 2.05, -9.82, 1.4, 1.6, 0);
  addWindow(10.6, 1.95, -9.82, 1.5, 1.7, 0);
  addWindow(69.2, 2.05, -9.82, 1.8, 1.6, 0);
  addWindow(72.4, 2.05, -9.82, 1.6, 1.6, 0);
  addWindow(84.0, 2.05, -9.82, 1.8, 1.7, 0);
  addWindow(89.2, 2.05, -9.82, 1.8, 1.7, 0);
  addWindow(151.2, 2.05, -9.82, 1.8, 1.7, 0);
  addWindow(156.4, 2.05, -9.82, 1.6, 1.7, 0);
  addWindow(166.0, 2.3, -9.82, 1.3, 0.9, 0);
  addWindow(10.0, 2.65, 7.98, 1.4, 0.8, Math.PI);

  // ==================================================== 1F : LOBBY HALL (현관)
  {
    const g = new THREE.Group(); root.add(g);
    // shoe rack (west wall)
    box(g, 0.62, 1.05, 3.8, M.woodDark(), -3.68, 0.525, 4.9);
    for (let r = 0; r < 3; r++) {
      box(g, 0.6, 0.035, 3.76, M.woodDark(), -3.66, 0.28 + r * 0.34, 4.9);
      for (let c = 0; c < 8; c++) {
        const z = 3.2 + c * 0.45;
        if (rng() < 0.55) { const col = rng() < 0.5 ? 0x2a2e36 : 0x3a3630; for (let k = 0; k < 2; k++) box(g, 0.12, 0.1, 0.24, simpleMat(col, 0.8), -3.42 - k * 0.14, 0.36 + r * 0.34, z + (rng() - 0.5) * 0.08); }
      }
    }
    // security desk
    box(g, 1.8, 0.95, 1.1, M.wood(), 2.45, 0.475, 5.9);
    box(g, 1.9, 0.06, 1.2, M.woodDark(), 2.45, 0.98, 5.9);
    box(g, 0.5, 0.4, 0.42, simpleMat(0x2c2f2c, 0.7), 2.6, 1.22, 6.05);
    plane(g, 0.38, 0.28, new THREE.MeshStandardMaterial({ color: 0x0f2a30, emissive: 0x2fa8c8, emissiveIntensity: 1.1, roughness: 0.3 }), 2.6, 1.22, 5.83, Math.PI);
    box(g, 0.36, 0.04, 0.28, M.paper(2101, { w: 200, h: 140 }), 2.1, 1.03, 6.1, 0.2);
    box(g, 0.5, 0.07, 0.5, simpleMat(0x1c2024, 0.8), 2.45, 0.5, 6.6);
    box(g, 0.5, 0.55, 0.07, simpleMat(0x1c2024, 0.8), 2.45, 0.82, 6.84);
    // potted dead plant
    cyl(g, 0.22, 0.17, 0.42, simpleMat(0x4a3428, 0.85), -3.62, 0.21, 7.5, 14);
    for (let i = 0; i < 7; i++) { const b = cyl(g, 0.008, 0.014, 0.75 + rng() * 0.4, simpleMat(0x3a3020, 0.9), -3.62 + (rng() - 0.5) * 0.1, 0.85, 7.5 + (rng() - 0.5) * 0.1, 6); b.rotation.z = (rng() - 0.5) * 0.9; b.rotation.x = (rng() - 0.5) * 0.7; }
    // old school guide board (안내판) — clam-shell stand near east wall
    const board = new THREE.Group(); board.position.set(3.55, 0, 7.35); board.rotation.y = -Math.PI / 2 - 0.18; g.add(board);
    box(board, 1.25, 1.5, 0.07, M.woodDark(), 0, 1.05, 0); box(board, 1.35, 0.1, 0.5, simpleMat(0x3a3a36, 0.8), 0, 0.05, 0.08);
    const guideTex = makePaperNote({ w: 640, h: 760, title: '피클고등학교 안내도', seed: 77, fontScale: 0.052, bg: '#cfc7ae', lines: ['1층 · 현관 / 교무실 / 보건실 / 화장실', '2층 · 과학실 / 도서관', '3층 · 음악실 / 방송실', '지하 · 창고 (출입금지)', '2·3층 계단 · 지하 창고 ─ 열쇠 필요'], stamp: '피클고' });
    plane(board, 1.1, 1.32, new THREE.MeshStandardMaterial({ map: guideTex, roughness: 0.85, emissive: 0x1a1812, emissiveIntensity: 0.7 }), 0, 1.05, 0.04);
    // clock stopped at 3:17
    const clockTex = (() => { const c = makeCanvas(256); const ctx = c.getContext('2d'); ctx.fillStyle = '#b9b4a2'; ctx.beginPath(); ctx.arc(128, 128, 120, 0, 6.28); ctx.fill(); ctx.strokeStyle = '#222'; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(128, 128, 116, 0, 6.28); ctx.stroke(); ctx.lineWidth = 6; for (let i = 0; i < 12; i++) { const a = i / 12 * 6.28; ctx.beginPath(); ctx.moveTo(128 + Math.cos(a) * 96, 128 + Math.sin(a) * 96); ctx.lineTo(128 + Math.cos(a) * 110, 128 + Math.sin(a) * 110); ctx.stroke(); } ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(128, 128); ctx.lineTo(128 + Math.cos(-1.05) * 62, 128 + Math.sin(-1.05) * 62); ctx.stroke(); ctx.beginPath(); ctx.moveTo(128, 128); ctx.lineTo(128 + Math.cos(0.55) * 92, 128 + Math.sin(0.55) * 92); ctx.stroke(); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
    const clock = new THREE.Mesh(new THREE.CircleGeometry(0.32, 28), new THREE.MeshStandardMaterial({ map: clockTex, roughness: 0.6, emissive: 0x1a1a18, emissiveIntensity: 0.8 }));
    clock.position.set(4.13, 2.35, 4.8); clock.rotation.y = -Math.PI / 2; g.add(clock);
    // chained entrance double door (south)
    box(g, 3.5, 0.2, 0.25, M.woodDark(), 0, 2.72, 7.98);
    for (const s of [-1, 1]) {
      box(g, 1.55, 2.5, 0.1, M.woodDark(), s * 0.8, 1.3, 8.02);
      plane(g, 1.15, 1.5, new THREE.MeshStandardMaterial({ map: T.window(), emissive: new THREE.Color(0x6f9fd8), emissiveMap: T.window(), emissiveIntensity: 0.5, roughness: 0.08, color: 0x26364a }), s * 0.8, 1.55, 7.96, Math.PI);
    }
    const chainMat = simpleMat(0x555a5c, 0.45, { metal: 0.85 });
    for (let i = 0; i < 9; i++) box(g, 0.05, 0.12, 0.04, chainMat, -0.55 + i * 0.14, 1.08 - Math.cos((i / 8 - 0.5) * 0.9) * 0.08, 7.9);
    box(g, 0.14, 0.18, 0.07, simpleMat(0x8a6a28, 0.4, { metal: 0.8 }), 0, 1.02, 7.85);
    // blood drag marks toward corridor
    const bloodMat = new THREE.MeshBasicMaterial({ map: T.blood(), transparent: true, opacity: 0.72, depthWrite: false });
    for (let i = 0; i < 4; i++) plane(g, 1.2, 1.2, bloodMat, (rng() - 0.5) * 1.5, 0.012, 4.4 + i * 0.7, rng() * 3, -Math.PI / 2);
  }

  // ==================================================== 1F : CORRIDOR
  {
    const g = new THREE.Group(); root.add(g);
    const lockerMaps = T.locker();
    const lockerMat = new THREE.MeshStandardMaterial({ map: lockerMaps.map, bumpMap: lockerMaps.bumpMap, bumpScale: 0.35, roughnessMap: lockerMaps.roughnessMap, roughness: 1, metalness: 0.55, emissive: new THREE.Color(0x04080a), emissiveIntensity: 1 });
    const banks = [
      { x1: -19.8, x2: -17.35, n: 3, start: 1 }, { x1: -12.0, x2: -10.2, n: 2, start: 6 },
      { x1: -2.6, x2: -0.6, n: 3, start: 11 }, { x1: 12.2, x2: 14.2, n: 3, start: 18 }
    ];
    for (const b of banks) {
      const w = (b.x2 - b.x1) / b.n;
      for (let i = 0; i < b.n; i++) {
        const cx = b.x1 + w * (i + 0.5);
        const m = new THREE.Mesh(new THREE.BoxGeometry(w - 0.03, 1.9, 0.45), lockerMat);
        m.position.set(cx, 0.95, -1.7); g.add(m);
        const plate = makeCreepySign(String(b.start + i), { w: 128, h: 72, fontPx: 52, seed: 300 + b.start + i, bg: '#151b18' });
        const pm = plane(g, 0.2, 0.11, new THREE.MeshBasicMaterial({ map: plate }), cx, 1.62, -1.46);
        if (b.start === 1) { tag(m, 'hide:hide_locker_1f'); tag(pm, 'hide:hide_locker_1f'); }
      }
    }
    // benches along south wall
    for (const [bx1, bx2] of [[4.4, 6.4], [12.6, 14.4]]) {
      box(g, bx2 - bx1, 0.06, 0.5, M.wood(), (bx1 + bx2) / 2, 0.46, 1.55);
      for (const sx of [bx1 + 0.15, bx2 - 0.15]) { box(g, 0.06, 0.44, 0.44, M.metal([60, 64, 66], 0.5, 21), sx, 0.22, 1.55); }
    }
    // stair gate to 2F (north wall, x 13.2..14.6) with sign + caged doorway prop
    box(g, 1.3, 0.06, 0.06, M.metal([70, 74, 74], 0.7, 33), 13.9, 2.35, -1.72);
    for (let i = 0; i < 8; i++) cyl(g, 0.018, 0.018, 2.2, M.metal([70, 74, 74], 0.8, 34), 13.3 + i * 0.17, 1.2, -1.72, 6);
    signPlane(g, '2층 계단', 13.9, 2.72, -1.95, 0, 1.2, 0.34, { seed: 55, fontPx: 120 });
    // actual stairs visual behind gate + portal marker at [15.4, 0.9]
    const st = new THREE.Group(); st.position.set(15.4, 0, 0.9); g.add(st);
    for (let i = 0; i < 5; i++) box(st, 0.9, 0.16, 0.3, simpleMat(0x3a3f40, 0.9), 0, 0.08 + i * 0.16, -0.55 + i * 0.26);
    box(st, 0.06, 1.0, 0.06, M.metal([70, 74, 74], 0.7, 35), -0.5, 0.5, -0.1); box(st, 0.06, 1.0, 0.06, M.metal([70, 74, 74], 0.7, 36), 0.5, 0.5, -0.1);
    tag(st, 'stairs:s_1f_2f_up');
    signPlane(g, '계단', 15.4, 2.2, -1.95, 0, 0.9, 0.3, { seed: 57, fontPx: 120 });
    // basement iron door on east wall + sign
    const bd = new THREE.Group(); bd.position.set(20.0, 0, 0.0); g.add(bd);
    box(bd, 0.16, 2.4, 1.5, simpleMat(0x2a3032, 0.6, { metal: 0.5 }), 0, 1.2, 0);
    const bsign = makeCreepySign('지하 창고 출입금지', { warn: true, seed: 61, fontPx: 118, bg: '#1c1210' });
    const bsp = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.44), new THREE.MeshBasicMaterial({ map: bsign, transparent: true, toneMapped: false }));
    bsp.position.set(19.97, 2.25, 0); bsp.rotation.y = -Math.PI / 2; g.add(bsp);
    box(bd, 0.05, 0.5, 0.6, simpleMat(0x15181a, 0.7), -0.1, 1.15, 0);
    tag(bd, 'stairs:s_1f_b1_down'); tag(bsp, 'stairs:s_1f_b1_down');
    // bulletin board & notices
    plane(g, 2.6, 1.6, new THREE.MeshStandardMaterial({ map: T.bulletin(), roughness: 0.9, emissive: 0x14100a, emissiveIntensity: 0.85 }), -6.5, 1.6, 1.83, Math.PI);
    box(g, 2.7, 0.06, 0.05, M.woodDark(), -6.5, 2.45, 1.84); box(g, 2.7, 0.06, 0.05, M.woodDark(), -6.5, 0.75, 1.84);
    for (const x of [-14.2, -4.6, 7.4, 10.2, 17.2]) {
      plane(g, 0.8, 1.05, new THREE.MeshStandardMaterial({ color: 0x22262a, roughness: 0.9 }), x, 1.75, -1.84, 0);
      plane(g, 0.66, 0.9, M.paper(2201 + Math.round(Math.abs(x) * 10), { w: 180, h: 240 }), x, 1.75, -1.835, 0);
    }
    cyl(g, 0.075, 0.075, 0.5, M.red(), 1.95, 0.45, 1.62, 14);
    box(g, 0.36, 0.6, 0.03, simpleMat(0xb9a428, 0.6, { emissive: 0x201c06, ei: 0.8 }), -5.5, 0.32, 1.5, 0.25, 0, 0.08);
    cyl(g, 0.035, 0.035, 39.6, simpleMat(0x3a4244, 0.5, { metal: 0.6 }), -0.1, 3.3, -1.75, 8, 0, 0, Math.PI / 2);
    const bloodMat = new THREE.MeshBasicMaterial({ map: T.blood(), transparent: true, opacity: 0.7, depthWrite: false });
    for (let i = 0; i < 4; i++) plane(g, 1.5, 1.0, bloodMat, 14.6 + i * 1.0, 0.012, -1.2 + (i % 2) * 0.6, rng() * 3, -Math.PI / 2);
  }

  // ==================================================== 1F : CLASSROOM (1학년 교실)
  const bbDefault = new THREE.MeshStandardMaterial({ map: T.blackboard(), roughness: 0.85, emissive: 0x0c1812, emissiveIntensity: 0.9 });
  const bbSolvedMat = new THREE.MeshStandardMaterial({ map: makeCreepySign('아래층에 가지 마.', { w: 1024, h: 384, fontPx: 150, bg: '#0f1c17', fg: '#e6e6d8', accent: '#c85850', seed: 88 }), roughness: 0.85, emissive: 0x16241e, emissiveIntensity: 0.9 });
  let blackboardMesh = null;
  const deskNameMats = [];
  const deskMatsByIndex = {};
  {
    const g = new THREE.Group(); root.add(g);
    // blackboard
    box(g, 5.5, 2.15, 0.1, M.woodDark(), -16, 1.65, -9.82);
    blackboardMesh = plane(g, 5.2, 1.95, bbDefault, -16, 1.65, -9.76);
    tag(blackboardMesh, 'special:blackboard');
    box(g, 5.3, 0.06, 0.16, M.woodDark(), -16, 0.6, -9.7);
    for (let i = 0; i < 6; i++) box(g, 0.08, 0.018, 0.018, simpleMat(i % 2 ? 0xd8d4c4 : 0xd8c050, 0.9), -17.6 + i * 0.55 + rng() * 0.2, 0.64, -9.7, rng() * 0.6);
    // classroom rule poster (east wall, class_notice anchor at [-12.5,-7.3])
    const ruleTex = makePaperNote({ w: 520, h: 680, title: '우리 반 규칙', seed: 91, fontScale: 0.062, lines: ['1. 우리 반 친구들은', '   키 순서대로 앉습니다.', '2. 칠판 앞 선생님을', '   바라보지 마십시오.', '3. 아래층에는 가지 마십시오.'], stamp: '1-1' });
    plane(g, 0.95, 1.25, new THREE.MeshStandardMaterial({ map: ruleTex, roughness: 0.9, emissive: 0x18160f, emissiveIntensity: 0.75 }), -12.2, 1.7, -7.3, -Math.PI / 2);
    tag(g.children[g.children.length - 1], 'special:class_notice');
    // teacher desk
    box(g, 1.4, 0.08, 0.8, M.wood(), -16, 0.8, -8.5);
    box(g, 1.25, 0.72, 0.68, M.woodDark(), -16, 0.38, -8.5);
    box(g, 1.3, 0.5, 0.06, M.wood(), -16, 0.4, -8.14);
    box(g, 0.42, 0.12, 0.3, M.woodDark(), -15.7, 0.62, -8.02, 0, 0.12);
    box(g, 0.36, 0.05, 0.28, M.paper(2301, { w: 200, h: 150 }), -16.3, 0.86, -8.6, 0.15);
    box(g, 0.3, 0.04, 0.22, M.paper(2302, { w: 200, h: 150 }), -16.25, 0.9, -8.58, -0.2);
    box(g, 0.46, 0.06, 0.46, simpleMat(0x1c2024, 0.8), -16, 0.46, -9.15);
    box(g, 0.46, 0.5, 0.06, simpleMat(0x1c2024, 0.8), -16, 0.78, -9.36);
    // 6 puzzle desks in one row, nameplates by desk index
    const deskTop = M.wood(); const metal = M.metal([68, 70, 72], 0.35, 21);
    for (let slot = 0; slot < 6; slot++) {
      const cx = -18.65 + slot * 1.05;
      const dg = new THREE.Group(); root.add(dg); dg.position.set(cx, 0, -5.6);
      box(dg, 0.92, 0.045, 0.5, deskTop, 0, 0.72, 0);
      box(dg, 0.82, 0.3, 0.42, metal, 0, 0.53, 0);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(dg, 0.016, 0.016, 0.7, metal, sx * 0.4, 0.36, sz * 0.2, 6);
      box(dg, 0.4, 0.04, 0.4, simpleMat(0x4a3a28, 0.8), 0, 0.42, 0.5);
      box(dg, 0.4, 0.4, 0.04, simpleMat(0x4a3a28, 0.8), 0, 0.64, 0.7, 0, -0.08);
      // nameplate facing the door (south, +Z)
      const plateMat = new THREE.MeshBasicMaterial({ map: makePaperNote({ w: 320, h: 140, seed: 500 + slot, fontScale: 0.16, bg: '#ddd6c2' }) });
      deskNameMats.push(plateMat);
      const pm = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.19), plateMat); pm.position.set(0, 0.8, 0.265); pm.rotation.x = -0.5; dg.add(pm);
      // little drawers
      box(dg, 0.24, 0.025, 0.32, M.paper(2350 + slot, { w: 160, h: 220 }), (rng() - 0.5) * 0.3, 0.76, (rng() - 0.5) * 0.1, rng() * 0.6);
      tag(dg, `puzzle:p1_desk${slot}`);
    }
    for (let idx = 0; idx < 6; idx++) {
      const d = PUZZLE_DATA.p1.desks[idx];
      deskMatsByIndex[idx] = new THREE.MeshBasicMaterial({ map: makePaperNote({ w: 360, h: 160, seed: 700 + idx, fontScale: 0.15, bg: '#e2dac4', title: `${d.name}  ${d.height}cm`, lines: [] }) });
    }
    // shelf & cubby
    box(g, 0.5, 1.8, 2.6, M.woodDark(), -19.6, 0.9, -7.5);
    box(g, 1.15, 0.9, 0.58, M.wood(), -12.72, 0.45, -9.56);
    for (let i = 0; i < 12; i++) plane(g, 0.28, 0.36, M.paper(2400 + i, { w: 150, h: 200 }), -19.2 + rng() * 6.6, 0.013, -9.2 + rng() * 6.2, rng() * 6.28, -Math.PI / 2);
    // podium at north wall behind teacher
    box(g, 2.0, 0.45, 0.45, M.woodDark(), -16.1, 0.225, -9.6);
  }
  function setP1Order(order) {
    for (let slot = 0; slot < 6; slot++) {
      const idx = order[slot];
      if (deskNameMats[slot] && deskMatsByIndex[idx]) deskNameMats[slot].map = deskMatsByIndex[idx].map;
    }
  }

  // ==================================================== 1F : OFFICE (교무실)
  {
    const g = new THREE.Group(); root.add(g);
    const desktopMat = simpleMat(0x2c2620, 0.7);
    const screenMat = new THREE.MeshStandardMaterial({ color: 0x0c1c26, emissive: 0x2f8ab8, emissiveIntensity: 0.9, roughness: 0.3 });
    const desks = [[-9.9, -8.8, -8.3, -8.1], [-6.2, -8.8, -4.7, -8.1], [-9.9, -6.0, -8.3, -5.4], [-6.2, -6.0, -4.7, -5.4]];
    desks.forEach(([x1, z1, x2, z2], i) => {
      const cx = (x1 + x2) / 2, cz = (z1 + z2) / 2, w = x2 - x1, d = z2 - z1;
      box(g, w, 0.07, d, desktopMat, cx, 0.8, cz);
      box(g, w - 0.1, 0.72, d - 0.1, M.woodDark(), cx, 0.4, cz);
      box(g, 0.52, 0.34, 0.04, simpleMat(0x14181c, 0.5), cx + 0.25, 1.04, cz - 0.16, 0.05);
      plane(g, 0.46, 0.28, screenMat, cx + 0.25, 1.04, cz - 0.135, 0.05);
      box(g, 0.08, 0.14, 0.06, simpleMat(0x14181c, 0.5), cx + 0.25, 0.89, cz - 0.18);
      box(g, 0.42, 0.025, 0.15, simpleMat(0x2c3034, 0.7), cx + 0.25, 0.85, cz + 0.04, 0.05);
      box(g, 0.3, 0.05, 0.24, M.paper(2501 + i * 7, { w: 180, h: 220 }), cx - 0.35, 0.87, cz + 0.05, rng() * 0.4);
      cyl(g, 0.042, 0.038, 0.1, simpleMat(i % 2 ? 0xb8b4a4 : 0x6a7a8a, 0.5), cx - 0.1, 0.89, cz + 0.1, 12);
      box(g, 0.48, 0.06, 0.46, simpleMat(0x1a1e22, 0.85), cx, 0.46, cz + 0.75);
      box(g, 0.46, 0.5, 0.06, simpleMat(0x1a1e22, 0.85), cx, 0.78, cz + 0.96);
      if (i === 0) { // desk lamp
        cyl(g, 0.04, 0.05, 0.02, simpleMat(0x2a2e30, 0.4, { metal: 0.6 }), cx - 0.6, 0.85, cz - 18 * 0.01, 10);
        const shade = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.12, 12, 1, true), simpleMat(0x2a2e30, 0.5, { metal: 0.5 }));
        shade.position.set(cx - 0.48, 1.18, cz - 0.16); shade.rotation.z = -0.5; g.add(shade);
      }
    });
    // student record sheet on desk 1 (anchor prop)
    const recordTex = makePaperNote({ w: 480, h: 600, title: '학생 기록부', seed: 95, fontScale: 0.055, bg: '#d8d0b8', lines: ['이 아이는 다른 아이들과', '조금 다르게 세상을 경험한다.', '소리와 촉감으로 세상을 읽는다.', '', '이름: (도려내짐)'], stamp: '도려냄' });
    plane(g, 0.44, 0.56, new THREE.MeshStandardMaterial({ map: recordTex, roughness: 0.9, emissive: 0x18160f, emissiveIntensity: 0.8, side: THREE.DoubleSide }), -8.9, 0.87, -8.35, 0, -Math.PI / 2 + 0.05);
    // filing cabinet & sofa & bookshelf (match obstacles)
    box(g, 0.85, 1.5, 0.85, M.metal([62, 70, 70], 0.4, 51), -10.42, 0.75, -9.42);
    box(g, 0.85, 0.42, 1.5, simpleMat(0x2a3238, 0.9), -10.42, 0.26, -3.55);
    box(g, 0.25, 0.75, 1.5, simpleMat(0x2a3238, 0.9), -10.72, 0.55, -3.55);
    // key cabinet on east wall (key_infirmary anchor [-3.6,-8.5])
    box(g, 0.16, 0.75, 0.6, simpleMat(0x3a4244, 0.5, { metal: 0.5 }), -3.25, 1.5, -8.5);
    for (let i = 0; i < 5; i++) {
      const kx = -3.36, kz = -8.7 + i * 0.1;
      cyl(g, 0.012, 0.012, 0.05, simpleMat(0x9aa09e, 0.3, { metal: 0.8 }), kx, 1.66, kz, 6);
      box(g, 0.012, 0.1, 0.03, simpleMat(0xb0a060, 0.35, { metal: 0.7 }), kx, 1.58, kz, 0, 0, 0.1);
    }
    box(g, 1.95, 2.1, 0.6, M.woodDark(), -13.2 + 9.7, 1.05, -3.9); // bookshelf [ -3.9..-3.15, -4.4..-3.4 ] approx
    box(g, 0.42, 1.25, 0.42, simpleMat(0xc0c4be, 0.5), -3.6, 0.62, -2.6);
    for (let i = 0; i < 4; i++) box(g, 0.42, 0.32, 0.32, M.paper(2550 + i, { w: 200, h: 150 }), -4.6 + (i % 2) * 0.5, 0.16, -9.4 + Math.floor(i / 2) * 0.4, rng() * 0.4);
  }

  // ==================================================== 1F : INFIRMARY (보건실)
  const curtainPivot = new THREE.Group(); // curtain half that swings open
  {
    const g = new THREE.Group(); root.add(g);
    // two beds (obstacles: bed1 [3.4,-9.2..5.4,-6.7], bed2 [3.4,-5.4..5.4,-2.9])
    const bedFrame = M.metal([150, 154, 150], 0.35, 61);
    for (const [bz, zc] of [[-9.2, -7.95], [-5.4, -4.15]]) {
      box(g, 2.0, 0.26, 0.06, bedFrame, 4.4, 0.42, bz);
      box(g, 1.95, 0.16, 2.35, simpleMat(0xcfcbc0, 0.9), 4.4, 0.5, zc);
      box(g, 1.9, 0.1, 1.3, simpleMat(0x5b7484, 0.9), 4.4, 0.6, zc + 0.35);
      box(g, 0.9, 0.12, 0.44, simpleMat(0xe0dcd0, 0.9), 4.4, 0.62, bz + 0.42);
    }
    // curtain rail + curtain panels between beds (curtain anchor [4.4,-6.15])
    cyl(g, 0.02, 0.02, 2.4, M.metal([150, 154, 150], 0.3, 63), 4.5, 2.25, -6.05, 8, 0, 0, Math.PI / 2);
    const curtMat = new THREE.MeshStandardMaterial({ color: 0xa8b4b0, roughness: 0.95, transparent: true, opacity: 0.92, side: THREE.DoubleSide, emissive: 0x101418, emissiveIntensity: 0.5 });
    const cutGeo = new THREE.PlaneGeometry(0.75, 1.95, 8, 1);
    { const p = cutGeo.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 14) * 0.035); cutGeo.computeVertexNormals(); }
    const curtainL = new THREE.Mesh(cutGeo, curtMat); curtainL.position.set(3.95, 1.27, -6.05); g.add(curtainL); tag(curtainL, 'special:curtain');
    curtainPivot.position.set(4.4, 1.27, -6.05); g.add(curtainPivot);
    const curtainR = new THREE.Mesh(cutGeo, curtMat); curtainR.position.set(0.38, 0, 0); curtainPivot.add(curtainR); tag(curtainR, 'special:curtain');
    // medicine cabinet (north-west corner) with keypad lock prop
    const cabG = new THREE.Group(); g.add(cabG);
    box(cabG, 1.5, 2.0, 0.72, simpleMat(0x9fa6a2, 0.5, { metal: 0.25 }), -1.1, 1.0, -9.48);
    box(cabG, 1.3, 0.85, 0.05, simpleMat(0x7a8280, 0.4, { metal: 0.4 }), -1.1, 1.42, -9.1);
    box(cabG, 0.34, 0.44, 0.06, simpleMat(0x1c2224, 0.5), -0.35, 1.3, -9.06);
    plane(cabG, 0.28, 0.12, new THREE.MeshStandardMaterial({ color: 0x0c1418, emissive: 0x5fd6a0, emissiveIntensity: 0.9 }), -0.35, 1.42, -9.02);
    for (let i = 0; i < 3; i++) box(cabG, 0.05, 0.05, 0.02, simpleMat(0xb0b4ac, 0.4, { metal: 0.4 }), -0.44 + i * 0.09, 1.24, -9.02);
    signPlane(cabG, '약품장', -1.1, 2.06, -9.1, 0, 0.8, 0.26, { seed: 101, fontPx: 120 });
    tag(cabG, 'puzzle:p2_lock');
    // nurse desk with medicine log (hint for p2) & anchor infirmary_log [-0.1,-4.0]
    box(g, 1.6, 0.07, 0.8, M.wood(), 0.2, 0.82, -4.1);
    box(g, 1.4, 0.74, 0.68, M.woodDark(), 0.2, 0.42, -4.1);
    const logTex = makePaperNote({ w: 520, h: 640, title: '투약 기록', seed: 105, fontScale: 0.06, bg: '#dcd4bc', lines: ['오전 · 3명', '점심 후 · 2명', '오후 · 1명', '', '자물쇠는 이 순서대로.'], stamp: '3·2·1' });
    plane(g, 0.44, 0.54, new THREE.MeshStandardMaterial({ map: logTex, roughness: 0.9, emissive: 0x18160f, emissiveIntensity: 0.8, side: THREE.DoubleSide }), -0.1, 0.87, -4.0, 0, -Math.PI / 2 + 0.04);
    tag(g.children[g.children.length - 1], 'special:infirmary_log');
    // sink (west wall), IV stand, cross poster, medicine shelf
    box(g, 0.45, 0.5, 2.0, simpleMat(0x8a9090, 0.4, { metal: 0.3 }), -1.62, 0.45, -5.8);
    cyl(g, 0.015, 0.015, 0.28, simpleMat(0x9a9f9c, 0.3, { metal: 0.8 }), -1.45, 0.9, -5.8, 8, 0, 0.4);
    cyl(g, 0.02, 0.02, 1.75, M.metal([150, 154, 150], 0.3, 65), 1.0, 0.88, -7.6, 8);
    box(g, 0.5, 0.5, 0.03, simpleMat(0x7a2a2a, 0.6, { emissive: 0x1c0606, ei: 0.7 }), 1.0, 1.82, -7.6, 0, 0, 0);
    box(g, 0.12, 0.36, 0.03, simpleMat(0xd8d4c8, 0.7), 1.0, 1.82, -7.58); box(g, 0.36, 0.12, 0.03, simpleMat(0xd8d4c8, 0.7), 1.0, 1.82, -7.58);
    signPlane(g, '보건실', -0.9, 2.3, -9.82 + 0.17, 0, 1.1, 0.32, { seed: 107, fontPx: 120 });
    // privacy divider
    box(g, 0.06, 1.8, 1.2, simpleMat(0x4a5a54, 0.8), 2.4, 0.9, -8.0, 0.12);
  }
  function setCurtain(open) {
    curtainPivot.rotation.y = open ? (curtainPivot.rotation.y === 0 ? -1.35 : curtainPivot.rotation.y) : 0;
  }

  // ==================================================== 1F : BATHROOM (화장실)
  const mirrors = [];
  let mirrorGazeSprite = null;
  {
    const g = new THREE.Group(); root.add(g);
    box(g, 0.65, 0.08, 4.2, simpleMat(0x9fa6a2, 0.3, { metal: 0.2 }), 7.48, 0.84, 5.1);
    box(g, 0.6, 0.8, 4.1, simpleMat(0x3a4440, 0.7), 7.46, 0.42, 5.1);
    for (let i = 0; i < 3; i++) {
      const z = 3.8 + i * 1.3;
      sph(g, 0.24, simpleMat(0x151a18, 0.2, { metal: 0.3 }), 7.5, 0.86, z, 0.9, 0.28, 1.05, 18, 10);
      cyl(g, 0.016, 0.016, 0.2, simpleMat(0xa0a6a4, 0.25, { metal: 0.85 }), 7.25, 1.0, z, 8, 0, 0, -0.5);
      const mirMat = new THREE.MeshStandardMaterial({ map: T.mirror(), emissiveMap: T.mirror(), emissive: 0x8fa8b8, emissiveIntensity: 0.72, roughness: 0.15, metalness: 0.15 });
      const mir = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.05), mirMat);
      mir.position.set(7.172, 1.65, z); mir.rotation.y = Math.PI / 2; g.add(mir); mirrors.push(mir);
      tag(mir, 'special:mirror');
      tag(box(g, 0.03, 1.15, 1.0, simpleMat(0x2a302e, 0.6), 7.15, 1.65, z), 'special:mirror');
      // dried handprint on the mirror
      if (i === 1) { const hp = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.36), new THREE.MeshBasicMaterial({ map: T.blood(), transparent: true, opacity: 0.55, depthWrite: false })); hp.position.set(7.16, 1.55, z + 0.12); hp.rotation.y = Math.PI / 2; g.add(hp); }
    }
    // pale gaze glow (appears when the mirror ghost stands behind the player's reflection)
    mirrorGazeSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowSpriteTexture('190,220,235'), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    mirrorGazeSprite.position.set(7.24, 1.6, 5.2); mirrorGazeSprite.scale.set(0.85, 0.85, 1); g.add(mirrorGazeSprite);
    // stalls
    const partMat = simpleMat(0x2e3e38, 0.75);
    for (const z of [3.2, 4.25, 5.3, 6.35, 7.4]) tag(box(g, 0.85, 2.05, 0.05, partMat, 12.42, 1.025, z), 'hide:hide_stall');
    for (let i = 0; i < 4; i++) {
      const zc = 3.725 + i * 1.05; const open = i === 2;
      const dg = new THREE.Group(); dg.position.set(12.0, 0, zc - 0.5); g.add(dg); dg.rotation.y = open ? -1.15 : -0.04 + (rng() - 0.5) * 0.06;
      box(dg, 0.04, 1.95, 0.95, simpleMat(0x2a3832, 0.75), 0.02, 1.05, 0.5);
      tag(dg, 'hide:hide_stall');
      const t = new THREE.Group(); t.position.set(-0.32, 0, 0.5); dg.add(t);
      cyl(t, 0.19, 0.16, 0.4, simpleMat(0xbfc4be, 0.35), 0, 0.2, 0, 14);
      box(t, 0.4, 0.42, 0.18, simpleMat(0xbfc4be, 0.35), 0, 0.55, 0.22);
    }
    // mop bucket
    cyl(g, 0.24, 0.2, 0.36, simpleMat(0x8a8a2a, 0.6), 12.5, 0.18, 7.65, 14);
    cyl(g, 0.018, 0.018, 1.2, simpleMat(0x6a5038, 0.8), 12.5, 0.75, 7.65, 6, 0, 0, 0.12);
    const puddle = new THREE.MeshStandardMaterial({ color: 0x0c1418, roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.8 });
    for (let i = 0; i < 5; i++) plane(g, 0.9 + rng() * 0.6, 0.7 + rng() * 0.5, puddle, 8.4 + rng() * 2.6, 0.012, 3.4 + rng() * 3.8, rng() * 3, -Math.PI / 2);
    const bloodMat = new THREE.MeshBasicMaterial({ map: T.blood(), transparent: true, opacity: 0.8, depthWrite: false });
    plane(g, 1.4, 1.4, bloodMat, 12.2, 0.015, 6.9, 0, -Math.PI / 2);
    box(g, 0.12, 0.3, 0.25, simpleMat(0x9a9f9c, 0.4, { metal: 0.5 }), 7.7, 1.4, 4.45);
    box(g, 0.18, 0.28, 0.32, simpleMat(0x8a8f8c, 0.4, { metal: 0.5 }), 10.0, 1.5, 7.88);
  }

  // ==================================================== 2F : CORRIDOR (2층 복도)
  const roomNumPlanes = [];
  {
    const g = new THREE.Group(); root.add(g);
    const lockerMaps = T.locker();
    const lockerMat = new THREE.MeshStandardMaterial({ map: lockerMaps.map, bumpMap: lockerMaps.bumpMap, bumpScale: 0.35, roughnessMap: lockerMaps.roughnessMap, roughness: 1, metalness: 0.55, emissive: new THREE.Color(0x04080a), emissiveIntensity: 1 });
    for (const b of [{ x1: 64.0, x2: 66.2, n: 3, start: 21 }, { x1: 77.6, x2: 80.2, n: 3, start: 26 }, { x1: 93.4, x2: 96.0, n: 3, start: 31 }]) {
      const w = (b.x2 - b.x1) / b.n;
      for (let i = 0; i < b.n; i++) { const cx = b.x1 + w * (i + 0.5); const m = new THREE.Mesh(new THREE.BoxGeometry(w - 0.03, 1.9, 0.45), lockerMat); m.position.set(cx, 0.95, -1.7); g.add(m); if (b.start === 21) tag(m, 'hide:hide_locker_2f'); }
    }
    // bench
    box(g, 2.2, 0.06, 0.5, M.wood(), 81.9, 0.46, 1.55);
    for (const sx of [81.1, 82.7]) box(g, 0.06, 0.44, 0.44, M.metal([60, 64, 66], 0.5, 22), sx, 0.22, 1.55);
    // three classroom doors 201 / 202 / 203 on north wall (decor; plates may change)
    const numTex = (num) => makeCreepySign(String(num), { w: 384, h: 192, fontPx: 130, seed: 200 + num, bg: '#161c19', fg: '#d8cfae' });
    for (let i = 0; i < 3; i++) {
      const x = 69.6 + i * 2.3; // 69.6, 71.9? keep clear of science door at 72 -> shift to 67.6..? use x 67.8, 70.1, 74.9
      void x;
    }
    for (const [x, num] of [[67.6, 201], [76.2, 202], [85.8, 203]]) {
      box(g, 1.1, 2.3, 0.08, M.woodDark(), x, 1.17, -1.88);
      const pm = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.5), new THREE.MeshBasicMaterial({ map: numTex(num), transparent: true, toneMapped: false }));
      pm.position.set(x, 2.62, -1.72); g.add(pm); roomNumPlanes.push({ mesh: pm, num });
      sph(g, 0.03, simpleMat(0x9a9f9c, 0.35, { metal: 0.8 }), x + 0.4, 1.05, -1.82);
    }
    plane(g, 2.6, 1.5, new THREE.MeshStandardMaterial({ map: T.bulletin(), roughness: 0.9, emissive: 0x14100a, emissiveIntensity: 0.8 }), 70.0, 1.65, 1.83, Math.PI);
    plane(g, 2.6, 1.5, new THREE.MeshStandardMaterial({ map: T.bulletin(), roughness: 0.9, emissive: 0x14100a, emissiveIntensity: 0.8 }), 86.5, 1.65, 1.83, Math.PI);
    // stair portals: down at 62.0, up at 97.8
    for (const [px, label, seed] of [[62.0, '1층 계단', 71], [97.8, '3층 계단', 73]]) {
      const portalG = new THREE.Group(); g.add(portalG);
      for (let i = 0; i < 4; i++) box(portalG, 0.9, 0.14, 0.3, simpleMat(0x3a3f40, 0.9), px, 0.07 + i * 0.14, 0.8 - i * 0.26);
      box(portalG, 0.06, 0.95, 0.06, M.metal([70, 74, 74], 0.7, 37), px - 0.5, 0.48, 0.85); box(portalG, 0.06, 0.95, 0.06, M.metal([70, 74, 74], 0.7, 38), px + 0.5, 0.48, 0.85);
      tag(portalG, px === 62.0 ? 'stairs:s_2f_1f_down' : 'stairs:s_2f_3f_up');
      signPlane(g, label, px, 2.25, -1.95, 0, 1.15, 0.32, { seed, fontPx: 120 });
    }
    // wet footprints / blood trail on 2F corridor
    const bloodMat = new THREE.MeshBasicMaterial({ map: T.blood(), transparent: true, opacity: 0.6, depthWrite: false });
    for (let i = 0; i < 4; i++) plane(g, 1.0, 0.8, bloodMat, 64.5 + i * 1.2, 0.012, -0.8 + (i % 2) * 0.5, rng() * 3, -Math.PI / 2);
  }
  function setCorridorAnomaly(on) {
    for (const rp of roomNumPlanes) {
      const num = on ? (rp.num === 202 ? 201 : rp.num) : rp.num;
      rp.mesh.material.map = makeCreepySign(String(num), { w: 384, h: 192, fontPx: 130, seed: 200 + rp.num, bg: on && rp.num === 202 ? '#221614' : '#161c19', fg: on && rp.num === 202 ? '#d8a09a' : '#d8cfae' });
      rp.mesh.material.needsUpdate = true;
    }
  }

  // ==================================================== 2F : SCIENCE (과학실)
  {
    const g = new THREE.Group(); root.add(g);
    const metal = M.metal([70, 78, 80], 0.45, 41);
    const benchTop = simpleMat(0x2a2f30, 0.35, { metal: 0.1 });
    function bench(x1, z1, x2, z2) {
      const cx = (x1 + x2) / 2, cz = (z1 + z2) / 2, w = x2 - x1, d = z2 - z1;
      box(g, w, 0.07, d, benchTop, cx, 0.86, cz); box(g, w - 0.12, 0.78, d - 0.1, metal, cx, 0.43, cz);
      for (let i = 0; i < 5; i++) {
        const px = cx + (rng() - 0.5) * (w - 0.6), pz = cz + (rng() - 0.5) * (d - 0.3);
        cyl(g, 0.045, 0.045, 0.14, M.glass(0x9fd6e6, 0.4), px, 0.965, pz, 12);
      }
    }
    bench(69.5, -6.5, 71.5, -5.8); bench(73.5, -6.5, 75.5, -5.8);
    // demo table [72.4,-8.9..74.4,-8.2] with skeleton-ish bust & recorder drawer
    box(g, 2.0, 0.08, 0.7, benchTop, 73.4, 0.88, -8.55);
    box(g, 1.8, 0.84, 0.6, metal, 73.4, 0.44, -8.55);
    box(g, 0.5, 0.24, 0.36, simpleMat(0x3a4042, 0.5, { metal: 0.5 }), 73.5, 0.76, -8.45); // hidden drawer (slides out on solve)
    const sk = new THREE.Group(); sk.position.set(73.4, 0.92, -8.6); g.add(sk);
    const bone = simpleMat(0xcfc9b4, 0.65, { emissive: 0x14130e, ei: 0.9 });
    cyl(sk, 0.018, 0.018, 0.95, metal, 0, 0.5, 0, 8);
    sph(sk, 0.1, bone, 0, 0.86, 0, 1.15, 0.55, 0.65);
    for (let i = 0; i < 5; i++) { const rib = new THREE.Mesh(new THREE.TorusGeometry(0.115 - i * 0.008, 0.011, 6, 20, Math.PI * 1.25), bone); rib.rotation.x = Math.PI / 2; rib.rotation.z = Math.PI * 0.875; rib.position.set(0, 0.98 + i * 0.045, -0.01); rib.scale.set(1, 0.72, 1); sk.add(rib); }
    cyl(sk, 0.02, 0.02, 0.1, bone, 0, 1.34, 0, 8);
    sph(sk, 0.105, bone, 0, 1.5, 0.01, 0.9, 1.05, 1.0, 24, 18);
    sph(sk, 0.075, bone, 0, 1.43, 0.055, 0.85, 0.6, 0.8);
    for (const s of [-1, 1]) sph(sk, 0.026, simpleMat(0x080808, 0.95), s * 0.036, 1.51, 0.1, 1, 1.15, 0.4);
    // 3 specimen tubes along north wall (tube ghost stations)
    for (const [tx, tint] of [[67.4, 0x8fd8c0], [70.2, 0xb0e0d0], [76.0, 0x8fd8c0]]) {
      cyl(g, 0.36, 0.4, 0.24, metal, tx, 0.12, -8.7, 18);
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 2.0, 20, 1, true), new THREE.MeshStandardMaterial({ color: tint, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.22, side: THREE.DoubleSide, emissive: new THREE.Color(0x184044), emissiveIntensity: 0.5 }));
      tube.position.set(tx, 1.24, -8.7); g.add(tube);
      cyl(g, 0.36, 0.36, 0.12, metal, tx, 2.3, -8.7, 18);
      cyl(g, 0.3, 0.3, 0.9, new THREE.MeshStandardMaterial({ color: 0x2a6a5a, transparent: true, opacity: 0.28, roughness: 0.1 }), tx, 0.7, -8.7, 18);
      const lt = new THREE.PointLight(0x5fe0c8, 17, 5, 2); lt.position.set(tx, 1.3, -8.2); g.add(lt);
    }
    // light & shadow apparatus on west wall: 3 glass mirror plates (해/달/별)
    const syms = [['sun', '해', -6.6, 131], ['moon', '달', -5.2, 133], ['star', '별', -3.8, 135]];
    for (const [sym, label, z, seed] of syms) {
      tag(box(g, 0.08, 1.15, 0.95, M.woodDark(), 66.24, 1.5, z), `puzzle:p3_${sym}`);
      const p = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 1.0), new THREE.MeshBasicMaterial({ map: makeSymbolTexture(sym, label, seed), toneMapped: false }));
      p.position.set(66.3, 1.5, z); p.rotation.y = Math.PI / 2; g.add(p); tag(p, `puzzle:p3_${sym}`);
      // little spotlight rail below each plate
      box(g, 0.24, 0.06, 0.5, metal, 66.5, 0.9, z);
    }
    // poster with the sun→moon→star picture (science_poster anchor [76.7,-5.4])
    const postTex = makePaperNote({ w: 520, h: 680, title: '빛과 그림자', seed: 111, fontScale: 0.062, bg: '#cfc7ae', lines: ['해가 지면 달이 뜨고,', '달이 지면 별이 빛난다.', '해 → 달 → 별'], stamp: '순서' });
    tag(plane(g, 0.95, 1.25, new THREE.MeshStandardMaterial({ map: postTex, roughness: 0.9, emissive: 0x18160f, emissiveIntensity: 0.78 }), 76.78, 1.65, -5.4, -Math.PI / 2), 'special:science_poster');
    // specimen shelf on west wall north
    box(g, 0.7, 2.0, 2.0, M.woodDark(), 66.5, 1.0, -8.7);
    for (let r = 0; r < 3; r++) { box(g, 0.64, 0.03, 1.9, M.wood(), 66.5, 0.5 + r * 0.5, -8.7); for (let c = 0; c < 3; c++) { cyl(g, 0.075, 0.075, 0.24, M.glass(0x8fd8c0, 0.32), 66.5, 0.64 + r * 0.5, -9.3 + c * 0.6, 12); sph(g, 0.04, simpleMat(rng() < 0.5 ? 0x4a2a2c : 0x3a4a2a, 0.6), 66.5, 0.64 + r * 0.5, -9.3 + c * 0.6, 1, 1.2, 0.8); } }
    signPlane(g, '과학실', 71.5, 2.9, -9.82 + 0.17, 0, 1.2, 0.36, { seed: 113, fontPx: 130 });
  }

  // ==================================================== 2F : LIBRARY (도서관)
  let lowBookMesh = null;
  {
    const g = new THREE.Group(); root.add(g);
    const shelfMat = M.woodDark();
    function bookshelf(x1, x2, z1, z2, shelves, h, label, keys = []) {
      const sg = new THREE.Group(); g.add(sg);
      const cx = (x1 + x2) / 2, cz = (z1 + z2) / 2, w = x2 - x1, d = z2 - z1;
      box(sg, w, h, d, shelfMat, cx, h / 2, cz);
      for (let r = 0; r < shelves; r++) {
        const y = 0.28 + r * (h - 0.4) / shelves;
        box(sg, w - 0.12, 0.03, d + 0.04, M.wood(), cx, y, cz + 0.02);
        for (let c = 0; c < Math.floor(w / 0.16); c++) {
          if (rng() < 0.12) continue;
          const col = [0x2a3a4a, 0x4a2a2a, 0x2a4a3a, 0x4a4a2a, 0x3a2a4a][Math.floor(rng() * 5)];
          box(sg, 0.1 + rng() * 0.04, 0.26 + rng() * 0.1, 0.22, simpleMat(col, 0.85), x1 + 0.14 + c * 0.16, y + 0.17, cz + 0.03, 0, 0, rng() < 0.15 ? 0.16 : 0);
        }
      }
      const tagTex = makeCreepySign(label, { w: 512, h: 140, fontPx: 92, seed: 150 + label.length, bg: '#1a1612' });
      const tm = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(w * 0.8, 1.5), 0.3), new THREE.MeshBasicMaterial({ map: tagTex, transparent: true, toneMapped: false }));
      tm.position.set(cx, h + 0.22, z2 + 0.06); sg.add(tm);
      // top shelf label (5단 / 3단 / 1단)
      const st = makeCreepySign(`${shelves}단`, { w: 256, h: 128, fontPx: 76, seed: 160 + shelves, bg: '#161a18' });
      const sm = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.25), new THREE.MeshBasicMaterial({ map: st, transparent: true, toneMapped: false }));
      sm.position.set(cx, h * 0.55, z2 + 0.06); sg.add(sm);
      if (keys.length) tag(sg, ...keys);
      return sg;
    }
    bookshelf(82.6, 85.4, -9.85, -9.2, 5, 2.9, '높은 책장', ['puzzle:p4_high']);
    bookshelf(89.6, 92.4, -9.85, -9.2, 3, 2.0, '중간 책장', ['puzzle:p4_mid']);
    const lowShelf = bookshelf(82.6, 85.6, -5.4, -4.8, 1, 0.85, '낮은 책장', ['puzzle:p4_low', 'special:library_plaque']);
    // '시각' book on the low shelf
    const bookMat = new THREE.MeshStandardMaterial({ map: makeBookSpine('시각', '#4a3a2a'), roughness: 0.8, emissive: 0x1a1610, emissiveIntensity: 0.9 });
    lowBookMesh = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.34, 0.26), bookMat);
    lowBookMesh.position.set(84.1, 0.55, -4.88); lowShelf.add(lowBookMesh);
    // shelf nook used as the library hiding spot (hide:hide_shelf) — a small end-shelf jutting south from the low shelf
    {
      const hideShelf = new THREE.Group(); g.add(hideShelf);
      box(hideShelf, 0.23, 1.05, 1.2, shelfMat, 85.865, 0.525, -6.0);
      for (let r = 0; r < 2; r++) { box(hideShelf, 0.27, 0.03, 1.16, M.wood(), 85.865, 0.32 + r * 0.42, -6.0); for (let c = 0; c < 6; c++) box(hideShelf, 0.16, 0.26, 0.12, simpleMat([0x2a3a4a, 0x4a2a2a, 0x2a4a3a][(r + c) % 3], 0.85), 85.865, 0.48 + r * 0.42, -6.5 + c * 0.2, 0, 0, 0.08); }
      box(hideShelf, 0.27, 0.05, 1.16, M.woodDark(), 85.865, 0.02, -6.0);
      tag(hideShelf, 'hide:hide_shelf');
    }
    // reading table + librarian desk
    box(g, 2.2, 0.07, 0.8, M.wood(), 89.3, 0.78, -7.2); for (const sx of [88.4, 90.2]) for (const sz of [-7.5, -6.9]) cyl(g, 0.03, 0.03, 0.76, M.woodDark(), sx, 0.38, sz, 8);
    box(g, 1.8, 0.07, 0.8, M.wood(), 90.5, 0.8, -4.2); box(g, 1.6, 0.72, 0.66, M.woodDark(), 90.5, 0.4, -4.2);
    cyl(g, 0.045, 0.04, 0.1, simpleMat(0x2a3a2a, 0.4, { metal: 0.2 }), 90.5, 0.9, -4.3, 12);
    // desk lamp
    cyl(g, 0.04, 0.05, 0.02, simpleMat(0x2a2e30, 0.4, { metal: 0.6 }), 89.8, 0.85, -4.2, 10);
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.15, 12, 1, true), simpleMat(0x3a4a40, 0.5, { metal: 0.3 })); shade.position.set(89.8, 1.12, -4.2); shade.rotation.z = 0.4; g.add(shade);
    const lt = new THREE.PointLight(0xffe0a0, 19, 5.5, 2); lt.position.set(89.8, 1.05, -4.2); g.add(lt);
    signPlane(g, '도서관', 87.5, 2.9, -9.82 + 0.17, 0, 1.2, 0.36, { seed: 171, fontPx: 130 });
    signPlane(g, '정숙', 87.5, 2.3, -9.82 + 0.17, 0, 0.8, 0.28, { seed: 173, fontPx: 110 });
    // scattered books & paper on floor
    for (let i = 0; i < 8; i++) box(g, 0.24, 0.05, 0.3, simpleMat([0x2a3a4a, 0x4a2a2a, 0x2a4a3a][i % 3], 0.85), 83.5 + rng() * 8, 0.03, -8.4 + rng() * 5.6, rng() * 3);
  }

  // ==================================================== 3F : STAIR HALL (3층 계단)
  const stairShadows = [];
  {
    const g = new THREE.Group(); root.add(g);
    // stairwell steps at west end (portal down at 157,0 is at east?? Wait: s_3f_2f_down pos [157,0] — that's mid corridor. Let's place stairs visually at x=157 near south wall.)
    for (let i = 0; i < 7; i++) box(g, 0.36, 0.16, 1.6, simpleMat(0x34393a, 0.9), 144.5 + i * 0.4, 0.08 + i * 0.16, -1.1);
    box(g, 0.06, 1.0, 3.3, M.metal([70, 74, 74], 0.7, 39), 145.0, 0.6, -1.1);
    // down portal decor near 157,0: stairs going down
    const downG = new THREE.Group(); g.add(downG);
    for (let i = 0; i < 4; i++) box(downG, 0.9, 0.14, 0.3, simpleMat(0x3a3f40, 0.9), 157.0, -0.02 - i * 0.1, 0.7 + i * 0.26);
    box(downG, 0.06, 0.95, 0.06, M.metal([70, 74, 74], 0.7, 40), 156.5, 0.48, 0.85); box(downG, 0.06, 0.95, 0.06, M.metal([70, 74, 74], 0.7, 41), 157.5, 0.48, 0.85);
    tag(downG, 'stairs:s_3f_2f_down');
    signPlane(g, '2층 계단', 157.0, 2.25, -1.95, 0, 1.15, 0.32, { seed: 181, fontPx: 120 });
    // lockers & bench
    const lockerMaps = T.locker();
    const lockerMat = new THREE.MeshStandardMaterial({ map: lockerMaps.map, bumpMap: lockerMaps.bumpMap, bumpScale: 0.35, roughnessMap: lockerMaps.roughnessMap, roughness: 1, metalness: 0.55, emissive: new THREE.Color(0x04080a), emissiveIntensity: 1 });
    for (const b of [{ x1: 164.0, x2: 166.0, n: 3, start: 41 }, { x1: 174.0, x2: 177.0, n: 4, start: 46 }]) {
      const w = (b.x2 - b.x1) / b.n;
      for (let i = 0; i < b.n; i++) { const cx = b.x1 + w * (i + 0.5); const m = new THREE.Mesh(new THREE.BoxGeometry(w - 0.03, 1.9, 0.45), lockerMat); m.position.set(cx, 0.95, -1.7); g.add(m); if (b.start === 46) tag(m, 'hide:hide_locker_3f'); }
    }
    box(g, 1.8, 0.06, 0.5, M.wood(), 161.3, 0.46, 1.55);
    for (const sx of [160.6, 162.0]) box(g, 0.06, 0.44, 0.44, M.metal([60, 64, 66], 0.5, 23), sx, 0.22, 1.55);
    // dark silhouettes on the stairs (revealed one by one as you turn around)
    const shMat = new THREE.MeshBasicMaterial({ color: 0x020304, transparent: true, opacity: 0.82, depthWrite: false });
    for (let i = 0; i < 5; i++) {
      const sh = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.95), shMat);
      sh.position.set(145.2 + i * 0.42, 0.85 + i * 0.16, -0.9); sh.visible = false; g.add(sh);
      const head = new THREE.Mesh(new THREE.CircleGeometry(0.13, 16), shMat);
      head.position.set(145.2 + i * 0.42, 1.5 + i * 0.16, -0.9); head.visible = false; g.add(head);
      stairShadows.push({ body: sh, head });
    }
    // hanging cobwebs / wet ceiling stains (decals)
    const stainMat = new THREE.MeshBasicMaterial({ map: T.blood(), transparent: true, opacity: 0.35, depthWrite: false });
    plane(g, 3.2, 2.0, stainMat, 150.0, 2.9, 0.0, 0, Math.PI / 2);
    plane(g, 2.6, 1.6, stainMat, 170.5, 2.6, 0.0, 0, Math.PI / 2);
  }
  function setStairShadows(n) {
    stairShadows.forEach((s, i) => { s.body.visible = i < n; s.head.visible = i < n; });
  }

  // ==================================================== 3F : MUSIC (음악실)
  {
    const g = new THREE.Group(); root.add(g);
    // piano [155.6..158.8, -8.8..-7.0]
    const pianoG = new THREE.Group(); g.add(pianoG);
    const pianoMat = simpleMat(0x121316, 0.35, { metal: 0.15 });
    box(pianoG, 3.2, 1.05, 1.5, pianoMat, 157.2, 0.55, -8.05);
    box(pianoG, 3.2, 0.36, 0.7, pianoMat, 157.2, 1.24, -8.45);
    box(pianoG, 3.0, 0.05, 0.24, simpleMat(0xd8d4c8, 0.4), 157.2, 0.95, -7.32);
    for (let i = 0; i < 20; i++) box(pianoG, 0.085, 0.03, 0.1, simpleMat(0x0a0a0c, 0.4), 155.95 + i * 0.132, 0.985, -7.38);
    // bench
    box(pianoG, 1.3, 0.08, 0.42, pianoMat, 157.2, 0.5, -6.55);
    for (const sx of [156.7, 157.7]) box(pianoG, 0.08, 0.48, 0.36, pianoMat, sx, 0.25, -6.55);
    tag(pianoG, 'puzzle:p5_piano');
    // sheet music stand
    plane(g, 0.7, 0.46, new THREE.MeshStandardMaterial({ map: makePaperNote({ w: 420, h: 300, title: '오늘의 연주', seed: 191, fontScale: 0.075, bg: '#ddd6c2', lines: ['피아노 → 종 → 오르골', '(순서를 틀리면 처음부터)'] }), roughness: 0.9, emissive: 0x1a1810, emissiveIntensity: 0.8, side: THREE.DoubleSide }), 157.2, 1.33, -7.72, 0, -0.3);
    // bell stand [149.2..150.4, -9.0..-8.2] at anchor 149.8,-8.6
    const bellG = new THREE.Group(); g.add(bellG);
    box(bellG, 0.9, 0.08, 0.6, M.woodDark(), 149.8, 0.82, -8.6);
    cyl(bellG, 0.05, 0.06, 0.8, M.metal([80, 76, 60], 0.5, 91), 149.8, 0.4, -8.6, 12);
    const bellMat = simpleMat(0xb8963a, 0.3, { metal: 0.75, emissive: 0x201a06, ei: 0.8 });
    const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 0.34, 20, 1, true), bellMat); bell.position.set(149.8, 1.12, -8.6); bellG.add(bell);
    sph(bellG, 0.045, bellMat, 149.8, 1.32, -8.6); cyl(bellG, 0.018, 0.018, 0.2, M.woodDark(), 149.8, 1.4, -8.6, 8);
    tag(bellG, 'puzzle:p5_bell');
    // music box table [149.4..150.8, -4.4..-3.4] anchor 150.1,-3.9
    const boxG = new THREE.Group(); g.add(boxG);
    box(boxG, 1.4, 0.07, 1.0, M.wood(), 150.1, 0.78, -3.9);
    for (const sx of [149.5, 150.7]) for (const sz of [-4.25, -3.55]) cyl(boxG, 0.025, 0.025, 0.76, M.woodDark(), sx, 0.38, sz, 8);
    box(boxG, 0.42, 0.24, 0.3, M.woodDark(), 150.1, 0.94, -3.9, 0.2);
    box(boxG, 0.3, 0.05, 0.22, simpleMat(0xb03030, 0.6, { emissive: 0x1c0606, ei: 0.7 }), 150.1, 1.07, -3.88, 0.2);
    cyl(boxG, 0.025, 0.018, 0.08, simpleMat(0xb8963a, 0.3, { metal: 0.7 }), 149.86, 0.98, -3.78, 10, 0, 0, Math.PI / 2);
    tag(boxG, 'puzzle:p5_musicbox');
    // chairs rows & music stands
    for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) {
      const cx = 152.1 + c * 1.0, cz = -6.1 - r * 1.4;
      if (r === 0 && c < 2) continue; // mus_chairs obstacle region [152.0..154.0, -6.4..-5.8]
      box(g, 0.42, 0.045, 0.4, M.wood(), cx, 0.44, cz); box(g, 0.42, 0.42, 0.04, M.wood(), cx, 0.66, cz + 0.2);
      for (const sx of [-0.17, 0.17]) for (const sz of [-0.16, 0.16]) cyl(g, 0.014, 0.014, 0.44, M.metal([60, 62, 64], 0.4, 92), cx + sx, 0.22, cz + sz, 6);
    }
    // wall framed composers (dark portraits) & blackboard with the sequence
    const sheetTex = makePaperNote({ w: 640, h: 440, title: '악보판', seed: 193, fontScale: 0.08, bg: '#1a2420', ink: '#d8d4c0', lines: ['♪ 피아노', '♪ 종', '♪ 오르골', '이 순서대로 울리면 문이 열린다.'], stamp: '연주' });
    plane(g, 1.7, 1.15, new THREE.MeshStandardMaterial({ map: sheetTex, roughness: 0.9, emissive: 0x141812, emissiveIntensity: 0.8 }), 152.6, 1.7, -9.76);
    tag(g.children[g.children.length - 1], 'special:music_sheet');
    signPlane(g, '음악실', 154.0, 2.9, -9.82 + 0.17, 0, 1.2, 0.36, { seed: 195, fontPx: 130 });
    for (const [px, seed] of [[150.2, 1101], [153.2, 1102], [158.2, 1103]]) plane(g, 0.8, 1.0, new THREE.MeshStandardMaterial({ map: T.painting(seed, 2), roughness: 0.9, emissive: 0x0c1014, emissiveIntensity: 0.75 }), px, 1.9, -9.78);
  }

  // ==================================================== 3F : BROADCAST (방송실)
  const onAirLights = [];
  let tvScreen = null;
  let tvGlow = null;
  {
    const g = new THREE.Group(); root.add(g);
    const consoleG = new THREE.Group(); g.add(consoleG);
    const desktop = simpleMat(0x22282c, 0.6);
    box(consoleG, 4.6, 0.08, 2.45, desktop, 168.1, 0.82, -8.62);
    box(consoleG, 4.3, 0.76, 2.2, M.metal([56, 62, 66], 0.5, 101), 168.1, 0.42, -8.62);
    // monitors & mixer & mic
    for (const [mx, mz, ry] of [[166.6, -8.9, 0.2], [168.2, -8.95, 0], [169.8, -8.9, -0.2]]) {
      box(consoleG, 0.72, 0.46, 0.06, simpleMat(0x12161a, 0.4), mx, 1.22, mz); box(consoleG, 0.1, 0.16, 0.08, simpleMat(0x12161a, 0.5), mx, 0.94, mz - 0.05);
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.36), new THREE.MeshStandardMaterial({ color: 0x0a1a20, emissive: new THREE.Color(0x3fa8c8), emissiveIntensity: 0.9, roughness: 0.3 }));
      scr.position.set(mx, 1.22, mz + 0.035); scr.rotation.y = ry; consoleG.add(scr);
      if (mx === 168.2) tvScreen = scr;
    }
    box(consoleG, 1.3, 0.08, 0.5, simpleMat(0x1c2226, 0.6), 167.6, 0.9, -7.7);
    for (let i = 0; i < 8; i++) box(consoleG, 0.03, 0.03, 0.16, simpleMat(0x9aa4a8, 0.4, { metal: 0.6 }), 167.05 + i * 0.16, 0.97, -7.7);
    // microphone
    cyl(consoleG, 0.06, 0.07, 0.03, simpleMat(0x1a1e20, 0.5), 168.3, 0.88, -7.85, 12);
    cyl(consoleG, 0.012, 0.012, 0.34, M.metal([100, 104, 104], 0.3, 103), 168.3, 1.06, -7.85, 8);
    sph(consoleG, 0.05, simpleMat(0x22282a, 0.6), 168.3, 1.26, -7.78, 1, 1.2, 1);
    tag(consoleG, 'special:broadcast_console');
    // console-on-air sign (red)
    const onAirMat = new THREE.MeshBasicMaterial({ map: makeCreepySign('ON AIR', { w: 512, h: 160, fontPx: 110, bg: '#2a0c0c', fg: '#ff6a5a', seed: 211 }), toneMapped: false });
    const oa = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.34), onAirMat); oa.position.set(167.0, 2.35, -9.74); g.add(oa);
    const oaLight = new THREE.PointLight(0xff4030, 20, 6.5, 2); oaLight.position.set(167.0, 2.2, -9.2); g.add(oaLight); onAirLights.push(oaLight);
    // booth glass behind console + announcer spot at [168.6,-9.1]
    box(g, 0.06, 2.2, 1.5, M.glass(0x9fd6e6, 0.16), 165.0, 1.1, -8.9);
    box(g, 0.1, 2.3, 1.6, M.metal([62, 68, 70], 0.5, 105), 164.96, 1.15, -8.9);
    // wall speakers
    for (const [sx, sy, sz, ry] of [[162.4, 2.0, -5.2, Math.PI / 2], [171.7, 2.0, -5.2, -Math.PI / 2], [166.4, 2.1, -9.74, 0], [170.2, 2.1, -9.74, 0]]) {
      box(g, 0.55, 0.75, 0.3, simpleMat(0x1c2022, 0.7), sx, sy, sz, ry);
      cyl(g, 0.14, 0.14, 0.06, simpleMat(0x0c0e10, 0.6), sx, sy - 0.1, sz, 16, ry, ry ? 0 : Math.PI / 2);
      cyl(g, 0.07, 0.07, 0.07, simpleMat(0x0c0e10, 0.6), sx, sy + 0.18, sz, 16, ry, ry ? 0 : Math.PI / 2);
    }
    // equipment rack & cables
    box(g, 1.0, 2.0, 2.1, M.metal([50, 56, 60], 0.6, 107), 162.7, 1.0, -8.7);
    for (let i = 0; i < 4; i++) { box(g, 0.7, 0.1, 0.02, simpleMat(0x14181a, 0.5), 163.22, 0.6 + i * 0.36, -9.1 + 0, Math.PI / 2); }
    signPlane(g, '방송실', 167.0, 2.9, -9.82 + 0.17, 0, 1.2, 0.36, { seed: 213, fontPx: 130 });
    plane(g, 1.3, 0.9, new THREE.MeshStandardMaterial({ map: makePaperNote({ w: 480, h: 340, title: '방송 안내', seed: 215, fontScale: 0.07, bg: '#20262a', ink: '#cfd8d0', lines: ['아직 찾지 못한 학생이 있습니다…', '찾으러 오지 마세요.'] }), roughness: 0.9, emissive: 0x10161a, emissiveIntensity: 0.8 }), 163.6, 1.65, -9.76);
  }

  // ==================================================== B1 : BASEMENT (지하 창고·잠긴 방)
  let basementBulb = null;
  const basementDrawings = [];
  {
    const g = new THREE.Group(); root.add(g);
    const rust = M.metal([72, 58, 48], 0.9, 71);
    // crates & shelves & pillars & bench
    for (const [cx, cz] of [[232.8, 2.8], [236.2, 2.8], [232.8, 2.8 - 0]]) { void cx; void cz; }
    box(g, 1.6, 1.0, 1.6, M.woodDark(), 232.8, 0.5, 2.8); box(g, 1.6, 1.0, 1.6, M.woodDark(), 236.2, 0.5, 2.8);
    box(g, 1.0, 0.8, 1.0, M.woodDark(), 232.8, 1.4, 2.8, 0.3);
    box(g, 3.0, 2.0, 0.85, M.metal([54, 58, 58], 0.7, 111), 229.7, 1.0, -6.42);
    for (let i = 0; i < 3; i++) box(g, 2.8, 0.05, 0.9, M.woodDark(), 229.7, 0.55 + i * 0.55, -6.4);
    box(g, 1.8, 0.08, 1.0, M.woodDark(), 230.9, 0.86, -4.7); for (const sx of [230.1, 231.7]) for (const sz of [-5.1, -4.3]) cyl(g, 0.04, 0.04, 0.84, M.woodDark(), sx, 0.42, sz, 6);
    box(g, 0.6, 2.8, 0.6, simpleMat(0x44494a, 0.95), 239.7, 1.4, 1.5);
    box(g, 0.6, 2.8, 0.6, simpleMat(0x44494a, 0.95), 234.5, 1.4, -3.3);
    // pipes & chains along ceiling
    cyl(g, 0.1, 0.1, 20, M.metal([74, 64, 54], 0.8, 113), 240, 2.6, -5.9, 10, 0, 0, Math.PI / 2);
    cyl(g, 0.07, 0.07, 10, M.metal([70, 62, 54], 0.8, 115), 236, 2.62, 3.0, 10, 0, 0, Math.PI / 2);
    for (let i = 0; i < 6; i++) cyl(g, 0.02, 0.02, 1.4 + rng() * 0.6, simpleMat(0x3a3e40, 0.5, { metal: 0.7 }), 231 + i * 2.6, 2.2, -2.2 + (i % 2) * 3.4, 6);
    // puddles & blood
    const puddle = new THREE.MeshStandardMaterial({ color: 0x0a1216, roughness: 0.04, metalness: 0.3, transparent: true, opacity: 0.85 });
    for (let i = 0; i < 6; i++) plane(g, 1.4 + rng(), 1.0 + rng(), puddle, 231 + rng() * 12, 0.012, -5 + rng() * 9, rng() * 3, -Math.PI / 2);
    const bloodMat = new THREE.MeshBasicMaterial({ map: T.blood(), transparent: true, opacity: 0.75, depthWrite: false });
    for (let i = 0; i < 4; i++) plane(g, 1.5 + rng(), 1.0, bloodMat, 237 + i * 1.6, 0.013, -2.6 + (i % 2) * 1.4, rng() * 3, -Math.PI / 2);
    // ---- wall of the child's wax-crayon drawings (every one has the little child's eyes blacked out)
    const wallSpots = [
      // south wall z = 6.83 facing north (-Z)
      { x: 231.2, y: 1.5, z: 6.82, ry: Math.PI, seed: 3011, title: '우리 가족', figures: 3, note: '나만 없어', w: 1.25, h: 1.55 },
      { x: 233.0, y: 1.55, z: 6.82, ry: Math.PI, seed: 3021, title: '학교', figures: 2, note: '오빠랑 나', w: 1.2, h: 1.5 },
      { x: 234.8, y: 1.45, z: 6.82, ry: Math.PI, seed: 3031, title: '손잡기', figures: 2, note: '형 손', w: 1.2, h: 1.5 },
      { x: 236.6, y: 1.55, z: 6.82, ry: Math.PI, seed: 3041, title: '내 방', figures: 1, note: '혼자', w: 1.15, h: 1.45 },
      { x: 238.4, y: 1.45, z: 6.82, ry: Math.PI, seed: 3051, title: '노란 옷', figures: 1, note: '형, 나 여기 있어', w: 1.2, h: 1.5 },
      // west wall x = 228.17 facing east (+X)
      { x: 228.16, y: 1.5, z: 3.9, ry: Math.PI / 2, seed: 3061, title: '창문', figures: 2, note: '밖은 무서워', w: 1.2, h: 1.5 },
      { x: 228.16, y: 1.55, z: 1.9, ry: Math.PI / 2, seed: 3071, title: '엄마 아빠', figures: 2, note: '', w: 1.1, h: 1.4 },
      { x: 228.16, y: 1.45, z: -1.6, ry: Math.PI / 2, seed: 3081, title: '비 오는 날', figures: 1, note: '우산', w: 1.15, h: 1.45 },
      // east wall of the big room x = 251.83 facing west (-X)
      { x: 251.82, y: 1.5, z: 2.4, ry: -Math.PI / 2, seed: 3091, title: '우리 반', figures: 3, note: '어두워', w: 1.2, h: 1.5 },
      { x: 251.82, y: 1.45, z: 0.4, ry: -Math.PI / 2, seed: 3101, title: '장난감', figures: 1, note: '노란 자동차', w: 1.15, h: 1.45 },
      // just outside locked room on inner west wall (x=244.58, z=-4.6) facing west
      { x: 244.58, y: 1.5, z: -4.65, ry: -Math.PI / 2, seed: 3111, title: '형', figures: 2, note: '형은 나를 기억할까?', w: 1.05, h: 1.35 }
    ];
    for (const ws of wallSpots) {
      const tex = makeChildDrawingTex(ws.seed, ws.title, ws.figures, ws.note);
      const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92, emissive: 0x18150f, emissiveIntensity: 0.82, side: THREE.DoubleSide });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(ws.w, ws.h), mat);
      m.position.set(ws.x, ws.y, ws.z); m.rotation.y = ws.ry; m.rotation.z = (rng() - 0.5) * 0.08; g.add(m);
      // small tape strip / pin shadow
      box(g, ws.w * 0.95, 0.018, 0.02, simpleMat(0x141414, 0.8), ws.x, ws.y + ws.h * 0.47, ws.z, ws.ry);
      basementDrawings.push(m); tag(m, 'special:basement_photos');
    }
    // ---- locked room interior: small chair, toy, picture (back side), hanging bulb
    box(g, 0.8, 0.05, 0.8, M.wood(), 247.5, 0.36, -4.5);
    box(g, 0.8, 0.45, 0.05, M.wood(), 247.5, 0.6, -4.86);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(g, 0.035, 0.035, 0.36, M.woodDark(), 247.5 + sx * 0.33, 0.18, -4.5 + sz * 0.33, 6);
    // toy car on floor
    const toyCar = new THREE.Group(); toyCar.position.set(248.5, 0.06, -4.0); toyCar.rotation.y = 0.6; g.add(toyCar);
    box(toyCar, 0.24, 0.1, 0.14, simpleMat(0xd8b226, 0.6, { emissive: 0x2a2204, ei: 0.8 }), 0, 0.08, 0);
    box(toyCar, 0.12, 0.08, 0.12, simpleMat(0xd8b226, 0.6, { emissive: 0x2a2204, ei: 0.8 }), 0, 0.16, 0);
    for (const [wx, wz] of [[-0.07, 0.07], [0.07, 0.07], [-0.07, -0.07], [0.07, -0.07]]) cyl(toyCar, 0.035, 0.035, 0.03, simpleMat(0x111111, 0.8), wx, 0.035, wz, 10, 0, Math.PI / 2);
    // picture leaning against chair: front side is a black-eyed drawing; back side (seen from room) has "형은 나를 기억할까?"
    const backTex = makePaperNote({ w: 460, h: 580, title: '', seed: 321, fontScale: 0.085, bg: '#c9c0a6', lines: ['형은 나를', '기억할까?'], tilt: -0.05 });
    const frame = new THREE.Group(); frame.position.set(249.75, 0.62, -4.5); frame.rotation.y = -Math.PI / 2 - 0.08; g.add(frame);
    box(frame, 0.62, 0.78, 0.035, M.woodDark(), 0, 0, 0);
    const backFace = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.72), new THREE.MeshStandardMaterial({ map: backTex, roughness: 0.9, emissive: 0x18150f, emissiveIntensity: 0.8 }));
    backFace.position.set(0, 0, 0.02); frame.add(backFace);
    const frontFace = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.72), new THREE.MeshStandardMaterial({ map: makeChildDrawingTex(3121, '나', 1, '형...'), roughness: 0.9, emissive: 0x18150f, emissiveIntensity: 0.8 }));
    frontFace.position.set(0, 0, -0.02); frontFace.rotation.y = Math.PI; frame.add(frontFace);
    // hanging bulb in locked room
    const bulbMat = new THREE.MeshStandardMaterial({ color: 0x332e20, emissive: new THREE.Color(0xffc890), emissiveIntensity: 1.6, roughness: 0.4 });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 12), bulbMat); bulb.position.set(247.8, 2.25, -3.5); g.add(bulb);
    cyl(g, 0.006, 0.006, 0.45, simpleMat(0x1a1a1a, 0.8), 247.8, 2.55, -3.5, 6);
    basementBulb = new THREE.MeshStandardMaterial({ color: 0x332e20, emissive: new THREE.Color(0xffc890), emissiveIntensity: 1.6, roughness: 0.4 });
    g.add(new THREE.Mesh(new THREE.SphereGeometry(0.001, 4, 4), basementBulb));
    g.userData.bulbMat = bulbMat;
    // keypad lock panel beside locked room door (on inner room west wall at z=-2.15)
    const lockG = new THREE.Group(); g.add(lockG);
    box(lockG, 0.12, 0.42, 0.32, simpleMat(0x1c2224, 0.5, { metal: 0.4 }), 244.5, 1.25, -2.15);
    plane(lockG, 0.22, 0.1, new THREE.MeshStandardMaterial({ color: 0x0a1418, emissive: 0x5fd6c0, emissiveIntensity: 0.9 }), 244.43, 1.36, -2.15, -Math.PI / 2);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) box(lockG, 0.02, 0.035, 0.05, simpleMat(0x9aa09e, 0.4, { metal: 0.5 }), 244.43, 1.27 - r * 0.055, -2.24 + c * 0.08);
    tag(lockG, 'puzzle:p6_lock');
    signPlane(g, '잠긴 방', 244.58, 2.15, -3.2, Math.PI / 2, 1.0, 0.3, { seed: 331, fontPx: 120, warn: true, bg: '#221614' });
    signPlane(g, '지하 창고', 232.5, 2.5, -6.84 + 0.17, 0, 1.2, 0.36, { seed: 333, fontPx: 130, warn: true, bg: '#1a1414' });
    // stairs back up to 1F at the west wall (interact anchor [230, 0])
    const upG = new THREE.Group(); g.add(upG);
    box(upG, 0.14, 2.3, 1.5, M.metal([62, 68, 70], 0.7, 117), 228.36, 1.15, 0);
    box(upG, 0.2, 0.18, 1.9, M.woodDark(), 228.4, 2.38, 0);
    box(upG, 0.2, 2.42, 0.14, M.woodDark(), 228.4, 1.21, -0.86); box(upG, 0.2, 2.42, 0.14, M.woodDark(), 228.4, 1.21, 0.86);
    for (let i = 0; i < 4; i++) box(upG, 0.5, 0.14, 0.3, simpleMat(0x3a3f40, 0.9), 228.8 + i * 0.26, 0.07 + i * 0.05, 0);
    tag(upG, 'stairs:s_b1_1f_up');
  }

  // ==================================================== CLUE VISUALS (18 items)
  const clueVisuals = {};
  const clueLights = [];
  function makeKeyMesh() {
    const g = new THREE.Group();
    const gold = simpleMat(0xb8a24a, 0.3, { metal: 0.8, emissive: 0x201a04, ei: 0.7 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.011, 8, 16), gold); g.add(ring);
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.13, 0.014), gold); shaft.position.set(0, -0.075, 0); g.add(shaft);
    const t1 = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.016, 0.014), gold); t1.position.set(0.018, -0.122, 0); g.add(t1);
    const t2 = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.016, 0.014), gold); t2.position.set(0.014, -0.092, 0); g.add(t2);
    return g;
  }
  function makePaperMesh(tex, w = 0.34, h = 0.44, tiltX = -0.35, tiltY = 0) {
    const g = new THREE.Group();
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, side: THREE.DoubleSide, emissive: 0x18150f, emissiveIntensity: 0.8 }));
    m.rotation.x = tiltX; m.rotation.y = tiltY; g.add(m); return g;
  }
  function makeToyCarMesh(scale = 1) {
    const g = new THREE.Group();
    const yel = simpleMat(0xd8b226, 0.65, { emissive: 0x2a2204, ei: 0.9 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.09, 0.12), yel); body.position.y = 0.07; g.add(body);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.07, 0.1), yel); cab.position.set(0.01, 0.14, 0); g.add(cab);
    for (const [wx, wz] of [[-0.06, 0.06], [0.06, 0.06], [-0.06, -0.06], [0.06, -0.06]]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.025, 10), simpleMat(0x101012, 0.8)); w.rotation.x = Math.PI / 2; w.position.set(wx, 0.03, wz); g.add(w); }
    g.scale.setScalar(scale); return g;
  }
  function makeSlipperMesh() {
    const g = new THREE.Group();
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.03, 0.16), simpleMat(0xe0dcc8, 0.6)); sole.position.y = 0.016; g.add(sole);
    const upper = new THREE.Mesh(new THREE.SphereGeometry(0.046, 12, 10), simpleMat(0xd0ae2c, 0.75, { emissive: 0x241e04, ei: 0.9 })); upper.scale.set(0.85, 0.75, 1.5); upper.position.set(0, 0.05, -0.01); g.add(upper);
    return g;
  }
  function makeRecorderMesh() {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.07, 0.15), simpleMat(0x2a2e32, 0.5, { metal: 0.3 })); g.add(body);
    const spk = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.02, 14), simpleMat(0x14161a, 0.5)); spk.position.set(-0.05, 0.045, 0); g.add(spk);
    for (const bx of [0.03, 0.07, 0.11]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.02, 0.04), simpleMat(0x9aa09e, 0.4, { metal: 0.5 })); b.position.set(bx, 0.045, 0.03); g.add(b); }
    return g;
  }
  function makeTapeMesh() {
    const g = new THREE.Group();
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.025, 0.1), simpleMat(0x1c1e22, 0.5)); g.add(b);
    for (const cx of [-0.04, 0.04]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.012, 12), simpleMat(0xd8d4c8, 0.5)); r.position.set(cx, 0.02, 0); g.add(r); }
    const lbl = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.06), new THREE.MeshStandardMaterial({ color: 0xd8c878, roughness: 0.8 })); lbl.rotation.x = -Math.PI / 2; lbl.position.set(0, 0.016, 0.03); g.add(lbl);
    return g;
  }
  const glowTexCyan = glowSpriteTexture('140,214,255');
  function addClueVisual(id, mesh, pos, { spriteSize = 0.55, lightTo = null } = {}) {
    mesh.position.set(pos.x, pos.y, pos.z); root.add(mesh);
    tag(mesh, `item:${id}`);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexCyan, color: 0xbfe8ff, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending }));
    sp.position.set(pos.x, pos.y + 0.08, pos.z); sp.scale.set(spriteSize, spriteSize, 1); root.add(sp);
    clueVisuals[id] = { mesh, sprite: sp, baseY: pos.y, taken: false };
    anchors[id] = new THREE.Vector3(pos.x, pos.y + 0.02, pos.z);
    if (lightTo) clueLights.push({ light: lightTo, x: pos.x, z: pos.z });
    return clueVisuals[id];
  }
  {
    const toy = makeToyCarMesh(1.1); addClueVisual('toy', toy, { x: -2.55, y: 0.04, z: 4.2 }, { spriteSize: 0.5 });
    const slipper = makeSlipperMesh(); addClueVisual('slipper', slipper, { x: -3.1, y: 0.12, z: 6.2 }, { spriteSize: 0.45 });
    const signboard = makePaperMesh(makePaperNote({ w: 600, h: 720, title: '피클고등학교 안내도', seed: 401, fontScale: 0.05, bg: '#cfc7ae', lines: ['1층 · 현관 / 교무실 / 보건실 / 화장실', '2층 · 과학실 / 도서관', '3층 · 음악실 / 방송실', '지하 · 창고 (출입금지)', '계단은 열쇠가 있어야 열린다'], stamp: '피클고' }), 1.0, 1.25, 0, 0); addClueVisual('signboard', signboard, { x: 3.55, y: 1.05, z: 7.35 }, { spriteSize: 0.6 });
    addClueVisual('key_classroom', makeKeyMesh(), { x: -3.45, y: 1.12, z: 5.3 }, { spriteSize: 0.45 });
    addClueVisual('key_office', makeKeyMesh(), { x: -15.72, y: 0.72, z: -8.05 }, { spriteSize: 0.45 });
    const recTex = makePaperNote({ w: 460, h: 580, title: '학생 기록부', seed: 407, fontScale: 0.06, bg: '#d8d0b8', lines: ['이 아이는 다른 아이들과', '조금 다르게 세상을 경험한다.', '소리와 촉감으로 세상을 읽는다.', '', '이름: (도려내짐)'], stamp: '도려냄' });
    addClueVisual('student_record', makePaperMesh(recTex, 0.4, 0.5, -Math.PI / 2 + 0.06, 0), { x: -8.9, y: 0.88, z: -8.35 }, { spriteSize: 0.5 });
    addClueVisual('key_infirmary', makeKeyMesh(), { x: -3.32, y: 1.5, z: -8.5 }, { spriteSize: 0.45 });
    const drawTex = makeChildDrawingTex(4101, '우리 셋', 3, '3');
    addClueVisual('child_drawing', makePaperMesh(drawTex, 0.42, 0.53, -Math.PI / 2 + 0.08, 0.2), { x: 4.4, y: 0.09, z: -7.75 }, { spriteSize: 0.55 });
    addClueVisual('key_bathroom', makeKeyMesh(), { x: -0.95, y: 1.38, z: -9.02 }, { spriteSize: 0.45 });
    addClueVisual('key_2f', makeKeyMesh(), { x: 12.25, y: 1.05, z: 6.55 }, { spriteSize: 0.45 });
    const noteTex = makePaperNote({ w: 460, h: 340, seed: 415, fontScale: 0.075, bg: '#d9d1ba', lines: ['불이 꺼지면', '내가 어디 있는지', '알려줄게.'], tilt: -0.04, stamp: '메모' });
    addClueVisual('note_dark', makePaperMesh(noteTex, 0.36, 0.27, -Math.PI / 2 + 0.12, 0.4), { x: 64.8, y: 0.05, z: -0.6 }, { spriteSize: 0.5 });
    addClueVisual('recorder', makeRecorderMesh(), { x: 73.5, y: 0.78, z: -8.42 }, { spriteSize: 0.55 });
    const letterTex = makePaperNote({ w: 520, h: 640, title: '편지', seed: 419, fontScale: 0.058, bg: '#ddd4ba', lines: ['나는 태어날 때부터 앞을', '볼 수 없었지만, 늘 곁에 있던', '형을 가장 좋아했어.', '', '— 1 —'], stamp: '1장' });
    addClueVisual('old_letter', makePaperMesh(letterTex, 0.36, 0.45, -0.5, 0.2), { x: 84.1, y: 0.72, z: -5.0 }, { spriteSize: 0.5 });
    addClueVisual('key_3f', makeKeyMesh(), { x: 90.5, y: 0.9, z: -4.3 }, { spriteSize: 0.45 });
    addClueVisual('tape', makeTapeMesh(), { x: 157.2, y: 0.09, z: -7.55 }, { spriteSize: 0.5 });
    const listTex = makePaperNote({ w: 520, h: 660, title: '학생 명단', seed: 423, fontScale: 0.052, bg: '#d6d8cc', lines: ['1학년 3반 이서윤', '1학년 2반 박도윤', '1학년 1반 김하은', '…', '이서준 (5세)'], stamp: '명단' });
    addClueVisual('student_list', makePaperMesh(listTex, 0.42, 0.52, -Math.PI / 2 + 0.08, 0.2), { x: 168.2, y: 0.9, z: -7.72 }, { spriteSize: 0.55 });
    addClueVisual('key_basement', makeKeyMesh(), { x: 170.0, y: 0.95, z: -7.9 }, { spriteSize: 0.45 });
    const backTex = makePaperNote({ w: 460, h: 580, seed: 427, fontScale: 0.085, bg: '#c9c0a6', lines: ['형은 나를', '기억할까?'] });
    addClueVisual('back_picture', makePaperMesh(backTex, 0.56, 0.7, 0, 0), { x: 249.72, y: 0.62, z: -4.5 }, { spriteSize: 0.65 });
  }

  // ==================================================== STAIRS / PUZZLE / SPECIAL / HIDE ANCHORS
  for (const st of STAIRS) anchors[st.id] = new THREE.Vector3(st.pos[0], 1.05, st.pos[1]);
  const spotY = { p2_lock: 1.3, p6_lock: 1.28, p3_sun: 1.5, p3_moon: 1.5, p3_star: 1.5, p4_high: 1.5, p4_mid: 1.25, p4_low: 0.72, p5_piano: 0.95, p5_bell: 1.08, p5_musicbox: 0.98 };
  const specialY = { blackboard: 1.55, class_notice: 1.7, curtain: 1.35, infirmary_log: 0.92, mirror: 1.55, science_poster: 1.62, library_plaque: 1.0, music_sheet: 1.68, broadcast_console: 1.05, basement_photos: 1.5 };
  for (const sp of PUZZLE_SPOTS) {
    if (sp.kind === 'p1desk') anchors[sp.id] = new THREE.Vector3(sp.pos[0], 0.86, -5.6);
    else if (sp.id === 'p6_lock') anchors[sp.id] = new THREE.Vector3(244.42, 1.28, -2.15);
    else anchors[sp.id] = new THREE.Vector3(sp.pos[0], spotY[sp.id] ?? 1.1, sp.pos[1]);
  }
  for (const sp of SPECIAL_SPOTS) anchors[sp.id] = new THREE.Vector3(sp.pos[0], specialY[sp.id] ?? 1.3, sp.pos[1]);
  anchors.mirror = new THREE.Vector3(7.24, 1.55, 5.2);
  anchors.curtain = new THREE.Vector3(4.3, 1.35, -6.05);
  for (const hs of HIDE_SPOTS) anchors[hs.id] = new THREE.Vector3(hs.pos[0], 1.25, hs.pos[1]);

  // ==================================================== DUST + BEAM
  const dustGeo = new THREE.BufferGeometry();
  const dustCount = 480;
  const dustPos = new Float32Array(dustCount * 3);
  const dustSeed = [];
  const dustZones = [[-20, 20, -1.8, 1.8], [-4, 4, 2.2, 8], [-19.8, -12.2, -9.8, -2.2], [-10.8, -3.2, -9.8, -2.2], [-1.8, 5.8, -9.8, -2.2], [7.2, 12.8, 2.2, 7.8], [59.9, 100, -1.8, 1.8], [66.2, 76.8, -9.8, -2.2], [82.2, 92.8, -9.8, -2.2], [139.9, 180, -1.8, 1.8], [148.2, 159.8, -9.8, -2.2], [162.2, 171.8, -9.8, -2.2], [228.2, 251.8, -6.8, 6.8]];
  for (let i = 0; i < dustCount; i++) {
    const z = dustZones[Math.floor(rng() * dustZones.length)];
    dustPos[i * 3] = z[0] + rng() * (z[1] - z[0]); dustPos[i * 3 + 1] = 0.2 + rng() * 2.6; dustPos[i * 3 + 2] = z[2] + rng() * (z[3] - z[2]);
    dustSeed.push({ ph: rng() * 6.28, sp: 0.02 + rng() * 0.05, y: dustPos[i * 3 + 1] });
  }
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustDot = (() => { const c = makeCanvas(32); const ctx = c.getContext('2d'); const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, 'rgba(200,230,255,0.9)'); g.addColorStop(1, 'rgba(200,230,255,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c); })();
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ map: dustDot, color: 0x9fd8ff, size: 0.022, transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true }));
  dust.frustumCulled = false; root.add(dust);

  const beamAlpha = coneAlphaTexture();
  const beamGeo = new THREE.ConeGeometry(1.9, 7.5, 28, 1, true); beamGeo.translate(0, -3.75, 0); beamGeo.rotateX(Math.PI / 2);
  const beamMesh = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ map: beamAlpha, color: 0x6fd0ff, transparent: true, opacity: 0.18, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  beamMesh.visible = false; beamMesh.frustumCulled = false;

  // ==================================================== DYNAMIC STATE HELPERS
  let basementLit = true;
  function setBlackboardSolved() { if (blackboardMesh) blackboardMesh.material = bbSolvedMat; }
  function setMirrorGaze(v) { if (mirrorGazeSprite) mirrorGazeSprite.material.opacity = v; }
  function setBasementLights(on) {
    basementLit = on;
    for (const f of fixtures) { if (f.zone === 'basement') { f.dead = !on; if (on) { f.on = true; } else { f.light.intensity = 0; f.light.visible = false; f.tubeMat.emissiveIntensity = 0; } } }
    if (basementBulb) basementBulb.emissiveIntensity = on ? 1.6 : 0;
    for (const m of basementDrawings) { m.material.emissiveIntensity = on ? 0.82 : 0.12; }
  }
  function setTvOn(on) { if (tvScreen) tvScreen.material.emissiveIntensity = on ? 1.4 : 0.15; }
  function setOnAir(intensity) { for (const l of onAirLights) l.intensity = intensity * 12; }

  let elapsed = 0;
  function update(dt, t, camPos) {
    elapsed = t;
    const cam = camPos || { x: 0, z: 0 };
    const nearFx = [];
    for (const f of fixtures) {
      const dist = Math.hypot(cam.x - f.g.position.x, cam.z - f.g.position.z);
      const inBasementDark = !basementLit && f.zone === 'basement';
      if (!f.dead && !inBasementDark && dist < 17) nearFx.push([dist, f]);
      else { f.light.visible = false; f.light.intensity = 0; f.tubeMat.emissiveIntensity = (f.dead || inBasementDark) ? 0 : 0.02; }
    }
    nearFx.sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < nearFx.length; i++) {
      const f = nearFx[i][1];
      if (i >= 4) { f.light.visible = false; f.light.intensity = 0; f.tubeMat.emissiveIntensity = 0.14; continue; }
      f.light.visible = true; f.timer -= dt;
      if (f.burst > 0) { f.burst -= dt; const fl = Math.random() < 0.55 ? 1 : 0.18; f.light.intensity = f.baseI * fl; f.tubeMat.emissiveIntensity = 2.4 * fl; }
      else if (f.timer <= 0) {
        f.timer = 0.3 + Math.random() * 1.1; const r = Math.random();
        if (r < 0.05 + f.flicker * 0.08) f.burst = 0.15 + Math.random() * 0.4;
        f.on = !(Math.random() < f.flicker * 0.12); const level = f.on ? 0.85 + Math.random() * 0.2 : 0.14;
        f.light.intensity = f.baseI * level; f.tubeMat.emissiveIntensity = (f.on ? 2.0 + Math.random() * 0.8 : 0.18);
      } else {
        f.light.intensity *= 0.995 + Math.sin(t * 37 + f.seed) * 0.005;
      }
    }
    for (const w of windowLights) w.light.visible = Math.hypot(cam.x - w.x, cam.z - w.z) < 7.5;
    for (const c of clueLights) c.light.visible = Math.hypot(cam.x - c.x, cam.z - c.z) < 5.5;
    for (const id in clueVisuals) {
      const c = clueVisuals[id]; if (c.taken) continue;
      c.sprite.position.y = c.baseY + 0.12 + Math.sin(t * 2.1 + c.baseY * 3) * 0.035;
      c.sprite.material.opacity = 0.5 + Math.sin(t * 3.3 + c.baseY * 2) * 0.2;
    }
    const arr = dustGeo.attributes.position.array;
    for (let i = 0; i < dustCount; i++) { const s = dustSeed[i]; arr[i * 3] += Math.sin(t * 0.3 + s.ph) * dt * s.sp; arr[i * 3 + 1] = s.y + Math.sin(t * 0.5 + s.ph) * 0.15; arr[i * 3 + 2] += Math.cos(t * 0.25 + s.ph) * dt * s.sp; }
    dustGeo.attributes.position.needsUpdate = true;
  }

  function setDoorOpen(id, instant = false) {
    const d = doorObjects[id]; if (!d) return;
    d.open = true;
    if (instant) { d.angle = d.dir * DOOR_OPEN_ANGLE; d.hinge.rotation.y = d.angle; }
  }
  function updateDoors(dt) {
    for (const id in doorObjects) {
      const d = doorObjects[id]; const target = d.open ? d.dir * DOOR_OPEN_ANGLE : 0;
      if (Math.abs(d.angle - target) > 0.001) { d.angle += (target - d.angle) * Math.min(1, dt * 3.2); d.hinge.rotation.y = d.angle; }
    }
  }
  function takeClue(id) {
    const c = clueVisuals[id]; if (!c || c.taken) return;
    c.taken = true; c.sprite.visible = false; c.mesh.visible = false;
  }
  function restoreClues(clues, keys) {
    for (const id in clueVisuals) {
      const owned = (clues && clues.includes(id)) || (keys && keys.includes(id));
      clueVisuals[id].taken = !!owned; clueVisuals[id].sprite.visible = !owned; clueVisuals[id].mesh.visible = !owned;
    }
  }

  return {
    root, doorObjects, clueVisuals, fixtures, anchors,
    update, updateDoors, setDoorOpen, takeClue, restoreClues,
    setP1Order, setBlackboardSolved, setCurtain, setMirrorGaze, setCorridorAnomaly, setStairShadows, setBasementLights, setTvOn, setOnAir,
    beamMesh, beamAlpha, dust,
    materials: M
  };
}
