// 《없는 아이》 (THE MISSING CHILD) v2.1.3 — Express server (static game + authoritative save/anti-cheat API + Neon persistence).
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  GAME_META, ZONES, DOORS, ITEMS, CHAPTERS, PUZZLE_IDS, GHOST_COUNT, STAIRS,
  createInitialState, normalizeState, applyAction
} from './public/js/worldData.js';
import { createStore } from './lib/db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = Number(process.env.PORT) || 4179;
const TOKEN_RE = /^[a-f0-9]{32}$/;

app.disable('x-powered-by');
app.use(express.json({ limit: '64kb' }));

const store = await createStore();
if (store) {
  try { await store.init(); console.log('[db] connected (' + store.driver + ')'); }
  catch (e) { console.error('[db] init failed:', e.message); }
} else {
  console.warn('[db] DATABASE_URL not set — persistence disabled');
}

app.get('/api/health', async (req, res) => {
  let db = { connected: false, driver: store ? store.driver : 'none', latencyMs: null };
  if (store) {
    try { db.latencyMs = await store.ping(); db.connected = true; }
    catch (e) { db.error = String(e.message).slice(0, 120); }
  }
  res.json({
    ok: true,
    service: GAME_META.service,
    title: GAME_META.title,
    version: GAME_META.version,
    time: new Date().toISOString(),
    uptimeSec: Math.round(process.uptime()),
    db,
    subtitle: GAME_META.subtitle,
    content: {
      zones: ZONES.length,
      chapters: CHAPTERS.length,
      ghosts: GHOST_COUNT,
      puzzles: PUZZLE_IDS.length,
      clues: ITEMS.filter((i) => i.kind === 'clue').length,
      keys: ITEMS.filter((i) => i.kind === 'key').length,
      items: ITEMS.length,
      doors: DOORS.length,
      stairs: STAIRS.length
    }
  });
});

function needStore(res) {
  if (store) return true;
  res.status(503).json({ ok: false, code: 'NO_DB', message: '저장 서버를 사용할 수 없다.' });
  return false;
}

app.post('/api/session', async (req, res) => {
  if (!needStore(res)) return;
  try {
    const initial = createInitialState();
    const save = await store.createSave(initial);
    res.status(201).json({ ok: true, token: save.token, code: save.code, state: save.state });
  } catch (e) {
    console.error('[session create]', e.message);
    res.status(500).json({ ok: false, code: 'DB_ERROR', message: '세이브 생성 실패' });
  }
});

app.get('/api/session/:token', async (req, res) => {
  if (!needStore(res)) return;
  const token = String(req.params.token || '');
  if (!TOKEN_RE.test(token)) return res.status(400).json({ ok: false, code: 'BAD_TOKEN', message: '잘못된 세션 토큰' });
  try {
    const save = await store.getSave(token);
    if (!save) return res.status(404).json({ ok: false, code: 'NOT_FOUND', message: '세이브를 찾을 수 없다.' });
    res.json({ ok: true, token: save.token, code: save.code, state: normalizeState(save.state), stepCount: save.stepCount });
  } catch (e) {
    console.error('[session get]', e.message);
    res.status(500).json({ ok: false, code: 'DB_ERROR', message: '세이브 조회 실패' });
  }
});

app.post('/api/session/:token/action', async (req, res) => {
  if (!needStore(res)) return;
  const token = String(req.params.token || '');
  if (!TOKEN_RE.test(token)) return res.status(400).json({ ok: false, code: 'BAD_TOKEN', message: '잘못된 세션 토큰' });
  const action = req.body && typeof req.body === 'object' ? req.body : {};
  try {
    const save = await store.getSave(token);
    if (!save) return res.status(404).json({ ok: false, code: 'NOT_FOUND', message: '세이브를 찾을 수 없다.' });
    const current = normalizeState(save.state);
    const result = applyAction(current, action);
    const targetId = action.id || '';
    if (!result.ok) {
      store.logAction(token, action.type, targetId, false, result.code).catch(() => {});
      const body = { ok: false, code: result.code, message: result.message };
      if (result.code === 'INVALID_POSITION') body.state = current; // let the client snap back to the authoritative position
      return res.status(result.status || 409).json(body);
    }
    const next = result.state;
    const updated = await store.updateSave(token, next);
    if (result.event && result.event.type === 'pickup') {
      await store.logClue(token, next.seq, result.event.item);
    }
    if (result.event && result.event.type === 'ending') {
      await store.recordEnding(token, {
        endingId: GAME_META.endingId,
        endingTitle: GAME_META.endingTitle,
        clueCount: next.clues.length,
        playSeconds: Math.round(next.playSeconds || 0)
      });
    }
    store.logAction(token, action.type, targetId, true, '').catch(() => {});
    res.json({
      ok: true,
      state: updated ? updated.state : next,
      event: result.event || null,
      code: updated ? updated.code : save.code,
      stepCount: updated ? updated.stepCount : save.stepCount
    });
  } catch (e) {
    console.error('[action]', e.message);
    res.status(500).json({ ok: false, code: 'DB_ERROR', message: '저장 중 오류가 발생했다.' });
  }
});

app.get('/api/stats', async (req, res) => {
  if (!needStore(res)) return;
  try { res.json({ ok: true, stats: await store.stats() }); }
  catch (e) { res.status(500).json({ ok: false, code: 'DB_ERROR', message: '통계 조회 실패' }); }
});

// static files
const PUBLIC_DIR = path.join(__dirname, 'public');
app.use(express.static(PUBLIC_DIR, {
  etag: true,
  maxAge: 0,
  setHeaders(res, filePath) {
    if (filePath.includes(`${path.sep}vendor${path.sep}`)) res.setHeader('Cache-Control', 'public, max-age=86400');
  }
}));

app.use('/api', (req, res) => res.status(404).json({ ok: false, code: 'NO_ROUTE', message: 'not found' }));

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error('[server error]', err.message);
  if (res.headersSent) return;
  res.status(500).json({ ok: false, code: 'SERVER_ERROR', message: '서버 오류' });
});

const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`[night-school-horror] listening on :${PORT} v${GAME_META.version}`);
});

process.on('SIGTERM', async () => { try { server.close(); if (store) await store.close(); } catch (_) {} process.exit(0); });
process.on('SIGINT', async () => { try { server.close(); if (store) await store.close(); } catch (_) {} process.exit(0); });

export { app, server };
