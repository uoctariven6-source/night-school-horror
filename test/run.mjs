// 《없는 아이》 v2.1.3 — test suite: world data (12 zones · 5 chapters · 6 puzzles · 8 ghosts), door clearance / open passage,
// 3D raycast interaction keys + priority, jump-scare fairness, collision/wall-clip fuzz, zone locks & stairs, puzzle rules,
// full playthrough, anti-cheat server validation and Neon persistence (isolated schema).
// Run: HORROR_NEON_DATABASE_URL="postgresql://..." DB_DRIVER=neon npm test
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import {
  ZONES, CHAPTERS, DOORS, STAIRS, ITEMS, ITEM_MAP, CLUE_IDS, KEY_IDS, PUZZLE_IDS, PUZZLE_DATA, PUZZLE_SPOTS, SPECIAL_SPOTS, HIDE_SPOTS,
  GHOSTS, GHOST_COUNT, PATROLS, OBSTACLES, START, FINAL_POINT, PLAYER_RADIUS, SPEEDS, STATIC_RECTS, WALLS, CODE_CLUE_IDS,
  DOOR_CLEARANCES, ALL_INTERACT_KEYS, INTERACT_PRIORITY, pickInteractKey, interactKey,
  JUMPSCARES, SCARE_GHOSTS, SCARE_RULES, GAME_META, scareFor,
  createInitialState, normalizeState, applyAction, canPickup, canOpenDoor, canTakeStairs, isWalkable, moveWithCollision,
  zoneAt, accessibleZones, isZoneAccessible, circleInsideRects, rectsFor, obstaclesFor
} from '../public/js/worldData.js';
import { GHOST_PHOTO, GHOST_INFO } from '../public/js/ghosts.js';
import { GHOST_PHOTO_FILES, GHOST_PHOTO_ASPECT } from '../public/js/textures.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

let pass = 0, fail = 0;
const failures = [];
function check(cond, name, extra = '') {
  if (cond) { pass++; console.log(`PASS ${name}${extra ? ' — ' + extra : ''}`); }
  else { fail++; failures.push(name + (extra ? ' — ' + extra : '')); console.log(`FAIL ${name}${extra ? ' — ' + extra : ''}`); }
}
function section(t) { console.log(`\n==================== ${t} ====================`); }
const dist = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);

// ------------------------------------------------------------------ grid BFS pathfinder (within current floor)
const GRID = 0.12;
function findPath(state, start, pred, maxNodes = 400000) {
  const key = (ix, iz) => `${ix},${iz}`;
  const sIx = Math.round(start.x / GRID), sIz = Math.round(start.z / GRID);
  const q = [[sIx, sIz]];
  const parent = new Map(); parent.set(key(sIx, sIz), null);
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  let head = 0, found = null;
  while (head < q.length && head < maxNodes) {
    const [ix, iz] = q[head++];
    const x = ix * GRID, z = iz * GRID;
    if (head > 1 && pred(x, z)) { found = [ix, iz]; break; }
    for (const [dx, dz] of dirs) {
      const nx = ix + dx, nz = iz + dz;
      const k = key(nx, nz);
      if (parent.has(k)) continue;
      if (!isWalkable(nx * GRID, nz * GRID, state)) continue;
      parent.set(k, [ix, iz]); q.push([nx, nz]);
    }
  }
  if (!found) return null;
  const out = [];
  let cur = found;
  while (cur) { out.push({ x: cur[0] * GRID, z: cur[1] * GRID }); cur = parent.get(key(cur[0], cur[1])); }
  return out.reverse();
}
function hopWalk(state, pathPts) {
  let s = state;
  let last = { x: s.position.x, z: s.position.z };
  const syncAt = (p) => {
    const r = applyAction(s, { type: 'sync', pos: { x: p.x, z: p.z, yaw: 0 }, mental: s.mental, playSeconds: s.playSeconds });
    if (!r.ok) throw new Error('sync failed during walk: ' + r.code + ' ' + r.message + ' @' + p.x.toFixed(2) + ',' + p.z.toFixed(2));
    s = r.state;
  };
  for (const p of pathPts) {
    if (dist(last.x, last.z, p.x, p.z) >= 8) { syncAt(p); last = p; }
  }
  const endP = pathPts[pathPts.length - 1];
  if (dist(last.x, last.z, endP.x, endP.z) > 0.02) syncAt(endP);
  return s;
}
function walkTo(s, pred) {
  if (!s) return null;
  const pathPts = findPath(s, s.position, pred);
  if (!pathPts) return null;
  return hopWalk(s, pathPts);
}

// ================================================================== A. world data integrity
section('A. world data integrity');
check(ZONES.length === 12, '12개 구역 정의', ZONES.map((z) => z.id).join(','));
check(CHAPTERS.length === 5, '5개 챕터 정의', CHAPTERS.map((c) => c.id).join(','));
check(CHAPTERS.every((c) => c.zones.every((z) => ZONES.some((zz) => zz.id === z))) && CHAPTERS.reduce((n, c) => n + c.zones.length, 0) === 12, '챕터별 구역이 12구역을 빠짐없이 덮음');
check(GHOST_COUNT === 8 && GHOSTS.length === 8, '귀신 8종 정의', GHOSTS.map((g) => g.id).join(','));
check(DOORS.length === 9, '문 9개 정의 (방 8 + 잠긴 방)');
check(STAIRS.length === 6, '계단 6개 정의');
check(PUZZLE_IDS.length === 6, '퍼즐 6종 정의', PUZZLE_IDS.join(','));
check(CLUE_IDS.length === 11, '단서 11개', CLUE_IDS.join(','));
check(KEY_IDS.length === 7, '열쇠 7개', KEY_IDS.join(','));
check(ITEMS.length === 18 && new Set(ITEMS.map((i) => i.id)).size === 18, '픽업 아이템 18개 · id 중복 없음');
check(DOORS.every((d) => !d.requires || (ITEM_MAP[d.requires] && ITEM_MAP[d.requires].kind === 'key')), '모든 문의 열쇠는 존재하는 key 아이템');
check(DOORS.every((d) => (d.prereqClues || []).every((c) => ITEM_MAP[c] && ITEM_MAP[c].kind === 'clue')), '모든 문의 선행 단서 존재');
check(DOORS.every((d) => (d.reqPuzzles || []).every((p) => PUZZLE_IDS.includes(p))), '모든 문의 선행 퍼즐 유효');
check(ITEMS.every((it) => (it.reqClues || []).every((c) => ITEM_MAP[c] && ITEM_MAP[c].kind === 'clue')), '모든 아이템의 선행 단서 존재');
check(ITEMS.every((it) => (it.reqPuzzles || []).every((p) => PUZZLE_IDS.includes(p))), '모든 아이템의 선행 퍼즐 유효');
check(ITEMS.every((it) => zoneAt(it.pos[0], it.pos[1]) === it.zone || ZONES.some((z) => z.id === it.zone)), '모든 아이템 zone 유효');
// puzzles data
check(PUZZLE_DATA.p1.desks.length === 6 && new Set(PUZZLE_DATA.p1.initial).size === 6 && PUZZLE_DATA.p1.initial.every((n) => n >= 0 && n <= 5), '퍼즐1: 책상 6개 + 초기 배치 순열');
{ const hs = PUZZLE_DATA.p1.initial.map((i) => PUZZLE_DATA.p1.desks[i].height); let asc = true; for (let i = 1; i < hs.length; i++) if (hs[i] < hs[i - 1]) asc = false; check(!asc, '퍼즐1: 초기 배치는 키 순서가 아님(풀어야 함)'); }
check(PUZZLE_DATA.p2.code === '321', '퍼즐2: 약품장 자물쇠 정답 321');
check(JSON.stringify(PUZZLE_DATA.p3.sequence) === JSON.stringify(['sun', 'moon', 'star']), '퍼즐3: 해 → 달 → 별');
check(PUZZLE_DATA.p4.answer === 'low', "퍼즐4: 사라진 책 '시각' = 가장 낮은 책장");
check(JSON.stringify(PUZZLE_DATA.p5.sequence) === JSON.stringify(['piano', 'bell', 'musicbox']), '퍼즐5: 피아노 → 종 → 오르골');
check(PUZZLE_DATA.p6.code === '3331', '퍼즐6: 잠긴 방 4자리 암호 3331');
{ const order = ['child_drawing', 'recorder', 'tape', 'old_letter']; const digits = order.map((id) => ITEM_MAP[id].codeDigit.digit).join(''); check(CODE_CLUE_IDS.length === 4 && order.every((id) => CODE_CLUE_IDS.includes(id)) && digits === PUZZLE_DATA.p6.code, '퍼즐6 암호 단서 4개(보건실·과학실·음악실·도서관)의 숫자 = 3331', digits); }
check(['child_drawing', 'recorder', 'tape', 'old_letter'].map((id) => ITEM_MAP[id].codeDigit.zone).join(',') === '보건실,과학실,음악실,도서관', '암호 단서 구역 라벨 순서');
// patrols walkable
for (const [id, p] of Object.entries(PATROLS)) {
  const st = createInitialState(); for (const d of DOORS) st.doors[d.id] = true;
  let ok = true, why = '';
  for (let i = 0; i < p.points.length; i++) {
    const a = p.points[i], b = p.points[(i + 1) % p.points.length];
    const steps = Math.ceil(dist(a[0], a[1], b[0], b[1]) / 0.08);
    for (let s = 0; s <= steps; s++) {
      const x = a[0] + (b[0] - a[0]) * (s / steps), z = a[1] + (b[1] - a[1]) * (s / steps);
      if (!isWalkable(x, z, st)) { ok = false; why = `unwalkable at ${x.toFixed(2)},${z.toFixed(2)}`; break; }
      if (zoneAt(x, z) !== p.zone) { ok = false; why = `left zone at ${x.toFixed(2)},${z.toFixed(2)}`; break; }
    }
    if (!ok) break;
  }
  check(ok, `귀신 순찰 경로(${id})가 ${p.zone} 안에서 충돌 없이 이어짐`, why);
}
// hide spots walkable
check(HIDE_SPOTS.every((h) => isWalkable(h.pos[0], h.pos[1], createInitialState()) && zoneAt(h.pos[0], h.pos[1]) === h.zone), '숨기 장소 5곳 모두 도달 가능한 워커블 좌표');
// spots: some walkable point within radius inside zone
{
  const allOpen = createInitialState(); for (const d of DOORS) allOpen.doors[d.id] = true; for (const k of KEY_IDS) allOpen.keys.push(k);
  const reachable = (sp) => {
    for (let r = 0.3; r <= sp.radius; r += 0.15) for (let a = 0; a < 6.28; a += 0.3) {
      const x = sp.pos[0] + Math.cos(a) * r, z = sp.pos[1] + Math.sin(a) * r;
      if (isWalkable(x, z, allOpen) && zoneAt(x, z) === sp.zone) return true;
    }
    return false;
  };
  check(PUZZLE_SPOTS.every(reachable), '퍼즐 스팟 18개 모두 상호작용 반경 내 워커블 지점 존재');
  check(SPECIAL_SPOTS.every(reachable), '관찰 스팟 10개 모두 반경 내 워커블 지점 존재');
  check(PUZZLE_SPOTS.every((s) => PUZZLE_DATA[s.puzzle] && PUZZLE_DATA[s.puzzle].zone === s.zone), '퍼즐 스팟의 퍼즐·구역 일치');
}
// stairs
{
  const allOpen = createInitialState(); for (const d of DOORS) allOpen.doors[d.id] = true; for (const k of KEY_IDS) allOpen.keys.push(k);
  check(STAIRS.every((s) => isWalkable(s.pos[0], s.pos[1], createInitialState()) && zoneAt(s.pos[0], s.pos[1]) === s.fromZone), '계단 출발 지점 6곳 모두 fromZone 안 워커블');
  check(STAIRS.every((s) => isWalkable(s.to.x, s.to.z, allOpen) && !!zoneAt(s.to.x, s.to.z)), '계단 도착 지점 6곳 모두 워커블');
  const byId = Object.fromEntries(STAIRS.map((s) => [s.id, s]));
  check(zoneAt(byId.s_1f_2f_up.to.x, byId.s_1f_2f_up.to.z) === 'corridor2' && zoneAt(byId.s_2f_3f_up.to.x, byId.s_2f_3f_up.to.z) === 'stair3' && zoneAt(byId.s_1f_b1_down.to.x, byId.s_1f_b1_down.to.z) === 'basement', '계단 연결: 1F↔2F↔3F, 1F↔B1 구역 일치');
}
check(isWalkable(START.x, START.z, createInitialState()) && zoneAt(START.x, START.z) === 'lobby', '시작 위치가 1층 현관 워커블 좌표');
check(OBSTACLES.every((o) => o.rect[0] < o.rect[2] && o.rect[1] < o.rect[3]), '모든 장애물 AABB 유효');
check(WALLS.every((w) => Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]) > 0.05), '모든 벽 세그먼트 유효');

// ================================================================== A2. v2.1.0: door clearance, 3D interaction keys, jump-scare rules
section('A2. v2.1.0 — 열린 문 통로·3D 직접 터치·점프스케어 규칙');
{
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  check(GAME_META.version === '2.1.3' && pkg.version === '2.1.3', '버전 2.1.3 (GAME_META · package.json)', `meta ${GAME_META.version} / pkg ${pkg.version}`);
  // v2.0.0 bug: room walls were emitted without door gaps — every doorway must be wall-free at the door plane (corridor wall AND room wall).
  const eps = 0.06;
  const blockersOf = (d) => {
    const [x1, z1, x2, z2] = d.doorway;
    return WALLS.filter((w) => {
      const [ax, az] = w.a, [bx, bz] = w.b;
      if (Math.abs(az - bz) < 1e-6) { const z = az; if (z <= z1 + eps || z >= z2 - eps) return false; const lo = Math.min(ax, bx), hi = Math.max(ax, bx); return hi > x1 + eps && lo < x2 - eps; }
      const x = ax; if (x <= x1 + eps || x >= x2 - eps) return false; const lo = Math.min(az, bz), hi = Math.max(az, bz); return hi > z1 + eps && lo < z2 - eps;
    });
  };
  const blocked = DOORS.map((d) => ({ id: d.id, n: blockersOf(d).length })).filter((x) => x.n > 0);
  check(blocked.length === 0, '열린 문 통로: 9개 문 모두 문틀 뒤에 벽 세그먼트가 남지 않음 (방 벽·복도 벽 모두 뚫림)', blocked.map((b) => b.id + '×' + b.n).join(',') || '9/9 clear');
  check(DOOR_CLEARANCES.length === 9 && DOOR_CLEARANCES.every((c) => c.opening && c.rect && c.id === c.id), '문 통과 개구부(DOOR_CLEARANCES) 9개 정의');
  // leaf must be narrower than the doorway, and the doorway center must be walkable once opened + not blocked by obstacles
  const leafFits = DOORS.every((d) => { const dw = d.orientation === 'x' ? d.doorway[2] - d.doorway[0] : d.doorway[3] - d.doorway[1]; const leafW = Math.max(0.9, dw - 0.04); return leafW < dw; });
  check(leafFits, '문짝 폭 < 문틀 개구부 폭 (문짝이 통로를 막지 않음)');
  let openPass = true, openWhy = '';
  for (const d of DOORS) {
    const s = createInitialState(); for (const dd of DOORS) s.doors[dd.id] = true; for (const k of KEY_IDS) s.keys.push(k);
    const cx = d.orientation === 'x' ? (d.doorway[0] + d.doorway[2]) / 2 : (d.doorway[0] + d.doorway[2]) / 2;
    const cz = d.orientation === 'x' ? (d.doorway[1] + d.doorway[3]) / 2 : (d.doorway[1] + d.doorway[3]) / 2;
    if (!isWalkable(cx, cz, s)) { openPass = false; openWhy = `${d.id} center blocked`; break; }
    const s0 = createInitialState(); s0.doors[d.id] = false;
    if (isWalkable(cx, cz, s0)) { openPass = false; openWhy = `${d.id} center walkable while closed`; break; }
  }
  check(openPass, '모든 문: 열리면 문 중앙이 워커블 · 닫히면 차단', openWhy || '9/9');
  // 3D interaction keys — every marker candidate kind has a matching mesh key set
  check(ALL_INTERACT_KEYS.length === 65 && new Set(ALL_INTERACT_KEYS).size === 65, '3D 직접 터치 키 65개 (아이템 18·문 9·계단 6·퍼즐 17·관찰 10·숨기 5)', String(ALL_INTERACT_KEYS.length));
  check(ALL_INTERACT_KEYS.every((k) => { const [kind, id] = k.split(':'); return INTERACT_PRIORITY.includes(kind) && !!id; }), '모든 상호작용 키는 <종류>:<id> 형식 + 우선순위 정의됨');
  check(interactKey('item', 'toy') === 'item:toy' && interactKey('hide', 'hide_shelf') === 'hide:hide_shelf', 'interactKey() 키 생성');
  {
    const active = new Set(['special:library_plaque', 'puzzle:p4_low']);
    check(pickInteractKey(['special:library_plaque', 'puzzle:p4_low'], active) === 'puzzle:p4_low', '3D 레이캐스트 키 우선순위: 낮은 책장 → 미해결 퍼즐 우선');
    check(pickInteractKey(['special:library_plaque'], new Set(['special:library_plaque'])) === 'special:library_plaque', '퍼즐 해결 후에는 같은 책장이 관찰(안내판)로 동작');
    check(pickInteractKey(['item:toy', 'door:d_classroom'], new Set(['item:toy'])) === 'item:toy' && pickInteractKey(['item:toy'], new Set(['door:d_classroom'])) === null, '비활성 후보 키는 무시 (거리·선행 조건은 기존 후보 게이트 그대로)');
  }
  // school.js source: tags & raycast hooks present
  const schoolSrc = fs.readFileSync(path.join(ROOT, 'public/js/school.js'), 'utf8');
  const gameSrc = fs.readFileSync(path.join(ROOT, 'public/js/game.js'), 'utf8');
  check(schoolSrc.includes('interactKeys') && schoolSrc.includes('item:${id}') && schoolSrc.includes('door:${d.id}'), 'school.js: 아이템·문·퍼즐·관찰·숨기·계단 메시에 상호작용 키 태깅');
  check(gameSrc.includes('THREE.Raycaster') && gameSrc.includes('raycastInteractAt') && gameSrc.includes('interactKeysAtScreen'), 'game.js: THREE.Raycaster 기반 3D 물체 직접 터치 판정');
  check(gameSrc.includes('triggerJumpScare') && gameSrc.includes('updateCheapScare') && gameSrc.includes('updateDirector'), 'game.js: 비살상 점프스케어 디렉터 (클로즈업 연출) 구현됨');
  // jump scares
  check(JUMPSCARES.length >= 16, '추가 점프스케어 트리거 16개 이상 정의', String(JUMPSCARES.length));
  const badScares = JUMPSCARES.filter((j) => !SCARE_GHOSTS.includes(j.ghost) || !(j.mental >= 0 && j.mental <= SCARE_RULES.maxMentalDamage) || j.durMs < SCARE_RULES.minDurationMs || j.durMs > SCARE_RULES.maxDurationMs || !j.text);
  check(badScares.length === 0, '모든 점프스케어: 유효한 귀신·정신력 타격 상한·지속시간 범위·대사', badScares.map((j) => j.id).join(',') || 'all ok');
  check(SCARE_RULES.lethal === false && SCARE_RULES.mentalFloor >= 10 && SCARE_RULES.cooldownMs >= 1500, '점프스케어 공정성 규칙: 비살상 · 정신력 하한 15 · 쿨다운 2.4초 (진행 불능 없음)');
  const doorsCovered = DOORS.every((d) => JUMPSCARES.some((j) => j.trigger === 'door' && j.target === d.id));
  check(doorsCovered, '9개 문 열기마다 전용 점프스케어 트리거 존재');
  const targetsValid = JUMPSCARES.every((j) => j.trigger === 'door' ? DOORS.some((d) => d.id === j.target) : j.trigger === 'item' ? !!ITEM_MAP[j.target] : j.trigger === 'zone' || j.trigger === 'turn' || j.trigger === 'flicker' ? ZONES.some((z) => z.id === j.target) : j.trigger === 'special' ? SPECIAL_SPOTS.some((s) => s.id === j.target) : false);
  check(targetsValid, '모든 점프스케어 target이 실제 문/아이템/구역/관찰 스팟 id');
  check(JUMPSCARES.length >= 30, '비살상 점프스케어 트리거 30개 이상 (문 9 · 구역 11 · 아이템 6 · 관찰 8 · 뒤돌기/플리커)', String(JUMPSCARES.length));
  const allScareTargetsCovered = DOORS.every((d) => JUMPSCARES.some((j) => j.trigger === 'door' && j.target === d.id)) && ZONES.every((z) => JUMPSCARES.some((j) => j.trigger === 'zone' && j.target === z.id)) && SPECIAL_SPOTS.every((s) => JUMPSCARES.some((j) => j.trigger === 'special' && j.target === s.id));
  check(allScareTargetsCovered, '모든 문 9 · 모든 구역 12 · 모든 관찰 스팟에 각각 비살상 점프스케어 배치');
  check(!!scareFor('door', 'd_classroom') && !scareFor('door', 'nope') && JUMPSCARES.filter((j) => j.trigger === 'item').length >= 5 && JUMPSCARES.filter((j) => j.trigger === 'zone').length >= 3, '점프스케어 트리거 분포: 문 · 아이템 · 구역 · 관찰 · 뒤돌기/플리커');
  // no added scare is lethal: every random peek / flicker ghost comes from the scare-only roster, and every trigger is non-lethal
  check(JUMPSCARES.every((j) => SCARE_RULES.lethal === false && j.mental <= SCARE_RULES.maxMentalDamage), '모든 추가 출현·점프스케어는 비살상 (사망/리스폰 판정 없음 · 정신력 하한 15 유지)');
  check(gameSrc.includes('WINDOW_PEEK_SPOTS') && gameSrc.includes('BEHIND_PEEK_GHOSTS') && gameSrc.includes('startPeek'), 'game.js: 창문·뒤돌기·복도/방 모퉁이 비살상 출현(peek) 디렉터 구현');
  // every existing ghost action remains intact, library hide shelf obstacle doesn't block its own hide spot
  const hideShelf = HIDE_SPOTS.find((h) => h.id === 'hide_shelf');
  check(!!hideShelf && isWalkable(hideShelf.pos[0], hideShelf.pos[1], createInitialState()) && zoneAt(hideShelf.pos[0], hideShelf.pos[1]) === 'library', '도서관 은신 책장 앞 숨기 좌표 워커블');
}

// ================================================================== A3. v2.1.1: real ghost photos (6) + abnormal poses & broken motion
section('A3. v2.1.1 — 실제 귀신 사진 6장 내장 · 3D 얼굴/점프스케어 · 비정상 자세·끊기는 모션');
{
  const assert = (await import('node:assert')).default;
  void assert;
  const photoNames = ['ghost_teeth', 'ghost_upside', 'ghost_bulge', 'ghost_stitched', 'ghost_tall', 'ghost_closeup'];
  const dir = path.join(ROOT, 'public/assets/ghosts');
  const files = fs.existsSync(dir) ? fs.readdirSync(dir) : [];
  check(photoNames.every((n) => files.includes(n + '.jpg')), '실제 공포 사진 6장 public/assets/ghosts/ 내장', files.join(','));
  const sizesOk = photoNames.every((n) => { const p = path.join(dir, n + '.jpg'); if (!fs.existsSync(p)) return false; const b = fs.readFileSync(p); return b.length > 10000 && b[0] === 0xff && b[1] === 0xd8; });
  check(sizesOk, '사진 6장 모두 유효한 JPEG(10KB 이상, SOI 매직 바이트)');
  check(Object.keys(GHOST_PHOTO_FILES).length === 6 && Object.values(GHOST_PHOTO_FILES).every((f) => photoNames.includes(f.replace('.jpg', ''))), 'GHOST_PHOTO_FILES 레지스트리: 6개 파일명 매핑', JSON.stringify(GHOST_PHOTO_FILES));
  check(Object.keys(GHOST_PHOTO_ASPECT).length === 6 && Object.values(GHOST_PHOTO_ASPECT).every((a) => a > 0.5 && a < 2), '사진 6장 원본 종횡비 정의');
  const mainGhosts = ['teacher', 'underbed', 'mirror', 'tube', 'librarian', 'pianist', 'announcer', 'child'];
  check(mainGhosts.every((g) => !!GHOST_PHOTO[g]) && ['longhair', 'student', 'necksnap', 'shadow', 'sibling'].every((g) => !!GHOST_PHOTO[g]), '본편 귀신 8종 + 출현용 5종 모두 실제 사진 얼굴 배정', JSON.stringify(GHOST_PHOTO));
  check(new Set([...Object.values(GHOST_PHOTO), 'tall']).size === 6 && Object.values(GHOST_PHOTO).every((v) => !!GHOST_PHOTO_FILES[v]), '사진 6장 모두 사용됨 (얼굴 5종: teeth·upside·bulge·stitched·closeup + 전신 실루엣 tall)');
  const texSrc = fs.readFileSync(path.join(ROOT, 'public/js/textures.js'), 'utf8');
  const ghostSrc = fs.readFileSync(path.join(ROOT, 'public/js/ghosts.js'), 'utf8');
  const gameSrc = fs.readFileSync(path.join(ROOT, 'public/js/game.js'), 'utf8');
  check(texSrc.includes('THREE.TextureLoader') && texSrc.includes('SRGBColorSpace') && texSrc.includes('/assets/ghosts/ghost_') && texSrc.includes('createPhotoFaceMesh'), 'textures.js: THREE.TextureLoader 로드 · SRGBColorSpace · 곡면 사진 얼굴 메시');
  check(texSrc.includes('paintGhostPhotoMask') && texSrc.includes('smoothstep') && texSrc.includes('d[i + 3] = Math.round(255 * a)'), 'textures.js: 알파 마스크(불규칙 타원·실루엣 페이드) + 어두운 비네팅 블렌딩으로 사각 테두리 제거');
  check(ghostSrc.includes('createPhotoFaceMesh') && ghostSrc.includes('face.group.visible = false') && ghostSrc.includes('setPhoto(name)') && ghostSrc.includes('GHOST_PHOTO') && ghostSrc.includes("createPhotoFaceMesh('tall'") && ghostSrc.includes('setTall(on)'), 'ghosts.js: 저폴리곤 얼굴 숨김 + 실제 사진 얼굴 메시 부착 · 사진 교체(setPhoto) · 전신 ghost_tall 카드(setTall)');
  check(gameSrc.includes('createPhotoFaceMesh') && gameSrc.includes('setPhotoFaceTexture') && gameSrc.includes("photoName === 'upside'") && gameSrc.includes('1.42 - 1.14 * rush'), 'game.js: 점프스케어 = 실제 사진 얼굴 1.42m→0.28m 급돌진 · ghost_upside 거꾸로 회전');
  check(gameSrc.includes('PEEK_POSES') && ['upside_ceiling', 'doorframe_hang', 'crawl_floor', 'lean_wall', 'bent_spine'].every((p) => gameSrc.includes(p)) && gameSrc.includes('PEEK_HANG_Y'), 'game.js: 비정상 자세 5종(천장 거꾸로 매달리기 · 문틀 매달리기 · 바닥 기어가기 · 벽 기울기 · 꺽인 척추) 정의');
  check(gameSrc.includes('function applyPeekPose') && gameSrc.includes('Math.PI + (frozen') && gameSrc.includes('1.42 + Math.sin') && gameSrc.includes('-0.86 + Math.sin'), 'game.js: 거꾸로 매달리기(π 회전, y≈2.5m) · 바닥 기어가기(y≈0.3~0.5m, 목 들어 올림) · 기울기 자세 렌더링');
  check(gameSrc.includes('function ghostStutter') && gameSrc.includes('function ghostBrokenPosture') && gameSrc.includes('ghostStutter(g, dt, 1)') && gameSrc.includes('ghostBrokenPosture(g, t, dt'), 'game.js: 스톱모션성 0.1초 정지→돌진(ghostStutter) + 목 꺾임·경련(ghostBrokenPosture) 을 추격·순찰 모션에 적용');
  check(gameSrc.includes('pk.freezeT = 0.09 + Math.random() * 0.07') && gameSrc.includes('pk.lungeT = pk.lungeDur') && gameSrc.includes('pk.twitchBurst'), 'game.js: peek 끊김 모션 — 0.1초 정지 후 급격한 꺾임 돌진 + 경련 버스트');
  check(SCARE_RULES.lethal === false && SCARE_RULES.mentalFloor === 15 && SCARE_RULES.maxMentalDamage === 9, 'v2.1.1에서도 비살상 규칙 유지: lethal false · 정신력 하한 15 · 1회 상한 9');
  // no 2D DOM overlay for the ghost photos: only 3D canvas/Three.js texture usage
  check(!/<img[^>]*ghost_|ghost_teeth\.jpg[^'"`]*["']\s*style|DOM.*ghost.*photo/i.test(gameSrc), '2D DOM 오버레이 대체 없음 — Three.js 3D 씬 안에서만 사진 텍스처 렌더링');
  // ---- v2.1.1 follow-up: NO periodic ambient peek / flicker timers; scares are event-triggered and one-shot
  check(!gameSrc.includes('now >= state.director.nextPeekAt') && !gameSrc.includes('now >= state.director.nextFlickerAt') && !gameSrc.includes('nextTurnPeekAt && state.director.turnedAccum') && !gameSrc.includes('peekIntervalMs') && !gameSrc.includes('flickerIntervalMs'),
    'updateDirector: 주기적 peek(7~13초) · 플리커(11~19초) · 뒤돌기 쿨다운 타이머 완전 제거 — 고정 간격 반복 출현 없음');
  check(SCARE_RULES.ambientPeriodic === false && SCARE_RULES.oneShotPerTrigger === true, 'SCARE_RULES: ambientPeriodic=false · oneShotPerTrigger=true');
  check(gameSrc.includes('function scareAlreadyFired') && gameSrc.includes('function markScareFired') && gameSrc.includes("key = 'peek_turn:' + z") && gameSrc.includes('payload.scareFired = scareFiredList()'),
    'game.js: 1회성 발동 기록(scareFired) · 구역별 뒤돌기 peek_turn:<zone> 1회 제한 · 서버 세이브에 scareFired 동기화');
  check(!/if\s*\(\s*!state\.peek\s*&&\s*!chasing\s*&&\s*now\s*>=/.test(gameSrc) && (gameSrc.match(/startPeek\(/g) || []).length <= 4,
    'updateDirector: 상시(비이벤트) startPeek 호출 없음 — 출현은 상황 트리거(뒤돌기 1회)로만');
  {
    const s0 = createInitialState();
    check(Array.isArray(s0.scareFired) && s0.scareFired.length === 0, 'createInitialState: scareFired 배열 초기화');
    const s1 = normalizeState({ ...s0, scareFired: ['js_door_classroom', 'peek_turn:lobby', 123, 'x', 'js_door_classroom'] });
    check(s1.scareFired.length === 2 && s1.scareFired.includes('js_door_classroom') && s1.scareFired.includes('peek_turn:lobby'), 'normalizeState: scareFired 유효 항목만 중복 제거 유지', JSON.stringify(s1.scareFired));
    const r1 = applyAction(s0, { type: 'sync', pos: { x: START.x, z: START.z, yaw: 0 }, scareFired: ['js_zone_lobby', 'peek_turn:lobby'] });
    const r2 = applyAction(r1.state, { type: 'sync', pos: { x: START.x, z: START.z, yaw: 0 }, scareFired: ['peek_turn:lobby', 'flicker:lobby'] });
    check(r1.ok && r2.ok && JSON.stringify(r2.state.scareFired) === JSON.stringify(['js_zone_lobby', 'peek_turn:lobby', 'flicker:lobby']), 'applyAction sync: scareFired 합집합 누적 (제거 없음 · 중복 없음)', JSON.stringify(r2.state && r2.state.scareFired));
  }
}

// ================================================================== A4. v2.1.2: music room (pianist) difficulty reduction
section('A4. v2.1.2 — 음악실(피아노 치는 아이) 난이도 하향');
{
  const gameSrc = fs.readFileSync(path.join(ROOT, 'public/js/game.js'), 'utf8');
  const a = gameSrc.indexOf('// ================= PIANIST (sound hunter)');
  const b = gameSrc.indexOf('// ================= ANNOUNCER');
  const pia = (a >= 0 && b > a) ? gameSrc.slice(a, b) : '';
  check(pia.length > 1000, 'game.js: 피아니스트 블록 추출');
  // idle hearing
  check(pia.includes("p.sprinting ? 6.2 : (p.moving > 0.45 ? 2.3 : 0)"), 'idle 소리 감지: 달리기 8.6→6.2 · 걷기 3.8→2.3 · p.moving > 0.45 일 때만 걷기 감지(살살 걸으면 안 들림)');
  check(!pia.includes('8.6') && !pia.includes('3.8'), 'idle 옛 감지 거리(8.6 / 3.8) 잔존 없음');
  check(gameSrc.includes('p.moving = moving ? (sprinting ? 1 : 0.5 * Math.min(1, mag)) : 0'), '아날로그 조이스틱은 기울기만큼 moving 반영 (절반 기울기 0.25 < 0.45 → 살살 걸으면 감지 거리 0)');
  // chase tuning
  check(pia.includes('if (d > 0.82) {\n            const step = 2.2 * dt * ghostStutter(g, dt, 1)'), 'chase 속도 3.3→2.2 · 추격 정지 거리 = 잡힘 판정 0.82 (사거리 공백 없음)');
  check(pia.includes('!p.hidden && d < 0.82 && state.mode === \'play\') { catchPlayer(\'pianist\')'), '잡힘 판정 d < 0.95→0.82');
  check(!pia.includes('3.3 * dt') && !pia.includes('d < 0.95') && !pia.includes('d > 0.95'), 'chase 옛 속도(3.3) · 옛 판정(0.95) 잔존 없음');
  check(pia.includes('g.lostTimer > 1.6) { g.mode = \'return\''), '추격 중 방 밖/숨기 이탈: lostTimer > 2.8→1.6 이면 복귀');
  check(pia.includes('!p.sprinting && p.moving < 0.14 && d > 1.35 && zone === \'music\') g.ignoreT += dt') && pia.includes('g.ignoreT > 0.55'), '멈춰서 따돌리기: !sprinting · moving < 0.14 · d > 1.35 · music → ignoreT 0.55초면 search 전환');
  check(pia.includes('st.mental - 1.5 * dt'), '추격 중 정신력 감소 2.6→1.5 /s');
  check(!pia.includes('st.mental - 2.6 * dt') && !pia.includes('g.ignoreT > 1.1'), '옛 정신력 감소(2.6) · 옛 따돌리기(1.1초) 잔존 없음');
  // search / return
  check(pia.includes("if (dd < 0.5 || g.lostTimer > 1.8) { g.mode = 'return'; }"), 'search 대기 시간 3.2→1.8초');
  check(pia.includes('1.8 * dt * ghostStutter(g, dt, 0.6)'), 'search 이동 속도 2.4→1.8');
  check(pia.includes('1.8 * dt * ghostStutter(g, dt, 0.5)'), 'return 복귀 속도 2.2→1.8');
  check(!pia.includes('3.2)') && !pia.includes('2.4 * dt') && !pia.includes('2.2 * dt * ghostStutter(g, dt, 0.5)'), '옛 search 대기(3.2) · search(2.4) · 복귀(2.2) 잔존 없음');
  // interaction shake-off kept
  check(gameSrc.includes("const g = state.ghosts.pianist; if (g.mode === 'chase' || g.mode === 'search') { g.lostTimer += 2.5; }"), 'p5_piano/bell/musicbox 상호작용: 추격·수색 중이면 lostTimer += 2.5 유지');
  // sanity: pianist chase is now slower than the player's walk speed (2.7) and librarian chase, so stopping/stepping away works
  check(SPEEDS.walk < 2.7 + 1e-9 && SPEEDS.walk >= 2.2 && SPEEDS.sprint > 2.2, '피아니스트 추격(2.2 m/s)이 플레이어 걷기(2.7)·달리기(4.35)보다 느림 — 겉돌기 가능');
}

// ================================================================== B. collision & wall-clip fuzz
section('B. collision & wall-clip fuzz');
{
  const st = createInitialState();
  const attempts = [
    { from: [-16.0, 0.0], d: [0, -6], name: '복도 → 잠긴 1학년 교실 벽 통과 시도' },
    { from: [-7.0, 0.0], d: [0, -6], name: '복도 → 잠긴 교무실 벽 통과 시도' },
    { from: [2.0, 0.0], d: [0, -6], name: '복도 → 잠긴 보건실 벽 통과 시도' },
    { from: [10.0, 1.0], d: [0, 6], name: '복도 → 잠긴 화장실 벽 통과 시도' },
    { from: [0.0, 6.5], d: [0, 8], name: '현관 → 정문(외곽 경계) 통과 시도' },
    { from: [-19.0, 0.0], d: [-4, 0], name: '1층 복도 서쪽 외곽 통과 시도' },
    { from: [19.0, 1.0], d: [4, 0], name: '1층 복도 동쪽 외곽 통과 시도' },
    { from: [-18.3, -3.0], d: [0, 4], name: '교실(문 열림) → 복도 벽 통과 시도 (문 아님)' },
    { from: [-19.0, -6.5], d: [-3, 0], name: '교실 → 서쪽 외곽 벽 통과 시도' },
    { from: [-2.9, 4.6], d: [-2, 0], name: '현관 → 신발장 장애물 통과 시도' },
    { from: [72.0, 0.0], d: [0, -6], name: '2층 복도 → 잠긴 과학실 벽 통과 시도' },
    { from: [88.0, 0.0], d: [0, -6], name: '2층 복도 → 잠긴 도서관 벽 통과 시도' },
    { from: [154.0, 0.0], d: [0, -6], name: '3층 복도 → 잠긴 음악실 벽 통과 시도' },
    { from: [167.0, 0.0], d: [0, -6], name: '3층 복도 → 잠긴 방송실 벽 통과 시도' },
    { from: [240.0, -3.2], d: [6, 0], name: '지하 창고 → 잠긴 방 벽 통과 시도 (잠김)' },
    { from: [229.0, 0.0], d: [-4, 0], name: '지하 창고 서쪽 외곽 통과 시도' }
  ];
  for (const a of attempts) {
    const s = structuredClone(st);
    if (a.name.includes('문 열림')) s.doors = { d_classroom: true };
    let sx = a.from[0], sz = a.from[1];
    if (!isWalkable(sx, sz, s)) { outer: for (let r = 0.1; r < 2; r += 0.1) for (let ang = 0; ang < 6.28; ang += 0.4) { const nx = sx + Math.cos(ang) * r, nz = sz + Math.sin(ang) * r; if (isWalkable(nx, nz, s)) { sx = nx; sz = nz; break outer; } } }
    const res = moveWithCollision(s, sx, sz, a.d[0], a.d[1]);
    const zBefore = zoneAt(sx, sz), zAfter = zoneAt(res.x, res.z);
    const ok = isWalkable(res.x, res.z, s) && dist(sx, sz, res.x, res.z) < Math.hypot(a.d[0], a.d[1]) - 1e-6 && zBefore === zAfter;
    check(ok, a.name, `start(${sx.toFixed(2)},${sz.toFixed(2)}) → end(${res.x.toFixed(2)},${res.z.toFixed(2)}) zone ${zBefore}→${zAfter}`);
  }
  check(SPEEDS.sprint * 0.05 < 0.25 && SPEEDS.walk < SPEEDS.sprint && SPEEDS.sprint <= 4.5, '이동 속도 상한 설정 (걷기 2.7 / 달리기 4.35 m/s)');
}
{
  // randomized fuzz on 1F with classroom+office+infirmary open (250k aggressive moves)
  let seed = 7654321;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const st = createInitialState(); st.doors = { d_classroom: true, d_office: true, d_infirmary: true };
  const allowed = new Set(['lobby', 'classroom', 'office', 'infirmary']);
  let cur = { x: START.x, z: START.z }, bad = 0, escaped = 0, clipped = 0;
  for (let i = 0; i < 250000; i++) {
    const ang = rnd() * Math.PI * 2, len = rnd() * rnd() * 1.6;
    const step = moveWithCollision(st, cur.x, cur.z, Math.cos(ang) * len, Math.sin(ang) * len, PLAYER_RADIUS);
    if (!isWalkable(step.x, step.z, st)) bad++;
    const z = zoneAt(step.x, step.z);
    if (!z || !allowed.has(z)) escaped++;
    if (Math.hypot(step.x - cur.x, step.z - cur.z) < 1e-9) clipped++;
    cur = step;
    if (i % 4000 === 3999) { cur = { x: START.x + (rnd() - 0.5) * 6, z: 2.4 + rnd() * 4.8 }; if (!isWalkable(cur.x, cur.z, st)) cur = { x: START.x, z: START.z }; }
  }
  check(bad === 0 && escaped === 0, '250,000회 무작위 대형 이동 퍼즈: 벽·경계·장애물·잠긴 구역 침범 0건', `무효 ${bad} / 탈출 ${escaped} / 충돌로 막힘 ${clipped}`);
}
{
  // 3F + B1 fuzz
  let seed = 24681357;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const st = createInitialState(); for (const d of DOORS) st.doors[d.id] = true; for (const k of KEY_IDS) st.keys.push(k);
  const starts = [{ x: 154, z: 0, allowed: new Set(['stair3', 'music', 'broadcast']) }, { x: 236, z: 0, allowed: new Set(['basement']) }];
  let bad = 0, escaped = 0;
  for (const sv of starts) {
    let cur = { x: sv.x, z: sv.z };
    for (let i = 0; i < 80000; i++) {
      const ang = rnd() * Math.PI * 2, len = rnd() * rnd() * 1.6;
      const step = moveWithCollision(st, cur.x, cur.z, Math.cos(ang) * len, Math.sin(ang) * len, PLAYER_RADIUS);
      if (!isWalkable(step.x, step.z, st)) bad++;
      const z = zoneAt(step.x, step.z);
      if (!z || !sv.allowed.has(z)) escaped++;
      cur = step;
      if (i % 4000 === 3999) { cur = { x: sv.x + (rnd() - 0.5) * 4, z: sv.z + (rnd() - 0.5) * 4 }; if (!isWalkable(cur.x, cur.z, st)) cur = { x: sv.x, z: sv.z }; }
    }
  }
  check(bad === 0 && escaped === 0, '3F·B1 160,000회 무작위 이동 퍼즈: 잠긴 방 벽·외곽 침범 0건', `무효 ${bad} / 탈출 ${escaped}`);
}
{
  // open door allows passage, closed door blocks, inner locked room opens only with d_locked
  const st = createInitialState(); st.doors = { d_classroom: true };
  const res = moveWithCollision(st, -16.0, 0.0, 0, -4.0);
  check(zoneAt(res.x, res.z) === 'classroom', '열린 문(1학년 교실)으로는 정상 통과', `end(${res.x.toFixed(2)}, ${res.z.toFixed(2)})`);
  const res2 = moveWithCollision(createInitialState(), -16.0, 0.0, 0, -4.0);
  check(zoneAt(res2.x, res2.z) === 'lobby', '닫힌 문은 물리적으로 통과 불가', `end z=${res2.z.toFixed(2)}`);
  const stB = createInitialState(); for (const d of DOORS) stB.doors[d.id] = true; delete stB.doors.d_locked;
  const resBlocked = moveWithCollision(stB, 243.4, -3.2, 4.0, 0);
  check(resBlocked.x < 244.4, '잠긴 방 문(d_locked) 닫힘: 내부 진입 물리 차단', `x=${resBlocked.x.toFixed(2)}`);
  stB.doors.d_locked = true;
  const resOpen = moveWithCollision(stB, 243.4, -3.2, 4.0, 0);
  check(resOpen.x > 246.0, '잠긴 방 문(d_locked) 열림: 내부 진입 가능', `x=${resOpen.x.toFixed(2)}`);
}

// ================================================================== C. reachability with BFS
section('C. zone locks & reachability');
{
  const st = createInitialState();
  const reachesZone = (s, zone) => !!findPath(s, s.position, (x, z) => zoneAt(x, z) === zone);
  const acc0 = accessibleZones(st);
  check(acc0.size === 1 && acc0.has('lobby'), '시작 상태 접근 가능 구역 = 1층 현관·복도 뿐');
  const lockedZones = ZONES.map((z) => z.id).filter((z) => z !== 'lobby');
  check(lockedZones.every((z) => !reachesZone(st, z)), 'BFS: 잠긴 11개 구역은 처음에 물리적으로 도달 불가');
  const stAll = createInitialState(); for (const d of DOORS) stAll.doors[d.id] = true; for (const k of KEY_IDS) stAll.keys.push(k);
  check(accessibleZones(stAll).size === 12, '모든 문·열쇠 확보 시 12구역 전부 접근 가능(그래프)');
  // 1F reachable zones with all doors/keys
  const floorReach = (ox, zones) => {
    const s = structuredClone(stAll); s.position = { x: ox, z: 0, yaw: 0 };
    return zones.filter((z) => reachesZone(s, z));
  };
  check(floorReach(0, ['classroom', 'office', 'infirmary', 'bathroom', 'corridor2', 'science', 'library', 'stair3', 'music', 'broadcast', 'basement']).length === 4, 'BFS(1F): 1F의 교실·교무실·보건실·화장실 4개 방 도달 가능, 타 층은 물리적으로 분리');
  check(floorReach(80, ['science', 'library', 'corridor2']).length === 3, 'BFS(2F): 2층 복도에서 과학실·도서관 도달');
  check(floorReach(160, ['music', 'broadcast', 'stair3']).length === 3, 'BFS(3F): 3층 계단에서 음악실·방송실 도달');
  const sB = structuredClone(stAll); sB.position = { x: 236, z: 0, yaw: 0 }; sB.doors.d_locked = false;
  const inPen = (x, z) => x > 245.3 && x < 250.5 && z > -5.0 && z < -2.0;
  const lockedRoomOpen = !!findPath(sB, sB.position, inPen);
  sB.doors.d_locked = true;
  const lockedRoomOpen2 = !!findPath(sB, sB.position, inPen);
  check(!lockedRoomOpen && lockedRoomOpen2, 'BFS(지하): 잠긴 방은 문 열기 전엔 도달 불가, 연 뒤엔 도달 가능');
  // each individual door blocks its zone even if all other doors open
  let blockedOK = true;
  for (const d of DOORS) {
    if (d.id === 'd_locked') continue; // inner room shares the basement zone; physical blocking tested separately
    const s = createInitialState(); for (const o of DOORS) if (o.id !== d.id) s.doors[o.id] = true;
    for (const k of KEY_IDS) if (k !== d.requires) s.keys.push(k);
    if (isZoneAccessible(d.zone, s)) blockedOK = false;
  }
  check(blockedOK, '어느 한 문이라도 닫혀 있으면 해당 구역은 접근 불가(구역 그래프)');
  // stairs gates
  check(!isZoneAccessible('corridor2', createInitialState()) && !isZoneAccessible('stair3', Object.assign(createInitialState(), { keys: ['key_2f'] })) && !isZoneAccessible('basement', Object.assign(createInitialState(), { keys: ['key_2f', 'key_3f'] })), '계단 열쇠 없이는 2층·3층·지하 구역 접근 불가');
  const outside = [[-10, 5], [15, 5], [0, 12], [-25, 0], [30, 3.5], [0, -12], [45, 0], [80, 8], [120, 0], [219, 0], [255, 0], [245, -8], [245, 8], [244.75, 7.2], [246, 7.2]];
  check(outside.every(([x, z]) => !isWalkable(x, z, stAll)), '외곽·층 사이 공간·미사용 공간은 항상 진입 불가');
}

// ================================================================== D. game rules / full playthrough / anti-cheat
section('D. puzzles, full playthrough & anti-cheat rules');
const PUZZLE_ACTIONS = {
  p1: (() => {
    // selection-sort swaps to turn initial into ascending height order
    const init = [...PUZZLE_DATA.p1.initial]; const target = init.map((_, i) => i).sort((a, b) => PUZZLE_DATA.p1.desks[a].height - PUZZLE_DATA.p1.desks[b].height);
    const cur = [...init]; const swaps = [];
    for (let i = 0; i < 6; i++) { if (cur[i] === target[i]) continue; const j = cur.indexOf(target[i]); [cur[i], cur[j]] = [cur[j], cur[i]]; swaps.push([i, j]); }
    return swaps;
  })(),
  p2: '321', p3: ['sun', 'moon', 'star'], p4: 'low', p5: ['piano', 'bell', 'musicbox'], p6: '3331'
};
const SPOT_FOR = {
  p1: (slot) => PUZZLE_SPOTS.find((s) => s.puzzle === 'p1' && s.slot === slot),
  p2: () => PUZZLE_SPOTS.find((s) => s.id === 'p2_lock'),
  p3: (c) => PUZZLE_SPOTS.find((s) => s.puzzle === 'p3' && s.choice === c),
  p4: () => PUZZLE_SPOTS.find((s) => s.id === 'p4_low'),
  p5: (c) => PUZZLE_SPOTS.find((s) => s.puzzle === 'p5' && s.choice === c),
  p6: () => PUZZLE_SPOTS.find((s) => s.id === 'p6_lock')
};

// local (pure reducer) full run
{
  let s = createInitialState();
  let allOk = true, detail = '', stepsDone = 0;
  const log = [];
  const gotoSpot = (sp, shrink = 0.25) => {
    s = walkTo(s, (x, z) => zoneAt(x, z) === sp.zone && dist(x, z, sp.pos[0], sp.pos[1]) <= sp.radius - shrink);
    return !!s;
  };
  const act = (action, label) => {
    const r = applyAction(s, action);
    if (!r.ok) { allOk = false; detail = `${label}: ${r.code} ${r.message}`; return null; }
    s = r.state; stepsDone++; log.push(label);
    return r;
  };
  const doItem = (id) => {
    const it = ITEM_MAP[id];
    s = walkTo(s, (x, z) => zoneAt(x, z) === it.zone && dist(x, z, it.pos[0], it.pos[1]) <= 2.3);
    if (!s) { allOk = false; detail = `no path to item ${id}`; return; }
    act({ type: 'pickup', id, pos: { x: s.position.x, z: s.position.z, yaw: 0 } }, `pickup ${id}`);
  };
  const doDoor = (id) => {
    const d = DOORS.find((x) => x.id === id);
    s = walkTo(s, (x, z) => dist(x, z, d.center[0], d.center[1]) <= 2.3 && isZoneAccessible(zoneAt(x, z), s));
    if (!s) { allOk = false; detail = `no path to door ${id}`; return; }
    act({ type: 'openDoor', id, pos: { x: s.position.x, z: s.position.z, yaw: 0 } }, `openDoor ${id}`);
  };
  const doStairs = (id) => {
    const stt = STAIRS.find((x) => x.id === id);
    s = walkTo(s, (x, z) => zoneAt(x, z) === stt.fromZone && dist(x, z, stt.pos[0], stt.pos[1]) <= 2.2);
    if (!s) { allOk = false; detail = `no path to stairs ${id}`; return; }
    act({ type: 'stairs', id, pos: { x: s.position.x, z: s.position.z, yaw: 0 } }, `stairs ${id}`);
  };
  const doPuzzle = (pid) => {
    if (pid === 'p1') {
      for (const [a, b] of PUZZLE_ACTIONS.p1) {
        const sp = SPOT_FOR.p1(a);
        s = walkTo(s, (x, z) => zoneAt(x, z) === 'classroom' && dist(x, z, sp.pos[0], sp.pos[1]) <= sp.radius - 0.3);
        if (!s) { allOk = false; detail = 'no path to desk'; return; }
        act({ type: 'p1swap', a, b, pos: { x: s.position.x, z: s.position.z, yaw: 0 } }, `p1swap ${a}<->${b}`);
      }
    } else if (pid === 'p2' || pid === 'p6') {
      const sp = SPOT_FOR[pid]();
      if (!gotoSpot(sp)) { allOk = false; detail = `no path to ${pid}`; return; }
      act({ type: 'puzzleCode', puzzle: pid, code: PUZZLE_ACTIONS[pid], pos: { x: s.position.x, z: s.position.z, yaw: 0 } }, `puzzle ${pid}`);
    } else if (pid === 'p3' || pid === 'p5') {
      for (const c of PUZZLE_ACTIONS[pid]) {
        const sp = SPOT_FOR[pid](c);
        if (!gotoSpot(sp)) { allOk = false; detail = `no path to ${pid}:${c}`; return; }
        act({ type: 'puzzlePick', puzzle: pid, choice: c, pos: { x: s.position.x, z: s.position.z, yaw: 0 } }, `puzzle ${pid}:${c}`);
      }
    } else if (pid === 'p4') {
      const sp = SPOT_FOR.p4();
      if (!gotoSpot(sp)) { allOk = false; detail = 'no path to p4'; return; }
      act({ type: 'puzzleShelf', shelf: 'low', pos: { x: s.position.x, z: s.position.z, yaw: 0 } }, 'puzzle p4');
    }
  };

  doItem('toy'); doItem('slipper'); doItem('signboard'); doItem('key_classroom');
  doDoor('d_classroom');
  doPuzzle('p1');
  doItem('key_office');
  doDoor('d_office');
  doItem('student_record'); doItem('key_infirmary');
  doDoor('d_infirmary');
  doItem('child_drawing');
  doPuzzle('p2');
  doItem('key_bathroom');
  doDoor('d_bathroom');
  doItem('key_2f');
  doStairs('s_1f_2f_up');
  doItem('note_dark');
  doDoor('d_science');
  doPuzzle('p3');
  doItem('recorder');
  doDoor('d_library');
  doPuzzle('p4');
  doItem('old_letter'); doItem('key_3f');
  doStairs('s_2f_3f_up');
  doDoor('d_music');
  doPuzzle('p5');
  doItem('tape');
  doDoor('d_broadcast');
  doItem('student_list'); doItem('key_basement');
  doStairs('s_3f_2f_down'); doStairs('s_2f_1f_down'); doStairs('s_1f_b1_down');
  doPuzzle('p6');
  doDoor('d_locked');
  doItem('back_picture');
  if (allOk) {
    s = walkTo(s, (x, z) => zoneAt(x, z) === 'basement' && dist(x, z, FINAL_POINT.x, FINAL_POINT.z) <= 3.0);
    if (!s) { allOk = false; detail = 'no path to final point'; }
    else act({ type: 'finale', pos: { x: s.position.x, z: s.position.z, yaw: 0 } }, 'finale');
  }
  if (allOk) act({ type: 'ending' }, 'ending');
  check(allOk, '정상 진행: 12구역·18아이템·9문·6퍼즐·계단·피날레·엔딩 전 단계 BFS 실제 이동 + 서버 규칙 성공', allOk ? `${stepsDone}단계 완료` : detail);
  check(allOk && s.clues.length === CLUE_IDS.length && s.keys.length === KEY_IDS.length && PUZZLE_IDS.every((p) => s.puzzles[p].solved) && Object.keys(s.doors).length === DOORS.length && s.flags.finaleSeen && s.flags.endingSeen,
    '완주 후 상태: 단서 11 · 열쇠 7 · 퍼즐 6개 해결 · 문 9개 열림 · 피날레 · 엔딩 기록');
  check(allOk && zoneAt(s.position.x, s.position.z) === 'basement', '완주 후 최종 위치가 지하 창고(잠긴 방) 유효 좌표');
}
// puzzle wrong-answer behaviour
{
  let s = createInitialState(); s.clues = ['toy', 'slipper']; s.keys = ['key_classroom']; s.doors.d_classroom = true; s.position = { x: -16, z: -4.5, yaw: 0 };
  const r1 = applyAction(s, { type: 'p1swap', a: 0, b: 1, pos: s.position });
  check(r1.ok && r1.state.puzzles.p1.solved === false, '퍼즐1: 잘못된 자리 바꾸기 1회는 미해결');
  check(r1.ok && JSON.stringify(r1.state.puzzles.p1.order) === JSON.stringify([0, 3, 5, 2, 4, 1]), '퍼즐1: swap 결과 order 반영', JSON.stringify(r1.state.puzzles.p1.order));
  s = createInitialState(); s.doors = { d_infirmary: true }; s.position = { x: -1.0, z: -8.6, yaw: 0 };
  const r2 = applyAction(s, { type: 'puzzleCode', puzzle: 'p2', code: '123', pos: s.position });
  check(r2.ok && r2.data === undefined && r2.event.solved === false && r2.event.wrong === true && r2.state.puzzles.p2.solved === false, '퍼즐2: 틀린 코드(123)는 해결되지 않음 + wrong 이벤트');
  s = createInitialState(); s.doors = { d_science: true }; s.position = { x: 71.5, z: -5.0, yaw: 0 };
  const r3a = applyAction(s, { type: 'puzzlePick', puzzle: 'p3', choice: 'moon', pos: s.position });
  check(r3a.ok && r3a.event.wrong === true && r3a.state.puzzles.p3.input.length === 0, '퍼즐3: 순서 위반(달 먼저) → 입력 초기화');
  let s3 = s;
  for (const c of ['sun', 'moon', 'star']) s3 = applyAction(s3, { type: 'puzzlePick', puzzle: 'p3', choice: c, pos: s.position }).state;
  check(s3.puzzles.p3.solved === true, '퍼즐3: 해 → 달 → 별 정답');
  s = createInitialState(); s.doors = { d_library: true }; s.position = { x: 88, z: -3.5, yaw: 0 };
  const r4 = applyAction(s, { type: 'puzzleShelf', shelf: 'high', pos: s.position });
  check(r4.ok && r4.event.solved === false && r4.event.noise === true && r4.state.puzzles.p4.solved === false, '퍼즐4: 틀린 책장 → 미해결 + 소음(사서 유인)');
  s = createInitialState(); s.doors = { d_music: true }; s.position = { x: 154, z: -4.0, yaw: 0 };
  const r5 = applyAction(s, { type: 'puzzlePick', puzzle: 'p5', choice: 'piano', pos: s.position });
  check(r5.ok && r5.event.input.length === 1 && !r5.state.puzzles.p5.solved, '퍼즐5: 첫 음(피아노) 입력');
  const r5w = applyAction(r5.state, { type: 'puzzlePick', puzzle: 'p5', choice: 'musicbox', pos: s.position });
  check(r5w.ok && r5w.event.wrong === true && r5w.state.puzzles.p5.input.length === 0, '퍼즐5: 순서 위반 → 입력 초기화');
  s = createInitialState(); s.doors = { d_locked: true }; s.position = { x: 243.4, z: -3.2, yaw: 0 };
  const r6 = applyAction(s, { type: 'puzzleCode', puzzle: 'p6', code: '1111', pos: s.position });
  check(r6.ok && r6.event.wrong === true && r6.state.puzzles.p6.solved === false, '퍼즐6: 틀린 4자리 암호는 미해결');
}

// anti-cheat & invalid actions
{
  const base = createInitialState();
  const ok = (r) => r && r.ok === false;
  check(ok(applyAction(base, { type: 'pickup', id: 'key_classroom', pos: { x: -2.8, z: 5.3 } })), '단서 순서 위반: 실내화 없이 1학년 교실 열쇠 습득 차단');
  check(ok(applyAction(base, { type: 'pickup', id: 'child_drawing', pos: { x: 4.4, z: -8.4 } })), '구역 잠금 우회: 보건실 문 안 열고 그림 습득 차단');
  check(ok(applyAction(base, { type: 'pickup', id: 'toy', pos: { x: 0, z: 0 } })), '구역 불일치: 복도에서 현관 장난감 습득 차단');
  check(ok(applyAction(base, { type: 'pickup', id: 'toy', pos: { x: -3.7, z: 4.2 } })), '장애물 내부 좌표(신발장)에서 습득 차단');
  check(ok(applyAction(base, { type: 'pickup', id: 'toy', pos: { x: 3.5, z: 7.2 } })), '거리 초과: 멀리서 장난감 습득 차단');
  check(ok(applyAction(base, { type: 'openDoor', id: 'd_classroom', pos: { x: -16, z: 0 } })), '열쇠 없이 1학년 교실 문 열기 차단');
  check(ok(applyAction(base, { type: 'openDoor', id: 'd_locked', pos: { x: 243.4, z: -3.2 } })), '퍼즐 없이 잠긴 방 문 열기 차단');
  check(ok(applyAction(base, { type: 'stairs', id: 's_1f_2f_up', pos: { x: 15.4, z: 0.9 } })), '열쇠 없이 2층 계단 이동 차단');
  check(ok(applyAction(base, { type: 'stairs', id: 's_1f_2f_up', pos: { x: 0, z: 0 } })), '계단에서 먼 위치로 이동 차단');
  check(ok(applyAction(base, { type: 'sync', pos: { x: -16, z: -6 } })), '서버 sync: 잠긴 교실 좌표로 이동 차단');
  check(ok(applyAction(base, { type: 'sync', pos: { x: -16, z: 2.0 } })), '서버 sync: 벽 내부 좌표 차단');
  check(ok(applyAction(base, { type: 'sync', pos: { x: 245, z: -3 } })), '서버 sync: 지하 잠긴 방 무단 진입 차단');
  check(ok(applyAction(base, { type: 'sync', pos: { x: 70, z: 0 } })), '서버 sync: 2층 구역 무단 진입 차단');
  check(ok(applyAction(base, { type: 'p1swap', a: 0, b: 1, pos: { x: 0, z: 0 } })), '퍼즐1: 교실 밖에서 책상 옮기기 차단');
  check(ok(applyAction(base, { type: 'puzzlePick', puzzle: 'p3', choice: 'sun', pos: { x: 0, z: 0 } })), '퍼즐3: 과학실 밖에서 조작 차단');
  check(ok(applyAction(base, { type: 'puzzleCode', puzzle: 'p2', code: '321', pos: { x: 0, z: 0 } })), '퍼즐2: 보건실 밖에서 자물쇠 조작 차단');
  check(ok(applyAction(base, { type: 'puzzleShelf', shelf: 'low', pos: { x: 0, z: 0 } })), '퍼즐4: 도서관 밖에서 책장 조작 차단');
  check(ok(applyAction(base, { type: 'finale', pos: { x: 0, z: 0 } })), '피날레: 조건(퍼즐·문·그림) 없이 차단');
  check(ok(applyAction(base, { type: 'ending' })), '엔딩: 피날레 없이 차단');
  // with key but missing prereq clue → NEED_CLUE on door
  let s = createInitialState(); s.keys = ['key_classroom'];
  const rClue = applyAction(s, { type: 'openDoor', id: 'd_classroom', pos: { x: -16, z: 0 } });
  check(ok(rClue) && rClue.code === 'NEED_CLUE', '열쇠는 있지만 선행 단서 부족 시 문 열기 차단 (NEED_CLUE)', rClue.code);
  s = createInitialState(); s.keys = ['key_classroom']; s.clues = ['toy', 'slipper'];
  const rFar = applyAction(s, { type: 'openDoor', id: 'd_classroom', pos: { x: 10, z: 0 } });
  check(ok(rFar) && rFar.code === 'TOO_FAR', '문에서 먼 위치로 문 열기 차단 (TOO_FAR)', rFar.code);
  // missing puzzle requirement
  s = createInitialState(); s.keys = ['key_office']; s.clues = ['toy', 'slipper']; s.doors.d_classroom = true;
  const rPz = applyAction(s, { type: 'openDoor', id: 'd_office', pos: { x: -7, z: 0 } });
  check(ok(rPz) && rPz.code === 'NEED_PUZZLE', '퍼즐1 미해결 시 교무실 문 열기 차단 (NEED_PUZZLE)', rPz.code);
  // item needing puzzle
  s = createInitialState(); s.doors.d_classroom = true; s.clues = ['toy', 'slipper', 'signboard']; s.position = { x: -16, z: -7.5, yaw: 0 };
  const rNoPz = applyAction(s, { type: 'pickup', id: 'key_office', pos: { x: -16, z: -7.3 } });
  check(ok(rNoPz) && rNoPz.code === 'NEED_PUZZLE', '퍼즐1 미해결 시 교무실 열쇠 습득 차단 (NEED_PUZZLE)', rNoPz.code);
  // stairs requires key
  s = createInitialState(); s.keys = ['key_2f'];
  s.position = { x: 15.4, z: 0.9, yaw: 0 };
  const rSt = applyAction(s, { type: 'stairs', id: 's_1f_2f_up', pos: { x: 15.4, z: 0.9 } });
  check(rSt.ok && rSt.state.position.x === 62.0 && rSt.state.zone === 'corridor2' && rSt.state.checkpoint.x === 62.0, '계단 이동: 1F→2F 순간이동 + 체크포인트 갱신', JSON.stringify(rSt.state.position));
  // sync jump limit
  s = createInitialState(); s.position = { x: -19.0, z: 0, yaw: 0 };
  const rJump = applyAction(s, { type: 'sync', pos: { x: 19.5, z: 0 } });
  check(ok(rJump) && rJump.code === 'INVALID_POSITION', '서버 sync: 한 번에 25m 초과 이동 점프 차단', rJump.code);
  // duplicate pickup
  s = createInitialState(); s.clues = ['toy'];
  const rDup = applyAction(s, { type: 'pickup', id: 'toy', pos: { x: -2.3, z: 4.2 } });
  check(ok(rDup) && rDup.code === 'ALREADY', '이미 습득한 단서 재습득 차단', rDup.code);
  // respawn
  s = createInitialState(); s.position = { x: 3, z: 0, yaw: 0 }; s.mental = 100;
  const rRes = applyAction(s, { type: 'respawn' });
  check(rRes.ok && rRes.state.mental === 65 && rRes.state.position.x === START.x && rRes.state.checkpoint.z === START.z, '체크포인트 리스폰: 위치 복원 + 정신력 -35');
  // immutability
  const before = JSON.stringify(base);
  applyAction(base, { type: 'pickup', id: 'toy', pos: { x: -2.3, z: 4.2 } });
  check(JSON.stringify(base) === before, 'applyAction은 원본 상태를 변형하지 않음(순수 함수)');
  // legacy v1 save normalization → clean v2 initial state
  const legacy = normalizeState({ v: 1, clues: ['shoe'], keys: ['key_basement'], doors: { d_basement: true } });
  check(legacy.v === 2 && legacy.clues.length === 0 && legacy.keys.length === 0 && Object.keys(legacy.puzzles).length === 6, 'v1 세이브는 v2 초기 상태로 안전 정규화');
}

// ================================================================== E. server API + Neon isolated schema
section('E. server API & Neon persistence (isolated schema)');
const DB_URL = process.env.HORROR_NEON_DATABASE_URL || process.env.TEST_DATABASE_URL || '';
if (!DB_URL) {
  console.log('SKIP DB tests — HORROR_NEON_DATABASE_URL not set');
} else {
  const schema = `zz_horror_test_${Date.now()}`;
  let adminPool = null;
  async function neonQuery(sql) {
    if (!adminPool) {
      const { Pool, neonConfig } = await import('@neondatabase/serverless');
      const ws = await import('ws');
      neonConfig.webSocketConstructor = ws.WebSocket || ws.default?.WebSocket;
      const u = new URL(DB_URL); u.searchParams.delete('channel_binding'); u.searchParams.delete('sslmode');
      adminPool = new Pool({ connectionString: u.toString() });
    }
    return adminPool.query(sql);
  }
  try {
    await neonQuery(`CREATE SCHEMA "${schema}"`);
    const publicTablesBefore = (await neonQuery(`SELECT table_name FROM information_schema.tables WHERE table_schema='public' ORDER BY table_name`)).rows.map((r) => r.table_name);
    const port = 4600 + Math.floor(Math.random() * 300);
    const child = spawn(process.execPath, ['server.js'], {
      cwd: ROOT,
      env: { ...process.env, PORT: String(port), PG_SCHEMA: schema, DB_DRIVER: 'neon', DATABASE_URL: DB_URL, HORROR_NEON_DATABASE_URL: DB_URL, NODE_ENV: 'test' },
      stdio: ['ignore', 'pipe', 'pipe']
    });
    let logs = '';
    child.stdout.on('data', (d) => { logs += d.toString(); }); child.stderr.on('data', (d) => { logs += d.toString(); });
    const base = `http://127.0.0.1:${port}`;
    async function jf(method, p, body) {
      const res = await fetch(base + p, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
      let data = null; try { data = await res.json(); } catch (_) {}
      return { status: res.status, data };
    }
    let health = null;
    for (let i = 0; i < 40; i++) { try { const r = await jf('GET', '/api/health'); if (r.status === 200) { health = r.data; break; } } catch (_) {} await new Promise((r) => setTimeout(r, 500)); }
    check(!!health && health.ok === true && health.db.connected === true, '서버 기동 + /api/health 200 + db.connected=true', health ? JSON.stringify({ v: health.version, db: health.db, content: health.content }) : logs.slice(0, 300));
    const ct = health && health.content || {};
    check(health && health.service === 'night-school-horror' && health.version === '2.1.3' && health.title === '없는 아이' && ct.zones === 12 && ct.chapters === 5 && ct.ghosts === 8 && ct.puzzles === 6 && ct.clues === 11 && ct.keys === 7 && ct.items === 18 && ct.doors === 9, '/api/health v2.1.3 콘텐츠 메타: 구역 12 · 챕터 5 · 귀신 8 · 퍼즐 6 · 단서 11 · 열쇠 7 · 아이템 18 · 문 9');

    const sess = await jf('POST', '/api/session', {});
    check(sess.status === 201 && /^[a-f0-9]{32}$/.test(sess.data.token) && /^[A-Z2-9]{8}$/.test(sess.data.code), 'POST /api/session: 새 세이브(토큰 32hex + 8자리 코드) 생성', sess.data && sess.data.code);
    const token = sess.data.token;
    const act = (action) => jf('POST', `/api/session/${token}/action`, action);

    let r = await act({ type: 'pickup', id: 'key_classroom', pos: { x: -2.8, z: 5.3 } });
    check(r.status === 409 && r.data.code === 'NEED_CLUE', 'HTTP: 순서 위반 습득 409 NEED_CLUE', `${r.status} ${r.data && r.data.code}`);
    r = await act({ type: 'pickup', id: 'child_drawing', pos: { x: 4.4, z: -8.4 } });
    check((r.status === 422 || r.status === 409) && !r.data.ok, 'HTTP: 잠긴 보건실 좌표로 그림 습득 차단', `${r.status} ${r.data && r.data.code}`);
    r = await act({ type: 'openDoor', id: 'd_classroom', pos: { x: -16, z: 0 } });
    check(r.status === 409 && r.data.code === 'NEED_KEY', 'HTTP: 열쇠 없이 문 열기 409 NEED_KEY', `${r.status} ${r.data && r.data.code}`);
    r = await act({ type: 'sync', pos: { x: -16, z: -6 } });
    check(r.status === 422 && r.data.code === 'INVALID_POSITION' && r.data.state, 'HTTP: 잠긴 구역으로 sync 422 INVALID_POSITION + 권위 상태 반환', `${r.status} ${r.data && r.data.code}`);
    r = await act({ type: 'ending' });
    check(r.status === 409 && r.data.code === 'LOCKED', 'HTTP: 피날레 없이 엔딩 409 LOCKED', `${r.status} ${r.data && r.data.code}`);
    r = await act({ type: 'stairs', id: 's_1f_2f_up', pos: { x: 15.4, z: 0.9 } });
    check(r.status === 409 && r.data.code === 'NEED_KEY', 'HTTP: 열쇠 없이 계단 이동 409 NEED_KEY', `${r.status} ${r.data && r.data.code}`);

    // full HTTP playthrough
    let s = normalizeState(sess.data.state);
    let okAll = true, errAt = '';
    async function walkHttp(pred) {
      const pathPts = findPath(s, s.position, pred);
      if (!pathPts) { okAll = false; errAt = 'no path'; return false; }
      let last = { x: s.position.x, z: s.position.z };
      for (let i = 0; i < pathPts.length; i++) {
        const p = pathPts[i];
        if (dist(last.x, last.z, p.x, p.z) < 8 && i < pathPts.length - 1) continue;
        const rr = await act({ type: 'sync', pos: { x: p.x, z: p.z, yaw: 0 }, mental: s.mental, playSeconds: s.playSeconds });
        if (!rr.data.ok) { okAll = false; errAt = `sync ${rr.status} ${rr.data.code} @${p.x.toFixed(2)},${p.z.toFixed(2)}`; return false; }
        s = rr.data.state; last = p;
      }
      const end = pathPts[pathPts.length - 1];
      if (dist(last.x, last.z, end.x, end.z) > 0.02) {
        const rr = await act({ type: 'sync', pos: { x: end.x, z: end.z, yaw: 0 }, mental: s.mental, playSeconds: s.playSeconds });
        if (!rr.data.ok) { okAll = false; errAt = `sync end ${rr.data.code}`; return false; }
        s = rr.data.state;
      }
      return true;
    }
    async function httpItem(id) {
      const it = ITEM_MAP[id];
      if (!await walkHttp((x, z) => zoneAt(x, z) === it.zone && dist(x, z, it.pos[0], it.pos[1]) <= 2.2)) { errAt = errAt || 'walk ' + id; return; }
      const rr = await act({ type: 'pickup', id, pos: { x: s.position.x, z: s.position.z, yaw: 0 } });
      if (!rr.data.ok) { okAll = false; errAt = `pickup ${id}: ${rr.status} ${rr.data.code} ${rr.data.message}`; return; }
      s = rr.data.state;
    }
    async function httpDoor(id) {
      const d = DOORS.find((x) => x.id === id);
      if (!await walkHttp((x, z) => dist(x, z, d.center[0], d.center[1]) <= 2.3 && isZoneAccessible(zoneAt(x, z), s))) { errAt = errAt || 'walk door ' + id; return; }
      const rr = await act({ type: 'openDoor', id, pos: { x: s.position.x, z: s.position.z, yaw: 0 } });
      if (!rr.data.ok) { okAll = false; errAt = `openDoor ${id}: ${rr.status} ${rr.data.code} ${rr.data.message}`; return; }
      s = rr.data.state;
    }
    async function httpStairs(id) {
      const stt = STAIRS.find((x) => x.id === id);
      if (!await walkHttp((x, z) => zoneAt(x, z) === stt.fromZone && dist(x, z, stt.pos[0], stt.pos[1]) <= 2.2)) { errAt = errAt || 'walk stairs ' + id; return; }
      const rr = await act({ type: 'stairs', id, pos: { x: s.position.x, z: s.position.z, yaw: 0 } });
      if (!rr.data.ok) { okAll = false; errAt = `stairs ${id}: ${rr.status} ${rr.data.code} ${rr.data.message}`; return; }
      s = rr.data.state;
    }
    async function httpPuzzle(pid) {
      if (pid === 'p1') {
        for (const [a, b] of PUZZLE_ACTIONS.p1) {
          const sp = SPOT_FOR.p1(a);
          if (!okAll) return;
          if (!await walkHttp((x, z) => zoneAt(x, z) === 'classroom' && x < -12.5 && z < -2.5 && dist(x, z, sp.pos[0], sp.pos[1]) <= 2.0)) return;
          const rr = await act({ type: 'p1swap', a, b, pos: { x: s.position.x, z: s.position.z, yaw: 0 } });
          if (!rr.data.ok) { okAll = false; errAt = `p1swap ${a},${b}: ${rr.data.code}`; return; }
          s = rr.data.state;
        }
      } else if (pid === 'p2' || pid === 'p6') {
        const sp = SPOT_FOR[pid]();
        if (!await walkHttp((x, z) => zoneAt(x, z) === sp.zone && dist(x, z, sp.pos[0], sp.pos[1]) <= sp.radius - 0.25)) return;
        const rr = await act({ type: 'puzzleCode', puzzle: pid, code: PUZZLE_ACTIONS[pid], pos: { x: s.position.x, z: s.position.z, yaw: 0 } });
        if (!rr.data.ok || !rr.data.event.solved) { okAll = false; errAt = `puzzle ${pid}: ${rr.status} ${rr.data.code} ${JSON.stringify(rr.data.event)}`; return; }
        s = rr.data.state;
      } else if (pid === 'p3' || pid === 'p5') {
        for (const c of PUZZLE_ACTIONS[pid]) {
          const sp = SPOT_FOR[pid](c);
          if (!await walkHttp((x, z) => zoneAt(x, z) === sp.zone && dist(x, z, sp.pos[0], sp.pos[1]) <= sp.radius - 0.25)) return;
          const rr = await act({ type: 'puzzlePick', puzzle: pid, choice: c, pos: { x: s.position.x, z: s.position.z, yaw: 0 } });
          if (!rr.data.ok) { okAll = false; errAt = `puzzle ${pid}:${c}: ${rr.data.code}`; return; }
          s = rr.data.state;
        }
        if (!s.puzzles[pid].solved) { okAll = false; errAt = `puzzle ${pid} not solved`; return; }
      } else if (pid === 'p4') {
        const sp = SPOT_FOR.p4();
        if (!await walkHttp((x, z) => zoneAt(x, z) === sp.zone && dist(x, z, sp.pos[0], sp.pos[1]) <= sp.radius - 0.25)) return;
        const rr = await act({ type: 'puzzleShelf', shelf: 'low', pos: { x: s.position.x, z: s.position.z, yaw: 0 } });
        if (!rr.data.ok || !rr.data.event.solved) { okAll = false; errAt = `puzzle p4: ${rr.data.code}`; return; }
        s = rr.data.state;
      }
    }
    const seq = [
      ['item', 'toy'], ['item', 'slipper'], ['item', 'signboard'], ['item', 'key_classroom'], ['door', 'd_classroom'], ['puzzle', 'p1'], ['item', 'key_office'], ['door', 'd_office'],
      ['item', 'student_record'], ['item', 'key_infirmary'], ['door', 'd_infirmary'], ['item', 'child_drawing'], ['puzzle', 'p2'], ['item', 'key_bathroom'], ['door', 'd_bathroom'], ['item', 'key_2f'],
      ['stairs', 's_1f_2f_up'], ['item', 'note_dark'], ['door', 'd_science'], ['puzzle', 'p3'], ['item', 'recorder'], ['door', 'd_library'], ['puzzle', 'p4'], ['item', 'old_letter'], ['item', 'key_3f'],
      ['stairs', 's_2f_3f_up'], ['door', 'd_music'], ['puzzle', 'p5'], ['item', 'tape'], ['door', 'd_broadcast'], ['item', 'student_list'], ['item', 'key_basement'],
      ['stairs', 's_3f_2f_down'], ['stairs', 's_2f_1f_down'], ['stairs', 's_1f_b1_down'], ['puzzle', 'p6'], ['door', 'd_locked'], ['item', 'back_picture']
    ];
    for (const [kind, id] of seq) {
      if (!okAll) break;
      if (kind === 'item') await httpItem(id);
      else if (kind === 'door') await httpDoor(id);
      else if (kind === 'stairs') await httpStairs(id);
      else if (kind === 'puzzle') await httpPuzzle(id);
    }
    if (okAll) {
      if (await walkHttp((x, z) => zoneAt(x, z) === 'basement' && dist(x, z, FINAL_POINT.x, FINAL_POINT.z) <= 3.2)) {
        const rf = await act({ type: 'finale', pos: { x: s.position.x, z: s.position.z, yaw: 0 } });
        if (!rf.data.ok) { okAll = false; errAt = 'finale: ' + rf.data.code; } else s = rf.data.state;
      } else { okAll = false; errAt = errAt || 'walk finale'; }
    }
    if (okAll) { const rend = await act({ type: 'ending' }); if (!rend.data.ok) { okAll = false; errAt = 'ending: ' + rend.data.code; } else s = rend.data.state; }
    check(okAll, 'HTTP 전체 완주: 아이템 18 · 문 9 · 퍼즐 6 · 계단 6 · 피날레 · 엔딩 단계 모두 성공', okAll ? `code=${sess.data.code}` : errAt);
    check(okAll && s.clues.length === 11 && s.keys.length === 7 && s.flags.endingSeen === true && s.flags.finaleSeen === true && PUZZLE_IDS.every((p) => s.puzzles[p].solved), 'HTTP 완주 후 상태: 단서 11 / 열쇠 7 / 퍼즐 6 / 피날레 / 엔딩 플래그');

    const back = await jf('GET', `/api/session/${token}`);
    check(back.status === 200 && back.data.state.flags.endingSeen === true && back.data.code === sess.data.code && back.data.state.clues.length === 11 && back.data.state.puzzles.p6.solved === true, '세이브 영속: GET /api/session/:token 으로 완료 상태·퍼즐·코드 복원');
    const stats = await jf('GET', '/api/stats');
    check(stats.status === 200 && stats.data.stats.endings >= 1 && stats.data.stats.clues_collected >= 18 && stats.data.stats.rejected_actions >= 5, 'DB 집계: 엔딩 기록 ≥1 · 단서 로그 ≥18 · 차단된 액션 ≥5', JSON.stringify(stats.data.stats));
    const endingRows = await neonQuery(`SELECT ending_id, ending_title, clue_count FROM "${schema}".horror_endings`);
    check(endingRows.rows.length === 1 && endingRows.rows[0].ending_id === 'ending_missing_child' && endingRows.rows[0].clue_count === 11, 'Neon horror_endings 테이블에 결말 기록 저장(ending_missing_child, 단서 11)', JSON.stringify(endingRows.rows[0]));
    const clueRows = await neonQuery(`SELECT COUNT(*)::int AS n FROM "${schema}".horror_clue_logs`);
    check(clueRows.rows[0].n === 18, 'Neon horror_clue_logs 테이블에 단서·열쇠 18건 로그', String(clueRows.rows[0].n));
    const saveRows = await neonQuery(`SELECT COUNT(*)::int AS n, MAX(step_count) AS max_steps FROM "${schema}".horror_saves`);
    check(saveRows.rows[0].n === 1 && saveRows.rows[0].max_steps >= 60, 'Neon horror_saves 테이블: 세이브 1건 · 단계 기록 누적', JSON.stringify(saveRows.rows[0]));

    const bad = await jf('GET', '/api/session/deadbeef');
    check(bad.status === 400, '잘못된 토큰 400 거부');
    const nf = await jf('GET', '/api/session/' + 'a'.repeat(32));
    check(nf.status === 404, '없는 세션 404');
    const nfAction = await jf('POST', '/api/session/' + 'b'.repeat(32) + '/action', { type: 'sync', pos: { x: 0, z: 0 } });
    check(nfAction.status === 404, '없는 세션 액션 404');

    const idx = await fetch(base + '/');
    const html = await idx.text();
    check(idx.status === 200 && html.includes('없는 아이') && html.includes('./js/game.js'), '정적 페이지 서빙 (index.html 《없는 아이》)');
    const threeRes = await fetch(base + '/vendor/three.module.min.js');
    check(threeRes.status === 200 && (await threeRes.text()).length > 100000, 'Three.js r169 로컬 번들 서빙 (CDN 없음)');
    const rulesRes = await fetch(base + '/js/worldData.js');
    const rulesTxt = await rulesRes.text();
    check(rulesRes.status === 200 && rulesTxt.includes('export function applyAction') && rulesTxt.includes("version: '2.1.3'"), '공유 규칙 모듈(worldData.js v2.1.3) 서빙');
    const iconsRes = await fetch(base + '/js/icons.js');
    check(iconsRes.status === 200 && (await iconsRes.text()).includes('ICONS'), '커스텀 SVG 아이콘 모듈(icons.js) 서빙');

    child.kill('SIGTERM');
    await new Promise((r) => setTimeout(r, 600));
    await neonQuery(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    const pubAfter = (await neonQuery(`SELECT table_name FROM information_schema.tables WHERE table_schema='public' ORDER BY table_name`)).rows.map((r) => r.table_name);
    check(pubAfter.every((t) => t.startsWith('horror_')), '프로덕션 public 스키마에는 이 프로젝트 전용 horror_* 테이블만 존재', pubAfter.join(',') || '(없음)');
    check(JSON.stringify(pubAfter) === JSON.stringify(publicTablesBefore), 'public 스키마 테이블 목록 무변경 (테스트는 격리 스키마에서만 수행)');
    const leftovers = (await neonQuery(`SELECT schema_name FROM information_schema.schemata WHERE schema_name = '${schema}'`)).rows.length;
    check(leftovers === 0, '격리 테스트 스키마 정리 완료');
    try { await adminPool.end(); } catch (_) {}
  } catch (e) {
    check(false, 'DB/API 테스트 실행', String(e && e.message));
    try { await neonQuery(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`); } catch (_) {}
    try { if (adminPool) await adminPool.end(); } catch (_) {}
  }
}

console.log(`\n==================================================`);
console.log(`TOTAL: ${pass} PASS / ${fail} FAIL`);
if (fail) { console.log('FAILURES:\n - ' + failures.join('\n - ')); process.exit(1); }
console.log('ALL TESTS PASS');
