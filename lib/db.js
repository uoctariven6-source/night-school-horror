// Neon Postgres store for 「어둠의 학교」 (night-school-horror only — never touches other projects' tables).
// Production (Render): node-postgres `pg` over 5432 with DATABASE_URL.
// Local sandbox / tests: @neondatabase/serverless over WebSocket (443) when DB_DRIVER=neon.
import crypto from 'node:crypto';
import pg from 'pg';

const TABLES_SQL = [
  `CREATE TABLE IF NOT EXISTS horror_saves (
    id BIGSERIAL PRIMARY KEY,
    token TEXT UNIQUE NOT NULL,
    play_code TEXT UNIQUE NOT NULL,
    state JSONB NOT NULL DEFAULT '{}'::jsonb,
    step_count INT NOT NULL DEFAULT 0,
    play_seconds INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS horror_clue_logs (
    id BIGSERIAL PRIMARY KEY,
    token TEXT NOT NULL,
    seq INT NOT NULL DEFAULT 0,
    item_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    zone TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS horror_clue_logs_token_idx ON horror_clue_logs (token, id)`,
  `CREATE TABLE IF NOT EXISTS horror_endings (
    id BIGSERIAL PRIMARY KEY,
    token TEXT NOT NULL,
    ending_id TEXT NOT NULL,
    ending_title TEXT NOT NULL DEFAULT '',
    clue_count INT NOT NULL DEFAULT 0,
    play_seconds INT NOT NULL DEFAULT 0,
    completed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (token, ending_id)
  )`,
  `CREATE TABLE IF NOT EXISTS horror_action_logs (
    id BIGSERIAL PRIMARY KEY,
    token TEXT NOT NULL,
    action_type TEXT NOT NULL,
    target_id TEXT NOT NULL DEFAULT '',
    ok BOOLEAN NOT NULL DEFAULT true,
    reason TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS horror_action_logs_token_idx ON horror_action_logs (token, id)`
];

function cleanUrl(raw) {
  const u = new URL(raw);
  u.searchParams.delete('channel_binding');
  return u.toString();
}

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
function makeCode(len = 8) {
  const bytes = crypto.randomBytes(len);
  let out = '';
  for (let i = 0; i < len; i++) out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  return out;
}

// Ephemeral in-memory store for local E2E / preview runs (DB_DRIVER=memory). Never used in production.
function createMemoryStore() {
  const saves = new Map(); const clues = []; const endings = []; const actions = [];
  const now = () => new Date();
  return {
    driver: 'memory',
    async init() {}, async ping() { return 0; }, async close() {},
    async createSave(initial) {
      const token = crypto.randomBytes(16).toString('hex'); let code; do { code = makeCode(8); } while ([...saves.values()].some((s) => s.code === code));
      const row = { token, code, state: initial, stepCount: 0, playSeconds: 0, createdAt: now(), updatedAt: now() };
      saves.set(token, row); return { ...row };
    },
    async getSave(token) { const r = saves.get(token); return r ? { ...r, state: structuredClone(r.state) } : null; },
    async updateSave(token, state) {
      const r = saves.get(token); if (!r) return null;
      r.state = structuredClone(state); r.stepCount += 1; r.playSeconds = Math.max(r.playSeconds, Math.round(Number(state.playSeconds) || 0)); r.updatedAt = now();
      return { ...r, state: structuredClone(r.state) };
    },
    async logClue(token, seq, item) { clues.push({ token, seq, itemId: item.id, kind: item.kind, zone: item.zone }); },
    async logAction(token, actionType, targetId, ok, reason) { actions.push({ token, actionType, targetId, ok, reason }); },
    async recordEnding(token, ending) { endings.push({ token, ...ending }); return endings[endings.length - 1]; },
    async stats() { return { saves: saves.size, clues_collected: clues.length, endings: endings.length, rejected_actions: actions.filter((a) => !a.ok).length }; }
  };
}

export async function createStore(opts = {}) {
  if ((opts.driver || process.env.DB_DRIVER) === 'memory') return createMemoryStore();
  const rawUrl = opts.connectionString || process.env.DATABASE_URL || process.env.HORROR_NEON_DATABASE_URL || '';
  if (!rawUrl) return null;
  const driver = opts.driver || process.env.DB_DRIVER || 'pg';
  const isLocal = rawUrl.includes('localhost') || rawUrl.includes('127.0.0.1');
  let pool;
  if (driver === 'neon') {
    const { Pool, neonConfig } = await import('@neondatabase/serverless').catch(() => ({}));
    if (!Pool) throw new Error('@neondatabase/serverless not installed');
    const ws = await import('ws');
    neonConfig.webSocketConstructor = ws.default?.WebSocket || ws.WebSocket;
    const u = new URL(cleanUrl(rawUrl));
    u.searchParams.delete('sslmode');
    pool = new Pool({ connectionString: u.toString() });
  } else {
    pool = new pg.Pool({
      connectionString: cleanUrl(rawUrl),
      ssl: isLocal ? undefined : { rejectUnauthorized: false },
      max: 4,
      idleTimeoutMillis: 15000,
      connectionTimeoutMillis: 12000
    });
  }
  let schema = opts.schema || process.env.PG_SCHEMA || '';
  let schemaClient = null;
  async function q(text, params) {
    if (schema) {
      if (!schemaClient) {
        schemaClient = await pool.connect();
        await schemaClient.query(`SET search_path TO "${schema.replace(/"/g, '')}"`);
      }
      return schemaClient.query(text, params);
    }
    return pool.query(text, params);
  }
  async function init() {
    for (const stmt of TABLES_SQL) await q(stmt);
  }
  async function ping() {
    const t0 = Date.now();
    await q('SELECT 1');
    return Date.now() - t0;
  }
  async function createSave(initialState) {
    for (let attempt = 0; attempt < 6; attempt++) {
      const token = crypto.randomBytes(16).toString('hex');
      const code = makeCode(8);
      try {
        const r = await q(
          `INSERT INTO horror_saves (token, play_code, state) VALUES ($1, $2, $3::jsonb)
           RETURNING token, play_code, state, step_count, play_seconds, created_at, updated_at`,
          [token, code, JSON.stringify(initialState)]
        );
        return rowToSave(r.rows[0]);
      } catch (e) {
        if (e && e.code === '23505') continue; // duplicate code/token → retry
        throw e;
      }
    }
    throw new Error('could not allocate play code');
  }
  async function getSave(token) {
    const r = await q(
      `SELECT token, play_code, state, step_count, play_seconds, created_at, updated_at FROM horror_saves WHERE token = $1`,
      [token]
    );
    return r.rows[0] ? rowToSave(r.rows[0]) : null;
  }
  async function updateSave(token, state) {
    const r = await q(
      `UPDATE horror_saves SET state = $2::jsonb, step_count = step_count + 1,
         play_seconds = GREATEST(play_seconds, $3), updated_at = now()
       WHERE token = $1
       RETURNING token, play_code, state, step_count, play_seconds, created_at, updated_at`,
      [token, JSON.stringify(state), Math.max(0, Math.round(Number(state.playSeconds) || 0))]
    );
    return r.rows[0] ? rowToSave(r.rows[0]) : null;
  }
  async function logClue(token, seq, item) {
    await q(
      `INSERT INTO horror_clue_logs (token, seq, item_id, kind, zone) VALUES ($1, $2, $3, $4, $5)`,
      [token, seq, item.id, item.kind, item.zone]
    );
  }
  async function logAction(token, actionType, targetId, ok, reason) {
    await q(
      `INSERT INTO horror_action_logs (token, action_type, target_id, ok, reason) VALUES ($1, $2, $3, $4, $5)`,
      [token, String(actionType || '').slice(0, 32), String(targetId || '').slice(0, 64), !!ok, String(reason || '').slice(0, 160)]
    );
  }
  async function recordEnding(token, ending) {
    const r = await q(
      `INSERT INTO horror_endings (token, ending_id, ending_title, clue_count, play_seconds)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (token, ending_id) DO UPDATE SET completed_at = now(), clue_count = EXCLUDED.clue_count, play_seconds = EXCLUDED.play_seconds
       RETURNING id, ending_id, ending_title, clue_count, play_seconds, completed_at`,
      [token, ending.endingId, ending.endingTitle, ending.clueCount, ending.playSeconds]
    );
    return r.rows[0];
  }
  async function stats() {
    const r = await q(`
      SELECT
        (SELECT COUNT(*)::int FROM horror_saves) AS saves,
        (SELECT COUNT(*)::int FROM horror_clue_logs) AS clues_collected,
        (SELECT COUNT(*)::int FROM horror_endings) AS endings,
        (SELECT COUNT(*)::int FROM horror_action_logs WHERE ok = false) AS rejected_actions
    `);
    return r.rows[0];
  }
  async function close() {
    if (schemaClient) { try { schemaClient.release(); } catch (_) {} schemaClient = null; }
    try { await pool.end(); } catch (_) {}
  }
  return { init, ping, createSave, getSave, updateSave, logClue, logAction, recordEnding, stats, close, driver };
}

function rowToSave(r) {
  return {
    token: r.token,
    code: r.play_code,
    state: r.state,
    stepCount: r.step_count,
    playSeconds: r.play_seconds,
    createdAt: r.created_at,
    updatedAt: r.updated_at
  };
}
