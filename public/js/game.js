// 《없는 아이》 v2.1.1 — main game orchestrator
// title → PART 1 opening cutscene → PART 2 direct-touch 3D exploration → finale → PART 3 ending cutscene → ending card.
// v2.1.0: THREE.Raycaster direct 3D-object interaction (tap/click/aim) + non-lethal jump-scare director.
// v2.1.1: 6 real horror photos embedded as 3D ghost faces / jump-scare close-ups + abnormal poses & broken motion.
import * as THREE from '../vendor/three.module.min.js';
import {
  ZONES, ZONE_NAME, ZONE_CHAPTER, CHAPTER_NAME, DOORS, ITEMS, ITEM_MAP, STAIRS, PUZZLE_DATA, PUZZLE_SPOTS, SPECIAL_SPOTS, HIDE_SPOTS,
  PATROLS, START, GAME_META, SPEEDS, PLAYER_RADIUS, INTERACT_RADIUS, CLUE_IDS, KEY_IDS, PUZZLE_IDS, CODE_CLUE_IDS,
  WALLS, FLOOR_OFFSET, JUMPSCARES, SCARE_RULES, SCARE_GHOSTS, scareFor, pickInteractKey, ALL_INTERACT_KEYS,
  createInitialState, normalizeState, applyAction, canPickup, canOpenDoor, canTakeStairs, isWalkable, moveWithCollision, zoneAt, floorAt
} from './worldData.js';
import { buildSchool } from './school.js';
import { createGhost, GHOST_INFO, GHOST_PHOTO, createHumanFigure } from './ghosts.js';
import { ghostPhotoStatus, createPhotoFaceMesh, setPhotoFaceTexture, GHOST_PHOTO_ASPECT } from './textures.js';
import { HorrorAudio } from './audio.js';
import { createOpeningScene, createEndingScene, PART1_CUES, PART3_CUES } from './cutscenes.js';
import { icon } from './icons.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const FAST = params.get('fast') === '1';
const DEBUG_VIEW = params.get('view');

const GHOST_DEFS = {
  teacher: { spawn: [-16.0, -9.2], yaw: 0 },
  underbed: { spawn: [4.4, -7.5], yaw: Math.PI },
  mirror: { spawn: [9.4, 5.2], yaw: Math.PI / 2 },
  tube: { spawn: [67.4, -8.7], yaw: 0 },
  librarian: { spawn: [86.4, -8.5], yaw: 0 },
  pianist: { spawn: [157.2, -6.55], yaw: Math.PI },
  announcer: { spawn: [168.7, -9.05], yaw: 0 },
  child: { spawn: [247.5, -4.5], yaw: 0 }
};
const TUBE_POSITIONS = [[67.4, -8.7], [70.2, -8.7], [76.0, -8.7]];

const state = {
  mode: 'loading',
  session: null,
  game: createInitialState(),
  player: { x: START.x, z: START.z, yaw: START.yaw, pitch: 0, stamina: 100, bob: 0, stepDist: 0, hidden: null, moving: 0, sprinting: false },
  flashlight: true,
  fear: 0,
  cutscene: null,
  scare: null,
  finale: null,
  syncTimer: 0,
  ghosts: {},
  visited: new Set(),
  local: {
    curtainOpened: false, mirrorStage: 0, p1Selected: null, anomaly: false, stairStage: 0, stairYawStart: 0,
    seenSpecials: {}, readLog: false, annTimer: 8, hintT: 0, lastZone: null, pickupTimes: {}, teacherWarned: false, ambientT: 3,
    scareFired: new Set()
  },
  markers: new Map(),
  hold: null,
  keypad: null,
  archiveOpen: false,
  dialogueT: 0,
  lastCueIdx: -1,
  cheapScare: null,
  peek: null,
  pendingScares: [],
  director: { nextFlickerAt: 0, nextPeekAt: 0, cooldownUntil: 0, jumpScares: 0, peeks: 0, lastScareAt: 0, turnScareDone: false, flashScareDone: new Set(), doorScaresDone: new Set(), specialScaresDone: new Set(), lastYaw: 0, turnedAccum: 0, nextTurnPeekAt: 0 }
};

let renderer, scene, camera, school, audio, opening, ending, silhouette;
let scareRig = null;
const peekPool = {};
const rayc = new THREE.Raycaster();
const ndcV = new THREE.Vector2();
let titleCamT = 0, lastTime = 0, rafId = 0;

// ============================================================ input
const input = {
  keys: new Set(),
  joy: { active: false, id: null, x: 0, y: 0 },
  sprintHeld: false,
  look: { active: false, id: null, lastX: 0, lastY: 0, startX: 0, startY: 0, moved: 0, downT: 0 }
};

// ============================================================ init renderer / scene
function initRenderer() {
  const canvas = $('game-canvas');
  renderer = new THREE.WebGLRenderer({ canvas, antialias: !FAST, powerPreference: 'high-performance' });
  renderer.setPixelRatio(FAST ? 0.45 : Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  if (FAST) renderer.debug.checkShaderErrors = false;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.5;
  window.addEventListener('resize', () => {
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    for (const c of [opening?.camera, ending?.camera, camera]) { if (c) { c.aspect = window.innerWidth / window.innerHeight; c.updateProjectionMatrix(); } }
  });
}

function initMainScene() {
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x04070c);
  scene.fog = new THREE.FogExp2(0x050a12, 0.045);
  camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.05, 80);
  camera.rotation.order = 'YXZ';
  scene.add(camera);
  scene.add(new THREE.HemisphereLight(0x2c466e, 0x080c14, 1.15));
  school = buildSchool(scene);

  // flashlight
  const spot = new THREE.SpotLight(0x6fc0ff, 50, 26, 0.52, 0.62, 1.25);
  spot.position.set(0.22, -0.16, -0.08);
  const target = new THREE.Object3D(); target.position.set(0, -0.05, -6);
  camera.add(spot); camera.add(target); spot.target = target;
  const fill = new THREE.PointLight(0x3a7fb8, 4.5, 6, 2); fill.position.set(0, 0.1, 0.2); camera.add(fill);
  scene.userData.flashlight = { spot, target, fill };
  camera.add(school.beamMesh); school.beamMesh.position.set(0.22, -0.16, -0.08); school.beamMesh.scale.set(0.42, 0.42, 0.95);
  const scareLight = new THREE.PointLight(0xd8e6ee, 0, 4.5, 2); scareLight.position.set(0, 0.15, -0.3); camera.add(scareLight);
  scene.userData.scareLight = scareLight;
  const titleLight = new THREE.PointLight(0x5fb4ff, 0, 16, 1.6); titleLight.position.set(-1.2, 2.7, 3.2); scene.add(titleLight);
  scene.userData.titleLight = titleLight;

  // ghosts
  for (const id of Object.keys(GHOST_DEFS)) {
    const g = createGhost(id);
    scene.add(g.root);
    const def = GHOST_DEFS[id];
    state.ghosts[id] = { id, def, g, x: def.spawn[0], z: def.spawn[1], yaw: def.yaw, mode: 'hidden', wp: 0, lostTimer: 0, chaseTime: 0, stuck: 0, whisperT: 3 + Math.random() * 3, stepT: 0, lookTimer: 0, tubeIdx: 0, ignoreT: 0, noteT: 0, lastNoise: null, staticT: 0 };
    g.root.visible = false; g.root.position.set(def.spawn[0], 0, def.spawn[1]); g.root.rotation.y = def.yaw;
  }
  // corridor-end child silhouette (lobby toy event / corridor2 note event)
  silhouette = createHumanFigure({ height: 0.98, child: true, raincoat: true, skinColor: 0x20262c });
  silhouette.traverse((o) => { if (o.material) { o.material = new THREE.MeshBasicMaterial({ color: 0x05070a, transparent: true, opacity: 0.92 }); } });
  silhouette.visible = false; scene.add(silhouette);
  scene.add(school.dust);
  scareRig = createScareRig();
}

// ============================================================ v2.1.0: jump-scare rig (non-lethal face close-up), ambient peek ghosts, 3D raycast
function createScareRig() {
  const s = new THREE.Scene();
  s.background = new THREE.Color(0x06080c);
  const cam = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.02, 20);
  s.add(new THREE.AmbientLight(0x2a3a4a, 0.7));
  const key = new THREE.PointLight(0xffe4d2, 24, 6, 1.5); key.position.set(0.5, 1.5, 1.1); s.add(key);
  const rim = new THREE.PointLight(0x4fa8ff, 26, 6, 1.5); rim.position.set(-0.7, 1.45, -0.6); s.add(rim);
  const red = new THREE.PointLight(0xff2a22, 0, 5, 1.8); red.position.set(0, 1.2, 0.9); s.add(red);
  // v2.1.1 — real photo close-up (one of the 6 photos) that lunges straight into the lens during jump scares
  const photo = createPhotoFaceMesh('closeup', { size: 0.44, curve: 0.3, emissive: 0.8, alphaTest: 0.01 });
  photo.visible = false; photo.position.set(0, 0, 0); s.add(photo);
  return { scene: s, camera: cam, key, rim, red, ghostCache: {}, ghost: null, photo, photoName: null, photoBase: 0.44 };
}
function scarePhotoFor(type, override) {
  if (override) return override;
  if (type === 'necksnap') return 'upside';
  return GHOST_PHOTO[type] || 'closeup';
}
function getScareGhost(type) {
  if (!scareRig.ghostCache[type]) {
    const g = createGhost(type);
    g.root.visible = false; g.root.position.set(0, 0, 0);
    scareRig.scene.add(g.root);
    scareRig.ghostCache[type] = g;
  }
  return scareRig.ghostCache[type];
}
const ZONE_PEEK_GHOSTS = {
  lobby: ['longhair', 'student', 'necksnap'], classroom: ['teacher', 'student', 'necksnap'], office: ['student', 'longhair'],
  infirmary: ['underbed', 'child', 'mirror'], bathroom: ['mirror', 'longhair'], corridor2: ['longhair', 'student', 'necksnap'],
  science: ['tube', 'necksnap', 'longhair'], library: ['librarian', 'longhair', 'student'], stair3: ['necksnap', 'longhair', 'student'],
  music: ['pianist', 'child', 'longhair'], broadcast: ['announcer', 'student', 'necksnap'], basement: ['child', 'longhair', 'necksnap']
};
function getPeekGhost(type) {
  if (!peekPool[type]) {
    const g = createGhost(type);
    g.root.visible = false; scene.add(g.root);
    peekPool[type] = g;
  }
  return peekPool[type];
}
function smooth01(t) { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }
function visibleChain(o) { while (o) { if (o.visible === false) return false; o = o.parent; } return true; }
function runScareGhostFlags(g, type) {
  const isLong = ['longhair', 'necksnap', 'sibling', 'child', 'mirror', 'underbed'].includes(type);
  g.root.position.y = 0;
  void isLong;
}
// All interaction keys under a screen point, nearest hits first (walks up parents to collect userData.interactKeys).
function interactKeysAtScreen(clientX, clientY) {
  if (!camera || !school) return [];
  const w = window.innerWidth, h = window.innerHeight;
  ndcV.set((clientX / w) * 2 - 1, -((clientY / h) * 2 - 1));
  camera.updateMatrixWorld();
  rayc.setFromCamera(ndcV, camera);
  rayc.far = 14;
  const hits = rayc.intersectObjects(school.root.children, true);
  const out = []; const seen = new Set();
  for (const hit of hits) {
    if (!visibleChain(hit.object)) continue;
    let o = hit.object; const keys = [];
    while (o) {
      const u = o.userData;
      if (u) { if (u.interactKey) keys.push(u.interactKey); if (u.interactKeys) keys.push(...u.interactKeys); }
      o = o.parent;
    }
    for (const k of keys) if (!seen.has(k)) { seen.add(k); out.push({ key: k, dist: hit.distance }); }
  }
  return out;
}
function raycastInteractAt(clientX, clientY) {
  if (state.mode !== 'play' || !state.markers.size) return null;
  const keys = interactKeysAtScreen(clientX, clientY).map((e) => e.key);
  if (!keys.length) return null;
  const active = new Set(state.markers.keys());
  const key = pickInteractKey(keys, active);
  if (!key) return null;
  const m = state.markers.get(key);
  return m ? m.cand : null;
}
function raycastCenterInteract() { return raycastInteractAt(window.innerWidth / 2, window.innerHeight / 2); }

// ---- non-lethal jump scare: ghost face lunges into the lens for ~0.7–1.2s. Never kills/respawns; mental stays ≥ SCARE_RULES.mentalFloor.
function triggerJumpScare(ghostType, opts = {}) {
  if (state.mode !== 'play' || !scareRig || state.cheapScare) return false;
  const now = performance.now();
  if (now < state.director.cooldownUntil) return false;
  const type = SCARE_GHOSTS.includes(ghostType) ? ghostType : 'longhair';
  const durMs = Math.max(SCARE_RULES.minDurationMs, Math.min(SCARE_RULES.maxDurationMs, opts.durMs || 1000));
  const mental = Math.min(SCARE_RULES.maxMentalDamage, Math.max(0, opts.mental == null ? 7 : opts.mental));
  state.game.mental = Math.max(SCARE_RULES.mentalFloor, state.game.mental - mental);
  state.fear = Math.max(state.fear, 0.98);
  state.cheapScare = { type, ghost: getScareGhost(type), photo: scarePhotoFor(type, opts.photo), t: 0, dur: durMs / 1000, text: opts.text || '', shake: opts.shake == null ? 0.06 : opts.shake };
  state.director.cooldownUntil = now + SCARE_RULES.cooldownMs + durMs;
  state.director.jumpScares += 1; state.director.lastScareAt = now;
  state.director.lastGhost = type;
  try { audio.scream(); } catch (_) {}
  const sc = $('scare'); if (sc) { sc.classList.remove('hidden'); sc.classList.add('cheap'); }
  const sf = $('scare-flash'); if (sf) { sf.classList.remove('go'); void sf.offsetWidth; sf.classList.add('go'); }
  $('scare-text').textContent = opts.text || '';
  clearMarkers();
  state._forceRender = true;
  return true;
}
// ---- v2.1.1 one-shot scare bookkeeping: a trigger that fired once NEVER fires again in the same playthrough
// (kept both in the session Set and persisted in state.game.scareFired → saved through the server).
function scareKeyOf(js) { return js.key || js.id || `${js.trigger}:${js.target}`; }
function scareFiredList() {
  const set = new Set(Array.isArray(state.game && state.game.scareFired) ? state.game.scareFired : []);
  if (state.local && state.local.scareFired) for (const k of state.local.scareFired) set.add(k);
  return [...set];
}
function scareAlreadyFired(key) {
  if (!key) return false;
  if (state.local && state.local.scareFired && state.local.scareFired.has(key)) return true;
  return !!(state.game && Array.isArray(state.game.scareFired) && state.game.scareFired.includes(key));
}
function markScareFired(key) {
  if (!key) return;
  if (!state.local.scareFired) state.local.scareFired = new Set();
  state.local.scareFired.add(key);
  if (!Array.isArray(state.game.scareFired)) state.game.scareFired = [];
  if (!state.game.scareFired.includes(key)) state.game.scareFired.push(key);
}
function scheduleJumpScare(js, delayMs = 0) {
  if (!js) return false;
  const key = scareKeyOf(js);
  if (scareAlreadyFired(key)) return false; // already fired in this playthrough → never again
  markScareFired(key);
  state.pendingScares.push({ at: performance.now() + delayMs, js, key });
  return true;
}
function processPendingScares(now) {
  if (!state.pendingScares.length) return;
  for (let i = 0; i < state.pendingScares.length; i++) {
    const p = state.pendingScares[i];
    if (now >= p.at) {
      // retry shortly if cooldown/another scare blocks it
      if (!triggerJumpScare(p.js.ghost, { durMs: p.js.durMs, text: p.js.text, mental: p.js.mental })) p.at = now + 240;
      else state.pendingScares.splice(i, 1);
      return;
    }
  }
}
function updateCheapScare(dt) {
  const sc = state.cheapScare; if (!sc) return;
  sc.t += Math.min(0.25, dt);
  const p = Math.min(1, sc.t / sc.dur);
  const rig = scareRig, g = sc.ghost;
  for (const k in rig.ghostCache) rig.ghostCache[k].root.visible = false;
  g.root.visible = false; // v2.1.1 — the low-poly face is fully replaced by the real photo close-up
  const photoName = sc.photo || scarePhotoFor(sc.type);
  const photo = rig.photo;
  if (!photo.userData.geoAspect) photo.userData.geoAspect = GHOST_PHOTO_ASPECT.closeup;
  if (rig.photoName !== photoName) { setPhotoFaceTexture(photo, photoName); rig.photoName = photoName; }
  const flip = photoName === 'upside'; // ghost_upside → flipped upside-down spin while lunging
  photo.visible = true;
  // stutter rush: dead-freeze holds between sudden jerky lunges, 1.42m → 0.28m
  const freeze = p < 0.10 || (p > 0.24 && p < 0.32) || (p > 0.48 && p < 0.55) || (p > 0.72 && p < 0.78);
  let rush;
  if (p < 0.10) rush = 0;
  else if (p < 0.24) rush = 0.14 + (p - 0.10) / 0.14 * 0.12;
  else if (p < 0.32) rush = 0.26;
  else if (p < 0.48) rush = 0.42 + (p - 0.32) / 0.16 * 0.16;
  else if (p < 0.55) rush = 0.58;
  else if (p < 0.72) rush = 0.72 + (p - 0.55) / 0.17 * 0.12;
  else if (p < 0.78) rush = 0.84;
  else rush = 0.84 + Math.pow((p - 0.78) / 0.22, 1.2) * 0.16;
  const dist = 1.42 - 1.14 * rush; // 1.42m → 0.28m (face fills / overflows the frame)
  const snap = Math.sin(sc.t * 34) * 0.16 * (1 - p * 0.4) + Math.sin(sc.t * 19) * 0.08;
  const twitch = Math.floor(sc.t * 16) % 2 ? 0.09 : -0.07;
  const dir = Math.sin(sc.t * 11) > 0 ? 1 : -1;
  const roll = (flip ? Math.PI : 0) + snap + p * 0.26 * dir + twitch * (0.4 + p);
  photo.position.set((Math.random() - 0.5) * 0.008, (Math.random() - 0.5) * 0.008 + Math.sin(sc.t * 31) * 0.01, 0);
  photo.rotation.set(Math.sin(sc.t * 23) * 0.10 * (0.4 + p), Math.sin(sc.t * 27) * 0.18 * (1 - p) + twitch * 0.35, roll);
  const aspect = GHOST_PHOTO_ASPECT[photoName] || 1;
  const size = rig.photoBase * (freeze ? 0.965 : 1 + Math.sin(sc.t * 42) * 0.025);
  photo.scale.set(size, size * (photo.userData.geoAspect || aspect) / aspect, size);
  const cam = rig.camera;
  cam.fov = 46 - rush * 10; cam.updateProjectionMatrix();
  const sh = sc.shake * (0.35 + rush) * (freeze ? 0.55 : 1);
  cam.position.set((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh, dist);
  cam.up.set(Math.sin(sc.t * 55) * 0.16 * (1 - p * 0.4) + (flip ? Math.sin(sc.t * 9) * 0.22 : 0), 1, 0);
  cam.lookAt((Math.random() - 0.5) * sh * 0.6, (Math.random() - 0.5) * sh * 0.6, 0);
  rig.key.intensity = 26 + Math.sin(sc.t * 60) * 14 + p * 12;
  rig.rim.intensity = 24 + Math.sin(sc.t * 47 + 1) * 12;
  rig.red.intensity = 10 + p * 180 + Math.sin(sc.t * 52) * 20;
  rig.scene.background.setRGB(0.02 + p * 0.08, 0.03, 0.05);
  renderer.render(rig.scene, cam);
  $('mental-fill').style.width = `${Math.max(0, Math.min(100, state.game.mental))}%`;
  $('mental-fill').classList.toggle('low', state.game.mental < 35);
  $('danger-vignette').style.opacity = String(0.75 + p * 0.25);
  if (p >= 1) {
    state.cheapScare = null;
    for (const k in rig.ghostCache) rig.ghostCache[k].root.visible = false;
    rig.photo.visible = false;
    cam.up.set(0, 1, 0); cam.fov = 72; cam.updateProjectionMatrix();
    const s = $('scare'); if (s) { s.classList.add('hidden'); s.classList.remove('cheap'); }
    $('scare-text').textContent = '';
    state.fear = Math.max(state.fear, 0.55);
    lastTime = performance.now();
  }
}

// ---- ambient director: flashlight flickers that end in a face, and frequent distant/behind/window ghost peeks in every zone (all non-lethal)
const WINDOW_PEEK_SPOTS = { classroom: [-19.0, -4.6], infirmary: [2.8, -8.9], science: [69.0, -8.85], library: [84.0, -8.3], music: [151.6, -8.7], broadcast: [166.2, -6.95] };
const BEHIND_PEEK_GHOSTS = ['longhair', 'necksnap', 'student', 'mirror', 'underbed', 'child'];
// v2.1.1 — abnormal postures: not every apparition walks upright. Each peek rolls a stance + a broken motion pattern.
const PEEK_POSES = ['stand', 'stand', 'upside_ceiling', 'upside_ceiling', 'doorframe_hang', 'crawl_floor', 'crawl_floor', 'lean_wall', 'bent_spine'];
const HANG_POSES = ['upside_ceiling', 'doorframe_hang'];
const PEEK_HANG_Y = { upside_ceiling: 2.5, doorframe_hang: 2.28 };
const PEEK_STEP = { stand: 0.24, crawl_floor: 0.66, upside_ceiling: 0.36, doorframe_hang: 0.36, lean_wall: 0.3, bent_spine: 0.3 };
function startPeek(now, opts = {}) {
  if (opts.key && !opts.debug && scareAlreadyFired(opts.key)) return false; // one-shot per trigger/zone
  const p = state.player; const z = zoneAt(p.x, p.z) || state.game.zone;
  const pool = ZONE_PEEK_GHOSTS[z] || ['longhair'];
  let type = pool[Math.floor(Math.random() * pool.length)];
  let pose = opts.pose || PEEK_POSES[Math.floor(Math.random() * PEEK_POSES.length)];
  let x = 0, zz = 0, placed = false, wallSide = 0;
  const wallNear = (tx, tz) => {
    const dd = 0.72;
    if (!isWalkable(tx + dd, tz, state.game, 0.06)) return 1;
    if (!isWalkable(tx - dd, tz, state.game, 0.06)) return -1;
    if (!isWalkable(tx, tz + dd, state.game, 0.06)) return 1;
    if (!isWalkable(tx, tz - dd, state.game, 0.06)) return -1;
    return 0;
  };
  if (opts.behind) {
    if (!pool.includes(type)) type = BEHIND_PEEK_GHOSTS[Math.floor(Math.random() * BEHIND_PEEK_GHOSTS.length)];
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
    for (const dist of [2.9, 2.3, 3.5, 1.9]) { const tx = p.x + fx * dist, tz = p.z + fz * dist; if (isWalkable(tx, tz, state.game, 0.26) && zoneAt(tx, tz) === z) { x = tx; zz = tz; placed = true; break; } }
  }
  if (opts.at) { x = opts.at[0]; zz = opts.at[1]; placed = true; }
  if (!placed && opts.pose == null && WINDOW_PEEK_SPOTS[z] && Math.random() < 0.3) {
    const [wx, wz] = WINDOW_PEEK_SPOTS[z];
    if (isWalkable(wx, wz, state.game, 0.26) && zoneAt(wx, wz) === z) { x = wx; zz = wz; placed = true; pose = 'stand'; }
  }
  if (!placed) {
    const isLean = pose === 'lean_wall' || pose === 'bent_spine';
    const isCrawl = pose === 'crawl_floor';
    const isHang = HANG_POSES.includes(pose);
    const dists = isCrawl ? [5.4, 4.6, 3.8, 3.2] : isHang ? [4.8, 4.0, 3.2, 2.7] : [6.2, 5.2, 4.4, 3.6, 3.0, 2.6];
    const offs = isHang ? [0, 0.35, -0.35, 0.7, -0.7] : [0, 0.45, -0.45, 0.8, -0.8, 1.57, -1.57, 2.4, -2.4, Math.PI];
    let fallback = null;
    outer: for (const off of offs) for (const dist of dists) {
      const dx = -Math.sin(p.yaw + off), dz = -Math.cos(p.yaw + off);
      const tx = p.x + dx * dist, tz = p.z + dz * dist;
      if (Math.hypot(tx - p.x, tz - p.z) < 2.0) continue;
      if (!isWalkable(tx, tz, state.game, 0.26)) continue;
      if (zoneAt(tx, tz) !== z) continue;
      if (isLean) {
        const side = wallNear(tx, tz);
        if (!side) { if (!fallback) fallback = [tx, tz, 1]; continue; }
        x = tx; zz = tz; wallSide = side; placed = true; break outer;
      }
      x = tx; zz = tz; placed = true; break outer;
    }
    if (!placed && fallback) { x = fallback[0]; zz = fallback[1]; wallSide = fallback[2]; pose = 'bent_spine'; placed = true; }
  }
  if (!placed) { return false; }
  const g = getPeekGhost(type);
  if (opts.key && !opts.debug) markScareFired(opts.key);
  const hangPhoto = HANG_POSES.includes(pose) ? 'upside' : null;
  if (g.resetPose) g.resetPose();
  if (g.setPhoto) g.setPhoto(hangPhoto || GHOST_PHOTO[type] || 'closeup');
  if (g.setTall) g.setTall(pose === 'lean_wall' || pose === 'bent_spine');
  g.root.rotation.order = 'YXZ';
  state.peek = {
    type, g, t: 0, dur: opts.behind ? 1.5 : 1.7 + Math.random() * 0.9, x, z: zz, sx: x, sz: zz,
    pose, photo: g.photoName || hangPhoto || null, wallSide: wallSide || (Math.random() < 0.5 ? -1 : 1),
    lean: 0.85 + Math.random() * 0.95, tiltX: (Math.random() - 0.5) * 0.5,
    y: PEEK_HANG_Y[pose] || 0, phase: Math.random() * 10,
    gaitT: 0.15 + Math.random() * 0.25, freezeT: 0, lungeT: 0, lungeDur: 0.13, lungeStep: PEEK_STEP[pose] || 0.3,
    twitchBurst: 0.35, snapT: 0.3 + Math.random() * 0.5, snapHold: 0, snapDir: 1,
    dashT: 0, awayT: 0, alert: false, behind: !!opts.behind
  };
  g.root.position.set(x, state.peek.y, zz);
  g.root.rotation.y = Math.atan2(p.x - x, p.z - zz);
  g.root.visible = true; g.setJaw(opts.behind ? 0.6 : 0.35);
  state.director.peeks += 1;
  // v2.1.1: no periodic next-peek scheduling — peeks only come from event triggers (one-shot key)
  audio.whisper(1.3, 0.12);
  if (opts.behind) audio.stinger();
  return true;
}
function endPeek(withStrike) {
  const pk = state.peek; if (!pk) return;
  pk.g.root.visible = false;
  if (pk.g.resetPose) pk.g.resetPose();
  if (pk.g.setPhoto) pk.g.setPhoto(GHOST_PHOTO[pk.type] || 'closeup');
  state.peek = null;
  if (withStrike) {
    state.game.mental = Math.max(SCARE_RULES.mentalFloor, state.game.mental - 3);
    state.fear = Math.max(state.fear, 0.72);
    audio.childGiggle(0.08); audio.stinger();
  }
}
// v2.1.1 — abnormal stances applied to the peek ghost every frame (after ghost.update):
// upside-down hanging (ceiling / door frame), floor crawl, wall-leaning bent spine, plus neck/limb spasms.
function applyPeekPose(pk, t, dt) {
  const g = pk.g, pose = pk.pose;
  if (pk.snapHold > 0) pk.snapHold -= dt;
  else { pk.snapT -= dt; if (pk.snapT <= 0) { pk.snapT = 0.35 + Math.random() * 0.8; pk.snapHold = 0.10 + Math.random() * 0.16; pk.snapDir = Math.random() < 0.5 ? -1 : 1; pk.twitchBurst = 0.22 + Math.random() * 0.18; } }
  if (pk.twitchBurst > 0) pk.twitchBurst -= dt;
  const burst = pk.twitchBurst > 0;
  const jitter = Math.sin(t * 57 + pk.phase) * 0.12 + (burst ? Math.sin(t * 41) * 0.26 : 0);
  const snapZ = pk.snapHold > 0 ? pk.snapDir * (0.55 + 0.3 * Math.sin(t * 22)) : 0;
  const frozen = pk.freezeT > 0;
  const hz = 0.10 + jitter + snapZ;
  const hx = Math.sin(t * 23 + pk.phase) * 0.05 + (burst ? Math.sin(t * 33) * 0.1 : 0);
  if (pose === 'upside_ceiling' || pose === 'doorframe_hang') {
    g.root.position.set(pk.x, pk.y + Math.sin(t * 9 + pk.phase) * 0.02, pk.z);
    // whole body hangs upside-down from the ceiling / door frame; the upside photo face reads correctly inverted
    g.root.rotation.x = Math.sin(t * 7 + pk.phase) * 0.07;
    g.root.rotation.z = Math.PI + (frozen ? 0.10 * pk.wallSide : 0) + Math.cos(t * 13) * 0.05 + (burst ? Math.sin(t * 45) * 0.06 : 0);
    g.headPivot.rotation.z = hz * 0.9;
    g.headPivot.rotation.x = 0.22 + Math.sin(t * 19 + pk.phase) * 0.16;
    if (g.photoFace) g.photoFace.rotation.z = Math.PI;
  } else if (pose === 'crawl_floor') {
    // sprawled flat on the floor (head ~0.45m high), face craned up at the player, limbs twitching as it scuttles
    g.root.position.set(pk.x, 0.29 + Math.abs(Math.sin(t * 15 + pk.phase)) * 0.03 + (burst ? Math.sin(t * 47) * 0.02 : 0), pk.z);
    g.root.rotation.x = 1.42 + Math.sin(t * 11) * 0.05;
    g.root.rotation.z = Math.sin(t * 26 + pk.phase) * 0.07 + (frozen ? 0.12 * pk.wallSide : 0);
    g.headPivot.rotation.x = -0.86 + Math.sin(t * 21 + pk.phase) * 0.16 + (burst ? Math.sin(t * 53) * 0.2 : 0);
    g.headPivot.rotation.z = hz * 1.1;
    if (g.photoFace) g.photoFace.rotation.z = 0;
  } else if (pose === 'lean_wall' || pose === 'bent_spine') {
    // torso + neck bent sideways (49°–109°) leaning out of a wall corner / doorway edge
    const grow = smooth01(pk.t / 0.42);
    const s = pk.wallSide;
    g.root.position.set(pk.x, 0, pk.z);
    g.root.rotation.x = pk.tiltX * grow;
    g.root.rotation.z = s * pk.lean * grow + (frozen ? 0.09 * s : 0) + Math.sin(t * 29) * 0.035;
    g.headPivot.rotation.z = -s * (0.5 + 0.3 * grow) + hz;
    g.headPivot.rotation.x = 0.14 + hx;
    if (g.photoFace) g.photoFace.rotation.z = s * pk.lean * grow * 0.35;
  } else {
    g.root.position.set(pk.x, 0, pk.z);
    g.root.rotation.x = 0;
    g.root.rotation.z = (frozen ? 0.07 * pk.wallSide : 0) + Math.sin(t * 31 + pk.phase) * 0.025 + (burst ? Math.sin(t * 51) * 0.04 : 0);
    g.headPivot.rotation.z = 0.14 + hz;
    g.headPivot.rotation.x = hx;
    if (g.photoFace) g.photoFace.rotation.z = 0;
  }
}
function updatePeek(dt, t) {
  const pk = state.peek; if (!pk) return;
  pk.t += dt;
  const p = state.player;
  let dx = p.x - pk.x, dz = p.z - pk.z, dd = Math.hypot(dx, dz) || 1;
  const g = pk.g, pose = pk.pose;
  g.root.rotation.y = Math.atan2(dx, dz) + (pk.freezeT > 0 ? 0.30 * pk.wallSide : 0);
  const remain = pk.dur - pk.t;
  const minGap = pose === 'crawl_floor' ? 1.55 : (pose === 'upside_ceiling' || pose === 'doorframe_hang') ? 1.35 : 1.1;
  // broken motion: ~0.1s dead freeze → sudden lunge (stutter / stop-motion advance), never a smooth glide
  if (pk.freezeT > 0) pk.freezeT -= dt;
  else if (pk.lungeT > 0) {
    pk.lungeT -= dt;
    if (dd > minGap) {
      const st = (pk.lungeStep / pk.lungeDur) * Math.min(dt, 0.05);
      const nx = pk.x + (dx / dd) * st, nz = pk.z + (dz / dd) * st;
      if (isWalkable(nx, nz, state.game, 0.26)) { pk.x = nx; pk.z = nz; }
    }
  } else if (remain > 0.42 && !pk.alert) {
    pk.gaitT -= dt;
    if (pk.gaitT <= 0) {
      pk.freezeT = 0.09 + Math.random() * 0.07;
      pk.lungeT = pk.lungeDur = 0.12 + Math.random() * 0.05;
      pk.lungeStep = (PEEK_STEP[pose] || 0.26) * (0.8 + Math.random() * 0.5);
      if (pose === 'stand' || pose === 'lean_wall' || pose === 'bent_spine') pk.lungeStep *= 0.6;
      pk.gaitT = pose === 'crawl_floor' ? 0.20 + Math.random() * 0.12 : 0.34 + Math.random() * 0.3;
      pk.twitchBurst = 0.24;
    }
  }
  dx = p.x - pk.x; dz = p.z - pk.z; dd = Math.hypot(dx, dz) || 1;
  const tx = pk.x - p.x, tz = pk.z - p.z, td = Math.hypot(tx, tz) || 1;
  const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
  const facing = ((tx / td) * fx + (tz / td) * fz);
  if (facing < 0.2) pk.awayT += dt; else pk.awayT = 0;
  // final sharp lunge right before it vanishes (non-lethal)
  if (remain < 0.42 && !pk.alert) { pk.alert = true; audio.stinger(); audio.whisper(0.8, 0.18); state.fear = Math.max(state.fear, 0.8); }
  if (pk.alert && remain > 0.05) {
    pk.dashT += dt;
    const sp = (pose === 'crawl_floor' ? 5.5 : 3.6) * Math.min(1, pk.dashT / 0.2);
    if (dd > minGap) {
      const st = sp * dt;
      const nx = pk.x + (dx / dd) * st, nz = pk.z + (dz / dd) * st;
      if (isWalkable(nx, nz, state.game, 0.26)) { pk.x = nx; pk.z = nz; }
    }
  }
  g.setJaw(0.35 + Math.sin(pk.t * 9) * 0.2 + (pk.alert ? 0.3 : 0) + (pose === 'crawl_floor' ? 0.25 : 0));
  g.update(dt, t, { phase: t });
  g.root.rotation.order = 'YXZ';
  applyPeekPose(pk, t, dt);
  if (pk.t >= pk.dur || pk.awayT > 0.5) endPeek(!pk.alert && pk.t > 0.6);
}
function updateDirector(dt, t, now) {
  processPendingScares(now);
  if (state.cheapScare || state.mode !== 'play') return;
  updatePeek(dt, t);
  const chasing = Object.values(state.ghosts).some((g) => g.mode === 'chase');
  // v2.1.1 — EVENT-BASED ONLY. The old 7–13s periodic peek timer and 11–19s periodic flashlight-flicker timer are gone:
  // nothing pops out on a fixed interval. A sudden ~180° turn-around summons a ghost ONCE per zone (one-shot key
  // peek_turn:<zone>) and never again in the same playthrough.
  const yawNow = state.player.yaw;
  let dyaw = yawNow - state.director.lastYaw; dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw));
  state.director.lastYaw = yawNow;
  if (!state.peek) state.director.turnedAccum += Math.abs(dyaw);
  if (state.director.turnedAccum > 12) state.director.turnedAccum = 12;
  if (!state.peek && !chasing && state.director.turnedAccum > 3.1) {
    const z = zoneAt(state.player.x, state.player.z) || state.game.zone || 'lobby';
    const key = 'peek_turn:' + z;
    state.director.turnedAccum = 0;
    if (!scareAlreadyFired(key) && startPeek(now, { behind: true, key })) {
      toast('…뒤를 돌아보니, 눈앞에 서 있다.', 1800);
    }
  }
  // scripted flashlight flicker (only if an event explicitly starts state.local.flicker) → one-shot face when light returns
  const fl = state.local.flicker;
  if (fl) {
    fl.t -= dt;
    if (fl.t <= 0) {
      state.local.flicker = null;
      const z = zoneAt(state.player.x, state.player.z) || state.game.zone || 'lobby';
      const key = 'flicker:' + z;
      if (!scareAlreadyFired(key)) {
        const pool = ZONE_PEEK_GHOSTS[z] || ['longhair'];
        const type = pool[Math.floor(Math.random() * pool.length)];
        markScareFired(key);
        triggerJumpScare(type, { durMs: 950, text: '…불이 켜지자 눈앞에 —', mental: 6 });
      }
    }
  }
}

// ============================================================ UI helpers
function show(el, on) { if (el) el.classList.toggle('hidden', !on); }
function escapeHtml(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
function toast(text, dur = 3600) {
  const t = $('toast'); t.textContent = text; t.classList.remove('show'); void t.offsetWidth; t.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), dur);
}
function setSubtitle(text, who) {
  const el = $('cut-subtitle');
  if (!text) { el.classList.remove('show'); return; }
  el.innerHTML = who ? `<span class="who">${escapeHtml(who)}</span>${escapeHtml(text)}` : escapeHtml(text);
  el.classList.add('show');
}
function dialogue(text, who = '형', dur = 4200) {
  const d = $('dialogue'); $('dialogue-who').textContent = who; $('dialogue-text').textContent = text;
  d.classList.remove('hidden'); state.dialogueT = dur / 1000;
}
function fillIcons(root = document) {
  root.querySelectorAll('[data-icon]').forEach((el) => { el.innerHTML = icon(el.dataset.icon, Number(el.dataset.size) || 20); });
}

// ============================================================ objective / HUD
function hasClue(st, id) { return st.clues.includes(id); }
function solve(st, pid) { return !!st.puzzles[pid]?.solved; }
function computeObjective(st) {
  const c = (id) => st.clues.includes(id);
  const k = (id) => st.keys.includes(id);
  const d = (id) => !!st.doors[id];
  if (!c('toy') || !c('slipper') || !c('signboard')) {
    const miss = [];
    if (!c('toy')) miss.push('현관 바닥의 노란 장난감');
    if (!c('slipper')) miss.push('신발장 구석의 작은 실내화');
    if (!c('signboard')) miss.push('현관 안내판');
    return { text: '1층 현관을 살펴라 — 동생의 흔적을 찾아라', hint: `아직 찾지 못한 것: ${miss.join(' · ')}`, key: 'lobby1' };
  }
  if (!k('key_classroom')) return { text: '신발장에서 1학년 교실 열쇠를 찾아라', hint: '실내화를 주운 뒤 신발장 안쪽을 다시 살펴본다. 열쇠는 실내화 칸 깊숙이 있었다.', key: 'key_classroom' };
  if (!d('d_classroom')) return { text: '1층 복도 북쪽, 1학년 교실 문을 열어라', hint: '문패 「1-1」. 문가에 다가가 문을 누르면 열린다.', key: 'd_classroom' };
  if (!solve(st, 'p1')) return { text: '1학년 교실 — 책상 6개를 키 순서대로 배치하라', hint: '우리 반 규칙: 왼쪽부터 키가 작은 순서(118→121→124→127→130→133cm). 책상 하나를 누른 뒤 다른 책상을 누르면 자리가 바뀐다. 칠판 앞 선생님이 지켜본다.', key: 'p1' };
  if (!k('key_office')) return { text: '교탁 서랍에서 교무실 열쇠를 챙겨라', hint: '칠판 아래 교탁 위에 열쇠가 놓여 있다.', key: 'key_office' };
  if (!d('d_office')) return { text: '1층 복도, 교무실 문을 열어라', hint: '문패 「교무실」 — 복도 북쪽, 교실 오른편.', key: 'd_office' };
  if (!c('student_record')) return { text: '교무실 책상에서 찢어진 학생 기록을 찾아라', hint: '서류가 흩어진 책상 위를 눌러 조사한다.', key: 'student_record' };
  if (!k('key_infirmary')) return { text: '교무실 동쪽 벽 열쇠함에서 보건실 열쇠를 챙겨라', hint: '열쇠가 줄지어 걸린 열쇠함이 벽에 붙어 있다.', key: 'key_infirmary' };
  if (!d('d_infirmary')) return { text: '1층 복도, 보건실 문을 열어라', hint: '문패 「보건실」 — 복도 북쪽 안쪽.', key: 'd_infirmary' };
  if (!state.local.curtainOpened) return { text: '보건실 — 커튼 뒤의 목소리를 확인하라', hint: '커튼 뒤에서 “나도 같이 놀고 싶어.”라고 속삭인다. 커튼을 눌러 열어 본다.', key: 'curtain' };
  if (!c('child_drawing')) return { text: '보건실 — 침대 밑에서 어린아이의 그림을 찾아라', hint: '커튼이 열린 침대 아래를 살펴본다.', key: 'child_drawing' };
  if (!solve(st, 'p2')) return { text: '보건실 약품장 — 3자리 숫자 자물쇠를 풀어라', hint: '투약 기록: 오전 3명 · 점심 후 2명 · 오후 1명. 기록을 읽은 뒤 약품장 자물쇠를 누른다.', key: 'p2' };
  if (!k('key_bathroom')) return { text: '약품장 안쪽에서 화장실 열쇠를 챙겨라', hint: '열린 약품장 안쪽을 누른다.', key: 'key_bathroom' };
  if (!d('d_bathroom')) return { text: '1층 복도 남쪽, 화장실 문을 열어라', hint: '문패 「화장실」 — 복도 남쪽.', key: 'd_bathroom' };
  if (!k('key_2f')) return { text: '화장실 — 2층 계단 열쇠를 챙겨 나와라', hint: '거울을 들여다보면 거울 속 아이가 가까워진다. 칸막이 안쪽에 열쇠가 있다. 추격당하면 칸막이에 숨거나(0.5초 꾹) 달려서 나가라.', key: 'key_2f' };
  if (!state.local.anomaly && !c('note_dark')) return { text: '1층 복도 동쪽 계단으로 2층에 올라가라', hint: '복도 동쪽 「2층 계단」 입구를 누른다.', key: 'stairs2' };
  if (!c('note_dark')) return { text: '2층 복도 — 사라진 아이가 남긴 쪽지를 주워라', hint: '복도 번호가 201, 202, 203 → 201, 203, 201로 바뀌었다. 쪽지는 복도 안쪽 바닥에 있다.', key: 'note_dark' };
  if (!d('d_science')) return { text: '2층 복도 — 과학실 문을 열어라', hint: '문패 「과학실」 — 복도 북쪽 왼편.', key: 'd_science' };
  if (!solve(st, 'p3')) return { text: '과학실 — 빛과 그림자 장치를 맞춰라 (해 → 달 → 별)', hint: '서쪽 벽의 거울 장치 세 개를 순서대로 누른다. 벽의 그림을 읽어 보면 순서가 적혀 있다.', key: 'p3' };
  if (!c('recorder')) return { text: '과학실 숨겨진 서랍에서 녹음기를 챙겨라', hint: '실험대 아래 열린 서랍을 누른다.', key: 'recorder' };
  if (!d('d_library')) return { text: '2층 복도 — 도서관 문을 열어라', hint: '문패 「도서관」 — 복도 북쪽 오른편.', key: 'd_library' };
  if (!solve(st, 'p4')) return { text: "도서관 — 사라진 책 '시각'을 가장 낮은 책장에서 찾아라", hint: '높은 책장(5단) · 중간 책장(3단) · 낮은 책장(1단). 사서가 소리를 듣고 쫓아온다 — 달리지 말고, 책장 사이에 0.5초 꾹 눌러 숨자.', key: 'p4' };
  if (!c('old_letter')) return { text: '낮은 책장에서 오래된 편지를 챙겨라', hint: '낮은 책장 위 「시각」 책 옆에 편지가 끼워져 있다.', key: 'old_letter' };
  if (!k('key_3f')) return { text: '사서 책상에서 3층 계단 열쇠를 챙겨라', hint: '도서관 안쪽 사서 책상 위.', key: 'key_3f' };
  if (!d('d_music') && !k('tape')) return { text: '2층 복도 동쪽 3층 계단으로 올라가 음악실로 가라', hint: '복도 동쪽 「3층 계단」 입구를 누른다.', key: 'stairs3' };
  if (!d('d_music')) return { text: '3층 계단 — 음악실 문을 열어라', hint: '문패 「음악실」 — 3층 복도 북쪽 왼편.', key: 'd_music' };
  if (!solve(st, 'p5')) return { text: '음악실 — 피아노 → 종 → 오르골 순서로 연주하라', hint: '악보판에 순서가 적혀 있다. 순서를 틀리면 소리가 나서 피아노 치는 아이가 달려온다. 발소리를 죽여라(걷기).', key: 'p5' };
  if (!c('tape')) return { text: '피아노 아래에서 카세트테이프를 챙겨라', hint: '피아노 밑을 누른다.', key: 'tape' };
  if (!d('d_broadcast')) return { text: '3층 계단 — 방송실 문을 열어라', hint: '문패 「방송실」 — 3층 복도 북쪽 오른편.', key: 'd_broadcast' };
  if (!c('student_list')) return { text: '방송실 컴퓨터에서 오래된 학생 명단을 확인하라', hint: '콘솔 위 모니터 앞 서류를 누른다.', key: 'student_list' };
  if (!k('key_basement')) return { text: '방송실에서 지하 창고 열쇠를 챙겨라', hint: '콘솔 오른쪽 모니터 옆.', key: 'key_basement' };
  if (!solve(st, 'p6')) return { text: '1층 복도 동쪽 「지하 창고」로 내려가 — 잠긴 방 4자리 암호를 풀어라', hint: '암호 단서: 보건실 3 · 과학실 3 · 음악실 3 · 도서관 1 (단서 보관함에서 확인). 벽의 그림들도 살펴보자.', key: 'p6' };
  if (!d('d_locked')) return { text: '지하 창고 — 잠긴 방 문을 열어라', hint: '잠긴 방 문 옆 숫자 패널을 누르고 4자리 암호를 입력한다.', key: 'd_locked' };
  if (!c('back_picture')) return { text: '잠긴 방 안 — 작은 의자 위 그림을 살펴라', hint: '작은 의자와 장난감, 그리고 그림 뒷면이 있다.', key: 'back_picture' };
  return { text: '…형, 나 여기 있어.', hint: '모든 것을 확인했다.', key: 'done' };
}

function updateHud() {
  const st = state.game;
  $('mental-fill').style.width = `${Math.max(0, Math.min(100, st.mental))}%`;
  $('mental-fill').classList.toggle('low', st.mental < 35);
  $('clue-count').textContent = `${st.clues.length} / ${CLUE_IDS.length}`;
  $('key-count').textContent = `${st.keys.length} / ${KEY_IDS.length}`;
  $('puzzle-count').textContent = `${PUZZLE_IDS.filter((p) => solve(st, p)).length} / ${PUZZLE_IDS.length}`;
  const inv = $('inventory'); inv.innerHTML = '';
  for (const id of st.clues.concat(st.keys)) {
    const it = ITEM_MAP[id]; if (!it) continue;
    const chip = document.createElement('span'); chip.className = `chip ${it.kind}`; chip.textContent = it.short; inv.appendChild(chip);
  }
  const obj = computeObjective(st);
  $('objective-text').textContent = obj.text;
  $('objective-hint').textContent = obj.hint;
  const z = st.zone || zoneAt(state.player.x, state.player.z) || 'lobby';
  $('zone-label').textContent = ZONE_NAME[z] || '';
  $('chapter-label').textContent = CHAPTER_NAME[ZONE_CHAPTER[z]] || '';
  if (state.archiveOpen) renderArchive();
}

function renderArchive() {
  const st = state.game;
  const obj = computeObjective(st);
  $('archive-objective').innerHTML = `${escapeHtml(obj.text)}<small>${escapeHtml(obj.hint)}</small>`;
  // code digits for p6
  const codeBox = $('archive-code'); codeBox.innerHTML = '';
  const slots = [['보건실', 'child_drawing'], ['과학실', 'recorder'], ['음악실', 'tape'], ['도서관', 'old_letter']];
  for (const [zoneName, clueId] of slots) {
    const owned = st.clues.includes(clueId);
    const it = ITEM_MAP[clueId];
    const div = document.createElement('div'); div.className = `code-slot ${owned ? '' : 'unknown'}`;
    div.innerHTML = `<span>${zoneName}</span><b>${owned ? it.codeDigit.digit : '?'}</b>`;
    codeBox.appendChild(div);
  }
  // puzzle hints
  const pz = $('archive-puzzles'); pz.innerHTML = '';
  for (const pid of PUZZLE_IDS) {
    const data = PUZZLE_DATA[pid]; const done = solve(st, pid);
    const row = document.createElement('div'); row.className = `puzzle-row ${done ? 'done' : ''}`;
    let extra = data.hint;
    if (pid === 'p1' && !done) { const order = st.puzzles.p1.order.map((i) => data.desks[i]); extra += ` 현재 배치: ${order.map((d) => `${d.name}(${d.height})`).join(' → ')}`; }
    row.innerHTML = `<b>${done ? '✔ ' : ''}${escapeHtml(data.name)}</b><em>${escapeHtml(extra)}</em>`;
    pz.appendChild(row);
  }
  const clueBox = $('archive-clues'); clueBox.innerHTML = '';
  const ownedClues = ITEMS.filter((i) => i.kind === 'clue' && st.clues.includes(i.id));
  if (!ownedClues.length) clueBox.innerHTML = '<div class="archive-empty">아직 모은 단서가 없다.</div>';
  for (const it of ownedClues) {
    const div = document.createElement('div'); div.className = 'archive-item';
    div.innerHTML = `<div class="ai-head">${escapeHtml(it.name)}<span>${escapeHtml(ZONE_NAME[it.zone])}</span></div><p>${escapeHtml(it.desc)}</p>`;
    clueBox.appendChild(div);
  }
  const keyBox = $('archive-keys'); keyBox.innerHTML = '';
  const ownedKeys = ITEMS.filter((i) => i.kind === 'key' && st.keys.includes(i.id));
  if (!ownedKeys.length) keyBox.innerHTML = '<div class="archive-empty">아직 가진 열쇠가 없다.</div>';
  for (const it of ownedKeys) {
    const div = document.createElement('div'); div.className = 'archive-item';
    div.innerHTML = `<div class="ai-head">${escapeHtml(it.name)}<span>${escapeHtml(ZONE_NAME[it.zone])}</span></div><p>${escapeHtml(it.desc)}</p>`;
    keyBox.appendChild(div);
  }
}
function openArchive() { if (state.mode !== 'play') return; state.archiveOpen = true; renderArchive(); show($('modal-archive'), true); }
function closeArchive() { state.archiveOpen = false; show($('modal-archive'), false); }

// ============================================================ mode switching
function setMode(mode) {
  state.mode = mode;
  if (mode !== 'play') {
    if (state.peek) endPeek(false);
    if (state.cheapScare) {
      state.cheapScare = null;
      for (const k in (scareRig ? scareRig.ghostCache : {})) scareRig.ghostCache[k].root.visible = false;
      const s = $('scare'); if (s) { s.classList.add('hidden'); s.classList.remove('cheap'); }
      $('scare-text').textContent = '';
    }
  }
  show($('screen-title'), mode === 'title');
  show($('hud'), mode === 'play' || mode === 'jumpscare' || mode === 'finale');
  show($('cutscene'), mode === 'opening' || mode === 'ending');
  show($('screen-ending'), mode === 'endingCard');
  show($('scare'), mode === 'jumpscare');
  $('cutscene').classList.toggle('final-lines', false);
  document.body.classList.toggle('playing', mode === 'play');
  document.body.classList.toggle('hiding', mode === 'play' && !!state.player.hidden);
  if (mode !== 'play') clearMarkers();
}
function fadeTo(opacity, dur = 400) { const f = $('fade'); f.style.transitionDuration = `${dur}ms`; f.style.opacity = String(opacity); }

// ============================================================ server session
async function api(path, opts = {}) {
  const res = await fetch(path, { headers: { 'Content-Type': 'application/json' }, ...opts });
  let data = null; try { data = await res.json(); } catch (_) { data = null; }
  return { ok: res.ok, status: res.status, data };
}
async function createSession() {
  const r = await api('/api/session', { method: 'POST', body: JSON.stringify({ playSeconds: 0 }) });
  if (!r.ok || !r.data || !r.data.token) throw new Error('세션 생성 실패');
  state.session = { token: r.data.token, code: r.data.code };
  try { localStorage.setItem('horror_token', r.data.token); } catch (_) {}
  return r.data;
}
async function resumeSession() {
  let token = null; try { token = localStorage.getItem('horror_token'); } catch (_) {}
  if (!token) return null;
  const r = await api(`/api/session/${encodeURIComponent(token)}`);
  if (!r.ok || !r.data) return null;
  state.session = { token, code: r.data.code };
  return r.data;
}
async function sendAction(action) {
  if (!state.session) return { ok: false, message: '세션이 없다.' };
  const token = state.session.token;
  const payload = { ...action };
  const posTypes = ['pickup', 'openDoor', 'stairs', 'p1swap', 'puzzlePick', 'puzzleCode', 'puzzleShelf', 'finale', 'sync', 'checkpoint'];
  if (payload.pos === undefined && posTypes.includes(action.type)) payload.pos = { x: state.player.x, z: state.player.z, yaw: state.player.yaw };
  if (['sync', 'checkpoint', 'pickup', 'openDoor', 'stairs', 'p1swap', 'puzzlePick', 'puzzleCode', 'puzzleShelf', 'finale'].includes(action.type)) {
    payload.playSeconds = Math.round(state.game.playSeconds);
    payload.mental = Math.round(state.game.mental);
    payload.scareFired = scareFiredList(); // v2.1.1 — persist one-shot scare log with the save
  }
  let r;
  try { r = await api(`/api/session/${encodeURIComponent(token)}/action`, { method: 'POST', body: JSON.stringify(payload) }); }
  catch (_) { return { ok: false, status: 0, code: 'NETWORK', message: '서버와의 연결이 끊어졌다.' }; }
  if (!r.ok) {
    const d = r.data || {};
    if (d.code === 'INVALID_POSITION' && d.state) applyServerState(normalizeState(d.state));
    return { ok: false, status: r.status, code: d.code, message: d.message || '알 수 없는 오류' };
  }
  return { ok: true, data: r.data };
}
function applyServerState(st) {
  state.game = st;
  if (state.player.hidden) { state.player.hidden = null; $('hidden-overlay').classList.remove('on'); document.body.classList.remove('hiding'); }
  state.player.x = st.position.x; state.player.z = st.position.z;
  if (Number.isFinite(st.position.yaw)) state.player.yaw = st.position.yaw;
  for (const d of DOORS) if (st.doors[d.id]) school.setDoorOpen(d.id, true);
  school.restoreClues(st.clues, st.keys);
  school.setP1Order(st.puzzles.p1.order);
  if (st.puzzles.p1.solved) school.setBlackboardSolved();
  if (state.local.curtainOpened) school.setCurtain(true);
  if (st.clues.includes('note_dark')) { state.local.anomaly = true; school.setCorridorAnomaly(true); }
  syncGhostsFromState();
  updateHud();
}
function syncGhostsFromState() {
  const st = state.game;
  // teacher stands at the blackboard until puzzle 1 is solved
  const teacher = state.ghosts.teacher;
  if (st.puzzles.p1.solved) setGhostHidden(teacher);
  else setGhostVisible(teacher, 'watcher', GHOST_DEFS.teacher.spawn[0], GHOST_DEFS.teacher.spawn[1], 0);
  // tube ghost lives inside one of the science tubes
  setGhostVisible(state.ghosts.tube, 'deceiver', TUBE_POSITIONS[0][0], TUBE_POSITIONS[0][1], 0);
  // announcer in the booth
  setGhostVisible(state.ghosts.announcer, 'voice', GHOST_DEFS.announcer.spawn[0], GHOST_DEFS.announcer.spawn[1], 0);
  // librarian patrolling (only once the library is reachable)
  if (st.doors.d_library) { setGhostVisible(state.ghosts.librarian, 'patrol', GHOST_DEFS.librarian.spawn[0], GHOST_DEFS.librarian.spawn[1], 0); }
  else setGhostHidden(state.ghosts.librarian);
  // pianist
  if (st.doors.d_music) setGhostVisible(state.ghosts.pianist, 'idle', GHOST_DEFS.pianist.spawn[0], GHOST_DEFS.pianist.spawn[1], Math.PI);
  else setGhostHidden(state.ghosts.pianist);
  // mirror & underbed stay hidden until scripted
  setGhostHidden(state.ghosts.mirror); setGhostHidden(state.ghosts.underbed); setGhostHidden(state.ghosts.child);
}
function setGhostVisible(g, mode, x, z, yaw) {
  g.mode = mode; g.x = x; g.z = z; g.yaw = yaw; g.g.root.visible = true; g.g.root.position.set(x, 0, z); g.g.root.rotation.y = yaw;
}
function setGhostHidden(g) { g.mode = 'hidden'; g.g.root.visible = false; g.lostTimer = 0; g.chaseTime = 0; g.stuck = 0; }
function resetAllGhosts() {
  for (const id in state.ghosts) {
    const g = state.ghosts[id];
    g.x = g.def.spawn[0]; g.z = g.def.spawn[1]; g.yaw = g.def.yaw;
    g.wp = 0; g.lostTimer = 0; g.chaseTime = 0; g.stuck = 0; g.lookTimer = 0; g.stepT = 0; g.ignoreT = 0;
    if (id === 'mirror') g.g.root.visible = false;
    setGhostHidden(g);
  }
  syncGhostsFromState();
}

// ============================================================ flow
async function startNewGame(skipOpening = false) {
  try { fadeTo(0, 0); await createSession(); } catch (e) { toast('서버에 연결할 수 없다. 잠시 후 다시 시도해라.', 5000); return; }
  state.local = { curtainOpened: false, mirrorStage: 0, p1Selected: null, anomaly: false, stairStage: 0, stairYawStart: 0, seenSpecials: {}, readLog: false, annTimer: 8, hintT: 0, lastZone: null, pickupTimes: {}, teacherWarned: false, ambientT: 3, scareFired: new Set() };
  state.cheapScare = null; state.peek = null; state.pendingScares = [];
  state.director = { nextFlickerAt: 0, nextPeekAt: 0, cooldownUntil: 0, jumpScares: 0, peeks: 0, lastScareAt: 0, turnScareDone: false, flashScareDone: new Set(), doorScaresDone: new Set(), specialScaresDone: new Set(), lastYaw: 0, turnedAccum: 0, nextTurnPeekAt: 0 };
  state.visited = new Set(); state.fear = 0; state.lastCueIdx = -1;
  applyServerState(createInitialState());
  state.local.scareFired = new Set(Array.isArray(state.game.scareFired) ? state.game.scareFired : []);
  state.player.stamina = 100; state.player.hidden = null; state.player.pitch = 0;
  resetAllGhosts(); school.setBasementLights(true); school.setStairShadows(0); school.setCurtain(false); school.setMirrorGaze(0);
  if (skipOpening) await afterOpening(); else startOpening();
}
function startOpening() {
  show($('screen-title'), false);
  state.cutscene = { type: 'opening', t: 0, dur: FAST ? opening.fastDuration : opening.duration, done: false };
  state.lastCueIdx = -1;
  setMode('opening');
  $('cut-skip').textContent = '건너뛰기'; $('cut-part').textContent = 'PART 1 · 도입부'; $('cut-part').classList.add('show');
  document.body.classList.remove('playing');
  audio.resume(); audio.startAmbient();
}
async function afterOpening() {
  const r = await sendAction({ type: 'opening' });
  if (r.ok && r.data && r.data.state) state.game = normalizeState(r.data.state);
  $('cut-subtitle').classList.remove('show'); $('cut-chapter').classList.remove('show'); $('cut-part').classList.remove('show');
  setMode('play'); updateHud(); lastTime = performance.now();
  fadeTo(0, 600);
  setTimeout(() => { if (state.mode === 'play') { audio.doorCreak(); audio.whisper(1.6, 0.16); } }, 900);
  onEnterZone('lobby', true);
}
function startFinale() {
  // lights go out in the locked room → "형." → PART 3
  state.finale = { t: 0, dur: FAST ? 1.8 : 3.4 };
  setMode('finale');
  document.body.classList.remove('playing');
  school.setBasementLights(false);
  audio.lightsOut(); audio.jumpscare();
  $('cutscene').classList.remove('hidden');
  $('cut-part').textContent = 'PART 3 · 결말'; $('cut-part').classList.add('show');
  $('cut-scene')?.remove();
  setSubtitle('…', null);
}
function updateFinale(dt, t) {
  const f = state.finale; if (!f) return;
  f.t += dt; const p = Math.min(1, f.t / f.dur);
  camera.position.set(state.player.x, 1.45 - p * 0.3, state.player.z);
  camera.lookAt(249.7, 0.62, -4.5);
  updateFlashlight(dt, t); school.update(dt, t, camera.position);
  renderer.render(scene, camera);
  if (p > 0.45 && !f.typed) { f.typed = true; setSubtitle('형.', null); audio.childWhisper(); audio.groan(0.18, 1.4); }
  if (p > 0.8) fadeTo(Math.min(1, (p - 0.8) / 0.15), 120);
  if (p >= 1 && !f.exited) { f.exited = true; state.finale = null; startEndingCutscene(); fadeTo(0, 0); }
}
function startEndingCutscene() {
  state.cutscene = { type: 'ending', t: 0, dur: FAST ? ending.fastDuration : ending.duration, done: false };
  state.lastCueIdx = -1;
  setMode('ending');
  $('cut-part').textContent = 'PART 3 · 결말'; $('cut-part').classList.add('show');
  $('cut-skip').textContent = '건너뛰기';
  document.body.classList.remove('playing');
}
async function finishEnding() {
  $('cut-subtitle').classList.remove('show'); $('cut-part').classList.remove('show'); $('cut-chapter').classList.remove('show');
  const r = await sendAction({ type: 'ending' });
  if (r.ok && r.data && r.data.state) state.game = normalizeState(r.data.state);
  setMode('endingCard'); fadeTo(0, 600);
  const st = state.game;
  $('ending-code').textContent = state.session ? state.session.code : '—';
  $('ending-time').textContent = formatTime(st.playSeconds);
  $('ending-clues').textContent = `${st.clues.length} / ${CLUE_IDS.length}`;
  audio.stopAmbient();
}
function formatTime(s) { const m = Math.floor(s / 60), sec = Math.floor(s % 60); return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`; }
function goTitle() {
  setMode('title');
  state.player.x = START.x; state.player.z = START.z; state.player.yaw = START.yaw; state.player.pitch = 0;
  audio.stopAmbient(); fadeTo(0, 300); refreshResumeButton();
  $('cut-part').classList.remove('show');
}
async function refreshResumeButton() {
  const info = $('resume-info'), btn = $('btn-resume');
  let savedToken = null; try { savedToken = localStorage.getItem('horror_token'); } catch (_) {}
  if (!savedToken || !/^[a-f0-9]{32}$/.test(savedToken)) { btn.disabled = true; info.textContent = ''; return; }
  try {
    const r = await api('/api/session/' + encodeURIComponent(savedToken));
    if (r.ok && r.data && r.data.state) {
      const st = normalizeState(r.data.state);
      btn.disabled = false;
      info.textContent = `이어하기 · 단서 ${st.clues.length}/${CLUE_IDS.length} · 퍼즐 ${PUZZLE_IDS.filter((p) => solve(st, p)).length}/6 · ${ZONE_NAME[st.zone] || ''} · 코드 ${r.data.code}${st.flags.endingSeen ? ' · 엔딩 완료' : ''}`;
    } else { btn.disabled = true; info.textContent = ''; }
  } catch (_) { btn.disabled = true; }
}
async function resumeGame() {
  try {
    const data = await resumeSession();
    if (!data) { toast('이어할 세이브가 없다.'); return; }
    state.local = { curtainOpened: !!(data.state.flags && data.state.flags.curtainOpened), mirrorStage: 0, p1Selected: null, anomaly: !!data.state.clues?.includes('note_dark'), stairStage: 0, stairYawStart: 0, seenSpecials: {}, readLog: false, annTimer: 8, hintT: 0, lastZone: null, pickupTimes: {}, teacherWarned: false, ambientT: 3, scareFired: new Set() };
    state.visited = new Set([data.state.zone]);
    state.cheapScare = null; state.peek = null; state.pendingScares = [];
    state.director = { nextFlickerAt: 0, nextPeekAt: 0, cooldownUntil: 0, jumpScares: 0, peeks: 0, lastScareAt: 0, turnScareDone: false, flashScareDone: new Set(), doorScaresDone: new Set(), specialScaresDone: new Set(), lastYaw: state.player.yaw, turnedAccum: 0, nextTurnPeekAt: 0 };
    applyServerState(normalizeState(data.state));
    state.local.scareFired = new Set(Array.isArray(state.game.scareFired) ? state.game.scareFired : []);
    state.player.stamina = 100; state.player.pitch = 0; state.player.hidden = null;
    resetAllGhosts(); school.setBasementLights(!data.state.flags?.finaleSeen); school.setStairShadows(0); school.setCurtain(state.local.curtainOpened); school.setMirrorGaze(0);
    fadeTo(0, 200); setMode('play'); updateHud(); lastTime = performance.now();
    onEnterZone(state.game.zone, true);
    toast('저장된 지점에서 이어한다.', 2600);
  } catch (e) { toast('이어하기 실패'); }
}

// ============================================================ zone entry monologues & scripted ambience
const ZONE_MONO = {
  lobby: '현관은 텅 비어 있다. 신발장 곁에 노란 장난감이 굴러다니고, 낡은 안내판이 벽에 기대어 있다. 복도 안쪽에서 작은 발소리가 들린 듯하다…',
  classroom: '책상이 여섯 개 놓여 있다. 칠판 앞에 교복 차림의 남자가 서 있다. 고개만 천천히… 아직 나를 보고 있지는 않다. 책상마다 이름과 키가 적혀 있다.',
  office: '모니터가 켜져 있다. 아무도 없는데. 책상마다 서류가 흩어져 있고, 동쪽 벽에 열쇠함이 걸려 있다.',
  infirmary: '소독약 냄새가 진동한다. 침대 두 개와 커튼. 커튼 뒤에서 작은 목소리가 들린다. “나도 같이 놀고 싶어.”',
  bathroom: '축축한 물 냄새. 세면대 위 거울 세 개. 거울 속에… 나 말고 다른 것이 비친다.',
  corridor2: '계단을 올라오니 교실 번호가 201, 202, 203. 복도 끝에 작은 아이가 서 있다. 눈을 깜빡이면 — 사라질 것이다.',
  science: '유리관 세 개와 시약 냄새. 서쪽 벽에 해·달·별이 그려진 거울 장치가 걸려 있다. 유리관 속에… 사람 형체가 들어 있다.',
  library: '책장 사이가 미로 같다. 높은 책장, 중간 책장, 그리고 바닥에 닿을 듯 낮은 책장. 어디선가 책을 넘기는 소리가 들린다.',
  stair3: '3층 계단. 발소리가 하나… 둘… 점점 겹쳐진다. 뒤를 돌아보면 아무도 없고, 계단 아래 그림자가 하나씩 늘어난다.',
  music: '피아노 앞에 아이가 앉아 있다. 등을 보이고. 소리만 듣고 고개를 돌린다. 발소리를 죽여야 한다.',
  broadcast: '삐— 잡음. 스피커에서 안내 방송이 흘러나온다. “아직 찾지 못한 학생이 있습니다… 찾으러 오지 마세요.”',
  basement: '지하 창고. 벽마다 아이의 크레용 그림이 붙어 있다. 전부 — 동생의 눈만 검게 칠해져 있다. 안쪽에 철문 하나가 보인다.'
};
function onEnterZone(zone, force = false) {
  if (!zone) return;
  if (state.local.lastZone === zone && !force) return;
  state.local.lastZone = zone;
  if (!state.visited.has(zone)) {
    state.visited.add(zone);
    const zjs = scareFor('zone', zone);
    if (zjs) scheduleJumpScare(zjs, zjs.delayMs);
    if (ZONE_MONO[zone]) dialogue(ZONE_MONO[zone], ZONE_NAME[zone], 7000);
    if (zone === 'corridor2') triggerCorridorAnomaly();
    if (zone === 'stair3') { state.local.stairStage = 1; state.local.stairYawStart = state.player.yaw; school.setStairShadows(1); audio.multiFootsteps(4, 0.34, 0.22); setTimeout(() => { if (state.mode === 'play') audio.multiFootsteps(5, 0.3, 0.26); }, 2600); }
    if (zone === 'basement') { audio.broadcastChime(); audio.groan(0.1, 2.0); }
  }
  updateHud();
}
function triggerCorridorAnomaly() {
  if (state.local.anomaly) return;
  state.local.anomaly = true;
  // corridor end child silhouette vanishes; numbers change 201,203,201; a note is left behind
  const px = state.player.x;
  silhouette.position.set(96.5, 0, -0.2); silhouette.rotation.y = -Math.PI / 2; silhouette.visible = true;
  audio.childGiggle(0.12); audio.whisper(1.6, 0.18);
  setTimeout(() => { silhouette.visible = false; school.setCorridorAnomaly(true); audio.flicker = 1; audio.stinger(); dialogue('복도 끝의 아이가 사라졌다. 번호판이 201, 203, 201로 바뀌어 있다. 바닥에 쪽지 한 장이 떨어졌다.', '관찰', 5200); state.fear = Math.max(state.fear, 0.35); }, 1500);
  void px;
}
function onPickupTrigger(id) {
  const st = state.game;
  if (id === 'toy') {
    // corridor-end child silhouette
    silhouette.position.set(-18.8, 0, 0.2); silhouette.rotation.y = Math.PI / 2; silhouette.visible = true;
    audio.childGiggle(0.1);
    setTimeout(() => { if (silhouette.visible) { silhouette.visible = false; audio.whisper(1.4, 0.16); } }, 1500);
    dialogue('노란 장난감이다. 동생이 늘 쥐고 다니던… 복도 끝에 작은 그림자가 서 있다가, 눈을 깜빡이자 사라졌다.', '형', 5200);
  } else if (id === 'signboard') dialogue('피클고등학교 안내도. 2층은 과학실·도서관, 3층은 음악실·방송실, 지하는 창고. 계단은 각각 열쇠가 있어야 열린다.', '형', 5600);
  else if (id === 'student_record') dialogue('찢어진 학생 기록: “이 아이는 다른 아이들과 조금 다르게 세상을 경험한다.” 이름만 도려내져 있다.', '형', 5200);
  else if (id === 'child_drawing') {
    dialogue('침대 밑에서 나온 크레용 그림. 웃는 아이 셋. 그림 아래에 “3”이라고 눌러 쓴 자국이 있다.', '형', 5200);
    // lurker peeks from under the bed
    const ub = state.ghosts.underbed; setGhostVisible(ub, 'script', 4.4, -8.3, Math.PI / 2);
    audio.childWhisper(); state.fear = Math.max(state.fear, 0.4);
    setTimeout(() => { if (state.ghosts.underbed.mode === 'script') setGhostHidden(state.ghosts.underbed); }, 1400);
  } else if (id === 'recorder') {
    dialogue('녹음기 재생 버튼을 눌렀다. “……형, 나 여기 있어.” 옆면에 그림 세 장이 붙어 있다.', '녹음기', 6000);
    audio.tone({ type: 'sine', f0: 520, f1: 460, dur: 1.2, vol: 0.08, toDelay: true }); audio.childWhisper();
  } else if (id === 'old_letter') dialogue('“나는 태어날 때부터 앞을 볼 수 없었지만, 늘 곁에 있던 형을 가장 좋아했어.” 한 장짜리 편지다.', '편지', 6000);
  else if (id === 'tape') { dialogue('카세트테이프. “형이 나를 찾으러 왔으면 좋겠다. 나 혼자 있는 건 싫어.” 라벨에 악기 세 개가 그려져 있다.', '테이프', 6000); }
  else if (id === 'student_list') {
    dialogue('“1학년 3반 이서윤…” 그리고 맨 아래, 지워지지 않은 이름 하나. “이서준 (5세)”. 형의 이름 옆에 동생의 이름이 나란히 적혀 있다.', '형', 6200);
    audio.broadcastChime(); audio.speakerStatic(1.6, 0.1);
  } else if (id === 'key_basement') toast('지하 창고 열쇠를 얻었다. 1층 복도 동쪽 끝의 철문으로 가자.', 4200);
  else if (id === 'back_picture') {
    dialogue('그림 뒷면. 크레용으로 눌러 쓴 글씨 — “형은 나를 기억할까?” …전등이 꺼진다.', '형', 4200);
    setTimeout(() => { if (state.mode === 'play') triggerFinale(); }, 1400);
  } else if (ITEM_MAP[id]?.kind === 'key') toast(`[열쇠] ${ITEM_MAP[id].name} — ${ITEM_MAP[id].desc}`, 4200);
}
function triggerFinale() {
  sendAction({ type: 'finale' }).then((r) => {
    if (r.ok && r.data?.state) { state.game = normalizeState(r.data.state); }
    startFinale();
  });
}

// ============================================================ direct-touch interaction system
function projectAnchor(v) {
  const w = window.innerWidth, h = window.innerHeight;
  const p = v.clone().project(camera);
  if (p.z > 1 || p.z < -1) return null;
  const x = (p.x * 0.5 + 0.5) * w, y = (-p.y * 0.5 + 0.5) * h;
  if (x < -40 || x > w + 40 || y < -40 || y > h + 40) return null;
  return { x, y };
}
function segIntersects(ax, az, bx, bz, cx, cz, dx, dz) {
  const d1 = (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
  const d2 = (bx - ax) * (dz - az) - (bz - az) * (dx - ax);
  const d3 = (dx - cx) * (az - cz) - (dz - cz) * (ax - cx);
  const d4 = (dx - cx) * (bz - cz) - (dz - cz) * (bx - cx);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}
function hasLOS(px, pz, ax, az) {
  if (Math.abs(px - ax) > 30) return false; // different floors
  for (const w of WALLS) {
    const [x1, z1] = w.a, [x2, z2] = w.b;
    if (Math.abs(x1 - px) > 30) continue; // other floor
    if (segIntersects(px, pz, ax, az, x1, z1, x2, z2)) return false;
  }
  // closed doors block sight through doorways
  for (const d of DOORS) {
    if (state.game.doors[d.id]) continue;
    const r = d.innerBlock || d.doorway;
    const seg = d.orientation === 'x'
      ? [r[0] + 0.05, (r[1] + r[3]) / 2, r[2] - 0.05, (r[1] + r[3]) / 2]
      : [(r[0] + r[2]) / 2, r[1] + 0.05, (r[0] + r[2]) / 2, r[3] - 0.05];
    if (Math.abs(seg[0] - px) > 30) continue;
    if (segIntersects(px, pz, ax, az, seg[0], seg[1], seg[2], seg[3])) return false;
  }
  return true;
}

function collectCandidates() {
  const st = state.game, p = state.player;
  const zone = zoneAt(p.x, p.z) || st.zone;
  const list = [];
  const add = (o) => { if (o.anchor && o.anchor.distanceToSquared) { list.push(o); } };
  const d2 = (ax, az) => Math.hypot(p.x - ax, p.z - az);
  // ---- items
  for (const it of ITEMS) {
    if (st.clues.includes(it.id) || st.keys.includes(it.id)) continue;
    if (it.zone !== zone) continue;
    if (d2(it.pos[0], it.pos[1]) > INTERACT_RADIUS.pickup) continue;
    const chk = canPickup(st, it.id);
    add({
      key: `item:${it.id}`, kind: 'item', id: it.id, anchor: school.anchors[it.id], radius: INTERACT_RADIUS.pickup,
      label: chk.ok ? `눌러서 줍기 — ${it.name}` : `잠김 — ${it.name}`, hint: chk.ok ? '' : chk.message,
      iconName: it.kind === 'key' ? 'key' : 'tap', enabled: chk.ok, hold: false
    });
  }
  // ---- doors
  for (const d of DOORS) {
    if (st.doors[d.id]) continue;
    if (d2(d.center[0], d.center[1]) > INTERACT_RADIUS.door) continue;
    const chk = canOpenDoor(st, d.id);
    add({
      key: `door:${d.id}`, kind: 'door', id: d.id, anchor: school.anchors[d.id], radius: INTERACT_RADIUS.door,
      label: chk.ok ? `눌러서 열기 — ${d.name}` : `잠김 — ${d.name}`, hint: chk.ok ? '' : chk.message,
      iconName: chk.ok ? 'door' : 'lock', enabled: chk.ok, hold: false
    });
  }
  // ---- stairs
  for (const s of STAIRS) {
    if (s.fromZone !== zone) continue;
    if (d2(s.pos[0], s.pos[1]) > INTERACT_RADIUS.stairs) continue;
    const chk = canTakeStairs(st, s.id);
    add({
      key: `stairs:${s.id}`, kind: 'stairs', id: s.id, anchor: school.anchors[s.id], radius: INTERACT_RADIUS.stairs,
      label: chk.ok ? `눌러서 이동 — ${s.name}` : `잠김 — ${s.name}`, hint: chk.ok ? '' : chk.message,
      iconName: chk.ok ? 'stairs' : 'lock', enabled: chk.ok, hold: false
    });
  }
  // ---- puzzle spots (unsolved only)
  for (const sp of PUZZLE_SPOTS) {
    if (sp.zone !== zone) continue;
    if (solve(st, sp.puzzle)) continue;
    if (d2(sp.pos[0], sp.pos[1]) > sp.radius) continue;
    let label = sp.label, iconName = 'puzzle', enabled = true;
    if (sp.kind === 'p1desk') {
      const order = st.puzzles.p1.order;
      const deskIdx = order[sp.slot];
      const desk = PUZZLE_DATA.p1.desks[deskIdx];
      const selected = state.local.p1Selected;
      if (selected == null) label = `눌러서 선택 — ${desk.name} (${desk.height}cm)`;
      else if (selected === sp.slot) label = `선택 해제 — ${desk.name} (${desk.height}cm)`;
      else label = `자리 바꾸기 — ${desk.name} (${desk.height}cm)`;
      iconName = selected === sp.slot ? 'tap' : 'puzzle';
    } else if (sp.kind === 'code') label = `눌러서 조작 — ${sp.label.replace(' 조작하기', '')}`;
    else if (sp.kind === 'p3pick') label = `눌러서 조작 — 거울: ${PUZZLE_DATA.p3.labels[sp.choice]}`;
    else if (sp.kind === 'shelf') label = `눌러서 살펴보기 — ${PUZZLE_DATA.p4.shelves[sp.choice]}`;
    else if (sp.kind === 'inst') label = `눌러서 연주 — ${PUZZLE_DATA.p5.labels[sp.choice]}`;
    add({ key: `puzzle:${sp.id}`, kind: 'puzzle', spot: sp, id: sp.id, anchor: school.anchors[sp.id], radius: sp.radius, label, hint: '', iconName, enabled, hold: false });
  }
  // ---- special observation spots
  for (const sp of SPECIAL_SPOTS) {
    if (sp.zone !== zone) continue;
    if (d2(sp.pos[0], sp.pos[1]) > sp.radius) continue;
    if (sp.id === 'mirror' && st.flags.mirrorSeen && state.local.mirrorStage >= 2 && !state.ghosts.mirror.mode.startsWith('chase')) { /* still allow */ }
    const seen = !!state.local.seenSpecials[sp.id];
    add({ key: `special:${sp.id}`, kind: 'special', id: sp.id, anchor: school.anchors[sp.id], radius: sp.radius, label: seen ? `다시 보기 — ${sp.label.replace(' 읽기', '')}` : `눌러서 보기 — ${sp.label}`, hint: '', iconName: 'eye', enabled: true, hold: false });
  }
  // ---- hide spots (press & hold 0.5s) — always marked when near so players can plan an escape
  if (!p.hidden) {
    for (const h of HIDE_SPOTS) {
      if (h.zone !== zone) continue;
      if (d2(h.pos[0], h.pos[1]) > 2.1) continue;
      add({ key: `hide:${h.id}`, kind: 'hide', id: h.id, spot: h, anchor: school.anchors[h.id], radius: 2.1, label: `0.5초 꾹 눌러 ${h.label}`, hint: '', iconName: 'hide', enabled: true, hold: true });
    }
  }
  return list;
}

function refreshMarkers() {
  if (state.mode !== 'play' || state.player.hidden || state.cheapScare) { clearMarkers(); return; }
  // make sure world-to-screen projection uses this frame's camera (same-frame markers)
  camera.updateMatrixWorld();
  camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
  const cands = collectCandidates();
  const active = new Set();
  for (const c of cands) {
    const proj = projectAnchor(c.anchor);
    if (!proj) continue;
    if (!hasLOS(state.player.x, state.player.z, c.anchor.x, c.anchor.z)) continue;
    active.add(c.key);
    let m = state.markers.get(c.key);
    if (!m) {
      const el = document.createElement('div');
      el.className = `marker ${c.hold ? 'hold' : 'tap'}`;
      el.dataset.key = c.key;
      el.innerHTML = `<svg class="ring" viewBox="0 0 76 76"><circle class="ring-bg" cx="38" cy="38" r="33"/><circle class="ring-fg" cx="38" cy="38" r="33"/></svg><span class="ico"></span><span class="m-label"></span>`;
      $('markers').appendChild(el);
      bindMarker(el, c);
      m = { el, cand: c, x: proj.x, y: proj.y };
      state.markers.set(c.key, m);
    }
    m.cand = c; m.x = proj.x; m.y = proj.y;
    const el = m.el;
    el.style.left = `${proj.x}px`; el.style.top = `${proj.y}px`;
    el.classList.toggle('warn', !c.enabled);
    el.classList.toggle('hold', c.hold);
    if (m.iconName !== c.iconName) { m.iconName = c.iconName; el.querySelector('.ico').innerHTML = icon(c.iconName, 15); }
    const lbl = c.label;
    if (m.lbl !== lbl) { m.lbl = lbl; el.querySelector('.m-label').textContent = lbl; }
  }
  for (const [key, m] of state.markers) {
    if (!active.has(key)) { m.el.remove(); state.markers.delete(key); if (state.hold && state.hold.key === key) cancelHold(); }
  }
  // crosshair focus: nearest marker to screen centre
  const cx = window.innerWidth / 2, cy = window.innerHeight / 2;
  let best = null, bd = 90;
  for (const m of state.markers.values()) { const d = Math.hypot(m.x - cx, m.y - cy); if (d < bd) { bd = d; best = m; } }
  state.focused = best ? best.cand.key : null;
  $('crosshair').classList.toggle('focus', !!best);
}
function clearMarkers() {
  for (const m of state.markers.values()) m.el.remove();
  state.markers.clear(); state.focused = null; $('crosshair').classList.remove('focus');
  cancelHold();
}
function findMarkerAt(x, y, slop = 46) {
  let best = null, bd = slop;
  for (const m of state.markers.values()) {
    const r = m.el.getBoundingClientRect();
    const mx = r.left + r.width / 2, my = r.top + r.height / 2;
    const d = Math.min(Math.hypot(x - mx, y - my), Math.hypot(x - (r.left + r.width / 2), y - r.bottom + 4));
    if (d < bd) { bd = d; best = m; }
  }
  return best;
}
function bindMarker(el, candRef) {
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault(); e.stopPropagation();
    const key = el.dataset.key;
    const m = state.markers.get(key); if (!m) return;
    m.downX = e.clientX; m.downY = e.clientY; m.moved = 0;
    if (m.cand.hold) beginHold(key);
  });
  el.addEventListener('pointermove', (e) => {
    const m = state.markers.get(el.dataset.key); if (!m || m.downX == null) return;
    m.moved = Math.max(m.moved, Math.hypot(e.clientX - m.downX, e.clientY - m.downY));
    if (m.moved > 12) cancelHold();
  });
  const up = (e) => {
    e.stopPropagation();
    const m = state.markers.get(el.dataset.key); if (!m) return;
    if (state.hold && state.hold.key === el.dataset.key && !state.hold.done) cancelHold();
    if (!m.cand.hold && m.moved <= 12) { void candRef; activateCandidate(m.cand); }
    m.downX = null;
  };
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', () => cancelHold());
  el.addEventListener('pointerleave', () => { if (state.hold && state.hold.key === el.dataset.key && !state.hold.done) cancelHold(); });
}

// ---- hold 0.5s gauge
function beginHold(key) {
  const m = state.markers.get(key); if (!m || state.hold) return;
  const HOLD_MS = 500;
  m.el.classList.add('armed', 'holding');
  const ring = m.el.querySelector('.ring-fg');
  ring.style.strokeDashoffset = '207.3';
  const hold = { key, start: performance.now(), dur: HOLD_MS, done: false, ring, el: m.el, raf: 0 };
  state.hold = hold;
  try { audio.holdTick(); } catch (_) {}
  const tick = (now) => {
    if (!state.hold || state.hold !== hold) return;
    const p = Math.min(1, (now - hold.start) / hold.dur);
    ring.style.strokeDashoffset = String(207.3 * (1 - p));
    if (p < 1) { hold.raf = requestAnimationFrame(tick); return; }
    hold.done = true;
    try { audio.holdDone(); } catch (_) {}
    const cur = state.markers.get(key);
    const c = cur ? cur.cand : m.cand;
    state.hold = null;
    m.el.classList.remove('holding', 'armed');
    if (c.kind === 'hide') enterHide(c.spot);
    else activateCandidate(c);
  };
  hold.raf = requestAnimationFrame(tick);
}
function cancelHold() {
  const h = state.hold; if (!h) return;
  state.hold = null;
  if (h.raf) cancelAnimationFrame(h.raf);
  h.ring.style.strokeDashoffset = '207.3';
  h.el.classList.remove('holding', 'armed');
  if (!h.done) { try { audio.holdCancel(); } catch (_) {} }
}
function enterHide(spot) {
  const p = state.player;
  p.hidden = spot; p.stamina = Math.min(100, p.stamina + 25);
  $('hidden-overlay').classList.add('on'); document.body.classList.add('hiding');
  $('hidden-overlay').querySelector('.hint').textContent = `${spot.label.replace('숨기', '숨었다')} — 숨을 죽이고 기다린다. (나오려면 「나오기」를 누른다)`;
  audio.doorCreak();
  for (const id in state.ghosts) { const g = state.ghosts[id]; if (g.mode === 'chase' || g.mode === 'search') { g.lostTimer += 1.4; g.lastNoise = { x: p.x, z: p.z }; } }
  clearMarkers();
  updateHud();
}
function exitHide() {
  const p = state.player; if (!p.hidden) return;
  p.hidden = null; $('hidden-overlay').classList.remove('on'); document.body.classList.remove('hiding');
  audio.noiseBurst({ dur: 0.2, type: 'bandpass', freq: 300, vol: 0.12 });
  state.player.x = p.x; state.player.z = p.z;
}

async function activateCandidate(c) {
  if (!c || state.mode !== 'play') return;
  if (!c.enabled) { toast(c.hint || '아직 사용할 수 없다.', 3600); audio.lockRattle(); return; }
  if (c.kind === 'item') return pickupItem(c.id);
  if (c.kind === 'door') return openDoor(c.id);
  if (c.kind === 'stairs') return takeStairs(c.id);
  if (c.kind === 'puzzle') return handlePuzzleSpot(c.spot);
  if (c.kind === 'special') return handleSpecial(c.id);
  if (c.kind === 'hide') return enterHide(c.spot);
}

async function pickupItem(id) {
  const r = await sendAction({ type: 'pickup', id });
  if (!r.ok) { toast(r.message); audio.lockRattle(); return; }
  state.game = normalizeState(r.data.state);
  school.takeClue(id);
  const item = ITEM_MAP[id];
  if (item.kind === 'key') audio.keyPickup(); else if (['student_record', 'child_drawing', 'note_dark', 'old_letter', 'student_list', 'back_picture'].includes(id)) audio.paperFlip(); else audio.pickup();
  toast(item.kind === 'clue' ? `[단서] ${item.name} — ${item.desc}` : `[열쇠] ${item.name} — ${item.desc}`, 5200);
  updateHud(); onPickupTrigger(id);
  const ijs = scareFor('item', id);
  if (ijs) scheduleJumpScare(ijs, ijs.delayMs);
  if (state.local.p1Selected != null && state.mode === 'play') state.local.p1Selected = null;
}
async function openDoor(id) {
  const r = await sendAction({ type: 'openDoor', id });
  if (!r.ok) { toast(r.message); audio.lockRattle(); return; }
  state.game = normalizeState(r.data.state);
  school.setDoorOpen(id, false);
  audio.unlock(); audio.doorCreak();
  const door = DOORS.find((d) => d.id === id);
  toast(`${door.name} 문이 열렸다.`, 2600);
  if (id === 'd_library') syncGhostsFromState();
  if (id === 'd_music') syncGhostsFromState();
  if (id === 'd_locked') { audio.groan(0.16, 1.8); toast('잠긴 방 문이 삐걱거리며 열렸다…', 3200); }
  const djs = scareFor('door', id);
  if (djs && !state.director.doorScaresDone.has(id)) { state.director.doorScaresDone.add(id); scheduleJumpScare(djs, djs.delayMs); }
  updateHud();
}
async function takeStairs(id) {
  const r = await sendAction({ type: 'stairs', id });
  if (!r.ok) { toast(r.message); audio.lockRattle(); return; }
  state.game = normalizeState(r.data.state);
  state.player.x = state.game.position.x; state.player.z = state.game.position.z; state.player.yaw = state.game.position.yaw; state.player.pitch = 0;
  audio.doorCreak(); audio.footstep(false);
  fadeTo(1, 120); setTimeout(() => fadeTo(0, 380), 160);
  onEnterZone(state.game.zone, true);
  updateHud();
}

// ---- puzzle spots
function openKeypad(pid) {
  const data = PUZZLE_DATA[pid];
  const len = data.code.length;
  state.keypad = { pid, code: '', len, openT: performance.now() };
  $('keypad-title').textContent = data.name;
  $('keypad-msg').textContent = '';
  let hint = data.hint;
  if (pid === 'p6') {
    const slots = [['보건실', 'child_drawing'], ['과학실', 'recorder'], ['음악실', 'tape'], ['도서관', 'old_letter']];
    hint = '암호 단서: ' + slots.map(([n, cid]) => `${n} ${state.game.clues.includes(cid) ? ITEM_MAP[cid].codeDigit.digit : '?'}`).join(' · ');
  }
  $('keypad-hint').textContent = hint;
  renderKeypad();
  show($('modal-keypad'), true);
  audio.paperFlip();
}
function closeKeypad() { state.keypad = null; show($('modal-keypad'), false); }
function renderKeypad() {
  const kp = state.keypad; if (!kp) return;
  const disp = $('keypad-display'); disp.innerHTML = '';
  for (let i = 0; i < kp.len; i++) {
    const d = document.createElement('div'); d.className = 'digit' + (kp.code[i] ? '' : ' dim'); d.textContent = kp.code[i] || '·'; disp.appendChild(d);
  }
  const keys = $('keypad-keys');
  if (!keys.dataset.built) {
    keys.dataset.built = '1';
    const layout = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '지우기', '0', '입력'];
    for (const v of layout) {
      const b = document.createElement('button'); b.textContent = v; b.dataset.v = v;
      if (v === '지우기' || v === '입력') b.classList.add('wide');
      if (v === '지우기') b.style.gridColumn = 'span 1';
      b.addEventListener('click', () => keypadPress(v));
      keys.appendChild(b);
    }
  }
}
function keypadPress(v) {
  const kp = state.keypad; if (!kp || kp.busy) return;
  // debounce duplicated pointer/click events (touch devices can fire a tap as both touch & synthetic click)
  const now = performance.now();
  // swallow ghost clicks from the touch that opened the keypad (click-through onto a digit)
  if (now - kp.openT < 320) return;
  if (kp.lastT && now - kp.lastT < 110) return;
  kp.lastT = now;
  if (v === '지우기') { kp.code = kp.code.slice(0, -1); $('keypad-msg').textContent = ''; audio.keypadBeep(false); }
  else if (v === '입력') { submitKeypad(); return; }
  else if (/^\d$/.test(v)) {
    if (kp.code.length < kp.len) { kp.code += v; audio.keypadBeep(true); }
    if (kp.code.length === kp.len) { renderKeypad(); submitKeypad(); return; }
  }
  renderKeypad();
}
async function submitKeypad() {
  const kp = state.keypad; if (!kp) return;
  if (kp.code.length !== kp.len) { $('keypad-msg').textContent = `${kp.len}자리를 모두 입력해야 한다.`; return; }
  if (kp.busy) return;
  kp.busy = true;
  const r = await sendAction({ type: 'puzzleCode', puzzle: kp.pid, code: kp.code });
  kp.busy = false;
  if (state.keypad !== kp) return;
  if (!r.ok) { $('keypad-msg').textContent = r.message || '입력할 수 없다.'; audio.keypadError(); return; }
  const ev = r.data.event;
  state.game = normalizeState(r.data.state);
  if (ev && ev.solved) {
    audio.unlock(); audio.puzzleSolved(); closeKeypad();
    onPuzzleSolved(kp.pid);
  } else {
    audio.keypadError();
    $('keypad-msg').textContent = '딸깍— 자물쇠가 열리지 않는다.';
    const disp = $('keypad-display'); disp.classList.remove('wrong'); void disp.offsetWidth; disp.classList.add('wrong');
    kp.code = ''; renderKeypad();
  }
  updateHud();
}
async function handlePuzzleSpot(sp) {
  const st = state.game;
  if (sp.kind === 'p1desk') {
    const sel = state.local.p1Selected;
    if (sel == null) { state.local.p1Selected = sp.slot; audio.holdTick(); const d = PUZZLE_DATA.p1.desks[st.puzzles.p1.order[sp.slot]]; toast(`책상 선택: ${d.name} (${d.height}cm) — 다른 책상을 누르면 자리를 바꾼다.`, 3000); refreshMarkers(); return; }
    if (sel === sp.slot) { state.local.p1Selected = null; audio.holdCancel(); refreshMarkers(); return; }
    const a = sel, b = sp.slot;
    state.local.p1Selected = null;
    audio.doorCreak();
    const r = await sendAction({ type: 'p1swap', a, b });
    if (!r.ok) { toast(r.message); return; }
    state.game = normalizeState(r.data.state);
    school.setP1Order(state.game.puzzles.p1.order);
    audio.thud();
    const ev = r.data.event;
    if (ev && ev.solved) { onPuzzleSolved('p1'); }
    else toast('책상 두 개의 자리를 바꿨다.', 1800);
    updateHud(); refreshMarkers();
    return;
  }
  if (sp.kind === 'code') { openKeypad(sp.puzzle); return; }
  if (sp.kind === 'p3pick') {
    const r = await sendAction({ type: 'puzzlePick', puzzle: 'p3', choice: sp.choice });
    if (!r.ok) { toast(r.message); return; }
    state.game = normalizeState(r.data.state);
    // sound per symbol
    if (sp.choice === 'sun') audio.tone({ type: 'sine', f0: 784, dur: 0.9, vol: 0.14, toDelay: true });
    if (sp.choice === 'moon') audio.bellChime(0.16);
    if (sp.choice === 'star') audio.tone({ type: 'sine', f0: 1568, dur: 0.7, vol: 0.1, toDelay: true });
    const ev = r.data.event;
    if (ev.solved) onPuzzleSolved('p3');
    else if (ev.wrong) { audio.instrumentWrong(); toast('빛이 흩어졌다. 처음부터 다시 — 해 → 달 → 별', 2600); }
    else toast(`거울 장치: ${ev.input.map((c) => PUZZLE_DATA.p3.labels[c]).join(' → ')} (${ev.input.length}/3)`, 2200);
    updateHud(); refreshMarkers();
    return;
  }
  if (sp.kind === 'shelf') {
    const r = await sendAction({ type: 'puzzleShelf', shelf: sp.choice });
    if (!r.ok) { toast(r.message); return; }
    state.game = normalizeState(r.data.state);
    audio.paperFlip();
    const ev = r.data.event;
    if (ev.solved) onPuzzleSolved('p4');
    else { audio.noiseBurst({ dur: 0.3, type: 'bandpass', freq: 500, q: 2, vol: 0.3 }); noiseEvent(state.player.x, state.player.z, 10); toast('책들이 우르르 쏟아졌다! 큰 소리 — 사서가 들었다!', 3000); }
    updateHud(); refreshMarkers();
    return;
  }
  if (sp.kind === 'inst') {
    const r = await sendAction({ type: 'puzzlePick', puzzle: 'p5', choice: sp.choice });
    if (!r.ok) { toast(r.message); return; }
    state.game = normalizeState(r.data.state);
    if (sp.choice === 'piano') audio.pianoNote(0, 0.22, 1.6);
    if (sp.choice === 'bell') audio.bellChime(0.24);
    if (sp.choice === 'musicbox') audio.musicBox(0.18);
    const ev = r.data.event;
    if (ev.solved) onPuzzleSolved('p5');
    else if (ev.wrong) { audio.instrumentWrong(); toast('음이 어긋났다! — 피아노 → 종 → 오르골 처음부터. (소리가 퍼졌다)', 3000); noiseEvent(state.player.x, state.player.z, 14); }
    else toast(`연주: ${ev.input.map((c) => PUZZLE_DATA.p5.labels[c]).join(' → ')} (${ev.input.length}/3)`, 2200);
    updateHud(); refreshMarkers();
    return;
  }
}
function onPuzzleSolved(pid) {
  audio.puzzleSolved();
  const data = PUZZLE_DATA[pid];
  toast(`퍼즐 해결 — ${data.name}`, 3400);
  if (pid === 'p1') {
    school.setBlackboardSolved();
    setGhostHidden(state.ghosts.teacher);
    audio.tone({ type: 'sawtooth', f0: 220, f1: 60, dur: 1.6, vol: 0.16, toDelay: true }); audio.whisper(1.8, 0.2);
    setTimeout(() => dialogue('칠판에 분필 글씨가 스르륵 나타났다. “아래층에 가지 마.” 고개를 돌리니 — 선생님이 사라져 있었다.', '형', 5600), 500);
  } else if (pid === 'p2') {
    audio.drawer();
    setTimeout(() => dialogue('약품장이 열렸다. 안쪽에 화장실 열쇠가 걸려 있다.', '형', 3600), 400);
  } else if (pid === 'p3') {
    audio.drawer();
    setTimeout(() => dialogue('빛이 모여 실험대 아래 숨겨진 서랍이 열렸다. 안에 녹음기가 있다.', '형', 4000), 400);
    // tube ghost stops deceiving once puzzle is solved
    state.ghosts.tube.mode = 'idle';
  } else if (pid === 'p4') {
    const g = state.ghosts.librarian; if (g.mode === 'patrol' || g.mode === 'search') { g.lostTimer += 2.5; }
    setTimeout(() => dialogue('가장 낮은 책장 — 「시각」 책 사이에서 오래된 편지가 나왔다.', '형', 4000), 400);
  } else if (pid === 'p5') {
    const g = state.ghosts.pianist; if (g.mode === 'chase' || g.mode === 'search') { g.lostTimer += 2.5; }
    setTimeout(() => dialogue('피아노 · 종 · 오르골이 차례로 울렸다. 피아노 밑에서 테이프가 떨어졌다. 피아노 치는 아이가 잠시 멈췄다.', '형', 4400), 400);
  } else if (pid === 'p6') {
    audio.unlock();
    setTimeout(() => dialogue('철컥 — 잠긴 방 문이 열렸다.', '형', 3200), 300);
  }
  updateHud(); refreshMarkers();
}

// ---- special spots (observation / scripted ghosts)
const SPECIAL_TEXT = {
  blackboard: () => state.game.puzzles.p1.solved
    ? '칠판 한가운데에 하얀 분필 글씨가 번져 있다. “아래층에 가지 마.”'
    : '칠판에 분필 글씨가 있다. “우리 반 친구들은 키 순서대로 앉습니다.” 옆에 작은 글씨로 — “118, 121, 124, 127, 130, 133.”',
  class_notice: () => '우리 반 규칙. “1. 우리 반 친구들은 키 순서대로 앉습니다. 2. 칠판 앞 선생님을 바라보지 마십시오. 3. 아래층에는 가지 마십시오.”',
  infirmary_log: () => { state.local.readLog = true; return '투약 기록. 오전 — 3명. 점심 후 — 2명. 오후 — 1명. 페이지 아래에 작은 글씨로 “자물쇠는 이 순서대로.”'; },
  science_poster: () => '빛과 그림자 그림. “해가 지면 달이 뜨고, 달이 지면 별이 빛난다. — 해 → 달 → 별.”',
  library_plaque: () => '낮은 책장의 작은 안내판. “시각(視覺) — 가장 낮은 책장.”',
  music_sheet: () => '악보판. “♪ 피아노　♪ 종　♪ 오르골 — 이 순서대로 울리면 문이 열린다.”',
  broadcast_console: () => '모니터에 학생 명단이 떠 있다. “1학년 3반 이서윤 … 이서준 (5세).” 스피커에서는 잡음 섞인 안내 방송이 흐른다.',
  basement_photos: () => '벽에 붙은 크레용 그림들. 우리 가족, 학교, 손잡기, 내 방, 노란 옷…… 모든 그림에서 작은 아이의 눈만 검게 덧칠되어 있다. “형은 나를 기억할까?”'
};
function handleSpecial(id) {
  const st = state.game;
  const wasSeen = state.local.seenSpecials[id];
  state.local.seenSpecials[id] = true;
  const sjs = scareFor('special', id);
  if (sjs && !state.director.specialScaresDone.has(id)) { state.director.specialScaresDone.add(id); scheduleJumpScare(sjs, sjs.delayMs); }
  if (id === 'curtain') { return handleCurtain(); }
  if (id === 'mirror') { return handleMirror(); }
  const text = SPECIAL_TEXT[id] ? SPECIAL_TEXT[id]() : '…';
  audio.paperFlip(); audio.whisper(0.8, 0.07);
  dialogue(text, '관찰', 5400);
  if (id === 'basement_photos' && !wasSeen) { state.fear = Math.max(state.fear, 0.5); audio.childGiggle(0.06); }
  updateHud();
}
function handleCurtain() {
  const g = state.ghosts.underbed;
  const st = state.game;
  if (!state.local.curtainOpened) {
    state.local.curtainOpened = true;
    school.setCurtain(true);
    audio.whisper(1.8, 0.2);
    dialogue('커튼을 열었다. “나도 같이 놀고 싶어.” — 커튼 뒤에 아무도 없다. 침대 밑에서 무언가 반짝인다.', '형', 4600);
    // lurker peeks for a moment behind the bed
    setGhostVisible(g, 'lurker', 4.4, -7.6, Math.PI);
    audio.childGiggle(0.12); state.fear = Math.max(state.fear, 0.35);
    setTimeout(() => { if (g.mode === 'lurker') setGhostHidden(g); }, 1300);
    updateHud();
  } else {
    dialogue('커튼 뒤에는 여전히 아무도 없다. 침대 밑만 어둡다.', '형', 3000);
  }
}
function handleMirror() {
  const g = state.ghosts.mirror;
  if (g.mode === 'chase') { dialogue('거울 속 아이가 현실로 나와 있다! 도망쳐!', '형', 2000); return; }
  const stage = state.local.mirrorStage;
  if (stage === 0) {
    state.local.mirrorStage = 1;
    school.setMirrorGaze(0.85);
    audio.whisper(1.6, 0.2);
    // ghost reflected standing right behind the player
    setGhostVisible(g, 'mirrorReflect', state.player.x, state.player.z + 0.9, state.player.yaw + Math.PI);
    dialogue('거울 속 — 내 어깨 너머로 작은 아이가 서 있다. “나도 같이 놀고 싶어.”', '형', 4200);
    setTimeout(() => { if (state.local.mirrorStage === 1) { setGhostHidden(g); state.local.mirrorStage = 2; school.setMirrorGaze(0.35); audio.childGiggle(0.08); toast('돌아보니 아무도 없었다… 다시 거울을 보자.', 3000); } }, 1600);
  } else if (stage === 1 || stage === 2) {
    state.local.mirrorStage = 3;
    setGhostVisible(g, 'mirrorReflect', 8.0, 5.2, -Math.PI / 2);
    school.setMirrorGaze(1.0);
    audio.stinger(); audio.childGiggle(0.14);
    dialogue('거울 속 아이가 바로 앞까지 다가와 있다. 눈이 마주쳤다.', '형', 2600);
    setTimeout(() => {
      if (state.local.mirrorStage !== 3) return;
      // emerges into the real world right beside the mirror → first full chase
      state.game.flags.mirrorSeen = true;
      setGhostVisible(g, 'chase', 9.2, 5.2, -Math.PI / 2);
      g.lostTimer = 0; g.chaseTime = 0; g.stuck = 0;
      audio.jumpscare(); state.fear = 1;
      $('danger-vignette').classList.add('hot');
      toast('거울 속 아이가 튀어나왔다! 달려서 탈출해라 — 2층 계단 열쇠를 챙겨라!', 4200);
      state.local.mirrorStage = 4;
    }, 900);
  } else {
    dialogue('깨진 듯 흔들리는 거울. 아무것도 비치지 않는다.', '형', 2600);
  }
}

// ============================================================ ghost AI (difficulty medium-high)
function ghostDist(g) { return Math.hypot(g.x - state.player.x, g.z - state.player.z); }
function toPlayerYaw(g) { return Math.atan2(state.player.x - g.x, state.player.z - g.z); }
function lookingAt(g, maxDist, fovCos = 0.3) {
  const p = state.player;
  const d = ghostDist(g); if (d > maxDist) return false;
  return true;
}
function noiseEvent(x, z, radius) {
  const lib = state.ghosts.librarian;
  if (lib.mode === 'patrol' || lib.mode === 'search') {
    if (Math.hypot(lib.x - x, lib.z - z) <= radius + PATROLS.librarian.hear - 3) { lib.mode = 'search'; lib.lastNoise = { x, z }; lib.lostTimer = 0; if (lib.g.root.visible) { audio.stinger(); toast('어딘가에서 사서의 발소리가 빨라진다…', 2600); } }
  }
  const pia = state.ghosts.pianist;
  if ((pia.mode === 'idle' || pia.mode === 'search') && Math.hypot(pia.x - x, pia.z - z) <= radius + 2 && state.game.doors.d_music) {
    pia.mode = 'chase'; pia.lostTimer = 0; pia.chaseTime = 0; audio.pianoNote(12, 0.3, 0.8); audio.stinger(); $('danger-vignette').classList.add('hot'); toast('피아노 소리가 끊겼다 — 아이가 달려온다!', 2800);
  }
}
function showLurkerSpook() { /* handled in events */ }
// v2.1.1 — broken locomotion for the main ghosts: ~0.1s dead freeze → sudden lunge (stutter/stop-motion advance).
// Returns a speed multiplier for this frame (0 while frozen, >1 during the lunge).
function ghostStutter(g, dt, intensity = 1) {
  if (g.freezeT > 0) { g.freezeT -= dt; return 0; }
  if (g.lungeT > 0) { g.lungeT -= dt; return 1 + 1.35 * intensity; }
  g.gaitT = (g.gaitT == null ? 0.4 + Math.random() * 0.8 : g.gaitT) - dt;
  if (g.gaitT <= 0) {
    g.gaitT = (0.9 + Math.random() * 1.2) / Math.max(0.4, intensity);
    g.freezeT = 0.10 + Math.random() * 0.08;
    g.lungeT = 0.16 + Math.random() * 0.12;
    g.spasmT = 0.35;
  }
  return 1;
}
// v2.1.1 — grotesque posture: spine tilted off-axis, neck snapped sideways in spasms (applied after ghost.update).
function ghostBrokenPosture(g, t, dt, lean = 0.16, neck = 0.1) {
  if (g.spasmT > 0) g.spasmT -= dt;
  const spasm = g.spasmT > 0 ? Math.sin(t * 49) * 0.26 : 0;
  const snapHold = Math.sin(t * 0.85 + g.z) > 0.93 ? 0.7 * Math.sign(Math.sin(t * 5.3)) : 0;
  g.g.root.rotation.x = 0;
  g.g.root.rotation.z = Math.sin(t * 4.3 + g.x) * lean * 0.45 + Math.sin(t * 27) * lean * 0.3 + spasm * 0.45;
  g.g.headPivot.rotation.z += Math.sin(t * 38) * neck * 0.5 + spasm + snapHold;
  g.g.headPivot.rotation.x += Math.sin(t * 31) * neck * 0.3;
}

function updateGhosts(dt, t) {
  const st = state.game, p = state.player;
  const zone = zoneAt(p.x, p.z) || st.zone;
  for (const id in state.ghosts) {
    const g = state.ghosts[id];
    const gh = g.g;
    if (g.mode === 'hidden') { gh.root.visible = false; continue; }
    const d = ghostDist(g);

    // ================= TEACHER (watcher) — classroom
    if (id === 'teacher') {
      if (st.puzzles.p1.solved) { setGhostHidden(g); continue; }
      gh.root.visible = true; gh.root.position.set(GHOST_DEFS.teacher.spawn[0], 0, GHOST_DEFS.teacher.spawn[1]); gh.root.rotation.y = 0;
      gh.root.rotation.x = 0;
      gh.root.rotation.z = Math.sin(t * 0.55) * 0.1 + (g.snapT > 0 ? 0.10 * Math.sign(Math.sin(t * 11)) : 0) + Math.sin(t * 27) * 0.02;
      const lookYaw = d < 12 ? Math.atan2(p.x - g.x, p.z - g.z) : 0;
      gh.update(dt, t, { lookAtYaw: Math.max(-1.1, Math.min(1.1, lookYaw)), phase: 0.4 });
      gh.setJaw(0.1);
      if (zone === 'classroom' && !p.hidden) {
        // watchful pressure: mental slowly drains while in the classroom, faster when near the teacher
        const drain = d < 4.5 ? 1.6 : 0.55;
        st.mental = Math.max(12, st.mental - drain * dt);
        state.fear = Math.max(state.fear, 0.42);
        // grotesque neck snaps + occasional sudden close gaze (v2.1.0, non-lethal)
        g.noteT = (g.noteT || 2.5) - dt;
        if (g.noteT <= 0) {
          g.noteT = 2.6 + Math.random() * 2.4;
          g.snapT = 0.42;
          if (d < 10) { audio.whisper(0.8, 0.1); }
          if (d < 6.5) audio.noiseBurst({ dur: 0.08, type: 'bandpass', freq: 900, q: 3, vol: 0.08 });
        }
        if (g.snapT > 0) { g.snapT -= dt; gh.headPivot.rotation.z = Math.sin(t * 40) * 0.22 + 0.32 * Math.sign(Math.sin(t * 11)); gh.headPivot.rotation.x = 0.12; }
        else { gh.headPivot.rotation.z = 0.08; gh.headPivot.rotation.x = 0; }
        if (!state.local.teacherWarned && d < 7) { state.local.teacherWarned = true; audio.whisper(1.6, 0.18); toast('선생님의 고개가 천천히 나를 따라온다… 시선을 피해 책상을 풀자.', 4200); }
        if (!g.warned2 && d < 4.2) { g.warned2 = true; audio.stinger(); state.game.mental = Math.max(SCARE_RULES.mentalFloor, state.game.mental - 2); toast('선생님의 목이 꺾인 채 나를 똑바로 보고 있다.', 2600); }
      }
      continue;
    }

    // ================= UNDERBED (lurker, scripted display)
    if (id === 'underbed') {
      gh.root.visible = true; gh.root.position.set(g.x, 0, g.z); gh.root.rotation.y = g.yaw;
      gh.root.rotation.x = 0; gh.root.rotation.z = Math.sin(t * 13 + g.x) * 0.08 + (Math.sin(t * 1.7) > 0.95 ? 0.35 : 0);
      gh.setJaw(0.3 + Math.sin(t * 5) * 0.1); gh.update(dt, t, { phase: t });
      continue;
    }

    // ================= MIRROR (reflect display / chaser)
    if (id === 'mirror') {
      if (g.mode === 'mirrorReflect') {
        gh.root.visible = true; gh.root.position.set(g.x, 0, g.z); gh.root.rotation.y = Math.atan2(p.x - g.x, p.z - g.z);
        gh.root.rotation.x = 0; gh.root.rotation.z = 0;
        gh.setJaw(0.35); gh.update(dt, t, { phase: t * 2 });
        continue;
      }
      if (g.mode !== 'chase') { gh.root.visible = false; continue; }
      g.chaseTime += dt;
      // detect lost
      if (p.hidden) g.lostTimer += dt * 1.4;
      else if (zone !== 'bathroom' || d > 13.5) g.lostTimer += dt;
      else g.lostTimer = Math.max(0, g.lostTimer - dt * 0.7);
      if (g.lostTimer > 2.4) { giveUpGhost(g); continue; }
      if (!p.hidden) {
        const dx = p.x - g.x, dz = p.z - g.z, dd = Math.hypot(dx, dz) || 1;
        if (dd > 0.8) {
          const step = 3.55 * dt * ghostStutter(g, dt, 1);
          const res = moveWithCollision(st, g.x, g.z, (dx / dd) * step, (dz / dd) * step, 0.28, 0.06);
          if (Math.hypot(res.x - g.x, res.z - g.z) < step * 0.2) g.stuck += dt; else g.stuck = Math.max(0, g.stuck - dt);
          g.x = res.x; g.z = res.z;
        }
        const ty = Math.atan2(dx, dz); let dy = ((ty - g.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI; g.yaw += dy * Math.min(1, dt * 7);
        st.mental = Math.max(5, st.mental - 3.4 * dt);
      }
      gh.root.visible = true; gh.root.position.set(g.x, 0, g.z); gh.root.rotation.y = g.yaw;
      gh.setJaw(0.55 + Math.sin(t * 10) * 0.25); gh.headPivot.rotation.z = Math.sin(t * 18) * 0.08;
      gh.update(dt, t, { lookAtYaw: 0, phase: g.chaseTime * 2 });
      ghostBrokenPosture(g, t, dt, 0.26, 0.22);
      g.stepT -= dt; if (g.stepT <= 0) { g.stepT = 0.34; audio.ghostStep(0.2); }
      g.whisperT -= dt; if (g.whisperT <= 0) { g.whisperT = 1.6 + Math.random() * 1.6; if (Math.random() < 0.4) audio.childGiggle(0.07); else audio.whisper(1.0, 0.16); }
      if (g.mode === 'chase' && !p.hidden && d < 1.05 && state.mode === 'play') { catchPlayer('mirror'); return; }
      continue;
    }

    // ================= TUBE (deceiver)
    if (id === 'tube') {
      gh.root.visible = true; gh.root.position.set(g.x, 0, g.z); gh.root.rotation.y = Math.atan2(p.x - g.x, p.z - g.z);
      gh.root.rotation.x = 0; gh.root.rotation.z = Math.sin(t * 11 + g.x) * 0.07;
      gh.setJaw(0.5 + Math.sin(t * 3) * 0.12); gh.update(dt, t, { phase: t * 0.6 });
      if (st.puzzles.p3.solved) { g.mode = 'idle'; continue; }
      if (zone !== 'science' || p.hidden) { g.lookTimer = 0; continue; }
      // is the player looking straight at it?
      const dx = g.x - p.x, dz = g.z - p.z, dd = Math.hypot(dx, dz) || 1;
      const fwdX = -Math.sin(p.yaw), fwdZ = -Math.cos(p.yaw);
      const facing = (dx / dd) * fwdX + (dz / dd) * fwdZ;
      if (dd < 12 && facing > 0.8) g.lookTimer += dt; else g.lookTimer = Math.max(0, g.lookTimer - dt * 1.6);
      if (g.lookTimer > 0.55) {
        g.lookTimer = 0;
        const others = TUBE_POSITIONS.map((_, i) => i).filter((i) => i !== g.tubeIdx);
        g.tubeIdx = others[Math.floor(Math.random() * others.length)];
        g.x = TUBE_POSITIONS[g.tubeIdx][0]; g.z = TUBE_POSITIONS[g.tubeIdx][1];
        audio.childGiggle(0.09); audio.whisper(1.2, 0.14);
        st.mental = Math.max(10, st.mental - 4); state.fear = Math.max(state.fear, 0.5);
        g.noteT = (g.noteT || 0) + 1;
        dialogue(['…형, 나 여기 있어.', '저쪽 유리관에 있어…', '바라보지 마…', '왜 자꾸 다른 곳을 봐?'][Math.floor(Math.random() * 4)], '유리관 속 학생', 2200);
        if (g.noteT % 3 === 0) triggerJumpScare('tube', { durMs: 950, text: '“바라보지 마…”', mental: 7 });
      }
      if (d < 2.0) {
        audio.stinger(); audio.childGiggle(0.12); st.mental = Math.max(8, st.mental - 8); state.fear = Math.max(state.fear, 0.7);
        const others = TUBE_POSITIONS.map((_, i) => i).filter((i) => i !== g.tubeIdx);
        g.tubeIdx = others[Math.floor(Math.random() * others.length)]; g.x = TUBE_POSITIONS[g.tubeIdx][0]; g.z = TUBE_POSITIONS[g.tubeIdx][1];
        toast('유리관 속 형체가 사라졌다… 다른 관에서 무언가 움직인다.', 2800);
        triggerJumpScare('tube', { durMs: 900, text: '“가까이 오지 마…”', mental: 7 });
      }
      continue;
    }

    // ================= LIBRARIAN (patrol + hearing)
    if (id === 'librarian') {
      if (!st.doors.d_library) { gh.root.visible = false; continue; }
      const pat = PATROLS.librarian;
      const activeRange = 24;
      if (d > activeRange && g.mode === 'patrol') { gh.root.visible = false; continue; }
      gh.root.visible = true;
      const sees = () => {
        if (p.hidden || zone !== 'library' || d > pat.sight * 1.15) return false;
        const ty = Math.atan2(p.x - g.x, p.z - g.z);
        let diff = Math.abs(((ty - g.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
        return diff < 1.2 || d < 2.8;
      };
      // hearing while sprinting
      if ((g.mode === 'patrol' || g.mode === 'search') && !p.hidden && zone === 'library' && p.sprinting && d < pat.hear) {
        g.mode = 'search'; g.lastNoise = { x: p.x, z: p.z }; g.lostTimer = 0;
      }
      if (g.mode === 'patrol') {
        if (sees()) { startChase(g, '사서가 나를 발견했다! 달려라 — 아니, 책장 사이에 숨어라!'); }
        else {
          const wp = pat.points[g.wp]; const dx = wp[0] - g.x, dz = wp[1] - g.z, dd = Math.hypot(dx, dz);
          if (dd < 0.3) g.wp = (g.wp + 1) % pat.points.length;
          else moveGhostToward(g, wp[0], wp[1], pat.speed * dt * ghostStutter(g, dt, 0.55));
        }
      } else if (g.mode === 'search') {
        if (sees()) startChase(g, '사서가 나를 발견했다!');
        else if (g.lastNoise) {
          const dd = Math.hypot(g.lastNoise.x - g.x, g.lastNoise.z - g.z);
          g.lostTimer += dt;
          if (dd < 0.5 || g.lostTimer > 4.5) { g.mode = 'patrol'; g.lostTimer = 0; audio.groan(0.07, 1.4); }
          else moveGhostToward(g, g.lastNoise.x, g.lastNoise.z, 2.75 * dt * ghostStutter(g, dt, 0.8));
        } else { g.mode = 'patrol'; }
      } else if (g.mode === 'chase') {
        g.chaseTime += dt;
        if (p.hidden) g.lostTimer += dt * 1.5;
        else if (d > 14) g.lostTimer += dt;
        else g.lostTimer = Math.max(0, g.lostTimer - dt * 0.65);
        if (g.lostTimer > 3.0 || g.chaseTime > 22) { g.mode = 'search'; g.lostTimer = 0; g.lastNoise = { x: p.x, z: p.z }; $('danger-vignette').classList.remove('hot'); audio.groan(0.1, 1.6); }
        else if (!p.hidden) {
          if (d > 0.95) {
            const step = pat.chaseSpeed * dt * ghostStutter(g, dt, 1);
            const ox = g.x, oz = g.z;
            moveGhostToward(g, p.x, p.z, step);
            if (Math.hypot(g.x - ox, g.z - oz) < step * 0.2) g.stuck += dt; else g.stuck = Math.max(0, g.stuck - dt);
            if (g.stuck > 1.8) { g.mode = 'search'; g.stuck = 0; g.lostTimer = 0; $('danger-vignette').classList.remove('hot'); }
          }
          st.mental = Math.max(5, st.mental - 2.6 * dt);
        }
        if (g.mode === 'chase' && !p.hidden && d < 0.95 && state.mode === 'play') { catchPlayer('librarian'); return; }
      }
      // visual
      gh.root.position.set(g.x, 0, g.z); gh.root.rotation.y = g.yaw;
      const chasing = g.mode === 'chase';
      gh.setJaw(chasing ? 0.5 + Math.sin(t * 9) * 0.2 : 0.14);
      gh.headPivot.rotation.z = (chasing ? 0.14 : 0.14) + Math.sin(t * (chasing ? 16 : 3)) * (chasing ? 0.06 : 0.02);
      gh.update(dt, t, { lookAtYaw: chasing ? 0 : Math.max(-0.8, Math.min(0.8, Math.atan2(p.x - g.x, p.z - g.z) - g.yaw)), phase: g.wp });
      ghostBrokenPosture(g, t, dt, chasing ? 0.24 : 0.1, chasing ? 0.22 : 0.07);
      g.stepT -= dt; if (g.stepT <= 0) { g.stepT = chasing ? 0.3 : 0.62; if (d < 12) audio.ghostStep(chasing ? 0.24 : 0.12); }
      g.whisperT -= dt; if (g.whisperT <= 0) { g.whisperT = 3 + Math.random() * 3; if (d < 9) audio.whisper(1.0, 0.1 + (9 - Math.min(d, 9)) / 9 * 0.14); }
      continue;
    }

    // ================= PIANIST (sound hunter)
    if (id === 'pianist') {
      if (!st.doors.d_music) { gh.root.visible = false; continue; }
      if (g.mode === 'idle') {
        gh.root.visible = true; gh.root.position.set(GHOST_DEFS.pianist.spawn[0], 0, GHOST_DEFS.pianist.spawn[1]); gh.root.rotation.y = Math.PI; g.x = GHOST_DEFS.pianist.spawn[0]; g.z = GHOST_DEFS.pianist.spawn[1]; g.yaw = Math.PI;
        gh.setJaw(0.16); gh.headPivot.rotation.z = 0.18 + Math.sin(t * 1.6) * 0.05 + (Math.sin(t * 0.9) > 0.96 ? 0.5 : 0);
        gh.update(dt, t, { lookAtYaw: 0, phase: t * 0.4 });
        g.noteT -= dt;
        if (g.noteT <= 0) { g.noteT = 1.1 + Math.random() * 0.8; if (d < 16) audio.pianoNote([0, 3, 5, 7, 10, 12][Math.floor(Math.random() * 6)] - 12, d < 9 ? 0.14 : 0.06, 1.4); }
        if (zone === 'music' && !p.hidden) {
          // v2.1.2 — 완화: 달리기 6.2m · 걷기 2.3m(살살 걸으면 p.moving <= 0.45라 들리지 않음)
          const hear = p.sprinting ? 6.2 : (p.moving > 0.45 ? 2.3 : 0);
          if (hear && d < hear) { g.mode = 'chase'; g.lostTimer = 0; g.chaseTime = 0; audio.pianoNote(24, 0.26, 0.5); audio.stinger(); $('danger-vignette').classList.add('hot'); toast('발소리를 들었다! 피아노 치는 아이의 고개가 돌아간다!', 3000); }
        }
      } else if (g.mode === 'search') {
        // v2.1.2 — 수색 대기 3.2→1.8초, 수색 이동 2.4→1.8
        g.lostTimer += dt;
        if (g.lastNoise) {
          const dd = Math.hypot(g.lastNoise.x - g.x, g.lastNoise.z - g.z);
          if (dd < 0.5 || g.lostTimer > 1.8) { g.mode = 'return'; }
          else moveGhostToward(g, g.lastNoise.x, g.lastNoise.z, 1.8 * dt * ghostStutter(g, dt, 0.6));
        } else g.mode = 'return';
      } else if (g.mode === 'return') {
        // v2.1.2 — 복귀 2.2→1.8
        const dx = GHOST_DEFS.pianist.spawn[0] - g.x, dz = GHOST_DEFS.pianist.spawn[1] - g.z, dd = Math.hypot(dx, dz);
        if (dd < 0.35) { g.mode = 'idle'; g.noteT = 0.6; }
        else moveGhostToward(g, GHOST_DEFS.pianist.spawn[0], GHOST_DEFS.pianist.spawn[1], 1.8 * dt * ghostStutter(g, dt, 0.5));
      } else if (g.mode === 'chase') {
        // v2.1.2 — 난이도 하향: 추격 3.3→2.2 · 잡힘 0.95→0.82 · 멈춰서 따돌리기(0.55초) · 정신력 2.6→1.5
        g.chaseTime += dt;
        if (p.hidden || zone !== 'music') g.lostTimer += dt; else if (d > 13) g.lostTimer += dt; else g.lostTimer = Math.max(0, g.lostTimer - dt * 0.4);
        // sound hunter: if the player stops moving and keeps distance, the pianist quickly loses them
        if (!p.sprinting && p.moving < 0.14 && d > 1.35 && zone === 'music') g.ignoreT += dt; else g.ignoreT = Math.max(0, g.ignoreT - dt * 2);
        if (g.lostTimer > 1.6) { g.mode = 'return'; $('danger-vignette').classList.remove('hot'); }
        else if (g.ignoreT > 0.55) { g.mode = 'search'; g.lostTimer = 0; g.lastNoise = { x: p.x, z: p.z }; $('danger-vignette').classList.remove('hot'); audio.whisper(1.2, 0.14); }
        else if (!p.hidden) {
          if (d > 0.82) {
            const step = 2.2 * dt * ghostStutter(g, dt, 1); const ox = g.x, oz = g.z;
            moveGhostToward(g, p.x, p.z, step);
            if (Math.hypot(g.x - ox, g.z - oz) < step * 0.2) g.stuck += dt; else g.stuck = Math.max(0, g.stuck - dt);
            if (g.stuck > 1.8) { g.mode = 'search'; g.stuck = 0; g.lostTimer = 0; $('danger-vignette').classList.remove('hot'); }
          }
          st.mental = Math.max(5, st.mental - 1.5 * dt);
        }
        if (g.mode === 'chase' && !p.hidden && d < 0.82 && state.mode === 'play') { catchPlayer('pianist'); return; }
      }
      gh.root.visible = true; gh.root.position.set(g.x, 0, g.z); gh.root.rotation.y = g.yaw;
      const chasing = g.mode === 'chase';
      if (!chasing) { gh.root.rotation.x = 0; gh.root.rotation.z = 0; }
      gh.setJaw(chasing ? 0.5 + Math.sin(t * 10) * 0.2 : 0.16);
      gh.headPivot.rotation.z = 0.18 + (chasing ? 0.1 : 0) + Math.sin(t * (chasing ? 15 : 2)) * 0.05;
      gh.update(dt, t, { lookAtYaw: 0, phase: g.wp });
      if (chasing) ghostBrokenPosture(g, t, dt, 0.24, 0.22);
      g.stepT -= dt; if (g.stepT <= 0) { g.stepT = chasing ? 0.3 : 0.7; if (chasing && d < 12) audio.ghostStep(0.22); }
      if (chasing && Math.random() < dt * 0.9) audio.pianoNote([3, 6, 9, 13][Math.floor(Math.random() * 4)], 0.16, 0.9);
      continue;
    }

    // ================= ANNOUNCER (voice — psychological harassment)
    if (id === 'announcer') {
      const near = zone === 'broadcast' || (zone === 'stair3' && Math.abs(p.x - 167) < 9);
      gh.root.visible = near; gh.root.position.set(GHOST_DEFS.announcer.spawn[0], 0, GHOST_DEFS.announcer.spawn[1]); gh.root.rotation.y = 0;
      gh.root.rotation.x = 0; gh.root.rotation.z = Math.sin(t * 2.1) * 0.12 + (Math.sin(t * 0.8) > 0.94 ? 0.28 : 0);
      gh.setJaw(0.1 + Math.sin(t * 4) * 0.04); gh.update(dt, t, { phase: t * 0.8 });
      school.setOnAir(near ? 1.6 + Math.sin(t * 6) * 0.5 : 0.9);
      if (zone === 'broadcast' || zone === 'stair3') {
        state.local.annTimer -= dt;
        if (state.local.annTimer <= 0) {
          state.local.annTimer = 12 + Math.random() * 5;
          const lines = ['아직 찾지 못한 학생이 있습니다…', '찾으러 오지 마세요…', '이서준 학생, 아직 교실에 있습니다…', '그 아이를 데려가면 안 됩니다…', '엄마 아빠는 널 기다리지 않아…', '형… 나 여기 있어…', '뒤를 돌아보지 마…'];
          audio.broadcastChime(); audio.speakerStatic(1.8, 0.1);
          dialogue(lines[Math.floor(Math.random() * lines.length)], '안내 방송', 4600);
          st.mental = Math.max(8, st.mental - 2.8); state.fear = Math.max(state.fear, 0.5);
        }
      }
      continue;
    }
  }
}
function moveGhostToward(g, tx, tz, step) {
  const dx = tx - g.x, dz = tz - g.z, dd = Math.hypot(dx, dz) || 1;
  const res = moveWithCollision(state.game, g.x, g.z, (dx / dd) * step, (dz / dd) * step, 0.27, 0.07);
  g.x = res.x; g.z = res.z;
  const ty = Math.atan2(dx, dz); let dy = ((ty - g.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI; g.yaw += dy * Math.min(1, 0.2 + step * 4);
}
function startChase(g, msg) {
  g.mode = 'chase'; g.lostTimer = 0; g.chaseTime = 0; g.stuck = 0;
  audio.stinger(); audio.whisper(1.1, 0.2); audio.childGiggle(0.1);
  $('danger-vignette').classList.add('hot');
  if (msg) toast(msg, 3000);
  state.fear = Math.max(state.fear, 0.85);
}
function giveUpGhost(g) {
  g.mode = 'hidden'; g.g.root.visible = false; g.lostTimer = 0; g.chaseTime = 0;
  $('danger-vignette').classList.remove('hot');
  if (g.id === 'mirror') state.local.mirrorStage = 3;
  audio.whisper(1.6, 0.14);
}

function catchPlayer(ghostId) {
  $('danger-vignette').classList.remove('hot');
  state.scare = { ghostId, t: 0, dur: 1.75 };
  setMode('jumpscare');
  audio.scream(); audio.groan(0.24, 1.4);
  $('scare-flash').classList.remove('go'); void $('scare-flash').offsetWidth; $('scare-flash').classList.add('go');
  const lines = { mirror: '“같이 놀자… 형…”', librarian: '“정숙하세요.”', pianist: '“형… 들려.”' };
  $('scare-text').textContent = lines[ghostId] || '“형…”';
}
function endScare() {
  state.scare = null; $('scare-text').textContent = '';
  respawnAtCheckpoint();
}
async function respawnAtCheckpoint() {
  fadeTo(1, 120);
  const r = await sendAction({ type: 'respawn' });
  if (r.ok && r.data && r.data.state) {
    state.game = normalizeState(r.data.state);
    state.player.x = state.game.position.x; state.player.z = state.game.position.z; state.player.yaw = state.game.position.yaw;
    state.player.pitch = 0; state.player.stamina = 100; state.player.hidden = null;
    $('hidden-overlay').classList.remove('on'); document.body.classList.remove('hiding');
  }
  resetAllGhosts();
  state.local.mirrorStage = 2; state.local.p1Selected = null;
  state.fear = 0.25;
  fadeTo(0, 600); setMode('play'); updateHud(); lastTime = performance.now();
  toast('정신을 잃었다… 마지막 체크포인트에서 눈을 떴다.', 3200);
  updateHud();
}

// ============================================================ player update
function updatePlayer(dt) {
  const p = state.player, st = state.game;
  if (p.hidden) { camera.position.set(p.x, 1.42, p.z); camera.rotation.set(0, p.yaw, 0); p.moving = 0; p.sprinting = false; return; }
  let ix = 0, iz = 0;
  if (input.keys.has('KeyW') || input.keys.has('ArrowUp')) iz -= 1;
  if (input.keys.has('KeyS') || input.keys.has('ArrowDown')) iz += 1;
  if (input.keys.has('KeyA') || input.keys.has('ArrowLeft')) ix -= 1;
  if (input.keys.has('KeyD') || input.keys.has('ArrowRight')) ix += 1;
  if (input.joy.active) { ix += input.joy.x; iz += input.joy.y; }
  const mag = Math.hypot(ix, iz);
  if (mag > 1) { ix /= mag; iz /= mag; }
  const moving = mag > 0.08;
  const wantSprint = (input.keys.has('ShiftLeft') || input.keys.has('ShiftRight') || input.sprintHeld) && moving;
  let sprinting = false;
  if (wantSprint && p.stamina > 4) { sprinting = true; p.stamina = Math.max(0, p.stamina - dt * 18); }
  else p.stamina = Math.min(100, p.stamina + dt * (moving ? 7 : 14));
  $('stamina-fill').style.width = `${p.stamina}%`;
  const speed = sprinting ? SPEEDS.sprint : SPEEDS.walk;
  // v2.1.2 — 아날로그 조이스틱은 기울인 만큼만 반영(살살 걷기 moving < 0.45 → 피아노 치는 아이가 발소리를 못 들음)
  p.sprinting = sprinting; p.moving = moving ? (sprinting ? 1 : 0.5 * Math.min(1, mag)) : 0;
  if (moving) {
    const sin = Math.sin(p.yaw), cos = Math.cos(p.yaw);
    const wx = ix * cos + iz * sin, wz = -ix * sin + iz * cos;
    const len = Math.hypot(wx, wz) || 1;
    const res = moveWithCollision(st, p.x, p.z, (wx / len) * speed * dt * Math.min(1, mag), (wz / len) * speed * dt * Math.min(1, mag));
    p.x = res.x; p.z = res.z;
    p.stepDist += Math.hypot(wx, wz) * speed * dt * Math.min(1, mag);
    const stepLen = sprinting ? 0.76 : 0.7;
    if (p.stepDist > stepLen) { p.stepDist = 0; audio.footstep(sprinting); }
    p.bob += dt * (sprinting ? 12.5 : 8.5); p.bobAmt = Math.min(1, (p.bobAmt || 0) + dt * 6);
  } else p.bobAmt = Math.max(0, (p.bobAmt || 0) - dt * 6);
  const bobY = Math.sin(p.bob) * 0.035 * (p.bobAmt || 0);
  camera.position.set(p.x, 1.62 + bobY, p.z);
  camera.rotation.set(p.pitch + Math.cos(p.bob * 2) * 0.006 * (p.bobAmt || 0), p.yaw, 0);
}

function updateFlashlight(dt, t) {
  const f = scene.userData.flashlight, sl = scene.userData.scareLight;
  const hasRecorder = state.game.clues.includes('recorder');
  const closeUp = state.mode === 'jumpscare' || state.mode === 'finale';
  const on = state.flashlight && !state.player.hidden && state.mode === 'play';
  const base = hasRecorder ? 125 : 95;
  const flick = 0.9 + Math.sin(t * 41) * 0.05 + (Math.random() < 0.02 ? -0.5 : 0) - state.fear * 0.18;
  let nearFactor = 1;
  if (state.mode === 'play') {
    let md = 99;
    for (const id in state.ghosts) { const g = state.ghosts[id]; if (g.mode === 'chase') md = Math.min(md, Math.hypot(g.x - state.player.x, g.z - state.player.z)); }
    if (md < 3.2) nearFactor = Math.max(0.07, Math.pow(md / 3.2, 1.7));
  }
  const spotI = state.mode === 'jumpscare' ? 2.0 : (state.mode === 'finale' ? 0.4 : (on ? base * flick * nearFactor : 0));
  f.spot.intensity = Math.max(0, spotI);
  // v2.1.0: flashlight flicker window right before a face lunges out of the dark
  if (state.local.flicker && on) { const r = Math.random(); f.spot.intensity *= (r < 0.5 ? 0.05 + Math.random() * 0.1 : 0.25 + Math.random() * 0.55); f.fill.intensity *= 0.4; }
  f.spot.distance = closeUp ? 10 : (hasRecorder ? 32 : 27);
  f.spot.color.setHex(closeUp ? 0xcfe2ea : (hasRecorder ? 0x9fe2ff : 0x86ccff));
  f.fill.intensity = state.mode === 'jumpscare' ? 0.5 : (state.mode === 'finale' ? 0.4 : (on ? 4.5 : 0.4));
  sl.intensity = state.mode === 'jumpscare' ? 4.5 : 0;
  sl.visible = sl.intensity > 0;
  scene.userData.titleLight.visible = state.mode === 'title';
  if (state.mode !== 'title') scene.userData.titleLight.intensity = 0;
  school.beamMesh.visible = on && !closeUp;
  if (school.beamMesh.visible) school.beamMesh.material.opacity = 0.05 + 0.03 * flick + (hasRecorder ? 0.02 : 0);
}

// ============================================================ cutscene cues
function runCues(cues, p) {
  if (!cues) return;
  for (let i = 0; i < cues.length; i++) {
    if (i > state.lastCueIdx && p >= cues[i].p) {
      state.lastCueIdx = i;
      const name = cues[i].name;
      if (name === 'giggle') { audio.childGiggle(0.12); audio.whisper(1.4, 0.12); }
      else if (name === 'slam') { audio.doorSlam(0.7); }
      else if (name === 'whisper') { audio.childWhisper(); }
      else if (name === 'dark') { audio.stopAmbient(); audio.groan(0.16, 2.0); }
      else if (name === 'thunder') { audio.thunder(0.1); $('cut-flash').style.transition = 'none'; $('cut-flash').style.background = '#dfe9ff'; $('cut-flash').style.opacity = '0.85'; setTimeout(() => { $('cut-flash').style.transition = 'opacity 0.55s'; $('cut-flash').style.opacity = '0'; setTimeout(() => { $('cut-flash').style.background = ''; }, 600); }, 110); }
      else if (name === 'creak') { if (audio.gateCreak) audio.gateCreak(); else audio.doorCreak(); }
      else if (name === 'heartbeat') { audio.heartbeatBeat(1); }
      else if (name === 'tick') { audio.tone({ type: 'square', f0: 1400, f1: 1100, dur: 0.03, vol: 0.04 }); }
      else if (name === 'lightback') { audio.startAmbient(); audio.lightsOut(); }
      else if (name === 'twist') { audio.groan(0.24, 2.2); audio.childGiggle(0.14); }
      else if (name === 'rush') { audio.stinger(); audio.multiFootsteps(5, 0.18, 0.3); }
      else if (name === 'jumpscare') { audio.jumpscare(); $('cut-flash').style.transition = 'none'; $('cut-flash').style.opacity = '0.8'; setTimeout(() => { $('cut-flash').style.transition = 'opacity 0.8s'; $('cut-flash').style.opacity = '0'; }, 90); }
      else if (name === 'flashback') { audio.paperFlip(); audio.tone({ type: 'sine', f0: 520, f1: 440, dur: 1.2, vol: 0.06, toDelay: true }); }
      else if (name === 'sadwhisper') { audio.childWhisper(); audio.groan(0.08, 2.4); }
      else if (name === 'fade') { audio.doorSlam(0.16); }
      else if (name === 'morning') { audio.stopAmbient(); audio.pianoNote(12, 0.12, 2.4); audio.pianoNote(16, 0.1, 2.4, 0.3); }
      else if (name === 'endreveal') { audio.childWhisper(); audio.musicBox(0.12); }
    }
  }
}

// ============================================================ main loop
function frame(now) {
  rafId = requestAnimationFrame(frame);
  const rawDt = Math.max(0.001, (now - lastTime) / 1000);
  lastTime = now;
  const dt = Math.min(0.25, rawDt);
  const t = now / 1000;

  if (state.mode === 'title') {
    titleCamT += dt;
    const a = Math.sin(titleCamT * 0.11) * 0.5;
    camera.position.set(1.55 + Math.sin(a) * 0.5, 1.56 + Math.sin(titleCamT * 0.27) * 0.04, 6.55);
    camera.rotation.set(-0.075, 0.30 + a * 0.36, 0);
    state.flashlight = true;
    scene.userData.titleLight.intensity = 120 + Math.sin(titleCamT * 3) * 10;
    updateFlashlight(dt, t); school.update(dt, t, camera.position); school.updateDoors(dt);
    renderer.render(scene, camera);
    return;
  }

  if (state.mode === 'opening' || state.mode === 'ending') {
    const c = state.cutscene;
    if (c) {
      c.t += Math.min(0.5, rawDt);
      const p = Math.min(1, c.t / c.dur);
      const sc = c.type === 'opening' ? opening : ending;
      sc.update(p, dt, c.t);
      runCues(sc.cues, p);
      state._fc = (state._fc || 0) + 1;
      if (!FAST || state._fc % 10 === 0 || c.t >= c.dur) renderer.render(sc.scene, sc.camera);
      const active = sc.subtitles.find((s) => p >= s.t0 && p < s.t1);
      setSubtitle(active ? active.text : '', active ? active.who : null);
      const chap = $('cut-chapter');
      if (c.type === 'opening' && p > 0.89) { chap.textContent = active ? active.text : 'CH.1 아무도 없는 학교'; chap.classList.add('show'); } else if (c.type === 'ending' && p > 0.985) { chap.textContent = 'THE END'; chap.classList.add('show'); } else chap.classList.remove('show');
      if (p >= 1) {
        if (c.type === 'opening') { state.cutscene = null; afterOpening(); }
        else { state.cutscene = null; finishEnding(); }
      }
    }
    return;
  }

  if (state.mode === 'jumpscare') {
    const sc = state.scare;
    if (sc) {
      sc.t += Math.min(0.3, rawDt);
      const g = state.ghosts[sc.ghostId];
      const dx = state.player.x - g.x, dz = state.player.z - g.z, d = Math.hypot(dx, dz) || 1;
      g.g.root.rotation.y = Math.atan2(dx, dz); g.g.root.position.set(g.x, 0, g.z);
      g.g.setJaw(0.85 + Math.sin(sc.t * 30) * 0.1); g.g.headPivot.rotation.z = 0.14 + Math.sin(sc.t * 24) * 0.08;
      g.g.update(dt, t, { phase: sc.t * 2 });
      const hy = g.g.height - 0.12;
      const jit = 0.05;
      camera.position.set(g.x + (dx / d) * 0.52 + (Math.random() - 0.5) * jit, hy + 0.02 + (Math.random() - 0.5) * jit, g.z + (dz / d) * 0.52);
      camera.lookAt(g.x, hy + (Math.random() - 0.5) * jit, g.z);
      camera.rotation.z += Math.sin(sc.t * 46) * 0.05;
      state.flashlight = true;
      updateFlashlight(dt, t); school.update(dt, t, camera.position);
      renderer.render(scene, camera);
      if (sc.t >= sc.dur) endScare();
    } else endScare();
    return;
  }

  if (state.mode === 'finale') {
    updateFinale(dt, t);
    return;
  }

  if (state.mode === 'play') {
    if (state.cheapScare) { updateCheapScare(Math.min(0.25, rawDt)); return; }
    state.game.playSeconds += Math.min(0.5, rawDt);
    updatePlayer(dt);
    updateFlashlight(dt, t);
    updateGhosts(dt, t);
    if (state.mode !== 'play') return;
    updateDirector(dt, t, now);
    if (state.cheapScare) return;
    school.update(dt, t, camera.position);
    school.updateDoors(dt);

    // dialogue timer
    if (state.dialogueT > 0) { state.dialogueT -= dt; if (state.dialogueT <= 0) $('dialogue').classList.add('hidden'); }

    // zone detection
    const zNow = zoneAt(state.player.x, state.player.z);
    if (zNow) { state.game.zone = zNow; onEnterZone(zNow); }

    // 3F stairs eeriness: each time the player turns back, another shadow appears
    if (zNow === 'stair3' && !state.player.hidden) {
      const dyaw = Math.abs(((state.player.yaw - state.local.stairYawStart + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      if (dyaw > 1.4 && state.local.stairStage < 5) {
        state.local.stairStage++;
        state.local.stairYawStart = state.player.yaw;
        school.setStairShadows(state.local.stairStage);
        audio.multiFootsteps(2 + state.local.stairStage, 0.26, 0.2 + state.local.stairStage * 0.03);
        audio.whisper(1.2, 0.1 + state.local.stairStage * 0.03);
        state.fear = Math.max(state.fear, 0.35 + state.local.stairStage * 0.08);
        if (state.local.stairStage === 3) dialogue('뒤를 돌아보니 아무도 없다. 그런데 계단 아래 그림자가… 하나 더 늘었다.', '형', 3400);
        if (state.local.stairStage === 5) { audio.childGiggle(0.1); }
        if (state.local.stairStage >= 2 && !state.director.turnScareDone) { state.director.turnScareDone = true; const tjs = scareFor('turn', 'stair3'); if (tjs) scheduleJumpScare(tjs, 140); }
      }
      state.local.stairYawStart += ((state.player.yaw - state.local.stairYawStart + Math.PI * 3) % (Math.PI * 2) - Math.PI) * Math.min(1, dt * 0.5);
    }

    // fear & mental
    let near = 0, chasing = false;
    for (const id in state.ghosts) {
      const g = state.ghosts[id]; if (g.mode === 'hidden' || g.mode === 'idle' || id === 'teacher') continue;
      const d = ghostDist(g);
      if (g.mode === 'chase') { chasing = true; near = Math.max(near, 1); }
      else if (g.mode === 'search') near = Math.max(near, 0.6);
      else if (d < 9) near = Math.max(near, (9 - d) / 9 * 0.7);
    }
    const darkBonus = ['basement', 'stair3'].includes(zNow) ? 0.3 : 0.1;
    const targetFear = Math.max(chasing ? 1 : 0, near, darkBonus);
    state.fear += (targetFear - state.fear) * Math.min(1, dt * 1.5);
    $('danger-vignette').style.opacity = String(0.12 + state.fear * 0.75);
    $('fear-distort').classList.toggle('on', state.fear > 0.62);
    if (chasing) state.game.mental = Math.max(5, state.game.mental - 1.4 * dt);
    else if (state.fear > 0.5) state.game.mental = Math.max(10, state.game.mental - 0.25 * dt);
    audio.update(dt, state.fear, true);

    // HUD sync (light)
    $('mental-fill').style.width = `${Math.max(0, state.game.mental)}%`;
    $('mental-fill').classList.toggle('low', state.game.mental < 35);

    // periodic server sync
    state.syncTimer -= dt;
    if (state.syncTimer <= 0) {
      state.syncTimer = 4.5;
      sendAction({ type: 'sync' }).then((r) => { if (r.ok && r.data && r.data.state) { state.game.seq = r.data.state.seq; state.game.mental = r.data.state.mental; } });
    }
    refreshMarkers();
    state._fc = (state._fc || 0) + 1;
    if (!FAST || state._forceRender) { renderer.render(scene, camera); state._forceRender = false; }
    state.frameNo = (state.frameNo || 0) + 1;
  }
}

// ============================================================ QA / debug views
function setupDebugView() {
  if (!DEBUG_VIEW) return false;
  window.__horror = { debugView: DEBUG_VIEW };
  window.__getSchool = () => school;
  window.__dbg = () => ({ mode: state.mode, flashlight: state.flashlight, hidden: state.player.hidden, spot: scene.userData.flashlight.spot.intensity, fill: scene.userData.flashlight.fill.intensity, dist: scene.userData.flashlight.spot.distance, cam: camera.position.toArray(), rot: [camera.rotation.x, camera.rotation.y, camera.rotation.z], target: scene.userData.flashlight.target.position.toArray(), children: camera.children.length });
  document.querySelectorAll('.screen, .overlay, #hud').forEach((e) => e.classList.add('hidden'));
  $('loading').classList.add('hidden');
  const type = params.get('type'), zone = params.get('zone');
  if (DEBUG_VIEW === 'ghost') {
    const g = createGhost(type || 'mirror');
    const s = new THREE.Scene(); s.background = new THREE.Color(0x03060a); s.fog = new THREE.FogExp2(0x04080e, 0.06);
    const cam = new THREE.PerspectiveCamera(36, window.innerWidth / window.innerHeight, 0.02, 20);
    s.add(g.root); g.root.visible = true; g.root.position.set(0, 0, 0); g.root.rotation.y = 0; window.__g = g;
    g.setJaw(type === 'librarian' || type === 'tube' || type === 'mirror' ? 0.55 : type === 'child' ? 0.08 : 0.12);
    const key = new THREE.SpotLight(0xe8e4d8, 30, 12, 0.66, 0.7, 1.4); key.position.set(-0.8, g.headY + 0.3, 1.9); key.target.position.set(0, g.headY, 0); s.add(key); s.add(key.target);
    const rim = new THREE.SpotLight(0x3f9cff, 44, 12, 0.8, 0.6, 1.4); rim.position.set(1.0, g.headY + 0.5, -1.1); rim.target.position.set(0, g.headY, 0); s.add(rim); s.add(rim.target);
    const rim2 = new THREE.PointLight(0x2f6fb8, 1.8, 6, 2); rim2.position.set(-1.0, g.headY - 0.4, 0.8); s.add(rim2);
    const dist = type === 'child' || type === 'mirror' || type === 'underbed' ? 0.52 : 0.7;
    g.root.rotation.y = 0.16;
    let t0 = performance.now();
    const loop = (now) => {
      const d = Math.min(0.05, (now - t0) / 1000); t0 = now; const t = now / 1000;
      cam.position.set(Math.sin(t * 0.2) * 0.07, g.headY + Math.sin(t * 0.35) * 0.02, dist * 1.42);
      cam.lookAt(0, g.headY, 0.02);
      g.update(d, t, { phase: 0 });
      renderer.render(s, cam);
      requestAnimationFrame(loop);
    };
    $('view-label').textContent = `${GHOST_INFO[type || 'mirror'].name} — ${GHOST_INFO[type || 'mirror'].desc}`;
    $('view-label').classList.remove('hidden');
    requestAnimationFrame(loop);
    return true;
  }
  if (DEBUG_VIEW === 'room') {
    const views = {
      lobby: { pos: [1.6, 1.65, 6.9], look: [-1.6, 1.2, 3.4] }, corridor: { pos: [5.5, 1.65, 0.5], look: [-6.0, 1.3, -1.2] },
      classroom: { pos: [-16.0, 1.65, -3.4], look: [-16.15, 1.15, -10.2] }, office: { pos: [-7.0, 1.65, -3.0], look: [-7.0, 1.15, -9.2] },
      infirmary: { pos: [2.0, 1.65, -3.0], look: [3.4, 1.05, -8.4] }, bathroom: { pos: [10.0, 1.65, 2.9], look: [7.5, 1.3, 5.2] },
      corridor2: { pos: [66.0, 1.65, 0.6], look: [85.0, 1.3, -1.0] }, science: { pos: [72.0, 1.65, -3.0], look: [70.5, 1.15, -8.8] },
      library: { pos: [87.5, 1.65, -3.0], look: [86.0, 1.05, -8.6] }, stair3: { pos: [152.0, 1.65, 0.2], look: [144.0, 1.2, -0.6] },
      music: { pos: [153.5, 1.65, -3.0], look: [156.5, 1.0, -8.0] }, broadcast: { pos: [167.0, 1.65, -3.0], look: [168.2, 1.1, -9.0] },
      basement: { pos: [232.0, 1.65, 1.6], look: [236.0, 1.3, 6.8] }, basement2: { pos: [241.2, 1.65, -0.6], look: [248.5, 1.1, -4.2] }, basement3: { pos: [233.0, 1.65, 4.0], look: [238.5, 1.5, 6.85] }
    };
    const v = views[zone || 'classroom'] || views.classroom;
    camera.position.set(...v.pos); camera.lookAt(...v.look);
    state.flashlight = true;
    for (const id in state.ghosts) setGhostHidden(state.ghosts[id]);
    if (params.get('ghost')) { const gid = params.get('ghost'); const g = state.ghosts[gid]; if (g) { g.g.root.visible = true; g.mode = 'idle'; g.g.setJaw(0.55); } }
    let t0 = performance.now();
    const loop = (now) => {
      const d = Math.min(0.05, (now - t0) / 1000); t0 = now; const t = now / 1000;
      state.mode = 'play'; state.flashlight = true; updateFlashlight(d, t);
      renderer.toneMappingExposure = 1.5;
      school.update(d, t, camera.position);
      renderer.render(scene, camera);
      requestAnimationFrame(loop);
    };
    $('view-label').textContent = `구역: ${zone || 'classroom'}`; $('view-label').classList.remove('hidden');
    requestAnimationFrame(loop);
    return true;
  }
  if (DEBUG_VIEW === 'cutscene') {
    const which = params.get('which') || 'opening'; const p = Number(params.get('p') || 0.3);
    const sc = which === 'ending' ? ending : opening;
    sc.update(p, 0.016, 1.5); renderer.render(sc.scene, sc.camera);
    window.__cut = sc;
    window.__cutTick = (np) => { sc.update(np === undefined ? p : np, 0.016, performance.now() / 1000); renderer.render(sc.scene, sc.camera); return { frame: renderer.info.render.frame, calls: renderer.info.render.calls }; };
    return true;
  }
  return false;
}

// ============================================================ bindings
function bindUI() {
  $('btn-start').addEventListener('click', () => { audio.resume(); startNewGame(false); });
  $('btn-resume').addEventListener('click', () => { audio.resume(); resumeGame(); });
  $('btn-title-mute').addEventListener('click', () => { audio.resume(); toggleMuteUi(); });
  $('btn-mute').addEventListener('click', toggleMuteUi);
  $('btn-archive').addEventListener('click', openArchive);
  $('archive-close').addEventListener('click', closeArchive);
  $('modal-archive').addEventListener('click', (e) => { if (e.target === $('modal-archive')) closeArchive(); });
  $('keypad-close').addEventListener('click', closeKeypad);
  $('modal-keypad').addEventListener('click', (e) => { if (e.target === $('modal-keypad')) closeKeypad(); });
  $('btn-unhide').addEventListener('click', (e) => { e.stopPropagation(); exitHide(); });
  $('hidden-overlay').addEventListener('click', () => { if (state.player.hidden) exitHide(); });
  $('btn-flash').addEventListener('click', () => { if (state.mode === 'play') { state.flashlight = !state.flashlight; audio.tone({ type: 'square', f0: 1200, f1: 900, dur: 0.05, vol: 0.06 }); updateFlashButton(); } });
  $('btn-sprint').addEventListener('pointerdown', (e) => { e.preventDefault(); input.sprintHeld = true; $('btn-sprint').classList.add('active'); });
  const endSprint = () => { input.sprintHeld = false; $('btn-sprint').classList.remove('active'); };
  $('btn-sprint').addEventListener('pointerup', endSprint); $('btn-sprint').addEventListener('pointercancel', endSprint); $('btn-sprint').addEventListener('pointerleave', endSprint);
  $('cut-skip').addEventListener('click', () => { const c = state.cutscene; if (c) c.t = c.dur; });
  $('btn-again').addEventListener('click', () => { $('screen-ending').classList.add('hidden'); startNewGame(false); });
  $('btn-ending-title').addEventListener('click', goTitle);

  // first gesture resumes AudioContext (browser autoplay policy)
  const wake = () => { audio.resume(); };
  window.addEventListener('pointerdown', wake, { passive: true });
  window.addEventListener('keydown', wake, { passive: true });

  document.addEventListener('keydown', (e) => {
    if (['Tab', 'Space'].includes(e.code) && state.mode === 'play') e.preventDefault();
    if (e.repeat) return;
    input.keys.add(e.code);
    if (e.code === 'KeyE') tryFocusInteract(true);
    if (e.code === 'KeyF') { if (state.mode === 'play') { state.flashlight = !state.flashlight; updateFlashButton(); } }
    if (e.code === 'KeyM') toggleMuteUi();
    if (e.code === 'KeyC') { if (state.archiveOpen) closeArchive(); else openArchive(); }
    if (e.code === 'Escape') { if (state.keypad) closeKeypad(); if (state.archiveOpen) closeArchive(); }
  });
  document.addEventListener('keyup', (e) => {
    input.keys.delete(e.code);
    if (e.code === 'KeyE' && state.hold && !state.hold.done) cancelHold();
  });

  // mouse look with pointer lock + desktop click/hold interaction
  const canvas = $('game-canvas');
  canvas.addEventListener('click', () => {
    if (state.mode === 'play' && !isTouch() && document.pointerLockElement !== canvas) canvas.requestPointerLock && canvas.requestPointerLock();
  });
  document.addEventListener('mousemove', (e) => {
    if (document.pointerLockElement === canvas && state.mode === 'play' && !state.player.hidden && !state.archiveOpen && !state.keypad) {
      state.player.yaw -= e.movementX * 0.0022;
      state.player.pitch = Math.max(-1.1, Math.min(1.1, state.player.pitch - e.movementY * 0.0022));
    }
  });
  canvas.addEventListener('mousedown', (e) => {
    if (state.mode !== 'play' || isTouch() || state.cheapScare) return;
    if (document.pointerLockElement === canvas) {
      const c = raycastCenterInteract() || focusedMarker()?.cand;
      if (c) { if (c.hold) beginHold(c.key); else void activateCandidate(c); }
    }
  });
  canvas.addEventListener('mouseup', () => { if (state.hold && !state.hold.done) cancelHold(); });

  // touch / screen look zone: drag = look, short tap = direct tap interaction
  const lookZone = $('look-zone');
  lookZone.addEventListener('pointerdown', (e) => {
    if (state.mode !== 'play' || state.archiveOpen || state.keypad || state.cheapScare) return;
    if (state.player.hidden) return;
    input.look.active = true; input.look.id = e.pointerId; input.look.lastX = e.clientX; input.look.lastY = e.clientY;
    input.look.startX = e.clientX; input.look.startY = e.clientY; input.look.moved = 0; input.look.downT = performance.now();
    // v2.1.0 — direct 3D object touch: raycast the mesh under the finger/pointer. Holding a 3D locker/stall/shelf also starts the 0.5s gauge.
    input.look.hitKey = null;
    const hit3d = raycastInteractAt(e.clientX, e.clientY);
    if (hit3d) { input.look.hitKey = hit3d.key; if (hit3d.hold) beginHold(hit3d.key); }
    try { lookZone.setPointerCapture(e.pointerId); } catch (_) {}
    e.preventDefault();
  });
  lookZone.addEventListener('pointermove', (e) => {
    if (!input.look.active || e.pointerId !== input.look.id) return;
    const dx = e.clientX - input.look.lastX, dy = e.clientY - input.look.lastY;
    input.look.lastX = e.clientX; input.look.lastY = e.clientY;
    if (state.player.hidden) return;
    input.look.moved = Math.max(input.look.moved, Math.hypot(e.clientX - input.look.startX, e.clientY - input.look.startY));
    if (input.look.moved > 10) {
      if (input.look.hitKey) { if (state.hold) cancelHold(); input.look.hitKey = null; }
      state.player.yaw -= dx * 0.0052;
      state.player.pitch = Math.max(-1.1, Math.min(1.1, state.player.pitch - dy * 0.0045));
    }
  });
  const endLook = (e) => {
    if (e.pointerId !== input.look.id) return;
    const wasTap = input.look.moved < 10 && (performance.now() - input.look.downT) < 420;
    const hitKey = input.look.hitKey;
    input.look.active = false; input.look.id = null; input.look.hitKey = null;
    if (state.mode !== 'play' || state.player.hidden || state.cheapScare) { if (state.hold) cancelHold(); return; }
    if (hitKey && state.hold && state.hold.key === hitKey) {
      // released before the 0.5s hold finished
      cancelHold();
      if (wasTap && hitKey.startsWith('hide:')) toast('사물함·칸막이·책장은 0.5초 동안 꾹 눌러야 숨는다.', 2200);
      if (wasTap) return;
    }
    if (wasTap) {
      const m = findMarkerAt(e.clientX, e.clientY, 56);
      if (m) {
        if (m.cand.hold) { toast('사물함·칸막이는 0.5초 동안 꾹 눌러야 들어간다.', 2200); }
        else { void activateCandidate(m.cand); }
        return;
      }
      // direct 3D mesh tap/click via THREE.Raycaster (same candidate gating: range, prerequisite, server authority)
      const c = raycastInteractAt(e.clientX, e.clientY);
      if (c) {
        if (c.hold) toast('사물함·칸막이·책장은 0.5초 동안 꾹 눌러야 숨는다.', 2200);
        else void activateCandidate(c);
      } else if (hitKey) {
        const hm = state.markers.get(hitKey);
        if (hm) { if (hm.cand.hold) toast('사물함·칸막이·책장은 0.5초 동안 꾹 눌러야 숨는다.', 2200); else void activateCandidate(hm.cand); }
      }
    }
  };
  lookZone.addEventListener('pointerup', endLook);
  lookZone.addEventListener('pointercancel', (e) => { if (e.pointerId === input.look.id) { input.look.active = false; input.look.id = null; } });

  // joystick
  const joyZone = $('joy-zone'), joyBase = $('joy-base'), joyKnob = $('joy-knob');
  const setKnob = (dx, dy) => { joyKnob.style.transform = `translate(${dx}px, ${dy}px)`; };
  joyZone.addEventListener('pointerdown', (e) => {
    if (state.mode !== 'play') return;
    input.joy.active = true; input.joy.id = e.pointerId;
    const r = joyZone.getBoundingClientRect();
    joyBase.style.left = `${e.clientX - r.left}px`; joyBase.style.top = `${e.clientY - r.top}px`;
    joyBase.classList.add('active');
    try { joyZone.setPointerCapture(e.pointerId); } catch (_) {}
    e.preventDefault();
  });
  joyZone.addEventListener('pointermove', (e) => {
    if (!input.joy.active || e.pointerId !== input.joy.id) return;
    const r = joyZone.getBoundingClientRect();
    const cx = r.left + parseFloat(joyBase.style.left || '0'), cy = r.top + parseFloat(joyBase.style.top || '0');
    let dx = e.clientX - cx, dy = e.clientY - cy;
    const max = 46; const len = Math.hypot(dx, dy);
    if (len > max) { dx = dx / len * max; dy = dy / len * max; }
    setKnob(dx, dy); input.joy.x = dx / max; input.joy.y = dy / max;
  });
  const endJoy = (e) => { if (e.pointerId !== input.joy.id) return; input.joy.active = false; input.joy.id = null; input.joy.x = 0; input.joy.y = 0; setKnob(0, 0); joyBase.classList.remove('active'); };
  joyZone.addEventListener('pointerup', endJoy); joyZone.addEventListener('pointercancel', endJoy);
}
function focusedMarker() {
  if (state.focused && state.markers.has(state.focused)) return state.markers.get(state.focused);
  const cx = window.innerWidth / 2, cy = window.innerHeight / 2;
  let best = null, bd = 110;
  for (const m of state.markers.values()) { const d = Math.hypot(m.x - cx, m.y - cy); if (d < bd) { bd = d; best = m; } }
  return best;
}
function tryFocusInteract(isKeyDown) {
  if (state.mode !== 'play' || state.cheapScare) return;
  if (state.player.hidden) { exitHide(); return; }
  let c = raycastCenterInteract();
  if (!c) { const m = focusedMarker(); c = m ? m.cand : null; }
  if (!c) return;
  if (c.hold) { if (isKeyDown) beginHold(c.key); }
  else void activateCandidate(c);
}
function isTouch() { return 'ontouchstart' in window || navigator.maxTouchPoints > 0; }
function toggleMuteUi() {
  const m = audio.toggleMute();
  $('btn-mute').classList.toggle('muted', m);
  $('btn-title-mute-label').textContent = m ? '소리 켜기' : '소리 끄기';
  $('btn-title-mute').querySelector('.ico').innerHTML = icon(m ? 'mute' : 'sound', 20);
}
function updateFlashButton() { $('btn-flash').classList.toggle('active', state.flashlight); }

// ============================================================ boot
async function boot() {
  initRenderer();
  audio = new HorrorAudio();
  initMainScene();
  opening = createOpeningScene(); ending = createEndingScene();
  opening.camera.aspect = window.innerWidth / window.innerHeight; opening.camera.updateProjectionMatrix();
  ending.camera.aspect = window.innerWidth / window.innerHeight; ending.camera.updateProjectionMatrix();
  fillIcons();
  if (opening.scene && !opening.scene.userData.titleOnly) { /* ok */ }
  opening.camera.aspect = window.innerWidth / window.innerHeight; opening.camera.updateProjectionMatrix();
  // give canvas a gentle title backdrop from the school lobby (reuses main scene)
  bindUI(); updateFlashButton(); updateHud(); show($('hud'), false); show($('screen-title'), false);
  $('loading').classList.add('hidden');

  if (setupDebugView()) { lastTime = performance.now(); return; }

  window.__horror = {
    state, get mode() { return state.mode; },
    get scene() { return scene; }, get camera() { return camera; }, get renderer() { return renderer; },
    school, ghosts: () => state.ghosts, input,
    startNewGame, skipCutscene: () => { if (state.cutscene) state.cutscene.t = state.cutscene.dur; },
    finishCutsceneNow() { if (state.cutscene) state.cutscene.t = state.cutscene.dur; },
    teleport(x, z, yaw) {
      const st = state.game;
      if (!isWalkable(x, z, st)) return { ok: false, reason: 'not walkable' };
      state.player.x = x; state.player.z = z;
      if (Number.isFinite(yaw)) state.player.yaw = yaw;
      st.position.x = x; st.position.z = z; st.position.yaw = state.player.yaw;
      const zn = zoneAt(x, z); if (zn) { st.zone = zn; onEnterZone(zn); }
      return { ok: true };
    },
    lookAt(x, z, y = null) {
      const px = state.player.x, pz = state.player.z;
      state.player.yaw = Math.atan2(-(x - px), -(z - pz));
      if (Number.isFinite(y)) { const d = Math.hypot(x - px, z - pz) || 0.01; state.player.pitch = Math.max(-1.15, Math.min(1.15, Math.atan2(y - 1.62, d))); } else state.player.pitch = 0;
    },
    getTarget: () => focusedMarker()?.cand || null,
    getMarkers: () => [...state.markers.values()].map((m) => ({ key: m.cand.key, kind: m.cand.kind, id: m.cand.id, label: m.cand.label, hint: m.cand.hint, enabled: m.cand.enabled, hold: m.cand.hold, x: m.x, y: m.y, rect: (() => { const r = m.el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; })() })),
    activateKey(key) { const m = state.markers.get(key); if (m) return activateCandidate(m.cand); },
    beginHoldKey(key) { beginHold(key); }, cancelHold,
    setGhostMode(id, mode) { const g = state.ghosts[id]; if (!g) return; if (mode === 'hidden') setGhostHidden(g); else { g.mode = mode; g.g.root.visible = true; } },
    moveGhost(id, x, z, yaw) { const g = state.ghosts[id]; if (!g) return; g.x = x; g.z = z; if (Number.isFinite(yaw)) g.yaw = yaw; g.g.root.position.set(x, 0, z); g.g.root.rotation.y = g.yaw; },
    interact: tryFocusInteract,
    raycastAt: (x, y) => { const c = raycastInteractAt(x, y); return c ? { key: c.key, kind: c.kind, id: c.id, label: c.label, hold: c.hold, enabled: c.enabled } : null; },
    raycastCenter: () => { const c = raycastCenterInteract(); return c ? { key: c.key, kind: c.kind, id: c.id, hold: c.hold } : null; },
    interactKeysAt: (x, y) => interactKeysAtScreen(x, y).map((e) => e.key),
    screenOfAnchor: (id) => { const v = school.anchors[id]; if (!v) return null; camera.updateMatrixWorld(); camera.matrixWorldInverse.copy(camera.matrixWorld).invert(); const p = v.clone().project(camera); return { x: (p.x * 0.5 + 0.5) * window.innerWidth, y: (-p.y * 0.5 + 0.5) * window.innerHeight, z: p.z }; },
    getScare: () => ({ active: !!state.cheapScare, type: state.cheapScare ? state.cheapScare.type : null, photo: state.cheapScare ? (state.cheapScare.photo || null) : null, p: state.cheapScare ? state.cheapScare.t / state.cheapScare.dur : 0, text: state.cheapScare ? state.cheapScare.text : '', jumpScares: state.director.jumpScares, peeks: state.director.peeks, lastGhost: state.director.lastGhost || null, mental: state.game.mental, pending: state.pendingScares.length, peekActive: !!state.peek, peekType: state.peek ? state.peek.type : null, peekPose: state.peek ? state.peek.pose : null, peekPhoto: state.peek ? state.peek.photo : null, flicker: !!state.local.flicker, mode: state.mode }),
    triggerScare: (type, opts) => triggerJumpScare(type, opts || {}),
    peekNow: (dur, pose, at) => { const ok = startPeek(performance.now(), { ...(pose ? { pose } : {}), ...(at ? { at } : {}), debug: true }); if (ok) { if (dur) state.peek.dur = dur; state.peek.auto = true; } return ok; },
    fireEventScare: (trigger, target) => { const js = scareFor(trigger, target); if (!js) return { fired: false, reason: 'no-scare' }; const key = scareKeyOf(js); const fired = scheduleJumpScare(js, 0); return { fired, key, already: !fired, jumpScares: state.director.jumpScares }; },
    scareFiredList: () => scareFiredList(),
    triggerFlicker: () => { state.local.flicker = { t: 0.25 }; },
    peekInfo: () => { const pk = state.peek; if (!pk) return null; camera.updateMatrixWorld(); camera.matrixWorldInverse.copy(camera.matrixWorld).invert(); const v = new THREE.Vector3(); pk.g.headPivot.getWorldPosition(v); const headWorld = v.toArray(); v.y = Math.max(0.2, v.y); const pr = v.clone().project(camera); return { type: pk.type, pose: pk.pose, photo: pk.photo, x: pk.x, z: pk.z, t: pk.t, dur: pk.dur, alert: pk.alert, visible: pk.g.root.visible, inScene: !!pk.g.root.parent, rootPos: pk.g.root.position.toArray(), rootRot: [pk.g.root.rotation.x, pk.g.root.rotation.y, pk.g.root.rotation.z], headWorld, headRotZ: pk.g.headPivot.rotation.z, screen: { x: (pr.x * 0.5 + 0.5) * innerWidth, y: (-pr.y * 0.5 + 0.5) * innerHeight, z: pr.z }, player: { x: state.player.x, z: state.player.z, yaw: state.player.yaw } }; },
    photoStatus: () => ghostPhotoStatus(),
    setDirectorTimer: (which, ms) => { state.director[which] = performance.now() + ms; },
    doorInfo: () => Object.fromEntries(Object.entries(school.doorObjects).map(([k, d]) => [k, { open: d.open, angle: d.angle, dir: d.dir }])),
    interactableKeysInScene: () => { const set = new Set(); school.root.traverse((o) => { const u = o.userData; if (u && u.interactKey) set.add(u.interactKey); if (u && u.interactKeys) for (const k of u.interactKeys) set.add(k); }); return [...set]; },
    resetScareCooldown: () => { state.director.cooldownUntil = 0; },
    setFlashlight(on) { state.flashlight = !!on; updateFlashButton(); },
    hud: { updateHud, toast, dialogue, openArchive, closeArchive },
    keypad: () => state.keypad,
    getPlayer: () => ({ ...state.player }),
    getFrameNo: () => state.frameNo || 0,
    getServerState: () => state.game,
    async syncNow() { const r = await sendAction({ type: 'sync' }); return { ok: r.ok, code: r.code }; },
    // QA bot: BFS path on authoritative state → walk via collision steps, syncing to the server every ≤6m.
    async botWalk(tx, tz, r = 1.6, lookX = null, lookZ = null, lookY = null) {
      if (state.mode !== 'play' || state.player.hidden) return { ok: false, reason: 'mode ' + state.mode };
      const G = 0.12;
      const st = state.game;
      const goal = (x, z) => Math.hypot(x - tx, z - tz) <= r;
      const keyOf = (ix, iz) => ix + ',' + iz;
      const sx = Math.round(state.player.x / G), sz = Math.round(state.player.z / G);
      const q = [[sx, sz]]; const parent = new Map(); parent.set(keyOf(sx, sz), null);
      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]]; let head = 0, found = null;
      while (head < q.length && head < 400000) {
        const [ix, iz] = q[head++]; const x = ix * G, z = iz * G;
        if (head > 1 && goal(x, z)) { found = [ix, iz]; break; }
        for (const [dx, dz] of dirs) {
          const nx = ix + dx, nz = iz + dz; const k = keyOf(nx, nz);
          if (parent.has(k)) continue;
          if (!isWalkable(nx * G, nz * G, st)) continue;
          parent.set(k, [ix, iz]); q.push([nx, nz]);
        }
      }
      if (!found) return { ok: false, reason: 'no path' };
      const path = []; let cur = found;
      while (cur) { path.push({ x: cur[0] * G, z: cur[1] * G }); cur = parent.get(keyOf(cur[0], cur[1])); }
      path.reverse();
      // hop along path, syncing to server every ~5.5m so MAX_SYNC_JUMP validation passes
      let lastSync = { x: state.player.x, z: state.player.z };
      const commit = async (p) => {
        state.player.x = p.x; state.player.z = p.z;
        const zn = zoneAt(p.x, p.z); if (zn) { st.zone = zn; }
        const res = await sendAction({ type: 'sync' });
        if (!res.ok) return false;
        lastSync = p; return true;
      };
      for (let i = 0; i < path.length; i++) {
        const p = path[i];
        if (i === path.length - 1 || Math.hypot(p.x - lastSync.x, p.z - lastSync.z) >= 5.5) {
          if (!(await commit(p))) return { ok: false, reason: 'sync rejected' };
        }
      }
      const end = path[path.length - 1];
      state.player.x = end.x; state.player.z = end.z;
      if (Number.isFinite(lookX)) { state.player.yaw = Math.atan2(-(lookX - end.x), -(lookZ - end.z)); state.player.pitch = Number.isFinite(lookY) ? Math.max(-1.15, Math.min(1.15, Math.atan2(lookY - 1.62, Math.hypot(lookX - end.x, lookZ - end.z) || 0.01))) : 0; }
      const zn = zoneAt(end.x, end.z); if (zn) { st.zone = zn; onEnterZone(zn); }
      return { ok: true, x: end.x, z: end.z };
    },
    ghostInfo: () => Object.fromEntries(Object.entries(state.ghosts).map(([k, g]) => [k, { mode: g.mode, x: g.x, z: g.z, visible: g.g.root.visible, tubeIdx: g.tubeIdx, lookTimer: g.lookTimer }])),
    forceSpecial: (id) => handleSpecial(id),
    anchors: () => Object.fromEntries(Object.entries(school.anchors).map(([k, v]) => [k, [v.x, v.y, v.z]])),
    getLocal: () => state.local,
    renderOnce() {
      if (state.cheapScare) { updateCheapScare(0.016); return; }
      const c = state.cutscene;
      if (c) { const sc = c.type === 'opening' ? opening : ending; sc.update(Math.min(1, c.t / c.dur), 0.016, c.t); renderer.render(sc.scene, sc.camera); }
      else { state._forceRender = true; renderer.render(scene, camera); }
    }
  };

  setMode('title');
  await refreshResumeButton();
  const hasTouch = isTouch() || window.innerWidth < 900;
  document.body.classList.toggle('touch', hasTouch);
  lastTime = performance.now();
  rafId = requestAnimationFrame(frame);
}

boot().catch((e) => {
  console.error('boot error', e);
  const l = $('loading'); if (l) { l.textContent = '초기화 오류: ' + (e && e.message ? e.message : e); l.classList.remove('hidden'); }
});
