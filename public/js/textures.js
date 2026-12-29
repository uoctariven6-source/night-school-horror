// 「어둠의 학교」 — procedural PBR textures (CanvasTexture: map + bumpMap + roughnessMap).
// Everything is drawn at runtime, no external image assets.
import * as THREE from '../vendor/three.module.min.js';

// ------------------------------------------------------------------ noise helpers
export function makeRng(seed = 1) {
  let s = (seed >>> 0) || 1;
  return () => {
    s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}
function hash2(ix, iy, seed) {
  let h = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function vnoise(x, y, seed) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, seed), b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed), d = hash2(ix + 1, iy + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, y, seed, oct = 4) {
  let amp = 0.5, f = 1, sum = 0, norm = 0;
  for (let i = 0; i < oct; i++) {
    sum += amp * vnoise(x * f, y * f, seed + i * 101);
    norm += amp; amp *= 0.5; f *= 2;
  }
  return sum / norm;
}

export function makeCanvas(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  // Software-backed 2D canvas: keeps large texture canvases from being dropped under GPU memory pressure.
  try { c.getContext('2d', { willReadFrequently: true }); } catch (_) {}
  return c;
}

export function canvasTexture(canvas, { srgb = true, repeat = null, anisotropy = 4 } = {}) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = anisotropy;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  t.needsUpdate = true;
  return t;
}

// Clone a texture for tiling (repeat).
export function cloneRepeat(tex, rx = 1, ry = 1) {
  const c = tex.clone();
  c.wrapS = c.wrapT = THREE.RepeatWrapping;
  c.repeat.set(rx, ry);
  c.needsUpdate = true;
  return c;
}

function lerp(a, b, t) { return a + (b - a) * t; }
function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }

// Fill a canvas with fbm-driven multi-stop colour gradient.
// stops: [[t, [r,g,b]], ...] sorted by t; noiseFn returns 0..1
function paintNoise(canvas, stops, { seed = 1, scale = 4, oct = 4, warp = 0.0, alpha = 1 } = {}) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height;
  const img = ctx.createImageData(w, h);
  const d = img.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let n = fbm((x / w) * scale, (y / h) * scale, seed, oct);
      if (warp) n = clamp01(n + (fbm((x / w) * scale * 2.3, (y / h) * scale * 2.3, seed + 7, 2) - 0.5) * warp);
      let lo = stops[0], hi = stops[stops.length - 1];
      for (let i = 0; i < stops.length - 1; i++) {
        if (n >= stops[i][0] && n <= stops[i + 1][0]) { lo = stops[i]; hi = stops[i + 1]; break; }
      }
      const t = hi[0] === lo[0] ? 0 : clamp01((n - lo[0]) / (hi[0] - lo[0]));
      const i4 = (y * w + x) * 4;
      d[i4] = lerp(lo[1][0], hi[1][0], t);
      d[i4 + 1] = lerp(lo[1][1], hi[1][1], t);
      d[i4 + 2] = lerp(lo[1][2], hi[1][2], t);
      d[i4 + 3] = 255 * alpha;
    }
  }
  ctx.putImageData(img, 0, 0);
  return ctx;
}

function paintGray(canvas, seed = 1, scale = 6, base = 128, amp = 70, oct = 4) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height;
  const img = ctx.createImageData(w, h);
  const d = img.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const n = fbm((x / w) * scale, (y / h) * scale, seed, oct);
    const v = Math.max(0, Math.min(255, base + (n - 0.5) * 2 * amp));
    const i4 = (y * w + x) * 4;
    d[i4] = d[i4 + 1] = d[i4 + 2] = v; d[i4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return ctx;
}

// ------------------------------------------------------------------ drawing helpers
function blob(ctx, x, y, rx, ry, fill, rng, pts = 12) {
  ctx.beginPath();
  for (let i = 0; i <= pts; i++) {
    const a = (i / pts) * Math.PI * 2;
    const k = 0.72 + rng() * 0.55;
    const px = x + Math.cos(a) * rx * k, py = y + Math.sin(a) * ry * k;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}
function crack(ctx, x, y, len, ang, color, lw, rng, jag = 0.5) {
  ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x, y);
  let a = ang, cx = x, cy = y;
  const steps = Math.max(3, Math.floor(len / 9));
  for (let i = 0; i < steps; i++) {
    a += (rng() - 0.5) * jag;
    cx += Math.cos(a) * (len / steps); cy += Math.sin(a) * (len / steps);
    ctx.lineTo(cx, cy);
    if (rng() < 0.22) crack(ctx, cx, cy, len * 0.35, a + (rng() - 0.5) * 1.8, color, lw * 0.7, rng, jag);
  }
  ctx.stroke();
}
function vein(ctx, x, y, ang, len, color, lw, rng, depth = 0) {
  ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x, y);
  let a = ang, cx = x, cy = y;
  const steps = Math.max(3, Math.floor(len / 6));
  for (let i = 0; i < steps; i++) {
    a += (rng() - 0.5) * 0.7;
    cx += Math.cos(a) * (len / steps); cy += Math.sin(a) * (len / steps);
    ctx.lineTo(cx, cy);
    if (depth < 2 && rng() < 0.28) vein(ctx, cx, cy, a + (rng() < 0.5 ? 1 : -1) * (0.5 + rng() * 0.6), len * 0.5, color, lw * 0.65, rng, depth + 1);
  }
  ctx.stroke();
}
function splatter(ctx, cx, cy, r, n, color, rng) {
  ctx.fillStyle = color;
  for (let i = 0; i < n; i++) {
    const a = rng() * Math.PI * 2, d = Math.pow(rng(), 1.6) * r;
    const rr = (1 - d / r) * (r * 0.075) * (0.4 + rng()) + 0.6;
    ctx.beginPath(); ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, rr, 0, Math.PI * 2); ctx.fill();
  }
}
function drip(ctx, x, y, len, w, color, rng) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x - w, y);
  ctx.quadraticCurveTo(x - w * 0.4, y + len * 0.6, x - w * 0.55, y + len);
  ctx.arc(x, y + len + w * 0.3, w * 0.65, 0, Math.PI * 2);
  ctx.quadraticCurveTo(x + w * 0.5, y + len * 0.6, x + w, y);
  ctx.closePath(); ctx.fill();
}

// ================================================================== GHOST FACE
// Canvas-fraction coordinates shared with ghosts.js (mapping: u = 0.5 + atan2(nx,nz)/2π, v = 0.5 + asin(ny)/π; canvas y = 1 - v)
export const FACE = {
  eyeDX: 0.053, eyeY: 0.468, eyeRX: 0.044, eyeRY: 0.030,
  browY: 0.425, browDX: 0.058,
  noseY: 0.540, mouthY: 0.607, mouthHalf: 0.038,
  chinY: 0.700, cheekDX: 0.098, cheekY: 0.582, faceHalf: 0.135,
  irX: 0.0165, irY: 0.0215 // iris size in UV units (for geometry / eye texture)
};

// Reference-driven horror skin profiles (7 reference photos).
//  - 'cloudy' eyes: huge bulging white eyes, tiny dark pupils, dark bruised rings, red rims (refs 1,4)
//  - 'black' eyes: pitch-black eyes with tiny white glint + heavy dark circles (refs 2,5)
//  - 'deep' eyes: sunken black sockets with a small white dot pupil + gaping teeth (ref 3)
//  - 'porcelain' child/doll skin: cracked grey-white, half-lidded cloudy eyes, muddy mouth stains (ref 7)
const SKIN_VARIANTS = {
  teacher: { base: [[0, [66, 74, 76]], [0.35, [122, 130, 128]], [0.62, [172, 176, 170]], [0.85, [208, 210, 202]], [1, [230, 230, 222]]], seed: 359, lips: [56, 30, 36], eye: 'black', socket: 'blackRings', mouth: 'sewnSlight', soot: 0.5, cracks: 0.15, veins: 0.8, dirt: 0.5 },
  librarian: { base: [[0, [78, 92, 92]], [0.35, [134, 146, 142]], [0.62, [186, 192, 184]], [0.85, [214, 216, 206]], [1, [232, 232, 222]]], seed: 311, lips: [64, 26, 32], eye: 'cloudy', socket: 'redRim', mouth: 'wide', soot: 0.5, cracks: 0.25, veins: 0.8, dirt: 0.4 },
  mirror: { base: [[0, [64, 68, 76]], [0.35, [122, 126, 130]], [0.62, [178, 180, 176]], [0.85, [210, 210, 202]], [1, [230, 228, 218]]], seed: 317, lips: [58, 30, 40], eye: 'black', socket: 'blackRings', mouth: 'sewn', soot: 0.45, cracks: 0.3, veins: 0.9, dirt: 0.35 },
  tube: { base: [[0, [56, 70, 66]], [0.35, [106, 124, 116]], [0.62, [156, 170, 160]], [0.85, [190, 198, 186]], [1, [210, 214, 202]]], seed: 323, lips: [52, 24, 34], eye: 'deep', socket: 'blackRings', mouth: 'wide', soot: 0.7, cracks: 0.35, veins: 1.0, dirt: 0.5 },
  underbed: { base: [[0, [88, 92, 90]], [0.35, [148, 150, 142]], [0.62, [198, 196, 184]], [0.85, [226, 222, 208]], [1, [242, 238, 224]]], seed: 331, lips: [66, 42, 48], eye: 'half', socket: 'hollow', mouth: 'smear', soot: 0.35, cracks: 0.8, veins: 0.25, dirt: 0.75 },
  pianist: { base: [[0, [84, 88, 86]], [0.35, [142, 146, 140]], [0.62, [192, 192, 182]], [0.85, [222, 220, 208]], [1, [240, 238, 226]]], seed: 337, lips: [62, 38, 46], eye: 'half', socket: 'hollow', mouth: 'smear', soot: 0.35, cracks: 0.8, veins: 0.25, dirt: 0.7 },
  child: { base: [[0, [86, 90, 88]], [0.35, [146, 148, 140]], [0.62, [196, 194, 182]], [0.85, [224, 220, 206]], [1, [242, 238, 224]]], seed: 347, lips: [62, 40, 48], eye: 'half', socket: 'hollow', mouth: 'smear', soot: 0.3, cracks: 0.85, veins: 0.25, dirt: 0.8 },
  announcer: { base: [[0, [24, 28, 34]], [0.5, [52, 60, 68]], [0.85, [86, 96, 104]], [1, [120, 128, 132]]], seed: 349, lips: [24, 20, 26], eye: 'black', socket: 'blackRings', mouth: 'sewnSlight', soot: 0.8, cracks: 0.2, veins: 0.4, dirt: 0.4 },
  // legacy variants kept for old QA views
  longhair: { base: [[0, [92, 98, 104]], [0.35, [152, 157, 158]], [0.62, [204, 206, 202]], [0.85, [230, 230, 224]], [1, [246, 244, 238]]], seed: 11, lips: [96, 44, 52], eye: 'cloudy', socket: 'deep', mouth: 'wide', soot: 0.4, cracks: 0.15, veins: 0.8, dirt: 0.4 },
  student: { base: [[0, [100, 104, 108]], [0.35, [160, 164, 164]], [0.62, [210, 212, 206]], [0.85, [234, 234, 226]], [1, [248, 246, 238]]], seed: 23, lips: [104, 46, 54], eye: 'cloudy', socket: 'redRim', mouth: 'wide', soot: 0.35, cracks: 0.1, veins: 0.7, dirt: 0.35 },
  necksnap: { base: [[0, [84, 90, 100]], [0.35, [142, 148, 156]], [0.62, [196, 200, 200]], [0.85, [226, 228, 224]], [1, [244, 244, 238]]], seed: 37, lips: [82, 42, 56], eye: 'deep', socket: 'blackRings', mouth: 'wide', soot: 0.5, cracks: 0.2, veins: 0.7, dirt: 0.4 },
  shadow: { base: [[0, [16, 18, 24]], [0.5, [36, 42, 54]], [0.85, [60, 70, 88]], [1, [90, 102, 120]]], seed: 51, lips: [16, 16, 22], eye: 'glint', socket: 'blackRings', mouth: 'sewnSlight', soot: 0.6, cracks: 0.1, veins: 0.3, dirt: 0.2 },
  sibling: { base: [[0, [86, 90, 88]], [0.35, [146, 148, 140]], [0.62, [196, 194, 182]], [0.85, [224, 220, 206]], [1, [242, 238, 224]]], seed: 347, lips: [62, 40, 48], eye: 'half', socket: 'hollow', mouth: 'smear', soot: 0.3, cracks: 0.85, veins: 0.25, dirt: 0.8 }
};

function makeSkinMaps(variant) {
  const v = SKIN_VARIANTS[variant] || SKIN_VARIANTS.longhair;
  const S = 1024;
  const cMap = makeCanvas(S), cBump = makeCanvas(S), cRough = makeCanvas(S);
  const ctx = paintNoise(cMap, v.base, { seed: v.seed, scale: 4.5, oct: 5, warp: 0.3 });
  const rng = makeRng(v.seed * 7919 + 13);
  const ex1 = (0.5 - FACE.eyeDX) * S, ex2 = (0.5 + FACE.eyeDX) * S, ey = FACE.eyeY * S;
  const my = FACE.mouthY * S;

  // ---------- mottled livor / bruise / soot patches
  for (let i = 0; i < 34; i++) {
    const x = rng() * S, y = rng() * S, r = 20 + rng() * 90;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const cols = ['70,54,86', '46,74,86', '40,44,36', '66,40,40'];
    g.addColorStop(0, `rgba(${cols[Math.floor(rng() * 4)]},${0.08 + rng() * 0.16})`); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // soot / dirt smears (forehead, cheeks, chin)
  for (let i = 0; i < Math.floor(16 * (v.soot || 0.4)); i++) {
    const x = rng() * S, y = (0.28 + rng() * 0.5) * S;
    ctx.save(); ctx.translate(x, y); ctx.rotate((rng() - 0.5) * 1.4);
    const g = ctx.createLinearGradient(-70, 0, 70, 0); g.addColorStop(0, 'rgba(14,14,12,0)'); g.addColorStop(0.5, `rgba(14,14,12,${0.10 + rng() * 0.16})`); g.addColorStop(1, 'rgba(14,14,12,0)');
    ctx.fillStyle = g; ctx.fillRect(-70, -6 - rng() * 14, 140, 12 + rng() * 28); ctx.restore();
  }

  // ---------- porcelain / doll cracks (ref 7) — fine dark fracture network on the child variants
  if (v.cracks > 0.3) {
    const nCrack = Math.floor(7 + v.cracks * 12);
    for (let i = 0; i < nCrack; i++) {
      const x = rng() * S, y = (0.2 + rng() * 0.62) * S;
      crack(ctx, x, y, 30 + rng() * 110, rng() * Math.PI * 2, `rgba(24,22,20,${0.35 + rng() * 0.3})`, 1.1 + rng() * 1.1, rng, 0.85);
    }
    // muddy-brown dirt around the mouth, chin and cheek blotches (ref 7)
    const dirt = v.dirt || 0.5;
    for (let i = 0; i < Math.floor(10 + dirt * 16); i++) {
      const x = 0.5 * S + (rng() - 0.5) * 150, y = my - 10 + (rng() - 0.5) * 110;
      const r = 10 + rng() * 34;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(${92 + rng() * 30 | 0},${54 + rng() * 20 | 0},${30 + rng() * 14 | 0},${0.16 + rng() * 0.22 * dirt})`); g.addColorStop(1, 'rgba(92,54,30,0)');
      ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (const s of [-1, 1]) {
      const cx2 = (0.5 + s * 0.085) * S, cy2 = 0.60 * S;
      const g = ctx.createRadialGradient(cx2, cy2, 2, cx2, cy2, 64);
      g.addColorStop(0, `rgba(120,70,48,${0.22 * dirt})`); g.addColorStop(1, 'rgba(120,70,48,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(cx2, cy2, 54, 44, s * 0.2, 0, Math.PI * 2); ctx.fill();
    }
  }

  // ---------- eye sockets: bruised raccoon rings / red-rimmed hollows / deep black holes
  for (const ex of [ex1, ex2]) {
    if (v.socket === 'redRim') {
      // ref 4: raw red rim around the socket + dark hollow
      let g = ctx.createRadialGradient(ex, ey, 18, ex, ey, 96);
      g.addColorStop(0, 'rgba(8,4,6,0.95)'); g.addColorStop(0.48, 'rgba(60,10,12,0.85)'); g.addColorStop(0.7, 'rgba(128,26,24,0.55)'); g.addColorStop(1, 'rgba(90,24,24,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(ex, ey + 4, 88, 70, 0, 0, Math.PI * 2); ctx.fill();
    } else if (v.socket === 'hollow') {
      // ref 7: soft sunken grey sockets with a dark upper crease (half-lidded doll eyes)
      const g = ctx.createRadialGradient(ex, ey + 6, 8, ex, ey + 6, 72);
      g.addColorStop(0, 'rgba(30,28,26,0.6)'); g.addColorStop(0.55, 'rgba(60,56,52,0.32)'); g.addColorStop(1, 'rgba(60,56,52,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(ex, ey + 6, 70, 54, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(14,12,14,0.85)'; ctx.lineWidth = 8; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(ex - 40, ey - 12); ctx.quadraticCurveTo(ex, ey - 30, ex + 40, ey - 12); ctx.stroke();
      ctx.strokeStyle = 'rgba(20,18,18,0.55)'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(ex - 34, ey + 20); ctx.quadraticCurveTo(ex, ey + 30, ex + 34, ey + 20); ctx.stroke();
    } else {
      // refs 1,2,3,5: heavy black-purple rings around the eyes, darkest right at the socket
      let g = ctx.createRadialGradient(ex, ey, 10, ex, ey, 92);
      g.addColorStop(0, 'rgba(4,3,6,0.98)'); g.addColorStop(0.36, 'rgba(22,14,22,0.92)'); g.addColorStop(0.62, 'rgba(54,34,44,0.55)'); g.addColorStop(1, 'rgba(54,34,44,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(ex, ey + 4, 88, 72, 0, 0, Math.PI * 2); ctx.fill();
      // dark circles sagging under the eye
      g = ctx.createRadialGradient(ex, ey + 46, 2, ex, ey + 46, 58);
      g.addColorStop(0, 'rgba(18,10,18,0.75)'); g.addColorStop(1, 'rgba(18,10,18,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(ex, ey + 44, 56, 36, 0, 0, Math.PI * 2); ctx.fill();
      // stretched eyelid crease
      ctx.strokeStyle = 'rgba(10,8,12,0.9)'; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.ellipse(ex, ey, 56, 42, 0, Math.PI * 1.04, Math.PI * 1.96); ctx.stroke();
    }
    // fine red capillaries radiating from socket corner (refs 1, 5)
    for (let k = 0; k < 4; k++) vein(ctx, ex + (k - 1.5) * 14, ey + 44, Math.PI / 2 + (k - 1.5) * 0.35, 30 + rng() * 30, 'rgba(110,24,28,0.55)', 1.3, rng, 1);
  }

  // ---------- protruding cheekbones & hollow cheeks
  for (const s of [-1, 1]) {
    let g = ctx.createRadialGradient((0.5 + s * 0.098) * S, 0.565 * S, 4, (0.5 + s * 0.098) * S, 0.565 * S, 70);
    g.addColorStop(0, 'rgba(236,236,228,0.24)'); g.addColorStop(1, 'rgba(236,236,228,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse((0.5 + s * 0.098) * S, 0.565 * S, 44, 32, s * 0.2, 0, Math.PI * 2); ctx.fill();
    g = ctx.createRadialGradient((0.5 + s * 0.105) * S, 0.64 * S, 4, (0.5 + s * 0.105) * S, 0.64 * S, 80);
    g.addColorStop(0, 'rgba(18,20,28,0.5)'); g.addColorStop(1, 'rgba(18,20,28,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse((0.5 + s * 0.105) * S, 0.64 * S, 54, 74, s * 0.25, 0, Math.PI * 2); ctx.fill();
    // nasolabial folds dragged up by the stretched smile
    ctx.strokeStyle = 'rgba(34,24,32,0.62)'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo((0.5 + s * 0.026) * S, 0.548 * S); ctx.quadraticCurveTo((0.5 + s * 0.064) * S, 0.585 * S, (0.5 + s * 0.086) * S, 0.612 * S); ctx.stroke();
    ctx.strokeStyle = 'rgba(240,240,232,0.14)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo((0.5 + s * 0.03) * S, 0.552 * S); ctx.quadraticCurveTo((0.5 + s * 0.066) * S, 0.587 * S, (0.5 + s * 0.088) * S, 0.614 * S); ctx.stroke();
  }

  // ---------- nose: deep shadowed sides + two black nostril holes (refs 1,3)
  ctx.strokeStyle = 'rgba(26,18,26,0.55)'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(0.482 * S, 0.46 * S); ctx.lineTo(0.476 * S, 0.542 * S); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0.518 * S, 0.46 * S); ctx.lineTo(0.524 * S, 0.542 * S); ctx.stroke();
  ctx.fillStyle = 'rgba(8,5,8,0.92)';
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse((0.5 + s * 0.014) * S, 0.552 * S, 10, 13, s * 0.15, 0, Math.PI * 2); ctx.fill(); }
  // nose highlight
  ctx.fillStyle = 'rgba(240,240,232,0.14)'; ctx.beginPath(); ctx.ellipse(0.5 * S, 0.515 * S, 8, 28, 0, 0, Math.PI * 2); ctx.fill();

  // ---------- eyebrows (sparse, wet, drooping)
  ctx.strokeStyle = 'rgba(12,10,14,0.66)'; ctx.lineWidth = 3;
  for (const s of [-1, 1]) for (let k = 0; k < 34; k++) {
    const bx = (0.5 + s * (FACE.browDX + (rng() - 0.5) * 0.04)) * S, by = FACE.browY * S + (rng() - 0.5) * 7 + s * (rng() - 0.5) * 8;
    ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + s * (3 + rng() * 4), by - 3 - rng() * 5); ctx.lineWidth = 1 + rng(); ctx.stroke();
  }

  // ---------- mouth base painting
  if (v.mouth === 'sewn' || v.mouth === 'sewnSlight') {
    // ref 2: pale lips closed with thick black thread X-stitches
    const w = (v.mouth === 'sewn' ? 0.052 : 0.042) * S, hh = 0.014 * S;
    ctx.fillStyle = `rgb(${v.lips[0]},${v.lips[1]},${v.lips[2]})`;
    ctx.beginPath(); ctx.ellipse(0.5 * S, my, w, hh * 1.9, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(8,6,8,0.96)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0.5 * S - w * 0.92, my + 1); ctx.quadraticCurveTo(0.5 * S, my + 4, 0.5 * S + w * 0.92, my + 1); ctx.stroke();
    const nSt = v.mouth === 'sewn' ? 6 : 4;
    for (let i = 0; i < nSt; i++) {
      const x = 0.5 * S - w * 0.7 + (i / (nSt - 1)) * w * 1.4;
      ctx.strokeStyle = 'rgba(6,5,8,0.97)'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(x - 13, my - 13); ctx.lineTo(x + 13, my + 13); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x + 13, my - 13); ctx.lineTo(x - 13, my + 13); ctx.stroke();
      // thread knot & wound rim
      ctx.fillStyle = 'rgba(60,14,18,0.75)'; ctx.beginPath(); ctx.arc(x, my, 3.5, 0, 6.28); ctx.fill();
    }
    // red raw stitching holes
    ctx.fillStyle = 'rgba(96,16,18,0.7)';
    for (let i = 0; i < nSt * 2; i++) { const x = 0.5 * S - w * 0.8 + rng() * w * 1.6; ctx.beginPath(); ctx.arc(x, my + (rng() - 0.5) * 20, 2 + rng() * 1.6, 0, 6.28); ctx.fill(); }
  } else if (v.mouth === 'wide') {
    // refs 1,4: grin stretched ear-to-ear with lifted corners; geometry carries teeth/gums, texture paints the dark maw + wet red inner lip
    const w = 0.072 * S, hh = 0.030 * S;
    const grd = ctx.createRadialGradient(0.5 * S, my, 8, 0.5 * S, my, w);
    grd.addColorStop(0, 'rgba(6,3,5,0.98)'); grd.addColorStop(0.72, 'rgba(54,10,14,0.94)'); grd.addColorStop(1, 'rgba(120,30,32,0.75)');
    ctx.fillStyle = grd;
    ctx.beginPath(); ctx.moveTo(0.5 * S - w, my - 4);
    ctx.quadraticCurveTo(0.5 * S - w * 0.5, my - hh * 1.5, 0.5 * S, my - hh * 1.1);
    ctx.quadraticCurveTo(0.5 * S + w * 0.5, my - hh * 1.5, 0.5 * S + w, my - 4);
    ctx.quadraticCurveTo(0.5 * S + w * 0.55, my + hh * 1.9, 0.5 * S, my + hh * 1.55);
    ctx.quadraticCurveTo(0.5 * S - w * 0.55, my + hh * 1.9, 0.5 * S - w, my - 4);
    ctx.closePath(); ctx.fill();
    // wet lips outline + lifted corners curling toward the cheekbones (ref 1)
    ctx.strokeStyle = 'rgba(128,34,38,0.85)'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0.5 * S - w * 1.02, my - 6); ctx.quadraticCurveTo(0.5 * S, my - hh * 1.9, 0.5 * S + w * 1.02, my - 6); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0.5 * S - w * 1.02, my - 6); ctx.quadraticCurveTo(0.5 * S, my + hh * 2.1, 0.5 * S + w * 1.02, my - 6); ctx.stroke();
    // stretched wound corners
    for (const s of [-1, 1]) {
      ctx.strokeStyle = 'rgba(70,14,18,0.8)'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(0.5 * S + s * w, my - 5); ctx.quadraticCurveTo(0.5 * S + s * (w + 26), my - 16, 0.5 * S + s * (w + 40), my - 40); ctx.stroke();
      ctx.fillStyle = 'rgba(110,16,20,0.7)'; ctx.beginPath(); ctx.ellipse(0.5 * S + s * (w + 12), my - 8, 8, 4, s * 0.5, 0, 6.28); ctx.fill();
    }
    // blood dribbling from the corners
    for (const dx of [-w * 0.9, -w * 0.35, w * 0.3, w * 0.88]) drip(ctx, 0.5 * S + dx, my + hh * 1.4, 30 + rng() * 80, 3 + rng() * 3, 'rgba(96,10,14,0.85)', rng);
  } else {
    // ref 7: small mouth smeared with dark bloody dirt
    const w = 0.026 * S, hh = 0.010 * S;
    ctx.fillStyle = `rgb(${v.lips[0]},${v.lips[1]},${v.lips[2]})`;
    ctx.beginPath(); ctx.ellipse(0.5 * S, my, w, hh * 2.0, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(14,8,10,0.9)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(0.5 * S - w, my); ctx.quadraticCurveTo(0.5 * S, my + 5, 0.5 * S + w, my); ctx.stroke();
    // dark smear around the mouth & chin
    for (let i = 0; i < 14; i++) {
      const x = 0.5 * S + (rng() - 0.5) * 110, y = my + 6 + rng() * 36;
      const g = ctx.createRadialGradient(x, y, 0, x, y, 14 + rng() * 22);
      g.addColorStop(0, `rgba(${54 + rng() * 20 | 0},${20 + rng() * 12 | 0},${16 + rng() * 10 | 0},${0.28 + rng() * 0.24})`); g.addColorStop(1, 'rgba(54,20,16,0)');
      ctx.fillStyle = g; ctx.fillRect(x - 40, y - 40, 80, 80);
    }
    drip(ctx, 0.5 * S + 14, my + 8, 34, 3.4, 'rgba(58,16,14,0.6)', rng);
  }

  // ---------- veins across forehead & temples (refs 1, 5)
  const nVeins = Math.floor(10 + (v.veins || 0.5) * 14);
  for (let i = 0; i < nVeins; i++) {
    const x = (0.5 + (rng() - 0.5) * 0.24) * S, y = (0.36 + rng() * 0.2) * S;
    vein(ctx, x, y, rng() * Math.PI * 2, 34 + rng() * 70, 'rgba(70,44,70,0.5)', 1.4 + rng() * 1.2, rng);
  }
  for (let i = 0; i < 8; i++) { const x = (0.5 + (rng() - 0.5) * 0.2) * S, y = (0.5 + rng() * 0.16) * S; vein(ctx, x, y, (rng() - 0.5) * 2, 26 + rng() * 40, 'rgba(108,40,44,0.42)', 1.1 + rng(), rng); }

  // ---------- pores, scratches & dirt
  for (let i = 0; i < 160; i++) { const x = rng() * S, y = rng() * S, r = 0.8 + rng() * 2.2; ctx.fillStyle = `rgba(${rng() < 0.5 ? '30,26,34' : '226,228,222'},${0.06 + rng() * 0.18})`; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
  for (let i = 0; i < 5; i++) { const x = (0.5 + (rng() - 0.5) * 0.18) * S, y = (0.42 + rng() * 0.26) * S; ctx.save(); ctx.translate(x, y); ctx.rotate(-0.3 + rng() * 0.6); ctx.strokeStyle = 'rgba(86,28,32,0.5)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(-14 - rng() * 10, 0); ctx.lineTo(14 + rng() * 10, 0); ctx.stroke(); ctx.restore(); }

  // ---------- wet strand shadows across the forehead & cheeks (hair glued to skin, refs 1, 5)
  ctx.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    const x0 = (0.36 + rng() * 0.28) * S, y0 = (0.30 + rng() * 0.05) * S, len = 90 + rng() * 140;
    ctx.strokeStyle = `rgba(10,8,10,${0.25 + rng() * 0.3})`; ctx.lineWidth = 1.2 + rng() * 1.8;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(x0 + (rng() - 0.5) * 40, y0 + len * 0.5, x0 + (rng() - 0.5) * 60, y0 + len); ctx.stroke();
  }

  // ================= bump map
  paintGray(cBump, v.seed + 5, 9, 128, 44, 5);
  const b = cBump.getContext('2d');
  for (let i = 0; i < 3200; i++) { const x = rng() * S, y = rng() * S, r = 0.7 + rng() * 1.7; b.fillStyle = `rgba(40,40,40,${0.15 + rng() * 0.25})`; b.beginPath(); b.arc(x, y, r, 0, Math.PI * 2); b.fill(); }
  // deep socket pits
  for (const ex of [ex1, ex2]) {
    const g = b.createRadialGradient(ex, ey, 4, ex, ey, 84);
    g.addColorStop(0, 'rgba(6,6,6,0.98)'); g.addColorStop(0.55, 'rgba(60,60,60,0.75)'); g.addColorStop(1, 'rgba(128,128,128,0)');
    b.fillStyle = g; b.beginPath(); b.ellipse(ex, ey, 80, 62, 0, 0, Math.PI * 2); b.fill();
  }
  // cheekbone bulge & sunken cheek pits
  for (const s of [-1, 1]) {
    let g = b.createRadialGradient((0.5 + s * 0.098) * S, 0.565 * S, 2, (0.5 + s * 0.098) * S, 0.565 * S, 54);
    g.addColorStop(0, 'rgba(230,230,230,0.55)'); g.addColorStop(1, 'rgba(128,128,128,0)');
    b.fillStyle = g; b.beginPath(); b.arc((0.5 + s * 0.098) * S, 0.565 * S, 54, 0, 6.28); b.fill();
    g = b.createRadialGradient((0.5 + s * 0.105) * S, 0.64 * S, 2, (0.5 + s * 0.105) * S, 0.64 * S, 60);
    g.addColorStop(0, 'rgba(30,30,30,0.6)'); g.addColorStop(1, 'rgba(128,128,128,0)');
    b.fillStyle = g; b.beginPath(); b.arc((0.5 + s * 0.105) * S, 0.64 * S, 60, 0, 6.28); b.fill();
  }
  // nostril pits
  b.fillStyle = 'rgba(8,8,8,0.95)';
  for (const s of [-1, 1]) { b.beginPath(); b.ellipse((0.5 + s * 0.014) * S, 0.552 * S, 10, 13, s * 0.15, 0, Math.PI * 2); b.fill(); }
  // wrinkle creases
  b.strokeStyle = 'rgba(20,20,20,0.55)'; b.lineWidth = 2;
  for (let i = 0; i < 26; i++) { const x = (0.5 + (rng() - 0.5) * 0.2) * S, y = (0.42 + rng() * 0.27) * S; b.beginPath(); b.moveTo(x, y); b.quadraticCurveTo(x + (rng() - 0.5) * 22, y + 8, x + (rng() - 0.5) * 34, y + 3 + rng() * 8); b.stroke(); }
  // raised veins
  for (let i = 0; i < 16; i++) { const x = (0.5 + (rng() - 0.5) * 0.22) * S, y = (0.36 + rng() * 0.24) * S; vein(b, x, y, rng() * Math.PI * 2, 26 + rng() * 46, 'rgba(225,225,225,0.5)', 2, rng); }
  // crack ridges for porcelain skin
  if (v.cracks > 0.3) for (let i = 0; i < 12; i++) crack(b, rng() * S, (0.2 + rng() * 0.6) * S, 40 + rng() * 100, rng() * 6.28, 'rgba(22,22,22,0.85)', 2, rng, 0.85);
  // stretched mouth rim raised
  if (v.mouth === 'wide') { b.strokeStyle = 'rgba(210,210,210,0.55)'; b.lineWidth = 9; b.beginPath(); b.moveTo(0.5 * S - 0.072 * S, my - 5); b.quadraticCurveTo(0.5 * S, my - 0.06 * S, 0.5 * S + 0.072 * S, my - 5); b.stroke(); }
  if (v.mouth === 'sewn' || v.mouth === 'sewnSlight') { b.strokeStyle = 'rgba(235,235,235,0.75)'; b.lineWidth = 5; for (let i = 0; i < 5; i++) { const x = 0.5 * S - 0.04 * S + i * 0.02 * S; b.beginPath(); b.moveTo(x - 12, my - 12); b.lineTo(x + 12, my + 12); b.moveTo(x + 12, my - 12); b.lineTo(x - 12, my + 12); b.stroke(); } }

  // ================= roughness map (white = matte, black = wet/glossy)
  paintGray(cRough, v.seed + 9, 5, 168, 24, 4);
  const r = cRough.getContext('2d');
  // glossy wet sheen: forehead, cheeks (ref 1 & 5 damp skin), mouth & eyes
  r.fillStyle = 'rgba(40,40,40,0.55)';
  for (let i = 0; i < 8; i++) { const x = (0.5 + (rng() - 0.5) * 0.24) * S, y = (0.34 + rng() * 0.3) * S; r.beginPath(); r.ellipse(x, y, 40 + rng() * 70, 26 + rng() * 40, rng() * 3, 0, Math.PI * 2); r.fill(); }
  r.fillStyle = 'rgba(18,18,18,0.9)'; r.beginPath(); r.ellipse(0.5 * S, my, 0.075 * S, 0.034 * S, 0, 0, Math.PI * 2); r.fill();
  for (const ex of [ex1, ex2]) { r.beginPath(); r.ellipse(ex, ey + 22, 60, 44, 0, 0, Math.PI * 2); r.fill(); }
  // wet hair strands glossy
  r.strokeStyle = 'rgba(30,30,30,0.7)'; r.lineWidth = 4;
  for (let i = 0; i < 7; i++) { const x0 = (0.38 + rng() * 0.24) * S, y0 = 0.30 * S; r.beginPath(); r.moveTo(x0, y0); r.quadraticCurveTo(x0 + (rng() - 0.5) * 30, y0 + 70, x0 + (rng() - 0.5) * 40, y0 + 140 + rng() * 60); r.stroke(); }
  if (variant === 'shadow' || variant === 'announcer') { r.fillStyle = 'rgba(14,14,14,0.85)'; r.fillRect(0, 0, S, S); }

  return { map: canvasTexture(cMap, { srgb: true }), bumpMap: canvasTexture(cBump, { srgb: false }), roughnessMap: canvasTexture(cRough, { srgb: false }) };
}

// ------------------------------------------------------------------ eyes (reference-driven)
function makeEyeMaps(variant) {
  const style = (SKIN_VARIANTS[variant] || SKIN_VARIANTS.longhair).eye || 'cloudy';
  const S = 512;
  const c = makeCanvas(S);
  const ctx = c.getContext('2d');
  const rng = makeRng(101 + variant.length * 13 + variant.charCodeAt(0));
  // ---- sclera
  if (style === 'black' || style === 'glint' || style === 'deep') {
    // pitch-black eyeball with the faintest wet reflection
    const g = ctx.createRadialGradient(S / 2, S / 2, 10, S / 2, S / 2, S / 2);
    g.addColorStop(0, '#0a0a0e'); g.addColorStop(0.6, '#050507'); g.addColorStop(1, '#000');
    ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
    // tiny white glint / dot pupil (refs 2,3,5)
    const dotR = style === 'black' ? S * 0.045 : S * 0.085;
    const ox = style === 'black' ? (variant === 'mirror' ? 0.02 : 0) * S : 0;
    const g2 = ctx.createRadialGradient(S / 2 + ox, S / 2, 1, S / 2 + ox, S / 2, dotR * 1.6);
    g2.addColorStop(0, 'rgba(245,246,240,0.98)'); g2.addColorStop(0.55, 'rgba(220,224,220,0.85)'); g2.addColorStop(1, 'rgba(180,186,188,0)');
    ctx.fillStyle = g2; ctx.beginPath(); ctx.arc(S / 2 + ox, S / 2, dotR * 1.6, 0, Math.PI * 2); ctx.fill();
    // faint eyelid rim shadow & wet rim highlight
    const rim = ctx.createRadialGradient(S / 2, S / 2, S * 0.34, S / 2, S / 2, S * 0.5);
    rim.addColorStop(0, 'rgba(0,0,0,0)'); rim.addColorStop(0.8, 'rgba(50,20,22,0.35)'); rim.addColorStop(1, 'rgba(10,4,6,0.9)');
    ctx.fillStyle = rim; ctx.fillRect(0, 0, S, S);
    ctx.fillStyle = 'rgba(220,230,235,0.22)'; ctx.beginPath(); ctx.ellipse(S * 0.36, S * 0.32, S * 0.08, S * 0.05, -0.5, 0, 6.28); ctx.fill();
    return { map: canvasTexture(c, { srgb: true }) };
  }
  if (style === 'half') {
    // ref 7: pale grey cloudy eye seen between half-closed lids with dark lashes above & below
    const g = ctx.createLinearGradient(0, 0, 0, S);
    g.addColorStop(0, '#8a8a80'); g.addColorStop(0.5, '#c8c4b4'); g.addColorStop(1, '#8e887a');
    ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
    // cloudy iris
    const ig = ctx.createRadialGradient(S / 2, S / 2, S * 0.05, S / 2, S / 2, S * 0.26);
    ig.addColorStop(0, 'rgba(60,58,60,0.85)'); ig.addColorStop(0.5, 'rgba(120,116,112,0.6)'); ig.addColorStop(1, 'rgba(150,146,138,0)');
    ctx.fillStyle = ig; ctx.beginPath(); ctx.arc(S / 2, S / 2, S * 0.26, 0, 6.28); ctx.fill();
    // heavy upper lid + lashes (horizontal band across the top half)
    ctx.fillStyle = 'rgba(10,10,12,0.95)'; ctx.fillRect(0, 0, S, S * 0.30);
    ctx.beginPath(); ctx.moveTo(0, S * 0.30); ctx.quadraticCurveTo(S / 2, S * 0.42, S, S * 0.30); ctx.lineTo(S, 0); ctx.lineTo(0, 0); ctx.closePath(); ctx.fill();
    for (let i = 0; i < 26; i++) { const x = (i / 25) * S; ctx.strokeStyle = 'rgba(8,8,10,0.9)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x, S * 0.33 + Math.sin(i) * 4); ctx.lineTo(x + (rng() - 0.5) * 10, S * 0.30 + 22 + rng() * 14); ctx.stroke(); }
    // lower lash line
    ctx.strokeStyle = 'rgba(30,26,24,0.7)'; ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(0, S * 0.72); ctx.quadraticCurveTo(S / 2, S * 0.80, S, S * 0.72); ctx.stroke();
    // wet film speckles
    for (let i = 0; i < 60; i++) { ctx.fillStyle = 'rgba(240,240,230,0.10)'; ctx.beginPath(); ctx.arc(rng() * S, S * 0.35 + rng() * S * 0.4, 1 + rng() * 2, 0, 6.28); ctx.fill(); }
    return { map: canvasTexture(c, { srgb: true }) };
  }
  // 'cloudy' (refs 1, 4): bulging white sclera, grey cloudy iris, tiny black pinpoint pupil, red rim, fine veins
  const g = ctx.createRadialGradient(S / 2, S / 2, 40, S / 2, S / 2, S / 2);
  g.addColorStop(0, '#f0ece0'); g.addColorStop(0.62, '#dcd6c6'); g.addColorStop(0.86, '#b8aea0'); g.addColorStop(1, '#8a7e74');
  ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
  // red rim around the eye edge (ref 4)
  const rim = ctx.createRadialGradient(S / 2, S / 2, S * 0.36, S / 2, S / 2, S * 0.5);
  rim.addColorStop(0, 'rgba(120,20,20,0)'); rim.addColorStop(0.72, 'rgba(130,24,22,0.65)'); rim.addColorStop(1, 'rgba(80,10,12,0.95)');
  ctx.fillStyle = rim; ctx.fillRect(0, 0, S, S);
  // blood vessels creeping from the rim
  for (let i = 0; i < 26; i++) { const a = rng() * Math.PI * 2, r0 = S * (0.36 + rng() * 0.1); vein(ctx, S / 2 + Math.cos(a) * r0, S / 2 + Math.sin(a) * r0, a + Math.PI + (rng() - 0.5) * 0.4, 40 + rng() * 90, 'rgba(130,26,28,0.7)', 1.4 + rng() * 1.6, rng, 1); }
  // cloudy grey iris with milky cataract film
  const irisR = S * 0.27;
  const ig = ctx.createRadialGradient(S / 2, S / 2, irisR * 0.15, S / 2, S / 2, irisR);
  ig.addColorStop(0, '#7c8488'); ig.addColorStop(0.5, '#a8b0b2'); ig.addColorStop(0.86, '#6a7478'); ig.addColorStop(1, '#2a3236');
  ctx.fillStyle = ig; ctx.beginPath(); ctx.arc(S / 2, S / 2, irisR, 0, Math.PI * 2); ctx.fill();
  ctx.save(); ctx.beginPath(); ctx.arc(S / 2, S / 2, irisR, 0, Math.PI * 2); ctx.clip();
  for (let i = 0; i < 110; i++) { const a = rng() * Math.PI * 2; ctx.strokeStyle = `rgba(230,234,232,${0.06 + rng() * 0.16})`; ctx.lineWidth = 1 + rng() * 1.6; ctx.beginPath(); ctx.moveTo(S / 2 + Math.cos(a) * irisR * 0.28, S / 2 + Math.sin(a) * irisR * 0.28); ctx.lineTo(S / 2 + Math.cos(a) * irisR, S / 2 + Math.sin(a) * irisR); ctx.stroke(); }
  ctx.restore();
  ctx.strokeStyle = 'rgba(10,10,12,0.92)'; ctx.lineWidth = 12; ctx.beginPath(); ctx.arc(S / 2, S / 2, irisR, 0, Math.PI * 2); ctx.stroke();
  // tiny pinpoint pupil (ref 1)
  ctx.fillStyle = '#030304'; ctx.beginPath(); ctx.arc(S / 2, S / 2, S * 0.052, 0, Math.PI * 2); ctx.fill();
  // milky film & wet glint
  ctx.fillStyle = 'rgba(230,232,226,0.22)'; ctx.beginPath(); ctx.arc(S / 2 - 16, S / 2 - 22, irisR * 0.55, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.ellipse(S * 0.36, S * 0.30, S * 0.05, S * 0.03, -0.5, 0, 6.28); ctx.fill();
  return { map: canvasTexture(c, { srgb: true }) };
}

// ================================================================== ENVIRONMENT
function makeWallMaps(kind) {
  // Old Korean high-school wall: aged cream/grey paint above, dark painted dado below,
  // hairline cracks, rain streaks, peeling plaster, mould creeping up from the baseboard.
  // (No repeating doodles / circles — pure weathering.)
  const S = 768;
  const cMap = makeCanvas(S), cBump = makeCanvas(S), cRough = makeCanvas(S);
  const P = {
    corridor: { upper: [[0, [86, 86, 76]], [0.35, [126, 122, 106]], [0.7, [160, 152, 130]], [1, [184, 174, 148]]], lower: [44, 62, 54], trim: [30, 42, 36], seed: 201, wains: 0.70, tile: 0, peel: 0.55, mould: 0.75 },
    classroom: { upper: [[0, [92, 90, 78]], [0.35, [134, 128, 108]], [0.72, [170, 160, 132]], [1, [194, 182, 150]]], lower: [74, 58, 40], trim: [46, 36, 26], seed: 207, wains: 0.72, tile: 0, peel: 0.5, mould: 0.55 },
    infirmary: { upper: [[0, [98, 104, 96]], [0.4, [142, 148, 136]], [0.75, [182, 186, 168]], [1, [206, 208, 188]]], lower: [66, 84, 76], trim: [40, 52, 48], seed: 213, wains: 0.70, tile: 0, peel: 0.42, mould: 0.45 },
    science: { upper: [[0, [84, 94, 88]], [0.4, [128, 138, 128]], [0.78, [168, 176, 162]], [1, [194, 200, 186]]], lower: [46, 64, 58], trim: [30, 42, 38], seed: 223, wains: 0.56, tile: 1, peel: 0.42, mould: 0.5 },
    library: { upper: [[0, [88, 80, 64]], [0.4, [130, 118, 94]], [0.75, [166, 148, 114]], [1, [190, 170, 132]]], lower: [58, 44, 30], trim: [36, 28, 20], seed: 221, wains: 0.74, tile: 0, peel: 0.55, mould: 0.6 },
    music: { upper: [[0, [88, 82, 78]], [0.4, [132, 124, 114]], [0.75, [170, 160, 146]], [1, [194, 182, 164]]], lower: [56, 46, 44], trim: [36, 30, 28], seed: 219, wains: 0.70, tile: 0, peel: 0.5, mould: 0.5 },
    broadcast: { upper: [[0, [72, 80, 82]], [0.4, [110, 120, 120]], [0.75, [146, 154, 150]], [1, [170, 176, 168]]], lower: [40, 48, 50], trim: [26, 32, 34], seed: 217, wains: 0.62, tile: 0, peel: 0.42, mould: 0.55 },
    office: { upper: [[0, [92, 84, 72]], [0.4, [140, 128, 104]], [0.75, [178, 162, 128]], [1, [202, 186, 152]]], lower: [60, 48, 34], trim: [36, 28, 20], seed: 227, wains: 0.78, tile: 0, peel: 0.72, mould: 0.6 },
    bathroom: { upper: [[0, [96, 106, 102]], [0.4, [146, 156, 150]], [0.8, [186, 194, 188]], [1, [208, 214, 206]]], lower: [90, 110, 102], trim: [56, 70, 64], seed: 229, wains: 0.0, tile: 1, peel: 0.3, mould: 0.7 },
    lobby: { upper: [[0, [88, 88, 86]], [0.4, [134, 130, 120]], [0.75, [172, 164, 148]], [1, [196, 186, 166]]], lower: [58, 64, 66], trim: [38, 42, 44], seed: 233, wains: 0.68, tile: 0, peel: 0.55, mould: 0.55 },
    stair: { upper: [[0, [78, 82, 78]], [0.4, [118, 122, 112]], [0.75, [152, 152, 136]], [1, [176, 174, 154]]], lower: [42, 56, 50], trim: [28, 38, 34], seed: 235, wains: 0.62, tile: 0, peel: 0.65, mould: 0.8 },
    basement: { upper: [[0, [34, 38, 40]], [0.4, [58, 64, 64]], [0.75, [84, 88, 84]], [1, [104, 106, 98]]], lower: [38, 42, 40], trim: [24, 28, 26], seed: 239, wains: 0, tile: 0, peel: 0.35, mould: 0.9 }
  }[kind] || {};
  const rng = makeRng(P.seed);
  const ctx = paintNoise(cMap, P.upper, { seed: P.seed, scale: 2.6, oct: 5, warp: 0.35 });
  const wainsY = S * P.wains;

  // ---- subtle vertical trowel / roller marks on the upper paint
  for (let i = 0; i < 60; i++) {
    const x = rng() * S, y = rng() * wainsY * 0.95, h = 30 + rng() * 140;
    ctx.fillStyle = rng() < 0.5 ? `rgba(255,250,230,${0.015 + rng() * 0.03})` : `rgba(20,20,16,${0.02 + rng() * 0.03})`;
    ctx.fillRect(x, y, 1 + rng() * 3, h);
  }
  // ceiling edge shadow / dirt band
  {
    const g = ctx.createLinearGradient(0, 0, 0, S * 0.16);
    g.addColorStop(0, 'rgba(18,18,14,0.42)'); g.addColorStop(1, 'rgba(18,18,14,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, S, S * 0.16);
  }

  // ---- dado (lower painted wall) with roller texture & wear
  if (P.wains > 0) {
    const [lr, lg, lb] = P.lower;
    ctx.fillStyle = `rgba(${lr},${lg},${lb},0.92)`; ctx.fillRect(0, wainsY, S, S - wainsY);
    // paint mottling on dado
    for (let i = 0; i < 90; i++) {
      const x = rng() * S, y = wainsY + rng() * (S - wainsY);
      const k = 0.65 + rng() * 0.6;
      blob(ctx, x, y, 8 + rng() * 26, 5 + rng() * 14, `rgba(${Math.round(lr * k)},${Math.round(lg * k)},${Math.round(lb * k)},${0.10 + rng() * 0.16})`, rng, 14);
    }
    // scuffs from shoes & chairs along the bottom
    for (let i = 0; i < 26; i++) {
      const x = rng() * S, y = S - 12 - rng() * 64;
      ctx.strokeStyle = `rgba(16,16,14,${0.12 + rng() * 0.22})`; ctx.lineWidth = 1 + rng() * 2.4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (rng() - 0.5) * 44, y + (rng() - 0.5) * 8); ctx.stroke();
    }
    // chair rail (two-tone painted wooden rail with highlight & grime)
    const [tr, tg, tb] = P.trim;
    const rg = ctx.createLinearGradient(0, wainsY - 9, 0, wainsY + 6);
    rg.addColorStop(0, `rgba(${Math.min(255, tr + 42)},${Math.min(255, tg + 42)},${Math.min(255, tb + 40)},0.98)`);
    rg.addColorStop(0.45, `rgba(${tr},${tg},${tb},0.98)`);
    rg.addColorStop(1, `rgba(${Math.round(tr * 0.5)},${Math.round(tg * 0.5)},${Math.round(tb * 0.5)},0.98)`);
    ctx.fillStyle = rg; ctx.fillRect(0, wainsY - 9, S, 15);
    ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fillRect(0, wainsY + 6, S, 4);
    // baseboard
    const bg2 = ctx.createLinearGradient(0, S - 26, 0, S);
    bg2.addColorStop(0, `rgba(${tr + 10},${tg + 10},${tb + 10},1)`); bg2.addColorStop(1, `rgba(${Math.round(tr * 0.45)},${Math.round(tg * 0.45)},${Math.round(tb * 0.45)},1)`);
    ctx.fillStyle = bg2; ctx.fillRect(0, S - 26, S, 26);
    ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.fillRect(0, S - 29, S, 3);
  }

  // ---- tiles (science / bathroom) : grid drawn over the upper wall only
  if (P.tile) {
    const tileTop = wainsY > 0 ? wainsY : 0;
    ctx.strokeStyle = 'rgba(26,30,28,0.5)'; ctx.lineWidth = 2;
    const step = S / 8;
    for (let i = 0; i <= 8; i++) { ctx.beginPath(); ctx.moveTo(i * step, tileTop); ctx.lineTo(i * step, S); ctx.stroke(); }
    for (let j = Math.ceil(tileTop / step); j <= 8; j++) { ctx.beginPath(); ctx.moveTo(0, j * step); ctx.lineTo(S, j * step); ctx.stroke(); }
    for (let i = 0; i < 16; i++) { // mildew in the grout
      const cx2 = Math.floor(rng() * 8) * step, cy2 = tileTop + Math.floor(rng() * 8) * step;
      blob(ctx, cx2, cy2, 14 + rng() * 26, 10 + rng() * 20, `rgba(30,40,32,${0.1 + rng() * 0.2})`, rng, 10);
    }
  }

  // ---- peeling paint patches: ragged, layered flakes (no outlined ovals)
  const nPeel = Math.floor(3 + P.peel * 9);
  for (let i = 0; i < nPeel; i++) {
    const x = rng() * S, y = rng() * S * 0.78, rx = 12 + rng() * 34, ry = 7 + rng() * 22;
    // soft drop shadow under the lifted edge
    blob(ctx, x + 2, y + 3, rx * 1.08, ry * 1.08, 'rgba(12,12,10,0.32)', rng, 16);
    // exposed plaster
    const plaster = 132 + Math.floor(rng() * 26);
    blob(ctx, x, y, rx, ry, `rgba(${plaster},${plaster - 4},${plaster - 16},${0.55 + rng() * 0.25})`, rng, 16);
    // ragged darker paint edge patches stacked on one side
    for (let k = 0; k < 4; k++) {
      blob(ctx, x + (rng() - 0.5) * rx * 1.2, y + (rng() - 0.5) * ry * 1.2, rx * (0.28 + rng() * 0.3), ry * (0.3 + rng() * 0.35), `rgba(${60 + rng() * 30 | 0},${58 + rng() * 28 | 0},${48 + rng() * 22 | 0},${0.28 + rng() * 0.3})`, rng, 11);
    }
  }

  // ---- hairline cracks (kept thin & irregular; no circular marks)
  for (let i = 0; i < 4 + (kind === 'basement' ? 6 : 0); i++) {
    const x = rng() * S, y = rng() * S * 0.25;
    crack(ctx, x, y, 70 + rng() * 170, Math.PI / 2 + (rng() - 0.5) * 0.7, 'rgba(20,20,22,0.55)', 1 + rng() * 1.1, rng, 0.55);
  }
  // ---- rain / leak streaks running down from the top and from the rail
  for (let i = 0; i < 9; i++) {
    const x = rng() * S, len = 70 + rng() * 230, w = 4 + rng() * 16;
    const g = ctx.createLinearGradient(x, 0, x, len);
    g.addColorStop(0, `rgba(26,28,22,${0.3 + rng() * 0.26})`); g.addColorStop(0.6, `rgba(26,28,22,${0.12 + rng() * 0.12})`); g.addColorStop(1, 'rgba(26,28,22,0)');
    ctx.fillStyle = g; ctx.fillRect(x - w / 2, 0, w, len);
    // wavy edge
    ctx.fillStyle = `rgba(210,200,170,0.05)`; ctx.fillRect(x + w / 2, 0, 1.5, len * 0.7);
  }

  // ---- mould gradient creeping up from the bottom corners + under rail
  const nMould = Math.floor(10 * (P.mould || 0.5));
  for (let i = 0; i < nMould; i++) {
    const x = rng() * S, y = S - rng() * 90;
    const rr = 26 + rng() * 60;
    const g = ctx.createRadialGradient(x, y, 2, x, y, rr);
    g.addColorStop(0, `rgba(18,26,20,${0.32 + rng() * 0.24})`); g.addColorStop(0.55, 'rgba(22,30,22,0.16)'); g.addColorStop(1, 'rgba(22,30,22,0)');
    ctx.fillStyle = g; ctx.fillRect(x - rr, y - rr, rr * 2, rr * 2);
  }
  // damp band under the rail
  if (P.wains > 0) {
    const g = ctx.createLinearGradient(0, wainsY + 8, 0, wainsY + 80);
    g.addColorStop(0, 'rgba(20,26,20,0.25)'); g.addColorStop(1, 'rgba(20,26,20,0)');
    ctx.fillStyle = g; ctx.fillRect(0, wainsY + 8, S, 72);
  }

  // ---- bump: plaster/paint texture + raised flake edges + cracks
  const b = paintGray(cBump, P.seed + 3, 7, 132, 30, 4);
  for (let i = 0; i < nPeel; i++) {
    blob(b, rng() * S, rng() * S * 0.78, 12 + rng() * 20, 7 + rng() * 12, 'rgba(52,52,52,0.55)', rng, 12);
  }
  for (let i = 0; i < 5; i++) crack(b, rng() * S, rng() * S * 0.3, 80 + rng() * 140, Math.PI / 2 + (rng() - 0.5) * 0.7, 'rgba(30,30,30,0.8)', 1.6, rng, 0.5);
  b.fillStyle = 'rgba(0,0,0,0.35)'; b.fillRect(0, wainsY - 9, S, 15); b.fillRect(0, S - 26, S, 26);

  // ---- roughness: paint semi-matte; damp streaks & mould glossier; plaster rougher
  const r = paintGray(cRough, P.seed + 5, 4, 190, 30, 4);
  for (let i = 0; i < 12; i++) {
    const x = rng() * S, w = 5 + rng() * 20, len = 90 + rng() * 260;
    const g = r.createLinearGradient(x, 0, x, len);
    g.addColorStop(0, 'rgba(70,70,70,0.5)'); g.addColorStop(1, 'rgba(70,70,70,0)');
    r.fillStyle = g; r.fillRect(x, 0, w, len);
  }
  if (P.wains > 0) { r.fillStyle = 'rgba(90,90,90,0.35)'; r.fillRect(0, wainsY, S, S - wainsY); }

  return {
    map: canvasTexture(cMap, { srgb: true, repeat: [1, 1] }),
    bumpMap: canvasTexture(cBump, { srgb: false, repeat: [1, 1] }),
    roughnessMap: canvasTexture(cRough, { srgb: false, repeat: [1, 1] })
  };
}

function makeFloorMaps(kind) {
  const S = 512;
  const cMap = makeCanvas(S), cBump = makeCanvas(S), cRough = makeCanvas(S);
  const P = {
    terrazzo: { stops: [[0, [36, 40, 40]], [0.4, [62, 66, 62]], [0.7, [88, 90, 82]], [1, [116, 116, 104]]], seed: 301, tiles: 4, speck: 900 },
    wood: { stops: [[0, [34, 24, 16]], [0.4, [66, 46, 28]], [0.7, [94, 66, 40]], [1, [122, 88, 54]]], seed: 307, planks: 8, speck: 120 },
    tile: { stops: [[0, [56, 66, 62]], [0.4, [102, 114, 108]], [0.75, [146, 156, 148]], [1, [176, 184, 174]]], seed: 311, tiles: 6, speck: 300 },
    concrete: { stops: [[0, [22, 24, 26]], [0.4, [44, 48, 48]], [0.7, [66, 70, 66]], [1, [86, 88, 80]]], seed: 317, tiles: 0, speck: 240, cracks: 10 },
    marble: { stops: [[0, [40, 44, 46]], [0.4, [72, 76, 76]], [0.72, [104, 106, 100]], [1, [138, 138, 126]]], seed: 331, tiles: 4, speck: 200, checker: true }
  }[kind] || {};
  const rng = makeRng(P.seed);
  const ctx = paintNoise(cMap, P.stops, { seed: P.seed, scale: 5, oct: 5, warp: 0.3 });

  if (P.checker) {
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2 === 0) { ctx.fillStyle = 'rgba(12,14,16,0.28)'; ctx.fillRect(i * S / 4, j * S / 4, S / 4, S / 4); }
  }
  if (P.tiles) {
    ctx.strokeStyle = 'rgba(14,16,16,0.7)'; ctx.lineWidth = 3;
    for (let i = 0; i <= P.tiles; i++) { ctx.beginPath(); ctx.moveTo(i * S / P.tiles, 0); ctx.lineTo(i * S / P.tiles, S); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, i * S / P.tiles); ctx.lineTo(S, i * S / P.tiles); ctx.stroke(); }
    // missing / cracked tiles
    for (let k = 0; k < 3; k++) {
      const tx = Math.floor(rng() * P.tiles) * S / P.tiles, ty = Math.floor(rng() * P.tiles) * S / P.tiles;
      ctx.fillStyle = 'rgba(10,12,12,0.6)'; ctx.fillRect(tx + 3, ty + 3, S / P.tiles - 6, S / P.tiles - 6);
      crack(ctx, tx + S / P.tiles / 2, ty + 6, S / P.tiles * 1.2, 1.1 + rng(), 'rgba(6,6,8,0.85)', 2, rng, 0.9);
    }
  }
  if (P.planks) {
    ctx.strokeStyle = 'rgba(12,8,4,0.75)'; ctx.lineWidth = 3;
    for (let i = 0; i <= P.planks; i++) { ctx.beginPath(); ctx.moveTo(0, i * S / P.planks); ctx.lineTo(S, i * S / P.planks); ctx.stroke(); }
    for (let i = 0; i < 14; i++) { ctx.strokeStyle = `rgba(20,12,6,${0.2 + rng() * 0.3})`; ctx.lineWidth = 1.4; ctx.beginPath(); const y = rng() * S; ctx.moveTo(0, y); ctx.bezierCurveTo(S * 0.3, y + (rng() - 0.5) * 14, S * 0.6, y + (rng() - 0.5) * 14, S, y); ctx.stroke(); }
  }
  if (P.cracks) for (let i = 0; i < P.cracks; i++) crack(ctx, rng() * S, rng() * S, 80 + rng() * 200, rng() * Math.PI * 2, 'rgba(6,8,8,0.8)', 1.5 + rng() * 2, rng, 0.8);
  // speckles (terrazzo chips)
  for (let i = 0; i < P.speck; i++) {
    const x = rng() * S, y = rng() * S, r = 0.6 + rng() * 2.4;
    ctx.fillStyle = rng() < 0.5 ? `rgba(190,190,172,${0.1 + rng() * 0.25})` : `rgba(10,12,12,${0.2 + rng() * 0.3})`;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  // dried blood / dark stains
  for (let i = 0; i < 4; i++) {
    const x = rng() * S, y = rng() * S;
    blob(ctx, x, y, 14 + rng() * 40, 10 + rng() * 30, `rgba(36,8,10,${0.25 + rng() * 0.3})`, rng, 11);
    splatter(ctx, x, y, 40 + rng() * 30, 12, 'rgba(40,8,10,0.4)', rng);
  }
  // dust / grime
  for (let i = 0; i < 30; i++) blob(ctx, rng() * S, rng() * S, 10 + rng() * 40, 8 + rng() * 30, `rgba(20,20,18,${0.08 + rng() * 0.14})`, rng, 9);

  const b = paintGray(cBump, P.seed + 2, 10, 128, 46, 4);
  for (let i = 0; i < P.speck; i++) { b.fillStyle = `rgba(${rng() < 0.5 ? 200 : 40},${rng() < 0.5 ? 200 : 40},40,0.3)`; b.beginPath(); b.arc(rng() * S, rng() * S, 0.8 + rng() * 2, 0, Math.PI * 2); b.fill(); }
  if (P.tiles) { b.strokeStyle = 'rgba(20,20,20,0.9)'; b.lineWidth = 5; for (let i = 0; i <= P.tiles; i++) { b.beginPath(); b.moveTo(i * S / P.tiles, 0); b.lineTo(i * S / P.tiles, S); b.stroke(); b.beginPath(); b.moveTo(0, i * S / P.tiles); b.lineTo(S, i * S / P.tiles); b.stroke(); } }
  const r = paintGray(cRough, P.seed + 4, 6, 150, 50, 4);
  // wet/glossy patches & blood
  r.fillStyle = 'rgba(30,30,30,0.55)';
  for (let i = 0; i < 8; i++) { const x = rng() * S, y = rng() * S; r.beginPath(); r.ellipse(x, y, 20 + rng() * 60, 14 + rng() * 40, rng() * 3, 0, Math.PI * 2); r.fill(); }

  return {
    map: canvasTexture(cMap, { srgb: true, repeat: [1, 1] }),
    bumpMap: canvasTexture(cBump, { srgb: false, repeat: [1, 1] }),
    roughnessMap: canvasTexture(cRough, { srgb: false, repeat: [1, 1] })
  };
}

function makeCeilingMaps(kind) {
  const S = 512;
  const cMap = makeCanvas(S), cBump = makeCanvas(S);
  const seed = kind === 'basement' ? 401 : 409;
  const rng = makeRng(seed);
  const stops = kind === 'basement'
    ? [[0, [18, 20, 22]], [0.5, [36, 40, 42]], [1, [58, 62, 60]]]
    : [[0, [44, 48, 48]], [0.5, [84, 88, 86]], [1, [118, 120, 112]]];
  const ctx = paintNoise(cMap, stops, { seed, scale: 5, oct: 4, warp: 0.3 });
  if (kind !== 'basement') {
    ctx.strokeStyle = 'rgba(16,18,18,0.75)'; ctx.lineWidth = 4;
    for (let i = 0; i <= 4; i++) { ctx.beginPath(); ctx.moveTo(i * S / 4, 0); ctx.lineTo(i * S / 4, S); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, i * S / 4); ctx.lineTo(S, i * S / 4); ctx.stroke(); }
    // water stains & missing tile
    for (let i = 0; i < 5; i++) { const x = rng() * S, y = rng() * S; const g = ctx.createRadialGradient(x, y, 2, x, y, 30 + rng() * 60); g.addColorStop(0, 'rgba(70,52,26,0.6)'); g.addColorStop(0.6, 'rgba(60,46,24,0.3)'); g.addColorStop(1, 'rgba(60,46,24,0)'); ctx.fillStyle = g; ctx.fillRect(x - 100, y - 100, 200, 200); }
    ctx.fillStyle = 'rgba(6,8,8,0.92)'; ctx.fillRect(S * 0.25 + 4, S * 0.5 + 4, S / 4 - 8, S / 4 - 8);
  } else {
    for (let i = 0; i < 8; i++) crack(ctx, rng() * S, rng() * S, 60 + rng() * 160, rng() * 6.28, 'rgba(8,8,8,0.8)', 1.6 + rng() * 2, rng, 0.8);
    for (let i = 0; i < 10; i++) blob(ctx, rng() * S, rng() * S, 16 + rng() * 40, 12 + rng() * 30, `rgba(20,24,20,${0.2 + rng() * 0.3})`, rng, 9);
  }
  const b = paintGray(cBump, seed + 2, 8, 128, 50, 4);
  return { map: canvasTexture(cMap, { srgb: true, repeat: [1, 1] }), bumpMap: canvasTexture(cBump, { srgb: false, repeat: [1, 1] }) };
}

// ---- detailed prop textures
function makeLockerMaps() {
  const W = 256, H = 512;
  const cMap = makeCanvas(W, H), cBump = makeCanvas(W, H), cRough = makeCanvas(W, H);
  const rng = makeRng(501);
  const ctx = paintNoise(cMap, [[0, [30, 46, 42]], [0.4, [58, 82, 72]], [0.72, [88, 110, 92]], [1, [122, 136, 110]]], { seed: 501, scale: 4, oct: 4 });
  // rust streaks
  for (let i = 0; i < 16; i++) {
    const x = rng() * W, y = rng() * H * 0.8, len = 20 + rng() * 120;
    const g = ctx.createLinearGradient(x, y, x, y + len);
    g.addColorStop(0, `rgba(${96 + rng() * 30 | 0},${44 + rng() * 16 | 0},14,${0.45 + rng() * 0.35})`); g.addColorStop(1, 'rgba(80,36,12,0)');
    ctx.fillStyle = g; ctx.fillRect(x - 3 - rng() * 5, y, 6 + rng() * 10, len);
  }
  for (let i = 0; i < 10; i++) blob(ctx, rng() * W, H * 0.6 + rng() * H * 0.4, 8 + rng() * 26, 6 + rng() * 20, `rgba(88,42,16,${0.3 + rng() * 0.3})`, rng, 8);
  // vents (5 slots near the top)
  ctx.fillStyle = 'rgba(4,6,6,0.95)';
  for (let i = 0; i < 6; i++) { ctx.fillRect(W * 0.24, H * 0.10 + i * 15, W * 0.52, 6); }
  ctx.strokeStyle = 'rgba(150,164,140,0.25)'; ctx.lineWidth = 2;
  for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.moveTo(W * 0.24, H * 0.10 + i * 15 + 7); ctx.lineTo(W * 0.76, H * 0.10 + i * 15 + 7); ctx.stroke(); }
  // dents & scratches
  for (let i = 0; i < 24; i++) { ctx.strokeStyle = `rgba(170,176,152,${0.1 + rng() * 0.2})`; ctx.lineWidth = 1; ctx.beginPath(); const x = rng() * W, y = rng() * H; ctx.moveTo(x, y); ctx.lineTo(x + (rng() - 0.5) * 40, y + (rng() - 0.5) * 12); ctx.stroke(); }
  // handle & lock
  ctx.fillStyle = '#1b1f1e'; ctx.fillRect(W * 0.78, H * 0.46, W * 0.07, H * 0.08);
  ctx.fillStyle = '#0c0f0f'; ctx.beginPath(); ctx.arc(W * 0.815, H * 0.43, 5, 0, Math.PI * 2); ctx.fill();
  // edge frame
  ctx.strokeStyle = 'rgba(10,14,12,0.8)'; ctx.lineWidth = 8; ctx.strokeRect(4, 4, W - 8, H - 8);

  const b = paintGray(cBump, 503, 8, 128, 40, 4);
  b.fillStyle = 'rgba(10,10,10,0.95)';
  for (let i = 0; i < 6; i++) b.fillRect(W * 0.24, H * 0.10 + i * 15, W * 0.52, 6);
  b.strokeStyle = 'rgba(10,10,10,0.9)'; b.lineWidth = 10; b.strokeRect(5, 5, W - 10, H - 10);
  b.fillStyle = 'rgba(220,220,220,0.7)'; b.fillRect(W * 0.78, H * 0.46, W * 0.07, H * 0.08);
  const r = paintGray(cRough, 505, 5, 140, 50, 4);
  r.fillStyle = 'rgba(210,210,210,0.6)';
  for (let i = 0; i < 12; i++) r.fillRect(rng() * W, rng() * H, 8 + rng() * 20, 14 + rng() * 40);
  return { map: canvasTexture(cMap, { srgb: true }), bumpMap: canvasTexture(cBump, { srgb: false }), roughnessMap: canvasTexture(cRough, { srgb: false }) };
}

function makeBlackboardTexture() {
  const W = 1024, H = 384;
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');
  const rng = makeRng(601);
  paintNoise(c, [[0, [14, 26, 22]], [0.5, [24, 40, 34]], [1, [38, 56, 48]]], { seed: 601, scale: 5, oct: 4, alpha: 0.9 });
  // chalk dust smears
  for (let i = 0; i < 26; i++) {
    const x = rng() * W, y = rng() * H, w = 60 + rng() * 200;
    ctx.fillStyle = `rgba(200,210,200,${0.03 + rng() * 0.05})`;
    ctx.fillRect(x, y, w, 8 + rng() * 18);
  }
  ctx.fillStyle = 'rgba(224,226,214,0.82)';
  ctx.font = 'bold 46px "Nanum Pen Script","Apple SD Gothic Neo","Malgun Gothic",sans-serif';
  ctx.fillText('3월 17일  월요일', 48, 78);
  ctx.font = 'bold 36px "Nanum Pen Script","Apple SD Gothic Neo","Malgun Gothic",sans-serif';
  ctx.fillStyle = 'rgba(214,218,204,0.72)';
  ctx.fillText('오늘의 숙제: 가족 소개하기', 52, 146);
  ctx.fillStyle = 'rgba(214,120,120,0.78)';
  ctx.font = 'bold 40px "Nanum Pen Script","Apple SD Gothic Neo","Malgun Gothic",sans-serif';
  ctx.fillText('동생을 찾습니다 — 3살, 노란 우비', 300, 232);
  ctx.fillStyle = 'rgba(224,226,214,0.6)';
  ctx.font = '30px "Nanum Pen Script","Apple SD Gothic Neo","Malgun Gothic",sans-serif';
  ctx.fillText('혼자 학교에 들어갔습니다.  선생님께 알리지 말 것.', 330, 286);
  // stick figure child holding an adult's hand, then erased child
  ctx.strokeStyle = 'rgba(230,230,220,0.7)'; ctx.lineWidth = 4;
  const drawPerson = (x, y, s) => { ctx.beginPath(); ctx.arc(x, y, 12 * s, 0, 6.28); ctx.stroke(); ctx.beginPath(); ctx.moveTo(x, y + 12 * s); ctx.lineTo(x, y + 54 * s); ctx.moveTo(x - 20 * s, y + 26 * s); ctx.lineTo(x + 20 * s, y + 26 * s); ctx.moveTo(x, y + 54 * s); ctx.lineTo(x - 16 * s, y + 84 * s); ctx.moveTo(x, y + 54 * s); ctx.lineTo(x + 16 * s, y + 84 * s); ctx.stroke(); };
  drawPerson(140, 220, 1.15);
  drawPerson(210, 290, 0.72);
  ctx.strokeStyle = 'rgba(14,24,20,0.85)'; ctx.lineWidth = 16;
  ctx.beginPath(); ctx.moveTo(190, 250); ctx.lineTo(236, 350); ctx.stroke(); // erased scribble over the child
  return canvasTexture(c, { srgb: true });
}

function makeBulletinTexture() {
  const W = 1024, H = 640;
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');
  const rng = makeRng(611);
  paintNoise(c, [[0, [56, 40, 24]], [0.5, [92, 68, 42]], [1, [124, 96, 62]]], { seed: 611, scale: 6, oct: 4 });
  for (let i = 0; i < 400; i++) { ctx.fillStyle = `rgba(${rng() < 0.5 ? '20,12,6' : '170,130,80'},0.25)`; ctx.fillRect(rng() * W, rng() * H, 2, 2); }
  const paper = (x, y, w, h, rot, color = '#ddd6c2') => {
    ctx.save(); ctx.translate(x + w / 2, y + h / 2); ctx.rotate(rot);
    ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.fillRect(-w / 2 + 5, -h / 2 + 6, w, h);
    ctx.fillStyle = color; ctx.fillRect(-w / 2, -h / 2, w, h);
    // torn corner
    ctx.fillStyle = '#4a341e'; ctx.beginPath(); ctx.moveTo(w / 2, -h / 2); ctx.lineTo(w / 2 - 26, -h / 2); ctx.lineTo(w / 2, -h / 2 + 26); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#9e2a2a'; ctx.beginPath(); ctx.arc(0, -h / 2 + 16, 6, 0, 6.28); ctx.fill();
    ctx.restore();
    return { x, y, w, h, rot };
  };
  // "MISSING" child poster
  paper(60, 50, 300, 420, -0.03, '#e4dcc8');
  ctx.save(); ctx.translate(210, 260); ctx.rotate(-0.03);
  ctx.fillStyle = '#7a1414'; ctx.font = 'bold 58px "Apple SD Gothic Neo","Malgun Gothic",sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('찾아주세요', 0, -130);
  ctx.fillStyle = '#2a2620'; ctx.font = '26px "Apple SD Gothic Neo","Malgun Gothic",sans-serif';
  ctx.fillText('3살 · 남아 · 노란 우비', 0, 146);
  ctx.fillText('마지막 목격: 야간 학교 정문', 0, 180);
  // crude crayon drawing of the child
  ctx.strokeStyle = '#2a2620'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(0, -30, 34, 0, 6.28); ctx.stroke();
  ctx.fillStyle = '#d8b21a'; ctx.beginPath(); ctx.moveTo(-34, 4); ctx.lineTo(34, 4); ctx.lineTo(48, 108); ctx.lineTo(-48, 108); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#2a2620'; ctx.beginPath(); ctx.arc(-12, -36, 5, 0, 6.28); ctx.fill(); ctx.beginPath(); ctx.arc(12, -36, 5, 0, 6.28); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-10, -18); ctx.quadraticCurveTo(0, -8, 10, -18); ctx.stroke();
  ctx.restore();
  // timetable
  paper(400, 40, 260, 300, 0.04, '#d6d8cc');
  ctx.save(); ctx.translate(530, 190); ctx.rotate(0.04);
  ctx.fillStyle = '#1e2a3a'; ctx.font = 'bold 30px "Apple SD Gothic Neo","Malgun Gothic",sans-serif'; ctx.textAlign = 'center'; ctx.fillText('시간표', 0, -110);
  ctx.font = '20px "Apple SD Gothic Neo","Malgun Gothic",sans-serif'; ctx.fillStyle = '#333';
  ['1교시 국어', '2교시 수학', '3교시 미술', '4교시 과학', '야간 자율학습 — 금지'].forEach((t, i) => ctx.fillText(t, 0, -66 + i * 36));
  ctx.restore();
  // school notice
  paper(700, 70, 280, 240, -0.02, '#cfc7ae');
  ctx.save(); ctx.translate(840, 190); ctx.rotate(-0.02);
  ctx.fillStyle = '#5a1010'; ctx.font = 'bold 34px "Apple SD Gothic Neo","Malgun Gothic",sans-serif'; ctx.textAlign = 'center'; ctx.fillText('야간 개방 금지', 0, -64);
  ctx.fillStyle = '#333'; ctx.font = '22px "Apple SD Gothic Neo","Malgun Gothic",sans-serif';
  ctx.fillText('해가 진 뒤에는 절대', 0, -16); ctx.fillText('학교에 남지 마십시오.', 0, 18); ctx.fillText('— 교장 —', 0, 68);
  ctx.restore();
  // child's drawing torn half pinned below
  paper(430, 380, 300, 220, 0.03, '#e9e2cf');
  ctx.save(); ctx.translate(580, 490); ctx.rotate(0.03);
  ctx.fillStyle = '#333'; ctx.font = '22px "Apple SD Gothic Neo","Malgun Gothic",sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('그림일기 — 3월 17일', 0, -70);
  ctx.strokeStyle = '#333'; ctx.lineWidth = 4;
  // black long-haired figure
  ctx.fillStyle = '#1a1a1a'; ctx.beginPath(); ctx.ellipse(40, -10, 22, 40, 0, 0, 6.28); ctx.fill();
  ctx.fillRect(18, -42, 44, 30);
  ctx.strokeStyle = '#1a1a1a'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(40, 30); ctx.lineTo(40, 74); ctx.lineTo(26, 92); ctx.moveTo(40, 74); ctx.lineTo(54, 92); ctx.stroke();
  ctx.fillStyle = '#b31c1c'; ctx.beginPath(); ctx.arc(34, -4, 4, 0, 6.28); ctx.fill(); ctx.beginPath(); ctx.arc(46, -4, 4, 0, 6.28); ctx.fill();
  // small child
  ctx.strokeStyle = '#333'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(-60, 26, 12, 0, 6.28); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-60, 38); ctx.lineTo(-60, 72); ctx.moveTo(-74, 52); ctx.lineTo(-46, 52); ctx.stroke();
  ctx.restore();
  return canvasTexture(c, { srgb: true });
}

function makeWoodMaps(tint = [82, 56, 32]) {
  const S = 256;
  const cMap = makeCanvas(S), cBump = makeCanvas(S);
  const rng = makeRng(701);
  const t = tint;
  const ctx = paintNoise(cMap, [[0, [t[0] * 0.5, t[1] * 0.5, t[2] * 0.5]], [0.5, t], [1, [t[0] * 1.5, t[1] * 1.5, t[2] * 1.5]]], { seed: 701, scale: 2.5, oct: 4 });
  for (let i = 0; i < 26; i++) {
    ctx.strokeStyle = `rgba(20,10,4,${0.2 + rng() * 0.35})`; ctx.lineWidth = 1 + rng() * 2;
    const y = rng() * S; ctx.beginPath(); ctx.moveTo(0, y);
    ctx.bezierCurveTo(S * 0.3, y + (rng() - 0.5) * 20, S * 0.7, y + (rng() - 0.5) * 20, S, y + (rng() - 0.5) * 10); ctx.stroke();
  }
  crack(ctx, rng() * S, 0, S, Math.PI / 2 + (rng() - 0.5) * 0.2, 'rgba(10,6,4,0.7)', 1.5, rng, 0.4);
  const b = paintGray(cBump, 703, 6, 128, 46, 4);
  return { map: canvasTexture(cMap, { srgb: true }), bumpMap: canvasTexture(cBump, { srgb: false }) };
}

function makeMetalMaps(base = [70, 78, 80], rust = 0.5, seed = 801) {
  const S = 256;
  const cMap = makeCanvas(S), cRough = makeCanvas(S);
  const rng = makeRng(seed);
  const ctx = paintNoise(cMap, [[0, [base[0] * 0.45, base[1] * 0.45, base[2] * 0.45]], [0.5, base], [1, [base[0] * 1.35, base[1] * 1.35, base[2] * 1.35]]], { seed, scale: 6, oct: 4 });
  for (let i = 0; i < 4 + rust * 26; i++) {
    const x = rng() * S, y = rng() * S;
    blob(ctx, x, y, 4 + rng() * 22, 3 + rng() * 16, `rgba(${110 + rng() * 40 | 0},${52 + rng() * 20 | 0},16,${0.3 + rng() * 0.45})`, rng, 8);
    if (rng() < 0.4) { const g = ctx.createLinearGradient(x, y, x, y + 60); g.addColorStop(0, 'rgba(96,44,14,0.65)'); g.addColorStop(1, 'rgba(96,44,14,0)'); ctx.fillStyle = g; ctx.fillRect(x - 3, y, 6, 60); }
  }
  for (let i = 0; i < 20; i++) { ctx.strokeStyle = `rgba(190,200,200,${0.1 + rng() * 0.2})`; ctx.lineWidth = 1; ctx.beginPath(); const x = rng() * S, y = rng() * S; ctx.moveTo(x, y); ctx.lineTo(x + (rng() - 0.5) * 30, y + (rng() - 0.5) * 6); ctx.stroke(); }
  const r = paintGray(cRough, seed + 2, 5, 120, 50, 4);
  return { map: canvasTexture(cMap, { srgb: true }), roughnessMap: canvasTexture(cRough, { srgb: false }) };
}

function makeClothMaps(base = [190, 186, 170], stains = 0.6, seed = 901) {
  const S = 256;
  const cMap = makeCanvas(S), cBump = makeCanvas(S), cRough = makeCanvas(S);
  const rng = makeRng(seed);
  const ctx = paintNoise(cMap, [[0, [base[0] * 0.55, base[1] * 0.55, base[2] * 0.55]], [0.5, base], [1, [base[0] * 1.08, base[1] * 1.08, base[2] * 1.06]]], { seed, scale: 5, oct: 4 });
  // weave
  for (let i = 0; i < 26; i++) { ctx.strokeStyle = `rgba(0,0,0,${0.02 + rng() * 0.025})`; ctx.lineWidth = 1; if (rng() < 0.5) { const y = rng() * S; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(S, y); ctx.stroke(); } else { const x = rng() * S; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, S); ctx.stroke(); } }
  // dirt and old blood stains
  for (let i = 0; i < 6 + stains * 22; i++) {
    const x = rng() * S, y = rng() * S;
    blob(ctx, x, y, 5 + rng() * 26, 4 + rng() * 20, rng() < 0.35 ? `rgba(64,22,18,${0.3 + rng() * 0.35})` : `rgba(40,36,28,${0.2 + rng() * 0.3})`, rng, 9);
  }
  for (let i = 0; i < 6; i++) { // torn seams
    ctx.strokeStyle = 'rgba(10,8,6,0.6)'; ctx.lineWidth = 1.6; ctx.beginPath(); let x = rng() * S, y = rng() * S; ctx.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (rng() - 0.5) * 16; y += rng() * 12; ctx.lineTo(x, y); } ctx.stroke();
  }
  const b = paintGray(cBump, seed + 2, 12, 128, 40, 4);
  const r = paintGray(cRough, seed + 4, 5, 195, 28, 4);
  return { map: canvasTexture(cMap, { srgb: true }), bumpMap: canvasTexture(cBump, { srgb: false }), roughnessMap: canvasTexture(cRough, { srgb: false }) };
}

function makePaperTexture(seed = 1001, opts = {}) {
  const W = opts.w || 256, H = opts.h || 320;
  const c = makeCanvas(W, H);
  const rng = makeRng(seed);
  const ctx = paintNoise(c, [[0, [150, 142, 118]], [0.5, [206, 198, 170]], [1, [232, 226, 202]]], { seed, scale: 5, oct: 4 });
  if (opts.drawing) {
    // child's crayon drawing (each diary page differs by seed)
    ctx.strokeStyle = '#3b3530'; ctx.lineWidth = 3; ctx.lineJoin = 'round';
    const kind = opts.drawing;
    ctx.fillStyle = '#3b3530'; ctx.font = '18px "Apple SD Gothic Neo","Malgun Gothic",sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(opts.heading || '그림일기', W / 2, 28);
    ctx.strokeStyle = 'rgba(60,50,40,0.5)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(14, 40); ctx.lineTo(W - 14, 40); ctx.stroke();
    if (kind === 'page1') {
      // dark school + tiny child with yellow raincoat + long haired ghost in window
      ctx.fillStyle = '#4a4640'; ctx.fillRect(W * 0.2, H * 0.32, W * 0.6, H * 0.42);
      ctx.fillStyle = '#191919'; ctx.fillRect(W * 0.3, H * 0.42, W * 0.12, H * 0.1); ctx.fillRect(W * 0.58, H * 0.42, W * 0.12, H * 0.1);
      // ghost
      ctx.fillStyle = '#111'; ctx.beginPath(); ctx.ellipse(W * 0.64, H * 0.47, 8, 14, 0, 0, 6.28); ctx.fill(); ctx.fillRect(W * 0.64 - 8, H * 0.40, 16, 12);
      ctx.fillStyle = '#b01a1a'; ctx.beginPath(); ctx.arc(W * 0.61, H * 0.48, 2, 0, 6.28); ctx.fill(); ctx.beginPath(); ctx.arc(W * 0.67, H * 0.48, 2, 0, 6.28); ctx.fill();
      // child in yellow
      ctx.fillStyle = '#d9b41c'; ctx.beginPath(); ctx.moveTo(W * 0.34, H * 0.78); ctx.lineTo(W * 0.42, H * 0.78); ctx.lineTo(W * 0.44, H * 0.9); ctx.lineTo(W * 0.32, H * 0.9); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#2a2622'; ctx.beginPath(); ctx.arc(W * 0.38, H * 0.735, 10, 0, 6.28); ctx.fill();
      ctx.strokeStyle = '#3b3530'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(W * 0.3, H * 0.92); ctx.lineTo(W * 0.5, H * 0.92); ctx.stroke();
    } else if (kind === 'page2') {
      // lone child in front of school, an adult silhouette walking away, rain
      ctx.fillStyle = '#4a4640'; ctx.fillRect(W * 0.15, H * 0.35, W * 0.7, H * 0.38);
      ctx.fillStyle = '#161616'; ctx.beginPath(); ctx.ellipse(W * 0.28, H * 0.55, 14, 60, 0, 0, 6.28); ctx.fill(); // adult walking away
      ctx.fillStyle = '#d9b41c'; ctx.beginPath(); ctx.moveTo(W * 0.6, H * 0.68); ctx.lineTo(W * 0.68, H * 0.68); ctx.lineTo(W * 0.7, H * 0.82); ctx.lineTo(W * 0.58, H * 0.82); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#2a2622'; ctx.beginPath(); ctx.arc(W * 0.64, H * 0.64, 9, 0, 6.28); ctx.fill();
      ctx.strokeStyle = 'rgba(60,90,140,0.7)'; ctx.lineWidth = 2;
      for (let i = 0; i < 26; i++) { const x = rng() * W, y = H * 0.42 + rng() * H * 0.4; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 4, y + 14); ctx.stroke(); }
    } else {
      // torn family photo: father + older brother, the little sibling scratched out
      ctx.fillStyle = '#b9b3a2'; ctx.fillRect(W * 0.16, H * 0.34, W * 0.68, H * 0.4);
      ctx.fillStyle = '#3a3a3a'; ctx.beginPath(); ctx.arc(W * 0.36, H * 0.5, 18, 0, 6.28); ctx.fill(); ctx.fillRect(W * 0.28, H * 0.54, 16, 34);
      ctx.beginPath(); ctx.arc(W * 0.64, H * 0.52, 18, 0, 6.28); ctx.fill(); ctx.fillRect(W * 0.56, H * 0.56, 16, 34);
      ctx.strokeStyle = '#111'; ctx.lineWidth = 7;
      for (let i = 0; i < 8; i++) { ctx.beginPath(); ctx.moveTo(W * 0.46 + rng() * 14, H * 0.44 + rng() * 10); ctx.lineTo(W * 0.52 - rng() * 14, H * 0.74 - rng() * 10); ctx.stroke(); }
      ctx.fillStyle = '#8a1a1a'; ctx.font = 'bold 15px "Apple SD Gothic Neo","Malgun Gothic",sans-serif'; ctx.fillText('동생은 없어', W / 2, H * 0.86);
    }
    // tear
    ctx.fillStyle = 'rgba(60,50,40,0.35)'; ctx.beginPath(); ctx.moveTo(W, H * 0.55 + rng() * 30); ctx.lineTo(W, H); ctx.lineTo(W * 0.72, H); ctx.closePath(); ctx.fill();
  }
  return canvasTexture(c, { srgb: true });
}

function makeCanvasPainting(seed = 1101, variant = 0) {
  const W = 256, H = 320;
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');
  const rng = makeRng(seed);
  paintNoise(c, [[0, [150, 146, 134]], [0.5, [206, 200, 182]], [1, [232, 226, 208]]], { seed, scale: 5, oct: 4 });
  // smeared dark paint base
  for (let i = 0; i < 8; i++) blob(ctx, rng() * W, rng() * H, 30 + rng() * 50, 20 + rng() * 40, `rgba(${30 + rng() * 40 | 0},${30 + rng() * 30 | 0},${34 + rng() * 30 | 0},0.25)`, rng, 9);
  ctx.strokeStyle = 'rgba(28,20,24,0.8)'; ctx.lineWidth = 3;
  if (variant === 0) {
    // long haired figure with bleeding eyes painted with crude strokes
    ctx.fillStyle = 'rgba(14,12,16,0.85)'; ctx.beginPath(); ctx.ellipse(W / 2, H * 0.46, 42, 72, 0, 0, 6.28); ctx.fill();
    ctx.fillStyle = 'rgba(205,200,190,0.9)'; ctx.beginPath(); ctx.ellipse(W / 2, H * 0.47, 22, 30, 0, 0, 6.28); ctx.fill();
    ctx.fillStyle = 'rgba(12,10,14,0.95)'; ctx.beginPath(); ctx.ellipse(W / 2 - 9, H * 0.46, 5, 8, 0, 0, 6.28); ctx.fill(); ctx.beginPath(); ctx.ellipse(W / 2 + 9, H * 0.46, 5, 8, 0, 0, 6.28); ctx.fill();
    ctx.strokeStyle = 'rgba(150,16,20,0.9)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(W / 2 - 9, H * 0.48); ctx.lineTo(W / 2 - 11, H * 0.62); ctx.stroke(); ctx.beginPath(); ctx.moveTo(W / 2 + 9, H * 0.48); ctx.lineTo(W / 2 + 10, H * 0.58); ctx.stroke();
    // body strokes
    ctx.fillStyle = 'rgba(200,200,196,0.75)'; ctx.beginPath(); ctx.moveTo(W * 0.3, H * 0.9); ctx.lineTo(W * 0.42, H * 0.58); ctx.lineTo(W * 0.58, H * 0.58); ctx.lineTo(W * 0.7, H * 0.9); ctx.closePath(); ctx.fill();
  } else if (variant === 1) {
    // smiling student: wide red smile on white face
    ctx.fillStyle = 'rgba(214,208,196,0.95)'; ctx.beginPath(); ctx.ellipse(W / 2, H * 0.44, 34, 44, 0, 0, 6.28); ctx.fill();
    ctx.fillStyle = 'rgba(16,12,14,0.9)'; ctx.beginPath(); ctx.ellipse(W / 2, H * 0.36, 36, 26, 0, 0, 6.28); ctx.fill(); ctx.fillRect(W / 2 - 36, H * 0.3, 72, 40);
    ctx.fillStyle = 'rgba(8,8,10,0.95)'; ctx.beginPath(); ctx.ellipse(W / 2 - 12, H * 0.44, 6, 9, 0, 0, 6.28); ctx.fill(); ctx.beginPath(); ctx.ellipse(W / 2 + 12, H * 0.44, 6, 9, 0, 0, 6.28); ctx.fill();
    ctx.strokeStyle = 'rgba(160,18,22,0.95)'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(W / 2, H * 0.5, 30, 0.15, Math.PI - 0.15); ctx.stroke();
  } else {
    // bent neck figure — dark silhouette against grey
    ctx.fillStyle = 'rgba(12,14,18,0.9)'; ctx.beginPath(); ctx.moveTo(W * 0.32, H * 0.92); ctx.lineTo(W * 0.38, H * 0.52); ctx.lineTo(W * 0.62, H * 0.52); ctx.lineTo(W * 0.68, H * 0.92); ctx.closePath(); ctx.fill();
    ctx.save(); ctx.translate(W / 2 + 6, H * 0.44); ctx.rotate(0.9); ctx.beginPath(); ctx.ellipse(0, 0, 26, 32, 0, 0, 6.28); ctx.fill(); ctx.restore();
    ctx.fillStyle = 'rgba(200,198,190,0.85)'; ctx.beginPath(); ctx.arc(W / 2 - 10, H * 0.4, 3, 0, 6.28); ctx.fill(); ctx.beginPath(); ctx.arc(W / 2 + 2, H * 0.4, 3, 0, 6.28); ctx.fill();
  }
  // paint drips
  for (let i = 0; i < 5; i++) drip(ctx, rng() * W, H * (0.5 + rng() * 0.2), 20 + rng() * 60, 3 + rng() * 2, 'rgba(110,18,20,0.65)', rng);
  // canvas weave
  for (let i = 0; i < 60; i++) { ctx.strokeStyle = 'rgba(0,0,0,0.04)'; ctx.beginPath(); const y = rng() * H; ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
  return canvasTexture(c, { srgb: true });
}

function makeMirrorTexture() {
  const S = 512;
  const c = makeCanvas(S);
  const ctx = c.getContext('2d');
  const rng = makeRng(1201);
  const g = ctx.createLinearGradient(0, 0, S, S);
  g.addColorStop(0, '#16242c'); g.addColorStop(0.45, '#3c5a64'); g.addColorStop(0.6, '#1a2a32'); g.addColorStop(1, '#0a1218');
  ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
  // grime & fog
  for (let i = 0; i < 40; i++) blob(ctx, rng() * S, rng() * S, 10 + rng() * 50, 10 + rng() * 40, `rgba(140,160,150,${0.03 + rng() * 0.08})`, rng, 9);
  for (let i = 0; i < 12; i++) blob(ctx, rng() * S, rng() * S, 8 + rng() * 30, 8 + rng() * 24, `rgba(30,34,30,${0.15 + rng() * 0.25})`, rng, 8);
  // cracks
  crack(ctx, S * 0.22, 0, 300, 1.2, 'rgba(230,240,240,0.6)', 2.2, rng, 0.8);
  crack(ctx, S * 0.4, S * 0.36, 200, 0.6, 'rgba(230,240,240,0.5)', 1.8, rng, 0.8);
  crack(ctx, S * 0.4, S * 0.36, 180, 2.2, 'rgba(230,240,240,0.45)', 1.6, rng, 0.8);
  // blood handprint smeared from inside
  ctx.fillStyle = 'rgba(98,10,14,0.72)';
  ctx.beginPath(); ctx.ellipse(S * 0.62, S * 0.56, 34, 42, 0.2, 0, 6.28); ctx.fill();
  for (let f = 0; f < 5; f++) { ctx.beginPath(); ctx.ellipse(S * 0.62 + (f - 2) * 15, S * 0.44 - Math.abs(f - 2) * 6, 6, 22, (f - 2) * 0.15, 0, 6.28); ctx.fill(); }
  // smeared drag mark down
  const sg = ctx.createLinearGradient(S * 0.62, S * 0.6, S * 0.62, S);
  sg.addColorStop(0, 'rgba(98,10,14,0.55)'); sg.addColorStop(1, 'rgba(98,10,14,0)');
  ctx.fillStyle = sg; ctx.fillRect(S * 0.56, S * 0.6, S * 0.12, S * 0.4);
  // faint hangul scrawl (condensation)
  ctx.fillStyle = 'rgba(220,232,228,0.4)'; ctx.font = 'bold 54px "Nanum Pen Script","Apple SD Gothic Neo","Malgun Gothic",sans-serif'; ctx.fillText('오빠', S * 0.12, S * 0.84);
  return canvasTexture(c, { srgb: true });
}

function makeDoorTexture(seed = 1301, base = [62, 48, 34], label = '') {
  const W = 256, H = 512;
  const c = makeCanvas(W, H);
  const ctx = paintNoise(c, [[0, [base[0] * 0.5, base[1] * 0.5, base[2] * 0.5]], [0.5, base], [1, [base[0] * 1.4, base[1] * 1.4, base[2] * 1.4]]], { seed, scale: 3, oct: 4 });
  const rng = makeRng(seed);
  // recessed panels
  ctx.strokeStyle = 'rgba(10,8,6,0.7)'; ctx.lineWidth = 6;
  ctx.strokeRect(W * 0.14, H * 0.08, W * 0.72, H * 0.36); ctx.strokeRect(W * 0.14, H * 0.52, W * 0.72, H * 0.38);
  ctx.strokeStyle = 'rgba(200,190,170,0.12)'; ctx.lineWidth = 2;
  ctx.strokeRect(W * 0.16, H * 0.09, W * 0.68, H * 0.34); ctx.strokeRect(W * 0.16, H * 0.53, W * 0.68, H * 0.36);
  // peeling paint
  for (let i = 0; i < 14; i++) blob(ctx, rng() * W, rng() * H, 6 + rng() * 22, 4 + rng() * 16, `rgba(120,116,104,${0.25 + rng() * 0.3})`, rng, 8);
  // scratches & dark hand marks
  for (let i = 0; i < 18; i++) { ctx.strokeStyle = `rgba(16,12,10,${0.25 + rng() * 0.3})`; ctx.lineWidth = 1 + rng() * 1.5; const x = W * 0.2 + rng() * W * 0.6, y = H * 0.55 + rng() * H * 0.3; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (rng() - 0.5) * 30, y + 10 + rng() * 40); ctx.stroke(); }
  // handle
  ctx.fillStyle = '#9aa0a0'; ctx.beginPath(); ctx.ellipse(W * 0.84, H * 0.52, 9, 9, 0, 0, 6.28); ctx.fill();
  ctx.fillStyle = '#3a3f40'; ctx.fillRect(W * 0.81, H * 0.52, 14, 26);
  if (label) {
    ctx.fillStyle = '#cfc8b4'; ctx.fillRect(W * 0.28, H * 0.2, W * 0.44, H * 0.1);
    ctx.strokeStyle = '#2a2620'; ctx.lineWidth = 2; ctx.strokeRect(W * 0.28, H * 0.2, W * 0.44, H * 0.1);
    ctx.fillStyle = '#1e1a16'; ctx.font = 'bold 30px "Apple SD Gothic Neo","Malgun Gothic",sans-serif'; ctx.textAlign = 'center'; ctx.fillText(label, W * 0.5, H * 0.275);
  }
  return canvasTexture(c, { srgb: true });
}

function makeConcreteMaps(seed = 1401) {
  const S = 512;
  const cMap = makeCanvas(S), cBump = makeCanvas(S);
  const rng = makeRng(seed);
  const ctx = paintNoise(cMap, [[0, [26, 28, 30]], [0.4, [54, 58, 58]], [0.75, [82, 86, 80]], [1, [108, 110, 100]]], { seed, scale: 4, oct: 5, warp: 0.35 });
  for (let i = 0; i < 10; i++) crack(ctx, rng() * S, rng() * S, 60 + rng() * 180, rng() * 6.28, 'rgba(6,6,8,0.8)', 1.5 + rng() * 2, rng, 0.8);
  for (let i = 0; i < 16; i++) blob(ctx, rng() * S, rng() * S, 10 + rng() * 36, 8 + rng() * 26, `rgba(24,34,24,${0.2 + rng() * 0.3})`, rng, 8); // moss
  for (let i = 0; i < 8; i++) blob(ctx, rng() * S, rng() * S, 8 + rng() * 24, 6 + rng() * 16, `rgba(58,12,12,${0.25 + rng() * 0.3})`, rng, 8); // old blood
  const b = paintGray(cBump, seed + 2, 9, 128, 50, 4);
  return { map: canvasTexture(cMap, { srgb: true }), bumpMap: canvasTexture(cBump, { srgb: false }) };
}

function makeBloodDecal() {
  const S = 256;
  const c = makeCanvas(S);
  const ctx = c.getContext('2d');
  const rng = makeRng(1501);
  ctx.clearRect(0, 0, S, S);
  blob(ctx, S / 2, S / 2, 46, 34, 'rgba(72,8,12,0.85)', rng, 14);
  splatter(ctx, S / 2, S / 2, 100, 46, 'rgba(84,8,12,0.8)', rng);
  for (let i = 0; i < 6; i++) drip(ctx, S / 2 + (rng() - 0.5) * 80, S / 2, 20 + rng() * 50, 3 + rng() * 3, 'rgba(76,8,12,0.8)', rng);
  return canvasTexture(c, { srgb: true });
}

// Wax-crayon drawing helper: grainy strokes with uneven pressure, paper tooth, overlapping passes.
export function crayonStroke(ctx, pts, color, width, rng, passes = 2) {
  const [r, g, b] = color;
  for (let pass = 0; pass < passes; pass++) {
    for (let i = 0; i < pts.length - 1; i++) {
      const [x1, y1] = pts[i], [x2, y2] = pts[i + 1];
      const segs = Math.max(2, Math.floor(Math.hypot(x2 - x1, y2 - y1) / 3));
      for (let k = 0; k < segs; k++) {
        const t = k / segs;
        const x = x1 + (x2 - x1) * t + (rng() - 0.5) * 2.2;
        const y = y1 + (y2 - y1) * t + (rng() - 0.5) * 2.2;
        const pressure = 0.35 + rng() * 0.65;
        const w = width * (0.6 + rng() * 0.7) * (pass ? 0.8 : 1);
        // wax grain: many tiny speckles instead of a solid line
        for (let d = 0; d < 5; d++) {
          const ox = (rng() - 0.5) * w, oy = (rng() - 0.5) * w;
          ctx.fillStyle = `rgba(${r},${g},${b},${0.12 + pressure * 0.34})`;
          ctx.beginPath(); ctx.arc(x + ox, y + oy, 0.7 + rng() * (w * 0.36), 0, Math.PI * 2); ctx.fill();
        }
      }
    }
  }
}
export function crayonFill(ctx, x0, y0, x1, y1, color, rng, density = 1) {
  const [r, g, b] = color;
  const n = Math.floor((x1 - x0) * (y1 - y0) / 18 * density);
  for (let i = 0; i < n; i++) {
    const x = x0 + rng() * (x1 - x0), y = y0 + rng() * (y1 - y0);
    // scribble bias: diagonal strokes
    const len = 3 + rng() * 9;
    ctx.strokeStyle = `rgba(${r},${g},${b},${0.1 + rng() * 0.3})`;
    ctx.lineWidth = 1 + rng() * 3.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + len * 0.7, y - len * 0.5 + (rng() - 0.5) * 3); ctx.stroke();
  }
}
export function paperFoldTexture(ctx, W, H, rng) {
  // folded paper: crease lines with light highlight & dark shadow, worn edges, tape marks
  const creases = [[W * 0.5, 0, W * 0.5 + (rng() - 0.5) * 14, H], [0, H * 0.48, W, H * 0.48 + (rng() - 0.5) * 12]];
  for (const [x1, y1, x2, y2] of creases) {
    ctx.strokeStyle = 'rgba(255,252,240,0.55)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x1 - 1, y1); ctx.lineTo(x2 - 1, y2); ctx.stroke();
    ctx.strokeStyle = 'rgba(40,34,24,0.26)'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(x1 + 1.5, y1); ctx.lineTo(x2 + 1.5, y2); ctx.stroke();
  }
  // yellowed edges & water stain
  const g = ctx.createRadialGradient(W * 0.5, H * 0.5, Math.min(W, H) * 0.3, W * 0.5, H * 0.5, Math.max(W, H) * 0.68);
  g.addColorStop(0, 'rgba(120,96,50,0)'); g.addColorStop(1, 'rgba(120,96,50,0.32)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // tape strips at top corners
  for (const tx of [W * 0.12, W * 0.88]) {
    ctx.save(); ctx.translate(tx, 10); ctx.rotate((rng() - 0.5) * 0.3);
    ctx.fillStyle = 'rgba(210,196,150,0.55)'; ctx.fillRect(-26, -9, 52, 18);
    ctx.fillStyle = 'rgba(120,100,60,0.25)'; ctx.fillRect(-26, 5, 52, 4);
    ctx.restore();
  }
  // paper tooth noise
  for (let i = 0; i < 2600; i++) {
    ctx.fillStyle = `rgba(${rng() < 0.5 ? '255,250,235' : '60,50,36'},${0.03 + rng() * 0.05})`;
    ctx.fillRect(rng() * W, rng() * H, 1.5, 1.5);
  }
}
// A child's wax-crayon drawing with one figure whose eyes are violently blacked out.
export function makeCrayonDrawing({ seed = 1, w = 512, h = 640, title = '', figures = 2, blackEyes = true, note = '' } = {}) {
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  const rng = makeRng(seed);
  // parchment / drawing paper
  ctx.fillStyle = '#d9cfb4'; ctx.fillRect(0, 0, w, h);
  paintNoise(c, [[0, [196, 184, 154]], [0.5, [218, 207, 180]], [1, [232, 222, 196]]], { seed: seed + 11, scale: 3, oct: 4, alpha: 0.55 });
  paperFoldTexture(ctx, w, h, rng);
  const W = w, H = h;
  const yellow = [212, 176, 52], blue = [74, 108, 160], red = [176, 72, 66], green = [92, 132, 84], brown = [122, 86, 56], black = [24, 22, 24], grey = [110, 110, 112];
  // sun (crayon spiral sun with rays)
  {
    const sx = W * 0.18, sy = H * 0.16, r = W * 0.07;
    const ring = []; for (let i = 0; i <= 26; i++) { const a = i / 26 * Math.PI * 2 * 1.6; const rr = r * (0.55 + 0.45 * i / 26); ring.push([sx + Math.cos(a) * rr, sy + Math.sin(a) * rr]); }
    crayonStroke(ctx, ring, yellow, 12, rng, 2);
    for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; crayonStroke(ctx, [[sx + Math.cos(a) * r * 1.2, sy + Math.sin(a) * r * 1.2], [sx + Math.cos(a) * r * 1.8, sy + Math.sin(a) * r * 1.8]], yellow, 9, rng, 1); }
  }
  // school building across the top
  {
    const bx = W * 0.34, by = H * 0.22, bw = W * 0.5, bh = H * 0.2;
    const rect = [[bx, by], [bx + bw, by], [bx + bw, by + bh], [bx, by + bh], [bx, by]];
    crayonStroke(ctx, rect, brown, 11, rng, 2);
    crayonFill(ctx, bx + 10, by + 10, bx + bw - 10, by + bh - 10, [150, 130, 96], rng, 0.45);
    // windows
    for (let i = 0; i < 4; i++) { const wx = bx + 18 + i * (bw - 36) / 4; crayonStroke(ctx, [[wx, by + 22], [wx + 34, by + 22], [wx + 34, by + 52], [wx, by + 52], [wx, by + 22]], blue, 7, rng, 1); }
    // roof triangle
    crayonStroke(ctx, [[bx - 14, by], [bx + bw / 2, by - bh * 0.55], [bx + bw + 14, by]], red, 10, rng, 2);
  }
  // ground line
  crayonStroke(ctx, [[40, H * 0.82], [W - 40, H * 0.82 + 8]], green, 14, rng, 2);
  crayonFill(ctx, 60, H * 0.83, W - 60, H - 50, [120, 148, 96], rng, 0.5);
  // figures
  const positions = figures === 1
    ? [[W * 0.55, H * 0.56, 1.0]]
    : figures === 2
      ? [[W * 0.36, H * 0.52, 1.15], [W * 0.66, H * 0.58, 0.82]]
      : [[W * 0.28, H * 0.5, 1.05], [W * 0.52, H * 0.54, 0.95], [W * 0.74, H * 0.6, 0.78]];
  positions.forEach(([fx, fy, s], idx) => {
    const headR = 40 * s;
    // body coat
    const coatCol = idx === positions.length - 1 ? yellow : (idx === 0 ? blue : red);
    const body = [[fx - 34 * s, fy + 140 * s], [fx - 26 * s, fy + headR * 1.1], [fx + 26 * s, fy + headR * 1.1], [fx + 36 * s, fy + 140 * s], [fx - 34 * s, fy + 140 * s]];
    crayonStroke(ctx, body, coatCol, 12 * s, rng, 2);
    crayonFill(ctx, fx - 28 * s, fy + headR * 1.2, fx + 28 * s, fy + 132 * s, coatCol, rng, 1.2);
    // head circle (rough, multiple passes)
    const headPts = []; for (let i = 0; i <= 30; i++) { const a = i / 30 * Math.PI * 2; const rr = headR * (0.9 + rng() * 0.16); headPts.push([fx + Math.cos(a) * rr, fy + Math.sin(a) * rr]); }
    crayonStroke(ctx, headPts, black, 9 * s, rng, 2);
    // arms & legs
    crayonStroke(ctx, [[fx - 26 * s, fy + headR * 1.6], [fx - 66 * s, fy + headR * 1.9], [fx - 72 * s, fy + headR * 2.6]], coatCol, 11 * s, rng, 2);
    if (idx < positions.length - 1) {
      // holding hands with next figure
      const nx = positions[idx + 1][0], ny = positions[idx + 1][1];
      crayonStroke(ctx, [[fx + 26 * s, fy + headR * 1.6], [(fx + nx) / 2, (fy + ny) / 2 + headR * 2.1], [nx - 24 * positions[idx + 1][2], ny + headR * 2.0]], brown, 9 * s, rng, 2);
    } else {
      crayonStroke(ctx, [[fx + 26 * s, fy + headR * 1.6], [fx + 70 * s, fy + headR * 1.8]], coatCol, 11 * s, rng, 2);
    }
    crayonStroke(ctx, [[fx - 14 * s, fy + 140 * s], [fx - 22 * s, fy + 190 * s]], black, 9 * s, rng, 1);
    crayonStroke(ctx, [[fx + 14 * s, fy + 140 * s], [fx + 24 * s, fy + 190 * s]], black, 9 * s, rng, 1);
    // hair scribble
    for (let i = 0; i < 14; i++) { const a = Math.PI + rng() * Math.PI; const r0 = headR * 0.55, r1 = headR * 1.05; crayonStroke(ctx, [[fx + Math.cos(a) * r0, fy + Math.sin(a) * r0], [fx + Math.cos(a) * r1, fy + Math.sin(a) * r1]], black, 6 * s, rng, 1); }
    // mouth
    crayonStroke(ctx, [[fx - 12 * s, fy + headR * 0.5], [fx, fy + headR * 0.62], [fx + 12 * s, fy + headR * 0.5]], black, 5 * s, rng, 1);
    // eyes
    if (blackEyes && idx === positions.length - 1) {
      // the small child's eyes — violently scribbled over in black wax, pressed hard into the paper
      const ey = fy - headR * 0.08;
      for (const sx of [-1, 1]) {
        const ex = fx + sx * headR * 0.34;
        const patch = [[ex - 14 * s, ey - 9 * s], [ex + 13 * s, ey - 10 * s], [ex + 15 * s, ey + 9 * s], [ex - 13 * s, ey + 10 * s], [ex - 14 * s, ey - 9 * s]];
        for (let k = 0; k < 6; k++) crayonStroke(ctx, patch.map(([px, py]) => [px + (rng() - 0.5) * 8, py + (rng() - 0.5) * 8]), black, 16 * s, rng, 2);
        // heavy pressed core
        for (let k = 0; k < 22; k++) {
          ctx.fillStyle = `rgba(16,14,16,${0.35 + rng() * 0.4})`;
          ctx.beginPath(); ctx.ellipse(ex + (rng() - 0.5) * 12 * s, ey + (rng() - 0.5) * 10 * s, (3 + rng() * 4) * s, (2 + rng() * 3) * s, rng() * 3, 0, 6.28); ctx.fill();
        }
        // scratch-out lines beyond the eye
        for (let k = 0; k < 4; k++) crayonStroke(ctx, [[ex - 16 * s, ey - 12 * s + k * 6 * s], [ex + 16 * s, ey - 6 * s + k * 5 * s]], black, 7 * s, rng, 1);
      }
    } else {
      // normal dot eyes (tiny pressed circle)
      for (const sx of [-1, 1]) {
        const ex = fx + sx * headR * 0.32, ey = fy - headR * 0.08;
        for (let k = 0; k < 10; k++) { ctx.fillStyle = `rgba(26,24,26,${0.4 + rng() * 0.4})`; ctx.beginPath(); ctx.arc(ex + (rng() - 0.5) * 6, ey + (rng() - 0.5) * 6, 2 + rng() * 2.4, 0, 6.28); ctx.fill(); }
      }
    }
  });
  // title + note text in shaky child's handwriting (serif/scribble)
  ctx.save();
  ctx.translate(W * 0.5, H * 0.93); ctx.rotate((rng() - 0.5) * 0.04);
  ctx.fillStyle = 'rgba(42,34,28,0.82)';
  ctx.font = `bold ${Math.round(H * 0.058)}px "Nanum Pen Script","Batang","Nanum Myeongjo","Malgun Gothic",serif`;
  ctx.textAlign = 'center';
  ctx.fillText(title || '우리 반', 0, 0);
  ctx.restore();
  if (note) {
    ctx.save(); ctx.translate(W * 0.5, H * 0.975); ctx.rotate((rng() - 0.5) * 0.03);
    ctx.fillStyle = 'rgba(120,40,40,0.7)';
    ctx.font = `bold ${Math.round(H * 0.04)}px "Nanum Pen Script","Batang",serif`; ctx.textAlign = 'center';
    ctx.fillText(note, 0, 0); ctx.restore();
  }
  // wax crumbs / smudges on the paper
  for (let i = 0; i < 90; i++) {
    ctx.fillStyle = `rgba(40,36,30,${0.04 + rng() * 0.08})`;
    ctx.beginPath(); ctx.arc(rng() * W, rng() * H, 0.8 + rng() * 3, 0, 6.28); ctx.fill();
  }
  const t = canvasTexture(c, { srgb: true });
  return t;
}
function makeChalkDoodle() {
  // Legacy single decal: wall of a child's black-eyed wax-crayon drawings (basement).
  const W = 1024, H = 512;
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, W, H);
  const rng = makeRng(1601);
  // three taped sheets
  const sheets = [
    { x: 40, y: 40, w: 280, h: 360, seed: 1611, figures: 2, title: '학교', note: '오빠랑 나' },
    { x: 372, y: 70, w: 280, h: 360, seed: 1621, figures: 1, title: '혼자 있는 방', note: '형...' },
    { x: 704, y: 40, w: 280, h: 360, seed: 1631, figures: 3, title: '가족', note: '나 빼고' }
  ];
  for (const sh of sheets) {
    ctx.save(); ctx.translate(sh.x + sh.w / 2, sh.y + sh.h / 2); ctx.rotate((rng() - 0.5) * 0.06);
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(-sh.w / 2 + 5, -sh.h / 2 + 7, sh.w, sh.h);
    ctx.drawImage(makeCrayonDrawing({ seed: sh.seed, w: sh.w, h: sh.h, title: sh.title, figures: sh.figures, note: sh.note }).image, -sh.w / 2, -sh.h / 2);
    ctx.restore();
  }
  const t = canvasTexture(c, { srgb: true });
  return t;
}
function makeWindowTexture() {
  const S = 256;
  const c = makeCanvas(S);
  const ctx = c.getContext('2d');
  const rng = makeRng(1701);
  const g = ctx.createLinearGradient(0, 0, 0, S);
  g.addColorStop(0, '#0a1524'); g.addColorStop(0.6, '#16283c'); g.addColorStop(1, '#060c14');
  ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
  // faint moon glow
  const mg = ctx.createRadialGradient(S * 0.7, S * 0.24, 4, S * 0.7, S * 0.24, 70);
  mg.addColorStop(0, 'rgba(190,220,255,0.55)'); mg.addColorStop(0.3, 'rgba(140,180,230,0.22)'); mg.addColorStop(1, 'rgba(140,180,230,0)');
  ctx.fillStyle = mg; ctx.fillRect(0, 0, S, S);
  // rain streaks
  ctx.strokeStyle = 'rgba(170,200,230,0.28)';
  for (let i = 0; i < 70; i++) { const x = rng() * S, y = rng() * S, l = 12 + rng() * 40; ctx.lineWidth = 0.8 + rng(); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 3 - rng() * 4, y + l); ctx.stroke(); }
  // silhouetted trees
  ctx.fillStyle = 'rgba(2,6,10,0.9)';
  for (let i = 0; i < 6; i++) { const x = i * 46 + rng() * 20; ctx.beginPath(); ctx.moveTo(x, S); ctx.lineTo(x - 22, S); ctx.lineTo(x - 4, S * 0.55 + rng() * 30); ctx.lineTo(x + 6, S * 0.55 + rng() * 30); ctx.lineTo(x + 26, S); ctx.closePath(); ctx.fill(); }
  return canvasTexture(c, { srgb: true });
}

// ================================================================== v2.1.1: embedded real horror photos (6 photos in /assets/ghosts/)
// The 6 photos are loaded with THREE.TextureLoader into an offscreen canvas where an irregular oval / silhouette
// alpha mask + dark vignette is baked in, so no rectangular border ever shows against the 3D darkness.
export const GHOST_PHOTO_FILES = {
  teeth: 'ghost_teeth.jpg', upside: 'ghost_upside.jpg', bulge: 'ghost_bulge.jpg',
  stitched: 'ghost_stitched.jpg', tall: 'ghost_tall.jpg', closeup: 'ghost_closeup.jpg'
};
export const GHOST_PHOTO_ASPECT = { teeth: 513 / 581, upside: 300 / 324, bulge: 391 / 478, stitched: 347 / 360, tall: 429 / 634, closeup: 442 / 450 };
const GHOST_PHOTO_EDGE = { teeth: 'face', upside: 'face', bulge: 'face', stitched: 'face', closeup: 'face', tall: 'body' };

function smoothstep(e0, e1, x) {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

function paintGhostPhotoMask(canvas, img, name) {
  const W = canvas.width, H = canvas.height;
  const ctx = canvas.getContext('2d');
  // cover-fit the photo into the canvas
  const ir = img.naturalWidth / img.naturalHeight, cr = W / H;
  let sw = img.naturalWidth, sh = img.naturalHeight, sx = 0, sy = 0;
  if (ir > cr) { sw = img.naturalHeight * cr; sx = (img.naturalWidth - sw) / 2; }
  else { sh = img.naturalWidth / cr; sy = (img.naturalHeight - sh) / 2; }
  ctx.clearRect(0, 0, W, H);
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, W, H);
  const id = ctx.getImageData(0, 0, W, H);
  const d = id.data;
  const body = GHOST_PHOTO_EDGE[name] === 'body';
  for (let y = 0; y < H; y++) {
    const ny = (y / (H - 1)) * 2 - 1;
    for (let x = 0; x < W; x++) {
      const nx = (x / (W - 1)) * 2 - 1;
      let a;
      if (body) {
        // full-body silhouette: fade all four edges into the dark scene
        const ex = 1 - Math.abs(nx), ey = 1 - Math.abs(ny);
        a = smoothstep(0.0, 0.24, ex) * smoothstep(0.0, 0.12, ey);
      } else {
        // irregular oval vignette: soft ellipse + noise wobble so the border never reads as a card
        const wob = (fbm(x / 46, y / 46, 911, 3) - 0.5) * 0.18;
        const r = Math.sqrt(nx * nx * 0.94 + ny * ny * 0.98) + wob;
        a = 1 - smoothstep(0.60, 1.0, r);
      }
      const i = (y * W + x) * 4;
      // dim the outer ring into the dark background tone (no bright halo)
      const dim = body ? (0.30 + 0.70 * a) : (0.18 + 0.82 * a);
      d[i] = Math.min(255, d[i] * dim);
      d[i + 1] = Math.min(255, d[i + 1] * dim);
      d[i + 2] = Math.min(255, d[i + 2] * dim);
      d[i + 3] = Math.round(255 * a);
    }
  }
  ctx.putImageData(id, 0, 0);
}

const photoCache = {};
// Real photo texture (THREE.TextureLoader → SRGB canvas texture). Painted into the masked canvas once loaded.
export function ghostPhoto(name) {
  const key = GHOST_PHOTO_FILES[name] ? name : 'closeup';
  if (!photoCache[key]) {
    const aspect = GHOST_PHOTO_ASPECT[key] || 1;
    const canvas = makeCanvas(512, Math.max(64, Math.round(512 / aspect)));
    const tex = canvasTexture(canvas, { srgb: true, anisotropy: 8 });
    tex.userData = { name: key, loaded: false, failed: false, canvas };
    photoCache[key] = tex;
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin('anonymous');
    loader.load(
      `/assets/ghosts/ghost_${key}.jpg`,
      (loaded) => {
        try {
          const img = loaded.image;
          paintGhostPhotoMask(canvas, img, key);
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.needsUpdate = true; tex.userData.loaded = true;
          if (loaded.dispose) loaded.dispose();
        } catch (e) { console.warn('[ghost photo] paint failed', key, e); }
      },
      undefined,
      () => { tex.userData.failed = true; console.warn('[ghost photo] load failed', key); }
    );
  }
  return photoCache[key];
}
export function ghostPhotoStatus() {
  return Object.keys(GHOST_PHOTO_FILES).map((k) => { const t = ghostPhoto(k); return { name: k, loaded: !!t.userData.loaded, failed: !!t.userData.failed, aspect: GHOST_PHOTO_ASPECT[k] }; });
}
// Curved photo-face mesh: unit-width plane (height = 1/aspect) bowed toward the viewer; scale uniformly via mesh.scale.
export function createPhotoFaceMesh(name, { size = 1, curve = 0.72, emissive = 0.55, opacity = 1, alphaTest = 0.02 } = {}) {
  const key = GHOST_PHOTO_FILES[name] ? name : 'closeup';
  const aspect = GHOST_PHOTO_ASPECT[key] || 1;
  const geo = new THREE.PlaneGeometry(1, 1 / aspect, 20, 20);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i);
    const nx = x * 2, ny = (y * aspect) * 2;
    const bulge = curve * (1 - Math.min(1, nx * nx * 0.62 + ny * ny * 0.38));
    pos.setZ(i, bulge * 0.5);
  }
  geo.computeVertexNormals();
  const tex = ghostPhoto(key);
  const mat = new THREE.MeshStandardMaterial({
    map: tex, emissiveMap: tex, emissive: new THREE.Color(0xffffff), emissiveIntensity: emissive,
    roughness: 0.82, metalness: 0.0, transparent: true, opacity, alphaTest, depthWrite: false, side: THREE.DoubleSide
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.scale.setScalar(size);
  mesh.renderOrder = 6;
  mesh.userData.photo = key;
  mesh.userData.baseSize = size;
  mesh.userData.geoAspect = aspect;
  return mesh;
}
// Swap the photo on an existing face mesh (keeps the mesh's width; adjusts Y so the new aspect is not stretched).
export function setPhotoFaceTexture(mesh, name) {
  const key = GHOST_PHOTO_FILES[name] ? name : 'closeup';
  const tex = ghostPhoto(key);
  mesh.material.map = tex; mesh.material.emissiveMap = tex; mesh.material.needsUpdate = true;
  mesh.userData.photo = key;
  const aspect = GHOST_PHOTO_ASPECT[key] || 1;
  const base = mesh.userData.baseSize || 1;
  mesh.scale.set(base, base * (mesh.userData.geoAspect || aspect) / aspect, base);
}

// ================================================================== library (cached)
const cache = {};
export const T = {
  skin(variant) {
    const k = 'skin_' + variant;
    if (!cache[k]) cache[k] = makeSkinMaps(variant);
    return cache[k];
  },
  eye(variant) {
    const k = 'eye_' + variant;
    if (!cache[k]) cache[k] = makeEyeMaps(variant);
    return cache[k];
  },
  wall(kind) {
    const k = 'wall_' + kind;
    if (!cache[k]) cache[k] = makeWallMaps(kind);
    return cache[k];
  },
  floor(kind) {
    const k = 'floor_' + kind;
    if (!cache[k]) cache[k] = makeFloorMaps(kind);
    return cache[k];
  },
  ceiling(kind) {
    const k = 'ceil_' + kind;
    if (!cache[k]) cache[k] = makeCeilingMaps(kind);
    return cache[k];
  },
  locker() { return cache.locker || (cache.locker = makeLockerMaps()); },
  blackboard() { return cache.blackboard || (cache.blackboard = makeBlackboardTexture()); },
  bulletin() { return cache.bulletin || (cache.bulletin = makeBulletinTexture()); },
  wood(tint) {
    const k = 'wood_' + (tint ? tint.join('_') : 'def');
    if (!cache[k]) cache[k] = makeWoodMaps(tint);
    return cache[k];
  },
  metal(base, rust, seed) {
    const k = 'metal_' + (base ? base.join('_') : 'def') + '_' + rust + '_' + seed;
    if (!cache[k]) cache[k] = makeMetalMaps(base, rust, seed);
    return cache[k];
  },
  cloth(base, stains, seed) {
    const k = 'cloth_' + (base ? base.join('_') : 'def') + '_' + stains + '_' + seed;
    if (!cache[k]) cache[k] = makeClothMaps(base, stains, seed);
    return cache[k];
  },
  paper(seed, opts) {
    const k = 'paper_' + seed + '_' + (opts ? JSON.stringify(opts) : '');
    if (!cache[k]) cache[k] = makePaperTexture(seed, opts);
    return cache[k];
  },
  painting(seed, variant) {
    const k = 'paint_' + seed + '_' + variant;
    if (!cache[k]) cache[k] = makeCanvasPainting(seed, variant);
    return cache[k];
  },
  mirror() { return cache.mirror || (cache.mirror = makeMirrorTexture()); },
  door(seed, base, label) {
    const k = 'door_' + seed + '_' + (base ? base.join('_') : '') + '_' + (label || '');
    if (!cache[k]) cache[k] = makeDoorTexture(seed, base, label);
    return cache[k];
  },
  concrete(seed) {
    const k = 'conc_' + seed;
    if (!cache[k]) cache[k] = makeConcreteMaps(seed);
    return cache[k];
  },
  blood() { return cache.blood || (cache.blood = makeBloodDecal()); },
  doodle() { return cache.doodle || (cache.doodle = makeChalkDoodle()); },
  window() { return cache.window || (cache.window = makeWindowTexture()); }
};
