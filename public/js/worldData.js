// 「어둠의 학교」 — shared world definition & authoritative game rules.
// Imported by the browser client, the Node server (validation / anti-cheat) and the test suite.
// No DOM or three.js dependencies here on purpose.

export const PLAYER_RADIUS = 0.3;
export const SPEEDS = { walk: 2.7, sprint: 4.35, lightWalk: 2.0 };
export const INTERACT_RADIUS = { pickup: 2.5, door: 2.6, sibling: 3.2 };

export const ZONES = [
  { id: 'lobby', name: '현관 로비', floor: '1F' },
  { id: 'corridor', name: '1층 복도', floor: '1F' },
  { id: 'classroom', name: '1학년 교실', floor: '1F' },
  { id: 'artroom', name: '미술실', floor: '1F' },
  { id: 'science', name: '과학실', floor: '1F' },
  { id: 'office', name: '교무실', floor: '1F' },
  { id: 'bathroom', name: '화장실', floor: '1F' },
  { id: 'basement', name: '지하실 · 폐쇄구역', floor: 'B1' }
];
export const ZONE_NAME = Object.fromEntries(ZONES.map((z) => [z.id, z.name]));

// Walkable rectangles (inner faces of walls), [x1, z1, x2, z2].
export const STATIC_RECTS = [
  { id: 'corridor', zone: 'corridor', rect: [-20.0, -1.85, 19.85, 1.85] },
  { id: 'lobby', zone: 'lobby', rect: [-4.0, 2.15, 4.0, 7.85] },
  { id: 'arch_lobby', zone: 'lobby', rect: [-1.6, 1.7, 1.6, 2.3] },
  { id: 'classroom', zone: 'classroom', rect: [-19.85, -9.85, -12.15, -2.15] },
  { id: 'artroom', zone: 'artroom', rect: [-10.85, -9.85, -3.15, -2.15] },
  { id: 'science', zone: 'science', rect: [-1.85, -9.85, 5.85, -2.15] },
  { id: 'office', zone: 'office', rect: [7.15, -9.85, 14.85, -2.15] },
  { id: 'bathroom', zone: 'bathroom', rect: [5.15, 2.15, 10.85, 7.85] },
  { id: 'basement', zone: 'basement', rect: [22.65, -6.85, 33.85, 2.85] },
  { id: 'stair', zone: 'basement', rect: [20.15, -0.75, 22.5, 0.75] },
  { id: 'arch_basement', zone: 'basement', rect: [22.35, -0.75, 22.8, 0.75] }
];

// Locked doors. `doorway` is the passage rect that only becomes walkable once opened.
export const DOORS = [
  {
    id: 'd_classroom', name: '1학년 교실', zone: 'classroom',
    center: [-16.0, -2.0], doorway: [-16.7, -2.3, -15.3, -1.7],
    orientation: 'x', requires: 'key_classroom', prereqClues: ['shoe', 'diary1'],
    lockedMsg: '잠겨 있다. 「1학년 교실」 문패가 희미하게 빛난다. 열쇠가 필요하다.',
    checkpoint: { x: -16.0, z: -3.0, yaw: Math.PI }
  },
  {
    id: 'd_art', name: '미술실', zone: 'artroom',
    center: [-7.0, -2.0], doorway: [-7.7, -2.3, -6.3, -1.7],
    orientation: 'x', requires: 'key_art', prereqClues: ['shoe', 'diary1', 'doll'],
    lockedMsg: '미술실 문은 잠겨 있다. 안쪽에서 물감 냄새가 새어 나온다.',
    checkpoint: { x: -7.0, z: -3.0, yaw: Math.PI }
  },
  {
    id: 'd_science', name: '과학실', zone: 'science',
    center: [2.0, -2.0], doorway: [1.3, -2.3, 2.7, -1.7],
    orientation: 'x', requires: 'key_science', prereqClues: ['shoe', 'diary1', 'doll', 'diary2'],
    lockedMsg: '과학실 문이 잠겨 있다. 안에서 유리그릇이 부딪히는 소리가 들린다.',
    checkpoint: { x: 2.0, z: -3.0, yaw: Math.PI }
  },
  {
    id: 'd_office', name: '교무실', zone: 'office',
    center: [11.0, -2.0], doorway: [10.3, -2.3, 11.7, -1.7],
    orientation: 'x', requires: 'key_office', prereqClues: ['shoe', 'diary1', 'doll', 'diary2', 'flashlight'],
    lockedMsg: '교무실 문은 잠겨 있다. 문틈으로 컴퓨터 모니터의 푸른 빛이 샌다.',
    checkpoint: { x: 11.0, z: -3.0, yaw: Math.PI }
  },
  {
    id: 'd_bathroom', name: '화장실', zone: 'bathroom',
    center: [8.0, 2.0], doorway: [7.3, 1.7, 8.7, 2.3],
    orientation: 'x', requires: 'key_bathroom', prereqClues: ['shoe', 'diary1', 'doll', 'diary2', 'flashlight', 'diary3'],
    lockedMsg: '화장실 문은 잠겨 있다. 안에서 물방울 떨어지는 소리가 들린다.',
    checkpoint: { x: 8.0, z: 3.2, yaw: 0 }
  },
  {
    id: 'd_basement', name: '지하실', zone: 'basement',
    center: [20.0, 0.0], doorway: [19.7, -0.7, 20.3, 0.7],
    orientation: 'z', requires: 'key_basement',
    prereqClues: ['shoe', 'diary1', 'doll', 'diary2', 'flashlight', 'diary3', 'ribbon'],
    lockedMsg: '철문에는 「지하 폐쇄구역 — 출입금지」 팻말이 붙어 있다. 문이 굳게 잠겨 있다.',
    checkpoint: { x: 21.4, z: 0.0, yaw: -Math.PI / 2 }
  }
];

// Pickups (clues & keys). `pos` is the interact anchor used for distance checks.
export const ITEMS = [
  { id: 'shoe', kind: 'clue', name: '동생의 신발 한 짝', short: '신발 한 짝', zone: 'lobby', pos: [-3.0, 4.6], reqClues: [],
    desc: '신발장 구석에 작은 신발이 한 짝만 남아 있다. 다른 한 짝은… 맨발로 뛰어갔나?' },
  { id: 'diary1', kind: 'clue', name: '찢어진 그림일기 1장', short: '그림일기 1장', zone: 'corridor', pos: [3.4, 1.45], reqClues: ['shoe'],
    desc: '“오늘 동생이 학교에 간다고 울었다. 무서운 언니가 산대.” — 삐뚤빼뚤한 3살 아이의 그림.' },
  { id: 'key_classroom', kind: 'key', name: '1학년 교실 열쇠', short: '교실 열쇠', zone: 'corridor', pos: [-8.7, -1.15], reqClues: ['diary1'],
    desc: '녹슨 사물함 17번 문 뒤에 열쇠가 걸려 있었다.' },
  { id: 'doll', kind: 'clue', name: '동생의 인형', short: '인형', zone: 'classroom', pos: [-12.65, -5.6], reqClues: ['diary1'],
    desc: '책상 밑에서 나온 털 빠진 토끼 인형. 한쪽 귀가 찢겨 있다.' },
  { id: 'key_art', kind: 'key', name: '미술실 열쇠', short: '미술실 열쇠', zone: 'classroom', pos: [-16.0, -7.7], reqClues: ['doll'],
    desc: '교탁 서랍 안에서 나온 열쇠. 붉은 물감이 묻어 있다.' },
  { id: 'diary2', kind: 'clue', name: '그림일기 2장', short: '그림일기 2장', zone: 'artroom', pos: [-9.3, -4.6], reqClues: ['doll'],
    desc: '“언니가 나를 두고 먼저 갔다. 이젠 나를 못 찾아.” — 그림 속 인물이 없다.' },
  { id: 'key_science', kind: 'key', name: '과학실 열쇠', short: '과학실 열쇠', zone: 'artroom', pos: [-3.95, -8.2], reqClues: ['diary2'],
    desc: '물감 캐비닛 뒤에 숨겨져 있던 열쇠.' },
  { id: 'flashlight', kind: 'clue', name: '동생의 손전등', short: '손전등', zone: 'science', pos: [3.4, -4.8], reqClues: ['diary2'],
    desc: '동생의 작은 손전등. 아직 미지근하게 켜져 있다. 불빛이 푸르게 떨린다.' },
  { id: 'key_office', kind: 'key', name: '교무실 열쇠', short: '교무실 열쇠', zone: 'science', pos: [3.4, -7.85], reqClues: ['flashlight'],
    desc: '인체모형 발밑에 떨어져 있던 열쇠.' },
  { id: 'diary3', kind: 'clue', name: '그림일기 3장', short: '그림일기 3장', zone: 'office', pos: [9.3, -7.75], reqClues: ['flashlight'],
    desc: '“엄마가 내 사진을 다 찢었다. 동생은 원래 없었다고 했다.” — 마지막 장.' },
  { id: 'key_bathroom', kind: 'key', name: '화장실 열쇠', short: '화장실 열쇠', zone: 'office', pos: [14.35, -8.6], reqClues: ['diary3'],
    desc: '교무실 벽의 열쇠함에서 꺼냈다. 01-B 라고 적혀 있다.' },
  { id: 'ribbon', kind: 'clue', name: '동생의 머리끈', short: '머리끈', zone: 'bathroom', pos: [6.15, 5.2], reqClues: ['diary3'],
    desc: '세면대 배수구에 걸려 있던 노란 머리끈. 아직 젖어 있다.' },
  { id: 'key_basement', kind: 'key', name: '지하실 열쇠', short: '지하실 열쇠', zone: 'bathroom', pos: [6.15, 6.6], reqClues: ['ribbon'],
    desc: '거울장 안쪽에 테이프로 붙어 있던 열쇠. 피 냄새가 난다.' }
];
export const ITEM_MAP = Object.fromEntries(ITEMS.map((i) => [i.id, i]));
export const DIARY_IDS = ITEMS.filter((i) => i.kind === 'clue').map((i) => i.id);
export const KEY_IDS = ITEMS.filter((i) => i.kind === 'key').map((i) => i.id);

// Solid furniture / prop colliders (AABB [x1,z1,x2,z2]). Visual props in school.js match these.
export const OBSTACLES = [
  // lobby
  { id: 'shoe_rack', zone: 'lobby', rect: [-4.0, 3.0, -3.35, 6.8] },
  { id: 'security_desk', zone: 'lobby', rect: [1.6, 5.4, 3.3, 6.4] },
  { id: 'lobby_plant', zone: 'lobby', rect: [-3.95, 7.15, -3.35, 7.8] },
  // corridor
  { id: 'lockers_L1', zone: 'corridor', rect: [-19.5, -1.85, -17.4, -1.45] },
  { id: 'lockers_L2', zone: 'corridor', rect: [-11.9, -1.85, -8.2, -1.45] },
  { id: 'lockers_L3', zone: 'corridor', rect: [-2.6, -1.85, 0.9, -1.45] },
  { id: 'lockers_L4', zone: 'corridor', rect: [15.3, -1.85, 19.4, -1.45] },
  { id: 'fallen_fixture', zone: 'corridor', rect: [5.6, 1.25, 7.1, 1.85] },
  // classroom
  { id: 'teacher_desk', zone: 'classroom', rect: [-16.7, -8.9, -15.3, -8.1] },
  { id: 'desk_c1', zone: 'classroom', rect: [-19.05, -7.05, -17.95, -6.55] },
  { id: 'desk_c2', zone: 'classroom', rect: [-16.55, -7.05, -15.45, -6.55] },
  { id: 'desk_c3', zone: 'classroom', rect: [-14.05, -7.05, -12.95, -6.55] },
  { id: 'desk_c4', zone: 'classroom', rect: [-19.05, -5.45, -17.95, -4.95] },
  { id: 'desk_c5', zone: 'classroom', rect: [-16.55, -5.45, -15.45, -4.95] },
  { id: 'desk_c6', zone: 'classroom', rect: [-14.05, -5.45, -12.95, -4.95] },
  { id: 'desk_c7', zone: 'classroom', rect: [-19.05, -3.85, -17.95, -3.35] },
  { id: 'desk_c8', zone: 'classroom', rect: [-16.55, -3.85, -15.45, -3.35] },
  { id: 'desk_c9', zone: 'classroom', rect: [-14.05, -3.85, -12.95, -3.35] },
  { id: 'class_bookshelf', zone: 'classroom', rect: [-19.85, -7.8, -19.35, -4.0] },
  { id: 'class_cubby', zone: 'classroom', rect: [-13.3, -9.85, -12.15, -9.25] },
  // art room
  { id: 'art_pedestal', zone: 'artroom', rect: [-7.9, -7.2, -7.1, -6.4] },
  { id: 'art_easel_A', zone: 'artroom', rect: [-9.7, -5.5, -9.1, -4.9] },
  { id: 'art_easel_B', zone: 'artroom', rect: [-5.3, -6.9, -4.7, -6.3] },
  { id: 'art_easel_C', zone: 'artroom', rect: [-9.9, -8.6, -9.3, -8.0] },
  { id: 'art_paint_table', zone: 'artroom', rect: [-6.0, -8.2, -4.4, -7.4] },
  { id: 'art_cabinet', zone: 'artroom', rect: [-3.6, -9.2, -3.15, -7.2] },
  { id: 'art_sink', zone: 'artroom', rect: [-10.85, -9.85, -8.6, -9.25] },
  { id: 'art_shelf', zone: 'artroom', rect: [-10.85, -7.4, -10.45, -5.8] },
  // science
  { id: 'sci_bench_A', zone: 'science', rect: [2.45, -5.975, 4.35, -5.225] },
  { id: 'sci_bench_B', zone: 'science', rect: [-1.2, -5.975, 0.7, -5.225] },
  { id: 'sci_bench_C', zone: 'science', rect: [-1.2, -3.6, 0.7, -2.85] },
  { id: 'sci_demo_table', zone: 'science', rect: [2.3, -8.9, 4.5, -8.2] },
  { id: 'sci_shelf_jars', zone: 'science', rect: [-1.85, -9.85, -0.4, -9.3] },
  { id: 'sci_fume_hood', zone: 'science', rect: [4.6, -9.85, 5.85, -8.3] },
  // office
  { id: 'off_desk_1', zone: 'office', rect: [8.4, -8.8, 10.2, -8.1] },
  { id: 'off_desk_2', zone: 'office', rect: [10.9, -8.8, 12.7, -8.1] },
  { id: 'off_desk_3', zone: 'office', rect: [8.4, -6.3, 10.2, -5.6] },
  { id: 'off_desk_4', zone: 'office', rect: [10.9, -6.3, 12.7, -5.6] },
  { id: 'off_filing', zone: 'office', rect: [7.15, -9.85, 8.1, -9.0] },
  { id: 'off_sofa', zone: 'office', rect: [7.15, -4.3, 8.0, -2.8] },
  { id: 'off_bookshelf', zone: 'office', rect: [12.9, -4.0, 14.85, -3.4] },
  // bathroom
  { id: 'bath_sink', zone: 'bathroom', rect: [5.15, 3.0, 5.8, 7.2] },
  { id: 'bath_stalls', zone: 'bathroom', rect: [9.6, 3.2, 10.85, 7.4] },
  { id: 'bath_bucket', zone: 'bathroom', rect: [10.15, 7.5, 10.85, 7.85] },
  // basement
  { id: 'base_boiler', zone: 'basement', rect: [30.5, -6.85, 33.85, -1.5] },
  { id: 'base_cage', zone: 'basement', rect: [24.5, -6.85, 28.5, -3.0] },
  { id: 'base_pillar_1', zone: 'basement', rect: [24.0, 0.5, 24.6, 1.1] },
  { id: 'base_pillar_2', zone: 'basement', rect: [29.5, 0.8, 30.1, 1.4] },
  { id: 'base_workbench', zone: 'basement', rect: [22.65, -5.8, 24.2, -4.9] }
];

export const HIDE_SPOTS = [
  { id: 'hide_locker_west', label: '녹슨 사물함에 숨기', pos: [-9.0, -1.05], zone: 'corridor' },
  { id: 'hide_locker_east', label: '사물함에 숨기', pos: [17.3, -1.05], zone: 'corridor' },
  { id: 'hide_stall', label: '화장실 칸막이에 숨기', pos: [9.1, 5.3], zone: 'bathroom' }
];

// Ghost patrol waypoints (loop). Every point & segment is inside one walkable zone.
export const PATROLS = {
  longhair: { zone: 'corridor', speed: 1.05, chaseSpeed: 2.35, sight: 9.5, points: [[13.5, 0.4], [18.4, 0.9], [18.4, -1.0], [13.5, -0.8], [5.0, 0.9], [3.9, -0.6], [5.0, 0.7]] },
  student: { zone: 'classroom', speed: 1.15, chaseSpeed: 2.4, sight: 8.0, points: [[-17.25, -3.0], [-17.25, -7.5], [-14.75, -7.5], [-14.75, -3.0]] },
  necksnap: { zone: 'science', speed: 1.0, chaseSpeed: 2.5, sight: 8.5, points: [[1.6, -2.7], [1.6, -6.8], [4.9, -6.9], [4.9, -4.2], [4.9, -2.8], [2.0, -2.8]] },
  shadow: { zone: 'corridor', speed: 1.25, chaseSpeed: 2.95, sight: 11.0, points: [[10.5, 0.8], [18.5, 0.8], [18.5, -0.9], [10.5, -0.9]] }
};

export const START = { x: 0.0, z: 6.2, yaw: 0.0 };
export const FINAL_POINT = { x: 26.5, z: -2.2 };
export const SIBLING_SPAWN = { x: 26.5, z: -3.7 };

// Visual wall centerlines [x1, z1, x2, z2] (thickness 0.3, height 3.4 / basement 2.8).
export const WALLS = [
  // corridor north wall (z=-2) with 4 door openings
  { a: [-20.15, -2], b: [-16.7, -2], h: 3.4, side: 'N' },
  { a: [-15.3, -2], b: [-7.7, -2], h: 3.4, side: 'N' },
  { a: [-6.3, -2], b: [1.3, -2], h: 3.4, side: 'N' },
  { a: [2.7, -2], b: [10.3, -2], h: 3.4, side: 'N' },
  { a: [11.7, -2], b: [20.15, -2], h: 3.4, side: 'N' },
  // corridor south wall (z=2) with lobby arch + bathroom door
  { a: [-20.15, 2], b: [-1.6, 2], h: 3.4, side: 'S' },
  { a: [1.6, 2], b: [7.3, 2], h: 3.4, side: 'S' },
  { a: [8.7, 2], b: [20.15, 2], h: 3.4, side: 'S' },
  // north rooms outer north wall z=-10
  { a: [-20.15, -10], b: [15.15, -10], h: 3.4, side: 'N' },
  // classroom walls
  { a: [-20, -10.15], b: [-20, 2], h: 3.4, side: 'W' },
  { a: [-12, -10], b: [-12, -2.15], h: 3.4, side: 'E' },
  // art room
  { a: [-11, -10], b: [-11, -2.15], h: 3.4, side: 'W' },
  { a: [-3, -10], b: [-3, -2.15], h: 3.4, side: 'E' },
  // science
  { a: [-2, -10], b: [-2, -2.15], h: 3.4, side: 'W' },
  { a: [6, -10], b: [6, -2.15], h: 3.4, side: 'E' },
  // office
  { a: [7, -10], b: [7, -2.15], h: 3.4, side: 'W' },
  { a: [15, -10], b: [15, -2.15], h: 3.4, side: 'E' },
  // corridor west end
  { a: [-20, -1.85], b: [-20, 2.0], h: 3.4, side: 'W' },
  // corridor east wall x=20 with basement door opening z -0.7..0.7
  { a: [20, -2], b: [20, -0.7], h: 3.4, side: 'E' },
  { a: [20, 0.7], b: [20, 2], h: 3.4, side: 'E' },
  // lobby
  { a: [-4, 2], b: [-4, 8.15], h: 3.4, side: 'W' },
  { a: [4, 2], b: [4, 8.15], h: 3.4, side: 'E' },
  { a: [-4.15, 8], b: [4.15, 8], h: 3.4, side: 'S' },
  // bathroom
  { a: [5, 2], b: [5, 8.15], h: 3.4, side: 'W' },
  { a: [11, 2], b: [11, 8.15], h: 3.4, side: 'E' },
  { a: [4.85, 8], b: [11.15, 8], h: 3.4, side: 'S' },
  // basement stair
  { a: [20.15, -0.9], b: [22.65, -0.9], h: 2.8, side: 'N' },
  { a: [20.15, 0.9], b: [22.65, 0.9], h: 2.8, side: 'S' },
  // basement
  { a: [22.5, -7], b: [22.5, -0.75], h: 2.8, side: 'W' },
  { a: [22.5, 0.75], b: [22.5, 3], h: 2.8, side: 'W' },
  { a: [22.35, -7], b: [34.15, -7], h: 2.8, side: 'N' },
  { a: [22.35, 3], b: [34.15, 3], h: 2.8, side: 'S' },
  { a: [34, -7.15], b: [34, 3.15], h: 2.8, side: 'E' }
];

export const CEILING = { default: 3.4, basement: 2.8 };

// ---------------------------------------------------------------- geometry helpers
function pointInRect(x, z, r, eps = 1e-9) {
  return x >= r[0] - eps && x <= r[2] + eps && z >= r[1] - eps && z <= r[3] + eps;
}

const SAMPLES = 36;
const CIRCLE_CACHE = [];
for (let i = 0; i < SAMPLES; i++) {
  const a = (i / SAMPLES) * Math.PI * 2;
  CIRCLE_CACHE.push([Math.cos(a), Math.sin(a)]);
}

export function rectsFor(state) {
  const rects = STATIC_RECTS.map((r) => r.rect);
  const doors = (state && state.doors) || {};
  for (const d of DOORS) if (doors[d.id]) rects.push(d.doorway);
  return rects;
}

export function circleInsideRects(x, z, r, rects) {
  for (const [cx, cz] of CIRCLE_CACHE) {
    const px = x + cx * r;
    const pz = z + cz * r;
    let inside = false;
    for (let i = 0; i < rects.length; i++) {
      if (pointInRect(px, pz, rects[i])) { inside = true; break; }
    }
    if (!inside) return false;
  }
  // center as well
  for (let i = 0; i < rects.length; i++) if (pointInRect(x, z, rects[i])) return true;
  return false;
}

export function obstacleHit(x, z, r, obstacles = OBSTACLES) {
  for (let i = 0; i < obstacles.length; i++) {
    const o = obstacles[i].rect;
    const cx = Math.max(o[0], Math.min(x, o[2]));
    const cz = Math.max(o[1], Math.min(z, o[3]));
    const dx = x - cx;
    const dz = z - cz;
    if (dx * dx + dz * dz < (r - 1e-6) * (r - 1e-6)) return obstacles[i];
  }
  return null;
}

export function isWalkable(x, z, state, r = PLAYER_RADIUS) {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
  if (!circleInsideRects(x, z, r, rectsFor(state))) return false;
  if (obstacleHit(x, z, r)) return false;
  return true;
}

// Sliding collision with sub-stepping. Returns the resolved position (never tunnels).
export function moveWithCollision(state, x, z, dx, dz, r = PLAYER_RADIUS, maxStep = 0.05) {
  const dist = Math.hypot(dx, dz);
  if (dist < 1e-9) return { x, z, hit: false };
  const steps = Math.max(1, Math.ceil(dist / maxStep));
  const sx = dx / steps;
  const sz = dz / steps;
  let cx = x;
  let cz = z;
  let hit = false;
  for (let i = 0; i < steps; i++) {
    if (isWalkable(cx + sx, cz + sz, state, r)) { cx += sx; cz += sz; continue; }
    hit = true;
    if (isWalkable(cx + sx, cz, state, r)) { cx += sx; continue; }
    if (isWalkable(cx, cz + sz, state, r)) { cz += sz; continue; }
    // corner nudge: try tiny perpendicular slide
    break;
  }
  return { x: cx, z: cz, hit };
}

export function zoneAt(x, z) {
  for (const r of STATIC_RECTS) {
    if (r.id.startsWith('arch_')) continue;
    if (pointInRect(x, z, r.rect)) return r.zone;
  }
  for (const d of DOORS) if (pointInRect(x, z, d.doorway)) return d.zone;
  for (const r of STATIC_RECTS) if (pointInRect(x, z, r.rect)) return r.zone;
  return null;
}

export function dist2 (ax, az, bx, bz) { return Math.hypot(ax - bx, az - bz); }

// ---------------------------------------------------------------- game rules
export function createInitialState() {
  return {
    v: 1,
    clues: [],
    keys: [],
    doors: {},
    flags: { openingSeen: false, siblingMet: false, endingSeen: false },
    position: { x: START.x, z: START.z, yaw: START.yaw },
    checkpoint: { x: START.x, z: START.z, yaw: START.yaw },
    zone: 'lobby',
    mental: 100,
    playSeconds: 0,
    seq: 0
  };
}

export function normalizeState(raw) {
  const base = createInitialState();
  if (!raw || typeof raw !== 'object') return base;
  const s = { ...base, ...raw };
  s.clues = Array.isArray(raw.clues) ? raw.clues.filter((c) => DIARY_IDS.includes(c)) : [];
  s.keys = Array.isArray(raw.keys) ? raw.keys.filter((k) => KEY_IDS.includes(k)) : [];
  s.doors = raw.doors && typeof raw.doors === 'object' ? { ...raw.doors } : {};
  s.flags = { ...base.flags, ...(raw.flags || {}) };
  s.position = { x: Number(raw.position?.x) || START.x, z: Number(raw.position?.z) || START.z, yaw: Number(raw.position?.yaw) || 0 };
  s.checkpoint = { x: Number(raw.checkpoint?.x) || START.x, z: Number(raw.checkpoint?.z) || START.z, yaw: Number(raw.checkpoint?.yaw) || 0 };
  s.mental = Math.max(0, Math.min(100, Number(raw.mental) || 100));
  s.playSeconds = Math.max(0, Math.min(86400, Number(raw.playSeconds) || 0));
  s.seq = Math.max(0, Number(raw.seq) || 0);
  s.zone = zoneAt(s.position.x, s.position.z) || 'lobby';
  return s;
}

function fail(code, message, status = 409) { return { ok: false, code, message, status }; }

function validPos(state, pos) {
  return pos && Number.isFinite(pos.x) && Number.isFinite(pos.z) && isWalkable(pos.x, pos.z, state);
}

export function canPickup(state, itemId) {
  const item = ITEM_MAP[itemId];
  if (!item) return { ok: false, code: 'NO_ITEM', message: '알 수 없는 물건이다.' };
  if (state.clues.includes(itemId) || state.keys.includes(itemId)) return { ok: false, code: 'ALREADY', message: '이미 주웠다.' };
  const missing = (item.reqClues || []).filter((c) => !state.clues.includes(c));
  if (missing.length) {
    const m = ITEM_MAP[missing[0]];
    return { ok: false, code: 'NEED_CLUE', message: `아직 필요하다: ${m ? m.name : missing[0]}`, missing };
  }
  return { ok: true };
}

export function canOpenDoor(state, doorId) {
  const door = DOORS.find((d) => d.id === doorId);
  if (!door) return { ok: false, code: 'NO_DOOR', message: '그런 문은 없다.' };
  if (state.doors[doorId]) return { ok: true, already: true, door };
  if (!state.keys.includes(door.requires)) {
    const k = ITEM_MAP[door.requires];
    return { ok: false, code: 'NEED_KEY', message: `${door.lockedMsg} (${k ? k.name : door.requires} 필요)` };
  }
  const missing = (door.prereqClues || []).filter((c) => !state.clues.includes(c));
  if (missing.length) {
    const m = ITEM_MAP[missing[0]];
    return { ok: false, code: 'NEED_CLUE', message: `문이 열리지 않는다. 아직 단서가 부족하다: ${m ? m.name : missing[0]}`, missing };
  }
  return { ok: true, door };
}

export function allClues(state) {
  return DIARY_IDS.every((id) => state.clues.includes(id));
}

// Pure reducer used by both server and client. Never mutates `state`.
export function applyAction(state, action) {
  const s = structuredClone(state);
  const type = action && action.type;
  const pos = action && action.pos;
  if (!type) return fail('BAD_ACTION', '잘못된 요청', 400);

  if (type === 'sync' || type === 'checkpoint') {
    if (!validPos(s, pos)) return fail('INVALID_POSITION', '갈 수 없는 위치다. (충돌/경계 차단)', 422);
    const z = zoneAt(pos.x, pos.z);
    if (!z || !isZoneAccessible(z, s)) return fail('INVALID_POSITION', '아직 열리지 않은 구역이다.', 422);
    if (dist2(s.position.x, s.position.z, pos.x, pos.z) > MAX_SYNC_JUMP) return fail('INVALID_POSITION', '한 번에 너무 멀리 이동할 수 없다.', 422);
    s.position = { x: pos.x, z: pos.z, yaw: Number.isFinite(pos.yaw) ? pos.yaw : s.position.yaw };
    s.zone = z;
    if (type === 'checkpoint') s.checkpoint = { ...s.position };
    if (action.mental != null) s.mental = Math.max(1, Math.min(100, Math.round(Number(action.mental))));
    if (action.playSeconds != null) s.playSeconds = Math.max(s.playSeconds, Math.min(86400, Math.round(Number(action.playSeconds))));
    s.seq++;
    return { ok: true, state: s, event: { type } };
  }

  if (type === 'pickup') {
    const id = action.id;
    const chk = canPickup(s, id);
    if (!chk.ok) return fail(chk.code, chk.message);
    const item = ITEM_MAP[id];
    if (!validPos(s, pos)) return fail('INVALID_POSITION', '갈 수 없는 위치다.');
    if (zoneAt(pos.x, pos.z) !== item.zone) return fail('WRONG_ZONE', '아직 그 물건이 있는 곳에 도달할 수 없다.');
    if (!isZoneAccessible(item.zone, s)) return fail('INVALID_POSITION', '아직 그 구역에는 들어갈 수 없다.', 422);
    if (dist2(pos.x, pos.z, item.pos[0], item.pos[1]) > INTERACT_RADIUS.pickup) return fail('TOO_FAR', '조금 더 가까이 가야 한다.');
    if (item.kind === 'clue') s.clues.push(id); else s.keys.push(id);
    s.position = { x: pos.x, z: pos.z, yaw: Number.isFinite(pos.yaw) ? pos.yaw : s.position.yaw };
    s.zone = item.zone;
    s.seq++;
    return { ok: true, state: s, event: { type: 'pickup', id, kind: item.kind, item } };
  }

  if (type === 'openDoor') {
    const chk = canOpenDoor(s, action.id);
    if (!chk.ok) return fail(chk.code, chk.message);
    const door = chk.door;
    if (chk.already) return { ok: true, state: s, event: { type: 'openDoor', id: door.id, already: true } };
    if (!validPos(s, pos)) return fail('INVALID_POSITION', '갈 수 없는 위치다.');
    const dz = zoneAt(pos.x, pos.z);
    if (!dz || !isZoneAccessible(dz, s)) return fail('INVALID_POSITION', '아직 열리지 않은 구역이다.', 422);
    if (dist2(pos.x, pos.z, door.center[0], door.center[1]) > INTERACT_RADIUS.door) return fail('TOO_FAR', '문에서 너무 멀다.');
    s.doors[door.id] = true;
    s.position = { x: pos.x, z: pos.z, yaw: Number.isFinite(pos.yaw) ? pos.yaw : s.position.yaw };
    s.zone = zoneAt(pos.x, pos.z) || s.zone;
    if (door.checkpoint && isWalkable(door.checkpoint.x, door.checkpoint.z, s)) s.checkpoint = { ...door.checkpoint };
    s.seq++;
    return { ok: true, state: s, event: { type: 'openDoor', id: door.id, door } };
  }

  if (type === 'sibling') {
    if (!allClues(s) || !s.doors.d_basement) return fail('LOCKED', '아직 동생에게 닿을 수 없다. 모든 단서와 지하실 문이 필요하다.');
    if (s.flags.siblingMet) return { ok: true, state: s, event: { type: 'sibling', already: true } };
    if (!validPos(s, pos)) return fail('INVALID_POSITION', '갈 수 없는 위치다.');
    if (zoneAt(pos.x, pos.z) !== 'basement') return fail('WRONG_ZONE', '지하실 안이어야 한다.');
    if (dist2(pos.x, pos.z, FINAL_POINT.x, FINAL_POINT.z) > INTERACT_RADIUS.sibling) return fail('TOO_FAR', '조금 더 가까이 가야 한다.');
    s.flags.siblingMet = true;
    s.position = { x: pos.x, z: pos.z, yaw: Number.isFinite(pos.yaw) ? pos.yaw : s.position.yaw };
    s.zone = 'basement';
    s.seq++;
    return { ok: true, state: s, event: { type: 'sibling' } };
  }

  if (type === 'opening') {
    s.flags.openingSeen = true;
    s.seq++;
    return { ok: true, state: s, event: { type: 'opening' } };
  }

  if (type === 'ending') {
    if (!s.flags.siblingMet) return fail('LOCKED', '아직 엔딩을 볼 수 없다. 동생 귀신을 먼저 만나야 한다.');
    if (!s.flags.endingSeen) s.flags.endingSeen = true;
    s.seq++;
    return { ok: true, state: s, event: { type: 'ending', firstTime: !state.flags.endingSeen } };
  }

  if (type === 'respawn') {
    if (!isWalkable(s.checkpoint.x, s.checkpoint.z, s)) return fail('INVALID_POSITION', '체크포인트가 유효하지 않다.');
    s.position = { ...s.checkpoint };
    s.zone = zoneAt(s.position.x, s.position.z) || s.zone;
    s.mental = Math.max(15, s.mental - 35);
    s.seq++;
    return { ok: true, state: s, event: { type: 'respawn', mental: s.mental } };
  }

  return fail('BAD_ACTION', '알 수 없는 요청', 400);
}

export const GHOST_COUNT = 5;

// Zone connectivity graph: an edge opens only when its door (if any) is open.
const ZONE_EDGES = [
  ['lobby', 'corridor', null],
  ['corridor', 'classroom', 'd_classroom'],
  ['corridor', 'artroom', 'd_art'],
  ['corridor', 'science', 'd_science'],
  ['corridor', 'office', 'd_office'],
  ['corridor', 'bathroom', 'd_bathroom'],
  ['corridor', 'basement', 'd_basement']
];
export function accessibleZones(state) {
  const doors = (state && state.doors) || {};
  const seen = new Set(['lobby']);
  const queue = ['lobby'];
  while (queue.length) {
    const cur = queue.shift();
    for (const [a, b, door] of ZONE_EDGES) {
      const other = a === cur ? b : (b === cur ? a : null);
      if (!other || seen.has(other)) continue;
      if (door && !doors[door]) continue;
      seen.add(other); queue.push(other);
    }
  }
  return seen;
}
export function isZoneAccessible(zone, state) {
  return accessibleZones(state).has(zone);
}

const MAX_SYNC_JUMP = 25; // meters between periodic syncs (sprint 4.35 m/s for ~4.5s ≈ 20m)

export const GAME_META = {
  title: '어둠의 학교',
  subtitle: 'THE DARK SCHOOL',
  version: '1.0.0',
  service: 'night-school-horror',
  endingTitle: '존재하지 않았던 동생',
  endingId: 'ending_not_exist'
};
