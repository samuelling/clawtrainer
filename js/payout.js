import { RNG } from './rng.js';
// Payout engines + machine presets. The engine decides, at coin-in, whether this play gets a
// strong grip (or, for adaptive boards, what voltage multiplier). Physics then does the rest.

export const DEFAULTS = {
  // claw hardware
  prongs: 3, prongLen: 1.45, openAngle: 1.0, torque48: 0.06, springTorque: 0.12, headMass: 0.2,
  tips: 'wire', linkStiff: 3, prongGrip: 1.2, gripMu: 1.8, softness: 30, iters: 12, prongDensity: 2600,
  // coil voltages (the knobs in the service menu)
  pickupV: 40, carryV: 40, strongV: 48, closeTime: 0.7, holdTime: 0.4,
  // motion
  dropLimit: 0.78, gantrySpeed: 0.2, gantryAccel: 1.0, timer: 30, controls: 'joystick',
  // cabinet + stock
  fabricGrip: 1, chuteLip: 0.04, shelf: false, music: 'arcade',
  prize: { types: ['bear', 'bunny', 'duck'], size: 'M', count: 16, packing: 'loose' },
  payout: { mode: 'fair', N: 10, p: 0.1, playCost: 1, prizeCost: 3, payoutPct: 30, resetOn: 'strong', guarantee: 20, gain: 0.35 },
};

export const MODES = {
  fair: { label: 'Fair (no payout control)', short: 'Every play gets the same grip. Pure skill.' },
  everyN: { label: 'Fixed: every Nth play', short: 'A counter. Play N is always strong. Fully deterministic.' },
  deck: { label: 'Random within each cycle', short: 'One strong play hidden somewhere in each block of N, like a shuffled deck with one ace.' },
  random: { label: 'Independent draws', short: 'Every play is a fresh 1-in-N roll. Streaks mean nothing.' },
  profit: { label: 'Profit accumulator', short: 'Revenue earmarked for prizes builds up. Strong grip once it covers a prize.' },
  pity: { label: 'Random + guarantee', short: 'Independent odds, plus a guaranteed strong play after a dry spell.' },
  auto: { label: 'Adaptive (auto claw power)', short: 'No strong/weak plays. Voltage drifts up or down to steer the win rate toward a target.' },
};

const clone = (o) => JSON.parse(JSON.stringify(o));
export const mk = (over) => { const m = clone(DEFAULTS); for (const k in over) m[k] = (typeof over[k] === 'object' && !Array.isArray(over[k])) ? { ...m[k], ...over[k] } : over[k]; return m; };

export const PRESETS = [
  {
    id: 'trainer', name: 'Honest Crane', tag: 'Fair · 3-prong',
    blurb: 'No payout control: every play gets the same 44V grip. Use it to learn aim, depth and where to grab.',
    m: mk({ music: 'arcade', pickupV: 44, carryV: 44, payout: { mode: 'fair' } }),
  },
  {
    id: 'neon', name: 'Neon Plush (1 in 6)', tag: 'Cycle · 2-prong',
    blurb: 'Modelled on the 2-prong cabinet in your photo, with the "1 out of 6" the operator quoted. One strong play is hidden in each block of six, so a losing streak really does raise the odds.',
    m: mk({ music: 'kawaii', prongs: 2, prongLen: 1.45, pickupV: 34, carryV: 14, strongV: 48, chuteLip: 0.05, prize: { types: ['bunny', 'blob', 'duck'], count: 16 }, payout: { mode: 'deck', N: 6, playCost: 1.25 } }),
  },
  {
    id: 'mall', name: 'Mall Classic', tag: 'Every 10th · 3-prong',
    blurb: 'Grip strong at the bottom, weak once moving, and full strength from grab to drop-off on every 10th play. This is the documented default on some US boards.',
    m: mk({ music: 'carnival', pickupV: 40, carryV: 16, strongV: 46, payout: { mode: 'everyN', N: 10, playCost: 1 } }),
  },
  {
    id: 'profit', name: 'Profit Mode', tag: 'Accumulator · 3-prong',
    blurb: 'Coin value, prize cost and payout % go into the menu, and the board works out when to send full strength. $1 a play, a $4 prize and 25% payout gives a strong grip about every 16 plays.',
    m: mk({ music: 'cpop', pickupV: 36, carryV: 12, strongV: 48, payout: { mode: 'profit', playCost: 1, prizeCost: 4, payoutPct: 25 } }),
  },
  {
    id: 'auto', name: 'Auto Claw', tag: 'Adaptive · 3-prong',
    blurb: 'Like "automatic mode" boards: no discrete strong plays. Claw power is nudged after every play to hold the payout near a target (manuals quote 20–50%). Win a few, and it gets weaker.',
    m: mk({ music: 'eurodance', pickupV: 34, carryV: 30, strongV: 48, payout: { mode: 'auto', playCost: 1, prizeCost: 3, payoutPct: 30, gain: 0.35 } }),
  },
  {
    id: 'dice', name: 'Dice Box', tag: 'Independent 1/8',
    blurb: 'Every play rolls the same 1-in-8 odds. Here streak-watching is the gambler\'s fallacy, which makes it a good control condition.',
    m: mk({ music: 'lounge', pickupV: 38, carryV: 12, strongV: 48, payout: { mode: 'random', N: 8 } }),
  },
  {
    id: 'pity', name: 'Pity Timer', tag: 'Random + guarantee',
    blurb: 'A 1-in-15 roll each play, plus a guaranteed strong grip after 20 plays without one ("pay til win" style).',
    m: mk({ music: 'gacha', pickupV: 36, carryV: 12, strongV: 48, payout: { mode: 'pity', N: 15, guarantee: 20 } }),
  },
  {
    id: 'oneshot', name: 'Two-Button Oldie', tag: 'One-shot controls',
    blurb: 'An old-school cabinet: hold ▶ once to move right, then hold ▲ once to move back, no corrections. The grip is fair-ish but your aim is committed.',
    m: mk({ music: 'ragtime', controls: 'oneshot', pickupV: 42, carryV: 30, payout: { mode: 'fair' }, timer: 20 }),
  },
  {
    id: 'minibank', name: 'Mini Bank', tag: 'Mini crane · keychains & ducks',
    blurb: 'A 4-player mini crane: two short, wide windows stacked one above the other (you play the top one), a 3-inch claw of thin wire fingers, and the classic mini stock of plush keychains, rubber ducks, bouncy balls and 2-inch capsules. Hook the keychain rings. Add neighbours and the whole bank stacks.',
    m: mk({ music: 'kawaii', format: 'mini', clawStyle: 'wire', clawScale: 0.55, prongLen: 0.9, openAngle: 0.95, torque48: 0.0045, headMass: 0.05, gripMu: 1.8, pickupV: 36, carryV: 14, strongV: 48,
      dropLimit: 0.36, gantrySpeed: 0.12, chuteLip: 0.025, timer: 25,
      prize: { types: ['keychain', 'rubberduck', 'bouncy', 'minicap', 'charm'], size: 'M', count: 26, packing: 'loose' }, payout: { mode: 'deck', N: 8, playCost: 0.5, prizeCost: 0.6 } }),
  },
  {
    id: 'cards', name: 'Card Pack Crane', tag: 'TCG packs & blind boxes',
    blurb: 'Booster packs lying flat on the bed, with blind boxes mixed in. Foil is slippery and packs are thin, so the prongs slide off unless they get under an edge. This trend is everywhere now.',
    m: mk({ music: 'eurodance', pickupV: 40, carryV: 18, strongV: 48, chuteLip: 0.03,
      prize: { types: ['tcgpack', 'tcgpack', 'blindbox'], size: 'M', count: 22, packing: 'loose' }, payout: { mode: 'profit', playCost: 2, prizeCost: 5, payoutPct: 30 } }),
  },
  {
    id: 'jumbo', name: 'Jumbo Crane', tag: 'Giant claw · jumbo plush & balls',
    blurb: 'A mega cabinet with a giant claw for jumbo plush, puffer balls and air-filled vinyl balls. Big prizes are light for their size, but they swing, and a lopsided grab rolls them out.',
    m: mk({ music: 'carnival', format: 'jumbo', clawScale: 2.4, prongLen: 3.1, openAngle: 1.0, torque48: 6, headMass: 1.6, closeTime: 1.3, holdTime: 0.8, gripMu: 2.6, pickupV: 42, carryV: 20, strongV: 48,
      dropLimit: 1.42, gantrySpeed: 0.3, gantryAccel: 1.2, chuteLip: 0.06, timer: 35,
      prize: { types: ['bear', 'bunny', 'puffer', 'vinylball'], size: 'XL', count: 9, packing: 'loose' }, payout: { mode: 'everyN', N: 12, playCost: 5, prizeCost: 15 } }),
  },
  {
    id: 'giant', name: 'Giant Walk-in', tag: 'Room-sized cabinet · beach balls & giant plush',
    blurb: 'A cabinet you could stand in, with a claw the size of a torso, stocked with inflatable beach balls bigger than a child, giant plush and giant puffer balls. Beach balls are nearly all air: they bounce off the prongs and drift, so the claw has to cage one rather than pinch it.',
    m: mk({ music: 'carnival', format: 'giant', clawScale: 4, prongLen: 5.2, openAngle: 1.05, torque48: 60, headMass: 7, closeTime: 1.6, holdTime: 1.0, gripMu: 2.6, pickupV: 42, carryV: 22, strongV: 48,
      dropLimit: 2.2, gantrySpeed: 0.42, gantryAccel: 1.4, chuteLip: 0.08, timer: 40,
      prize: { types: ['beachball', 'bear', 'puffer', 'beachball', 'bunny'], size: 'J', count: 7, packing: 'loose' }, payout: { mode: 'everyN', N: 15, playCost: 10, prizeCost: 40 } }),
  },
  {
    id: 'human', name: 'Human Claw', tag: 'A spaceman in a harness · pure skill + grip',
    blurb: 'A giant rig with a person strapped face-down in a harness on the end of the line. You steer and drop; he grabs with his own arms. No payout schedule, no coil: only where you put him, what his arms can wrap, and how long he can hold on. His grip fades the longer he carries, and he tires a little if you send him straight back in.',
    m: mk({ music: 'carnival', format: 'human', human: true, prongs: 2, tips: 'pad', clawScale: 8.3, prongLen: 3.9, openAngle: 1.15, torque48: 6, endurance: 5, headMass: 25, closeTime: 1.2, holdTime: 0.6, gripMu: 1.6,
      pickupV: 48, carryV: 48, strongV: 48, dropLimit: 2.75, gantrySpeed: 0.5, gantryAccel: 1.2, chuteLip: 0.1, timer: 45,
      prize: { types: ['bear', 'beachball', 'bunny', 'puffer', 'duck', 'beachball'], size: 'J', count: 10, packing: 'loose' }, payout: { mode: 'fair', N: 1, playCost: 5, prizeCost: 20 } }),
  },
  {
    id: 'ufo', name: 'UFO Bridge', tag: 'Japanese hashiwatashi · box on bars',
    blurb: 'A figure box resting on two parallel bars over a pit. The weak 2-arm claw can\'t lift it, it can only nudge, tilt and twist it. Turn it or stand it on end so it slips between the bars.',
    m: mk({ music: 'gacha', format: 'ufo', prongs: 2, tips: 'pad', prongYaw: Math.PI / 2, prongLen: 1.22, openAngle: 0.9, torque48: 0.3, gripMu: 1.8, pickupV: 30, carryV: 22, strongV: 30,
      dropLimit: 0.84, timer: 30, prize: { types: ['figbox'], size: 'M', count: 1, packing: 'loose' }, payout: { mode: 'fair', playCost: 1 } }),
  },
  {
    id: 'shark', name: 'The Shark', tag: 'Everything rigged',
    blurb: 'Every knob turned against you: tight-packed oversized plush, slippery fabric, high chute guard, short drop limit, jerky gantry, weak carry and a 15% profit setting.',
    m: mk({ music: 'darkwave', pickupV: 30, carryV: 9, strongV: 44, dropLimit: 0.6, gantryAccel: 4, chuteLip: 0.13, fabricGrip: 0.55, openAngle: 0.85,
      prize: { types: ['bear', 'longcat', 'box'], size: 'L', count: 11, packing: 'tight' }, payout: { mode: 'profit', playCost: 2, prizeCost: 9, payoutPct: 15 } }),
  },
];

// ---------------------------------------------------------------------------------------
export class Engine {
  constructor(pay) { this.pay = { ...pay }; this.reset(); }
  reset() {
    Object.assign(this, { plays: 0, spent: 0, wins: 0, strongGiven: 0, since: 0, armed: false, bank: 0, vMul: 1, ewma: null, slot: null, hist: [], pending: null });
    this._newDeck();
  }
  _newDeck() { this.slot = 1 + Math.floor(RNG.pay() * Math.max(1, this.pay.N)); }
  target() { const P = this.pay; return (P.playCost * P.payoutPct / 100) / P.prizeCost; }

  // probability that the NEXT play is strong, given everything the board knows
  nextOdds() {
    const P = this.pay, k = this.since;
    if (this.armed) return 1;
    switch (P.mode) {
      case 'fair': return 1;
      case 'everyN': return k + 1 >= P.N ? 1 : 0;
      case 'deck': return 1 / Math.max(1, P.N - k);
      case 'random': return 1 / P.N;
      case 'profit': return this.bank + P.playCost * P.payoutPct / 100 >= P.prizeCost ? 1 : 0;
      case 'pity': return k + 1 >= P.guarantee ? 1 : 1 / P.N;
      case 'auto': return null;
    }
  }

  decide() {
    const P = this.pay;
    this.plays++; this.spent += P.playCost;
    let strong = false;
    if (this.armed) strong = true;
    else switch (P.mode) {
      case 'fair': strong = true; break;
      case 'everyN': strong = this.since + 1 >= P.N; break;
      case 'deck': strong = this.since + 1 === this.slot; break;
      case 'random': strong = RNG.pay() < 1 / P.N; break;
      case 'profit': this.bank += P.playCost * P.payoutPct / 100; strong = this.bank >= P.prizeCost; break;
      case 'pity': strong = this.since + 1 >= P.guarantee || RNG.pay() < 1 / P.N; break;
      case 'auto': strong = false; break;
    }
    if (P.mode === 'fair') strong = false; // fair = no strong/weak distinction; uses the base voltages
    this.since++;
    if (strong) { this.strongGiven++; if (P.resetOn !== 'prize') this._reset(); else this.armed = true; }
    else if (P.mode === 'deck' && this.since >= P.N && !this.armed) { this.since = 0; this._newDeck(); }
    this.pending = { strong, vMul: P.mode === 'auto' ? this.vMul : 1 };
    return this.pending;
  }

  _reset() {
    const P = this.pay;
    this.since = 0; this.armed = false;
    if (P.mode === 'profit') this.bank = Math.max(0, this.bank - P.prizeCost);
    if (P.mode === 'deck') this._newDeck();
  }

  settle(res) {
    const P = this.pay, pl = this.pending || { strong: false, vMul: 1 };
    const won = res.won > 0;
    if (won) this.wins += res.won;
    if (won && P.resetOn === 'prize') this._reset();
    if (P.mode === 'auto') {
      const a = 0.12, x = res.won || 0;
      this.ewma = this.ewma == null ? this.target() : (1 - a) * this.ewma + a * x;
      const err = (this.target() - this.ewma) / Math.max(1e-3, this.target());
      this.vMul = Math.min(1.35, Math.max(0.45, this.vMul * Math.exp(P.gain * Math.max(-1, Math.min(1, err)) * 0.25)));
    }
    this.hist.push({ strong: pl.strong, vMul: pl.vMul, outcome: res.outcome, won: res.won, ghost: !!res.ghost });
    if (this.hist.length > 400) this.hist.shift();
    this.pending = null;
  }
}

// ---------------------------------------------------------------------------------------
// Fast Monte Carlo (no physics): skill = P(win | strong grip), luck = P(win | weak grip).
export function monteCarlo(pay, { plays = 20000, skill = 0.6, luck = 0.03, waitK = 0 } = {}) {
  const e = new Engine(pay);
  const gaps = [], hazN = new Array(41).fill(0), hazS = new Array(41).fill(0);
  let lastStrong = -1, sinceStrong = 0, myCost = 0, myWins = 0, myPlays = 0;
  for (let i = 0; i < plays; i++) {
    const k = Math.min(40, sinceStrong);
    const mine = sinceStrong >= waitK; // strategy: only step up after k non-strong plays by others
    const d = e.decide();
    const strong = pay.mode === 'fair' ? true : pay.mode === 'auto' ? Math.random() < Math.min(1, Math.max(0, (e.vMul - 0.6) / 0.7)) : d.strong;
    hazN[k]++; if (strong) hazS[k]++;
    const won = Math.random() < (strong ? skill : luck) ? 1 : 0;
    if (mine) { myPlays++; myCost += pay.playCost; myWins += won; }
    e.settle({ won, outcome: won ? 'win' : 'miss' });
    if (strong) { if (lastStrong >= 0) gaps.push(i - lastStrong); lastStrong = i; sinceStrong = 0; } else sinceStrong++;
  }
  const hazard = hazN.map((n, k) => (n > 30 ? hazS[k] / n : null));
  return {
    plays, wins: e.wins, costPerWin: e.wins ? e.spent / e.wins : Infinity, gaps, hazard,
    payout: e.wins * pay.prizeCost / e.spent,
    strategy: { plays: myPlays, wins: myWins, costPerWin: myWins ? myCost / myWins : Infinity },
  };
}
