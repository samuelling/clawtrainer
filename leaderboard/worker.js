// MEGAclaw's worldwide board. A ranked run is 10 plays on a machine exactly as it ships, with the same stock and
// the same payout luck for everyone that UTC day (the page seeds both from the day and the machine). The score is
// prizes won; ties go to the faster run. Scores are only taken for runs this Worker started.
import { DurableObject } from 'cloudflare:workers';
import { MACHINES, PLAYS, MAX_RUN_MS, TOP, day, check } from './rules.js';

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' };
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...CORS } });

export class Board extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS runs (id TEXT PRIMARY KEY, m TEXT, day TEXT, t INTEGER, used INTEGER DEFAULT 0);
      CREATE TABLE IF NOT EXISTS scores (m TEXT, day TEXT, name TEXT, prizes INTEGER, ms INTEGER, t INTEGER);
      CREATE INDEX IF NOT EXISTS scores_m ON scores (m, prizes DESC, ms ASC);
      CREATE INDEX IF NOT EXISTS scores_md ON scores (m, day, prizes DESC, ms ASC);`);
  }
  start(m) {
    const id = crypto.randomUUID(), t = Date.now(), d = day(t);
    this.sql.exec('DELETE FROM runs WHERE t < ?', t - MAX_RUN_MS); // old, unfinished runs
    this.sql.exec('INSERT INTO runs (id, m, day, t) VALUES (?, ?, ?, ?)', id, m, d, t);
    return { run: id, day: d };
  }
  board(m) {
    const d = day(), q = (where, ...a) => this.sql.exec(`SELECT name, prizes, ms, day FROM scores WHERE m = ? ${where} ORDER BY prizes DESC, ms ASC, t ASC LIMIT ${TOP}`, m, ...a).toArray();
    return { m, day: d, today: q('AND day = ?', d), all: q('') };
  }
  finish(body) {
    const now = Date.now(), run = this.sql.exec('SELECT * FROM runs WHERE id = ?', String(body?.run || '')).toArray()[0];
    const err = check(body, run, now);
    if (err) return { error: err };
    const { prizes, name } = body, ms = Math.round(body.ms);
    this.sql.exec('UPDATE runs SET used = 1 WHERE id = ?', run.id);
    this.sql.exec('INSERT INTO scores (m, day, name, prizes, ms, t) VALUES (?, ?, ?, ?, ?, ?)', run.m, run.day, name, prizes, ms, now);
    const better = (where, ...a) => this.sql.exec(`SELECT COUNT(*) AS n FROM scores WHERE m = ? ${where} AND (prizes > ? OR (prizes = ? AND ms < ?))`, run.m, ...a, prizes, prizes, ms).one().n;
    return { ok: true, day: run.day, rankToday: better('AND day = ?', run.day) + 1, rankAll: better('') + 1, ...this.board(run.m) };
  }
}

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    const url = new URL(req.url), stub = env.BOARD.get(env.BOARD.idFromName('board'));
    try {
      if (url.pathname === '/' || url.pathname === '/status') return json({ ok: true, machines: [...MACHINES], plays: PLAYS, day: day() });
      if (url.pathname === '/board' && req.method === 'GET') {
        const m = url.searchParams.get('m');
        if (!MACHINES.has(m)) return json({ error: 'unknown machine' }, 400);
        return json(await stub.board(m));
      }
      if (url.pathname === '/start' && req.method === 'POST') {
        const ip = req.headers.get('CF-Connecting-IP') || 'local';
        if (env.STARTS && !(await env.STARTS.limit({ key: ip })).success) return json({ error: 'slow down' }, 429);
        const { m } = await req.json().catch(() => ({}));
        if (!MACHINES.has(m)) return json({ error: 'unknown machine' }, 400);
        return json(await stub.start(m));
      }
      if (url.pathname === '/finish' && req.method === 'POST') {
        const body = await req.json().catch(() => null), r = await stub.finish(body);
        return json(r, r.error ? 400 : 200);
      }
      return json({ error: 'not found' }, 404);
    } catch (e) { return json({ error: 'server error' }, 500); }
  },
};
