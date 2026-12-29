// 「어둠의 학교」 — main game orchestrator (title → opening → play → scare → final → ending).
import * as THREE from '../vendor/three.module.min.js';
import {
  ZONES, ZONE_NAME, DOORS, ITEMS, ITEM_MAP, HIDE_SPOTS, PATROLS, START, FINAL_POINT, SIBLING_SPAWN,
  GAME_META, SPEEDS, PLAYER_RADIUS, INTERACT_RADIUS,
  createInitialState, normalizeState, applyAction, canPickup, canOpenDoor, allClues, isWalkable, moveWithCollision, zoneAt
} from './worldData.js';
import { buildSchool } from './school.js';
import { createGhost, GHOST_INFO } from './ghosts.js';
import { HorrorAudio } from './audio.js';
import { createOpeningScene, createEndingScene } from './cutscenes.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const FAST = params.get('fast') === '1';
const DEBUG_VIEW = params.get('view');

const GHOST_DEFS = {
  longhair: { spawn: [13.5, 0.4], yaw: -Math.PI / 2, sightMul: 1.0 },
  student: { spawn: [-16.0, -7.4], yaw: 0, sightMul: 0.95 },
  necksnap: { spawn: [4.9, -6.9], yaw: Math.PI, sightMul: 1.0 },
  shadow: { spawn: [18.5, -0.9], yaw: -Math.PI / 2, sightMul: 1.15 },
  sibling: { spawn: [SIBLING_SPAWN.x, SIBLING_SPAWN.z], yaw: 0, sightMul: 0 }
};

const FINAL_LINES = [
  { who: '동생', text: '…오빠.' },
  { who: '동생', text: '나… 오빠를 원망한 적 없어.' },
  { who: '동생', text: '그냥… 오빠가 나를 기억해 줬으면 좋겠어.' },
  { who: '동생', text: '그날, 나를 혼자 두고 가서… 무서웠어.' },
  { who: '동생', text: '이제… 나를 놓아줘.' }
];

const state = {
  mode: 'loading',
  session: null,        // {token, code}
  game: createInitialState(),
  player: { x: START.x, z: START.z, yaw: START.yaw, pitch: 0, stamina: 100, bob: 0, stepDist: 0, hidden: null },
  flashlight: true,
  fear: 0,
  cutscene: null,
  scare: null,
  final: null,
  syncTimer: 0,
  ghosts: {},
  sessionRestored: false
};

let renderer, scene, camera, school, audio, opening, ending;
let titleCamT = 0;
let lastTime = 0;
let rafId = 0;

// ============================================================ input
const input = {
  keys: new Set(),
  joy: { active: false, id: null, x: 0, y: 0 },
  sprintHeld: false,
  look: { active: false, id: null, lastX: 0, lastY: 0 }
};

// ============================================================ init
function initRenderer() {
  const canvas = $('game-canvas');
  renderer = new THREE.WebGLRenderer({ canvas, antialias: !FAST, powerPreference: 'high-performance' });
  renderer.setPixelRatio(FAST ? 0.7 : Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  // SwiftShader (headless QA) sometimes reports a spurious VALIDATE_STATUS warning for valid programs; keep full checks in normal mode
  if (FAST) renderer.debug.checkShaderErrors = false;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;
  window.addEventListener('resize', () => {
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    if (opening) { opening.camera.aspect = window.innerWidth / window.innerHeight; opening.camera.updateProjectionMatrix(); }
    if (ending) { ending.camera.aspect = window.innerWidth / window.innerHeight; ending.camera.updateProjectionMatrix(); }
    if (camera) { camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix(); }
  });
}

function initMainScene() {
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x04070c);
  scene.fog = new THREE.FogExp2(0x050a12, 0.058);
  camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.05, 70);
  camera.rotation.order = 'YXZ';
  scene.add(camera);
  const hemi = new THREE.HemisphereLight(0x1a2c48, 0x03050a, 0.30);
  scene.add(hemi);

  school = buildSchool(scene);

  // flashlight (cold blue volumetric-looking spotlight)
  const spot = new THREE.SpotLight(0x4da6ff, 34, 20, 0.46, 0.72, 1.6);
  spot.position.set(0.22, -0.16, -0.08);
  const target = new THREE.Object3D(); target.position.set(0, -0.05, -6);
  camera.add(spot); camera.add(target); spot.target = target;
  // soft fill right at the player so nearby surfaces are readable
  const fill = new THREE.PointLight(0x2f6fa8, 1.1, 4.2, 2);
  fill.position.set(0, 0.1, 0.2); camera.add(fill);
  scene.userData.flashlight = { spot, target, fill };
  // volumetric cone
  camera.add(school.beamMesh);
  school.beamMesh.position.set(0.22, -0.16, -0.08);
  school.beamMesh.scale.set(0.42, 0.42, 0.95);
  // neutral cold-white light used only for jump-scare / final close-ups so faces read pale instead of cyan
  const scareLight = new THREE.PointLight(0xd8e6ee, 0, 4.5, 2);
  scareLight.position.set(0, 0.15, -0.3);
  camera.add(scareLight);
  scene.userData.scareLight = scareLight;
  // title screen accent light
  const titleLight = new THREE.PointLight(0x5fb4ff, 0, 14, 2);
  titleLight.position.set(-1.2, 2.7, 3.2);
  scene.add(titleLight);
  scene.userData.titleLight = titleLight;

  // ghosts
  for (const id of Object.keys(GHOST_DEFS)) {
    const g = createGhost(id);
    scene.add(g.root);
    const def = GHOST_DEFS[id];
    state.ghosts[id] = {
      id, def, g, x: def.spawn[0], z: def.spawn[1], yaw: def.yaw,
      mode: 'hidden', wp: 0, lostTimer: 0, chaseTime: 0, stuck: 0, whisperT: 3 + Math.random() * 3
    };
    g.root.visible = false;
    g.root.position.set(def.spawn[0], 0, def.spawn[1]);
    g.root.rotation.y = def.yaw;
  }
  // sibling is always silently present in the basement cage
  const sib = state.ghosts.sibling;
  sib.g.root.visible = true; sib.g.setJaw(0.2);
  sib.g.root.position.set(SIBLING_SPAWN.x, 0, SIBLING_SPAWN.z);

  // dust points that follow the player softly (the static dust cloud is in school)
  scene.add(school.dust);
}

// ============================================================ UI helpers
function show(el, on) { el.classList.toggle('hidden', !on); }
function toast(text, dur = 3600) {
  const t = $('toast');
  t.textContent = text;
  t.classList.remove('show');
  void t.offsetWidth;
  t.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove('show'), dur);
}
function setSubtitle(text, who) {
  const el = $('cut-subtitle');
  if (!text) { el.classList.remove('show'); return; }
  el.innerHTML = who ? `<span class="who">${who}</span>${escapeHtml(text)}` : escapeHtml(text);
  el.classList.add('show');
}
function escapeHtml(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

function updateHud() {
  const st = state.game;
  $('mental-fill').style.width = `${Math.max(0, Math.min(100, st.mental))}%`;
  const clues = ITEMS.filter((i) => i.kind === 'clue');
  const keys = ITEMS.filter((i) => i.kind === 'key');
  const nextClue = clues.find((c) => !st.clues.includes(c.id));
  $('clue-count').textContent = `${st.clues.length} / ${clues.length}`;
  $('key-count').textContent = `${st.keys.length} / ${keys.length}`;
  // inventory chips
  const inv = $('inventory');
  inv.innerHTML = '';
  for (const id of st.clues.concat(st.keys)) {
    const it = ITEM_MAP[id];
    if (!it) continue;
    const chip = document.createElement('span');
    chip.className = `chip ${it.kind}`;
    chip.textContent = it.short;
    inv.appendChild(chip);
  }
  // objective
  let obj = '';
  if (nextClue) {
    if (st.clues.length === 0) obj = '현관 로비에서 동생의 흔적을 찾아라.';
    else obj = `다음 단서를 찾아라 — ${zoneHintFor(nextClue)}`;
  } else if (!st.doors.d_basement) obj = '모든 단서를 모았다. 지하실 철문을 열어라.';
  else if (!st.flags.siblingMet) obj = '지하실 — 폐쇄구역 깊숙이 들어가라.';
  else obj = '동생에게 다가가라.';
  $('objective-text').textContent = obj;
  $('zone-label').textContent = ZONE_NAME[st.zone] || '';
}
function zoneHintFor(item) {
  if (item.kind === 'key') return `열쇠: ${item.name}`;
  return `${ZONE_NAME[item.zone]} — ${item.name}`;
}

// ============================================================ mode switching
function setMode(mode) {
  state.mode = mode;
  show($('screen-title'), mode === 'title');
  show($('hud'), mode === 'play' || mode === 'jumpscare' || mode === 'final');
  show($('cutscene'), mode === 'opening' || mode === 'ending');
  show($('screen-ending'), mode === 'endingCard');
  show($('scare'), mode === 'jumpscare');
  if (mode === 'play') document.body.classList.add('playing'); else document.body.classList.remove('playing');
}
function fadeTo(opacity, dur = 400) {
  const f = $('fade');
  f.style.transitionDuration = `${dur}ms`;
  f.style.opacity = String(opacity);
}

// ============================================================ session / server
async function api(path, opts = {}) {
  const res = await fetch(path, { headers: { 'Content-Type': 'application/json' }, ...opts });
  let data = null;
  try { data = await res.json(); } catch (_) { data = null; }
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
  let token = null;
  try { token = localStorage.getItem('horror_token'); } catch (_) {}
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
  if (payload.pos === undefined && (action.type === 'pickup' || action.type === 'openDoor' || action.type === 'sync' || action.type === 'checkpoint' || action.type === 'sibling' || action.type === 'respawn')) {
    if (action.type === 'respawn') payload.pos = undefined;
    else payload.pos = { x: state.player.x, z: state.player.z, yaw: state.player.yaw };
  }
  if (action.type === 'sync' || action.type === 'checkpoint' || action.type === 'respawn' || action.type === 'pickup' || action.type === 'openDoor') {
    payload.playSeconds = Math.round(state.game.playSeconds);
    if (action.type !== 'respawn') payload.mental = Math.round(state.game.mental);
  }
  let r;
  try {
    r = await api(`/api/session/${encodeURIComponent(token)}/action`, { method: 'POST', body: JSON.stringify(payload) });
  } catch (_) {
    return { ok: false, status: 0, code: 'NETWORK', message: '서버와의 연결이 끊어졌다. 잠시 후 다시 시도해라.' };
  }
  if (!r.ok) {
    const d = r.data || {};
    if (d.code === 'INVALID_POSITION' && d.state) {
      // server rejected our position — snap back to the authoritative state
      applyServerState(normalizeState(d.state));
    }
    return { ok: false, status: r.status, code: d.code, message: d.message || '알 수 없는 오류' };
  }
  return { ok: true, data: r.data };
}
function applyServerState(st) {
  state.game = st;
  state.player.x = st.position.x;
  state.player.z = st.position.z;
  if (Number.isFinite(st.position.yaw)) state.player.yaw = st.position.yaw;
  // restore doors / clues visuals
  for (const d of DOORS) { if (st.doors[d.id]) school.setDoorOpen(d.id, true); }
  school.restoreClues(st.clues, st.keys);
  updateHud();
}

// ============================================================ game flow
async function startNewGame(skipOpening = false) {
  try {
    fadeTo(0, 0);
    await createSession();
  } catch (e) {
    toast('서버에 연결할 수 없다. 잠시 후 다시 시도해라.', 5000);
    return;
  }
  applyServerState(createInitialState());
  state.player.stamina = 100; state.player.hidden = null; state.player.pitch = 0;
  resetAllGhosts();
  state.fear = 0;
  if (skipOpening) { await afterOpening(); } else { startOpening(); }
}

function startOpening() {
  show($('screen-title'), false);
  state.cutscene = { type: 'opening', t: 0, dur: FAST ? opening.fastDuration : opening.duration, done: false };
  setMode('opening');
  $('cut-skip').textContent = '건너뛰기';
  document.body.classList.remove('playing');
  audio.resume(); audio.startAmbient();
  audio.whisper(1.4, 0.12);
}
async function afterOpening() {
  const r = await sendAction({ type: 'opening' });
  if (r.ok && r.data && r.data.state) state.game = normalizeState(r.data.state);
  $('cut-subtitle').classList.remove('show');
  $('cut-chapter').classList.remove('show');
  setMode('play');
  updateHud();
  lastTime = performance.now();
  toast('현관 로비. 축축한 공기와 함께 안쪽에서 작은 발소리가 들린다…', 4200);
  // first whisper stinger
  setTimeout(() => { if (state.mode === 'play') audio.whisper(1.5, 0.14); }, 1400);
}

function startEndingCutscene() {
  state.cutscene = { type: 'ending', t: 0, dur: FAST ? ending.fastDuration : ending.duration, done: false };
  setMode('ending');
  $('cut-skip').textContent = '건너뛰기';
}
async function finishEnding() {
  $('cut-subtitle').classList.remove('show');
  const r = await sendAction({ type: 'ending' });
  if (r.ok && r.data && r.data.state) state.game = normalizeState(r.data.state);
  setMode('endingCard');
  fadeTo(0, 600);
  const st = state.game;
  $('ending-code').textContent = state.session ? state.session.code : '—';
  $('ending-time').textContent = formatTime(st.playSeconds);
  $('ending-clues').textContent = `${st.clues.length} / ${ITEMS.filter((i) => i.kind === 'clue').length}`;
  audio.stopAmbient();
  $('ending-msg').textContent = '“오빠, 이제 나를 놓아줘…”';
}
function formatTime(s) { const m = Math.floor(s / 60), sec = Math.floor(s % 60); return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`; }

function goTitle() {
  setMode('title');
  state.player.x = START.x; state.player.z = START.z; state.player.yaw = START.yaw; state.player.pitch = 0;
  audio.stopAmbient();
  fadeTo(0, 300);
  refreshResumeButton();
}
async function refreshResumeButton() {
  const info = $('resume-info');
  const btn = $('btn-resume');
  let savedToken = null;
  try { savedToken = localStorage.getItem('horror_token'); } catch (_) {}
  if (!savedToken || !/^[a-f0-9]{32}$/.test(savedToken)) { btn.disabled = true; info.textContent = ''; return; }
  try {
    const r = await api('/api/session/' + encodeURIComponent(savedToken));
    if (r.ok && r.data && r.data.state) {
      const st = r.data.state;
      btn.disabled = false;
      info.textContent = `이어하기 · 단서 ${st.clues.length}/7 · ${ZONE_NAME[st.zone] || ''} · 코드 ${r.data.code}${st.flags.endingSeen ? ' · 엔딩 완료' : ''}`;
    } else { btn.disabled = true; info.textContent = ''; }
  } catch (_) { btn.disabled = true; }
}
async function resumeGame() {
  try {
    const data = await resumeSession();
    if (!data) { toast('이어할 세이브가 없다.'); return; }
    applyServerState(normalizeState(data.state));
    state.player.stamina = 100; state.player.pitch = 0; state.player.hidden = null;
    resetAllGhosts();
    // re-activate ghosts that should already be roaming
    const st = state.game;
    if (st.clues.includes('diary1')) activateGhost('longhair', 'patrol');
    if (st.clues.includes('flashlight')) activateGhost('necksnap', 'patrol');
    if (st.clues.includes('diary3')) activateGhost('shadow', 'patrol');
    if (st.flags.siblingMet) { state.player.x = state.game.position.x; state.player.z = state.game.position.z; }
    fadeTo(0, 200);
    setMode('play');
    updateHud();
    lastTime = performance.now();
    toast('저장된 지점에서 이어한다.', 2600);
  } catch (e) { toast('이어하기 실패'); }
}

// ============================================================ ghosts
function resetAllGhosts() {
  for (const id in state.ghosts) {
    const g = state.ghosts[id];
    g.x = g.def.spawn[0]; g.z = g.def.spawn[1]; g.yaw = g.def.yaw;
    g.wp = 0; g.lostTimer = 0; g.chaseTime = 0; g.stuck = 0;
    if (id === 'sibling') { g.mode = 'final'; g.g.root.visible = true; g.g.setJaw(0.2); }
    else { g.mode = 'hidden'; g.g.root.visible = false; }
    g.g.root.position.set(g.x, 0, g.z);
    g.g.root.rotation.y = g.yaw;
    g.g.headPivot.rotation.set(id === 'necksnap' ? 0.12 : 0, 0, id === 'necksnap' ? 1.12 : 0);
  }
}
function activateGhost(id, mode = 'patrol') {
  const g = state.ghosts[id];
  g.mode = mode; g.g.root.visible = true; g.lostTimer = 0; g.chaseTime = 0; g.stuck = 0;
  g.g.root.position.set(g.x, 0, g.z);
}
function ghostDistance(g) { return Math.hypot(g.x - state.player.x, g.z - state.player.z); }

function updateGhostAI(dt, t) {
  const st = state.game;
  const p = state.player;
  for (const id in state.ghosts) {
    const g = state.ghosts[id];
    const ghost = g.g;
    if (g.mode === 'hidden') { ghost.root.visible = false; continue; }
    const d = ghostDistance(g);
    const isSibling = id === 'sibling';

    if (isSibling) {
      // static in the cage, breathing/swaying, eyes on the player when near
      ghost.root.position.set(SIBLING_SPAWN.x, 0, SIBLING_SPAWN.z);
      ghost.root.rotation.y = 0;
      if (d < 12) {
        const lookYaw = Math.atan2(p.x - g.x, p.z - g.z) - ghost.root.rotation.y;
        ghost.update(dt, t, { lookAtYaw: Math.max(-1, Math.min(1, lookYaw)), phase: 1.3 });
        if (d < 6 && Math.random() < dt * 0.25) audio.childWhisper();
      }
      continue;
    }

    for (const other of []) void other;
    if (d > 26) { ghost.root.visible = false; ghost.update(dt, t, {}); continue; }
    ghost.root.visible = true;

    // --- detection
    if (g.mode === 'patrol') {
      if (!p.hidden) {
        const sight = PATROLS[id].sight * g.def.sightMul * (state.flashlight ? 1.15 : 0.85);
        let sees = false;
        if (d < sight) {
          const toP = Math.atan2(p.x - g.x, p.z - g.z);
          let diff = Math.abs(((toP - g.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
          if (diff < 1.15 || d < 2.4) sees = true;
        }
        if (sees) {
          g.mode = 'chase'; g.lostTimer = 0; g.chaseTime = 0;
          audio.stinger(); audio.whisper(1.0, 0.2);
          $('danger-vignette').classList.add('hot');
          toast('귀신이 너를 발견했다! 도망쳐라! (달리기) ', 2200);
        }
      }
    } else if (g.mode === 'chase') {
      g.chaseTime += dt;
      if (p.hidden) { g.lostTimer += dt * 2.2; }
      else if (d > PATROLS[id].sight * 1.55) g.lostTimer += dt;
      else g.lostTimer = Math.max(0, g.lostTimer - dt * 0.6);
      if (g.lostTimer > 2.6) {
        g.mode = 'patrol'; $('danger-vignette').classList.remove('hot');
      }
    }

    // --- movement
    let speed = 0, tx = g.x, tz = g.z;
    if (g.mode === 'patrol') {
      const pts = PATROLS[id].points;
      const wp = pts[g.wp];
      const dx = wp[0] - g.x, dz = wp[1] - g.z;
      const dd = Math.hypot(dx, dz);
      if (dd < 0.25) { g.wp = (g.wp + 1) % pts.length; }
      else { tx = wp[0]; tz = wp[1]; speed = PATROLS[id].speed; }
    } else if (g.mode === 'chase') {
      const dx = p.x - g.x, dz = p.z - g.z;
      const dd = Math.hypot(dx, dz);
      if (dd > 0.75) { tx = p.x; tz = p.z; speed = PATROLS[id].chaseSpeed; }
    }
    if (speed > 0) {
      const dx = tx - g.x, dz = tz - g.z;
      const dd = Math.hypot(dx, dz) || 1;
      const step = speed * dt;
      const res = moveWithCollision(st, g.x, g.z, (dx / dd) * step, (dz / dd) * step, 0.26, 0.08);
      if (Math.hypot(res.x - g.x, res.z - g.z) < step * 0.15) g.stuck += dt; else g.stuck = Math.max(0, g.stuck - dt);
      g.x = res.x; g.z = res.z;
      const targetYaw = Math.atan2(dx, dz);
      let dyaw = ((targetYaw - g.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      g.yaw += dyaw * Math.min(1, dt * 5);
      if (g.stuck > 2.2 && g.mode === 'chase') { g.mode = 'patrol'; g.stuck = 0; $('danger-vignette').classList.remove('hot'); }
    }
    ghost.root.position.set(g.x, 0, g.z);
    ghost.root.rotation.y = g.yaw;

    // look at player during chase
    const lookYaw = g.mode === 'chase' ? Math.atan2(p.x - g.x, p.z - g.z) - g.yaw : 0;
    let jaw = 0.08;
    if (g.mode === 'chase') jaw = 0.45 + Math.sin(t * 6) * 0.2;
    if (id === 'student') jaw = Math.max(jaw, 0.5);
    ghost.setJaw(jaw);
    const opts = { lookAtYaw: Math.max(-1.2, Math.min(1.2, lookYaw)), phase: g.wp * 1.1 };
    ghost.root.userData.baseY = 0;
    ghost.update(dt, t, opts);

    // proximity whisper
    g.whisperT -= dt;
    if (g.whisperT <= 0) {
      g.whisperT = 3 + Math.random() * 4;
      if (d < 9) audio.whisper(1.0 + Math.random(), 0.08 + Math.max(0, (9 - d) / 9) * 0.16);
    }

    // --- catch
    if (g.mode === 'chase' && !p.hidden && d < 0.95 && state.mode === 'play') {
      catchPlayer(g);
      return;
    }

    // student vanishes after chasing 8s
    if (id === 'student' && g.mode === 'chase' && g.chaseTime > 8.0) {
      g.mode = 'hidden'; ghost.root.visible = false; $('danger-vignette').classList.remove('hot');
      audio.whisper(1.6, 0.18);
    }
  }
}

function catchPlayer(g) {
  $('danger-vignette').classList.remove('hot');
  state.scare = { ghostId: g.id, t: 0, dur: 1.45, thenChase: false };
  setMode('jumpscare');
  audio.jumpscare();
  $('scare-flash').classList.remove('go'); void $('scare-flash').offsetWidth; $('scare-flash').classList.add('go');
  $('scare-text').textContent = g.id === 'student' ? '“같이 놀자… 오빠…”' : (g.id === 'longhair' ? '“나… 보여?”' : (g.id === 'necksnap' ? '“목… 아파…”' : '“여기 있었어.”'));
}
function triggerScriptedScare(id, thenChase, dur = 1.1) {
  state.scare = { ghostId: id, t: 0, dur, thenChase };
  setMode('jumpscare');
  audio.jumpscare();
  $('scare-flash').classList.remove('go'); void $('scare-flash').offsetWidth; $('scare-flash').classList.add('go');
  $('scare-text').textContent = id === 'student' ? '“같이 놀자… 오빠…”' : (id === 'necksnap' ? '“목… 아파…”' : '“…오빠.”');
}
function endScare() {
  const sc = state.scare;
  state.scare = null;
  $('scare-text').textContent = '';
  if (!sc) { setMode('play'); return; }
  const g = state.ghosts[sc.ghostId];
  if (sc.thenChase) {
    // ghost begins chasing from its current spot
    g.mode = 'chase'; g.lostTimer = 0; g.chaseTime = 0;
    setMode('play');
    $('danger-vignette').classList.add('hot');
    lastTime = performance.now();
    return;
  }
  // caught → respawn at checkpoint through the server
  respawnAtCheckpoint();
}
async function respawnAtCheckpoint() {
  fadeTo(1, 120);
  const r = await sendAction({ type: 'respawn' });
  if (r.ok && r.data && r.data.state) {
    state.game = normalizeState(r.data.state);
    state.player.x = state.game.position.x;
    state.player.z = state.game.position.z;
    state.player.yaw = state.game.position.yaw;
    state.player.pitch = 0; state.player.stamina = 100; state.player.hidden = null;
    $('hidden-overlay').classList.remove('on');
  }
  resetAllGhosts();
  // re-activate roaming ghosts based on progress
  const st = state.game;
  if (st.clues.includes('diary1')) activateGhost('longhair', 'patrol');
  if (st.clues.includes('flashlight')) activateGhost('necksnap', 'patrol');
  if (st.clues.includes('diary3')) activateGhost('shadow', 'patrol');
  state.fear = 0.2;
  setMode('play');
  updateHud();
  setTimeout(() => fadeTo(0, 700), 220);
  toast('정신을 잃었다… 마지막 체크포인트에서 눈을 떴다.', 3000);
  lastTime = performance.now();
}

// ============================================================ interactions
function getInteractTarget() {
  const p = state.player, st = state.game;
  if (p.hidden) return { kind: 'unhide', label: '숨기에서 나오기', enabled: true };
  const chased = state.fear > 0.3 || Object.values(state.ghosts).some((g) => g.mode === 'chase');
  // hiding spots take priority while being chased
  if (chased) {
    for (const h of HIDE_SPOTS) {
      if (Math.hypot(p.x - h.pos[0], p.z - h.pos[1]) <= 1.7) return { kind: 'hide', id: h.id, spot: h, label: h.label, enabled: true };
    }
  }
  // items
  let best = null, bestD = 1e9;
  for (const item of ITEMS) {
    if (st.clues.includes(item.id) || st.keys.includes(item.id)) continue;
    if (zoneAt(p.x, p.z) !== item.zone) continue;
    const d = Math.hypot(p.x - item.pos[0], p.z - item.pos[1]);
    if (d <= INTERACT_RADIUS.pickup && d < bestD) {
      bestD = d;
      const chk = canPickup(st, item.id);
      best = { kind: 'pickup', id: item.id, item, label: `조사하기 — ${item.name}`, enabled: chk.ok, hint: chk.ok ? '' : chk.message };
    }
  }
  if (best) return best;
  // doors
  bestD = 1e9;
  for (const door of DOORS) {
    if (st.doors[door.id]) continue;
    const d = Math.hypot(p.x - door.center[0], p.z - door.center[1]);
    if (d <= INTERACT_RADIUS.door && d < bestD) {
      bestD = d;
      const chk = canOpenDoor(st, door.id);
      best = { kind: 'door', id: door.id, door, label: `${door.name} 문 열기`, enabled: chk.ok, hint: chk.ok ? '' : chk.message };
    }
  }
  if (best) return best;
  // hide spots (calm approach also allowed when fear is high)
  if (chased) {
    for (const h of HIDE_SPOTS) {
      const d = Math.hypot(p.x - h.pos[0], p.z - h.pos[1]);
      if (d <= 1.7) return { kind: 'hide', id: h.id, spot: h, label: h.label, enabled: true };
    }
  }
  // final point
  if (st.doors.d_basement && allClues(st) && !st.flags.siblingMet) {
    const d = Math.hypot(p.x - FINAL_POINT.x, p.z - FINAL_POINT.z);
    if (d <= INTERACT_RADIUS.sibling) return { kind: 'sibling', label: '동생에게 다가가기', enabled: true };
  }
  return null;
}

function updatePrompt() {
  const el = $('prompt');
  if (state.mode !== 'play') { el.classList.remove('show'); return; }
  const t = getInteractTarget();
  if (!t) { el.classList.remove('show'); return; }
  $('prompt-text').textContent = t.label;
  $('prompt-sub').textContent = t.enabled ? '' : (t.hint || '');
  el.classList.toggle('disabled', !t.enabled);
  el.classList.add('show');
}

async function doInteract() {
  if (state.mode !== 'play') return;
  const t = getInteractTarget();
  if (!t) return;
  const p = state.player;
  if (t.kind === 'pickup') {
    if (!t.enabled) { toast(t.hint || '아직 조사할 수 없다.'); return; }
    const r = await sendAction({ type: 'pickup', id: t.id });
    if (!r.ok) { toast(r.message); if (r.code === 'NEED_CLUE' || r.code === 'TOO_FAR') audio.lockRattle(); return; }
    state.game = normalizeState(r.data.state);
    school.takeClue(t.id);
    audio.pickup();
    const item = ITEM_MAP[t.id];
    toast(item.kind === 'clue' ? `[단서] ${item.name} — ${item.desc}` : `[열쇠] ${item.name} — ${item.desc}`, 5200);
    updateHud();
    onPickupTrigger(t.id);
    return;
  }
  if (t.kind === 'door') {
    if (!t.enabled) { toast(t.hint || '문이 잠겨 있다.'); audio.lockRattle(); return; }
    const r = await sendAction({ type: 'openDoor', id: t.id });
    if (!r.ok) { toast(r.message); audio.lockRattle(); return; }
    state.game = normalizeState(r.data.state);
    school.setDoorOpen(t.id, false);
    audio.doorCreak();
    toast(`${t.door.name} 문이 열렸다.`, 2600);
    updateHud();
    return;
  }
  if (t.kind === 'hide') {
    p.hidden = t.spot;
    $('hidden-overlay').classList.add('on');
    $('hidden-overlay').querySelector('.hint').textContent = `${t.spot.label.replace('숨기', '숨었다')} — 나오려면 상호작용`;
    audio.doorCreak();
    for (const id in state.ghosts) { const g = state.ghosts[id]; if (g.mode === 'chase') { g.lostTimer += 1.0; } }
    return;
  }
  if (t.kind === 'unhide') {
    p.hidden = null;
    $('hidden-overlay').classList.remove('on');
    audio.noiseBurst({ dur: 0.2, type: 'bandpass', freq: 300, vol: 0.12 });
    return;
  }
  if (t.kind === 'sibling') {
    const r = await sendAction({ type: 'sibling' });
    if (!r.ok) { toast(r.message); return; }
    state.game = normalizeState(r.data.state);
    updateHud();
    startFinalSequence();
    return;
  }
}

function onPickupTrigger(id) {
  const st = state.game;
  if (id === 'diary1' && !st.flags.siblingMet) {
    activateGhost('longhair', 'patrol');
    audio.whisper(1.8, 0.2);
    toast('복도 저편에서 젖은 머리카락을 끄는 소리가 들린다…', 3400);
  } else if (id === 'doll') {
    const g = state.ghosts.student;
    g.x = -16.0; g.z = -7.4; g.wp = 0;
    g.g.root.position.set(g.x, 0, g.z); g.g.root.rotation.y = Math.PI; g.yaw = Math.PI;
    activateGhost('student', 'scare');
    triggerScriptedScare('student', true, FAST ? 0.9 : 1.2);
  } else if (id === 'flashlight') {
    const g = state.ghosts.necksnap;
    g.g.root.visible = true; g.mode = 'scare';
    activateGhost('necksnap', 'scare');
    g.x = 4.6; g.z = -7.4; g.g.root.position.set(g.x, 0, g.z);
    g.yaw = Math.atan2(state.player.x - g.x, state.player.z - g.z);
    g.g.root.rotation.y = g.yaw;
    audio.crack();
    triggerScriptedScare('necksnap', true, FAST ? 0.9 : 1.2);
    toast('동생의 손전등이 더 밝게 빛난다!', 2800);
    state.flashlight = true;
  } else if (id === 'diary3') {
    activateGhost('shadow', 'patrol');
    audio.stinger(); audio.whisper(1.8, 0.22);
    toast('교무실 밖 복도에 길고 검은 그림자가 스쳐 지나갔다…', 3600);
  } else if (id === 'key_basement') {
    toast('지하실 열쇠를 얻었다. 복도 동쪽 끝의 철문으로 가자.', 3800);
  }
}

// ============================================================ final sequence
function startFinalSequence() {
  const sib = state.ghosts.sibling;
  state.final = { t: 0, dur: FAST ? 4.5 : 10.5, line: -1, started: false, exited: false };
  state.player.hidden = null;
  $('hidden-overlay').classList.remove('on');
  setMode('final');
  audio.stopAmbient();
  audio.startAmbient();
  audio.jumpscare();
  $('scare-flash').classList.remove('go'); void $('scare-flash').offsetWidth; $('scare-flash').classList.add('go');
  sib.mode = 'final'; sib.g.root.visible = true;
  sib.g.setJaw(0.85);
  fadeTo(0, 0);
  document.body.classList.remove('playing');
}
function updateFinalSequence(dt, t) {
  const f = state.final;
  if (!f) return;
  f.t += dt;
  const p = Math.min(1, f.t / f.dur);
  const sib = state.ghosts.sibling;
  sib.g.root.position.set(SIBLING_SPAWN.x, 0, SIBLING_SPAWN.z + Math.min(0.45, p * 0.7));
  sib.root; // noop
  sib.g.root.rotation.y = 0;
  sib.g.setJaw(0.85 - Math.sin(p * 8) * 0.15);
  sib.g.update(dt, t, { phase: t * 2 });
  // camera pushes toward the child's face, staying just outside the cage bars
  const cx = 26.5, cz = SIBLING_SPAWN.z + 2.0 - p * 0.55;
  camera.position.set(cx, 1.18 - p * 0.16, cz);
  camera.lookAt(SIBLING_SPAWN.x, 0.88, SIBLING_SPAWN.z + 0.15);
  $('cutscene').classList.toggle('hidden', false);
  $('cutscene').classList.add('final-lines');
  const n = FINAL_LINES.length;
  const idx = Math.min(n - 1, Math.floor(p * n));
  if (idx !== f.line) { f.line = idx; setSubtitle(FINAL_LINES[idx].text, FINAL_LINES[idx].who); audio.childWhisper(); }
  // white-out at the end
  if (p > 0.86) fadeTo(Math.min(1, (p - 0.86) / 0.12), 100);
  if (p >= 1 && !f.exited) {
    f.exited = true;
    $('cutscene').classList.remove('final-lines');
    setSubtitle('', null);
    startEndingCutscene();
    fadeTo(0, 0);
    setTimeout(() => fadeTo(0, 200), 50);
  }
}

// ============================================================ player update
function updatePlayer(dt) {
  const p = state.player;
  const st = state.game;
  if (p.hidden) {
    // no movement while hidden; camera sits inside the locker
    camera.position.set(p.x, 1.45, p.z);
    camera.rotation.set(0, p.yaw, 0);
    state.flashlight = false;
    return;
  }
  // input direction
  let ix = 0, iz = 0;
  if (input.keys.has('KeyW') || input.keys.has('ArrowUp')) iz -= 1;
  if (input.keys.has('KeyS') || input.keys.has('ArrowDown')) iz += 1;
  if (input.keys.has('KeyA') || input.keys.has('ArrowLeft')) ix -= 1;
  if (input.keys.has('KeyD') || input.keys.has('ArrowRight')) ix += 1;
  if (input.joy.active) { ix += input.joy.x; iz += input.joy.y; }
  const mag = Math.hypot(ix, iz);
  if (mag > 1) { ix /= mag; iz /= mag; }
  const moving = mag > 0.08;

  // sprint & stamina
  const wantSprint = (input.keys.has('ShiftLeft') || input.keys.has('ShiftRight') || input.sprintHeld) && moving;
  let sprinting = false;
  if (wantSprint && p.stamina > 4) {
    sprinting = true; p.stamina = Math.max(0, p.stamina - dt * 15);
  } else {
    p.stamina = Math.min(100, p.stamina + dt * (moving ? 6 : 12));
  }
  $('stamina-fill').style.width = `${p.stamina}%`;
  const speed = sprinting ? SPEEDS.sprint : SPEEDS.walk;

  if (moving) {
    // rotate input by yaw: forward (iz=-1) maps to (-sin yaw, -cos yaw)
    const sin = Math.sin(p.yaw), cos = Math.cos(p.yaw);
    const wx = ix * cos + iz * sin;
    const wz = -ix * sin + iz * cos;
    const len = Math.hypot(wx, wz) || 1;
    const res = moveWithCollision(st, p.x, p.z, (wx / len) * speed * dt * Math.min(1, mag), (wz / len) * speed * dt * Math.min(1, mag));
    p.x = res.x; p.z = res.z;
    p.stepDist += Math.hypot(wx, wz) * speed * dt * Math.min(1, mag);
    const stepLen = sprinting ? 0.78 : 0.68;
    if (p.stepDist > stepLen) { p.stepDist = 0; audio.footstep(sprinting); }
    p.bob += dt * (sprinting ? 12.5 : 8.5);
    p.bobAmt = Math.min(1, (p.bobAmt || 0) + dt * 6);
  } else {
    p.bobAmt = Math.max(0, (p.bobAmt || 0) - dt * 6);
  }
  const bobY = Math.sin(p.bob) * 0.035 * (p.bobAmt || 0);

  // look (mouse pointer-lock + touch drag on right zone)
  camera.position.set(p.x, 1.62 + bobY, p.z);
  camera.rotation.set(p.pitch + Math.cos(p.bob * 2) * 0.006 * (p.bobAmt || 0), p.yaw, 0);
}

function updateFlashlight(dt, t) {
  const f = scene.userData.flashlight;
  const sl = scene.userData.scareLight;
  const hasToy = state.game.clues.includes('flashlight');
  const closeUp = state.mode === 'jumpscare' || state.mode === 'final';
  const on = state.flashlight && !state.player.hidden;
  const base = hasToy ? 40 : 30;
  const flick = 0.9 + Math.sin(t * 41) * 0.05 + (Math.random() < 0.02 ? -0.5 : 0);
  // avoid blowing out the white ghost skin when a chasing ghost gets close to the lens
  let nearFactor = 1;
  if (state.mode === 'play') {
    let md = 99;
    for (const id in state.ghosts) { const g = state.ghosts[id]; if (g.mode === 'chase') md = Math.min(md, Math.hypot(g.x - state.player.x, g.z - state.player.z)); }
    if (md < 3.2) nearFactor = Math.max(0.07, Math.pow(md / 3.2, 1.7));
  }
  const spotI = state.mode === 'jumpscare' ? 2.0 : (state.mode === 'final' ? 3.0 : (on ? base * flick * nearFactor : 0));
  f.spot.intensity = spotI;
  f.spot.distance = closeUp ? 10 : (hasToy ? 24 : 20);
  f.spot.color.setHex(closeUp ? 0xcfe2ea : (hasToy ? 0x8fdcff : 0x7cc8ff));
  f.fill.intensity = state.mode === 'jumpscare' ? 0.22 : (state.mode === 'final' ? 0.35 : (on ? 1.0 : 0.15));
  sl.intensity = state.mode === 'jumpscare' ? 1.1 : (state.mode === 'final' ? 2.2 : 0);
  sl.visible = sl.intensity > 0;
  if (state.mode !== 'title') scene.userData.titleLight.intensity = 0;
  scene.userData.titleLight.visible = state.mode === 'title';
  school.beamMesh.visible = on && !closeUp;
  if (school.beamMesh.visible) school.beamMesh.material.opacity = 0.05 + 0.03 * flick + (hasToy ? 0.02 : 0);
}

// ============================================================ main loop
function frame(now) {
  rafId = requestAnimationFrame(frame);
  const rawDt = Math.max(0.001, (now - lastTime) / 1000);
  lastTime = now;
  // frame-rate independent simulation: on slow devices a frame may take >200ms; collision uses sub-steps so large dt stays safe
  const dt = Math.min(0.25, rawDt);
  const t = now / 1000;

  if (state.mode === 'title') {
    titleCamT += dt;
    // slow dreamy drift in the dark lobby, looking toward the corridor arch and the locker hall beyond
    const a = Math.sin(titleCamT * 0.11) * 0.5;
    camera.position.set(1.55 + Math.sin(a) * 0.5, 1.56 + Math.sin(titleCamT * 0.27) * 0.04, 6.55);
    camera.rotation.set(-0.075, 0.30 + a * 0.36, 0);
    state.flashlight = true;
    scene.userData.titleLight.intensity = 2.4 + Math.sin(titleCamT * 3) * 0.15;
    updateFlashlight(dt, t);
    school.update(dt, t, camera.position);
    school.updateDoors(dt);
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
      renderer.render(sc.scene, sc.camera);
      // subtitles
      const active = sc.subtitles.find((s) => p >= s.t0 && p < s.t1);
      setSubtitle(active ? active.text : '', null);
      // chapter card at the very end of opening
      const chap = $('cut-chapter');
      if (c.type === 'opening' && p > 0.88) { chap.textContent = '1장 — 어둠의 학교'; chap.classList.add('show'); } else chap.classList.remove('show');
      // subtitle fade in for ending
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
      // force the ghost to face the camera & show its face in close-up
      const dx = state.player.x - g.x, dz = state.player.z - g.z;
      const d = Math.hypot(dx, dz) || 1;
      g.g.root.rotation.y = Math.atan2(dx, dz);
      g.g.root.position.set(g.x, 0, g.z);
      g.g.setJaw(0.85 + Math.sin(sc.t * 30) * 0.1);
      g.g.headPivot.rotation.z = Math.sin(sc.t * 24) * 0.08;
      g.g.update(dt, t, {});
      const hy = g.g.height - (g.id === 'sibling' ? 0.14 : 0.11);
      const fx = g.x + (dx / d) * 0.52, fz = g.z + (dz / d) * 0.52;
      camera.position.set(fx, hy + (sc.ghostId === 'sibling' ? -0.2 : 0.02), fz);
      camera.lookAt(g.x, hy, g.z);
      state.flashlight = true;
      updateFlashlight(dt, t);
      school.update(dt, t, camera.position);
      renderer.render(scene, camera);
      if (sc.t >= sc.dur) endScare();
    } else { endScare(); }
    return;
  }

  if (state.mode === 'final') {
    updateFinalSequence(dt, t);
    updateFlashlight(dt, t);
    school.update(dt, t, camera.position);
    renderer.render(scene, camera);
    return;
  }

  if (state.mode === 'play') {
    state.game.playSeconds += Math.min(0.5, rawDt);
    updatePlayer(dt);
    updateFlashlight(dt, t);
    updateGhostAI(dt, t);
    if (state.mode !== 'play') return; // projection may have switched in catchPlayer
    school.update(dt, t, camera.position);
    school.updateDoors(dt);

    // fear from ghost proximity / chase / darkness
    let near = 0, chasing = false;
    for (const id in state.ghosts) {
      const g = state.ghosts[id];
      if (g.mode === 'hidden' || id === 'sibling') continue;
      const d = ghostDistance(g);
      if (g.mode === 'chase') { chasing = true; near = Math.max(near, 1); }
      else if (d < 8) near = Math.max(near, (8 - d) / 8);
    }
    const targetFear = Math.max(chasing ? 0.95 : 0, near * 0.7, state.game.zone === 'basement' ? 0.35 : 0.12);
    state.fear += (targetFear - state.fear) * Math.min(1, dt * 1.4);
    $('danger-vignette').style.opacity = String(0.15 + state.fear * 0.75);
    audio.update(dt, state.fear, true);

    // periodic server sync (position / time / mental)
    state.syncTimer -= dt;
    if (state.syncTimer <= 0) {
      state.syncTimer = 4.5;
      sendAction({ type: 'sync' }).then((r) => { if (r.ok && r.data && r.data.state) { state.game.seq = r.data.state.seq; } });
    }
    updatePrompt();
    renderer.render(scene, camera);
  }
}

// ============================================================ QA / debug views
function headYOf(g) { return g.headY; }
function setupDebugView() {
  if (!DEBUG_VIEW) return false;
  $('screen-title').classList.add('hidden');
  $('hud').classList.add('hidden');
  $('loading').classList.add('hidden');
  const type = params.get('type');
  const zone = params.get('zone');
  if (DEBUG_VIEW === 'ghost') {
    // studio closeup of a ghost face
    const g = createGhost(type || 'longhair');
    const s = new THREE.Scene();
    s.background = new THREE.Color(0x03060a);
    s.fog = new THREE.FogExp2(0x04080e, 0.08);
    const cam = new THREE.PerspectiveCamera(36, window.innerWidth / window.innerHeight, 0.02, 20);
    s.add(g.root);
    g.root.visible = true;
    g.root.position.set(0, 0, 0);
    g.root.rotation.y = 0;
    g.setJaw(type === 'student' ? 0.62 : type === 'sibling' ? 0.24 : type === 'necksnap' ? 0.16 : 0.05);
    // cold-white key + blue rim (classic horror portrait lighting so the pale skin reads correctly)
    const key = new THREE.SpotLight(0xefeae2, 28, 12, 0.62, 0.7, 1.4); key.position.set(-0.75, headYOf(g) + 0.28, 1.9); key.target.position.set(0, headYOf(g), 0); s.add(key); s.add(key.target);
    const rim = new THREE.SpotLight(0x3f9cff, 46, 12, 0.8, 0.6, 1.4); rim.position.set(1.0, headYOf(g) + 0.5, -1.1); rim.target.position.set(0, headYOf(g), 0); s.add(rim); s.add(rim.target);
    const rim2 = new THREE.PointLight(0x2f6fb8, 2.0, 6, 2); rim2.position.set(-1.0, headYOf(g) - 0.3, 0.8); s.add(rim2);
    const weapon = params.get('jaw') ? Number(params.get('jaw')) : null;
    if (weapon != null) g.setJaw(weapon);
    const headY = g.headY;
    const dist = type === 'shadow' ? 1.05 : (type === 'sibling' ? 0.5 : 0.66);
    const yOff = type === 'shadow' ? -0.06 : 0.0;
    g.root.rotation.y = type === 'shadow' ? 0.12 : 0.16;
    let t0 = performance.now();
    const loop = (now) => {
      const dt = Math.min(0.05, (now - t0) / 1000); t0 = now;
      const t = now / 1000;
      cam.position.set(Math.sin(t * 0.2) * 0.07, headY + yOff + Math.sin(t * 0.35) * 0.02, dist * 1.42);
      cam.lookAt(0, headY + yOff, 0.02);
      g.update(dt, t, { phase: 0 });
      renderer.render(s, cam);
      requestAnimationFrame(loop);
    };
    // hide all dom overlays
    document.querySelectorAll('.screen, .overlay').forEach((e) => e.classList.add('hidden'));
    $('view-label').textContent = `${GHOST_INFO[type || 'longhair'].name} — ${GHOST_INFO[type || 'longhair'].desc}`;
    $('view-label').classList.remove('hidden');
    requestAnimationFrame(loop);
    return true;
  }
  if (DEBUG_VIEW === 'room') {
    // fixed camera view of a zone
    const views = {
      lobby: { pos: [1.6, 1.65, 6.9], look: [-2.2, 1.1, 4.6] },
      corridor: { pos: [7.5, 1.65, 0.6], look: [-3, 1.25, -1.2] },
      corridor2: { pos: [-4.5, 1.65, 0.9], look: [-10.5, 1.4, -1.4] },
      classroom: { pos: [-16.0, 1.65, -2.8], look: [-16.2, 1.15, -9.4] },
      artroom: { pos: [-7.0, 1.65, -3.0], look: [-8.0, 1.25, -8.4] },
      science: { pos: [2.0, 1.65, -2.8], look: [3.2, 1.1, -8.6] },
      office: { pos: [11.0, 1.65, -2.8], look: [11.0, 1.05, -8.8] },
      bathroom: { pos: [8.0, 1.65, 3.0], look: [5.6, 1.15, 6.2] },
      basement: { pos: [26.5, 1.65, 1.4], look: [31.0, 1.2, -5.2] },
      basement2: { pos: [27.6, 1.65, -0.4], look: [26.4, 1.2, -6.4] }
    };
    const v = views[zone || 'classroom'] || views.classroom;
    camera.position.set(...v.pos);
    camera.lookAt(...v.look);
    state.flashlight = true;
    // force some lights on for screenshot clarity
    const st = normalizeState(createInitialState());
    if (zone === 'basement' || zone === 'basement2') st.doors.d_basement = true;
    const gs = state.ghosts;
    for (const id in gs) { gs[id].mode = 'hidden'; gs[id].g.root.visible = false; }
    if (zone && zone.startsWith('basement')) { gs.sibling.g.root.visible = true; }
    if (params.get('ghost')) {
      const gid = params.get('ghost'); const g = gs[gid];
      if (gid !== 'sibling') { g.mode = 'idle'; g.g.root.visible = true; g.x = Number(params.get('gx') || g.x); g.z = Number(params.get('gz') || g.z); g.g.root.position.set(g.x, 0, g.z); g.yaw = Number(params.get('gyaw') || g.yaw); g.g.root.rotation.y = g.yaw; g.g.setJaw(gid === 'student' ? 0.6 : 0.3); }
    }
    let t0 = performance.now();
    const loop = (now) => {
      const dt = Math.min(0.05, (now - t0) / 1000); t0 = now; const t = now / 1000;
      updateFlashlight(dt, t);
      // keep lights steady for QA
      for (const f of school.fixtures) { f.light.intensity = f.baseI * 0.85; f.tubeMat.emissiveIntensity = 2.0; }
      school.update(dt, t, camera.position);
      renderer.render(scene, camera);
      requestAnimationFrame(loop);
    };
    document.querySelectorAll('.screen, .overlay').forEach((e) => e.classList.add('hidden'));
    $('view-label').textContent = `구역: ${zone || 'classroom'}`;
    $('view-label').classList.remove('hidden');
    requestAnimationFrame(loop);
    return true;
  }
  if (DEBUG_VIEW === 'cutscene') {
    const which = params.get('which') || 'opening';
    const p = Number(params.get('p') || 0.3);
    const sc = which === 'ending' ? ending : opening;
    sc.update(p, 0.016, 1.5);
    renderer.render(sc.scene, sc.camera);
    document.querySelectorAll('.screen, .overlay').forEach((e) => e.classList.add('hidden'));
    return true;
  }
  return false;
}

// ============================================================ bindings
function bindUI() {
  $('btn-start').addEventListener('click', () => { audio.resume(); startNewGame(false); });
  $('btn-resume').addEventListener('click', () => { audio.resume(); resumeSession().then((d) => { if (d) resumeGame(); }); });
  $('btn-title-mute').addEventListener('click', () => { audio.resume(); toggleMuteUi(); });
  $('btn-mute').addEventListener('click', toggleMuteUi);
  $('btn-flash').addEventListener('click', () => { if (state.mode === 'play') { state.flashlight = !state.flashlight; audio.tone({ type: 'square', f0: 1200, f1: 900, dur: 0.05, vol: 0.06 }); updateFlashButton(); } });
  $('btn-interact').addEventListener('click', () => doInteract());
  $('btn-sprint').addEventListener('pointerdown', (e) => { e.preventDefault(); input.sprintHeld = true; $('btn-sprint').classList.add('active'); });
  const endSprint = () => { input.sprintHeld = false; $('btn-sprint').classList.remove('active'); };
  $('btn-sprint').addEventListener('pointerup', endSprint);
  $('btn-sprint').addEventListener('pointercancel', endSprint);
  $('btn-sprint').addEventListener('pointerleave', endSprint);
  $('cut-skip').addEventListener('click', () => {
    const c = state.cutscene;
    if (!c) return;
    c.t = c.dur;
  });
  $('btn-again').addEventListener('click', () => { $('screen-ending').classList.add('hidden'); startNewGame(false); });
  $('btn-ending-title').addEventListener('click', () => goTitle());
  document.addEventListener('keydown', (e) => {
    if (['Tab', 'Space'].includes(e.code) && state.mode === 'play') e.preventDefault();
    input.keys.add(e.code);
    if (e.code === 'KeyE') doInteract();
    if (e.code === 'KeyF') { if (state.mode === 'play') { state.flashlight = !state.flashlight; updateFlashButton(); } }
    if (e.code === 'KeyM') toggleMuteUi();
  });
  document.addEventListener('keyup', (e) => input.keys.delete(e.code));

  // mouse look with pointer lock on the canvas during play
  const canvas = $('game-canvas');
  canvas.addEventListener('click', () => {
    if (state.mode === 'play' && !isTouch() && document.pointerLockElement !== canvas) {
      canvas.requestPointerLock && canvas.requestPointerLock();
    }
  });
  document.addEventListener('mousemove', (e) => {
    if (document.pointerLockElement === canvas && state.mode === 'play' && !state.player.hidden) {
      state.player.yaw -= e.movementX * 0.0022;
      state.player.pitch = Math.max(-1.1, Math.min(1.1, state.player.pitch - e.movementY * 0.0022));
    }
  });

  // touch look: drag anywhere on the right half of the screen (not on buttons)
  const lookZone = $('look-zone');
  lookZone.addEventListener('pointerdown', (e) => {
    if (state.mode !== 'play') return;
    input.look.active = true; input.look.id = e.pointerId; input.look.lastX = e.clientX; input.look.lastY = e.clientY;
    try { lookZone.setPointerCapture(e.pointerId); } catch (_) {}
    e.preventDefault();
  });
  lookZone.addEventListener('pointermove', (e) => {
    if (!input.look.active || e.pointerId !== input.look.id) return;
    const dx = e.clientX - input.look.lastX, dy = e.clientY - input.look.lastY;
    input.look.lastX = e.clientX; input.look.lastY = e.clientY;
    if (state.player.hidden) return;
    state.player.yaw -= dx * 0.0052;
    state.player.pitch = Math.max(-1.1, Math.min(1.1, state.player.pitch - dy * 0.0045));
  });
  const endLook = (e) => { if (e.pointerId === input.look.id) { input.look.active = false; input.look.id = null; } };
  lookZone.addEventListener('pointerup', endLook);
  lookZone.addEventListener('pointercancel', endLook);

  // joystick (left)
  const joyZone = $('joy-zone'), joyBase = $('joy-base'), joyKnob = $('joy-knob');
  const setKnob = (dx, dy) => { joyKnob.style.transform = `translate(${dx}px, ${dy}px)`; };
  joyZone.addEventListener('pointerdown', (e) => {
    if (state.mode !== 'play') return;
    input.joy.active = true; input.joy.id = e.pointerId;
    const r = joyZone.getBoundingClientRect();
    const cx = e.clientX, cy = e.clientY;
    joyBase.style.left = `${cx - r.left}px`; joyBase.style.top = `${cy - r.top}px`;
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
    setKnob(dx, dy);
    input.joy.x = dx / max; input.joy.y = dy / max;
  });
  const endJoy = (e) => {
    if (e.pointerId !== input.joy.id) return;
    input.joy.active = false; input.joy.id = null; input.joy.x = 0; input.joy.y = 0;
    setKnob(0, 0); joyBase.classList.remove('active');
  };
  joyZone.addEventListener('pointerup', endJoy);
  joyZone.addEventListener('pointercancel', endJoy);
}
function isTouch() { return 'ontouchstart' in window || navigator.maxTouchPoints > 0; }
function toggleMuteUi() {
  const m = audio.toggleMute();
  $('btn-mute').classList.toggle('muted', m);
  $('btn-title-mute').textContent = m ? '소리 켜기' : '소리 끄기';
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
  bindUI();
  updateFlashButton();
  updateHud();
  $('loading').classList.add('hidden');

  if (setupDebugView()) { lastTime = performance.now(); return; }

  // expose hooks for automated E2E & QA
  window.__horror = {
    state, get mode() { return state.mode; },
    get scene() { return scene; }, get camera() { return camera; }, get renderer() { return renderer; },
    school, ghosts: () => state.ghosts, input,
    startNewGame, skipCutscene: () => { if (state.cutscene) state.cutscene.t = state.cutscene.dur; },
    teleport(x, z, yaw) {
      if (!isWalkable(x, z, state.game)) return { ok: false, reason: 'not walkable' };
      state.player.x = x; state.player.z = z;
      if (Number.isFinite(yaw)) state.player.yaw = yaw;
      state.game.position.x = x; state.game.position.z = z; state.game.position.yaw = state.player.yaw;
      return { ok: true };
    },
    lookAt(x, z) { state.player.yaw = Math.atan2(-(x - state.player.x), -(z - state.player.z)); },
    interact: doInteract,
    getTarget: getInteractTarget,
    tryMove(dx, dz) { return moveWithCollision(state.game, state.player.x, state.player.z, dx, dz); },
    setFlashlight(on) { state.flashlight = !!on; updateFlashButton(); },
    setGhostMode(id, mode) { const g = state.ghosts[id]; if (!g) return; g.mode = mode; g.g.root.visible = mode !== 'hidden'; },
    moveGhost(id, x, z, yaw) { const g = state.ghosts[id]; if (!g) return; g.x = x; g.z = z; if (Number.isFinite(yaw)) g.yaw = yaw; g.g.root.position.set(x, 0, z); g.g.root.rotation.y = g.yaw; },
    triggerFinal: startFinalSequence,
    finishCutsceneNow() { if (state.cutscene) state.cutscene.t = state.cutscene.dur; if (state.final) state.final.t = state.final.dur; },
    renderOnce() { renderer.render(scene, camera); },
    hud: { updateHud, toast },
    getPlayer: () => ({ ...state.player }),
    getServerState: () => state.game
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
  const l = $('loading');
  if (l) { l.textContent = '초기화 오류: ' + (e && e.message ? e.message : e); l.classList.remove('hidden'); }
});
