// Where MEGAclaw's luck comes from. Normally Math.random. A ranked run seeds two separate streams from the UTC day
// and the machine, so everyone who plays that machine that day gets the same stock and the same payout schedule:
// stock for how the prizes are piled in (and restocked), pay for the machine's dice and the operator's deck.
// Two streams so that a different pile of physics on another computer can't shift which plays are strong.
export const RNG = { stock: Math.random, pay: Math.random };
const hash = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const mulberry32 = (a) => () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export function seedLuck(key) { RNG.stock = mulberry32(hash(key + ':stock')); RNG.pay = mulberry32(hash(key + ':pay')); }
export function freeLuck() { RNG.stock = Math.random; RNG.pay = Math.random; }
