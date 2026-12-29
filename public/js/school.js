// 「어둠의 학교」 — night school environment (8 zones) with detailed procedural props.
import * as THREE from '../vendor/three.module.min.js';
import { T, makeCanvas, makeRng } from './textures.js';
import { DOORS, ITEMS, WALLS, STATIC_RECTS, CEILING, START } from './worldData.js';

function repTex(tex, rx, ry) {
  const t = tex.clone();
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.needsUpdate = true;
  return t;
}

function makeSign(text, { w = 512, h = 128, bg = '#1a2420', fg = '#d8d2b8', border = '#5a6a5e', font = 'bold 64px "Apple SD Gothic Neo","Malgun Gothic",sans-serif', glow = null } = {}) {
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
  if (border) { ctx.strokeStyle = border; ctx.lineWidth = 8; ctx.strokeRect(6, 6, w - 12, h - 12); }
  ctx.fillStyle = fg; ctx.font = font; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if (glow) { ctx.shadowColor = glow; ctx.shadowBlur = 18; }
  ctx.fillText(text, w / 2, h / 2 + 4);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

function glowSpriteTexture(color = '160,220,255') {
  const c = makeCanvas(128);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  g.addColorStop(0, `rgba(${color},0.95)`); g.addColorStop(0.35, `rgba(${color},0.4)`); g.addColorStop(1, `rgba(${color},0)`);
  ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function coneAlphaTexture() {
  const c = makeCanvas(64, 256);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(64, 256);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 64; x++) {
    const v = y / 255; // 0 top (near lamp) .. 1 far
    const edge = Math.sin((x / 63) * Math.PI);
    const a = Math.pow(edge, 1.5) * Math.pow(1 - v, 1.6) * 255;
    const i = (y * 64 + x) * 4;
    img.data[i] = 190; img.data[i + 1] = 230; img.data[i + 2] = 255; img.data[i + 3] = a * 0.9;
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildSchool(scene) {
  const root = new THREE.Group();
  root.name = 'school';
  scene.add(root);
  const rng = makeRng(4242);

  // ---------------- material helpers
  const matCache = new Map();
  function wallMat(kind, len = 4, h = 3.4) {
    const key = `wall_${kind}_${len.toFixed(1)}_${h}`;
    if (matCache.has(key)) return matCache.get(key);
    const maps = T.wall(kind);
    const m = new THREE.MeshStandardMaterial({
      map: repTex(maps.map, Math.max(1, len / 2.6), Math.max(1, h / 3.4)),
      bumpMap: repTex(maps.bumpMap, Math.max(1, len / 2.6), Math.max(1, h / 3.4)), bumpScale: 0.35,
      roughnessMap: repTex(maps.roughnessMap, Math.max(1, len / 2.6), Math.max(1, h / 3.4)),
      roughness: 1, metalness: 0.0, emissive: new THREE.Color(0x05090d), emissiveIntensity: 1
    });
    matCache.set(key, m);
    return m;
  }
  function floorMat(kind, w, d) {
    const key = `floor_${kind}_${w.toFixed(1)}_${d.toFixed(1)}`;
    if (matCache.has(key)) return matCache.get(key);
    const maps = T.floor(kind);
    const rx = w / 2.2, ry = d / 2.2;
    const m = new THREE.MeshStandardMaterial({
      map: repTex(maps.map, rx, ry), bumpMap: repTex(maps.bumpMap, rx, ry), bumpScale: 0.3,
      roughnessMap: repTex(maps.roughnessMap, rx, ry), roughness: 1, metalness: 0.05,
      emissive: new THREE.Color(0x04080c), emissiveIntensity: 1
    });
    matCache.set(key, m);
    return m;
  }
  function ceilMat(kind, w, d) {
    const key = `ceil_${kind}_${w.toFixed(1)}_${d.toFixed(1)}`;
    if (matCache.has(key)) return matCache.get(key);
    const maps = T.ceiling(kind);
    const rx = w / 1.6, ry = d / 1.6;
    const m = new THREE.MeshStandardMaterial({ map: repTex(maps.map, rx, ry), bumpMap: repTex(maps.bumpMap, rx, ry), bumpScale: 0.25, roughness: 0.95, metalness: 0, emissive: new THREE.Color(0x03060a), emissiveIntensity: 1 });
    matCache.set(key, m);
    return m;
  }
  function simpleMat(color, rough = 0.75, opt = {}) {
    const key = `s_${color}_${rough}_${JSON.stringify(opt)}`;
    if (matCache.has(key)) return matCache.get(key);
    const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: opt.metal ?? 0, emissive: new THREE.Color(opt.emissive ?? 0x000000), emissiveIntensity: opt.ei ?? 1, transparent: opt.transparent ?? false, opacity: opt.opacity ?? 1, side: opt.double ? THREE.DoubleSide : THREE.FrontSide });
    matCache.set(key, m);
    return m;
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

  // ---------------- primitive helpers
  function box(parent, w, h, d, mat, x, y, z, ry = 0, rx = 0, rz = 0, shadow = false) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
    if (shadow) m.castShadow = true;
    parent.add(m); return m;
  }
  function cyl(parent, rt, rb, h, mat, x, y, z, seg = 14, ry = 0, rx = 0, rz = 0) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
    m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
    parent.add(m); return m;
  }
  function sph(parent, r, mat, x, y, z, sx = 1, sy = 1, sz = 1, ws = 16, hs = 12) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, ws, hs), mat);
    m.position.set(x, y, z); m.scale.set(sx, sy, sz);
    parent.add(m); return m;
  }
  function plane(parent, w, h, mat, x, y, z, ry = 0, rx = 0) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.position.set(x, y, z); m.rotation.set(rx, ry, 0);
    parent.add(m); return m;
  }

  // ==================================================== floors / ceilings
  const slabs = [
    { id: 'corridor', rect: [-20.15, -2.0, 20.15, 2.0], floor: 'terrazzo', ceil: 'panel', h: 3.4 },
    { id: 'lobby', rect: [-4.15, 2.0, 4.15, 8.15], floor: 'marble', ceil: 'panel', h: 3.4 },
    { id: 'classroom', rect: [-20.15, -10.15, -12.0, -2.0], floor: 'wood', ceil: 'panel', h: 3.4 },
    { id: 'artroom', rect: [-11.0, -10.15, -3.0, -2.0], floor: 'wood', ceil: 'panel', h: 3.4 },
    { id: 'science', rect: [-2.0, -10.15, 6.0, -2.0], floor: 'tile', ceil: 'panel', h: 3.4 },
    { id: 'office', rect: [7.0, -10.15, 15.0, -2.0], floor: 'wood', ceil: 'panel', h: 3.4 },
    { id: 'bathroom', rect: [5.0, 2.0, 11.0, 8.15], floor: 'tile', ceil: 'panel', h: 3.4 },
    { id: 'stair', rect: [20.0, -0.9, 22.65, 0.9], floor: 'concrete', ceil: 'basement', h: 2.8 },
    { id: 'basement', rect: [22.35, -7.15, 34.15, 3.15], floor: 'concrete', ceil: 'basement', h: 2.8 },
    { id: 'fill_a', rect: [-12.15, -10.15, -10.85, -2.0], floor: 'terrazzo', ceil: null, h: 3.4, noCeil: true },
    { id: 'fill_b', rect: [-3.15, -10.15, -1.85, -2.0], floor: 'terrazzo', ceil: null, h: 3.4, noCeil: true },
    { id: 'fill_c', rect: [5.85, -10.15, 7.15, -2.0], floor: 'terrazzo', ceil: null, h: 3.4, noCeil: true }
  ];
  for (const s of slabs) {
    const [x1, z1, x2, z2] = s.rect;
    const w = x2 - x1, d = z2 - z1;
    const fl = plane(root, w, d, floorMat(s.floor, w, d), (x1 + x2) / 2, 0, (z1 + z2) / 2, 0, -Math.PI / 2);
    fl.receiveShadow = true;
    if (s.ceil) {
      plane(root, w, d, ceilMat(s.ceil, w, d), (x1 + x2) / 2, s.h, (z1 + z2) / 2, 0, Math.PI / 2);
    }
  }

  // ==================================================== walls
  function wallKindAt(cx, cz) {
    if (cx > 20.3 || cx > 21 && Math.abs(cz) < 1.2) return 'basement';
    if (cx >= 22 || (cx > 20 && cz < -0.8)) return 'basement';
    if (cz <= -2.2 || cz <= -9.5) {
      if (cz > -2.2) return 'corridor';
      if (cx < -11.5) return 'classroom';
      if (cx < -2.5) return 'artroom';
      if (cx < 6.5) return 'science';
      if (cx < 15.5) return 'office';
      return 'corridor';
    }
    if (cz >= 2.1) {
      if (cx >= -4.5 && cx <= 4.5) return 'lobby';
      if (cx >= 4.8 && cx <= 11.5) return 'bathroom';
    }
    return 'corridor';
  }
  for (const w of WALLS) {
    const [x1, z1] = w.a, [x2, z2] = w.b;
    const len = Math.hypot(x2 - x1, z2 - z1);
    const cx = (x1 + x2) / 2, cz = (z1 + z2) / 2;
    const kind = wallKindAt(cx, cz);
    const horizontal = Math.abs(x2 - x1) >= Math.abs(z2 - z1);
    const mat = wallMat(kind, len + 0.3, w.h);
    const m = box(root, horizontal ? len + 0.3 : 0.3, w.h, horizontal ? 0.3 : len + 0.3, mat, cx, w.h / 2, cz);
    m.receiveShadow = true;
    // skirting board
    box(root, horizontal ? len + 0.3 : 0.34, 0.14, horizontal ? 0.34 : len + 0.3, simpleMat(0x141a18, 0.8), cx, 0.07, cz);
  }

  // ==================================================== doors
  const doorObjects = {};
  const doorSeed = { d_classroom: 1311, d_art: 1321, d_science: 1331, d_office: 1341, d_bathroom: 1351, d_basement: 1361 };
  for (const d of DOORS) {
    const g = new THREE.Group();
    root.add(g);
    const xOri = d.orientation === 'x';
    const [dx1, dz1, dx2, dz2] = d.doorway;
    const [cx, cz] = d.center;
    const dw = xOri ? dx2 - dx1 : dz2 - dz1;
    const leafW = dw - 0.04, leafH = 2.36, leafT = 0.075;
    // frame
    const frameMat = M.woodDark();
    if (xOri) {
      box(g, 0.14, 2.55, 0.4, frameMat, dx1 - 0.0, 1.275, cz);
      box(g, 0.14, 2.55, 0.4, frameMat, dx2 + 0.0, 1.275, cz);
      box(g, dw + 0.28, 0.16, 0.4, frameMat, cx, 2.55, cz);
    } else {
      box(g, 0.4, 2.55, 0.14, frameMat, cx, 1.275, dz1);
      box(g, 0.4, 2.55, 0.14, frameMat, cx, 1.275, dz2);
      box(g, 0.4, 0.16, dw + 0.28, frameMat, cx, 2.55, cz);
    }
    // sign plate above door
    const signTex = makeSign(d.name, { w: 512, h: 128, bg: d.id === 'd_basement' ? '#2a1414' : '#182420', fg: d.id === 'd_basement' ? '#d8a0a0' : '#cfd8c8', glow: d.id === 'd_basement' ? '#6a1a1a' : '#2a6a5a' });
    const signMat = new THREE.MeshBasicMaterial({ map: signTex, toneMapped: false });
    const signMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.275), signMat);
    if (xOri) { signMesh.position.set(cx, 2.86, cz + 0.17); signMesh.rotation.y = 0; } else { signMesh.position.set(cx - 0.17, 2.86, cz); signMesh.rotation.y = -Math.PI / 2; }
    g.add(signMesh);

    // leaf with hinge at the left jamb (as seen from corridor / outside)
    const hinge = new THREE.Group();
    if (xOri) hinge.position.set(cx - leafW / 2, 0, cz); else hinge.position.set(cx, 0, cz - leafW / 2);
    g.add(hinge);
    const doorBase = d.id === 'd_basement' ? [58, 40, 34] : [54, 42, 30];
    const doorTex = T.door(doorSeed[d.id], doorBase, d.id === 'd_basement' ? '출입금지' : (d.id === 'd_bathroom' ? '화장실' : d.id === 'd_office' ? '교무실' : d.id === 'd_science' ? '과학실' : d.id === 'd_art' ? '미술실' : '1-1'));
    const leafMatFront = new THREE.MeshStandardMaterial({ map: doorTex, roughness: 0.78, emissive: new THREE.Color(0x05080c), emissiveIntensity: 1 });
    const leafMatSide = simpleMat(d.id === 'd_basement' ? 0x3a2c24 : 0x34281c, 0.8);
    const leafMats = xOri ? [leafMatSide, leafMatSide, leafMatSide, leafMatSide, leafMatFront, leafMatFront] : [leafMatFront, leafMatFront, leafMatSide, leafMatSide, leafMatSide, leafMatSide];
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(xOri ? leafW : leafT, leafH, xOri ? leafT : leafW), leafMats);
    leaf.position.set(xOri ? leafW / 2 : 0, leafH / 2 + 0.02, xOri ? 0 : leafW / 2);
    leaf.castShadow = true;
    hinge.add(leaf);
    // handle + lock
    const handle = sph(hinge, 0.03, simpleMat(0x9a9f9c, 0.35, { metal: 0.8 }), xOri ? leafW - 0.12 : 0.04, 1.08, xOri ? 0.05 : leafW - 0.12);
    void handle;
    if (d.id === 'd_basement') {
      // chains + padlock
      const chainMat = simpleMat(0x4a4e50, 0.5, { metal: 0.8 });
      for (let i = 0; i < 5; i++) box(hinge, 0.03, 0.09, 0.03, chainMat, 0.05, 1.15 + (i % 2) * 0.03, (xOri ? 0.28 : 0.25) + i * 0.19);
      const lock = box(hinge, 0.1, 0.14, 0.06, simpleMat(0x7a5a22, 0.4, { metal: 0.8 }), 0.06, 1.12, 0.55);
      void lock;
    }
    doorObjects[d.id] = { hinge, leaf, g, open: false, angle: 0, dir: xOri ? (d.zone === 'bathroom' ? -1 : 1) : 1 };
  }

  // ==================================================== ceiling light fixtures
  const fixtures = [];
  let furnaceLight = null;
  const fixtureGeo = new THREE.BoxGeometry(1.25, 0.09, 0.16);
  function addFixture(zone, x, y, z, { ry = 0, flicker = 0.6, cool = 0x8fdcff, intensity = 2.2, dist = 11, hanging = false, dead = false } = {}) {
    const g = new THREE.Group();
    g.position.set(x, y, z); g.rotation.y = ry;
    root.add(g);
    box(g, 1.35, 0.07, 0.26, simpleMat(0x3a4042, 0.6, { metal: 0.4 }), 0, 0.06, 0);
    const tubeMat = new THREE.MeshStandardMaterial({ color: 0x334244, emissive: new THREE.Color(cool), emissiveIntensity: 0, roughness: 0.4 });
    const tube = new THREE.Mesh(fixtureGeo, tubeMat); tube.position.y = 0; g.add(tube);
    if (hanging) {
      cyl(g, 0.008, 0.008, 0.5, simpleMat(0x2a2e30, 0.6), -0.5, 0.3, 0, 6);
      cyl(g, 0.008, 0.008, 0.3, simpleMat(0x2a2e30, 0.6), 0.5, 0.2, 0, 6);
      g.rotation.z = 0.12; g.rotation.x = 0.08;
    }
    const light = new THREE.PointLight(new THREE.Color(cool), 0, dist, 1.8);
    light.position.set(0, -0.15, 0);
    g.add(light);
    const fx = { zone, g, tube, tubeMat, light, baseI: dead ? 0 : intensity, dead, flicker, timer: rng() * 3, on: !dead, burst: 0, seed: rng() * 100 };
    fixtures.push(fx);
    return fx;
  }
  // corridor
  addFixture('corridor', -13.5, 3.25, 0, { flicker: 0.55, intensity: 2.6, dist: 13 });
  addFixture('corridor', -1.5, 3.25, 0, { flicker: 0.7, intensity: 2.4, dist: 13, hanging: true });
  addFixture('corridor', 10.5, 3.25, 0, { flicker: 0.6, intensity: 2.3, dist: 13 });
  addFixture('corridor', 16.8, 3.25, 0, { flicker: 0.45, intensity: 1.8, dist: 10, cool: 0x6fd0ff });
  // rooms
  addFixture('lobby', 0, 3.25, 5.0, { flicker: 0.65, intensity: 2.1, dist: 10 });
  addFixture('classroom', -16, 3.2, -6.0, { flicker: 0.55, intensity: 2.0, dist: 12, hanging: true, ry: Math.PI / 2 });
  addFixture('artroom', -7, 3.25, -6.0, { flicker: 0.7, intensity: 1.9, dist: 11, cool: 0x7fd4e8 });
  addFixture('science', 2, 3.25, -6.0, { flicker: 0.6, intensity: 1.9, dist: 11, cool: 0x8fe6d0 });
  addFixture('office', 11, 3.25, -6.0, { flicker: 0.5, intensity: 2.0, dist: 11 });
  addFixture('bathroom', 8, 3.25, 5.0, { flicker: 0.75, intensity: 1.7, dist: 10, cool: 0x7fe0d8 });
  addFixture('basement', 25.0, 2.65, -1.0, { flicker: 0.7, intensity: 1.7, dist: 11, cool: 0x5fc8ff });
  addFixture('basement', 30.5, 2.65, 0.6, { flicker: 0.8, intensity: 1.3, dist: 9, cool: 0xff6a4a });
  addFixture('stair', 21.3, 2.65, 0, { flicker: 0.5, intensity: 1.2, dist: 6, cool: 0xff5040 });

  // ==================================================== windows (rainy night glass)
  const windowLights = [];
  const clueLights = [];
  function addWindow(x, y, z, w, h, ry) {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; root.add(g);
    const frame = M.woodDark();
    box(g, w + 0.18, 0.12, 0.14, frame, 0, h / 2 + 0.05, 0);
    box(g, w + 0.18, 0.12, 0.14, frame, 0, -h / 2 - 0.05, 0);
    box(g, 0.12, h + 0.2, 0.14, frame, -w / 2 - 0.04, 0, 0);
    box(g, 0.12, h + 0.2, 0.14, frame, w / 2 + 0.04, 0, 0);
    // mullions (창문 살)
    box(g, 0.05, h, 0.08, frame, 0, 0, 0.02);
    box(g, w, 0.05, 0.08, frame, 0, 0, 0.02);
    box(g, w, 0.04, 0.07, frame, 0, h * 0.22, 0.02);
    box(g, w, 0.04, 0.07, frame, 0, -h * 0.22, 0.02);
    const glassMat = new THREE.MeshStandardMaterial({ map: T.window(), emissive: new THREE.Color(0x6f9fd8), emissiveMap: T.window(), emissiveIntensity: 0.55, roughness: 0.1, metalness: 0.1, color: 0x2a3a50 });
    plane(g, w, h, glassMat, 0, 0, -0.01);
    // faint blue light spilling in from the moon
    const spill = new THREE.PointLight(0x4f86c8, 0.7, 5.5, 2); spill.position.set(0, 0, 0.5); g.add(spill);
    windowLights.push({ light: spill, x, z });
    return g;
  }
  // classroom west wall (x=-19.85), art north wall, science north wall, office east wall, bathroom high window, lobby entrance glass
  addWindow(-19.82, 1.95, -4.6, 1.5, 1.9, Math.PI / 2);
  addWindow(-19.82, 1.95, -7.6, 1.5, 1.9, Math.PI / 2);
  addWindow(-8.6, 2.05, -9.82, 2.0, 1.7, 0);
  addWindow(-5.2, 2.05, -9.82, 2.0, 1.7, 0);
  addWindow(0.2, 2.05, -9.82, 2.0, 1.6, 0);
  addWindow(13.6, 2.0, -4.5, 1.6, 1.8, -Math.PI / 2);
  addWindow(8.0, 2.6, 7.98, 1.6, 0.9, Math.PI);

  // lobby entrance double door (south, z=8) — chained shut
  {
    const g = new THREE.Group(); g.position.set(0, 0, 7.9); root.add(g);
    box(g, 3.5, 0.2, 0.25, M.woodDark(), 0, 2.72, 0);
    for (const s of [-1, 1]) {
      box(g, 1.55, 2.5, 0.1, M.woodDark(), s * 0.8, 1.3, 0.02);
      const glassMat = new THREE.MeshStandardMaterial({ map: T.window(), emissive: new THREE.Color(0x6f9fd8), emissiveMap: T.window(), emissiveIntensity: 0.5, roughness: 0.08, color: 0x26364a });
      plane(g, 1.15, 1.5, glassMat, s * 0.8, 1.55, -0.04, Math.PI);
      sph(g, 0.035, simpleMat(0x8f9694, 0.35, { metal: 0.8 }), s * 0.16, 1.05, -0.08);
    }
    // chains + padlock
    const chainMat = simpleMat(0x555a5c, 0.45, { metal: 0.85 });
    for (let i = 0; i < 9; i++) { const a = (i / 8 - 0.5) * 0.9; box(g, 0.05, 0.12, 0.04, chainMat, -0.55 + i * 0.14, 1.08 - Math.cos(a) * 0.08, -0.1); }
    box(g, 0.14, 0.18, 0.07, simpleMat(0x8a6a28, 0.4, { metal: 0.8 }), 0, 1.02, -0.15);
  }

  // ==================================================== ZONE: LOBBY
  {
    // shoe rack along west wall [-4, 3.0 .. -3.35, 6.8]
    const g = new THREE.Group(); root.add(g);
    const rackMat = M.woodDark();
    box(g, 0.62, 1.05, 3.8, rackMat, -3.68, 0.525, 4.9);
    box(g, 0.05, 1.0, 3.76, simpleMat(0x1c1410, 0.85), -3.38, 0.52, 4.9);
    for (let r = 0; r < 3; r++) {
      box(g, 0.6, 0.035, 3.76, rackMat, -3.66, 0.28 + r * 0.34, 4.9);
      for (let c = 0; c < 8; c++) {
        const z = 3.2 + c * 0.45;
        // cubbies: some shoes, some empty
        if (rng() < 0.55) {
          const col = rng() < 0.5 ? 0x2a2e36 : 0x3a3630;
          for (let k = 0; k < 2; k++) {
            const shoe = box(g, 0.12, 0.1, 0.24, simpleMat(col, 0.8), -3.42 - k * 0.14, 0.36 + r * 0.34, z + (rng() - 0.5) * 0.08, 0, 0, 0, 0);
            void shoe;
          }
        }
      }
    }
    // a single tiny yellow child's sneaker left on top of the rack (clue visible)
    box(g, 0.11, 0.09, 0.2, simpleMat(0xd8b42a, 0.7, { emissive: 0x2a2204, ei: 0.9 }), -3.5, 1.1, 4.6);
    box(g, 0.115, 0.03, 0.21, simpleMat(0xe8e4d8, 0.6), -3.5, 1.045, 4.6);

    // reception / security desk [1.6..3.3, 5.4..6.4]
    const desk = new THREE.Group(); root.add(desk);
    box(desk, 1.8, 0.95, 1.1, M.wood(), 2.45, 0.475, 5.9);
    box(desk, 1.9, 0.06, 1.2, M.woodDark(), 2.45, 0.98, 5.9);
    // CRT monitor
    box(desk, 0.5, 0.4, 0.42, simpleMat(0x2c2f2c, 0.7), 2.6, 1.22, 6.05);
    const scr = plane(desk, 0.38, 0.28, new THREE.MeshStandardMaterial({ color: 0x0f2a30, emissive: 0x2fa8c8, emissiveIntensity: 1.1, roughness: 0.3 }), 2.6, 1.22, 5.83, Math.PI);
    void scr;
    box(desk, 0.55, 0.03, 0.22, simpleMat(0x3a3d3a, 0.7), 2.6, 1.03, 5.55);
    // desk bell + ledger
    sph(desk, 0.06, simpleMat(0x8a8f8c, 0.3, { metal: 0.8 }), 1.95, 1.08, 5.65, 1, 0.65, 1);
    box(desk, 0.36, 0.04, 0.28, M.paper(2101, { w: 200, h: 140 }), 2.1, 1.03, 6.1, 0.2);
    // chair
    box(desk, 0.5, 0.07, 0.5, simpleMat(0x1c2024, 0.8), 2.45, 0.5, 6.6);
    box(desk, 0.5, 0.55, 0.07, simpleMat(0x1c2024, 0.8), 2.45, 0.82, 6.84);

    // potted dead plant
    cyl(root, 0.22, 0.17, 0.42, simpleMat(0x4a3428, 0.85), -3.62, 0.21, 7.5, 14);
    for (let i = 0; i < 7; i++) {
      const b = cyl(root, 0.008, 0.014, 0.75 + rng() * 0.4, simpleMat(0x3a3020, 0.9), -3.62 + (rng() - 0.5) * 0.1, 0.85, 7.5 + (rng() - 0.5) * 0.1, 6);
      b.rotation.z = (rng() - 0.5) * 0.9; b.rotation.x = (rng() - 0.5) * 0.7;
    }
    // wall clock (stopped at 3:17)
    const clockTex = (() => { const c = makeCanvas(256); const ctx = c.getContext('2d'); ctx.fillStyle = '#b9b4a2'; ctx.beginPath(); ctx.arc(128, 128, 120, 0, 6.28); ctx.fill(); ctx.strokeStyle = '#222'; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(128, 128, 116, 0, 6.28); ctx.stroke(); ctx.lineWidth = 6; for (let i = 0; i < 12; i++) { const a = i / 12 * 6.28; ctx.beginPath(); ctx.moveTo(128 + Math.cos(a) * 96, 128 + Math.sin(a) * 96); ctx.lineTo(128 + Math.cos(a) * 110, 128 + Math.sin(a) * 110); ctx.stroke(); } ctx.strokeStyle = '#111'; ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(128, 128); ctx.lineTo(128 + Math.cos(-1.05) * 62, 128 + Math.sin(-1.05) * 62); ctx.stroke(); ctx.beginPath(); ctx.moveTo(128, 128); ctx.lineTo(128 + Math.cos(0.55) * 92, 128 + Math.sin(0.55) * 92); ctx.stroke(); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
    const clock = new THREE.Mesh(new THREE.CircleGeometry(0.32, 28), new THREE.MeshStandardMaterial({ map: clockTex, roughness: 0.6, emissive: 0x1a1a18, emissiveIntensity: 0.8 }));
    clock.position.set(3.83, 2.35, 4.8); clock.rotation.y = -Math.PI / 2; root.add(clock);
    // notice board by entrance
    plane(root, 1.3, 0.9, new THREE.MeshStandardMaterial({ map: T.bulletin(), roughness: 0.9, emissive: 0x14100a, emissiveIntensity: 0.8 }), 3.82, 1.55, 6.2, -Math.PI / 2);
    // blood drag marks leading to corridor
    const bloodMat = new THREE.MeshBasicMaterial({ map: T.blood(), transparent: true, opacity: 0.75, depthWrite: false });
    for (let i = 0; i < 4; i++) { const b = plane(root, 1.2, 1.2, bloodMat, (rng() - 0.5) * 1.5, 0.012, 4.4 + i * 0.7, rng() * 3, -Math.PI / 2); void b; }
  }

  // ==================================================== ZONE: CORRIDOR
  {
    // lockers
    const lockerMaps = T.locker();
    const lockerMat = new THREE.MeshStandardMaterial({ map: lockerMaps.map, bumpMap: lockerMaps.bumpMap, bumpScale: 0.35, roughnessMap: lockerMaps.roughnessMap, roughness: 1, metalness: 0.55, emissive: new THREE.Color(0x04080a), emissiveIntensity: 1 });
    const banks = [
      { x1: -19.5, x2: -17.4, n: 3, start: 1 },
      { x1: -11.9, x2: -8.2, n: 5, start: 16, special: 17 },
      { x1: -2.6, x2: 0.9, n: 5, start: 22 },
      { x1: 15.3, x2: 19.4, n: 6, start: 31 }
    ];
    const lockerGeo = new THREE.BoxGeometry(1, 1, 1);
    const numCache = {};
    for (const b of banks) {
      const totalW = b.x2 - b.x1; const w = totalW / b.n;
      for (let i = 0; i < b.n; i++) {
        const cx = b.x1 + w * (i + 0.5);
        const isSpecial = b.special && b.start + i === b.special;
        const m = new THREE.Mesh(lockerGeo, lockerMat);
        m.scale.set(w - 0.03, 1.9, 0.38); m.position.set(cx, 0.95, -1.65);
        root.add(m);
        if (isSpecial) {
          // locker 17 slightly ajar with cold light leaking out
          box(root, 0.02, 1.8, 0.36, simpleMat(0x0b1010, 0.8), cx - w / 2 + 0.03, 0.95, -1.47, 0.35);
          const leak = new THREE.PointLight(0x5fd6ff, 0.9, 2.4, 2); leak.position.set(cx, 1.0, -1.3); root.add(leak);
          clueLights.push({ light: leak, x: cx, z: -1.3 });
        }
        // number plate
        const num = b.start + i;
        if (!numCache[num]) {
          const tex = makeSign(String(num), { w: 96, h: 64, bg: '#151b18', fg: '#b9c4b4', border: '#3a4640', font: 'bold 44px "Apple SD Gothic Neo",sans-serif' });
          numCache[num] = new THREE.MeshBasicMaterial({ map: tex, transparent: false });
        }
        const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.1), numCache[num]);
        plate.position.set(cx, 1.62, -1.455); root.add(plate);
      }
    }
    // bulletin board (south wall near lobby) — clue diary1 pinned here at x=3.4
    plane(root, 2.8, 1.75, new THREE.MeshStandardMaterial({ map: T.bulletin(), roughness: 0.9, emissive: 0x1a140c, emissiveIntensity: 0.9 }), 3.5, 1.55, 1.83, Math.PI);
    box(root, 2.9, 0.06, 0.05, M.woodDark(), 3.5, 2.45, 1.84);
    box(root, 2.9, 0.06, 0.05, M.woodDark(), 3.5, 0.65, 1.84);
    // fallen ceiling fixture debris [5.6..7.1, 1.25..1.85]
    const deb = new THREE.Group(); root.add(deb);
    box(deb, 1.4, 0.07, 0.28, simpleMat(0x3c4244, 0.6, { metal: 0.4 }), 6.35, 0.1, 1.55, 0.5, 0, 0.25);
    cyl(deb, 0.03, 0.03, 1.2, simpleMat(0x7fa0aa, 0.2, { emissive: 0x0e2228, ei: 1 }), 6.3, 0.14, 1.5, 8, 0, 0, Math.PI / 2 + 0.3);
    for (let i = 0; i < 8; i++) box(deb, 0.06 + rng() * 0.08, 0.015, 0.05 + rng() * 0.06, simpleMat(0x88a4ac, 0.15, { emissive: 0x0a1a1e, ei: 0.8 }), 5.7 + rng() * 1.3, 0.02, 1.3 + rng() * 0.5, rng() * 3);
    // blood trail along floor near lockers L4
    const bloodMat = new THREE.MeshBasicMaterial({ map: T.blood(), transparent: true, opacity: 0.7, depthWrite: false });
    for (let i = 0; i < 5; i++) plane(root, 1.5, 1.0, bloodMat, 14.6 + i * 1.0, 0.012, -1.2 + (i % 2) * 0.6, rng() * 3, -Math.PI / 2);
    // wall frames / notices between doors
    for (const x of [-13.8, -4.8, 5.0, 8.4, 13.4]) {
      plane(root, 0.8, 1.05, new THREE.MeshStandardMaterial({ color: 0x22262a, roughness: 0.9 }), x, 1.75, -1.84, 0);
      plane(root, 0.66, 0.9, M.paper(2201 + Math.round(x * 10), { w: 180, h: 240 }), x, 1.75, -1.835, 0);
    }
    // fire extinguisher near lobby arch
    cyl(root, 0.075, 0.075, 0.5, M.red(), 1.95, 0.45, 1.62, 14);
    cyl(root, 0.025, 0.03, 0.14, simpleMat(0x202426, 0.5, { metal: 0.6 }), 1.95, 0.77, 1.62, 10);
    // standing wet-floor sign (south side)
    box(root, 0.36, 0.6, 0.03, simpleMat(0xb9a428, 0.6, { emissive: 0x201c06, ei: 0.8 }), -5.5, 0.32, 1.5, 0.25, 0, 0.08);
    box(root, 0.36, 0.03, 0.3, simpleMat(0x8a7a20, 0.7), -5.5, 0.02, 1.55, 0.25);
    // hanging fire hose reel / sprinkler pipes along ceiling
    cyl(root, 0.035, 0.035, 39.6, simpleMat(0x3a4244, 0.5, { metal: 0.6 }), -0.1, 3.3, -1.75, 8, 0, 0, Math.PI / 2);
    // children's yellow chalk hopscotch near locker 17
    for (let i = 0; i < 5; i++) box(root, 0.4, 0.008, 0.4, simpleMat(0xd8c84a, 0.9, { emissive: 0x181404, ei: 0.7 }), -9.5 + i * 0.5, 0.008, -1.05 + (i % 2) * 0.12, rng() * 0.4);
  }

  // ==================================================== ZONE: CLASSROOM
  {
    // blackboard on north wall (z=-9.82)
    box(root, 5.5, 2.15, 0.1, M.woodDark(), -16, 1.65, -9.82);
    plane(root, 5.2, 1.95, new THREE.MeshStandardMaterial({ map: T.blackboard(), roughness: 0.85, emissive: 0x0c1812, emissiveIntensity: 0.9 }), -16, 1.65, -9.76);
    box(root, 5.3, 0.06, 0.16, M.woodDark(), -16, 0.6, -9.7); // chalk tray
    for (let i = 0; i < 6; i++) box(root, 0.08, 0.018, 0.018, simpleMat(i % 2 ? 0xd8d4c4 : 0xd8c050, 0.9), -17.6 + i * 0.55 + rng() * 0.2, 0.64, -9.7, rng() * 0.6);
    box(root, 0.16, 0.05, 0.07, simpleMat(0x2a2622, 0.9), -14.2, 0.65, -9.7);
    // teacher desk [−16.7..−15.3, −8.9..−8.1]
    box(root, 1.4, 0.08, 0.8, M.wood(), -16, 0.8, -8.5);
    box(root, 1.25, 0.72, 0.68, M.woodDark(), -16, 0.38, -8.5);
    box(root, 1.3, 0.5, 0.06, M.wood(), -16, 0.4, -8.14); // front panel
    // drawer ajar
    box(root, 0.42, 0.12, 0.3, M.woodDark(), -15.7, 0.62, -8.02, 0, 0.12);
    // papers, books, bell, mug
    box(root, 0.36, 0.05, 0.28, M.paper(2301, { w: 200, h: 150 }), -16.3, 0.86, -8.6, 0.15);
    box(root, 0.3, 0.04, 0.22, M.paper(2302, { w: 200, h: 150 }), -16.25, 0.9, -8.58, -0.2);
    box(root, 0.16, 0.24, 0.22, simpleMat(0x3a2a20, 0.8), -16.5, 0.95, -8.4, 0.1);
    cyl(root, 0.045, 0.04, 0.1, simpleMat(0xb8b4a4, 0.5), -15.55, 0.89, -8.75, 14);
    sph(root, 0.055, simpleMat(0x8a8f8c, 0.3, { metal: 0.8 }), -15.55, 0.88, -8.3, 1, 0.65, 1);
    // teacher chair
    box(root, 0.46, 0.06, 0.46, simpleMat(0x1c2024, 0.8), -16, 0.46, -9.15);
    box(root, 0.46, 0.5, 0.06, simpleMat(0x1c2024, 0.8), -16, 0.78, -9.36);
    // student desks 3x3
    const deskTop = M.wood(); const metal = M.metal([68, 70, 72], 0.35, 21);
    const cols = [-18.5, -16.0, -13.5], rows = [-6.8, -5.2, -3.6];
    let idx = 0;
    for (const rz of rows) for (const cx of cols) {
      idx++;
      const g = new THREE.Group(); root.add(g); g.position.set(cx, 0, rz);
      box(g, 1.12, 0.045, 0.5, deskTop, 0, 0.72, 0);
      box(g, 1.0, 0.3, 0.42, metal, 0, 0.53, 0);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(g, 0.018, 0.018, 0.7, metal, sx * 0.5, 0.36, sz * 0.2, 6);
      // chair
      const chairX = (idx % 2 === 0) ? 0 : 0.05;
      if (idx === 5) { // knocked over chair
        box(g, 0.42, 0.045, 0.42, simpleMat(0x4a3a28, 0.8), chairX, 0.24, 0.5, 0.4, 0, 1.2);
      } else {
        box(g, 0.42, 0.04, 0.4, simpleMat(0x4a3a28, 0.8), chairX, 0.42, 0.56);
        box(g, 0.42, 0.42, 0.04, simpleMat(0x4a3a28, 0.8), chairX, 0.66, 0.77, 0, -0.08);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(g, 0.014, 0.014, 0.42, metal, chairX + sx * 0.18, 0.21, 0.56 + sz * 0.16, 6);
      }
      // items on desks
      const r = rng();
      if (r < 0.5) box(g, 0.24, 0.025, 0.32, M.paper(2350 + idx, { w: 160, h: 220, drawing: idx === 4 ? 'page1' : null }), (rng() - 0.5) * 0.4, 0.76, (rng() - 0.5) * 0.15, rng() * 0.6);
      if (r > 0.3 && r < 0.8) box(g, 0.2, 0.06, 0.26, simpleMat([0x2a3a4a, 0x4a2a2a, 0x2a4a3a][idx % 3], 0.85), (rng() - 0.5) * 0.5, 0.78, (rng() - 0.5) * 0.2, rng() * 0.5);
      if (idx === 7) { // backpack hanging on chair
        box(g, 0.26, 0.34, 0.14, simpleMat(0x1c2a3a, 0.85), 0.3, 0.55, 0.62, 0.2, 0.1);
      }
      if (idx === 6) { // doll sits under this desk (clue anchor at -12.65,-5.6 is just east of row 5/6)
        // (visual clue object added below)
      }
    }
    // doll visual under desk 6 (cx -13.5, rz -5.2)
    // shelf & cubby
    box(root, 0.5, 1.8, 3.6, M.woodDark(), -19.6, 0.9, -5.9);
    box(root, 1.15, 0.9, 0.58, M.wood(), -12.72, 0.45, -9.56);
    // wall decorations
    plane(root, 1.2, 0.8, new THREE.MeshStandardMaterial({ map: T.bulletin(), roughness: 0.9, emissive: 0x14100a, emissiveIntensity: 0.8 }), -12.17, 1.7, -4.0, -Math.PI / 2);
    // scattered papers on the floor
    for (let i = 0; i < 14; i++) plane(root, 0.28, 0.36, M.paper(2400 + i, { w: 150, h: 200 }), -19.2 + rng() * 6.6, 0.013, -9.2 + rng() * 6.2, rng() * 6.28, -Math.PI / 2);
  }

  // ==================================================== ZONE: ART ROOM
  {
    // pedestal + plaster bust at (-7.5, -6.8)
    const g = new THREE.Group(); root.add(g); g.position.set(-7.5, 0, -6.8);
    box(g, 0.8, 1.0, 0.8, simpleMat(0x8a8880, 0.85), 0, 0.5, 0);
    box(g, 0.9, 0.07, 0.9, simpleMat(0x6a6860, 0.85), 0, 1.03, 0);
    // bust: shoulders + neck + head + hollow eyes
    const pl = M.plaster();
    sph(g, 0.3, pl, 0, 1.18, 0, 1.15, 0.42, 0.65);
    cyl(g, 0.09, 0.11, 0.2, pl, 0, 1.38, 0.0, 14);
    const bh = sph(g, 0.17, pl, 0, 1.62, 0.01, 0.86, 1.12, 0.94, 24, 18);
    void bh;
    // hair bun & drapery
    sph(g, 0.1, pl, 0, 1.72, -0.13, 1, 0.9, 0.9);
    for (const s of [-1, 1]) {
      sph(g, 0.036, simpleMat(0x101010, 0.9), s * 0.062, 1.635, 0.135, 1, 0.8, 0.4); // hollow eye holes
      const socket = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.011, 8, 16), pl); socket.position.set(s * 0.062, 1.635, 0.136); g.add(socket);
    }
    // nose & mouth ridge
    box(g, 0.035, 0.07, 0.06, pl, 0, 1.59, 0.155, 0, 0.25);
    box(g, 0.07, 0.014, 0.03, simpleMat(0x3a3832, 0.9), 0, 1.53, 0.145);
    // easel A (clue diary2 on it) at (-9.4, -5.2) facing south-east
    function easel(x, z, ry, variant, seed) {
      const e = new THREE.Group(); e.position.set(x, 0, z); e.rotation.y = ry; root.add(e);
      const wood = M.wood();
      for (const sx of [-1, 1]) { const leg = box(e, 0.045, 1.75, 0.045, wood, sx * 0.28, 0.87, 0.04, 0, 0, sx * -0.16); void leg; }
      box(e, 0.05, 1.78, 0.045, wood, 0, 0.89, -0.26, 0, -0.3);
      box(e, 0.72, 0.05, 0.09, wood, 0, 0.84, 0.11);
      box(e, 0.66, 0.86, 0.035, M.woodDark(), 0, 1.32, 0.06, 0, -0.08);
      const canvasMat = new THREE.MeshStandardMaterial({ map: T.painting(seed, variant), roughness: 0.85, emissive: 0x141410, emissiveIntensity: 0.9 });
      plane(e, 0.58, 0.78, canvasMat, 0, 1.32, 0.082, 0, -0.08);
      // paint palette & brush on the tray
      sph(e, 0.09, M.wood(), 0.22, 0.89, 0.14, 1.2, 0.12, 0.9);
      cyl(e, 0.006, 0.003, 0.24, simpleMat(0x8a6a4a, 0.8), -0.22, 0.92, 0.16, 6, 0, 0, 1.2);
      return e;
    }
    easel(-9.4, -5.2, 0.35, 0, 1101);
    easel(-5.0, -6.6, -0.3, 1, 1102);
    easel(-9.6, -8.3, 0.2, 2, 1103);
    // paint table [-6.0..-4.4, -8.2..-7.4]
    box(root, 1.6, 0.07, 0.8, M.wood(), -5.2, 0.86, -7.8);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(root, 0.03, 0.03, 0.85, M.woodDark(), -5.2 + sx * 0.7, 0.42, -7.8 + sz * 0.3, 8);
    const paintCols = [0xb03030, 0x3a7ab0, 0xd8c040, 0x3a8a4a, 0xe0e0d8, 0x6a3a8a];
    for (let i = 0; i < 6; i++) {
      const px = -5.85 + (i % 3) * 0.32, pz = -7.95 + Math.floor(i / 3) * 0.3;
      cyl(root, 0.045, 0.045, 0.12, simpleMat(paintCols[i], 0.35, { emissive: paintCols[i], ei: 0.12 }), px, 0.96, pz, 12);
      cyl(root, 0.047, 0.047, 0.02, simpleMat(0x2a2a2a, 0.5), px, 1.03, pz, 12);
    }
    for (let i = 0; i < 4; i++) { const br = cyl(root, 0.006, 0.009, 0.3, simpleMat(0x6a5038, 0.8), -5.8 + rng() * 1.2, 0.92, -7.6 + rng() * 0.3, 6, 0, 0, Math.PI / 2 + (rng() - 0.5)); br.rotation.y = rng() * 3; }
    // spilled paint on floor & table
    for (let i = 0; i < 6; i++) { const c = paintCols[i]; const p = plane(root, 0.5 + rng() * 0.6, 0.5 + rng() * 0.5, new THREE.MeshStandardMaterial({ color: c, roughness: 0.15, transparent: true, opacity: 0.65, emissive: c, emissiveIntensity: 0.1 }), -8.5 + rng() * 4, 0.011, -8.8 + rng() * 5.5, rng() * 6, -Math.PI / 2); void p; }
    // sink counter along north wall [-10.85..-8.6, -9.85..-9.25]
    box(root, 2.25, 0.14, 0.6, simpleMat(0x8a9090, 0.35, { metal: 0.7 }), -9.72, 0.86, -9.55);
    box(root, 2.1, 0.8, 0.52, simpleMat(0x3a4244, 0.7), -9.72, 0.42, -9.55);
    box(root, 0.7, 0.12, 0.4, simpleMat(0x1a1e20, 0.3), -10.15, 0.9, -9.55);
    cyl(root, 0.02, 0.02, 0.28, simpleMat(0x9a9f9c, 0.3, { metal: 0.8 }), -10.15, 1.08, -9.78, 8, 0, 0.4);
    // cabinet [-3.6..-3.15, -9.2..-7.2] (clue key_science at its front, -3.95,-8.2)
    box(root, 0.45, 1.85, 2.0, M.metal([58, 68, 66], 0.5, 31), -3.38, 0.925, -8.2);
    for (let i = 0; i < 2; i++) box(root, 0.03, 0.7, 0.02, simpleMat(0x1a1e1e, 0.5, { metal: 0.6 }), -3.6, 1.25 - i * 0.8, -8.75, 0, 0, 0.02);
    // plaster shelf on west wall [-10.85..-10.45, -7.4..-5.8]
    box(root, 0.4, 1.8, 1.6, M.woodDark(), -10.65, 0.9, -6.6);
    for (let r = 0; r < 3; r++) {
      box(root, 0.36, 0.03, 1.55, M.wood(), -10.62, 0.5 + r * 0.52, -6.6);
      for (let c = 0; c < 3; c++) {
        const px = -10.6, pz = -7.2 + c * 0.5, py = 0.52 + r * 0.52;
        const kind = (r + c) % 4;
        if (kind === 0) sph(root, 0.09, M.plaster(), px, py + 0.1, pz);
        else if (kind === 1) cyl(root, 0.03, 0.08, 0.2, M.plaster(), px, py + 0.1, pz, 10);
        else if (kind === 2) box(root, 0.14, 0.2, 0.12, M.plaster(), px, py + 0.1, pz, rng() * 0.4);
        else sph(root, 0.07, M.plaster(), px, py + 0.08, pz, 1, 1.2, 0.8);
      }
    }
    // stool
    cyl(root, 0.17, 0.15, 0.05, M.wood(), -8.1, 0.5, -6.9, 16);
    for (let i = 0; i < 3; i++) { const a = i / 3 * 6.28; cyl(root, 0.02, 0.02, 0.5, M.woodDark(), -8.1 + Math.cos(a) * 0.13, 0.25, -6.9 + Math.sin(a) * 0.13, 6); }
    // hanging cloth & paper sheets
    plane(root, 2.2, 1.6, new THREE.MeshStandardMaterial({ color: 0x3a4854, roughness: 0.9 }), -3.17, 1.9, -4.2, -Math.PI / 2);
  }

  // ==================================================== ZONE: SCIENCE LAB
  {
    const metal = M.metal([70, 78, 80], 0.45, 41);
    const benchTop = simpleMat(0x2a2f30, 0.35, { metal: 0.1 });
    function bench(x1, z1, x2, z2, withSink = true, seed = 1) {
      const cx = (x1 + x2) / 2, cz = (z1 + z2) / 2, w = x2 - x1, d = z2 - z1;
      box(root, w, 0.07, d, benchTop, cx, 0.86, cz);
      box(root, w - 0.12, 0.78, d - 0.1, metal, cx, 0.43, cz);
      for (const sx of [-1, 1]) box(root, 0.03, 0.7, d - 0.2, simpleMat(0x1a2022, 0.6), cx + sx * (w / 2 - 0.3), 0.43, cz);
      if (withSink) {
        box(root, 0.32, 0.05, 0.26, simpleMat(0x15191a, 0.25, { metal: 0.4 }), cx - w * 0.25, 0.88, cz);
        cyl(root, 0.015, 0.015, 0.24, simpleMat(0x9aa09e, 0.25, { metal: 0.85 }), cx - w * 0.25, 1.0, cz - d * 0.32, 8, 0, 0.4);
      }
      // glassware & burners
      for (let i = 0; i < 5; i++) {
        const px = cx + (rng() - 0.5) * (w - 0.6), pz = cz + (rng() - 0.5) * (d - 0.3);
        const kind = Math.floor(rng() * 4);
        if (kind === 0) { cyl(root, 0.045, 0.045, 0.14, M.glass(0x9fd6e6, 0.4), px, 0.965, pz, 12); }
        else if (kind === 1) { cyl(root, 0.03, 0.05, 0.18, M.glass(0xb0e0c8, 0.4), px, 0.985, pz, 12); }
        else if (kind === 2) { cyl(root, 0.012, 0.012, 0.12, M.glass(0xd0e8f0, 0.35), px, 0.95, pz, 8); }
        else { // alcohol lamp
          cyl(root, 0.04, 0.05, 0.08, M.glass(0xe0c878, 0.5), px, 0.93, pz, 12);
          const flame = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.06, 8), new THREE.MeshBasicMaterial({ color: 0x6fd8ff, toneMapped: false }));
          flame.position.set(px, 1.02, pz); root.add(flame);
        }
      }
      // microscope
      if (seed === 1) {
        const mx = cx + 0.5, mz = cz - 0.1;
        box(root, 0.14, 0.03, 0.2, simpleMat(0x23282a, 0.4, { metal: 0.5 }), mx, 0.9, mz);
        box(root, 0.05, 0.24, 0.05, simpleMat(0x23282a, 0.4, { metal: 0.5 }), mx, 1.02, mz - 0.05, 0, 0.25);
        cyl(root, 0.028, 0.035, 0.16, simpleMat(0x2a3034, 0.3, { metal: 0.6 }), mx, 1.13, mz + 0.03, 10, 0, 0.5);
        cyl(root, 0.016, 0.02, 0.05, simpleMat(0x9aa09e, 0.3, { metal: 0.8 }), mx, 1.07, mz + 0.08, 8);
      }
    }
    bench(2.45, -5.975, 4.35, -5.225, true, 1);
    bench(-1.2, -5.975, 0.7, -5.225, false, 2);
    bench(-1.2, -3.6, 0.7, -2.85, true, 3);
    // demo table [2.3..4.5, -8.9..-8.2] + skeleton
    box(root, 2.2, 0.08, 0.7, benchTop, 3.4, 0.88, -8.55);
    box(root, 2.0, 0.84, 0.6, metal, 3.4, 0.44, -8.55);
    const bone = simpleMat(0xcfc9b4, 0.65, { emissive: 0x14130e, ei: 0.9 });
    const sk = new THREE.Group(); sk.position.set(3.4, 0.92, -8.55); root.add(sk);
    // stand
    cyl(sk, 0.025, 0.08, 0.08, metal, 0, 0.04, 0, 10);
    cyl(sk, 0.018, 0.018, 0.95, metal, 0, 0.52, 0, 8);
    // pelvis
    sph(sk, 0.1, bone, 0, 0.86, 0, 1.15, 0.55, 0.65);
    // spine
    for (let i = 0; i < 12; i++) sph(sk, 0.022, bone, 0, 0.92 + i * 0.035, -0.03, 1, 0.7, 1);
    // ribcage: 6 torus ribs + sternum
    for (let i = 0; i < 6; i++) {
      const r = 0.115 - i * 0.008;
      const rib = new THREE.Mesh(new THREE.TorusGeometry(r, 0.011, 6, 20, Math.PI * 1.25), bone);
      rib.rotation.x = Math.PI / 2; rib.rotation.z = Math.PI * 0.875 + 0; rib.position.set(0, 0.98 + i * 0.045, -0.01);
      rib.scale.set(1, 0.72, 1);
      sk.add(rib);
    }
    box(sk, 0.035, 0.24, 0.02, bone, 0, 1.13, 0.085);
    // shoulders + arms
    cyl(sk, 0.016, 0.016, 0.36, bone, 0, 1.3, 0, 8, 0, 0, Math.PI / 2);
    for (const s of [-1, 1]) {
      cyl(sk, 0.013, 0.013, 0.32, bone, s * 0.19, 1.14, 0.01, 8, 0, 0, s * 0.12);
      cyl(sk, 0.012, 0.012, 0.3, bone, s * 0.21, 0.85, 0.03, 8, 0, 0.18, s * 0.06);
      sph(sk, 0.03, bone, s * 0.225, 0.71, 0.05, 0.8, 1.2, 0.5);
    }
    // neck + skull
    cyl(sk, 0.02, 0.02, 0.1, bone, 0, 1.34, 0, 8);
    const skull = sph(sk, 0.105, bone, 0, 1.5, 0.01, 0.9, 1.05, 1.0, 24, 18);
    void skull;
    sph(sk, 0.075, bone, 0, 1.43, 0.055, 0.85, 0.6, 0.8); // jaw
    for (const s of [-1, 1]) sph(sk, 0.026, simpleMat(0x080808, 0.95), s * 0.036, 1.51, 0.1, 1, 1.15, 0.4);
    sph(sk, 0.014, simpleMat(0x080808, 0.95), 0, 1.465, 0.108, 1, 1.2, 0.4);
    for (let i = -2; i <= 2; i++) box(sk, 0.012, 0.02, 0.008, bone, i * 0.016, 1.42, 0.105);
    // shelf with specimen jars [-1.85..-0.4, -9.85..-9.3]
    box(root, 1.45, 2.1, 0.55, M.woodDark(), -1.12, 1.05, -9.58);
    for (let r = 0; r < 4; r++) {
      box(root, 1.38, 0.03, 0.5, M.wood(), -1.12, 0.4 + r * 0.5, -9.56);
      for (let c = 0; c < 4; c++) {
        if (rng() < 0.25) continue;
        const jx = -1.68 + c * 0.36, jy = 0.42 + r * 0.5;
        cyl(root, 0.075, 0.075, 0.24, M.glass(0x8fd8c0, 0.32), jx, jy + 0.12, -9.48, 12);
        cyl(root, 0.08, 0.08, 0.025, simpleMat(0x3a4440, 0.5), jx, jy + 0.25, -9.48, 12);
        // floating specimen inside (dark organ-like blob)
        sph(root, 0.04 + rng() * 0.02, simpleMat(rng() < 0.5 ? 0x4a2a2c : 0x3a4a2a, 0.6, { emissive: 0x100808, ei: 0.5 }), jx + (rng() - 0.5) * 0.02, jy + 0.12, -9.48, 1, 1.2, 0.8);
      }
    }
    // fume hood [4.6..5.85, -9.85..-8.3]
    box(root, 1.25, 2.2, 1.55, metal, 5.22, 1.1, -9.07);
    box(root, 1.05, 0.7, 0.04, M.glass(0x9fd6e6, 0.28), 5.22, 1.5, -8.3);
    box(root, 1.15, 0.06, 1.45, simpleMat(0x1e2426, 0.5), 5.22, 1.02, -9.07);
    for (let i = 0; i < 4; i++) cyl(root, 0.04, 0.04, 0.16, M.glass([0xb04a3a, 0x3a7a5a, 0x8a8a5a, 0x3a5a8a][i], 0.55), 4.85 + i * 0.22, 1.13, -9.1, 10);
    // posters
    plane(root, 1.0, 1.35, new THREE.MeshStandardMaterial({ map: T.painting(1111, 2), roughness: 0.9, emissive: 0x0c1014, emissiveIntensity: 0.8 }), 5.81, 1.85, -4.6, -Math.PI / 2);
    // stools
    for (const [sx, sz] of [[3.4, -6.9], [0.0, -6.8]]) { cyl(root, 0.17, 0.15, 0.05, metal, sx, 0.52, sz, 14); cyl(root, 0.025, 0.03, 0.5, metal, sx, 0.26, sz, 8); }
  }

  // ==================================================== ZONE: OFFICE
  {
    const desktopMat = simpleMat(0x2c2620, 0.7);
    const screenMat = new THREE.MeshStandardMaterial({ color: 0x0c1c26, emissive: 0x2f8ab8, emissiveIntensity: 0.9, roughness: 0.3 });
    const desks = [[8.4, -8.8, 10.2, -8.1], [10.9, -8.8, 12.7, -8.1], [8.4, -6.3, 10.2, -5.6], [10.9, -6.3, 12.7, -5.6]];
    desks.forEach(([x1, z1, x2, z2], i) => {
      const cx = (x1 + x2) / 2, cz = (z1 + z2) / 2, w = x2 - x1, d = z2 - z1;
      box(root, w, 0.07, d, desktopMat, cx, 0.8, cz);
      box(root, w - 0.1, 0.72, d - 0.1, M.woodDark(), cx, 0.4, cz);
      for (const s of [-1, 1]) box(root, 0.42, 0.42, 0.04, M.wood(), cx + s * 0.38, 0.45, cz + d / 2 - 0.02);
      // monitor
      box(root, 0.52, 0.34, 0.04, simpleMat(0x14181c, 0.5), cx + 0.25, 1.04, cz - 0.16, 0.05);
      plane(root, 0.46, 0.28, screenMat, cx + 0.25, 1.04, cz - 0.135, 0.05);
      box(root, 0.08, 0.14, 0.06, simpleMat(0x14181c, 0.5), cx + 0.25, 0.89, cz - 0.18);
      // keyboard / papers / mug
      box(root, 0.42, 0.025, 0.15, simpleMat(0x2c3034, 0.7), cx + 0.25, 0.85, cz + 0.04, 0.05);
      box(root, 0.3, 0.05, 0.24, M.paper(2501 + i * 7, { w: 180, h: 220 }), cx - 0.35, 0.87, cz + 0.05, rng() * 0.4);
      cyl(root, 0.042, 0.038, 0.1, simpleMat(i % 2 ? 0xb8b4a4 : 0x6a7a8a, 0.5), cx - 0.1, 0.89, cz + 0.1, 12);
      // chair
      box(root, 0.48, 0.06, 0.46, simpleMat(0x1a1e22, 0.85), cx, 0.46, cz + 0.75);
      box(root, 0.46, 0.5, 0.06, simpleMat(0x1a1e22, 0.85), cx, 0.78, cz + 0.96);
      if (i === 0) { // desk lamp
        cyl(root, 0.04, 0.05, 0.02, simpleMat(0x2a2e30, 0.4, { metal: 0.6 }), cx - 0.6, 0.85, cz - 0.18, 10);
        cyl(root, 0.01, 0.01, 0.36, simpleMat(0x2a2e30, 0.4, { metal: 0.6 }), cx - 0.58, 1.02, cz - 0.18, 6, 0, 0, -0.3);
        const shade = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.12, 12, 1, true), simpleMat(0x2a2e30, 0.5, { metal: 0.5 }));
        shade.position.set(cx - 0.48, 1.18, cz - 0.16); shade.rotation.z = -0.5; root.add(shade);
      }
    });
    // filing cabinet [7.15..8.1, -9.85..-9.0]
    box(root, 0.95, 1.5, 0.85, M.metal([62, 70, 70], 0.4, 51), 7.62, 0.75, -9.42);
    for (let i = 0; i < 3; i++) box(root, 0.78, 0.03, 0.03, simpleMat(0x9a9f9c, 0.3, { metal: 0.8 }), 7.62, 0.45 + i * 0.42, -8.98);
    // sofa [7.15..8.0, -4.3..-2.8]
    box(root, 0.85, 0.42, 1.5, simpleMat(0x2a3238, 0.9), 7.58, 0.26, -3.55);
    box(root, 0.25, 0.75, 1.5, simpleMat(0x2a3238, 0.9), 7.28, 0.55, -3.55);
    box(root, 0.7, 0.18, 0.65, simpleMat(0x343c44, 0.9), 7.62, 0.55, -3.2);
    // bookshelf [12.9..14.85, -4.0..-3.4]
    box(root, 1.95, 2.1, 0.6, M.woodDark(), 13.87, 1.05, -3.7);
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 12; c++) {
        if (rng() < 0.2) continue;
        const col = [0x2a3a4a, 0x4a2a2a, 0x2a4a3a, 0x4a4a2a, 0x3a2a4a][Math.floor(rng() * 5)];
        box(root, 0.1 + rng() * 0.04, 0.3 + rng() * 0.14, 0.22, simpleMat(col, 0.85), 13.04 + c * 0.15, 0.35 + r * 0.5, -3.4, 0, 0, rng() < 0.2 ? 0.18 : 0);
      }
    }
    // water dispenser
    box(root, 0.42, 1.25, 0.42, simpleMat(0xc0c4be, 0.5), 14.5, 0.62, -2.5);
    cyl(root, 0.17, 0.17, 0.45, M.glass(0x7fc8d8, 0.35), 14.5, 1.48, -2.5, 14);
    // key box on east wall near (14.8, -8.6)
    box(root, 0.1, 0.7, 0.55, simpleMat(0x3a4244, 0.5, { metal: 0.5 }), 14.82, 1.5, -8.6);
    for (let i = 0; i < 5; i++) {
      const kx = 14.74, kz = -8.8 + i * 0.1;
      cyl(root, 0.012, 0.012, 0.05, simpleMat(0x9aa09e, 0.3, { metal: 0.8 }), kx, 1.66, kz, 6);
      box(root, 0.012, 0.1, 0.03, simpleMat(0xb0a060, 0.35, { metal: 0.7 }), kx, 1.58, kz, 0, 0, 0.1);
      if (i === 2) box(root, 0.01, 0.04, 0.05, simpleMat(0xd8b830, 0.4, { metal: 0.5 }), kx, 1.52, kz);
    }
    // filing boxes & clutter
    for (let i = 0; i < 4; i++) box(root, 0.42, 0.32, 0.32, M.paper(2550 + i, { w: 200, h: 150 }), 13.6 + (i % 2) * 0.5, 0.16, -9.4 + Math.floor(i / 2) * 0.4, rng() * 0.4);
  }

  // ==================================================== ZONE: BATHROOM
  {
    // sink counter along west wall [5.15..5.8, 3.0..7.2]
    box(root, 0.65, 0.08, 4.2, simpleMat(0x9fa6a2, 0.3, { metal: 0.2 }), 5.48, 0.84, 5.1);
    box(root, 0.6, 0.8, 4.1, simpleMat(0x3a4440, 0.7), 5.46, 0.42, 5.1);
    for (let i = 0; i < 3; i++) {
      const z = 3.8 + i * 1.3;
      sph(root, 0.24, simpleMat(0x151a18, 0.2, { metal: 0.3 }), 5.5, 0.86, z, 0.9, 0.28, 1.05, 18, 10); // basin
      cyl(root, 0.016, 0.016, 0.2, simpleMat(0xa0a6a4, 0.25, { metal: 0.85 }), 5.25, 1.0, z, 8, 0, 0, -0.5);
      // mirror
      const mir = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.05), new THREE.MeshStandardMaterial({ map: T.mirror(), emissiveMap: T.mirror(), emissive: 0x8fa8b8, emissiveIntensity: 0.72, roughness: 0.15, metalness: 0.15 }));
      mir.position.set(5.172, 1.65, z); mir.rotation.y = Math.PI / 2; root.add(mir);
      box(root, 0.03, 1.15, 1.0, simpleMat(0x2a302e, 0.6), 5.15, 1.65, z);
      // faucet pipe/drip stain
    }
    // mirror cabinet (key_basement visual at (5.55, 1.5, 6.6))
    box(root, 0.16, 0.5, 0.7, simpleMat(0x4a5652, 0.5), 5.2, 1.72, 6.6);
    // stalls block [9.6..10.85, 3.2..7.4]
    const partMat = simpleMat(0x2e3e38, 0.75);
    for (const z of [3.2, 4.25, 5.3, 6.35, 7.4]) box(root, 1.25, 2.05, 0.05, partMat, 10.22, 1.025, z);
    box(root, 0.05, 2.05, 4.2, partMat, 10.85, 1.025, 5.3);
    // stall doors (hinged on x=9.6)
    for (let i = 0; i < 4; i++) {
      const zc = 3.725 + i * 1.05;
      const open = i === 2;
      const g = new THREE.Group(); g.position.set(9.6, 0, zc - 0.5); root.add(g);
      g.rotation.y = open ? 1.15 : 0.04 + (rng() - 0.5) * 0.06;
      box(g, 0.04, 1.95, 0.95, simpleMat(0x2a3832, 0.75), 0.02, 1.05, 0.5);
      box(g, 0.05, 0.07, 0.08, simpleMat(0x9aa09e, 0.3, { metal: 0.8 }), 0.045, 1.05, 0.86);
      // toilet bowl glimpse
      const t = new THREE.Group(); t.position.set(0.6, 0, 0.5 + 0.06); root.add(t); g.add(new THREE.Group());
      cyl(t, 0.19, 0.16, 0.4, simpleMat(0xbfc4be, 0.35), 0, 0.2, 0, 14);
      box(t, 0.4, 0.42, 0.18, simpleMat(0xbfc4be, 0.35), 0, 0.55, -0.22);
    }
    // mop bucket [10.15..10.85, 7.5..7.85]
    cyl(root, 0.24, 0.2, 0.36, simpleMat(0x8a8a2a, 0.6), 10.45, 0.18, 7.65, 14);
    cyl(root, 0.018, 0.018, 1.2, simpleMat(0x6a5038, 0.8), 10.45, 0.75, 7.65, 6, 0, 0, 0.12);
    // puddles + blood drips in the last stall
    const puddle = new THREE.MeshStandardMaterial({ color: 0x0c1418, roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.8 });
    for (let i = 0; i < 5; i++) plane(root, 0.9 + rng() * 0.6, 0.7 + rng() * 0.5, puddle, 6.2 + rng() * 2.6, 0.012, 3.4 + rng() * 3.8, rng() * 3, -Math.PI / 2);
    const bloodMat = new THREE.MeshBasicMaterial({ map: T.blood(), transparent: true, opacity: 0.8, depthWrite: false });
    plane(root, 1.4, 1.4, bloodMat, 10.2, 0.015, 6.9, 0, -Math.PI / 2);
    plane(root, 0.9, 1.1, bloodMat, 10.84, 1.1, 6.9, -Math.PI / 2);
    // wall dispenser & hand dryer
    box(root, 0.12, 0.3, 0.25, simpleMat(0x9a9f9c, 0.4, { metal: 0.5 }), 5.25, 1.4, 4.45);
    box(root, 0.18, 0.28, 0.32, simpleMat(0x8a8f8c, 0.4, { metal: 0.5 }), 8.2, 1.5, 7.78);
  }

  // ==================================================== ZONE: BASEMENT
  {
    // stair steps graphic in stairwell
    for (let i = 0; i < 5; i++) box(root, 0.24, 0.04 + i * 0.005, 1.5, simpleMat(0x3a3e3e, 0.9), 20.4 + i * 0.28, 0.02 + i * 0.005, 0);
    // boiler [30.5..33.85, -6.85..-1.5]
    const rust = M.metal([72, 58, 48], 0.9, 71);
    cyl(root, 0.95, 0.95, 3.0, rust, 31.6, 1.25, -4.2, 24, 0, 0, Math.PI / 2);
    for (const sx of [-1, 1]) { box(root, 0.5, 0.7, 1.5, simpleMat(0x2a2e2c, 0.8), 31.6 + sx * 1.1, 0.35, -4.2); }
    // furnace door with ember glow
    const emberMat = new THREE.MeshStandardMaterial({ color: 0x2a1208, emissive: 0xff5a2a, emissiveIntensity: 1.6, roughness: 0.6 });
    box(root, 0.06, 0.5, 0.6, emberMat, 31.6, 0.65, -1.5);
    box(root, 0.1, 0.6, 0.7, rust, 31.6, 0.65, -1.46);
    furnaceLight = new THREE.PointLight(0xff5a2a, 1.6, 7, 2); furnaceLight.position.set(31.6, 0.7, -0.9); root.add(furnaceLight);
    // pipes (horizontal & vertical)
    const pipeMat = M.metal([84, 70, 58], 0.75, 73);
    cyl(root, 0.11, 0.11, 11.0, pipeMat, 31.6, 2.45, -4.2, 12, 0, 0, Math.PI / 2);
    cyl(root, 0.07, 0.07, 2.4, pipeMat, 33.0, 2.45, -3.0, 10);
    cyl(root, 0.06, 0.06, 9.5, pipeMat, 28.2, 2.62, -1.2, 10, 0, Math.PI / 2, 0);
    cyl(root, 0.06, 0.06, 4.5, pipeMat, 23.2, 2.55, -2.4, 10, 0, 0, Math.PI / 2);
    // valve wheels
    for (const [vx, vy, vz] of [[31.0, 1.6, -1.7], [30.6, 2.9, -2.5]]) {
      const w = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.025, 8, 16), simpleMat(0x7a2a22, 0.5, { metal: 0.5 })); w.position.set(vx, vy, vz); w.rotation.y = Math.PI / 2; root.add(w);
    }
    // ---- cage (철창) [24.5..28.5, -6.85..-3.0]
    const barMat = M.metal([70, 64, 56], 0.95, 81);
    // frame bars along front z=-3.02, sides, top
    for (let i = 0; i <= 22; i++) { const x = 24.5 + i * (4.0 / 22); cyl(root, 0.022, 0.022, 2.75, barMat, x, 1.375, -3.02, 6); }
    for (let i = 1; i < 20; i++) { const z = -3.02 - i * (3.83 / 20); for (const x of [24.5, 28.5]) cyl(root, 0.022, 0.022, 2.75, barMat, x, 1.375, z, 6); }
    box(root, 4.1, 0.1, 0.1, barMat, 26.5, 2.75, -3.02);
    box(root, 4.1, 0.1, 0.1, barMat, 26.5, 0.06, -3.02);
    box(root, 4.1, 0.06, 3.95, simpleMat(0x1a1c1c, 0.9), 26.5, 2.78, -4.95);
    // welded gate with padlock in the middle (kept small & dark so the final close-up is not blown out)
    box(root, 0.9, 0.07, 0.07, barMat, 26.5, 1.1, -2.97);
    box(root, 0.085, 0.105, 0.045, simpleMat(0x3a3024, 0.6, { metal: 0.5 }), 26.5, 1.1, -2.93);
    // inside cage: child's chair, crayons, torn picture, chalk drawing
    box(root, 0.34, 0.04, 0.34, M.wood(), 25.3, 0.36, -3.9);
    box(root, 0.34, 0.34, 0.04, M.wood(), 25.3, 0.56, -4.08);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(root, 0.014, 0.014, 0.36, M.woodDark(), 25.3 + sx * 0.14, 0.18, -3.9 + sz * 0.14, 6);
    for (let i = 0; i < 12; i++) cyl(root, 0.009, 0.009, 0.08, simpleMat([0xd8c84a, 0xc86a6a, 0x7aa0c8, 0x7ac87a][i % 4], 0.8), 25.0 + rng() * 3.0, 0.03, -4.0 - rng() * 2.2, 6, 0, 0, Math.PI / 2 + rng() * 0.4);
    // chalk child's drawing on the back wall (z=-6.83) big
    plane(root, 3.4, 1.7, new THREE.MeshBasicMaterial({ map: T.doodle(), transparent: true, opacity: 0.92, depthWrite: false }), 26.5, 1.55, -6.83, 0);
    // small yellow raincoat hung inside the cage
    const rainMat = simpleMat(0xc8a82a, 0.8, { emissive: 0x201a04, ei: 0.6 });
    box(root, 0.3, 0.42, 0.12, rainMat, 27.6, 1.2, -6.2, 0.2, 0, 0.05);
    // little boot inside + child's chalk handprints
    // pillars
    for (const [px, pz] of [[24.3, 0.8], [29.8, 1.1]]) box(root, 0.6, 2.8, 0.6, simpleMat(0x4a4e4c, 0.95), px, 1.4, pz);
    // workbench [22.65..24.2, -5.8..-4.9]
    box(root, 1.55, 0.08, 0.9, M.woodDark(), 23.42, 0.9, -5.35);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(root, 0.04, 0.04, 0.88, M.woodDark(), 23.42 + sx * 0.65, 0.44, -5.35 + sz * 0.36, 6);
    // tools on bench
    box(root, 0.3, 0.05, 0.06, simpleMat(0x5a6064, 0.4, { metal: 0.7 }), 23.0, 0.96, -5.3, 0.4);
    cyl(root, 0.02, 0.02, 0.36, M.wood(), 23.0, 0.99, -5.3, 6, 0.4, 0, Math.PI / 2);
    box(root, 0.26, 0.12, 0.18, simpleMat(0x3a3e40, 0.5, { metal: 0.6 }), 23.9, 0.99, -5.5, 0.1);
    // old blood pools & drag marks
    const bloodMat = new THREE.MeshBasicMaterial({ map: T.blood(), transparent: true, opacity: 0.8, depthWrite: false });
    for (let i = 0; i < 6; i++) plane(root, 1.6 + rng(), 1.2 + rng() * 0.6, bloodMat, 24.0 + rng() * 1.5, 0.013, -2.4 + i * 0.55, rng() * 3, -Math.PI / 2);
    // puddles
    const puddle = new THREE.MeshStandardMaterial({ color: 0x0a1216, roughness: 0.04, metalness: 0.3, transparent: true, opacity: 0.85 });
    for (let i = 0; i < 6; i++) plane(root, 1.4 + rng(), 1.0 + rng(), puddle, 23.4 + rng() * 9, 0.012, -6 + rng() * 8, rng() * 3, -Math.PI / 2);
    // crates & chains
    for (let i = 0; i < 4; i++) box(root, 0.6, 0.5, 0.6, M.woodDark(), 32.2 + (i % 2) * 0.7, 0.25 + Math.floor(i / 2) * 0.5, 1.8 + (i % 2) * 0.3, rng() * 0.4);
    for (let i = 0; i < 5; i++) cyl(root, 0.02, 0.02, 1.2 + rng() * 0.8, simpleMat(0x3a3e40, 0.5, { metal: 0.7 }), 23.2 + i * 1.9, 2.2, -2.2 + (i % 2) * 2.4, 6);
  }

  // ==================================================== interactive clue visuals
  const clueVisuals = {};
  function makeKeyMesh() {
    const g = new THREE.Group();
    const gold = simpleMat(0xb8a24a, 0.3, { metal: 0.8, emissive: 0x201a04, ei: 0.7 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.009, 8, 16), gold); g.add(ring);
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.11, 0.012), gold); shaft.position.set(0, -0.065, 0); g.add(shaft);
    const t1 = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.014, 0.012), gold); t1.position.set(0.015, -0.105, 0); g.add(t1);
    const t2 = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.014, 0.012), gold); t2.position.set(0.012, -0.08, 0); g.add(t2);
    return g;
  }
  function makeDollMesh() {
    const g = new THREE.Group();
    const plush = new THREE.MeshStandardMaterial({ color: 0x8c7c66, roughness: 0.9, emissive: 0x14100a, emissiveIntensity: 0.9 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.07, 14, 12), plush); body.scale.set(0.85, 1.2, 0.75); g.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.055, 14, 12), plush); head.position.set(0, 0.11, 0.01); g.add(head);
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.017, 0.11, 4, 6), plush); ear.position.set(s * 0.026, 0.225, 0.01); ear.rotation.z = s * 0.2; if (s === 1) { ear.rotation.x = 1.0; ear.position.y = 0.19; } g.add(ear);
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.017, 0.08, 4, 6), plush); arm.position.set(s * 0.07, 0.01, 0); arm.rotation.z = s * 1.1; g.add(arm);
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.07, 4, 6), plush); leg.position.set(s * 0.036, -0.095, 0.01); leg.rotation.z = s * 0.3; g.add(leg);
    }
    const btn = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 6), simpleMat(0x111111, 0.3)); btn.position.set(-0.02, 0.12, 0.06); g.add(btn);
    return g;
  }
  function makeShoeMesh() {
    const g = new THREE.Group();
    const yel = simpleMat(0xd0ae2c, 0.75, { emissive: 0x241e04, ei: 0.9 });
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.035, 0.17), simpleMat(0xe0dcc8, 0.6)); sole.position.y = 0.018; g.add(sole);
    const upper = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 10), yel); upper.scale.set(0.85, 0.8, 1.6); upper.position.set(0, 0.06, -0.01); g.add(upper);
    return g;
  }
  function makeFlashlightMesh() {
    const g = new THREE.Group();
    const metal = simpleMat(0x2a3034, 0.4, { metal: 0.7 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.17, 14), metal); body.rotation.z = Math.PI / 2; g.add(body);
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.034, 0.07, 14), metal); head.rotation.z = -Math.PI / 2; head.position.x = 0.12; g.add(head);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.04, 14), new THREE.MeshBasicMaterial({ color: 0x9fe4ff, toneMapped: false })); lens.position.x = 0.158; lens.rotation.y = Math.PI / 2; g.add(lens);
    const pl = new THREE.PointLight(0x5fd0ff, 1.6, 3.5, 2); pl.position.set(0.25, 0.05, 0); g.add(pl);
    clueLights.push({ light: pl, x: 3.4, z: -5.6 });
    return g;
  }
  function makeDiaryMesh(seed, drawing, heading) {
    const g = new THREE.Group();
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.42), M.paper(seed, { w: 256, h: 340, drawing, heading }));
    m.rotation.x = -0.4;
    g.add(m);
    return g;
  }
  function makeRibbonMesh() {
    const g = new THREE.Group();
    const y = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.014, 8, 18), simpleMat(0xd8b62e, 0.6, { emissive: 0x2a2204, ei: 1 }));
    y.rotation.x = Math.PI / 2; g.add(y);
    return g;
  }
  const glowTexCyan = glowSpriteTexture('140,214,255');
  function addClueVisual(id, mesh, pos, { spriteSize = 0.55, spriteColor = glowTexCyan } = {}) {
    mesh.position.set(pos.x, pos.y, pos.z);
    root.add(mesh);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: spriteColor, color: 0xbfe8ff, transparent: true, opacity: 0.65, depthWrite: false, blending: THREE.AdditiveBlending }));
    sp.position.set(pos.x, pos.y + 0.05, pos.z); sp.scale.set(spriteSize, spriteSize, 1);
    root.add(sp);
    clueVisuals[id] = { mesh, sprite: sp, baseY: pos.y, baseScale: mesh.scale.x, taken: false };
    return clueVisuals[id];
  }
  // place visuals (anchors match worldData ITEMS positions)
  {
    const shoe = makeShoeMesh(); addClueVisual('shoe', shoe, { x: -3.5, y: 1.07, z: 4.6 }, { spriteSize: 0.5 });
    const d1 = makeDiaryMesh(3001, 'page1', '그림일기 1'); addClueVisual('diary1', d1, { x: 3.4, y: 1.45, z: 1.8 }, { spriteSize: 0.5 });
    d1.rotation.y = Math.PI; d1.rotation.x = 0; d1.children[0].rotation.x = 0;
    const k1 = makeKeyMesh(); k1.scale.setScalar(1.4); addClueVisual('key_classroom', k1, { x: -8.7, y: 1.15, z: -1.42 }, { spriteSize: 0.42 });
    const doll = makeDollMesh(); doll.scale.setScalar(0.9); addClueVisual('doll', doll, { x: -13.55, y: 0.16, z: -5.0 }, { spriteSize: 0.55 });
    const k2 = makeKeyMesh(); k2.scale.setScalar(1.4); addClueVisual('key_art', k2, { x: -16.0, y: 0.97, z: -8.5 }, { spriteSize: 0.42 });
    const d2 = makeDiaryMesh(3002, 'page2', '그림일기 2'); addClueVisual('diary2', d2, { x: -9.34, y: 1.32, z: -5.11 }, { spriteSize: 0.5 });
    const k3 = makeKeyMesh(); k3.scale.setScalar(1.4); addClueVisual('key_science', k3, { x: -3.75, y: 1.0, z: -8.2 }, { spriteSize: 0.42 });
    const fl = makeFlashlightMesh(); addClueVisual('flashlight', fl, { x: 3.4, y: 0.95, z: -5.6 }, { spriteSize: 0.6 });
    const k4 = makeKeyMesh(); k4.scale.setScalar(1.4); addClueVisual('key_office', k4, { x: 3.4, y: 1.0, z: -8.55 }, { spriteSize: 0.42 });
    const d3 = makeDiaryMesh(3003, 'page3', '그림일기 3'); addClueVisual('diary3', d3, { x: 9.3, y: 0.9, z: -8.45 }, { spriteSize: 0.5 });
    const k5 = makeKeyMesh(); k5.scale.setScalar(1.4); addClueVisual('key_bathroom', k5, { x: 14.7, y: 1.52, z: -8.4 }, { spriteSize: 0.42 });
    const rb = makeRibbonMesh(); addClueVisual('ribbon', rb, { x: 5.55, y: 0.9, z: 5.2 }, { spriteSize: 0.45 });
    const k6 = makeKeyMesh(); k6.scale.setScalar(1.4); addClueVisual('key_basement', k6, { x: 5.32, y: 1.6, z: 6.6 }, { spriteSize: 0.42 });
  }

  // ==================================================== dust particles
  const dustGeo = new THREE.BufferGeometry();
  const dustCount = 520;
  const dustPos = new Float32Array(dustCount * 3);
  const dustSeed = [];
  for (let i = 0; i < dustCount; i++) {
    // scatter through rooms near floor level..ceiling
    const zone = Math.floor(rng() * 8);
    let x, z;
    if (zone === 0) { x = -20 + rng() * 40; z = -1.8 + rng() * 3.6; }
    else if (zone === 1) { x = -4 + rng() * 8; z = 2.2 + rng() * 5.6; }
    else if (zone === 2) { x = -19.8 + rng() * 7.6; z = -9.8 + rng() * 7.6; }
    else if (zone === 3) { x = -10.8 + rng() * 7.6; z = -9.8 + rng() * 7.6; }
    else if (zone === 4) { x = -1.8 + rng() * 7.6; z = -9.8 + rng() * 7.6; }
    else if (zone === 5) { x = 7.2 + rng() * 7.6; z = -9.8 + rng() * 7.6; }
    else if (zone === 6) { x = 5.2 + rng() * 5.6; z = 2.2 + rng() * 5.6; }
    else { x = 22.6 + rng() * 11.2; z = -6.8 + rng() * 9.6; }
    dustPos[i * 3] = x; dustPos[i * 3 + 1] = 0.2 + rng() * 2.9; dustPos[i * 3 + 2] = z;
    dustSeed.push({ ph: rng() * 6.28, sp: 0.02 + rng() * 0.05, y: dustPos[i * 3 + 1] });
  }
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustDot = (() => { const c = makeCanvas(32); const ctx = c.getContext('2d'); const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, 'rgba(200,230,255,0.9)'); g.addColorStop(1, 'rgba(200,230,255,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, 32, 32); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ map: dustDot, color: 0x9fd8ff, size: 0.022, transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true }));
  dust.frustumCulled = false;
  root.add(dust);

  // ==================================================== flashlight beam cone + dust helper
  const beamAlpha = coneAlphaTexture();
  const beamGeo = new THREE.ConeGeometry(1.9, 7.5, 28, 1, true);
  beamGeo.translate(0, -3.75, 0); // apex at origin, extending toward -Y
  beamGeo.rotateX(Math.PI / 2);   // extend toward -Z (camera forward)
  const beamMesh = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ map: beamAlpha, color: 0x6fd0ff, transparent: true, opacity: 0.20, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  beamMesh.visible = false;
  beamMesh.frustumCulled = false;

  // ==================================================== update
  let elapsed = 0;
  function update(dt, t, camPos) {
    elapsed = t;
    const cam = camPos || { x: 0, z: 0 };
    // flicker fluorescent lights — only the 4 nearest fixtures keep a live light (perf + phone GPU friendly)
    const nearFx = [];
    for (const f of fixtures) {
      const dist = Math.hypot(cam.x - f.g.position.x, cam.z - f.g.position.z);
      if (!f.dead && dist < 17) nearFx.push([dist, f]);
      else { f.light.visible = false; f.light.intensity = 0; f.tubeMat.emissiveIntensity = f.dead ? 0 : 0.02; }
    }
    nearFx.sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < nearFx.length; i++) {
      const f = nearFx[i][1];
      if (i >= 4) { f.light.visible = false; f.light.intensity = 0; f.tubeMat.emissiveIntensity = 0.14; continue; }
      f.light.visible = true;
      f.timer -= dt;
      if (f.burst > 0) {
        f.burst -= dt;
        const fl = Math.random() < 0.55 ? 1 : 0.15;
        f.light.intensity = f.baseI * fl; f.tubeMat.emissiveIntensity = 2.4 * fl;
      } else if (f.timer <= 0) {
        // mostly on, with random dropouts & bursts
        f.timer = 0.08 + Math.random() * 0.5;
        const r = Math.random();
        if (r < 0.10 + f.flicker * 0.12) { f.burst = 0.2 + Math.random() * 0.5; }
        f.on = Math.random() > f.flicker * 0.22;
        const level = f.on ? 0.75 + Math.random() * 0.35 : 0.06;
        f.light.intensity = f.baseI * level;
        f.tubeMat.emissiveIntensity = (f.on ? 1.8 + Math.random() * 1.2 : 0.12);
      }
      if (f.burst <= 0 && f.timer > 0.1) {
        f.light.intensity *= 0.96 + Math.sin(t * 37 + f.seed) * 0.04;
      }
    }
    // window spill & clue lights only when close
    for (const w of windowLights) w.light.visible = Math.hypot(cam.x - w.x, cam.z - w.z) < 7.5;
    for (const c of clueLights) c.light.visible = Math.hypot(cam.x - c.x, cam.z - c.z) < 5.5;
    // clue sprite bob
    for (const id in clueVisuals) {
      const c = clueVisuals[id];
      if (c.taken) continue;
      c.sprite.position.y = c.baseY + 0.08 + Math.sin(t * 2.1 + c.baseY * 3) * 0.035;
      const p = 0.55 + Math.sin(t * 3.3 + c.baseY * 2) * 0.2;
      c.sprite.material.opacity = p;
    }
    // dust drift
    const arr = dustGeo.attributes.position.array;
    for (let i = 0; i < dustCount; i++) {
      const s = dustSeed[i];
      arr[i * 3] += Math.sin(t * 0.3 + s.ph) * dt * s.sp;
      arr[i * 3 + 1] = s.y + Math.sin(t * 0.5 + s.ph) * 0.15;
      arr[i * 3 + 2] += Math.cos(t * 0.25 + s.ph) * dt * s.sp;
    }
    dustGeo.attributes.position.needsUpdate = true;
  }

  function setDoorOpen(id, instant = false) {
    const d = doorObjects[id];
    if (!d) return;
    d.open = true;
    if (instant) { d.angle = d.dir * 1.85; d.hinge.rotation.y = d.angle; }
  }
  function updateDoors(dt) {
    for (const id in doorObjects) {
      const d = doorObjects[id];
      const target = d.open ? d.dir * 1.85 : 0;
      if (Math.abs(d.angle - target) > 0.001) {
        d.angle += (target - d.angle) * Math.min(1, dt * 3.2);
        d.hinge.rotation.y = d.angle;
      }
    }
  }
  function takeClue(id) {
    const c = clueVisuals[id];
    if (!c || c.taken) return;
    c.taken = true;
    c.sprite.visible = false;
    c.mesh.visible = false;
  }
  function restoreClues(clues, keys) {
    for (const id in clueVisuals) {
      const owned = (clues && clues.includes(id)) || (keys && keys.includes(id));
      clueVisuals[id].taken = !!owned;
      clueVisuals[id].sprite.visible = !owned;
      clueVisuals[id].mesh.visible = !owned;
    }
  }

  return {
    root, doorObjects, clueVisuals, fixtures,
    update, updateDoors, setDoorOpen, takeClue, restoreClues,
    beamMesh, beamAlpha, dust, lights: { furnaceLight },
    materials: M
  };
}
