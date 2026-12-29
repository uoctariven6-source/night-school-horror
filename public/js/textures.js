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

const SKIN_VARIANTS = {
  longhair: { base: [[0, [92, 98, 104]], [0.35, [152, 157, 158]], [0.62, [204, 206, 202]], [0.85, [230, 230, 224]], [1, [246, 244, 238]]], seed: 11, wound: 'bloodTearRight', lips: [96, 44, 52], socket: 'deep' },
  student: { base: [[0, [100, 104, 108]], [0.35, [160, 164, 164]], [0.62, [210, 212, 206]], [0.85, [234, 234, 226]], [1, [248, 246, 238]]], seed: 23, wound: 'smileBlood', lips: [104, 46, 54], socket: 'hollow' },
  necksnap: { base: [[0, [84, 90, 100]], [0.35, [142, 148, 156]], [0.62, [196, 200, 200]], [0.85, [226, 228, 224]], [1, [244, 244, 238]]], seed: 37, wound: 'neckBruise', lips: [82, 42, 56], socket: 'deep' },
  shadow: { base: [[0, [16, 18, 24]], [0.5, [36, 42, 54]], [0.85, [60, 70, 88]], [1, [90, 102, 120]]], seed: 51, wound: 'none', lips: [16, 16, 22], socket: 'hollow' },
  sibling: { base: [[0, [104, 118, 130]], [0.35, [166, 178, 186]], [0.62, [214, 222, 224]], [0.85, [236, 240, 238]], [1, [250, 250, 246]]], seed: 67, wound: 'blackTears', lips: [92, 54, 68], socket: 'hollow' }
};

function makeSkinMaps(variant) {
  const v = SKIN_VARIANTS[variant] || SKIN_VARIANTS.longhair;
  const S = 1024;
  const cMap = makeCanvas(S), cBump = makeCanvas(S), cRough = makeCanvas(S);
  const ctx = paintNoise(cMap, v.base, { seed: v.seed, scale: 5, oct: 5, warp: 0.25 });
  const rng = makeRng(v.seed * 7919);

  // --- mottled bruising / livor patches on cheeks, forehead, temples
  for (let i = 0; i < 26; i++) {
    const x = rng() * S, y = rng() * S, r = 16 + rng() * 56;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const col = rng() < 0.5 ? '70,54,86' : '46,74,86';
    g.addColorStop(0, `rgba(${col},${0.10 + rng() * 0.14})`);
    g.addColorStop(1, `rgba(${col},0)`);
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  const ex1 = (0.5 - FACE.eyeDX) * S, ex2 = (0.5 + FACE.eyeDX) * S, ey = FACE.eyeY * S;

  // --- sunken eye sockets: dark bruised circles, purple-brown + dark red rim
  for (const ex of [ex1, ex2]) {
    let g = ctx.createRadialGradient(ex, ey, 6, ex, ey, 84);
    g.addColorStop(0, 'rgba(16,10,18,0.92)');
    g.addColorStop(0.35, 'rgba(42,26,40,0.78)');
    g.addColorStop(0.62, 'rgba(72,44,62,0.42)');
    g.addColorStop(1, 'rgba(72,44,62,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(ex, ey + 6, 82, 66, 0, 0, Math.PI * 2); ctx.fill();
    // dark circles under eyes
    g = ctx.createRadialGradient(ex, ey + 42, 2, ex, ey + 42, 50);
    g.addColorStop(0, 'rgba(38,24,40,0.55)'); g.addColorStop(1, 'rgba(38,24,40,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(ex, ey + 40, 48, 30, 0, 0, Math.PI * 2); ctx.fill();
    // heavy eyelids drawn as creases
    ctx.strokeStyle = 'rgba(24,14,22,0.8)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(ex, ey, 40, 26, 0, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(ex, ey + 2, 38, 24, 0, Math.PI * 0.12, Math.PI * 0.88); ctx.stroke();
    // bloodshot capillaries leaking into eye socket corner
    for (let k = 0; k < 3; k++) vein(ctx, ex + (k - 1) * 12, ey + 20, Math.PI / 2 + (k - 1) * 0.4, 26 + rng() * 18, 'rgba(110,26,30,0.55)', 1.4, rng, 1);
  }

  // --- hollow cheeks, temple shadows, nasolabial folds
  for (const s of [-1, 1]) {
    let g = ctx.createRadialGradient((0.5 + s * FACE.cheekDX) * S, FACE.cheekY * S, 4, (0.5 + s * FACE.cheekDX) * S, FACE.cheekY * S, 78);
    g.addColorStop(0, 'rgba(26,30,44,0.42)'); g.addColorStop(1, 'rgba(26,30,44,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse((0.5 + s * FACE.cheekDX) * S, FACE.cheekY * S, 58, 80, s * 0.25, 0, Math.PI * 2); ctx.fill();
    g = ctx.createRadialGradient((0.5 + s * 0.145) * S, 0.50 * S, 2, (0.5 + s * 0.145) * S, 0.50 * S, 46);
    g.addColorStop(0, 'rgba(20,24,36,0.4)'); g.addColorStop(1, 'rgba(20,24,36,0)');
    ctx.fillStyle = g; ctx.fillRect((0.5 + s * 0.145) * S - 46, 0.50 * S - 46, 92, 92);
    // nasolabial crease
    ctx.strokeStyle = 'rgba(40,32,46,0.5)'; ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.moveTo((0.5 + s * 0.026) * S, 0.555 * S);
    ctx.quadraticCurveTo((0.5 + s * 0.055) * S, 0.60 * S, (0.5 + s * 0.048) * S, 0.645 * S); ctx.stroke();
  }

  // --- nose shading
  ctx.fillStyle = 'rgba(30,24,36,0.35)';
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse((0.5 + s * 0.012) * S, 0.548 * S, 5, 4, 0, 0, Math.PI * 2); ctx.fill(); }
  ctx.strokeStyle = 'rgba(50,40,54,0.4)'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(0.482 * S, 0.47 * S); ctx.lineTo(0.478 * S, 0.545 * S); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0.518 * S, 0.47 * S); ctx.lineTo(0.522 * S, 0.545 * S); ctx.stroke();

  // --- eyebrows (sparse, wet, drooping)
  ctx.strokeStyle = variant === 'sibling' ? 'rgba(20,18,22,0.55)' : 'rgba(16,14,20,0.62)';
  ctx.lineWidth = 3;
  for (const s of [-1, 1]) {
    for (let k = 0; k < 40; k++) {
      const bx = (0.5 + s * (FACE.browDX + (rng() - 0.5) * 0.04)) * S;
      const by = FACE.browY * S + (rng() - 0.5) * 7 + s * (rng() - 0.5) * 8;
      ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + s * (3 + rng() * 4), by - 3 - rng() * 5); ctx.lineWidth = 1 + rng(); ctx.stroke();
    }
  }

  // --- cracked lips (drawn here as base colour; geometry lips carry the same palette)
  drawLips(ctx, S, v.lips, rng, variant);

  // --- veins across forehead & temples
  for (let i = 0; i < 14; i++) {
    const x = (0.5 + (rng() - 0.5) * 0.22) * S, y = (0.42 + rng() * 0.18) * S;
    vein(ctx, x, y, rng() * Math.PI * 2, 30 + rng() * 55, variant === 'shadow' ? 'rgba(120,140,180,0.25)' : 'rgba(58,70,100,0.5)', 1.5 + rng(), rng);
  }

  // --- scratches & dirt pores
  for (let i = 0; i < 120; i++) {
    const x = rng() * S, y = rng() * S, r = 1 + rng() * 2.2;
    ctx.fillStyle = `rgba(${rng() < 0.5 ? '30,26,34' : '226,228,222'},${0.08 + rng() * 0.2})`;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  for (let i = 0; i < 5; i++) {
    const x = (0.5 + (rng() - 0.5) * 0.16) * S, y = (0.43 + rng() * 0.25) * S;
    ctx.save(); ctx.translate(x, y); ctx.rotate(-0.3 + rng() * 0.6);
    ctx.strokeStyle = 'rgba(86,28,32,0.55)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(-14 - rng() * 10, 0); ctx.lineTo(14 + rng() * 10, 0); ctx.stroke(); ctx.restore();
  }

  // --- variant-specific wounds
  if (v.wound === 'bloodTearRight') {
    // blood tears from the left eye (viewer's left) + dripping at mouth corner
    const ex = ex1, ey2 = ey + 18;
    ctx.fillStyle = 'rgba(86,10,14,0.9)';
    ctx.beginPath(); ctx.ellipse(ex, ey2 + 4, 11, 7, 0, 0, Math.PI * 2); ctx.fill();
    drip(ctx, ex - 1, ey2 + 6, 120 + rng() * 20, 6.5, 'rgba(86,10,14,0.92)', rng);
    drip(ctx, ex + 6, ey2 + 10, 66, 3.4, 'rgba(66,6,10,0.9)', rng);
    drip(ctx, 0.5 * S + 30, 0.615 * S, 80, 6.5, 'rgba(92,8,12,0.92)', rng);
    drip(ctx, 0.5 * S + 42, 0.612 * S, 42, 3.6, 'rgba(92,8,12,0.88)', rng);
    splatter(ctx, 0.5 * S + 34, 0.66 * S, 34, 14, 'rgba(86,8,12,0.75)', rng);
  } else if (v.wound === 'smileBlood') {
    // blood smeared around a torn smile, dried lines down chin
    const my = FACE.mouthY * S;
    ctx.strokeStyle = 'rgba(92,8,12,0.85)'; ctx.lineWidth = 10; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0.5 * S - 52, my + 4); ctx.quadraticCurveTo(0.5 * S, my - 12, 0.5 * S + 52, my + 4); ctx.stroke();
    for (const dx of [-46, -30, -8, 12, 32, 46]) drip(ctx, 0.5 * S + dx, my + 12, 40 + rng() * 70, 4 + rng() * 2.5, 'rgba(88,8,12,0.9)', rng);
    splatter(ctx, 0.5 * S, my + 20, 60, 26, 'rgba(84,8,12,0.7)', rng);
    drip(ctx, ex2, ey + 20, 110, 7, 'rgba(90,8,12,0.9)', rng);
  } else if (v.wound === 'neckBruise') {
    // bruised handprint on the neck area (bottom of UV) and dried blood from ear
    ctx.fillStyle = 'rgba(48,24,58,0.5)';
    for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.ellipse(0.5 * S + (i - 2) * 17, 0.735 * S, 10, 26, (i - 2) * 0.12, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = 'rgba(70,16,28,0.55)'; ctx.beginPath(); ctx.ellipse(0.5 * S, 0.72 * S, 40, 14, 0, 0, Math.PI * 2); ctx.fill();
    drip(ctx, 0.5 * S + 128, 0.50 * S, 70, 6, 'rgba(80,8,12,0.9)', rng);
  } else if (v.wound === 'blackTears') {
    // glossy black tears seeping from the eyes & a thin smear from the mouth
    for (const ex of [ex1, ex2]) {
      ctx.fillStyle = 'rgba(6,6,10,0.94)';
      ctx.beginPath(); ctx.ellipse(ex, ey + 16, 9, 6, 0, 0, Math.PI * 2); ctx.fill();
      drip(ctx, ex - 1, ey + 18, 86 + rng() * 34, 4.2, 'rgba(6,6,10,0.94)', rng);
      drip(ctx, ex + 4, ey + 22, 52 + rng() * 40, 2.4, 'rgba(6,6,10,0.9)', rng);
    }
    ctx.fillStyle = 'rgba(8,8,12,0.85)';
    ctx.beginPath(); ctx.ellipse(0.5 * S, 0.612 * S, 18, 5, 0, 0, Math.PI * 2); ctx.fill();
    drip(ctx, 0.5 * S, 0.616 * S, 46, 3.4, 'rgba(8,8,12,0.9)', rng);
  }

  // ---------------- bump map
  paintGray(cBump, v.seed + 5, 9, 128, 46, 5);
  const b = cBump.getContext('2d');
  // pores
  for (let i = 0; i < 2600; i++) {
    const x = rng() * S, y = rng() * S, r = 0.7 + rng() * 1.6;
    b.fillStyle = `rgba(40,40,40,${0.15 + rng() * 0.25})`;
    b.beginPath(); b.arc(x, y, r, 0, Math.PI * 2); b.fill();
  }
  // deep sockets
  for (const ex of [ex1, ex2]) {
    const g = b.createRadialGradient(ex, ey, 4, ex, ey, 76);
    g.addColorStop(0, 'rgba(10,10,10,0.95)'); g.addColorStop(0.6, 'rgba(70,70,70,0.7)'); g.addColorStop(1, 'rgba(128,128,128,0)');
    b.fillStyle = g; b.beginPath(); b.ellipse(ex, ey, 72, 56, 0, 0, Math.PI * 2); b.fill();
  }
  // wrinkle creases
  b.strokeStyle = 'rgba(20,20,20,0.55)'; b.lineWidth = 2;
  for (let i = 0; i < 26; i++) {
    const x = (0.5 + (rng() - 0.5) * 0.2) * S, y = (0.43 + rng() * 0.27) * S;
    b.beginPath(); b.moveTo(x, y); b.quadraticCurveTo(x + (rng() - 0.5) * 22, y + 8, x + (rng() - 0.5) * 34, y + 3 + rng() * 8); b.stroke();
  }
  // raised veins
  for (let i = 0; i < 12; i++) {
    const x = (0.5 + (rng() - 0.5) * 0.2) * S, y = (0.42 + rng() * 0.2) * S;
    vein(b, x, y, rng() * Math.PI * 2, 26 + rng() * 40, 'rgba(225,225,225,0.55)', 2, rng);
  }
  // lip cracks
  drawLipCracks(b, S, 'rgba(10,10,10,0.8)', rng);
  // blood drips slightly raised
  if (v.wound === 'bloodTearRight' || v.wound === 'smileBlood') {
    b.fillStyle = 'rgba(210,210,210,0.6)'; b.beginPath(); b.ellipse(ex1, ey + 70, 8, 68, 0, 0, Math.PI * 2); b.fill();
  }

  // ---------------- roughness map (white = rough/matte, black = glossy wet)
  paintGray(cRough, v.seed + 9, 5, 168, 24, 4);
  const r = cRough.getContext('2d');
  // wet blood / tears glossy
  r.fillStyle = 'rgba(18,18,18,0.95)';
  if (v.wound === 'bloodTearRight') {
    r.beginPath(); r.ellipse(ex1, ey + 84, 9, 86, 0, 0, Math.PI * 2); r.fill();
    r.fillRect(0.5 * S + 24, 0.612 * S, 20, 85);
  } else if (v.wound === 'smileBlood') {
    r.fillRect(0.5 * S - 56, FACE.mouthY * S - 4, 112, 34);
  } else if (v.wound === 'blackTears') {
    r.beginPath(); r.ellipse(ex1, ey + 84, 8, 78, 0, 0, Math.PI * 2); r.fill();
    r.beginPath(); r.ellipse(ex2, ey + 84, 8, 78, 0, 0, Math.PI * 2); r.fill();
    r.fillRect(0.5 * S - 28, 0.60 * S, 56, 70);
  }
  // glossy lips area
  r.fillStyle = 'rgba(60,60,60,0.7)';
  void 0;
  r.beginPath(); r.ellipse(0.5 * S, FACE.mouthY * S, 54, 22, 0, 0, Math.PI * 2); r.fill();
  // damp forehead sheen
  r.fillStyle = 'rgba(96,96,96,0.35)'; r.beginPath(); r.ellipse(0.5 * S, 0.37 * S, 110, 50, 0, 0, Math.PI * 2); r.fill();
  if (variant === 'shadow') {
    r.fillStyle = 'rgba(12,12,12,0.9)'; r.fillRect(0, 0, S, S);
  }

  return {
    map: canvasTexture(cMap, { srgb: true }),
    bumpMap: canvasTexture(cBump, { srgb: false }),
    roughnessMap: canvasTexture(cRough, { srgb: false })
  };
}

function drawLips(ctx, S, lipCol, rng, variant) {
  const cx = 0.5 * S, cy = FACE.mouthY * S, hw = (variant === 'student' ? 0.056 : 0.040) * S, hh = (variant === 'student' ? 0.024 : 0.018) * S;
  const [rr, gg, bb] = lipCol;
  // upper lip (cupid's bow)
  ctx.fillStyle = `rgb(${rr},${gg},${bb})`;
  ctx.beginPath();
  ctx.moveTo(cx - hw, cy);
  ctx.quadraticCurveTo(cx - hw * 0.5, cy - hh * 1.5, cx - hw * 0.14, cy - hh * 0.55);
  ctx.quadraticCurveTo(cx, cy - hh * 1.0, cx + hw * 0.14, cy - hh * 0.55);
  ctx.quadraticCurveTo(cx + hw * 0.5, cy - hh * 1.5, cx + hw, cy);
  ctx.quadraticCurveTo(cx, cy + hh * 0.55, cx - hw, cy);
  ctx.closePath(); ctx.fill();
  // lower lip
  ctx.beginPath();
  ctx.moveTo(cx - hw * 0.9, cy + hh * 0.15);
  ctx.quadraticCurveTo(cx, cy + hh * 2.1, cx + hw * 0.9, cy + hh * 0.15);
  ctx.quadraticCurveTo(cx, cy + hh * 0.5, cx - hw * 0.9, cy + hh * 0.15);
  ctx.closePath(); ctx.fill();
  // dark mouth seam
  ctx.strokeStyle = 'rgba(12,6,10,0.95)'; ctx.lineWidth = (variant === 'student' ? 5 : 3.4); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(cx - hw * (variant === 'student' ? 1.15 : 1), cy + 1);
  ctx.quadraticCurveTo(cx, cy + (variant === 'student' ? 6 : 2), cx + hw * (variant === 'student' ? 1.15 : 1), cy + 1); ctx.stroke();
  if (variant === 'student') {
    // stretched smile corners
    ctx.strokeStyle = 'rgba(44,16,24,0.8)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(cx - hw * 1.15, cy + 1); ctx.quadraticCurveTo(cx - hw * 1.4, cy - 8, cx - hw * 1.5, cy - 18); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + hw * 1.15, cy + 1); ctx.quadraticCurveTo(cx + hw * 1.4, cy - 8, cx + hw * 1.5, cy - 18); ctx.stroke();
  }
  // lip highlight (wet chapped gleam)
  ctx.fillStyle = 'rgba(220,200,200,0.16)';
  ctx.beginPath(); ctx.ellipse(cx - hw * 0.25, cy + hh * 0.85, hw * 0.3, hh * 0.32, -0.15, 0, Math.PI * 2); ctx.fill();
}
function drawLipCracks(ctx, S, color, rng) {
  const cx = 0.5 * S, cy = FACE.mouthY * S, hw = 0.052 * S, hh = 0.022 * S;
  ctx.strokeStyle = color; ctx.lineWidth = 1.6;
  for (let i = 0; i < 22; i++) {
    const x = cx + (rng() - 0.5) * hw * 2, top = cy - hh * (0.4 + rng() * 0.8);
    ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x + (rng() - 0.5) * 4, cy + hh * (0.2 + rng() * 0.9)); ctx.stroke();
  }
}

// ------------------------------------------------------------------ eyes
function makeEyeMaps(variant) {
  const S = 512;
  const c = makeCanvas(S);
  const ctx = c.getContext('2d');
  const rng = makeRng(101 + variant.length * 13);
  // sclera base
  const g = ctx.createRadialGradient(S / 2, S / 2, 30, S / 2, S / 2, S / 2);
  if (variant === 'sibling') { g.addColorStop(0, '#efe9da'); g.addColorStop(0.65, '#d6ccb8'); g.addColorStop(1, '#a89c88'); }
  else if (variant === 'shadow') { g.addColorStop(0, '#c8d6e0'); g.addColorStop(0.6, '#8ea0b0'); g.addColorStop(1, '#2a3440'); }
  else { g.addColorStop(0, '#efe9da'); g.addColorStop(0.65, '#d8cfbc'); g.addColorStop(1, '#b5a794'); }
  ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
  // blood vessels creeping from the rim toward the iris
  const nV = variant === 'sibling' || variant === 'shadow' ? 14 : 46;
  for (let i = 0; i < nV; i++) {
    const a = rng() * Math.PI * 2, r0 = S * (0.36 + rng() * 0.1);
    const x = S / 2 + Math.cos(a) * r0, y = S / 2 + Math.sin(a) * r0;
    vein(ctx, x, y, a + Math.PI + (rng() - 0.5) * 0.5, 70 + rng() * 130, variant === 'sibling' ? 'rgba(40,30,34,0.6)' : `rgba(${120 + rng() * 40 | 0},${14 + rng() * 16 | 0},${18 + rng() * 14 | 0},0.75)`, 1.2 + rng() * 2, rng, 1);
  }
  if (variant !== 'sibling' && variant !== 'shadow') {
    // burst capillaries
    for (let i = 0; i < 18; i++) {
      const a = rng() * Math.PI * 2, r = 150 + rng() * 60;
      splatter(ctx, S / 2 + Math.cos(a) * r, S / 2 + Math.sin(a) * r, 16, 8, 'rgba(140,20,24,0.55)', rng);
    }
  }
  // iris
  const irisR = variant === 'sibling' ? S * 0.22 : S * 0.215;
  let ig = ctx.createRadialGradient(S / 2, S / 2, irisR * 0.2, S / 2, S / 2, irisR);
  if (variant === 'sibling') { ig.addColorStop(0, '#6a6a78'); ig.addColorStop(0.55, '#2e2e3a'); ig.addColorStop(0.88, '#101018'); ig.addColorStop(1, '#050508'); }
  else if (variant === 'shadow') { ig.addColorStop(0, '#e8f4ff'); ig.addColorStop(0.5, '#9fd0ff'); ig.addColorStop(1, '#1b3a54'); }
  else { ig.addColorStop(0, '#c4d0d2'); ig.addColorStop(0.45, '#8c9ea4'); ig.addColorStop(0.85, '#4e6068'); ig.addColorStop(1, '#16242c'); }
  ctx.fillStyle = ig; ctx.beginPath(); ctx.arc(S / 2, S / 2, irisR, 0, Math.PI * 2); ctx.fill();
  // iris fibres
  ctx.save(); ctx.beginPath(); ctx.arc(S / 2, S / 2, irisR, 0, Math.PI * 2); ctx.clip();
  for (let i = 0; i < 90; i++) {
    const a = rng() * Math.PI * 2;
    ctx.strokeStyle = variant === 'sibling' ? `rgba(60,60,74,${0.15 + rng() * 0.25})` : `rgba(220,230,230,${0.08 + rng() * 0.18})`;
    ctx.lineWidth = 1 + rng() * 1.5;
    ctx.beginPath(); ctx.moveTo(S / 2 + Math.cos(a) * irisR * 0.3, S / 2 + Math.sin(a) * irisR * 0.3);
    ctx.lineTo(S / 2 + Math.cos(a) * irisR, S / 2 + Math.sin(a) * irisR); ctx.stroke();
  }
  ctx.restore();
  // limbal ring
  ctx.strokeStyle = 'rgba(8,10,12,0.9)'; ctx.lineWidth = 10; ctx.beginPath(); ctx.arc(S / 2, S / 2, irisR, 0, Math.PI * 2); ctx.stroke();
  // tiny pinpoint pupil (unfocused, dead stare)
  const pr = variant === 'shadow' ? irisR * 0.18 : irisR * (variant === 'sibling' ? 0.42 : 0.3);
  ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(S / 2, S / 2, pr, 0, Math.PI * 2); ctx.fill();
  // cloudy cataract film
  ctx.fillStyle = 'rgba(220,225,215,0.14)'; ctx.beginPath(); ctx.arc(S / 2 - 20, S / 2 - 26, irisR * 0.55, 0, Math.PI * 2); ctx.fill();
  return { map: canvasTexture(c, { srgb: true }) };
}

// ================================================================== ENVIRONMENT
function makeWallMaps(kind) {
  const S = 512;
  const cMap = makeCanvas(S), cBump = makeCanvas(S), cRough = makeCanvas(S);
  const P = {
    corridor: { upper: [[0, [78, 86, 84]], [0.4, [122, 130, 118]], [0.7, [158, 162, 142]], [1, [182, 184, 164]]], lower: '#283f38', trim: '#1d2c28', seed: 201, wains: 0.72, tile: 0, peel: 0.6 },
    classroom: { upper: [[0, [92, 94, 84]], [0.4, [140, 136, 116]], [0.75, [176, 168, 140]], [1, [198, 190, 160]]], lower: '#4a3a2a', trim: '#2c2118', seed: 207, wains: 0.74, tile: 0, peel: 0.55 },
    artroom: { upper: [[0, [74, 84, 96]], [0.4, [116, 128, 138]], [0.75, [152, 162, 168]], [1, [176, 184, 186]]], lower: '#33414c', trim: '#222c34', seed: 211, wains: 0.7, tile: 0, peel: 0.5 },
    science: { upper: [[0, [76, 90, 86]], [0.45, [122, 140, 132]], [0.8, [164, 178, 168]], [1, [192, 200, 190]]], lower: '#2f4038', trim: '#1e2a26', seed: 223, wains: 0.6, tile: 1, peel: 0.45 },
    office: { upper: [[0, [96, 88, 76]], [0.4, [146, 134, 110]], [0.75, [182, 166, 134]], [1, [204, 188, 156]]], lower: '#3c3024', trim: '#261d15', seed: 227, wains: 0.78, tile: 0, peel: 0.78 },
    bathroom: { upper: [[0, [104, 116, 112]], [0.4, [152, 164, 158]], [0.8, [192, 200, 194]], [1, [214, 220, 212]]], lower: '#5b7068', trim: '#37463f', seed: 229, wains: 0.0, tile: 1, peel: 0.3 },
    lobby: { upper: [[0, [86, 90, 92]], [0.4, [132, 134, 128]], [0.75, [172, 168, 152]], [1, [196, 190, 170]]], lower: '#3a3f44', trim: '#25282c', seed: 233, wains: 0.7, tile: 0, peel: 0.6 },
    basement: { upper: [[0, [36, 40, 44]], [0.4, [62, 68, 70]], [0.75, [88, 94, 92]], [1, [108, 112, 106]]], lower: '#2a2e2e', trim: '#1b1e1e', seed: 239, wains: 0, tile: 0, peel: 0.4 }
  }[kind] || {};
  const rng = makeRng(P.seed);
  const ctx = paintNoise(cMap, P.upper, { seed: P.seed, scale: 3.5, oct: 5, warp: 0.3 });
  const wainsY = S * P.wains;

  // wainscot (lower painted wall)
  if (P.wains > 0) {
    ctx.fillStyle = P.lower; ctx.globalAlpha = 0.88; ctx.fillRect(0, wainsY, S, S - wainsY); ctx.globalAlpha = 1;
    for (let i = 0; i < 40; i++) { // paint wear on wainscot
      const x = rng() * S, y = wainsY + rng() * (S - wainsY);
      blob(ctx, x, y, 4 + rng() * 18, 2 + rng() * 8, `rgba(${20 + rng() * 30 | 0},${24 + rng() * 30 | 0},${24 + rng() * 26 | 0},${0.2 + rng() * 0.3})`, rng);
    }
    ctx.fillStyle = P.trim; ctx.fillRect(0, wainsY - 6, S, 10); // chair rail
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(0, S - 22, S, 22); // baseboard shadow
  }

  // tiles (science / bathroom)
  if (P.tile) {
    ctx.strokeStyle = 'rgba(28,34,32,0.55)'; ctx.lineWidth = 2;
    const step = S / 8;
    for (let i = 0; i <= 8; i++) { ctx.beginPath(); ctx.moveTo(i * step, 0); ctx.lineTo(i * step, S); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, i * step); ctx.lineTo(S, i * step); ctx.stroke(); }
    for (let i = 0; i < 14; i++) { // grime in grout
      const x = rng() * S, y = rng() * S;
      blob(ctx, x, y, 10 + rng() * 34, 10 + rng() * 34, `rgba(40,46,38,${0.12 + rng() * 0.25})`, rng);
    }
  }

  // peeling paint patches revealing plaster
  const nPeel = Math.floor(4 + P.peel * 14);
  for (let i = 0; i < nPeel; i++) {
    const x = rng() * S, y = rng() * S * 0.8, rx = 12 + rng() * 46, ry = 8 + rng() * 30;
    blob(ctx, x, y, rx, ry, `rgba(${rng() < 0.5 ? '128,124,114' : '64,66,64'},${0.35 + rng() * 0.35})`, rng, 9);
    ctx.strokeStyle = 'rgba(30,30,28,0.45)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.ellipse(x, y, rx * 0.9, ry * 0.9, 0, 0, Math.PI * 2); ctx.stroke();
  }

  // cracks from ceiling & corners
  for (let i = 0; i < 5 + (kind === 'basement' ? 6 : 0); i++) {
    const x = rng() * S, y = rng() * S * 0.3;
    crack(ctx, x, y, 60 + rng() * 150, Math.PI / 2 + (rng() - 0.5) * 0.9, 'rgba(18,18,20,0.65)', 1.6 + rng() * 1.4, rng, 0.6);
  }
  // water streaks from top
  for (let i = 0; i < 12; i++) {
    const x = rng() * S, len = 40 + rng() * 160, w = 3 + rng() * 16;
    const g = ctx.createLinearGradient(x, 0, x, len);
    g.addColorStop(0, `rgba(22,26,24,${0.35 + rng() * 0.3})`); g.addColorStop(1, 'rgba(22,26,24,0)');
    ctx.fillStyle = g; ctx.fillRect(x - w / 2, 0, w, len);
  }
  // grime & scuffs near the floor
  for (let i = 0; i < 36; i++) {
    const x = rng() * S, y = S - rng() * 70;
    blob(ctx, x, y, 6 + rng() * 22, 3 + rng() * 9, `rgba(18,18,16,${0.15 + rng() * 0.3})`, rng, 7);
  }
  // tiny children's handprints / smudges (subtle horror detail)
  for (let i = 0; i < 3; i++) {
    const hx = rng() * S, hy = S * (0.55 + rng() * 0.3);
    ctx.fillStyle = `rgba(40,22,24,${0.22 + rng() * 0.15})`;
    ctx.beginPath(); ctx.ellipse(hx, hy, 9, 11, rng(), 0, Math.PI * 2); ctx.fill();
    for (let f = 0; f < 5; f++) { ctx.beginPath(); ctx.ellipse(hx - 10 + f * 5, hy - 14, 2.3, 7, f * 0.12 - 0.24, 0, Math.PI * 2); ctx.fill(); }
  }

  // bump / roughness
  const b = paintGray(cBump, P.seed + 3, 8, 128, 40, 4);
  for (let i = 0; i < nPeel; i++) blob(b, rng() * S, rng() * S * 0.8, 14 + rng() * 20, 8 + rng() * 14, 'rgba(40,40,40,0.5)', rng, 8);
  for (let i = 0; i < 26; i++) b.fillStyle = `rgba(20,20,20,${0.1 + rng() * 0.2})`, b.beginPath(), b.arc(rng() * S, rng() * S, 0.7 + rng() * 1.5, 0, Math.PI * 2), b.fill();
  const r = paintGray(cRough, P.seed + 5, 5, 205, 28, 4);
  for (let i = 0; i < 14; i++) { // damp glossy patches
    const g = r.createRadialGradient(rng() * S, rng() * S, 0, 0, 0, 0);
    void g;
  }
  r.fillStyle = 'rgba(60,60,60,0.35)';
  for (let i = 0; i < 12; i++) r.fillRect(rng() * S, 0, 4 + rng() * 18, 60 + rng() * 200);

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

function makeChalkDoodle() {
  const W = 1024, H = 512;
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');
  const rng = makeRng(1601);
  ctx.clearRect(0, 0, W, H);
  // crayon / chalk child drawings on basement wall
  const crayon = ['#d8c95a', '#c86a6a', '#7aa0c8', '#d8d4c8'];
  // sun
  ctx.strokeStyle = crayon[0]; ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(110, 100, 42, 0, 6.28); ctx.stroke();
  for (let i = 0; i < 10; i++) { const a = i / 10 * 6.28; ctx.beginPath(); ctx.moveTo(110 + Math.cos(a) * 54, 100 + Math.sin(a) * 54); ctx.lineTo(110 + Math.cos(a) * 82, 100 + Math.sin(a) * 82); ctx.stroke(); }
  // house / school
  ctx.strokeStyle = crayon[1]; ctx.lineWidth = 6; ctx.strokeRect(220, 170, 190, 150); ctx.beginPath(); ctx.moveTo(205, 170); ctx.lineTo(315, 90); ctx.lineTo(425, 170); ctx.stroke();
  ctx.strokeRect(295, 240, 40, 80);
  // two stick figures holding hands
  const person = (x, y, s, col) => {
    ctx.strokeStyle = col; ctx.lineWidth = 6 * s;
    ctx.beginPath(); ctx.arc(x, y, 20 * s, 0, 6.28); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x, y + 20 * s); ctx.lineTo(x, y + 76 * s); ctx.moveTo(x - 30 * s, y + 40 * s); ctx.lineTo(x + 30 * s, y + 40 * s); ctx.moveTo(x, y + 76 * s); ctx.lineTo(x - 22 * s, y + 120 * s); ctx.moveTo(x, y + 76 * s); ctx.lineTo(x + 22 * s, y + 120 * s); ctx.stroke();
  };
  person(680, 170, 1.25, crayon[2]);
  person(790, 260, 0.8, crayon[3]);
  // long-haired woman with red eyes
  ctx.fillStyle = 'rgba(14,12,16,0.85)'; ctx.beginPath(); ctx.ellipse(860, 300, 32, 62, 0, 0, 6.28); ctx.fill();
  ctx.strokeStyle = '#c86a6a'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(852, 292, 4, 0, 6.28); ctx.stroke(); ctx.beginPath(); ctx.arc(868, 292, 4, 0, 6.28); ctx.stroke();
  // korean crayon text
  ctx.fillStyle = 'rgba(220,210,190,0.78)'; ctx.font = 'bold 54px "Nanum Pen Script","Apple SD Gothic Neo","Malgun Gothic",sans-serif';
  ctx.fillText('오빠, 나 여기 있어', 300, 440);
  ctx.font = 'bold 40px "Nanum Pen Script","Apple SD Gothic Neo","Malgun Gothic",sans-serif';
  ctx.fillStyle = 'rgba(210,110,110,0.75)'; ctx.fillText('혼자 두고 가지 마…', 560, 490);
  // tiny handprints
  ctx.fillStyle = 'rgba(96,14,16,0.55)';
  for (let i = 0; i < 5; i++) { const hx = 80 + i * 46, hy = 300 + (i % 2) * 40; ctx.beginPath(); ctx.ellipse(hx, hy, 11, 13, 0, 0, 6.28); ctx.fill(); for (let f = 0; f < 5; f++) { ctx.beginPath(); ctx.ellipse(hx - 12 + f * 6, hy - 16, 2.8, 8, f * 0.1 - 0.2, 0, 6.28); ctx.fill(); } }
  return canvasTexture(c, { srgb: true });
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
