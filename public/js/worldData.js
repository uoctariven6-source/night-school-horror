// 《없는 아이》 (THE MISSING CHILD) v2.1.2 — shared world definition & authoritative game rules.
// Imported by the browser client, the Node server (validation / anti-cheat) and the test suite.
// No DOM or three.js dependencies here on purpose.
// 12 zones · 5 chapters · 6 puzzles · 8 ghosts · 3 floors + basement (laid out at X offsets, stairs teleport).

export const PLAYER_RADIUS = 0.3;
export const SPEEDS = { walk: 2.7, sprint: 4.35 };
export const INTERACT_RADIUS = { pickup: 2.6, door: 2.7, special: 2.6, stairs: 2.5, puzzle: 2.4 };

// Floor X offsets (each floor is built at y=0 in its own X band; stairs actions move between them).
export const FLOOR_OFFSET = { F1: 0, F2: 80, F3: 160, B1: 240 };

export const CHAPTERS = [
  { id: 'ch1', name: 'CH.1 아무도 없는 학교', zones: ['lobby', 'classroom', 'office'] },
  { id: 'ch2', name: 'CH.2 이상한 아이', zones: ['infirmary', 'bathroom'] },
  { id: 'ch3', name: 'CH.3 기억을 모으는 학교', zones: ['corridor2', 'science', 'library'] },
  { id: 'ch4', name: 'CH.4 들리는 목소리', zones: ['stair3', 'music', 'broadcast'] },
  { id: 'ch5', name: 'CH.5 마지막 장소', zones: ['basement'] }
];

export const ZONES = [
  { id: 'lobby', name: '1층 현관·복도', floor: '1F', chapter: 'ch1' },
  { id: 'classroom', name: '1학년 교실', floor: '1F', chapter: 'ch1' },
  { id: 'office', name: '교무실', floor: '1F', chapter: 'ch1' },
  { id: 'infirmary', name: '보건실', floor: '1F', chapter: 'ch2' },
  { id: 'bathroom', name: '화장실', floor: '1F', chapter: 'ch2' },
  { id: 'corridor2', name: '2층 복도', floor: '2F', chapter: 'ch3' },
  { id: 'science', name: '과학실', floor: '2F', chapter: 'ch3' },
  { id: 'library', name: '도서관', floor: '2F', chapter: 'ch3' },
  { id: 'stair3', name: '3층 계단', floor: '3F', chapter: 'ch4' },
  { id: 'music', name: '음악실', floor: '3F', chapter: 'ch4' },
  { id: 'broadcast', name: '방송실', floor: '3F', chapter: 'ch4' },
  { id: 'basement', name: '지하 창고·잠긴 방', floor: 'B1', chapter: 'ch5' }
];
export const ZONE_NAME = Object.fromEntries(ZONES.map((z) => [z.id, z.name]));
export const ZONE_CHAPTER = Object.fromEntries(ZONES.map((z) => [z.id, z.chapter]));
export const CHAPTER_NAME = Object.fromEntries(CHAPTERS.map((c) => [c.id, c.name]));

// Walkable rectangles (inner faces of walls), [x1, z1, x2, z2]. Global coordinates (floor offsets applied).
export const STATIC_RECTS = [
  // ---- 1F (offset 0)
  { id: 'lobby_hall', zone: 'lobby', floor: '1F', rect: [-4.15, 2.0, 4.15, 8.15] },
  { id: 'corridor1', zone: 'lobby', floor: '1F', rect: [-20.15, -2.0, 20.15, 2.0] },
  { id: 'classroom', zone: 'classroom', floor: '1F', rect: [-19.85, -9.85, -12.15, -2.15] },
  { id: 'office', zone: 'office', floor: '1F', rect: [-10.85, -9.85, -3.15, -2.15] },
  { id: 'infirmary', zone: 'infirmary', floor: '1F', rect: [-1.85, -9.85, 5.85, -2.15] },
  { id: 'bathroom', zone: 'bathroom', floor: '1F', rect: [7.15, 2.15, 12.85, 7.85] },
  // ---- 2F (offset +80)
  { id: 'corridor2', zone: 'corridor2', floor: '2F', rect: [59.85, -2.0, 100.15, 2.0] },
  { id: 'science', zone: 'science', floor: '2F', rect: [66.15, -9.85, 76.85, -2.15] },
  { id: 'library', zone: 'library', floor: '2F', rect: [82.15, -9.85, 92.85, -2.15] },
  // ---- 3F (offset +160)
  { id: 'stair3', zone: 'stair3', floor: '3F', rect: [139.85, -2.0, 180.15, 2.0] },
  { id: 'music', zone: 'music', floor: '3F', rect: [148.15, -9.85, 159.85, -2.15] },
  { id: 'broadcast', zone: 'broadcast', floor: '3F', rect: [162.15, -9.85, 171.85, -2.15] },
  // ---- B1 (offset +240) : one big storage room; the locked room is a walled pen inside it (OBSTACLES + inner door block)
  { id: 'basement', zone: 'basement', floor: 'B1', rect: [228.15, -6.85, 251.85, 6.85] }
];

// Locked doors. `doorway` is the passage rect that only becomes walkable once opened
// (for the inner pen `d_locked`, `innerBlock` is a collider removed when opened instead).
export const DOORS = [
  {
    id: 'd_classroom', name: '1학년 교실', zone: 'classroom',
    center: [-16.0, -2.0], doorway: [-16.8, -2.3, -15.2, -1.7], orientation: 'x',
    requires: 'key_classroom', prereqClues: ['toy', 'slipper'], reqPuzzles: [],
    lockedMsg: '1학년 교실 문이 잠겨 있다. 「1-1」 문패가 희미하게 빛난다. (1학년 교실 열쇠 필요)',
    checkpoint: { x: -16.0, z: -3.6, yaw: Math.PI }
  },
  {
    id: 'd_office', name: '교무실', zone: 'office',
    center: [-7.0, -2.0], doorway: [-7.8, -2.3, -6.2, -1.7], orientation: 'x',
    requires: 'key_office', prereqClues: ['toy', 'slipper'], reqPuzzles: ['p1'],
    lockedMsg: '교무실 문이 잠겨 있다. 문틈으로 모니터의 푸른 빛이 샌다. (교무실 열쇠 필요)',
    checkpoint: { x: -7.0, z: -3.6, yaw: Math.PI }
  },
  {
    id: 'd_infirmary', name: '보건실', zone: 'infirmary',
    center: [2.0, -2.0], doorway: [1.2, -2.3, 2.8, -1.7], orientation: 'x',
    requires: 'key_infirmary', prereqClues: ['student_record'], reqPuzzles: [],
    lockedMsg: '보건실 문이 잠겨 있다. 안에서 소독약 냄새가 새어 나온다. (보건실 열쇠 필요)',
    checkpoint: { x: 2.0, z: -3.4, yaw: Math.PI }
  },
  {
    id: 'd_bathroom', name: '화장실', zone: 'bathroom',
    center: [10.0, 2.0], doorway: [9.2, 1.7, 10.8, 2.3], orientation: 'x',
    requires: 'key_bathroom', prereqClues: ['child_drawing'], reqPuzzles: ['p2'],
    lockedMsg: '화장실 문이 잠겨 있다. 안에서 물방울 떨어지는 소리가 들린다. (화장실 열쇠 필요)',
    checkpoint: { x: 10.0, z: 3.5, yaw: 0 }
  },
  {
    id: 'd_science', name: '과학실', zone: 'science',
    center: [72.0, -2.0], doorway: [71.2, -2.3, 72.8, -1.7], orientation: 'x',
    requires: null, prereqClues: ['note_dark'], reqPuzzles: [],
    lockedMsg: '과학실 문이 굳게 닫혀 있다. 쪽지에 적힌 단서를 먼저 찾아야 할 것 같다.',
    checkpoint: { x: 72.0, z: -3.6, yaw: Math.PI }
  },
  {
    id: 'd_library', name: '도서관', zone: 'library',
    center: [88.0, -2.0], doorway: [87.2, -2.3, 88.8, -1.7], orientation: 'x',
    requires: null, prereqClues: ['recorder'], reqPuzzles: [],
    lockedMsg: '도서관 문이 잠겨 있다. 과학실에서 무언가를 찾아야 열릴 것 같다.',
    checkpoint: { x: 88.0, z: -3.6, yaw: Math.PI }
  },
  {
    id: 'd_music', name: '음악실', zone: 'music',
    center: [154.0, -2.0], doorway: [153.2, -2.3, 154.8, -1.7], orientation: 'x',
    requires: null, prereqClues: ['old_letter'], reqPuzzles: [],
    lockedMsg: '음악실 문이 잠겨 있다. 안에서 피아노 소리가 한 음씩 끊겨 들린다.',
    checkpoint: { x: 154.0, z: -3.6, yaw: Math.PI }
  },
  {
    id: 'd_broadcast', name: '방송실', zone: 'broadcast',
    center: [167.0, -2.0], doorway: [166.2, -2.3, 167.8, -1.7], orientation: 'x',
    requires: null, prereqClues: ['tape'], reqPuzzles: [],
    lockedMsg: '방송실 문이 잠겨 있다. 문 너머로 스피커 잡음이 들린다.',
    checkpoint: { x: 167.0, z: -3.6, yaw: Math.PI }
  },
  {
    id: 'd_locked', name: '잠긴 방', zone: 'basement',
    center: [244.6, -3.2], doorway: [244.6, -3.8, 244.9, -2.6], innerBlock: [244.5, -3.85, 244.95, -2.55], orientation: 'z',
    requires: null, prereqClues: [], reqPuzzles: ['p6'],
    lockedMsg: '잠긴 방 문에는 4자리 숫자 자물쇠가 걸려 있다. 네 개의 구역에서 모은 단서로 암호를 맞춰야 한다.',
    checkpoint: { x: 243.4, z: -3.2, yaw: -Math.PI / 2 }
  }
];

// Stairs / floor transitions.
export const STAIRS = [
  { id: 's_1f_2f_up', name: '2층 계단', floorLabel: '1F → 2F', fromZone: 'lobby', pos: [15.4, 0.9], to: { x: 62.0, z: 0.0, yaw: Math.PI }, requires: 'key_2f',
    lockedMsg: '2층 계단으로 통하는 철망 문이 잠겨 있다. (2층 계단 열쇠 필요)' },
  { id: 's_2f_1f_down', name: '1층으로 내려가기', floorLabel: '2F → 1F', fromZone: 'corridor2', pos: [62.0, 0.0], to: { x: 15.4, z: 0.9, yaw: 0 } },
  { id: 's_2f_3f_up', name: '3층 계단', floorLabel: '2F → 3F', fromZone: 'corridor2', pos: [97.8, 0.0], to: { x: 157.0, z: 0.0, yaw: Math.PI }, requires: 'key_3f',
    lockedMsg: '3층 계단 문이 잠겨 있다. (3층 계단 열쇠 필요)' },
  { id: 's_3f_2f_down', name: '2층으로 내려가기', floorLabel: '3F → 2F', fromZone: 'stair3', pos: [157.0, 0.0], to: { x: 97.8, z: 0.0, yaw: 0 } },
  { id: 's_1f_b1_down', name: '지하 창고', floorLabel: '1F → B1', fromZone: 'lobby', pos: [18.6, 0.0], to: { x: 230.0, z: 0.0, yaw: -Math.PI / 2 }, requires: 'key_basement',
    lockedMsg: '지하 창고 철문이 굳게 잠겨 있다. 「출입금지」 팻말이 붙어 있다. (지하 창고 열쇠 필요)' },
  { id: 's_b1_1f_up', name: '1층으로 올라가기', floorLabel: 'B1 → 1F', fromZone: 'basement', pos: [230.0, 0.0], to: { x: 18.6, z: 0.0, yaw: Math.PI }, requires: 'key_basement' }
];

// Pickups (clues, code digits & keys). `pos` is the interact anchor used for distance checks.
export const ITEMS = [
  // ---------- CH.1
  { id: 'toy', kind: 'clue', zone: 'lobby', name: '노란색 장난감', short: '노란 장난감', pos: [-2.55, 4.2], reqClues: [], reqPuzzles: [],
    desc: '현관 바닥에 뒹굴던 노란색 장난감 자동차. 동생이 늘 손에 쥐고 다니던 것이다. 아직 미지근하다. — 복도 끝에서 작은 그림자가 스쳐 지나갔다.' },
  { id: 'slipper', kind: 'clue', zone: 'lobby', name: '작은 실내화', short: '실내화', pos: [-3.1, 6.2], reqClues: [], reqPuzzles: [],
    desc: '신발장 구석에 놓인 작은 노란 실내화 한 짝. 다른 한 짝은 없다. 동생은 맨발로 어딘가로 뛰어갔을까?' },
  { id: 'signboard', kind: 'clue', zone: 'lobby', name: '오래된 학교 안내판', short: '학교 안내판', pos: [3.3, 7.1], reqClues: [], reqPuzzles: [],
    desc: '「세마고등학교 안내도」 — 1층: 현관· 교무실·보건실·화장실 / 2층: 과학실·도서관 / 3층: 음악실·방송실 / 지하: 창고. 2층·3층·지하로 가는 계단은 각각 열쇠가 필요하다.' },
  { id: 'key_classroom', kind: 'key', zone: 'lobby', name: '1학년 교실 열쇠', short: '교실 열쇠', pos: [-3.55, 5.3], reqClues: ['slipper'], reqPuzzles: [],
    desc: '실내화가 들어 있던 신발장 칸 깊은 곳에서 나온 녹슨 열쇠. 「1-1」이라고 적혀 있다. 복도 북쪽 1학년 교실 문을 열 수 있다.' },
  { id: 'key_office', kind: 'key', zone: 'classroom', name: '교무실 열쇠', short: '교무실 열쇠', pos: [-16.0, -8.5], reqClues: ['toy'], reqPuzzles: ['p1'],
    desc: '교탁 서랍 안에서 나온 열쇠. 「교무실」 표찰이 달려 있다. 복도 북쪽 교무실 문을 열 수 있다.' },
  { id: 'student_record', kind: 'clue', zone: 'office', name: '찢어진 학생 기록', short: '학생 기록', pos: [-8.9, -8.2], reqClues: [], reqPuzzles: [],
    desc: '「이 아이는 다른 아이들과 조금 다르게 세상을 경험한다. 소리와 촉감으로 세상을 읽는다.」 — 이름이 적힌 부분만 도려내져 있다.' },
  { id: 'key_infirmary', kind: 'key', zone: 'office', name: '보건실 열쇠', short: '보건실 열쇠', pos: [-3.6, -8.5], reqClues: ['student_record'], reqPuzzles: [],
    desc: '교무실 열쇠함에서 꺼낸 열쇠. 「보건실」 표찰이 달려 있다.' },
  // ---------- CH.2
  { id: 'child_drawing', kind: 'clue', zone: 'infirmary', name: '어린아이의 그림', short: '아이의 그림', pos: [4.4, -7.7], reqClues: ['student_record'], reqPuzzles: [],
    codeDigit: { zone: '보건실', digit: 3 },
    desc: '침대 밑에서 나온 크레용 그림. 웃는 아이 셋이 나란히 손을 잡고 있다. 그림 아래에 「3」이라고 눌러 쓴 자국이 있다. — 보건실 단서: 3' },
  { id: 'key_bathroom', kind: 'key', zone: 'infirmary', name: '화장실 열쇠', short: '화장실 열쇠', pos: [-1.0, -9.0], reqClues: ['child_drawing'], reqPuzzles: ['p2'],
    desc: '약품장 안쪽에서 나온 열쇠. 「화장실」 표찰이 달려 있다.' },
  { id: 'key_2f', kind: 'key', zone: 'bathroom', name: '2층 계단 열쇠', short: '2층 계단 열쇠', pos: [12.2, 6.4], reqClues: ['child_drawing'], reqPuzzles: [],
    desc: '칸막이 안쪽 세면대 뒤에 붙어 있던 열쇠. 「2층 계단」이라고 적혀 있다.' },
  // ---------- CH.3
  { id: 'note_dark', kind: 'clue', zone: 'corridor2', name: '쪽지', short: '쪽지', pos: [64.8, -0.6], reqClues: ['child_drawing'], reqPuzzles: [],
    desc: '「불이 꺼지면 내가 어디 있는지 알려줄게.」 — 삐뚤빼뚤한 글씨. 복도 끝의 아이가 사라진 자리에 떨어져 있었다.' },
  { id: 'recorder', kind: 'clue', zone: 'science', name: '녹음기', short: '녹음기', pos: [73.4, -8.4], reqClues: ['note_dark'], reqPuzzles: ['p3'],
    codeDigit: { zone: '과학실', digit: 3 },
    desc: '숨겨진 서랍에서 나온 낡은 녹음기. 재생 버튼을 누르자 희미한 목소리가 흘러나온다. 「…형, 나 여기 있어.」 옆면에 그림 세 장이 붙어 있다. — 과학실 단서: 3' },
  { id: 'old_letter', kind: 'clue', zone: 'library', name: '오래된 편지', short: '오래된 편지', pos: [84.1, -5.1], reqClues: ['recorder'], reqPuzzles: ['p4'],
    codeDigit: { zone: '도서관', digit: 1 },
    desc: '가장 낮은 책장에서 나온 「시각」이라는 책 사이에 끼워진 편지 한 장. 「나는 태어날 때부터 앞을 볼 수 없었지만, 늘 곁에 있던 형을 가장 좋아했어.」 — 도서관 단서: 1' },
  { id: 'key_3f', kind: 'key', zone: 'library', name: '3층 계단 열쇠', short: '3층 계단 열쇠', pos: [90.5, -4.2], reqClues: ['old_letter'], reqPuzzles: ['p4'],
    desc: '사서 책상 위에서 찾은 열쇠. 「3층 계단」이라고 적혀 있다.' },
  // ---------- CH.4
  { id: 'tape', kind: 'clue', zone: 'music', name: '카세트테이프', short: '카세트테이프', pos: [157.0, -7.6], reqClues: ['old_letter'], reqPuzzles: ['p5'],
    codeDigit: { zone: '음악실', digit: 3 },
    desc: '피아노 아래에서 나온 카세트테이프. 「형이 나를 찾으러 왔으면 좋겠다. 나 혼자 있는 건 싫어.」 라벨에는 악기 세 개가 그려져 있다. — 음악실 단서: 3' },
  { id: 'student_list', kind: 'clue', zone: 'broadcast', name: '오래된 학생 명단', short: '학생 명단', pos: [168.2, -7.9], reqClues: ['tape'], reqPuzzles: [],
    desc: '방송실 컴퓨터 모니터에 떠 있던 명단. 「1학년 3반 이서윤」 — 그리고 맨 아래, 지워지지 않은 이름 하나. 「이서준 (5세)」. 형의 이름 옆에 동생의 이름이 나란히 적혀 있다.' },
  { id: 'key_basement', kind: 'key', zone: 'broadcast', name: '지하 창고 열쇠', short: '지하 창고 열쇠', pos: [170.0, -7.9], reqClues: ['student_list'], reqPuzzles: [],
    desc: '컴퓨터 모니터 뒤에 테이프로 붙어 있던 열쇠. 「지하 창고」라고 적혀 있다. 1층 복도 동쪽 끝의 철문을 열 수 있다.' },
  // ---------- CH.5
  { id: 'back_picture', kind: 'clue', zone: 'basement', name: '그림 뒷면', short: '그림 뒷면', pos: [249.8, -4.5], reqClues: ['child_drawing', 'recorder', 'old_letter', 'tape'], reqPuzzles: ['p6'],
    desc: '작은 의자 위에 놓인 그림의 뒷면. 크레용으로 눌러 쓴 글씨가 보인다. 「형은 나를 기억할까?」 — 그리고 방의 불이 꺼진다.' }
];
export const ITEM_MAP = Object.fromEntries(ITEMS.map((i) => [i.id, i]));
export const CLUE_IDS = ITEMS.filter((i) => i.kind === 'clue').map((i) => i.id);
export const KEY_IDS = ITEMS.filter((i) => i.kind === 'key').map((i) => i.id);
export const DIARY_IDS = CLUE_IDS; // legacy alias
export const CODE_CLUE_IDS = ITEMS.filter((i) => i.codeDigit).map((i) => i.id);

// Puzzle definitions & in-world spots.
export const PUZZLE_DATA = {
  p1: {
    zone: 'classroom', chapter: 'ch1', name: '책상 6개 키 순서대로 배치',
    desks: [
      { name: '김하은', height: 118 }, { name: '박시우', height: 121 }, { name: '이지호', height: 124 },
      { name: '최수아', height: 127 }, { name: '정민준', height: 130 }, { name: '한유나', height: 133 }
    ],
    initial: [3, 0, 5, 2, 4, 1],
    hint: '왼쪽부터 키가 작은 순서대로 앉힌다. 책상마다 이름과 키가 적혀 있다. (118 → 121 → 124 → 127 → 130 → 133)'
  },
  p2: { zone: 'infirmary', chapter: 'ch2', name: '약품장 숫자 자물쇠', code: '321', hint: '약품 투약 기록: 오전 3명 · 점심 후 2명 · 오후 1명 → 321' },
  p3: {
    zone: 'science', chapter: 'ch3', name: '빛과 그림자 퍼즐', sequence: ['sun', 'moon', 'star'],
    labels: { sun: '해', moon: '달', star: '별' },
    hint: '과학실 그림: 해가 진 뒤 달이 뜨고, 그 다음 별이 빛난다. (해 → 달 → 별)'
  },
  p4: {
    zone: 'library', chapter: 'ch3', name: "사라진 책 '시각' 찾기", answer: 'low',
    shelves: { high: '높은 책장 (5단)', mid: '중간 책장 (3단)', low: '낮은 책장 (1단)' },
    hint: '「시각」은 가장 낮은 책장에 꽂혀 있다고 했다. 낮은 책장을 살펴보자.'
  },
  p5: {
    zone: 'music', chapter: 'ch4', name: '소리 순서 맞추기', sequence: ['piano', 'bell', 'musicbox'],
    labels: { piano: '피아노', bell: '종', musicbox: '오르골' },
    hint: '악보판에 적힌 순서: 피아노 → 종 → 오르골. 순서를 틀리면 처음부터 다시.'
  },
  p6: { zone: 'basement', chapter: 'ch5', name: '잠긴 방 4자리 암호', code: '3331', hint: '보건실 3 · 과학실 3 · 음악실 3 · 도서관 1 → 3331' }
};
export const PUZZLE_IDS = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'];

export const PUZZLE_SPOTS = [
  ...[0, 1, 2, 3, 4, 5].map((slot) => ({
    id: `p1_desk${slot}`, puzzle: 'p1', kind: 'p1desk', slot, zone: 'classroom',
    pos: [-18.65 + slot * 1.05, -5.6], radius: 2.1, label: '책상 살펴보기'
  })),
  { id: 'p2_lock', puzzle: 'p2', kind: 'code', zone: 'infirmary', pos: [-1.0, -9.0], radius: 2.5, label: '약품장 자물쇠 조작하기' },
  { id: 'p3_sun', puzzle: 'p3', kind: 'p3pick', choice: 'sun', zone: 'science', pos: [66.5, -6.6], radius: 2.4, label: '거울 장치 — 해' },
  { id: 'p3_moon', puzzle: 'p3', kind: 'p3pick', choice: 'moon', zone: 'science', pos: [66.5, -5.2], radius: 2.4, label: '거울 장치 — 달' },
  { id: 'p3_star', puzzle: 'p3', kind: 'p3pick', choice: 'star', zone: 'science', pos: [66.5, -3.8], radius: 2.4, label: '거울 장치 — 별' },
  { id: 'p4_high', puzzle: 'p4', kind: 'shelf', choice: 'high', zone: 'library', pos: [84.0, -9.0], radius: 2.5, label: '높은 책장 살펴보기' },
  { id: 'p4_mid', puzzle: 'p4', kind: 'shelf', choice: 'mid', zone: 'library', pos: [91.0, -9.0], radius: 2.5, label: '중간 책장 살펴보기' },
  { id: 'p4_low', puzzle: 'p4', kind: 'shelf', choice: 'low', zone: 'library', pos: [84.1, -5.1], radius: 2.5, label: '낮은 책장 살펴보기' },
  { id: 'p5_piano', puzzle: 'p5', kind: 'inst', choice: 'piano', zone: 'music', pos: [157.2, -7.4], radius: 2.7, label: '피아노 연주하기' },
  { id: 'p5_bell', puzzle: 'p5', kind: 'inst', choice: 'bell', zone: 'music', pos: [149.8, -8.6], radius: 2.4, label: '종 울리기' },
  { id: 'p5_musicbox', puzzle: 'p5', kind: 'inst', choice: 'musicbox', zone: 'music', pos: [150.1, -3.9], radius: 2.4, label: '오르골 돌리기' },
  { id: 'p6_lock', puzzle: 'p6', kind: 'code', zone: 'basement', pos: [243.3, -3.2], radius: 2.5, label: '4자리 숫자 자물쇠 조작하기' }
];

// Client-side scripted observation spots (hints, curtain, mirror, blackboard, wall drawings).
export const SPECIAL_SPOTS = [
  { id: 'blackboard', zone: 'classroom', pos: [-16.0, -9.6], radius: 2.7, label: '칠판 읽기' },
  { id: 'class_notice', zone: 'classroom', pos: [-12.5, -7.3], radius: 2.4, label: '교실 게시물 읽기' },
  { id: 'curtain', zone: 'infirmary', pos: [4.4, -6.15], radius: 2.4, label: '커튼 열어 보기' },
  { id: 'infirmary_log', zone: 'infirmary', pos: [-0.1, -4.0], radius: 2.3, label: '투약 기록 읽기' },
  { id: 'mirror', zone: 'bathroom', pos: [7.5, 5.2], radius: 2.6, label: '거울 들여다보기' },
  { id: 'science_poster', zone: 'science', pos: [76.7, -5.4], radius: 2.6, label: '빛과 그림자 그림 읽기' },
  { id: 'library_plaque', zone: 'library', pos: [84.1, -4.4], radius: 2.4, label: '낮은 책장 안내판 읽기' },
  { id: 'music_sheet', zone: 'music', pos: [152.6, -8.6], radius: 2.5, label: '악보판 읽기' },
  { id: 'broadcast_console', zone: 'broadcast', pos: [168.4, -7.8], radius: 2.7, label: '방송 컴퓨터 살펴보기' },
  { id: 'basement_photos', zone: 'basement', pos: [234.0, 6.2], radius: 2.8, label: '벽에 붙은 그림들 살펴보기' }
];

// Solid furniture / prop colliders (AABB [x1,z1,x2,z2]). Visual props in school.js match these.
export const OBSTACLES = [
  // ---------- 1F lobby hall
  { id: 'shoe_rack', zone: 'lobby', rect: [-4.15, 3.0, -3.35, 6.8] },
  { id: 'security_desk', zone: 'lobby', rect: [1.6, 5.4, 3.3, 6.4] },
  { id: 'lobby_plant', zone: 'lobby', rect: [-3.95, 7.2, -3.35, 7.8] },
  { id: 'lobby_notice', zone: 'lobby', rect: [3.5, 6.9, 4.1, 8.1] },
  // ---------- 1F corridor
  { id: 'lockers_1f_a', zone: 'lobby', rect: [-19.8, -2.0, -17.35, -1.45] },
  { id: 'lockers_1f_b', zone: 'lobby', rect: [-12.0, -2.0, -10.2, -1.45] },
  { id: 'lockers_1f_c', zone: 'lobby', rect: [-2.6, -2.0, -0.6, -1.45] },
  { id: 'bench_1f_a', zone: 'lobby', rect: [4.4, 1.25, 6.4, 1.85] },
  { id: 'bench_1f_b', zone: 'lobby', rect: [12.6, 1.25, 14.4, 1.85] },
  { id: 'stair_gate_1f', zone: 'lobby', rect: [13.2, -2.0, 14.6, -1.55] },
  // ---------- classroom
  { id: 'teacher_desk', zone: 'classroom', rect: [-16.8, -8.9, -15.2, -8.1] },
  ...[-18.65, -17.6, -16.55, -15.5, -14.45, -13.4].map((x, i) => ({ id: `desk_p1_${i}`, zone: 'classroom', rect: [x - 0.48, -6.05, x + 0.48, -5.15] })),
  { id: 'class_bookshelf', zone: 'classroom', rect: [-19.85, -8.8, -19.35, -6.2] },
  { id: 'class_cubby', zone: 'classroom', rect: [-13.3, -9.85, -12.15, -9.25] },
  { id: 'class_podium', zone: 'classroom', rect: [-17.2, -9.85, -15.0, -9.4] },
  // ---------- office
  { id: 'off_desk_1', zone: 'office', rect: [-9.9, -8.8, -8.3, -8.1] },
  { id: 'off_desk_2', zone: 'office', rect: [-6.2, -8.8, -4.7, -8.1] },
  { id: 'off_desk_3', zone: 'office', rect: [-9.9, -6.0, -8.3, -5.4] },
  { id: 'off_desk_4', zone: 'office', rect: [-6.2, -6.0, -4.7, -5.4] },
  { id: 'off_filing', zone: 'office', rect: [-10.85, -9.85, -10.0, -9.0] },
  { id: 'off_sofa', zone: 'office', rect: [-10.85, -4.3, -10.0, -2.8] },
  { id: 'off_bookshelf', zone: 'office', rect: [-3.9, -4.4, -3.15, -3.4] },
  // ---------- infirmary
  { id: 'inf_bed_1', zone: 'infirmary', rect: [3.4, -9.2, 5.4, -6.7] },
  { id: 'inf_bed_2', zone: 'infirmary', rect: [3.4, -5.4, 5.4, -2.9] },
  { id: 'inf_cabinet', zone: 'infirmary', rect: [-1.85, -9.85, -0.35, -9.1] },
  { id: 'inf_desk', zone: 'infirmary', rect: [-0.6, -4.5, 1.0, -3.7] },
  { id: 'inf_sink', zone: 'infirmary', rect: [-1.85, -6.8, -1.4, -4.8] },
  // ---------- bathroom
  { id: 'bath_sink', zone: 'bathroom', rect: [7.15, 3.0, 7.8, 7.2] },
  { id: 'bath_stalls', zone: 'bathroom', rect: [12.0, 3.2, 12.85, 7.4] },
  { id: 'bath_bucket', zone: 'bathroom', rect: [12.15, 7.45, 12.85, 7.85] },
  // ---------- 2F corridor
  { id: 'lockers_2f_a', zone: 'corridor2', rect: [64.0, -2.0, 66.2, -1.45] },
  { id: 'lockers_2f_b', zone: 'corridor2', rect: [77.6, -2.0, 80.2, -1.45] },
  { id: 'lockers_2f_c', zone: 'corridor2', rect: [93.4, -2.0, 96.0, -1.45] },
  { id: 'bench_2f', zone: 'corridor2', rect: [80.8, 1.25, 83.0, 1.85] },
  // ---------- science
  { id: 'sci_tube_a', zone: 'science', rect: [67.0, -9.1, 67.8, -8.3] },
  { id: 'sci_tube_b', zone: 'science', rect: [69.8, -9.1, 70.6, -8.3] },
  { id: 'sci_tube_c', zone: 'science', rect: [75.6, -9.1, 76.4, -8.3] },
  { id: 'sci_bench_a', zone: 'science', rect: [69.5, -6.5, 71.5, -5.8] },
  { id: 'sci_bench_b', zone: 'science', rect: [73.5, -6.5, 75.5, -5.8] },
  { id: 'sci_demo', zone: 'science', rect: [72.4, -8.9, 74.4, -8.2] },
  { id: 'sci_shelf', zone: 'science', rect: [66.15, -9.85, 66.9, -7.6] },
  // ---------- library
  { id: 'lib_shelf_high', zone: 'library', rect: [82.6, -9.85, 85.4, -9.2] },
  { id: 'lib_shelf_mid', zone: 'library', rect: [89.6, -9.85, 92.4, -9.2] },
  { id: 'lib_shelf_low', zone: 'library', rect: [82.6, -5.4, 85.6, -4.8] },
  { id: 'lib_shelf_hide', zone: 'library', rect: [85.75, -6.6, 85.98, -5.4] },
  { id: 'lib_table', zone: 'library', rect: [88.2, -7.6, 90.4, -6.8] },
  { id: 'lib_desk', zone: 'library', rect: [89.6, -4.6, 91.4, -3.8] },
  // ---------- 3F corridor (stair3)
  { id: 'lockers_3f_a', zone: 'stair3', rect: [164.0, -2.0, 166.0, -1.45] },
  { id: 'lockers_3f_b', zone: 'stair3', rect: [174.0, -2.0, 177.0, -1.45] },
  { id: 'bench_3f', zone: 'stair3', rect: [160.4, 1.3, 162.2, 1.85] },
  // ---------- music
  { id: 'mus_piano', zone: 'music', rect: [155.6, -8.8, 158.8, -7.0] },
  { id: 'mus_bell', zone: 'music', rect: [149.2, -9.0, 150.4, -8.2] },
  { id: 'mus_box_table', zone: 'music', rect: [149.4, -4.4, 150.8, -3.4] },
  { id: 'mus_chairs', zone: 'music', rect: [152.0, -6.4, 154.0, -5.8] },
  // ---------- broadcast
  { id: 'brd_console', zone: 'broadcast', rect: [165.8, -9.85, 170.4, -7.4] },
  { id: 'brd_rack', zone: 'broadcast', rect: [162.15, -9.85, 163.2, -7.6] },
  { id: 'brd_booth_wall', zone: 'broadcast', rect: [164.6, -9.85, 165.0, -8.2] },
  // ---------- basement (locked-room walls are colliders inside the big room)
  { id: 'base_crates_a', zone: 'basement', rect: [232.0, 2.0, 233.6, 3.6] },
  { id: 'base_crates_b', zone: 'basement', rect: [235.4, 2.0, 237.0, 3.6] },
  { id: 'base_shelf', zone: 'basement', rect: [228.15, -6.85, 231.2, -6.0] },
  { id: 'base_bench', zone: 'basement', rect: [230.0, -5.2, 231.8, -4.2] },
  { id: 'base_pillar_a', zone: 'basement', rect: [239.4, 1.2, 240.0, 1.8] },
  { id: 'base_pillar_b', zone: 'basement', rect: [234.2, -3.6, 234.8, -3.0] },
  { id: 'inner_north', zone: 'basement', rect: [244.6, -5.6, 250.9, -5.3] },
  { id: 'inner_south', zone: 'basement', rect: [244.6, -1.7, 250.9, -1.4] },
  { id: 'inner_east', zone: 'basement', rect: [250.6, -5.6, 250.9, -1.4] },
  { id: 'inner_west_a', zone: 'basement', rect: [244.6, -5.6, 244.9, -3.85] },
  { id: 'inner_west_b', zone: 'basement', rect: [244.6, -2.55, 244.9, -1.4] },
  { id: 'inner_chair', zone: 'basement', rect: [247.1, -4.9, 247.9, -4.1] }
];

export const HIDE_SPOTS = [
  { id: 'hide_locker_1f', zone: 'lobby', pos: [-18.6, -1.0], label: '녹슨 사물함에 숨기' },
  { id: 'hide_locker_2f', zone: 'corridor2', pos: [62.0, -1.0], label: '2층 사물함에 숨기' },
  { id: 'hide_stall', zone: 'bathroom', pos: [11.2, 5.0], label: '화장실 칸막이에 숨기' },
  { id: 'hide_shelf', zone: 'library', pos: [85.8, -7.1], label: '책장 사이에 숨기' },
  { id: 'hide_locker_3f', zone: 'stair3', pos: [176.0, -1.0], label: '3층 사물함에 숨기' }
];

// Ghost patrol waypoints (loop). Every point & segment stays inside one walkable zone.
export const PATROLS = {
  librarian: { zone: 'library', speed: 1.35, chaseSpeed: 3.2, sight: 10.5, hear: 9.0, points: [[86.4, -8.5], [86.4, -6.1], [92.2, -6.1], [92.2, -2.8], [86.0, -2.8], [83.6, -2.8], [83.6, -4.0], [86.4, -4.0]] }
};

// Ghost roster — 8 types.
export const GHOSTS = [
  { id: 'teacher', name: '칠판 앞의 선생님', ai: 'watcher', zone: 'classroom', desc: '고개만으로 플레이어의 움직임을 따라오는 감시형 귀신' },
  { id: 'underbed', name: '침대 밑의 아이', ai: 'lurker', zone: 'infirmary', desc: '커튼 뒤에 숨어 「나도 같이 놀고 싶어」라고 속삭이는 잠복형 귀신' },
  { id: 'mirror', name: '거울 속 아이', ai: 'chaser', zone: 'bathroom', desc: '거울 속에서 점점 가까워지다 현실로 튀어나오는 추격형 귀신' },
  { id: 'tube', name: '유리관 속 학생', ai: 'deceiver', zone: 'science', desc: '바라보면 다른 유리관으로 옮겨가 길을 헷갈리게 하는 교란형 귀신' },
  { id: 'librarian', name: '책장 사이의 사서', ai: 'patrol', zone: 'library', desc: '소리를 듣고 달려드는 순찰형 귀신 — 책장 사이에 숨으면 피할 수 있다' },
  { id: 'pianist', name: '피아노 치는 아이', ai: 'sound', zone: 'music', desc: '발소리와 소음을 듣고 따라오는 소리형 귀신' },
  { id: 'announcer', name: '방송실의 안내 방송', ai: 'voice', zone: 'broadcast', desc: '스피커로 끊임없이 속삭이는 심리 교란형 귀신' },
  { id: 'child', name: '동생 귀신', ai: 'final', zone: 'basement', desc: '5살 동생의 형체 — 마지막 장소에서 마주한다' }
];
export const GHOST_COUNT = GHOSTS.length;

export const START = { x: 0.0, z: 5.4, yaw: 0.0 };
export const FINAL_POINT = { x: 249.8, z: -4.5 }; // 그림 뒷면 (basement locked room)
export const BACK_PICTURE_POINT = { x: 249.8, z: -4.5 };

// ---------------------------------------------------------------- walls (visual only; collision uses rects)
function wallSeg(a, b, floor, side, h) { return { a, b, floor, side, h }; }
function gappedLine(ox, fixed, along, from, to, gaps, horiz, floor, side, h) {
  const segs = [];
  let cur = from;
  const sorted = [...gaps].sort((p, q) => p[0] - q[0]);
  for (const [g1, g2] of sorted) {
    if (g1 > cur + 0.01) segs.push(horiz ? wallSeg([ox + cur, fixed], [ox + g1, fixed], floor, side, h) : wallSeg([ox + fixed, cur], [ox + fixed, g1], floor, side, h));
    cur = Math.max(cur, g2);
  }
  if (to > cur + 0.01) segs.push(horiz ? wallSeg([ox + cur, fixed], [ox + to, fixed], floor, side, h) : wallSeg([ox + fixed, cur], [ox + fixed, to], floor, side, h));
  return segs;
}
function roomWalls(ox, rect, floor, h, doorGaps, side) {
  const [x1, z1, x2, z2] = rect;
  const w = [];
  // north (z1), west (x1), east (x2)
  w.push(...gappedLine(ox, z1, 'x', x1, x2, (doorGaps && doorGaps.N) || [], true, floor, 'N', h));
  w.push(...gappedLine(ox, x1, 'z', z1, z2, (doorGaps && doorGaps.W) || [], false, floor, 'W', h));
  w.push(...gappedLine(ox, x2, 'z', z1, z2, (doorGaps && doorGaps.E) || [], false, floor, 'E', h));
  if (!side || side === 'S') w.push(...gappedLine(ox, z2, 'x', x1, x2, (doorGaps && doorGaps.S) || [], true, floor, 'S', h));
  return w;
}

// Doorway gaps are derived from DOORS so corridor walls AND room walls always leave the exact same opening.
// (v2.0.0 bug: room walls were emitted without gaps, so an opened door still showed a wall 15cm behind the leaf.)
function doorGap(id, ox = 0) { const d = DOORS.find((x) => x.id === id); return d ? (d.orientation === 'x' ? [[d.doorway[0] - ox, d.doorway[2] - ox]] : [[d.doorway[1] - ox, d.doorway[3] - ox]]) : []; }
function doorGaps(ids, ox = 0) { return ids.flatMap((id) => doorGap(id, ox)); }
// Full-width corridor-facing wall gap of a room plus its exact doorway rectangle (for sightline tests & threshold floors).
export const DOOR_CLEARANCES = DOORS.map((d) => ({
  id: d.id, zone: d.zone, floor: floorAt(d.center[0]), orientation: d.orientation,
  opening: d.orientation === 'x' ? [d.doorway[0], d.center[1], d.doorway[2], d.center[1]] : [d.center[0], d.doorway[1], d.center[0], d.doorway[3]],
  rect: d.doorway
}));

export const WALLS = (() => {
  const W = [];
  const h = 3.4, hb = 2.8;
  // ===== 1F (ox 0)
  W.push(...gappedLine(0, -2, 'x', -20.15, 20.15, doorGaps(['d_classroom', 'd_office', 'd_infirmary']), true, '1F', 'N', h)); // corridor north
  W.push(...gappedLine(0, 2, 'x', -20.15, 20.15, [[-4.15, 4.15], ...doorGaps(['d_bathroom'])], true, '1F', 'S', h)); // corridor south
  W.push(wallSeg([-20.15, -2], [-20.15, 2], '1F', 'W', h), wallSeg([20.15, -2], [20.15, 2], '1F', 'E', h));
  W.push(...roomWalls(0, [-19.85, -9.85, -12.15, -2.15], '1F', h, { S: doorGaps(['d_classroom']) }));
  W.push(...roomWalls(0, [-10.85, -9.85, -3.15, -2.15], '1F', h, { S: doorGaps(['d_office']) }));
  W.push(...roomWalls(0, [-1.85, -9.85, 5.85, -2.15], '1F', h, { S: doorGaps(['d_infirmary']) }));
  W.push(...roomWalls(0, [7.15, 2.15, 12.85, 7.85], '1F', h, { N: doorGaps(['d_bathroom']) }));
  // lobby hall walls (west, east, south)
  W.push(wallSeg([-4.15, 2], [-4.15, 8.15], '1F', 'W', h), wallSeg([4.15, 2], [4.15, 8.15], '1F', 'E', h), wallSeg([-4.15, 8.15], [4.15, 8.15], '1F', 'S', h));
  // ===== 2F (ox 80) — gappedLine/roomWalls add ox, so gaps are local to the floor band
  W.push(...gappedLine(80, -2, 'x', -20.15, 20.15, doorGaps(['d_science', 'd_library'], 80), true, '2F', 'N', h));
  W.push(wallSeg([59.85, 2], [100.15, 2], '2F', 'S', h));
  W.push(wallSeg([59.85, -2], [59.85, 2], '2F', 'W', h), wallSeg([100.15, -2], [100.15, 2], '2F', 'E', h));
  W.push(...roomWalls(80, [-13.85, -9.85, -3.15, -2.15], '2F', h, { S: doorGaps(['d_science'], 80) }));
  W.push(...roomWalls(80, [2.15, -9.85, 12.85, -2.15], '2F', h, { S: doorGaps(['d_library'], 80) }));
  // ===== 3F (ox 160)
  W.push(...gappedLine(160, -2, 'x', -20.15, 20.15, doorGaps(['d_music', 'd_broadcast'], 160), true, '3F', 'N', h));
  W.push(wallSeg([139.85, 2], [180.15, 2], '3F', 'S', h));
  W.push(wallSeg([139.85, -2], [139.85, 2], '3F', 'W', h), wallSeg([180.15, -2], [180.15, 2], '3F', 'E', h));
  W.push(...roomWalls(160, [-11.85, -9.85, -0.15, -2.15], '3F', h, { S: doorGaps(['d_music'], 160) }));
  W.push(...roomWalls(160, [2.15, -9.85, 11.85, -2.15], '3F', h, { S: doorGaps(['d_broadcast'], 160) }));
  // ===== B1 (ox 240)
  W.push(wallSeg([228.15, -6.85], [228.15, 6.85], 'B1', 'W', hb), wallSeg([251.85, -6.85], [251.85, 6.85], 'B1', 'E', hb));
  W.push(wallSeg([228.15, -6.85], [251.85, -6.85], 'B1', 'N', hb), wallSeg([228.15, 6.85], [251.85, 6.85], 'B1', 'S', hb));
  // inner locked room walls (west wall split around the d_locked doorway)
  const lockedGap = doorGap('d_locked')[0] || [-3.85, -2.55];
  W.push(wallSeg([244.6, -5.6], [250.9, -5.6], 'B1', 'N', hb), wallSeg([244.6, -1.4], [250.9, -1.4], 'B1', 'S', hb));
  W.push(wallSeg([250.9, -5.6], [250.9, -1.4], 'B1', 'E', hb));
  W.push(wallSeg([244.6, -5.6], [244.6, lockedGap[0] - 0.05], 'B1', 'W', hb), wallSeg([244.6, lockedGap[1] + 0.05], [244.6, -1.4], 'B1', 'W', hb));
  return W;
})();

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
  for (const d of DOORS) if (doors[d.id] && d.doorway && !d.innerBlock) rects.push(d.doorway);
  return rects;
}
export function obstaclesFor(state) {
  const doors = (state && state.doors) || {};
  let extra = null;
  for (const d of DOORS) {
    if (d.innerBlock && !doors[d.id]) {
      if (!extra) extra = OBSTACLES.slice();
      extra.push({ id: `block_${d.id}`, zone: d.zone, rect: d.innerBlock });
    }
  }
  return extra || OBSTACLES;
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
  if (obstacleHit(x, z, r, obstaclesFor(state))) return false;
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
    break;
  }
  return { x: cx, z: cz, hit };
}

export function zoneAt(x, z) {
  for (const r of STATIC_RECTS) {
    if (pointInRect(x, z, r.rect)) return r.zone;
  }
  for (const d of DOORS) if (d.doorway && !d.innerBlock && pointInRect(x, z, d.doorway)) return d.zone;
  return null;
}

export function dist2(ax, az, bx, bz) { return Math.hypot(ax - bx, az - bz); }

export function floorAt(x) {
  if (x >= 200) return 'B1';
  if (x >= 120) return '3F';
  if (x >= 40) return '2F';
  return '1F';
}

// ---------------------------------------------------------------- game rules
export function createInitialState() {
  return {
    v: 2,
    clues: [],
    keys: [],
    doors: {},
    puzzles: {
      p1: { order: [...PUZZLE_DATA.p1.initial], solved: false },
      p2: { solved: false },
      p3: { input: [], solved: false },
      p4: { solved: false },
      p5: { input: [], solved: false },
      p6: { solved: false }
    },
    flags: { openingSeen: false, finaleSeen: false, endingSeen: false, mirrorSeen: false, curtainOpened: false, p1Selected: -1 },
    position: { x: START.x, z: START.z, yaw: START.yaw },
    checkpoint: { x: START.x, z: START.z, yaw: START.yaw },
    zone: 'lobby',
    mental: 100,
    playSeconds: 0,
    seq: 0,
    // v2.1.1 — one-shot log of non-lethal scares/peeks already fired (a trigger never fires twice in the same save)
    scareFired: []
  };
}

export function normalizeState(raw) {
  const base = createInitialState();
  if (!raw || typeof raw !== 'object') return base;
  const s = { ...base, ...raw };
  // v1 saves are not story-compatible; start them clean but keep the save row
  if (raw.v !== 2) return base;
  s.clues = Array.isArray(raw.clues) ? [...new Set(raw.clues.filter((c) => CLUE_IDS.includes(c)))] : [];
  s.keys = Array.isArray(raw.keys) ? [...new Set(raw.keys.filter((k) => KEY_IDS.includes(k)))] : [];
  s.doors = raw.doors && typeof raw.doors === 'object' ? { ...raw.doors } : {};
  s.flags = { ...base.flags, ...(raw.flags || {}) };
  const rp = raw.puzzles || {};
  const p1 = rp.p1 && Array.isArray(rp.p1.order) && rp.p1.order.length === 6 && new Set(rp.p1.order).size === 6 && rp.p1.order.every((n) => Number.isInteger(n) && n >= 0 && n <= 5)
    ? { order: [...rp.p1.order], solved: !!rp.p1.solved } : { ...base.puzzles.p1 };
  const seqNorm = (pid, allowed) => {
    const p = rp[pid] || {};
    return { input: Array.isArray(p.input) ? p.input.filter((c) => allowed.includes(c)).slice(0, 3) : [], solved: !!p.solved };
  };
  s.puzzles = {
    p1,
    p2: { solved: !!(rp.p2 && rp.p2.solved) },
    p3: seqNorm('p3', PUZZLE_DATA.p3.sequence),
    p4: { solved: !!(rp.p4 && rp.p4.solved) },
    p5: seqNorm('p5', PUZZLE_DATA.p5.sequence),
    p6: { solved: !!(rp.p6 && rp.p6.solved) }
  };
  s.position = {
    x: Number.isFinite(Number(raw.position?.x)) ? Number(raw.position.x) : START.x,
    z: Number.isFinite(Number(raw.position?.z)) ? Number(raw.position.z) : START.z,
    yaw: Number.isFinite(Number(raw.position?.yaw)) ? Number(raw.position.yaw) : 0
  };
  s.checkpoint = {
    x: Number.isFinite(Number(raw.checkpoint?.x)) ? Number(raw.checkpoint.x) : START.x,
    z: Number.isFinite(Number(raw.checkpoint?.z)) ? Number(raw.checkpoint.z) : START.z,
    yaw: Number.isFinite(Number(raw.checkpoint?.yaw)) ? Number(raw.checkpoint.yaw) : 0
  };
  s.mental = Math.max(0, Math.min(100, Number(raw.mental) || 100));
  s.playSeconds = Math.max(0, Math.min(86400, Number(raw.playSeconds) || 0));
  s.seq = Math.max(0, Number(raw.seq) || 0);
  s.scareFired = Array.isArray(raw.scareFired) ? [...new Set(raw.scareFired.filter((k) => typeof k === 'string' && k.length >= 3 && k.length <= 80))].slice(0, 200) : [];
  s.zone = zoneAt(s.position.x, s.position.z) || 'lobby';
  return s;
}

function fail(code, message, status = 409) { return { ok: false, code, message, status }; }
function owned(s, id) { return s.clues.includes(id) || s.keys.includes(id); }
function puzzleSolved(s, pid) { return !!(s.puzzles[pid] && s.puzzles[pid].solved); }
function validPos(state, pos) {
  return pos && Number.isFinite(pos.x) && Number.isFinite(pos.z) && isWalkable(pos.x, pos.z, state);
}

export function canPickup(state, itemId) {
  const item = ITEM_MAP[itemId];
  if (!item) return { ok: false, code: 'NO_ITEM', message: '알 수 없는 물건이다.' };
  if (owned(state, itemId)) return { ok: false, code: 'ALREADY', message: '이미 주웠다.' };
  const missing = (item.reqClues || []).filter((c) => !state.clues.includes(c));
  if (missing.length) {
    const m = ITEM_MAP[missing[0]];
    return { ok: false, code: 'NEED_CLUE', message: `아직 필요하다: ${m ? m.name : missing[0]}`, missing };
  }
  const mp = (item.reqPuzzles || []).filter((p) => !puzzleSolved(state, p));
  if (mp.length) {
    return { ok: false, code: 'NEED_PUZZLE', message: `아직 퍼즐이 풀리지 않았다: ${PUZZLE_DATA[mp[0]]?.name || mp[0]}`, missingPuzzles: mp };
  }
  return { ok: true };
}

export function canOpenDoor(state, doorId) {
  const door = DOORS.find((d) => d.id === doorId);
  if (!door) return { ok: false, code: 'NO_DOOR', message: '그런 문은 없다.' };
  if (state.doors[doorId]) return { ok: true, already: true, door };
  if (door.requires && !state.keys.includes(door.requires)) {
    const k = ITEM_MAP[door.requires];
    return { ok: false, code: 'NEED_KEY', message: `${door.lockedMsg} (${k ? k.name : door.requires} 필요)` };
  }
  const missing = (door.prereqClues || []).filter((c) => !state.clues.includes(c));
  if (missing.length) {
    const m = ITEM_MAP[missing[0]];
    return { ok: false, code: 'NEED_CLUE', message: `문이 열리지 않는다. 아직 단서가 부족하다: ${m ? m.name : missing[0]}`, missing };
  }
  const mp = (door.reqPuzzles || []).filter((p) => !puzzleSolved(state, p));
  if (mp.length) return { ok: false, code: 'NEED_PUZZLE', message: door.lockedMsg, missingPuzzles: mp };
  return { ok: true, door };
}

export function canTakeStairs(state, stairId) {
  const st = STAIRS.find((x) => x.id === stairId);
  if (!st) return { ok: false, code: 'NO_STAIRS', message: '그런 계단은 없다.' };
  if (st.requires && !state.keys.includes(st.requires)) {
    const k = ITEM_MAP[st.requires];
    return { ok: false, code: 'NEED_KEY', message: `${st.lockedMsg || '잠겨 있다.'} (${k ? k.name : st.requires} 필요)` };
  }
  return { ok: true, stair: st };
}

export function allPuzzlesSolved(state) { return PUZZLE_IDS.every((p) => puzzleSolved(state, p)); }
export function allClues(state) { return CLUE_IDS.every((id) => state.clues.includes(id)); }

function p1Sorted(order) {
  const heights = order.map((i) => PUZZLE_DATA.p1.desks[i].height);
  for (let i = 1; i < heights.length; i++) if (heights[i] < heights[i - 1]) return false;
  return true;
}

// Pure reducer used by both server and client. Never mutates `state`.
export function applyAction(state, action) {
  const s = structuredClone(state);
  const type = action && action.type;
  const pos = action && action.pos;
  if (!type) return fail('BAD_ACTION', '잘못된 요청', 400);
  // v2.1.1 — merge the client's one-shot scare log (union only; entries can never be removed)
  if (Array.isArray(action.scareFired)) {
    const clean = action.scareFired.filter((k) => typeof k === 'string' && k.length >= 3 && k.length <= 80).slice(0, 80);
    s.scareFired = [...new Set([...(Array.isArray(s.scareFired) ? s.scareFired : []), ...clean])].slice(0, 200);
  }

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
    if (id === 'back_picture') s.flags.backPictureTaken = true;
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

  if (type === 'stairs') {
    const chk = canTakeStairs(s, action.id);
    if (!chk.ok) return fail(chk.code, chk.message);
    const st = chk.stair;
    if (!validPos(s, pos)) return fail('INVALID_POSITION', '갈 수 없는 위치다.');
    if (zoneAt(pos.x, pos.z) !== st.fromZone) return fail('WRONG_ZONE', '계단 입구에 서 있어야 한다.');
    if (dist2(pos.x, pos.z, st.pos[0], st.pos[1]) > INTERACT_RADIUS.stairs) return fail('TOO_FAR', '계단에 조금 더 가까이 가야 한다.');
    const dest = st.to;
    if (!isWalkable(dest.x, dest.z, s)) return fail('INVALID_POSITION', '도착 지점이 막혀 있다.', 422);
    s.position = { x: dest.x, z: dest.z, yaw: dest.yaw };
    s.zone = zoneAt(dest.x, dest.z) || s.zone;
    s.checkpoint = { ...s.position };
    s.seq++;
    return { ok: true, state: s, event: { type: 'stairs', id: st.id, to: dest } };
  }

  if (type === 'p1swap') {
    const a = Number(action.a), b = Number(action.b);
    if (!Number.isInteger(a) || !Number.isInteger(b) || a < 0 || a > 5 || b < 0 || b > 5 || a === b) return fail('BAD_ACTION', '잘못된 책상 선택', 400);
    if (!validPos(s, pos) || zoneAt(pos.x, pos.z) !== 'classroom') return fail('WRONG_ZONE', '1학년 교실 안에서만 책상을 옮길 수 있다.');
    if (s.puzzles.p1.solved) return { ok: true, state: s, event: { type: 'puzzle', id: 'p1', solved: true, already: true } };
    const order = s.puzzles.p1.order;
    [order[a], order[b]] = [order[b], order[a]];
    const solved = p1Sorted(order);
    s.puzzles.p1.solved = solved;
    s.position = { x: pos.x, z: pos.z, yaw: Number.isFinite(pos.yaw) ? pos.yaw : s.position.yaw };
    s.zone = 'classroom';
    s.seq++;
    return { ok: true, state: s, event: { type: 'puzzle', id: 'p1', solved, order: [...order] } };
  }

  if (type === 'puzzlePick') {
    const pid = action.puzzle;
    if (pid !== 'p3' && pid !== 'p5') return fail('BAD_ACTION', '알 수 없는 퍼즐', 400);
    const pz = PUZZLE_DATA[pid].zone;
    if (!validPos(s, pos) || zoneAt(pos.x, pos.z) !== pz) return fail('WRONG_ZONE', '해당 구역 안에서만 조작할 수 있다.');
    const seq = PUZZLE_DATA[pid].sequence;
    const choice = String(action.choice || '');
    if (!seq.includes(choice)) return fail('BAD_ACTION', '알 수 없는 선택', 400);
    const p = s.puzzles[pid];
    if (p.solved) return { ok: true, state: s, event: { type: 'puzzle', id: pid, solved: true, already: true } };
    const next = [...p.input, choice];
    const prefixOk = next.every((c, i) => c === seq[i]);
    let solved = false, wrong = false;
    if (!prefixOk) { s.puzzles[pid] = { input: [], solved: false }; wrong = true; }
    else if (next.length === seq.length) { s.puzzles[pid] = { input: next, solved: true }; solved = true; }
    else { s.puzzles[pid] = { input: next, solved: false }; }
    s.position = { x: pos.x, z: pos.z, yaw: Number.isFinite(pos.yaw) ? pos.yaw : s.position.yaw };
    s.zone = pz;
    s.seq++;
    return { ok: true, state: s, event: { type: 'puzzle', id: pid, solved, wrong, choice, input: [...s.puzzles[pid].input] } };
  }

  if (type === 'puzzleCode') {
    const pid = action.puzzle;
    if (pid !== 'p2' && pid !== 'p6') return fail('BAD_ACTION', '알 수 없는 퍼즐', 400);
    const data = PUZZLE_DATA[pid];
    if (!validPos(s, pos) || zoneAt(pos.x, pos.z) !== data.zone) return fail('WRONG_ZONE', '해당 구역 안에서만 조작할 수 있다.');
    const code = String(action.code || '');
    if (!/^\d{3,4}$/.test(code)) return fail('BAD_ACTION', '숫자만 입력할 수 있다.', 400);
    if (s.puzzles[pid].solved) return { ok: true, state: s, event: { type: 'puzzle', id: pid, solved: true, already: true } };
    if (code === data.code) {
      s.puzzles[pid] = { solved: true };
      s.position = { x: pos.x, z: pos.z, yaw: Number.isFinite(pos.yaw) ? pos.yaw : s.position.yaw };
      s.zone = data.zone;
      s.seq++;
      return { ok: true, state: s, event: { type: 'puzzle', id: pid, solved: true, wrong: false } };
    }
    s.seq++;
    return { ok: true, state: s, event: { type: 'puzzle', id: pid, solved: false, wrong: true } };
  }

  if (type === 'puzzleShelf') {
    if (!validPos(s, pos) || zoneAt(pos.x, pos.z) !== 'library') return fail('WRONG_ZONE', '도서관 안에서만 책장을 살펴볼 수 있다.');
    const choice = String(action.shelf || '');
    if (!['high', 'mid', 'low'].includes(choice)) return fail('BAD_ACTION', '알 수 없는 책장', 400);
    if (s.puzzles.p4.solved) return { ok: true, state: s, event: { type: 'puzzle', id: 'p4', solved: true, already: true } };
    const solved = choice === PUZZLE_DATA.p4.answer;
    if (solved) s.puzzles.p4.solved = true;
    s.position = { x: pos.x, z: pos.z, yaw: Number.isFinite(pos.yaw) ? pos.yaw : s.position.yaw };
    s.zone = 'library';
    s.seq++;
    return { ok: true, state: s, event: { type: 'puzzle', id: 'p4', solved, wrong: !solved, noise: !solved, shelf: choice } };
  }

  if (type === 'finale') {
    if (s.flags.finaleSeen) return { ok: true, state: s, event: { type: 'finale', already: true } };
    if (!s.doors.d_locked || !allPuzzlesSolved(s) || !s.clues.includes('back_picture')) {
      return fail('LOCKED', '아직 마지막 장소의 조건이 갖춰지지 않았다. (6개 퍼즐 · 잠긴 방 · 그림 뒷면 필요)');
    }
    if (!validPos(s, pos) || zoneAt(pos.x, pos.z) !== 'basement' || dist2(pos.x, pos.z, FINAL_POINT.x, FINAL_POINT.z) > 3.4) {
      return fail('WRONG_ZONE', '잠긴 방 안 그림 앞이어야 한다.');
    }
    s.flags.finaleSeen = true;
    s.position = { x: pos.x, z: pos.z, yaw: Number.isFinite(pos.yaw) ? pos.yaw : s.position.yaw };
    s.zone = 'basement';
    s.seq++;
    return { ok: true, state: s, event: { type: 'finale' } };
  }

  if (type === 'opening') {
    s.flags.openingSeen = true;
    s.seq++;
    return { ok: true, state: s, event: { type: 'opening' } };
  }

  if (type === 'ending') {
    if (!s.flags.finaleSeen) return fail('LOCKED', '아직 엔딩을 볼 수 없다. 마지막 장소의 그림을 먼저 확인해야 한다.');
    const firstTime = !s.flags.endingSeen;
    s.flags.endingSeen = true;
    s.seq++;
    return { ok: true, state: s, event: { type: 'ending', firstTime } };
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

// Zone connectivity graph: an edge opens when its door is open (or the key unlocking its stairs is owned).
const ZONE_EDGES = [
  ['lobby', 'classroom', 'door:d_classroom'],
  ['lobby', 'office', 'door:d_office'],
  ['lobby', 'infirmary', 'door:d_infirmary'],
  ['lobby', 'bathroom', 'door:d_bathroom'],
  ['lobby', 'corridor2', 'key:key_2f'],
  ['corridor2', 'science', 'door:d_science'],
  ['corridor2', 'library', 'door:d_library'],
  ['corridor2', 'stair3', 'key:key_3f'],
  ['stair3', 'music', 'door:d_music'],
  ['stair3', 'broadcast', 'door:d_broadcast'],
  ['lobby', 'basement', 'key:key_basement']
];
export function accessibleZones(state) {
  const doors = (state && state.doors) || {};
  const keys = (state && state.keys) || [];
  const open = (gate) => {
    if (!gate) return true;
    if (gate.startsWith('door:')) return !!doors[gate.slice(5)];
    if (gate.startsWith('key:')) return keys.includes(gate.slice(4));
    return false;
  };
  const seen = new Set(['lobby']);
  const queue = ['lobby'];
  while (queue.length) {
    const cur = queue.shift();
    for (const [a, b, gate] of ZONE_EDGES) {
      const other = a === cur ? b : (b === cur ? a : null);
      if (!other || seen.has(other)) continue;
      if (!open(gate)) continue;
      seen.add(other); queue.push(other);
    }
  }
  return seen;
}
export function isZoneAccessible(zone, state) {
  return accessibleZones(state).has(zone);
}

const MAX_SYNC_JUMP = 25; // meters between periodic syncs

export const GAME_META = {
  title: '없는 아이',
  subtitle: 'THE MISSING CHILD',
  version: '2.1.2',
  service: 'night-school-horror',
  endingTitle: '형, 나 여기 있어.',
  endingId: 'ending_missing_child'
};

// ---------------------------------------------------------------- v2.1.0: 3D direct-touch + jump-scare rules (shared)
// Every interaction candidate key is `<kind>:<id>`; 3D meshes in school.js carry the same key in userData.interactKey(s).
export const INTERACT_PRIORITY = ['puzzle', 'item', 'door', 'stairs', 'special', 'hide'];
export function interactKey(kind, id) { return `${kind}:${id}`; }
export const ALL_INTERACT_KEYS = [
  ...ITEMS.map((i) => `item:${i.id}`),
  ...DOORS.map((d) => `door:${d.id}`),
  ...STAIRS.map((s) => `stairs:${s.id}`),
  ...PUZZLE_SPOTS.map((p) => `puzzle:${p.id}`),
  ...SPECIAL_SPOTS.map((s) => `special:${s.id}`),
  ...HIDE_SPOTS.map((h) => `hide:${h.id}`)
];
// Non-lethal jump scares: a quick ghost close-up (0.7–1.2s), never kills or respawns, never drops mental below the floor.
export const SCARE_GHOSTS = ['teacher', 'underbed', 'mirror', 'tube', 'librarian', 'pianist', 'announcer', 'child', 'longhair', 'student', 'necksnap'];
export const SCARE_RULES = {
  cooldownMs: 2400,          // minimum gap between two non-lethal jump scares
  maxMentalDamage: 9,        // biggest single hit
  mentalFloor: 15,           // mental never drops below this from a scare
  minDurationMs: 650,
  maxDurationMs: 1250,
  lethal: false,             // jump scares never kill or force a respawn
  // v2.1.1: the fixed-interval ambient peek / flicker timers were removed — scares are event-triggered & one-shot only
  ambientPeriodic: false,
  oneShotPerTrigger: true
};
// Scripted jump scares fired by the client director (game.js). `trigger`: door / item / zone / turn / finale.
export const JUMPSCARES = [
  { id: 'js_door_classroom', trigger: 'door', target: 'd_classroom', ghost: 'teacher', delayMs: 380, durMs: 1000, mental: 7, text: '…돌아갔다…' },
  { id: 'js_door_office', trigger: 'door', target: 'd_office', ghost: 'student', delayMs: 380, durMs: 950, mental: 7, text: '“선생님… 없어요?”' },
  { id: 'js_door_infirmary', trigger: 'door', target: 'd_infirmary', ghost: 'underbed', delayMs: 420, durMs: 1000, mental: 8, text: '“같이 놀자…”' },
  { id: 'js_door_bathroom', trigger: 'door', target: 'd_bathroom', ghost: 'mirror', delayMs: 420, durMs: 1050, mental: 8, text: '“나 여기 있어.”' },
  { id: 'js_door_science', trigger: 'door', target: 'd_science', ghost: 'tube', delayMs: 400, durMs: 1000, mental: 8, text: '“바라보지 마…”' },
  { id: 'js_door_library', trigger: 'door', target: 'd_library', ghost: 'librarian', delayMs: 420, durMs: 1000, mental: 8, text: '“정숙하세요.”' },
  { id: 'js_door_music', trigger: 'door', target: 'd_music', ghost: 'pianist', delayMs: 420, durMs: 1000, mental: 8, text: '“형… 들려.”' },
  { id: 'js_door_broadcast', trigger: 'door', target: 'd_broadcast', ghost: 'announcer', delayMs: 420, durMs: 1050, mental: 8, text: '“찾으러 오지 마세요…”' },
  { id: 'js_door_locked', trigger: 'door', target: 'd_locked', ghost: 'child', delayMs: 520, durMs: 1150, mental: 9, text: '“형…”' },
  { id: 'js_zone_corridor2', trigger: 'zone', target: 'corridor2', ghost: 'longhair', delayMs: 900, durMs: 1000, mental: 8, text: '…누가 서 있다…' },
  { id: 'js_zone_stair3', trigger: 'zone', target: 'stair3', ghost: 'necksnap', delayMs: 1100, durMs: 1050, mental: 9, text: '“3층이야…”' },
  { id: 'js_zone_basement', trigger: 'zone', target: 'basement', ghost: 'longhair', delayMs: 750, durMs: 1050, mental: 9, text: '…벽 뒤에서…' },
  { id: 'js_zone_lobby', trigger: 'zone', target: 'lobby', ghost: 'longhair', delayMs: 2800, durMs: 950, mental: 6, text: '…복도 끝에 서 있다…' },
  { id: 'js_zone_classroom', trigger: 'zone', target: 'classroom', ghost: 'teacher', delayMs: 1200, durMs: 950, mental: 7, text: '…선생님이 고개를 꺾었다…' },
  { id: 'js_zone_office', trigger: 'zone', target: 'office', ghost: 'student', delayMs: 1100, durMs: 950, mental: 7, text: '“선생님 계세요…?”' },
  { id: 'js_zone_infirmary', trigger: 'zone', target: 'infirmary', ghost: 'underbed', delayMs: 1100, durMs: 1000, mental: 8, text: '“같이 놀고 싶어…”' },
  { id: 'js_zone_bathroom', trigger: 'zone', target: 'bathroom', ghost: 'mirror', delayMs: 1200, durMs: 1000, mental: 8, text: '“거울 보고 있어?”' },
  { id: 'js_zone_science', trigger: 'zone', target: 'science', ghost: 'tube', delayMs: 1100, durMs: 1000, mental: 8, text: '“바라보지 마…”' },
  { id: 'js_zone_library', trigger: 'zone', target: 'library', ghost: 'librarian', delayMs: 1200, durMs: 1000, mental: 8, text: '“정숙하세요.”' },
  { id: 'js_zone_music', trigger: 'zone', target: 'music', ghost: 'pianist', delayMs: 1100, durMs: 1000, mental: 8, text: '“형… 들려.”' },
  { id: 'js_zone_broadcast', trigger: 'zone', target: 'broadcast', ghost: 'announcer', delayMs: 1100, durMs: 1000, mental: 8, text: '“찾으러 오지 마세요…”' },
  { id: 'js_special_curtain', trigger: 'special', target: 'curtain', ghost: 'underbed', delayMs: 620, durMs: 1000, mental: 8, text: '“나도 같이 놀고 싶어.”' },
  { id: 'js_special_infirmary_log', trigger: 'special', target: 'infirmary_log', ghost: 'underbed', delayMs: 640, durMs: 1000, mental: 7, text: '“3… 2… 1… 나도 셋이야.”' },
  { id: 'js_special_class_notice', trigger: 'special', target: 'class_notice', ghost: 'teacher', delayMs: 620, durMs: 950, mental: 7, text: '“2. 선생님을 바라보지 마십시오.”' },
  { id: 'js_special_mirror', trigger: 'special', target: 'mirror', ghost: 'mirror', delayMs: 1150, durMs: 950, mental: 7, text: '“같이 놀자…”' },
  { id: 'js_special_blackboard', trigger: 'special', target: 'blackboard', ghost: 'teacher', delayMs: 560, durMs: 950, mental: 7, text: '…칠판 앞에 서 있다…' },
  { id: 'js_special_science_poster', trigger: 'special', target: 'science_poster', ghost: 'tube', delayMs: 620, durMs: 950, mental: 7, text: '“해가 지면… 내가 보여.”' },
  { id: 'js_special_library_plaque', trigger: 'special', target: 'library_plaque', ghost: 'librarian', delayMs: 620, durMs: 950, mental: 7, text: '“여기 있었네요.”' },
  { id: 'js_special_music_sheet', trigger: 'special', target: 'music_sheet', ghost: 'pianist', delayMs: 620, durMs: 950, mental: 7, text: '♪ …들렸어?' },
  { id: 'js_special_broadcast_console', trigger: 'special', target: 'broadcast_console', ghost: 'announcer', delayMs: 620, durMs: 950, mental: 7, text: '“이서준… 아직 여기 있어요.”' },
  { id: 'js_special_basement_photos', trigger: 'special', target: 'basement_photos', ghost: 'child', delayMs: 660, durMs: 1000, mental: 8, text: '“형은 나를 기억할까?”' },
  { id: 'js_item_child_drawing', trigger: 'item', target: 'child_drawing', ghost: 'underbed', delayMs: 520, durMs: 1000, mental: 8, text: '“나도 같이 놀고 싶어.”' },
  { id: 'js_item_recorder', trigger: 'item', target: 'recorder', ghost: 'child', delayMs: 620, durMs: 950, mental: 7, text: '“……형, 나 여기 있어.”' },
  { id: 'js_item_old_letter', trigger: 'item', target: 'old_letter', ghost: 'mirror', delayMs: 560, durMs: 1000, mental: 8, text: '“형을 가장 좋아했어.”' },
  { id: 'js_item_tape', trigger: 'item', target: 'tape', ghost: 'pianist', delayMs: 600, durMs: 1050, mental: 8, text: '“나 혼자 있는 건 싫어.”' },
  { id: 'js_item_student_list', trigger: 'item', target: 'student_list', ghost: 'announcer', delayMs: 640, durMs: 1050, mental: 8, text: '“이서준… 5세…”' },
  { id: 'js_item_key_basement', trigger: 'item', target: 'key_basement', ghost: 'student', delayMs: 560, durMs: 950, mental: 7, text: '…뒤에 서 있다…' },
  { id: 'js_turn_stair3', trigger: 'turn', target: 'stair3', ghost: 'necksnap', delayMs: 0, durMs: 950, mental: 8, text: '“뒤에 있어.”' },
  { id: 'js_flicker_corridor', trigger: 'flicker', target: 'lobby', ghost: 'longhair', delayMs: 0, durMs: 950, mental: 6, text: '…불이 켜지자 눈앞에…' }
];
export const JUMPSCARE_BY_TRIGGER = JUMPSCARES.reduce((m, j) => {
  const k = `${j.trigger}:${j.target}`; (m[k] = m[k] || []).push(j); return m;
}, {});
// Priority pick among several interaction keys hit by one ray (e.g. low bookshelf = puzzle first, plaque later).
export function pickInteractKey(keys, active) {
  let best = null, bestRank = 99;
  for (const k of keys) {
    if (!active || !active.has(k)) continue;
    const rank = INTERACT_PRIORITY.indexOf(String(k).split(':')[0]);
    const r = rank < 0 ? 98 : rank;
    if (r < bestRank) { best = k; bestRank = r; }
  }
  return best;
}
export function scareFor(trigger, target) { const arr = JUMPSCARE_BY_TRIGGER[`${trigger}:${target}`]; return arr && arr.length ? arr[0] : null; }
