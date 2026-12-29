# 어둠의 학교 (Night School Horror)

**라이브: https://night-school-horror.onrender.com** (Render Free · Neon Postgres 무료 · 첫 접속 시 20~40초 콜드 스타트)

3D 1인칭 학교 공포 게임. 밤의 학교에 사라진 세 살 동생의 흔적을 쫓아
**정문 로비 → 1층 복도 → 1학년 교실 → 미술실 → 과학실 → 교무실 → 화장실 → 지하실(폐쇄구역)** 을 탐험하며
단서 7개와 열쇠 6개를 모아 잠긴 문을 열고, 마지막에 동생 귀신과 마주한 뒤 반전 엔딩을 맞는다.

- **스택**: Node.js + Express, Three.js r169(로컬 번들, CDN 없음), Neon Postgres, Render Free
- **3D**: 외부 모델·이미지 없이 전부 절차적 생성 — PBR `CanvasTexture`(map/bumpMap/roughnessMap, 1024px 얼굴 피부),
  해부학 비율 기반 귀신 5종(복도 긴 머리 귀신 · 교실 웃는 학생 귀신 · 목 꺾인 귀신 · 그림자 추적자 · 동생 귀신),
  학교 8개 구역과 소품(사물함·책걸상·칠판·석고상·이젤·실험대·해골·사무실·세면대·거울·보일러·철창 등)
- **연출**: 오프닝/엔딩 3D 시네마틱 컷신(카메라 무빙·레터박스·자막·번개/비·아침 햇살),
  손전등 푸른 스포트라이트+볼류메트릭 콘, 안개, 형광등 점멸, 먼지, Web Audio 절차적 사운드(심장박동·발소리·문·속삭임·점프스케어, 음소거 지원)
- **조작**: 데스크톱(WASD + 마우스 + Shift 달리기 + F 손전등 + E 상호작용) / 모바일(좌측 조이스틱 + 우측 드래그 시점 + 버튼)
- **규칙/안티치트**: 원형 플레이어 반경 슬라이딩 충돌 + 서브스텝 + 속도 상한, 문 잠금은 물리(도어웨이 미개방)·
  상태 플래그·서버 검증(위치 워커블·구역 접근성·거리·단서 순서·문 열림 순서) 3중 차단

## 실행

```bash
npm install
DATABASE_URL="postgresql://..." npm start     # http://localhost:4179
npm test                                      # 단위/충돌/잠금/안티치트 + 격리 스키마 Neon DB 테스트
```

### 테스트용 환경 변수

```bash
HORROR_NEON_DATABASE_URL="postgresql://..." DB_DRIVER=neon npm test
```

- `DB_DRIVER=pg`(기본, Render) 또는 `DB_DRIVER=neon`(로컬 샌드박스·테스트: WebSocket 443)
- `PG_SCHEMA`를 주면 해당 스키마에서만 동작(테스트는 임시 스키마 `zz_horror_test_*` 생성 후 삭제)
- 테이블: `horror_saves`, `horror_clue_logs`, `horror_endings`, `horror_action_logs` (이 프로젝트 전용)

## API

| 메서드 | 경로 | 설명 |
| --- | --- | --- |
| GET | `/api/health` | 상태 + DB 연결 + 콘텐츠 메타 |
| POST | `/api/session` | 새 세이브(토큰 32hex + 8자리 코드) |
| GET | `/api/session/:token` | 세이브 복원 |
| POST | `/api/session/:token/action` | `pickup` / `openDoor` / `sync` / `checkpoint` / `sibling` / `ending` / `opening` / `respawn` — 서버가 `public/js/worldData.js`의 동일 규칙으로 검증 |
| GET | `/api/stats` | 세이브·단서 로그·엔딩·차단된 액션 집계 |

## 구조

```
server.js                 Express 서버 + API
lib/db.js                 Neon Postgres 스토어 (pg / @neondatabase/serverless)
public/js/worldData.js    월드 정의 + 충돌/문/단서/규칙 (클라이언트·서버·테스트 공유)
public/js/textures.js     절차적 PBR CanvasTexture (얼굴·눈·벽·바닥·사물함·칠판·그림일기 등)
public/js/ghosts.js       귀신 5종 + 컷신용 인물 피규어
public/js/school.js       학교 8개 구역 + 소품 + 조명/먼지/손전등 빔
public/js/audio.js        Web Audio 절차적 공포 사운드
public/js/cutscenes.js    오프닝/엔딩 3D 컷신
public/js/game.js         게임 루프(타이틀→오프닝→플레이→점프스케어→최종→엔딩)
public/index.html, css/style.css
test/run.mjs              테스트 (충돌 퍼즈 12만 회, BFS 도달성, 안티치트, HTTP+Neon)
```

## QA 뷰

- `/?view=ghost&type=longhair|student|necksnap|shadow|sibling` — 귀신 클로즈업
- `/?view=room&zone=lobby|corridor|classroom|artroom|science|office|bathroom|basement|basement2` — 구역 샷
- `/?view=cutscene&which=opening|ending&p=0.3` — 컷신 프레임
- `?fast=1` — 컷신·연출 단축

## 배포

- GitHub: https://github.com/uoctariven6-source/night-school-horror (public)
- Render: `night-school-horror` (Free, Node, `npm install` → `node server.js`, 환경 변수 `DATABASE_URL`)
- Neon: 프로젝트 `night-school-horror` (Free, AWS US East 2 Ohio)
- 기존 수다방(`sudabang-chat`, `render-web-server`)·강동현 게임(`kang-donghyun-date`)과 저장소·DB·서버 100% 분리
