// Node: the rules. With a URL (e.g. node test.mjs http://localhost:8787): the live endpoints too.
import assert from 'node:assert/strict';
import { check, PLAYS, MIN_PLAY_MS, MACHINES } from './rules.js';
const now = 1_800_000_000_000, run = { id: 'r', m: 'trainer', t: now - 120_000, used: 0 };
const plays = (n) => Array.from({ length: PLAYS }, (_, i) => ({ won: i < n ? 1 : 0, strong: false }));
const ok = { run: 'r', prizes: 3, ms: 90_000, name: 'SAM', plays: plays(3) };
assert.equal(check(ok, run, now), null);
assert.equal(check(ok, null, now), 'unknown run');
assert.equal(check(ok, { ...run, used: 1 }, now), 'run already scored');
assert.match(check({ ...ok, name: 'sa' }, run, now), /three letters/);
assert.match(check({ ...ok, name: 'KKK' }, run, now), /other initials/);
assert.match(check({ ...ok, prizes: 4 }, run, now), /add up/);
assert.match(check({ ...ok, plays: plays(3).slice(1) }, run, now), /10 plays/);
assert.match(check({ ...ok, ms: PLAYS * MIN_PLAY_MS - 1 }, run, now), /time/);
assert.match(check({ ...ok, ms: 200_000 }, run, now), /time/); // longer than the run has existed
assert.match(check(ok, { ...run, t: now - 3 * 3600e3 }, now), /too old/);
assert.ok(MACHINES.has('trainer') && MACHINES.has('ufo') && !MACHINES.has('custom'));
console.log('rules ok');

const base = process.argv[2];
if (base) {
  const j = async (path, body) => { const r = await fetch(base + path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}); return [r.status, await r.json()]; };
  let [st, b] = await j('/status'); assert.equal(st, 200); assert.equal(b.plays, PLAYS);
  [st, b] = await j('/board?m=nope'); assert.equal(st, 400);
  [st, b] = await j('/board?m=trainer'); assert.equal(st, 200); assert.ok(Array.isArray(b.today) && Array.isArray(b.all));
  [st, b] = await j('/start', { m: 'custom' }); assert.equal(st, 400);
  [st, b] = await j('/start', { m: 'trainer' }); assert.equal(st, 200); assert.ok(b.run && b.day);
  const r = b.run;
  [st, b] = await j('/finish', { run: r, prizes: 2, ms: 45_000, name: 'SAM', plays: plays(2) }); assert.equal(st, 400); assert.match(b.error, /time/); // the run is seconds old
  [st, b] = await j('/finish', { run: 'nope', prizes: 0, ms: 45_000, name: 'SAM', plays: plays(0) }); assert.equal(st, 400);
  const pre = await fetch(base + '/finish', { method: 'OPTIONS' }); assert.equal(pre.status, 204); assert.equal(pre.headers.get('access-control-allow-origin'), '*');
  console.log('endpoints ok');
}
