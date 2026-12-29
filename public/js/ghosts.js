// 「어둠의 학교」 — procedural anatomical ghost models (head, face PBR, eyes, jaw, hair, bodies).
// Five characters: long-haired corridor ghost (처녀귀신), smiling classroom student,
// neck-snapped science/office ghost, shadow stalker, and the final 3-year-old sibling ghost.
import * as THREE from '../vendor/three.module.min.js';
import { T, FACE, makeRng } from './textures.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function gauss(dx, dy, sx, sy) { return Math.exp(-((dx * dx) / (2 * sx * sx) + (dy * dy) / (2 * sy * sy))); }
function uvOfDir(n) {
  let u = 0.5 + Math.atan2(n.x, n.z) / (2 * Math.PI);
  const v = 0.5 + Math.asin(clamp(n.y, -1, 1)) / Math.PI;
  return { u, v };
}
function dirOfUV(u, v) {
  const lon = (u - 0.5) * Math.PI * 2;
  const lat = (v - 0.5) * Math.PI;
  return V3(Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon));
}
function uvCanvas(cx, cy) { return { u: cx, v: 1 - cy }; } // canvas y (top-down) -> uv.v

function repTex(tex, rx, ry) {
  const t = tex.clone();
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.needsUpdate = true;
  return t;
}

// ------------------------------------------------------------------ head sculpt
const SCULPT_ADULT = [
  // sunken eye sockets
  { ...uvCanvas(0.5 - FACE.eyeDX, 0.468), depth: -0.021, su: 0.030, sv: 0.022 },
  { ...uvCanvas(0.5 + FACE.eyeDX, 0.468), depth: -0.021, su: 0.030, sv: 0.022 },
  // brow ridge
  { ...uvCanvas(0.5 - 0.058, 0.425), depth: 0.0075, su: 0.040, sv: 0.012 },
  { ...uvCanvas(0.5 + 0.058, 0.425), depth: 0.0075, su: 0.040, sv: 0.012 },
  { ...uvCanvas(0.5, 0.431), depth: 0.0035, su: 0.014, sv: 0.012 },
  // nose bridge / tip / wings / nostrils
  { ...uvCanvas(0.5, 0.492), depth: 0.0125, su: 0.0105, sv: 0.030 },
  { ...uvCanvas(0.5, 0.532), depth: 0.0240, su: 0.014, sv: 0.014 },
  { ...uvCanvas(0.5 - 0.012, 0.546), depth: 0.0055, su: 0.008, sv: 0.0065 },
  { ...uvCanvas(0.5 + 0.012, 0.546), depth: 0.0055, su: 0.008, sv: 0.0065 },
  { ...uvCanvas(0.5 - 0.011, 0.552), depth: -0.0055, su: 0.0045, sv: 0.0045 },
  { ...uvCanvas(0.5 + 0.011, 0.552), depth: -0.0055, su: 0.0045, sv: 0.0045 },
  // cheekbones + hollow cheeks + temples
  { ...uvCanvas(0.5 - 0.072, 0.512), depth: 0.0060, su: 0.030, sv: 0.018 },
  { ...uvCanvas(0.5 + 0.072, 0.512), depth: 0.0060, su: 0.030, sv: 0.018 },
  { ...uvCanvas(0.5 - 0.090, 0.586), depth: -0.0110, su: 0.032, sv: 0.036 },
  { ...uvCanvas(0.5 + 0.090, 0.586), depth: -0.0110, su: 0.032, sv: 0.036 },
  { ...uvCanvas(0.5 - 0.134, 0.470), depth: -0.0050, su: 0.022, sv: 0.030 },
  { ...uvCanvas(0.5 + 0.134, 0.470), depth: -0.0050, su: 0.022, sv: 0.030 },
  // eyebags, philtrum, mouth, chin, jaw
  { ...uvCanvas(0.5 - 0.053, 0.502), depth: 0.0025, su: 0.028, sv: 0.008 },
  { ...uvCanvas(0.5 + 0.053, 0.502), depth: 0.0025, su: 0.028, sv: 0.008 },
  { ...uvCanvas(0.5, 0.582), depth: -0.0025, su: 0.007, sv: 0.014 },
  { ...uvCanvas(0.5, 0.606), depth: 0.0040, su: 0.030, sv: 0.012 },
  { ...uvCanvas(0.5, 0.6075), depth: -0.0065, su: 0.030, sv: 0.0040 },
  { ...uvCanvas(0.5, 0.672), depth: 0.0085, su: 0.028, sv: 0.020 },
  { ...uvCanvas(0.5 - 0.108, 0.648), depth: 0.0050, su: 0.030, sv: 0.030 },
  { ...uvCanvas(0.5 + 0.108, 0.648), depth: 0.0050, su: 0.030, sv: 0.030 },
  { ...uvCanvas(0.5, 0.36), depth: 0.0030, su: 0.090, sv: 0.050 }
];
const SCULPT_CHILD = [
  { ...uvCanvas(0.5 - 0.056, 0.466), depth: -0.0150, su: 0.034, sv: 0.028 },
  { ...uvCanvas(0.5 + 0.056, 0.466), depth: -0.0150, su: 0.034, sv: 0.028 },
  { ...uvCanvas(0.5 - 0.058, 0.417), depth: 0.0035, su: 0.034, sv: 0.010 },
  { ...uvCanvas(0.5 + 0.058, 0.417), depth: 0.0035, su: 0.034, sv: 0.010 },
  { ...uvCanvas(0.5, 0.505), depth: 0.0065, su: 0.008, sv: 0.018 },
  { ...uvCanvas(0.5, 0.535), depth: 0.0115, su: 0.012, sv: 0.011 },
  { ...uvCanvas(0.5 - 0.010, 0.545), depth: -0.0035, su: 0.004, sv: 0.004 },
  { ...uvCanvas(0.5 + 0.010, 0.545), depth: -0.0035, su: 0.004, sv: 0.004 },
  { ...uvCanvas(0.5 - 0.082, 0.560), depth: 0.0060, su: 0.034, sv: 0.032 },
  { ...uvCanvas(0.5 + 0.082, 0.560), depth: 0.0060, su: 0.034, sv: 0.032 },
  { ...uvCanvas(0.5, 0.605), depth: 0.0025, su: 0.026, sv: 0.010 },
  { ...uvCanvas(0.5, 0.6065), depth: -0.0050, su: 0.024, sv: 0.0035 },
  { ...uvCanvas(0.5, 0.665), depth: 0.0045, su: 0.024, sv: 0.016 }
];

function buildHeadGeometry(rx, ry, rz, sculpt, segW = 84, segH = 60) {
  const geo = new THREE.SphereGeometry(1, segW, segH);
  const pos = geo.attributes.position, uv = geo.attributes.uv;
  const v = new THREE.Vector3();
  const mean = (rx + ry + rz) / 3;
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    const { u, v: vv } = uvOfDir(v);
    let disp = 0;
    for (let k = 0; k < sculpt.length; k++) {
      const f = sculpt[k];
      let du = u - f.u;
      if (du > 0.5) du -= 1; else if (du < -0.5) du += 1;
      disp += f.depth * gauss(du, vv - f.v, f.su, f.sv);
    }
    const s = 1 + disp / mean;
    pos.setXYZ(i, v.x * rx * s, v.y * ry * s, v.z * rz * s);
    uv.setXY(i, u, vv);
  }
  pos.needsUpdate = true; uv.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

// ------------------------------------------------------------------ face parts
function buildFace({ variant, child = false, rx, ry, rz }) {
  const g = new THREE.Group();
  const skin = T.skin(variant);
  const sculpt = child ? SCULPT_CHILD : SCULPT_ADULT;
  const headGeo = buildHeadGeometry(rx, ry, rz, sculpt);
  const skinMat = new THREE.MeshStandardMaterial({
    map: skin.map, bumpMap: skin.bumpMap, bumpScale: 0.35,
    roughnessMap: skin.roughnessMap, roughness: 1.0, metalness: 0.0,
    emissive: new THREE.Color(variant === 'shadow' ? 0x05070c : 0x0a1420), emissiveIntensity: child ? 0.9 : 0.75
  });
  const head = new THREE.Mesh(headGeo, skinMat);
  head.castShadow = true;
  g.add(head);

  // ---- eyes
  const eyeR = child ? 0.0235 : 0.0185;
  const eyeScale = child ? 0.86 : 0.83;
  const eyeTex = T.eye(variant);
  const eyeMat = new THREE.MeshStandardMaterial({
    map: eyeTex.map, roughness: 0.06, metalness: 0.0,
    emissive: new THREE.Color(variant === 'shadow' ? 0x9fd8ff : 0x18262a),
    emissiveIntensity: variant === 'shadow' ? 2.2 : (child ? 0.55 : 0.3)
  });
  const eyeGeo = new THREE.SphereGeometry(eyeR, 28, 20);
  eyeGeo.rotateY(-Math.PI / 2); // iris (texture centre) faces +Z
  const eyes = [];
  // heavy hooded eyelids (partial shells) in a dark socket tone
  const lidMat = new THREE.MeshStandardMaterial({
    color: variant === 'shadow' ? 0x05070b : (child ? 0x6f8290 : 0x4a5660),
    roughness: 0.62, metalness: 0.0, side: THREE.DoubleSide,
    emissive: new THREE.Color(variant === 'shadow' ? 0x000000 : 0x060b10), emissiveIntensity: 0.6
  });
  for (const side of [-1, 1]) {
    const u = 0.5 + side * FACE.eyeDX;
    const vUv = 1 - FACE.eyeY;
    const d = dirOfUV(u, vUv);
    const p = V3(d.x * rx * eyeScale, d.y * ry * eyeScale, d.z * rz * eyeScale);
    const eye = new THREE.Mesh(eyeGeo.clone(), eyeMat);
    eye.position.copy(p);
    eye.rotation.y = side * 0.06;
    g.add(eye);
    eyes.push(eye);
    // upper lid
    const lidGeoU = new THREE.SphereGeometry(eyeR * 1.14, 20, 10, 0, Math.PI * 2, 0.0, 1.28);
    lidGeoU.rotateY(-Math.PI / 2);
    const lidU = new THREE.Mesh(lidGeoU, lidMat);
    lidU.position.copy(p); lidU.rotation.x = -0.42; lidU.rotation.z = side * 0.12;
    g.add(lidU);
    // lower lid
    const lidGeoL = new THREE.SphereGeometry(eyeR * 1.12, 20, 8, 0, Math.PI * 2, Math.PI - 0.86, 0.86);
    lidGeoL.rotateY(-Math.PI / 2);
    const lidL = new THREE.Mesh(lidGeoL, lidMat);
    lidL.position.copy(p); lidL.rotation.x = 0.34;
    g.add(lidL);
  }

  // ---- mouth (lips, cavity, teeth, jaw)
  const mouthY = -ry * Math.sin((FACE.mouthY - 0.5) * Math.PI);
  const mouthZ = rz * Math.cos((FACE.mouthY - 0.5) * Math.PI) * (child ? 0.99 : 0.955);
  const mouthW = (child ? 0.020 : (variant === 'student' ? 0.030 : 0.0225));
  const lipMat = new THREE.MeshStandardMaterial({
    color: variant === 'shadow' ? 0x0b0b10 : (variant === 'student' ? 0x68222c : (child ? 0x6a4256 : 0x5a2430)),
    roughness: 0.3, metalness: 0.0, emissive: new THREE.Color(0x140406), emissiveIntensity: 0.5
  });
  const pivot = new THREE.Group();
  pivot.position.set(0, mouthY, mouthZ + 0.002);
  g.add(pivot);

  const curveU = new THREE.CatmullRomCurve3([
    V3(-mouthW, 0.001, -0.004), V3(-mouthW * 0.55, 0.0055, 0.0035), V3(-mouthW * 0.18, 0.0075, 0.006),
    V3(0, 0.0045, 0.0065), V3(mouthW * 0.18, 0.0075, 0.006), V3(mouthW * 0.55, 0.0055, 0.0035), V3(mouthW, 0.001, -0.004)
  ]);
  const upperLip = new THREE.Mesh(new THREE.TubeGeometry(curveU, 22, 0.0034, 8, false), lipMat);
  pivot.add(upperLip);
  if (variant === 'student') {
    // carved smile corners
    for (const s of [-1, 1]) {
      const cg = new THREE.CatmullRomCurve3([V3(s * mouthW, 0.001, -0.004), V3(s * (mouthW + 0.006), -0.004, -0.006), V3(s * (mouthW + 0.010), -0.011, -0.010)]);
      pivot.add(new THREE.Mesh(new THREE.TubeGeometry(cg, 8, 0.0022, 5, false), lipMat));
    }
  }

  // mouth cavity (black maw behind the lips) — scales with jaw open
  const cavityMat = new THREE.MeshStandardMaterial({ color: 0x030204, roughness: 0.95, side: THREE.DoubleSide });
  const cavity = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), cavityMat);
  cavity.scale.set(mouthW * 0.86, 0.006, 0.016);
  cavity.position.set(0, -0.002, -0.002);
  cavity.visible = false;
  pivot.add(cavity);

  // teeth
  const toothMat = new THREE.MeshStandardMaterial({ color: 0xbdb592, roughness: 0.32, metalness: 0.0, emissive: new THREE.Color(0x1a1810), emissiveIntensity: 0.35 });
  const rng = makeRng(variant.length * 977 + 31 + (child ? 7 : 0));
  const nTeeth = child ? 6 : 8;
  const toothGeo = new THREE.BoxGeometry(0.0042, 0.0066, 0.0026);
  const upperTeeth = new THREE.Group();
  upperTeeth.visible = false;
  for (let i = 0; i < nTeeth; i++) {
    if (rng() < (variant === 'student' ? 0.1 : 0.22)) continue; // missing teeth
    const t = (i / (nTeeth - 1)) * 2 - 1;
    const tooth = new THREE.Mesh(toothGeo, toothMat);
    tooth.position.set(t * mouthW * 0.82, 0.0072 + (rng() - 0.5) * 0.0015, 0.0025 - Math.abs(t) * 0.004);
    tooth.scale.y = 0.8 + rng() * 0.45;
    upperTeeth.add(tooth);
  }
  pivot.add(upperTeeth);

  // jaw group: lower lip, lower teeth, tongue
  const jaw = new THREE.Group();
  jaw.position.set(0, 0, 0);
  pivot.add(jaw);
  const curveL = new THREE.CatmullRomCurve3([
    V3(-mouthW * 0.92, -0.001, -0.003), V3(-mouthW * 0.5, -0.0065, 0.0035), V3(0, -0.0095, 0.0055),
    V3(mouthW * 0.5, -0.0065, 0.0035), V3(mouthW * 0.92, -0.001, -0.003)
  ]);
  const lowerLip = new THREE.Mesh(new THREE.TubeGeometry(curveL, 22, 0.0042, 8, false), lipMat);
  jaw.add(lowerLip);
  for (let i = 0; i < nTeeth; i++) {
    if (rng() < (variant === 'student' ? 0.12 : 0.25)) continue;
    const t = (i / (nTeeth - 1)) * 2 - 1;
    const tooth = new THREE.Mesh(toothGeo, toothMat);
    tooth.position.set(t * mouthW * 0.78, -0.0071 - (rng() - 0.5) * 0.0015, 0.002 - Math.abs(t) * 0.004);
    tooth.scale.y = 0.75 + rng() * 0.4;
    jaw.add(tooth);
  }
  const tongue = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshStandardMaterial({ color: 0x3a1218, roughness: 0.4 }));
  tongue.scale.set(mouthW * 0.5, 0.006, 0.014); tongue.position.set(0, -0.012, -0.002);
  jaw.add(tongue);

  return { group: g, head, eyes, pivot, jaw, cavity, upperTeeth, mouthY, mouthZ, mouthW, skinMat };
}

// ------------------------------------------------------------------ hair
function buildHair(type, rx, ry, rz, variant) {
  const g = new THREE.Group();
  const rng = makeRng({ longhair: 11, student: 23, necksnap: 37, shadow: 51, sibling: 67 }[type] || 5);
  const mat = new THREE.MeshStandardMaterial({
    color: 0x08080b, roughness: 0.2, metalness: 0.3, side: THREE.DoubleSide,
    emissive: new THREE.Color(0x02030a), emissiveIntensity: 0.6
  });
  const hp = (lon, lat, s = 1.02) => V3(
    rx * s * Math.cos(lat) * Math.sin(lon),
    ry * s * Math.sin(lat),
    rz * s * Math.cos(lat) * Math.cos(lon)
  );
  const addStrand = (pts, radius = 0.0027, seg = 14) => {
    const curve = new THREE.CatmullRomCurve3(pts);
    const m = new THREE.Mesh(new THREE.TubeGeometry(curve, seg, radius, 4, false), mat);
    g.add(m);
  };

  if (type === 'longhair') {
    // wet hair mass on the back & crown
    const back = new THREE.Mesh(new THREE.SphereGeometry(1, 30, 22, Math.PI, Math.PI, 0.25, 2.35), mat);
    back.scale.set(rx * 1.09, ry * 1.1, rz * 1.1);
    g.add(back);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(1, 30, 14, 0, Math.PI * 2, 0, 1.02), mat);
    cap.scale.set(rx * 1.06, ry * 1.06, rz * 1.06);
    g.add(cap);
    // wet hair sheet plastered over the viewer-left half of the face (one eye hidden, one eye visible)
    {
      const sheetGeo = new THREE.SphereGeometry(1, 22, 22, Math.PI / 2 - 0.96, 1.06, 0.3, 2.05);
      const sp = sheetGeo.attributes.position;
      for (let i = 0; i < sp.count; i++) {
        const y = sp.getY(i);
        if (y < -0.45) sp.setY(i, y + (rng() - 0.5) * 0.22); // ragged lower edge
        sp.setX(i, sp.getX(i) + Math.sin(y * 9 + i) * 0.012); // clumped strands
      }
      sheetGeo.computeVertexNormals();
      const sheet = new THREE.Mesh(sheetGeo, mat);
      sheet.scale.set(rx * 1.045, ry * 1.05, rz * 1.045);
      g.add(sheet);
    }

    // long back/side curtains falling to the waist
    for (let i = 0; i < 66; i++) {
      const lon = (rng() < 0.5 ? 1 : -1) * (0.55 + rng() * 2.0);
      const lat0 = 0.25 + rng() * 0.75;
      const len = 0.62 + rng() * 0.42;
      const s0 = hp(lon, lat0, 1.05);
      const p1 = hp(lon * 1.03, lat0 - 0.35, 1.08);
      const outx = Math.sign(Math.sin(lon)) * (0.015 + rng() * 0.05);
      const outz = Math.cos(lon) * 0.02 + (Math.abs(lon) < 1.3 ? 0.045 : -0.03) + (rng() - 0.5) * 0.03;
      const p2 = V3(s0.x + outx, s0.y - len * 0.38, s0.z + outz);
      const p3 = V3(s0.x + outx * 1.5 + Math.sin(i) * 0.02, s0.y - len * 0.7, s0.z + outz + (rng() - 0.5) * 0.04);
      const p4 = V3(s0.x + outx * 1.7 + Math.sin(i * 1.7) * 0.03, s0.y - len, s0.z + outz * 0.8 + (rng() - 0.5) * 0.05);
      addStrand([s0, p1, p2, p3, p4], 0.0024 + rng() * 0.0012);
    }
    // wet strands plastered over the face (mostly the viewer-left half, one eye hidden)
    for (let i = 0; i < 22; i++) {
      const lon = -0.86 + rng() * 0.66; // biased to the viewer's left side, leaves the right eye visible
      const latTop = 0.72 + rng() * 0.25;
      const latEnd = -0.32 - rng() * 0.2;
      const s = 1.025 + rng() * 0.012;
      const pts = [hp(lon * 0.9, latTop, 1.04)];
      const steps = 5;
      for (let k = 1; k <= steps; k++) {
        const t = k / steps;
        const lat = latTop + (latEnd - latTop) * t;
        const lonK = lon + Math.sin(t * 3.1 + i) * 0.10 * t + (rng() - 0.5) * 0.05;
        const p = hp(lonK, lat, s + Math.sin(t * 4 + i) * 0.008);
        if (t > 0.85) p.z += 0.006;
        pts.push(p);
      }
      // then hang down past the chin
      const last = pts[pts.length - 1];
      const hang = 0.35 + rng() * 0.55;
      const dx = (rng() - 0.5) * 0.03, dz = 0.012 + rng() * 0.03;
      pts.push(V3(last.x + dx * 0.4, last.y - hang * 0.3, last.z + dz * 0.3));
      pts.push(V3(last.x + dx, last.y - hang * 0.7, last.z + dz));
      pts.push(V3(last.x + dx * 1.2 + Math.sin(i) * 0.012, last.y - hang, last.z + dz * 0.8));
      addStrand(pts, 0.0028 + rng() * 0.0014, 18);
    }
    // a few strands over the visible (viewer-right) eye
    for (let i = 0; i < 3; i++) {
      const lon = 0.24 + rng() * 0.26;
      const s = 1.03;
      const pts = [hp(lon, 0.78, 1.04), hp(lon + 0.05, 0.45, s), hp(lon - 0.03, 0.15, s), hp(lon + 0.02, -0.1, s), hp(lon, -0.35, s + 0.01)];
      const last = pts[pts.length - 1];
      pts.push(V3(last.x, last.y - 0.35, last.z + 0.01), V3(last.x + (rng() - 0.5) * 0.02, last.y - 0.65, last.z + 0.02));
      addStrand(pts, 0.0019 + rng() * 0.0008, 16);
    }
    // crown strands flowing back over the shoulders (kept off the face)
    for (let i = 0; i < 26; i++) {
      const lon = (rng() < 0.5 ? 1 : -1) * (0.9 + rng() * 2.0);
      const s0 = hp(lon, 1.0 + rng() * 0.3, 1.03);
      addStrand([s0, hp(lon * 1.02, 0.6, 1.08), hp(lon * 1.03, 0.15, 1.1), V3(s0.x * 1.22, s0.y - 0.5 - rng() * 0.35, s0.z * 1.2 - 0.02)], 0.0026);
    }
  } else if (type === 'student') {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(1, 30, 14, 0, Math.PI * 2, 0, 1.05), mat);
    cap.scale.set(rx * 1.07, ry * 1.06, rz * 1.07);
    g.add(cap);
    const back = new THREE.Mesh(new THREE.SphereGeometry(1, 26, 18, Math.PI, Math.PI, 0.4, 2.0), mat);
    back.scale.set(rx * 1.1, ry * 1.08, rz * 1.1);
    g.add(back);
    // straight bangs covering the forehead only (down to the brow line; eyes stay visible, gap at the right eye)
    for (let i = 0; i < 46; i++) {
      const lon = -1.05 + rng() * 2.1;
      if (lon > 0.06 && lon < 0.52) continue; // gap at the viewer-right eye
      const lat0 = 0.85 + rng() * 0.25;
      const latEnd = lon < 0 ? 0.27 + rng() * 0.09 : 0.33 + rng() * 0.08;
      const pts = [hp(lon, lat0, 1.05)];
      for (let k = 1; k <= 3; k++) {
        const t = k / 3;
        pts.push(hp(lon + Math.sin(t * 2 + i) * 0.04, lat0 + (latEnd - lat0) * t, 1.075 + (k === 3 ? 0.005 : 0)));
      }
      addStrand(pts, 0.0026 + rng() * 0.0008, 9);
    }
    // shoulder length bob (sides & back only — never hanging over the face)
    for (let i = 0; i < 84; i++) {
      let lon = rng() * Math.PI * 2 - Math.PI;
      if (Math.abs(lon) < 0.76) lon = (lon < 0 ? -0.76 - rng() * 0.5 : 0.76 + rng() * 0.5);
      const lat0 = 0.2 + rng() * 0.8;
      const len = 0.16 + rng() * 0.16;
      const s0 = hp(lon, lat0, 1.06);
      const sx = Math.sign(Math.sin(lon));
      const dz = Math.cos(lon) * 0.02 + (Math.abs(lon) < 1.2 ? 0.02 : -0.02);
      addStrand([
        s0, hp(lon * 1.04, lat0 - 0.25, 1.09),
        V3(s0.x + sx * 0.018, s0.y - len * 0.55, s0.z + dz),
        V3(s0.x + sx * 0.022, s0.y - len, s0.z + dz * 0.8 + (rng() - 0.5) * 0.02)
      ], 0.0024 + rng() * 0.001, 10);
    }
    // two thin wet strands clinging across the cheek
    for (let i = 0; i < 2; i++) {
      const lon = -0.72 + rng() * 0.25;
      addStrand([hp(lon, 0.5, 1.05), hp(lon + 0.05, 0.2, 1.03), hp(lon + 0.02, -0.12, 1.02)], 0.0015, 8);
    }
  } else if (type === 'necksnap') {
    // patchy, dishevelled short hair with a shaved/bare patch on one side
    const cap = new THREE.Mesh(new THREE.SphereGeometry(1, 26, 12, Math.PI * 0.15, Math.PI * 0.85, 0.2, 1.25), mat);
    cap.scale.set(rx * 1.05, ry * 1.04, rz * 1.05);
    g.add(cap);
    for (let i = 0; i < 46; i++) {
      let lon = rng() * Math.PI * 2 - Math.PI;
      if (lon > 0.5 && lon < 1.7) continue; // bare patch of scalp
      if (Math.abs(lon) < 0.5) lon = (lon < 0 ? -0.5 - rng() * 0.3 : 0.5 + rng() * 0.3); // keep wisps off the face
      const lat0 = 0.35 + rng() * 0.85;
      const len = 0.06 + rng() * 0.24;
      const s0 = hp(lon, lat0, 1.04);
      addStrand([s0, hp(lon + (rng() - 0.5) * 0.3, lat0 - 0.25, 1.07), V3(s0.x * 1.08, s0.y - len * 0.6, s0.z * 1.08), V3(s0.x * 1.12 + (rng() - 0.5) * 0.04, s0.y - len, s0.z * 1.1)], 0.0022 + rng() * 0.0012, 8);
    }
    // one long wet clump hanging over the face
    for (let i = 0; i < 10; i++) {
      const lon = -0.35 + rng() * 0.35;
      addStrand([hp(lon, 0.75, 1.04), hp(lon + 0.05, 0.4, 1.03), hp(lon + 0.02, 0.05, 1.03), hp(lon + 0.04, -0.3, 1.04), V3(Math.sin(lon) * rx, -0.06 - rng() * 0.16, rz * 0.92)], 0.0019, 12);
    }
  } else if (type === 'sibling') {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(1, 26, 12, 0, Math.PI * 2, 0, 1.0), mat);
    cap.scale.set(rx * 1.06, ry * 1.05, rz * 1.06);
    g.add(cap);
    for (let i = 0; i < 78; i++) {
      const lon = rng() * Math.PI * 2 - Math.PI;
      const lat0 = 0.45 + rng() * 0.7;
      const len = 0.03 + rng() * 0.07;
      const s0 = hp(lon, lat0, 1.05);
      addStrand([s0, hp(lon, lat0 - 0.2, 1.08), V3(s0.x * 1.08, s0.y - len, s0.z * 1.08 + (Math.cos(lon) > 0 ? 0.006 : 0))], 0.0023, 6);
    }
    // wet fringe stuck to forehead
    for (let i = 0; i < 16; i++) {
      const lon = -0.7 + rng() * 1.4;
      addStrand([hp(lon, 0.8, 1.04), hp(lon + (rng() - 0.5) * 0.15, 0.58, 1.035), hp(lon + (rng() - 0.5) * 0.2, 0.4, 1.03)], 0.0018, 6);
    }
  }
  return g;
}

// ------------------------------------------------------------------ bodies
function clothMat(base, stains, seed, rx = 2, ry = 2) {
  const cm = T.cloth(base, stains, seed);
  return new THREE.MeshStandardMaterial({
    map: repTex(cm.map, rx, ry), bumpMap: repTex(cm.bumpMap, rx, ry), bumpScale: 0.3,
    roughnessMap: repTex(cm.roughnessMap, rx, ry), roughness: 1.0, metalness: 0.0,
    emissive: new THREE.Color(0x0a1016), emissiveIntensity: 0.55, side: THREE.DoubleSide
  });
}
function skinPlainMat(variant) {
  const sk = T.skin(variant);
  return new THREE.MeshStandardMaterial({
    map: sk.map, bumpMap: sk.bumpMap, bumpScale: 0.25, roughnessMap: sk.roughnessMap, roughness: 1.0,
    emissive: new THREE.Color(0x0a1420), emissiveIntensity: 0.6, side: THREE.DoubleSide
  });
}

function latheBody(profile, seg = 36) {
  const pts = profile.map(([r, y]) => new THREE.Vector2(Math.max(0.001, r), y));
  return new THREE.LatheGeometry(pts, seg);
}

function buildHand(skinMat, side, scale = 1) {
  const g = new THREE.Group();
  const palm = new THREE.Mesh(new THREE.SphereGeometry(0.036 * scale, 14, 10), skinMat);
  palm.scale.set(1, 1.15, 0.42);
  g.add(palm);
  for (let f = 0; f < 4; f++) {
    const len = (0.058 + (f === 1 || f === 2 ? 0.012 : 0)) * scale;
    const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.0062 * scale, len, 4, 6), skinMat);
    finger.position.set((-1.5 + f) * 0.015 * scale, -len * 0.55 - 0.02 * scale, 0.002);
    finger.rotation.z = (-1.5 + f) * 0.07 + side * 0.08;
    finger.rotation.x = -0.28 - f * 0.06;
    g.add(finger);
  }
  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.007 * scale, 0.036 * scale, 4, 6), skinMat);
  thumb.position.set(side * 0.03 * scale, -0.012 * scale, 0.012 * scale);
  thumb.rotation.z = side * 0.9; thumb.rotation.x = -0.5;
  g.add(thumb);
  return g;
}

// ------------------------------------------------------------------ ghost assembly
export const GHOST_INFO = {
  longhair: { id: 'longhair', name: '복도 긴 머리 귀신', height: 1.68, desc: '축축한 검은 머리카락이 얼굴을 덮은 소복 차림의 여귀' },
  student: { id: 'student', name: '교실 웃는 학생 귀신', height: 1.58, desc: '찢어진 미소로 이를 드러낸 교복 차림의 여학생 귀신' },
  necksnap: { id: 'necksnap', name: '목 꺾인 귀신', height: 1.72, desc: '실험복 차림에 목이 비틀려 꺾인 형체' },
  shadow: { id: 'shadow', name: '그림자 추적자', height: 2.35, desc: '칠흑 같은 형체에 푸른 눈동자만 빛나는 추적자' },
  sibling: { id: 'sibling', name: '동생 귀신', height: 0.98, desc: '노란 우비를 입은 세 살 동생의 형체' }
};

export function createGhost(type) {
  const variant = type;
  const isChild = type === 'sibling';
  const rx = isChild ? 0.088 : 0.096, ry = isChild ? 0.102 : 0.124, rz = isChild ? 0.090 : 0.102;
  const root = new THREE.Group();
  root.name = 'ghost_' + type;

  const neckPivotY = { longhair: 1.385, student: 1.36, necksnap: 1.40, shadow: 2.06, sibling: 0.665 }[type];
  const headOffsetY = isChild ? 0.115 : 0.125;

  // ---------- body ----------
  const body = new THREE.Group();
  root.add(body);
  let headTilt = { x: 0, y: 0, z: 0 };
  const skinMat = skinPlainMat(variant);

  if (type === 'longhair') {
    // dirty white hanbok (소복) robe — flared lathe with cloth folds and a ragged hem
    const profile = [[0.04, 1.4], [0.13, 1.39], [0.175, 1.34], [0.168, 1.22], [0.15, 1.05], [0.17, 0.8], [0.21, 0.5], [0.25, 0.24], [0.27, 0.1]];
    const geo = latheBody(profile, 44);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const a = Math.atan2(x, z);
      const t = clamp((1.4 - y) / 1.3, 0, 1);
      const folds = Math.sin(a * 9 + y * 5) * 0.012 * t + Math.sin(a * 17 - y * 3) * 0.005 * t;
      const s = 1 + folds / Math.max(0.05, Math.hypot(x, z));
      pos.setXYZ(i, x * s, y + (y < 0.12 ? (Math.sin(a * 13) * 0.5 + 0.5) * -0.06 : 0), z * s);
    }
    geo.computeVertexNormals();
    const robe = new THREE.Mesh(geo, clothMat([192, 188, 172], 0.8, 33, 2, 2));
    robe.castShadow = true;
    body.add(robe);
    // collar (깃) — white V band
    const collarMat = clothMat([214, 210, 196], 0.35, 41, 1, 1);
    for (const s of [-1, 1]) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.26, 0.02), collarMat);
      band.position.set(s * 0.045, 1.27, 0.135); band.rotation.z = s * 0.32; band.rotation.x = -0.12;
      body.add(band);
    }
    // wide sleeves + pale hands (arms hang slightly forward)
    for (const s of [-1, 1]) {
      const curve = new THREE.CatmullRomCurve3([V3(s * 0.16, 1.32, 0.02), V3(s * 0.25, 1.08, 0.07), V3(s * 0.27, 0.78, 0.14), V3(s * 0.25, 0.62, 0.2)]);
      const sleeve = new THREE.Mesh(new THREE.TubeGeometry(curve, 20, 0.074, 14, false), clothMat([176, 172, 156], 0.9, 37, 1, 2));
      body.add(sleeve);
      const hand = buildHand(skinMat, s, 1.05);
      hand.position.set(s * 0.25, 0.56, 0.215); hand.rotation.x = -0.55, hand.rotation.z = s * 0.1;
      body.add(hand);
    }
    // neck
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.05, 0.12, 16), skinMat);
    neck.position.set(0, 1.4, 0.005);
    body.add(neck);
  } else if (type === 'student') {
    // white shirt torso
    const torsoGeo = latheBody([[0.05, 1.36], [0.15, 1.35], [0.16, 1.28], [0.135, 1.08], [0.12, 0.9]], 30);
    body.add(new THREE.Mesh(torsoGeo, clothMat([206, 202, 190], 0.55, 51, 2, 2)));
    // navy jacket panels (open front) + back
    const navy = clothMat([26, 34, 52], 0.55, 53, 2, 2);
    for (const s of [-1, 1]) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.52, 0.03), navy);
      panel.position.set(s * 0.085, 1.12, 0.115); panel.rotation.y = s * -0.24;
      body.add(panel);
    }
    const backPanel = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.14, 0.52, 20, 1, true, Math.PI * 0.55, Math.PI * 0.9), navy);
    backPanel.position.set(0, 1.12, 0); body.add(backPanel);
    // red ribbon bow (small, at the collar)
    const red = new THREE.MeshStandardMaterial({ color: 0x8e1a22, roughness: 0.55, emissive: new THREE.Color(0x1e0406), emissiveIntensity: 0.6 });
    for (const s of [-1, 1]) {
      const bow = new THREE.Mesh(new THREE.ConeGeometry(0.021, 0.042, 4), red);
      bow.position.set(s * 0.028, 1.325, 0.148); bow.rotation.z = s * Math.PI / 2; bow.rotation.x = 0.1; bow.scale.z = 0.4;
      body.add(bow);
    }
    const knot = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.018), red); knot.position.set(0, 1.325, 0.15); body.add(knot);
    for (const s of [-1, 1]) { const tail = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.09, 0.01), red); tail.position.set(s * 0.02, 1.27, 0.144); tail.rotation.z = s * 0.16; body.add(tail); }
    for (const s of [-1, 1]) { const sh = new THREE.Mesh(new THREE.SphereGeometry(0.062, 14, 10), navy); sh.position.set(s * 0.15, 1.3, 0.01); body.add(sh); }
    // pleated skirt
    const skirtGeo = latheBody([[0.12, 0.92], [0.165, 0.86], [0.22, 0.68], [0.255, 0.52]], 48);
    { const p = skirtGeo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const a = Math.atan2(x, z); const t = clamp((0.92 - y) / 0.4, 0, 1); const s = 1 + (Math.sin(a * 18) * 0.05 * t) / Math.max(0.05, Math.hypot(x, z)); p.setXYZ(i, x * s, y, z * s); } skirtGeo.computeVertexNormals(); }
    body.add(new THREE.Mesh(skirtGeo, navy));
    // legs, socks, shoes
    for (const s of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.03, 0.46, 12), skinMat);
      leg.position.set(s * 0.075, 0.31, 0); body.add(leg);
      const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.034, 0.2, 12), clothMat([210, 208, 200], 0.4, 57, 1, 1));
      sock.position.set(s * 0.075, 0.13, 0); body.add(sock);
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.05, 0.16), new THREE.MeshStandardMaterial({ color: 0x0b0b0e, roughness: 0.4 }));
      shoe.position.set(s * 0.075, 0.025, 0.025); body.add(shoe);
    }
    // arms: navy sleeves + pale hands + white cuffs
    for (const s of [-1, 1]) {
      const curve = new THREE.CatmullRomCurve3([V3(s * 0.155, 1.3, 0.01), V3(s * 0.2, 1.05, 0.05), V3(s * 0.2, 0.8, 0.08)]);
      body.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.045, 8, false), navy));
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.043, 0.043, 0.035, 12), clothMat([212, 210, 200], 0.5, 59, 1, 1));
      cuff.position.set(s * 0.2, 0.78, 0.085); body.add(cuff);
      const hand = buildHand(skinMat, s, 0.95); hand.position.set(s * 0.2, 0.72, 0.09); hand.rotation.x = -0.2; body.add(hand);
    }
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.048, 0.12, 16), skinMat); neck.position.set(0, 1.38, 0.005); body.add(neck);
  } else if (type === 'necksnap') {
    // stained lab coat
    const coatGeo = latheBody([[0.05, 1.38], [0.15, 1.37], [0.185, 1.3], [0.165, 1.05], [0.17, 0.78], [0.2, 0.5], [0.21, 0.38]], 38);
    body.add(new THREE.Mesh(coatGeo, clothMat([196, 194, 182], 0.9, 61, 2, 2)));
    // lapel V
    for (const s of [-1, 1]) { const lap = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.15, 0.022), clothMat([210, 208, 198], 0.6, 63, 1, 1)); lap.position.set(s * 0.045, 1.26, 0.15); lap.rotation.z = s * 0.3; body.add(lap); }
    // buttons
    for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.006, 10), new THREE.MeshStandardMaterial({ color: 0x3a3a3c, roughness: 0.4 })); b.rotation.x = Math.PI / 2; b.position.set(0.01, 1.12 - i * 0.14, 0.168 - i * 0.008); body.add(b); }
    // dark trousers & shoes
    for (const s of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.042, 0.42, 12), new THREE.MeshStandardMaterial({ color: 0x101216, roughness: 0.85 }));
      leg.position.set(s * 0.075, 0.2, 0); body.add(leg);
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.055, 0.17), new THREE.MeshStandardMaterial({ color: 0x07080a, roughness: 0.5 }));
      shoe.position.set(s * 0.075, 0.028, 0.03); body.add(shoe);
    }
    // abnormally long arms
    for (const s of [-1, 1]) {
      const curve = new THREE.CatmullRomCurve3([V3(s * 0.16, 1.32, 0.01), V3(s * 0.24, 1.02, 0.04), V3(s * 0.27, 0.68, 0.08), V3(s * 0.26, 0.42, 0.1)]);
      body.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.05, 8, false), clothMat([190, 188, 176], 0.9, 65, 1, 2)));
      const hand = buildHand(skinMat, s, 1.2); hand.position.set(s * 0.26, 0.36, 0.1); hand.rotation.x = -0.15; body.add(hand);
    }
    // broken neck: two tilted segments
    const neckBase = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.052, 0.1, 14), skinMat); neckBase.position.set(0, 1.42, 0); body.add(neckBase);
    const neckBent = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.04, 0.1, 14), skinMat); neckBent.position.set(0.028, 1.47, 0); neckBent.rotation.z = -0.7; body.add(neckBent);
    headTilt = { x: 0.1, y: 0.08, z: 0.95 };
  } else if (type === 'shadow') {
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x04060a, roughness: 0.92, metalness: 0.0, emissive: new THREE.Color(0x01030a), emissiveIntensity: 0.8, side: THREE.DoubleSide });
    const profile = [[0.05, 2.02], [0.18, 2.0], [0.235, 1.9], [0.19, 1.6], [0.15, 1.3], [0.175, 1.0], [0.23, 0.6], [0.28, 0.18], [0.3, 0.02]];
    const geo = latheBody(profile, 32);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const a = Math.atan2(x, z);
      const t = clamp((2.0 - y) / 2.0, 0, 1);
      const wisp = Math.sin(a * 7 + y * 9) * 0.03 * t + Math.sin(a * 13 - y * 5) * 0.016 * t;
      const s = 1 + wisp / Math.max(0.05, Math.hypot(x, z));
      p.setXYZ(i, x * s, y + (y < 0.2 ? (Math.sin(a * 11) * 0.5 + 0.5) * -0.12 : 0), z * s);
    }
    geo.computeVertexNormals();
    body.add(new THREE.Mesh(geo, darkMat));
    for (const s of [-1, 1]) {
      const curve = new THREE.CatmullRomCurve3([V3(s * 0.19, 1.92, 0.0), V3(s * 0.32, 1.6, 0.05), V3(s * 0.38, 1.2, 0.1), V3(s * 0.34, 0.82, 0.16)]);
      body.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.048, 8, false), darkMat));
      const hand = buildHand(darkMat, s, 1.5); hand.position.set(s * 0.34, 0.74, 0.17); hand.rotation.x = -0.3; body.add(hand);
    }
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.12, 12), darkMat); neck.position.set(0, 2.02, 0); body.add(neck);
    // smoke ribbons
    const smokeTex = makeSmokeTexture();
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.45 + (i % 3) * 0.25, 1.3 + (i % 4) * 0.35), new THREE.MeshBasicMaterial({ map: smokeTex, color: 0x05070c, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide }));
      const a = (i / 8) * Math.PI * 2;
      m.position.set(Math.cos(a) * 0.28, 0.95 + (i % 4) * 0.2, Math.sin(a) * 0.28);
      m.rotation.y = a; m.userData.smoke = { a, phase: i * 1.7 };
      body.add(m);
    }
  } else if (type === 'sibling') {
    // yellow raincoat
    const coatGeo = latheBody([[0.05, 0.68], [0.105, 0.67], [0.125, 0.6], [0.135, 0.48], [0.155, 0.32], [0.175, 0.22]], 32);
    const coatMat = clothMat([204, 168, 44], 0.85, 71, 2, 2);
    body.add(new THREE.Mesh(coatGeo, coatMat));
    // hood resting on the back
    const hood = new THREE.Mesh(new THREE.SphereGeometry(0.105, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), coatMat);
    hood.position.set(0, 0.66, -0.055); hood.rotation.x = 2.0; body.add(hood);
    // raincoat buttons
    for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 8), new THREE.MeshStandardMaterial({ color: 0xe2d27a, roughness: 0.35 })); b.position.set(0, 0.58 - i * 0.12, 0.13 - i * 0.012); body.add(b); }
    // tiny arms
    for (const s of [-1, 1]) {
      const curve = new THREE.CatmullRomCurve3([V3(s * 0.11, 0.61, 0.0), V3(s * 0.17, 0.5, 0.06), V3(s * 0.16, 0.39, 0.11)]);
      body.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.036, 8, false), coatMat));
      const hand = buildHand(skinMat, s, 0.62); hand.position.set(s * 0.155, 0.345, 0.115); body.add(hand);
    }
    // legs & bare feet
    for (const s of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.026, 0.24, 10), skinMat); leg.position.set(s * 0.055, 0.13, 0); body.add(leg);
      const foot = new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 8), skinMat); foot.scale.set(0.9, 0.55, 1.7); foot.position.set(s * 0.055, 0.018, 0.03); body.add(foot);
    }
    // ragged rabbit doll clutched in the left arm
    const doll = new THREE.Group();
    const plush = new THREE.MeshStandardMaterial({ color: 0x8c7c66, roughness: 0.9, emissive: new THREE.Color(0x120e08), emissiveIntensity: 0.5 });
    const dBody = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), plush); dBody.scale.set(0.85, 1.25, 0.75); doll.add(dBody);
    const dHead = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 10), plush); dHead.position.set(0, 0.072, 0.01); doll.add(dHead);
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.075, 4, 6), plush); ear.position.set(s * 0.018, 0.15, 0.01); ear.rotation.z = s * (s === 1 ? 0.25 : 0.75); if (s === 1) ear.rotation.x = 0.9; doll.add(ear); // one ear torn down
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.05, 4, 6), plush); arm.position.set(s * 0.045, 0.005, 0); arm.rotation.z = s * 1.1; doll.add(arm);
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.045, 4, 6), plush); leg.position.set(s * 0.024, -0.062, 0.01); leg.rotation.z = s * 0.3; doll.add(leg);
    }
    const btn = new THREE.Mesh(new THREE.SphereGeometry(0.007, 8, 6), new THREE.MeshStandardMaterial({ color: 0x111, roughness: 0.3 })); btn.position.set(-0.013, 0.078, 0.042); doll.add(btn);
    doll.position.set(-0.17, 0.36, 0.14); doll.rotation.set(0.2, 0.3, 0.35); doll.scale.setScalar(1.05);
    body.add(doll);
    // neck
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.045, 0.09, 14), skinMat); neck.position.set(0, 0.69, 0); body.add(neck);
  }

  // ---------- head ----------
  const headPivot = new THREE.Group();
  headPivot.position.set(type === 'necksnap' ? 0.05 : 0, neckPivotY, 0);
  headPivot.rotation.set(headTilt.x, headTilt.y, headTilt.z);
  root.add(headPivot);
  const headGroup = new THREE.Group();
  headGroup.position.set(0, headOffsetY, 0.012);
  headPivot.add(headGroup);

  const face = buildFace({ variant, child: isChild, rx, ry, rz });
  headGroup.add(face.group);

  // ears (adults)
  if (!isChild) {
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.026, 12, 10), skinMat);
      ear.scale.set(0.42, 1.15, 0.7);
      ear.position.set(s * rx * 0.98, 0.002, -0.004);
      ear.rotation.y = s * 0.3;
      headGroup.add(ear);
    }
  } else {
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.02, 10, 8), skinMat);
      ear.scale.set(0.42, 1.1, 0.7); ear.position.set(s * rx * 0.98, 0.0, -0.004);
      headGroup.add(ear);
    }
  }

  // hair
  const hairGroup = new THREE.Group();
  if (type !== 'shadow') headGroup.add(hairGroup);
  if (type !== 'shadow') hairGroup.add(buildHair(type, rx, ry, rz, variant));

  // state
  const ghost = {
    type, info: GHOST_INFO[type], root, body, headPivot, headGroup, hairGroup,
    face, jaw: face.jaw, cavity: face.cavity, eyes: face.eyes,
    height: GHOST_INFO[type].height, headY: neckPivotY + headOffsetY,
    jawValue: 0, blink: 0, twitch: 0,
    setJaw(v) {
      this.jawValue = clamp(v, 0, 1);
      const j = this.jawValue;
      face.jaw.rotation.x = j * (type === 'student' ? 0.62 : 0.44);
      face.jaw.position.y = -j * 0.010;
      face.cavity.scale.y = 0.006 + j * 0.036 + (type === 'student' ? 0.005 : 0);
      face.cavity.scale.x = face.mouthW * (0.86 + j * 0.26);
      face.cavity.position.y = -j * 0.010;
      face.cavity.visible = j > 0.12 || type === 'student';
      face.upperTeeth.visible = j > 0.12 || type === 'student';
    },
    setEyesOpen(open) {
      this.eyes.forEach((e) => { e.scale.y = clamp(open, 0.15, 1); });
    },
    update(dt, t, opts = {}) {
      const sway = Math.sin(t * 1.15 + (opts.phase || 0));
      if (type === 'longhair' || type === 'necksnap' || type === 'sibling') {
        root.position.y = (opts.baseY || 0) + (type === 'longhair' ? 0.035 + sway * 0.025 : 0) + (type === 'necksnap' ? sway * 0.01 : 0);
      }
      // hair micro-sway
      if (hairGroup.children.length) {
        hairGroup.rotation.z = Math.sin(t * 0.9 + (opts.phase || 0)) * 0.012;
        hairGroup.rotation.x = Math.sin(t * 0.7) * 0.008;
      }
      // head twitch
      if (type === 'necksnap') {
        const snap = Math.sin(t * 0.4) > 0.94 ? Math.sin(t * 40) * 0.05 : 0;
        headPivot.rotation.set(headTilt.x + snap * 0.4, headTilt.y, headTilt.z + snap);
      } else if (opts.lookAtYaw != null) {
        headPivot.rotation.y += (opts.lookAtYaw * 0.55 - headPivot.rotation.y) * Math.min(1, dt * 4);
      }
      // random eye twitch
      if (this._tw === undefined) this._tw = 2 + Math.random() * 4;
      this._tw -= dt;
      if (this._tw <= 0) { this._tw = 2.5 + Math.random() * 5; this.twitch = 0.12; }
      if (this.twitch > 0) {
        this.twitch -= dt;
        this.eyes.forEach((e, i) => { e.position.x += (i ? 1 : -1) * (Math.random() - 0.5) * 0.0015; });
      }
      // smoke
      if (type === 'shadow') {
        body.children.forEach((m) => {
          if (m.userData.smoke) {
            const s = m.userData.smoke;
            m.rotation.y = s.a + Math.sin(t * 0.5 + s.phase) * 0.5;
            m.scale.x = 1 + Math.sin(t * 0.9 + s.phase) * 0.16;
            m.material.opacity = 0.42 + Math.sin(t * 1.3 + s.phase) * 0.14;
          }
        });
      }
    }
  };
  ghost.setJaw(type === 'student' ? 0.45 : type === 'sibling' ? 0.25 : 0.08);
  return ghost;
}

function makeSmokeTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 150, 4, 64, 140, 120);
  g.addColorStop(0, 'rgba(255,255,255,0.85)'); g.addColorStop(0.45, 'rgba(255,255,255,0.4)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(64, 140, 58, 110, 0, 0, Math.PI * 2); ctx.fill();
  const t = new THREE.CanvasTexture(c);
  return t;
}

// Simple low-detail human figure for the opening / ending cutscenes (player & 3-year-old).
export function createHumanFigure({ height = 1.75, child = false, raincoat = false, jacketColor = 0x1c2430, skinColor = 0xb9c2c4 } = {}) {
  const g = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.75, emissive: new THREE.Color(0x0a1014), emissiveIntensity: 0.7 });
  const jacket = new THREE.MeshStandardMaterial({ color: raincoat ? 0xd8b224 : jacketColor, roughness: 0.72, emissive: new THREE.Color(raincoat ? 0x2a2004 : 0x080c14), emissiveIntensity: 0.7 });
  const pants = new THREE.MeshStandardMaterial({ color: 0x14181f, roughness: 0.85 });
  const s = height / 1.75;
  // torso
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.17 * s, 0.42 * s, 6, 12), jacket);
  torso.position.y = 1.05 * s; g.add(torso);
  // head
  const head = new THREE.Mesh(new THREE.SphereGeometry((child ? 0.16 : 0.125) * s, 20, 16), skin);
  head.scale.set(0.95, 1.1, 0.98); head.position.y = (child ? 1.48 : 1.58) * s; g.add(head);
  // hair cap
  const hair = new THREE.Mesh(new THREE.SphereGeometry((child ? 0.166 : 0.13) * s, 20, 12, 0, Math.PI * 2, 0, 1.25), new THREE.MeshStandardMaterial({ color: 0x0c0c10, roughness: 0.5 }));
  hair.position.y = (child ? 1.5 : 1.6) * s; g.add(hair);
  // legs
  const legs = [];
  for (const sd of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry((child ? 0.06 : 0.07) * s, (child ? 0.22 : 0.72) * s, 4, 8), pants);
    leg.position.set(sd * 0.085 * s, (child ? 0.2 : 0.45) * s, 0); g.add(leg); legs.push(leg);
  }
  // arms
  const arms = [];
  for (const sd of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry((child ? 0.045 : 0.052) * s, (child ? 0.22 : 0.52) * s, 4, 8), jacket);
    arm.position.set(sd * (child ? 0.19 : 0.24) * s, (child ? 0.98 : 1.02) * s, 0); arm.rotation.z = sd * 0.1; g.add(arm); arms.push(arm);
  }
  g.userData = { head, arms, legs, height };
  return g;
}
