// What counts as a ranked run. Kept apart from worker.js so plain Node can test it.
import { PRESETS } from '../js/payout.js';

export const MACHINES = new Set(PRESETS.map(p => p.id));
export const PLAYS = 10, MIN_PLAY_MS = 4000, MAX_RUN_MS = 2 * 3600e3, MAX_PRIZES = 30, TOP = 10;
const BLOCK = new Set('ASS FUK FUC FCK FUQ CUM DIK DIC COK KKK NIG NGR FAG SEX TIT CNT KYS HOE SHT JIZ VAG PUS'.split(' '));
export const day = (t = Date.now()) => new Date(t).toISOString().slice(0, 10);


// what a finished run must look like before it goes on the board
export function check(body, run, now) {
  const { prizes, ms, name, plays } = body || {};
  if (!run) return 'unknown run';
  if (run.used) return 'run already scored';
  if (now - run.t > MAX_RUN_MS) return 'run too old';
  if (!/^[A-Z]{3}$/.test(name || '')) return 'initials must be three letters';
  if (BLOCK.has(name)) return 'pick other initials';
  if (!Number.isInteger(prizes) || prizes < 0 || prizes > MAX_PRIZES) return 'bad score';
  if (!Array.isArray(plays) || plays.length !== PLAYS) return `a ranked run is ${PLAYS} plays`;
  if (plays.reduce((a, p) => a + (Number.isInteger(p?.won) && p.won >= 0 ? p.won : NaN), 0) !== prizes) return 'plays do not add up';
  if (!Number.isFinite(ms) || ms < PLAYS * MIN_PLAY_MS || ms > now - run.t + 5000) return 'run time does not add up';
  return null;
}

