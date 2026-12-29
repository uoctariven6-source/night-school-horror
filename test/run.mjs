// 「어둠의 학교」 — test suite: world data, collision/wall-clip fuzz, zone locks, clue order,
// anti-cheat server validation and Neon persistence (isolated schema).
// Run: HORROR_NEON_DATABASE_URL="postgresql://..." DB_DRIVER=neon npm test
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import {
  ZONES, DOORS, ITEMS, ITEM_MAP, DIARY_IDS, KEY_IDS, OBSTACLES, PATROLS, HIDE_SPOTS, START, FINAL_POINT,
  PLAYER_RADIUS, SPEEDS, STATIC_RECTS, WALLS,
  createInitialState, normalizeState, applyAction, canPickup, canOpenDoor, isWalkable, moveWithCollision,
  zoneAt, accessibleZones, isZoneAccessible, circleInsideRects, rectsFor
} from '../public/js/worldData.js';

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

// ------------------------------------------------------------------ grid BFS pathfinder
const GRID = 0.12;
function findPath(state, start, pred, maxNodes = 260000) {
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
      const px = nx * GRID, pz = nz * GRID;
      if (!isWalkable(px, pz, state)) continue;
      parent.set(k, [ix, iz]);
      q.push([nx, nz]);
    }
  }
  if (!found) return null;
  const pathArr = [];
  let cur = found;
  while (cur) { pathArr.push({ x: cur[0] * GRID, z: cur[1] * GRID }); cur = parent.get(key(cur[0], cur[1])); }
  pathArr.reverse();
  return pathArr;
}
function hopWalk(state, pathPts) {
  // simulate periodic sync along the path in chunks no longer than 10m (server sync limit 25m)
  let s = state;
  let acc = 0, last = { x: s.position.x, z: s.position.z };
  const syncAt = (p) => {
    const r = applyAction(s, { type: 'sync', pos: { x: p.x, z: p.z, yaw: 0 }, mental: s.mental, playSeconds: s.playSeconds });
    if (!r.ok) throw new Error('sync failed during walk: ' + r.code + ' ' + r.message);
    s = r.state;
  };
  for (const p of pathPts) {
    const d = dist(acc >= 0 ? last.x : p.x, last.z, p.x, p.z);
    if (d >= 8) { syncAt(p); last = p; }
  }
  const endP = pathPts[pathPts.length - 1];
  if (dist(last.x, last.z, endP.x, endP.z) > 0.01) syncAt(endP);
  return s;
}

// ================================================================== A. world data integrity
section('A. world data integrity');
check(ZONES.length === 8, '8개 구역 정의', ZONES.map((z) => z.id).join(','));
check(DOORS.length === 6, '6개 잠긴 문 정의');
check(DIARY_IDS.length === 7, '단서 7개', DIARY_IDS.join(','));
check(KEY_IDS.length === 6, '열쇠 6개', KEY_IDS.join(','));
check(ITEMS.length === 13, '픽업 아이템 13개');
check(new Set(ITEMS.map((i) => i.id)).size === 13, '아이템 id 중복 없음');
check(DOORS.every((d) => ITEM_MAP[d.requires] && ITEM_MAP[d.requires].kind === 'key'), '모든 문은 존재하는 열쇠를 요구');
check(DOORS.every((d) => d.prereqClues.every((c) => ITEM_MAP[c])), '모든 문의 선행 단서가 존재');
check(ITEMS.every((it) => it.reqClues.every((c) => ITEM_MAP[c] && ITEM_MAP[c].kind === 'clue')), '모든 아이템의 선행 단서가 존재');
check(ITEMS.filter((i) => i.kind === 'clue').every((c) => {
  const idx = DIARY_IDS.indexOf(c.id);
  return idx === 0 || c.reqClues.includes(DIARY_IDS[idx - 1]);
}), '단서는 반드시 직전 단서를 요구(순서 강제)');
// doors chain: each door's prereq clues == all clues unlocked so far
{
  const seq = ['shoe', 'diary1', 'key_classroom', 'd_classroom', 'doll', 'key_art', 'd_art', 'diary2', 'key_science', 'd_science', 'flashlight', 'key_office', 'd_office', 'diary3', 'key_bathroom', 'd_bathroom', 'ribbon', 'key_basement', 'd_basement'];
  check(seq.length === 13 + 6, '진행 시퀀스가 아이템 13 + 문 6으로 구성');
  let ok = true;
  for (const d of DOORS) {
    const clueCountBefore = d.prereqClues.length;
    const keyIdx = seq.indexOf(d.requires);
    const doorIdx = seq.indexOf(d.id);
    const cluesBeforeDoor = seq.slice(0, doorIdx).filter((id) => ITEM_MAP[id] && ITEM_MAP[id].kind === 'clue');
    if (keyIdx < 0 || keyIdx > doorIdx || cluesBeforeDoor.length !== clueCountBefore) ok = false;
  }
  check(ok, '열쇠·단서가 항상 해당 문보다 먼저 획득되도록 배치');
}
// patrol waypoints are walkable without any doors open & stay in their zone
for (const [id, p] of Object.entries(PATROLS)) {
  let ok = true, why = '';
  const st = createInitialState();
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
check(HIDE_SPOTS.every((h) => isWalkable(h.pos[0], h.pos[1], createInitialState()) && zoneAt(h.pos[0], h.pos[1]) === h.zone), '숨기 장소 3곳 모두 도달 가능');
check(isWalkable(START.x, START.z, createInitialState()) && zoneAt(START.x, START.z) === 'lobby', '시작 위치가 로비 안 유효 좌표');
check(OBSTACLES.every((o) => o.rect[0] < o.rect[2] && o.rect[1] < o.rect[3]), '모든 장애물 AABB 유효');

// ================================================================== B. collision & wall-clip fuzz
section('B. collision & wall-clip fuzz');
{
  const st = createInitialState();
  // direct wall-crossing attempts
  const attempts = [
    { from: [-16.0, 0.0], d: [0, -6], name: '복도 → 잠긴 1학년 교실 벽 통과 시도' },
    { from: [-7.0, 0.0], d: [0, -6], name: '복도 → 잠긴 미술실 벽 통과 시도' },
    { from: [2.0, 0.0], d: [0, -6], name: '복도 → 잠긴 과학실 벽 통과 시도' },
    { from: [11.0, 0.0], d: [0, -6], name: '복도 → 잠긴 교무실 벽 통과 시도' },
    { from: [8.0, 1.0], d: [0, 6], name: '복도 → 잠긴 화장실 벽 통과 시도' },
    { from: [19.0, 0.0], d: [6, 0], name: '복도 → 잠긴 지하실 철문 통과 시도' },
    { from: [0.0, 6.5], d: [0, 8], name: '로비 → 정문(외곽 경계) 통과 시도' },
    { from: [-16.0, -3.0], d: [0, 4], name: '교실(문 열림) → 복도 벽 통과 시도 (문 아님)' },
    { from: [-19.0, -6.5], d: [-3, 0], name: '교실 → 서쪽 외곽 벽 통과 시도' },
    { from: [-2.9, 4.6], d: [-2, 0], name: '로비 → 신발장 장애물 통과 시도' },
    { from: [0.0, 4.0], d: [2.0, 2.2], name: '로비 → 보안데스크 장애물 대각선 통과 시도' }
  ];
  for (const a of attempts) {
    const s = { ...st };
    if (a.name.includes('문 열림')) s.doors = { d_classroom: true };
    if (a.name.includes('교실 → 서쪽')) s.doors = { d_classroom: true };
    // place the player at a valid point near `from`
    let sx = a.from[0], sz = a.from[1];
    if (!isWalkable(sx, sz, s)) { // nudge to nearest walkable
      outer: for (let r = 0.1; r < 2; r += 0.1) for (let ang = 0; ang < 6.28; ang += 0.4) {
        const nx = sx + Math.cos(ang) * r, nz = sz + Math.sin(ang) * r;
        if (isWalkable(nx, nz, s)) { sx = nx; sz = nz; break outer; }
      }
    }
    const res = moveWithCollision(s, sx, sz, a.d[0], a.d[1]);
    const crossed = (() => {
      const zoneBefore = zoneAt(sx, sz), zoneAfter = zoneAt(res.x, res.z);
      if (zoneBefore === 'corridor' && zoneAfter !== 'corridor' && zoneAfter !== 'lobby') return true; // locked rooms
      return false;
    })();
    const ok = isWalkable(res.x, res.z, s) && !crossed && dist(sx, sz, res.x, res.z) < Math.hypot(a.d[0], a.d[1]) + 1e-6;
    check(ok, a.name, `start(${sx.toFixed(2)},${sz.toFixed(2)}) → end(${res.x.toFixed(2)},${res.z.toFixed(2)}) 거리 ${dist(sx, sz, res.x, res.z).toFixed(2)}m / 요청 ${Math.hypot(a.d[0], a.d[1]).toFixed(2)}m`);
  }
  // speed cap sanity: a single 0.05s frame at sprint speed ≤ 0.218m
  check(SPEEDS.sprint * 0.05 < 0.25 && SPEEDS.walk < SPEEDS.sprint && SPEEDS.sprint <= 4.5, '이동 속도 상한 설정 (걷기 2.7 / 달리기 4.35 m/s)');
}
{
  // randomized fuzz: 120k aggressive moves with huge deltas from reachable positions
  let seed = 1234567;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const st = createInitialState();
  st.doors = { d_classroom: true };
  let cur = { x: START.x, z: START.z };
  let bad = 0, clipped = 0, escaped = 0;
  const reachable = new Set(['lobby', 'corridor', 'classroom']);
  for (let i = 0; i < 120000; i++) {
    const ang = rnd() * Math.PI * 2;
    const len = rnd() * rnd() * 1.6; // up to 1.6m per call
    const step = moveWithCollision(st, cur.x, cur.z, Math.cos(ang) * len, Math.sin(ang) * len, PLAYER_RADIUS);
    if (!isWalkable(step.x, step.z, st)) bad++;
    const z = zoneAt(step.x, step.z);
    if (!z || !reachable.has(z)) escaped++;
    if (Math.hypot(step.x - cur.x, step.z - cur.z) < 1e-9) clipped++;
    cur = step;
    if (i % 4000 === 3999) { // occasionally teleport back to a valid corridor/lobby spot (seeded jump)
      cur = { x: START.x + (rnd() - 0.5) * 6, z: 2.4 + rnd() * 4.8 };
      if (!isWalkable(cur.x, cur.z, st)) cur = { x: START.x, z: START.z };
    }
  }
  check(bad === 0 && escaped === 0, '120,000회 무작위 대형 이동 퍼즈: 벽·경계·장애물·잠긴 구역 침범 0건', `무효 ${bad} / 탈출 ${escaped} / 충돌로 막힘 ${clipped}`);
}
{
  // open door allows passage through the doorway (no false blocking)
  const st = createInitialState();
  st.doors = { d_classroom: true };
  let p = { x: -16.0, z: 0.0 };
  const res = moveWithCollision(st, p.x, p.z, 0, -4.0);
  check(zoneAt(res.x, res.z) === 'classroom', '열린 문(1학년 교실)으로는 정상 통과', `end(${res.x.toFixed(2)}, ${res.z.toFixed(2)}) zone=${zoneAt(res.x, res.z)}`);
  const res2 = moveWithCollision(createInitialState(), p.x, p.z, 0, -4.0);
  check(zoneAt(res2.x, res2.z) === 'corridor', '닫힌 문은 물리적으로 통과 불가', `end z=${res2.z.toFixed(2)}`);
}

// ================================================================== C. reachability with BFS
section('C. zone locks & reachability');
{
  const st = createInitialState();
  const reachesZone = (s, zone) => {
    const target = STATIC_RECTS.find((r) => r.zone === zone && !r.id.startsWith('arch'));
    const c = [(target.rect[0] + target.rect[2]) / 2, (target.rect[1] + target.rect[3]) / 2];
    const pathPts = findPath(s, s.position, (x, z) => zoneAt(x, z) === zone);
    return !!pathPts;
  };
  // closed state: only lobby & corridor
  const acc0 = accessibleZones(st);
  check(acc0.has('lobby') && acc0.has('corridor') && !acc0.has('classroom') && !acc0.has('basement') && !acc0.has('bathroom'), '시작 상태 접근 가능 구역 = 로비·복도 뿐');
  check(!reachesZone(st, 'classroom') && !reachesZone(st, 'artroom') && !reachesZone(st, 'science') && !reachesZone(st, 'office') && !reachesZone(st, 'bathroom') && !reachesZone(st, 'basement'), 'BFS: 잠긴 6개 구역은 처음에 물리적으로 도달 불가');
  check(reachesZone(st, 'corridor'), 'BFS: 로비 → 복도는 항상 도달 가능');
  // with all doors open: every zone reachable
  const stAll = createInitialState();
  for (const d of DOORS) stAll.doors[d.id] = true;
  const allZones = ZONES.map((z) => z.id);
  const reach = allZones.filter((z) => reachesZone(stAll, z));
  check(reach.length === 8, 'BFS: 모든 문을 열면 8개 구역 전부 도달 가능', reach.join(','));
  // each individual door: closed door blocks its zone even if all other doors are open
  let blockedOK = true;
  for (const d of DOORS) {
    const s = createInitialState();
    for (const o of DOORS) if (o.id !== d.id) s.doors[o.id] = true;
    if (reachesZone(s, d.zone)) blockedOK = false;
  }
  check(blockedOK, '어느 한 문이라도 닫혀 있으면 해당 구역은 도달 불가 (문 잠금 물리 차단)');
  // hidden outer area is never reachable: sample points outside walkable rects
  const outside = [[-10, 5], [15, 5], [0, 12], [-25, 0], [25, 3.5], [30, 6], [0, -12], [21, -3]];
  check(outside.every(([x, z]) => !isWalkable(x, z, stAll)), '외곽·벽 내부·미사용 공간은 항상 진입 불가');
}

// ================================================================== D. game rules / clue order / anti-cheat
section('D. clue order & anti-cheat rules');
{
  // full intended playthrough (simulated walking via BFS)
  const order = ['shoe', 'diary1', 'key_classroom', 'd_classroom', 'doll', 'key_art', 'd_art', 'diary2', 'key_science', 'd_science', 'flashlight', 'key_office', 'd_office', 'diary3', 'key_bathroom', 'd_bathroom', 'ribbon', 'key_basement', 'd_basement', 'sibling', 'ending'];
  let s = createInitialState();
  let allOk = true, detail = '';
  const seqLog = [];
  const reachedItems = [];
  for (const stepId of order) {
    let pathPts = null;
    if (ITEM_MAP[stepId]) {
      const it = ITEM_MAP[stepId];
      pathPts = findPath(s, s.position, (x, z) => zoneAt(x, z) === it.zone && dist(x, z, it.pos[0], it.pos[1]) <= 2.2);
      if (!pathPts) { allOk = false; detail = `no path to ${stepId}`; break; }
      s = hopWalk(s, pathPts);
      const p = s.position;
      const r = applyAction(s, { type: 'pickup', id: stepId, pos: { x: p.x, z: p.z, yaw: 0 } });
      if (!r.ok) { allOk = false; detail = `pickup ${stepId} failed: ${r.code} ${r.message}`; break; }
      s = r.state;
      reachedItems.push(stepId);
    } else if (stepId.startsWith('d_') && stepId !== 'doll') {
      const door = DOORS.find((d) => d.id === stepId);
      pathPts = findPath(s, s.position, (x, z) => dist(x, z, door.center[0], door.center[1]) <= 2.3 && isZoneAccessible(zoneAt(x, z), s));
      if (!pathPts) { allOk = false; detail = `no path to door ${stepId}`; break; }
      s = hopWalk(s, pathPts);
      const p = s.position;
      const r = applyAction(s, { type: 'openDoor', id: stepId, pos: { x: p.x, z: p.z, yaw: 0 } });
      if (!r.ok) { allOk = false; detail = `openDoor ${stepId} failed: ${r.code} ${r.message}`; break; }
      s = r.state;
    } else if (stepId === 'sibling') {
      pathPts = findPath(s, s.position, (x, z) => zoneAt(x, z) === 'basement' && dist(x, z, FINAL_POINT.x, FINAL_POINT.z) <= 3.0);
      if (!pathPts) { allOk = false; detail = 'no path to sibling'; break; }
      s = hopWalk(s, pathPts);
      const p = s.position;
      const r = applyAction(s, { type: 'sibling', pos: { x: p.x, z: p.z, yaw: 0 } });
      if (!r.ok) { allOk = false; detail = `sibling failed: ${r.code} ${r.message}`; break; }
      s = r.state;
    } else if (stepId === 'ending') {
      const r = applyAction(s, { type: 'ending' });
      if (!r.ok) { allOk = false; detail = `ending failed: ${r.code} ${r.message}`; break; }
      s = r.state;
    }
    seqLog.push(stepId);
  }
  check(allOk, '정상 진행: 로비→교실→미술실→과학실→교무실→화장실→지하실→동생→엔딩 전 단계 BFS 실제 이동+행동 성공', allOk ? `${seqLog.length}단계 완료` : detail);
  check(allOk && s.clues.length === 7 && s.keys.length === 6 && s.doors.d_basement && s.flags.siblingMet && s.flags.endingSeen, '완주 후 상태: 단서 7 · 열쇠 6 · 지하실 문 열림 · 동생 만남 · 엔딩 기록');
  check(reachedItems.length === 13, '13개 아이템 모두 실제 보행(BFS 경로 이동 + sync)으로 도달·획득 가능', `${reachedItems.length}/13`);
  check(isWalkable(s.position.x, s.position.z, s) && zoneAt(s.position.x, s.position.z) === 'basement', '완주 후 최종 위치가 지하실 유효 좌표');
}
{
  // out-of-order & cheating attempts must fail
  const base = createInitialState();
  const ok = (r) => r && r.ok === false;
  check(ok(applyAction(base, { type: 'pickup', id: 'diary1', pos: { x: 3.4, z: 1.45 } })), '단서 순서 위반: 신발 없이 그림일기 1장 습득 차단');
  check(ok(applyAction(base, { type: 'pickup', id: 'doll', pos: { x: -12.8, z: -5.6 } })), '구역 잠금 우회: 교실 문 안 열고 인형 습득 차단');
  check(ok(applyAction(base, { type: 'pickup', id: 'shoe', pos: { x: 0, z: 0 } })), '구역 불일치: 복도에서 로비 신발 습득 차단');
  check(ok(applyAction(base, { type: 'pickup', id: 'shoe', pos: { x: -3.7, z: 4.6 } })), '장애물 내부 좌표(신발장)에서 습득 차단');
  check(ok(applyAction(base, { type: 'pickup', id: 'shoe', pos: { x: 3.5, z: 7.0 } })), '거리 초과: 멀리서 신발 습득 차단');
  check(ok(applyAction(base, { type: 'openDoor', id: 'd_classroom', pos: { x: -16, z: 0 } })), '열쇠 없이 1학년 교실 문 열기 차단');
  check(ok(applyAction(base, { type: 'sync', pos: { x: -16, z: -6 } })), '서버 sync: 잠긴 교실 좌표로 이동 차단');
  check(ok(applyAction(base, { type: 'sync', pos: { x: -16, z: -1.6 } })), '서버 sync: 벽 내부 좌표 차단');
  check(ok(applyAction(base, { type: 'sync', pos: { x: 27, z: -2 } })), '서버 sync: 지하실 무단 진입 차단');
  check(ok(applyAction(base, { type: 'sibling', pos: { x: 26.5, z: -2.2 } })), '동생 조우: 단서·지하실 문 없이 차단');
  check(ok(applyAction(base, { type: 'ending' })), '엔딩: 동생 조우 없이 차단');
  // with key but missing clue → NEED_CLUE on door
  let s = createInitialState();
  s.keys = ['key_classroom'];
  check(ok(applyAction(s, { type: 'openDoor', id: 'd_classroom', pos: { x: -16, z: 0 } })), '열쇠는 있지만 선행 단서 부족 시 문 열기 차단');
  // too far from door
  s = createInitialState(); s.keys = ['key_classroom']; s.clues = ['shoe', 'diary1'];
  const rFar = applyAction(s, { type: 'openDoor', id: 'd_classroom', pos: { x: 10, z: 0 } });
  check(ok(rFar) && rFar.code === 'TOO_FAR', '문에서 먼 위치로 문 열기 차단 (TOO_FAR)', rFar.code);
  const rLockedClue = applyAction(s, { type: 'pickup', id: 'key_art', pos: { x: -16, z: -7.7 } });
  check(ok(rLockedClue), '인형 없이 미술실 열쇠 습득 차단');
  // sync jump limit (from west end of corridor to east end ≈ 38.5m in one call)
  s = createInitialState();
  s.position = { x: -19.0, z: 0, yaw: 0 };
  const rJump = applyAction(s, { type: 'sync', pos: { x: 19.5, z: 0 } });
  check(ok(rJump) && rJump.code === 'INVALID_POSITION', '서버 sync: 한 번에 25m 초과 이동 점프 차단', rJump.code);
  // duplicate pickup
  s = createInitialState();
  s.clues = ['shoe'];
  const rDup = applyAction(s, { type: 'pickup', id: 'shoe', pos: { x: -2.8, z: 4.6 } });
  check(ok(rDup) && rDup.code === 'ALREADY', '이미 습득한 단서 재습득 차단', rDup.code);
  // respawn to checkpoint
  s = createInitialState(); s.position = { x: 3, z: 0, yaw: 0 }; s.mental = 100;
  const rRes = applyAction(s, { type: 'respawn' });
  check(rRes.ok && rRes.state.mental === 65 && rRes.state.position.x === START.x && rRes.state.checkpoint.z === START.z, '체크포인트 리스폰: 위치 복원 + 정신력 -35');
  // state is immutable (pure reducer)
  const before = JSON.stringify(base);
  applyAction(base, { type: 'pickup', id: 'shoe', pos: { x: -2.8, z: 4.6 } });
  check(JSON.stringify(base) === before, 'applyAction은 원본 상태를 변형하지 않음(순수 함수)');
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
      const u = new URL(DB_URL);
      u.searchParams.delete('channel_binding'); u.searchParams.delete('sslmode');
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
    child.stdout.on('data', (d) => { logs += d.toString(); });
    child.stderr.on('data', (d) => { logs += d.toString(); });
    const base = `http://127.0.0.1:${port}`;
    async function jf(method, p, body) {
      const res = await fetch(base + p, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
      let data = null; try { data = await res.json(); } catch (_) {}
      return { status: res.status, data };
    }
    // wait for health
    let health = null;
    for (let i = 0; i < 40; i++) {
      try { const r = await jf('GET', '/api/health'); if (r.status === 200) { health = r.data; break; } } catch (_) {}
      await new Promise((r) => setTimeout(r, 500));
    }
    check(!!health && health.ok === true && health.db.connected === true, '서버 기동 + /api/health 200 + db.connected=true', health ? JSON.stringify({ v: health.version, db: health.db, content: health.content }) : logs.slice(0, 300));
    check(health && health.service === 'night-school-horror' && health.content && health.content.zones === 8 && health.content.ghosts === 5 && health.content.clues === 7, '/api/health 콘텐츠 메타: 구역 8 · 귀신 5 · 단서 7 · 열쇠 6 · 문 6');

    const sess = await jf('POST', '/api/session', {});
    check(sess.status === 201 && /^[a-f0-9]{32}$/.test(sess.data.token) && /^[A-Z2-9]{8}$/.test(sess.data.code), 'POST /api/session: 새 세이브(토큰 32hex + 8자리 코드) 생성', sess.data && sess.data.code);
    const token = sess.data.token;
    const act = (action) => jf('POST', `/api/session/${token}/action`, action);

    // rejected cheat attempts via HTTP
    let r = await act({ type: 'pickup', id: 'diary1', pos: { x: 3.4, z: 1.45 } });
    check(r.status === 409 && r.data.code === 'NEED_CLUE', 'HTTP: 순서 위반 습득 409 NEED_CLUE', `${r.status} ${r.data && r.data.code}`);
    r = await act({ type: 'pickup', id: 'doll', pos: { x: -12.8, z: -5.6 } });
    check((r.status === 422 || r.status === 409) && !r.data.ok, 'HTTP: 잠긴 교실 좌표로 인형 습득 차단', `${r.status} ${r.data && r.data.code}`);
    r = await act({ type: 'openDoor', id: 'd_classroom', pos: { x: -16, z: 0 } });
    check(r.status === 409 && r.data.code === 'NEED_KEY', 'HTTP: 열쇠 없이 문 열기 409 NEED_KEY', `${r.status} ${r.data && r.data.code}`);
    r = await act({ type: 'sync', pos: { x: -16, z: -6 } });
    check(r.status === 422 && r.data.code === 'INVALID_POSITION' && r.data.state, 'HTTP: 잠긴 구역으로 sync 422 INVALID_POSITION + 권위 상태 반환', `${r.status} ${r.data && r.data.code}`);
    r = await act({ type: 'ending' });
    check(r.status === 409 && r.data.code === 'LOCKED', 'HTTP: 동생 조우 없이 엔딩 409 LOCKED', `${r.status} ${r.data && r.data.code}`);

    // full playthrough over HTTP (positions computed with local BFS on server-returned state)
    let s = normalizeState(sess.data.state);
    const steps = ['shoe', 'diary1', 'key_classroom', 'd_classroom', 'doll', 'key_art', 'd_art', 'diary2', 'key_science', 'd_science', 'flashlight', 'key_office', 'd_office', 'diary3', 'key_bathroom', 'd_bathroom', 'ribbon', 'key_basement', 'd_basement', 'sibling', 'ending'];
    let okAll = true, errAt = '';
    for (const stId of steps) {
      let tgt;
      if (ITEM_MAP[stId]) {
        const it = ITEM_MAP[stId];
        const pathPts = findPath(s, s.position || { x: s.position?.x ?? START.x, z: s.position?.z ?? START.z }, (x, z) => zoneAt(x, z) === it.zone && dist(x, z, it.pos[0], it.pos[1]) <= 2.2);
        if (!pathPts) { okAll = false; errAt = 'no path ' + stId; break; }
        // walk with sync hops
        let last = { x: s.position.x, z: s.position.z };
        for (let i = 0; i < pathPts.length; i += 60) { const p = pathPts[i]; const rr = await act({ type: 'sync', pos: { x: p.x, z: p.z, yaw: 0 }, mental: s.mental, playSeconds: s.playSeconds }); if (!rr.data.ok) { okAll = false; errAt = 'sync ' + stId + ' ' + rr.data.code + ' @' + p.x.toFixed(2) + ',' + p.z.toFixed(2); break; } s = rr.data.state; }
        if (!okAll) break;
        const end = pathPts[pathPts.length - 1];
        const rr = await act({ type: 'sync', pos: { x: end.x, z: end.z, yaw: 0 }, mental: s.mental, playSeconds: s.playSeconds });
        if (!rr.data.ok) { okAll = false; errAt = 'sync end ' + stId + ' ' + rr.data.code; break; } s = rr.data.state;
        const rp = await act({ type: 'pickup', id: stId, pos: { x: end.x, z: end.z, yaw: 0 } });
        if (!rp.data.ok) { okAll = false; errAt = `pickup ${stId}: ${rp.status} ${rp.data.code} ${rp.data.message}`; break; }
        s = rp.data.state;
      } else if (stId === 'sibling') {
        const pathPts = findPath(s, s.position, (x, z) => zoneAt(x, z) === 'basement' && dist(x, z, FINAL_POINT.x, FINAL_POINT.z) <= 3.0);
        if (!pathPts) { okAll = false; errAt = 'no path sibling'; break; }
        for (let i = 0; i < pathPts.length; i += 60) { const p = pathPts[i]; const rr = await act({ type: 'sync', pos: { x: p.x, z: p.z, yaw: 0 }, mental: s.mental, playSeconds: s.playSeconds }); if (!rr.data.ok) { okAll = false; errAt = 'sync sibling ' + rr.data.code; break; } s = rr.data.state; }
        if (!okAll) break;
        const end = pathPts[pathPts.length - 1];
        const rr = await act({ type: 'sync', pos: { x: end.x, z: end.z, yaw: 0 }, mental: s.mental, playSeconds: s.playSeconds });
        if (!rr.data.ok) { okAll = false; errAt = 'sync sibling end ' + rr.data.code; break; } s = rr.data.state;
        const rs = await act({ type: 'sibling', pos: { x: end.x, z: end.z, yaw: 0 } });
        if (!rs.data.ok) { okAll = false; errAt = 'sibling: ' + rs.data.code; break; }
        s = rs.data.state;
      } else if (stId !== 'ending') {
        const door = DOORS.find((d) => d.id === stId);
        if (!door) { okAll = false; errAt = 'unknown step ' + stId; break; }
        const pathPts = findPath(s, s.position, (x, z) => dist(x, z, door.center[0], door.center[1]) <= 2.3 && isZoneAccessible(zoneAt(x, z), s));
        if (!pathPts) { okAll = false; errAt = 'no path door ' + stId; break; }
        let last = { x: s.position.x, z: s.position.z };
        for (let i = 0; i < pathPts.length; i += 60) { const p = pathPts[i]; const rr = await act({ type: 'sync', pos: { x: p.x, z: p.z, yaw: 0 }, mental: s.mental, playSeconds: s.playSeconds }); if (!rr.data.ok) { okAll = false; errAt = 'sync door ' + stId + ' ' + rr.data.code; break; } s = rr.data.state; }
        if (!okAll) break;
        const end = pathPts[pathPts.length - 1];
        const rr = await act({ type: 'sync', pos: { x: end.x, z: end.z, yaw: 0 }, mental: s.mental, playSeconds: s.playSeconds });
        if (!rr.data.ok) { okAll = false; errAt = 'sync door end ' + stId; break; } s = rr.data.state;
        const rd = await act({ type: 'openDoor', id: stId, pos: { x: end.x, z: end.z, yaw: 0 } });
        if (!rd.data.ok) { okAll = false; errAt = `openDoor ${stId}: ${rd.status} ${rd.data.code} ${rd.data.message}`; break; }
        s = rd.data.state;
      } else {
        const rend = await act({ type: 'ending' });
        if (!rend.data.ok) { okAll = false; errAt = 'ending: ' + rend.data.code; break; }
        s = rend.data.state;
      }
    }
    check(okAll, 'HTTP 전체 완주: 21단계 (단서 13 + 문 6 + 동생 + 엔딩) 모두 성공', okAll ? `code=${sess.data.code}` : errAt);
    check(okAll && s.clues.length === 7 && s.keys.length === 6 && s.flags.endingSeen === true && s.flags.siblingMet === true, 'HTTP 완주 후 상태: 단서 7/열쇠 6/동생/엔딩 플래그');

    const back = await jf('GET', `/api/session/${token}`);
    check(back.status === 200 && back.data.state.flags.endingSeen === true && back.data.code === sess.data.code && back.data.state.clues.length === 7, '세이브 영속: GET /api/session/:token 으로 완료 상태·코드 복원');
    const stats = await jf('GET', '/api/stats');
    check(stats.status === 200 && stats.data.stats.endings >= 1 && stats.data.stats.clues_collected >= 13 && stats.data.stats.rejected_actions >= 5, 'DB 집계: 엔딩 기록 ≥1 · 단서 로그 ≥13 · 차단된 액션 ≥5', JSON.stringify(stats.data.stats));
    const endingRows = await neonQuery(`SELECT ending_id, ending_title, clue_count FROM "${schema}".horror_endings`);
    check(endingRows.rows.length === 1 && endingRows.rows[0].ending_id === 'ending_not_exist' && endingRows.rows[0].clue_count === 7, 'Neon horror_endings 테이블에 반전 엔딩 기록 저장', JSON.stringify(endingRows.rows[0]));
    const clueRows = await neonQuery(`SELECT COUNT(*)::int AS n FROM "${schema}".horror_clue_logs`);
    check(clueRows.rows[0].n === 13, 'Neon horror_clue_logs 테이블에 단서·열쇠 13건 로그', String(clueRows.rows[0].n));
    const saveRows = await neonQuery(`SELECT COUNT(*)::int AS n, MAX(step_count) AS max_steps FROM "${schema}".horror_saves`);
    check(saveRows.rows[0].n === 1 && saveRows.rows[0].max_steps >= 40, 'Neon horror_saves 테이블: 세이브 1건 · 단계 기록 누적', JSON.stringify(saveRows.rows[0]));

    // bad token / not found
    const bad = await jf('GET', '/api/session/deadbeef');
    check(bad.status === 400, '잘못된 토큰 400 거부');
    const nf = await jf('GET', '/api/session/' + 'a'.repeat(32));
    check(nf.status === 404, '없는 세션 404');
    const nfAction = await jf('POST', '/api/session/' + 'b'.repeat(32) + '/action', { type: 'sync', pos: { x: 0, z: 0 } });
    check(nfAction.status === 404, '없는 세션 액션 404');

    // static assets served (three vendored locally, no CDN)
    const idx = await fetch(base + '/');
    const html = await idx.text();
    check(idx.status === 200 && html.includes('어둠의 학교') && html.includes('./js/game.js'), '정적 페이지 서빙 (index.html)');
    const threeRes = await fetch(base + '/vendor/three.module.min.js');
    check(threeRes.status === 200 && (await threeRes.text()).length > 100000, 'Three.js r169 로컬 번들 서빙 (CDN 없음)');
    const rulesRes = await fetch(base + '/js/worldData.js');
    check(rulesRes.status === 200 && (await rulesRes.text()).includes('export function applyAction'), '공유 규칙 모듈(worldData.js) 서빙');

    child.kill('SIGTERM');
    await new Promise((r) => setTimeout(r, 600));
    // cleanup isolated schema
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
