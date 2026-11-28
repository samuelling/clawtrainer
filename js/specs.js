// Prize designs shared by the physics (colliders) and the renderer (meshes).
// Units: metres at size 1 ("medium"). Origin at the prize's base centre, +z = its front.
// Part kinds: ell (ellipsoid c,r[3]), sph (c,r), cap (a,b,r), box (c,h[3]).
// vis:1 = visual only (no collider). m = material slot.

const E = (c, r, m = 'body', extra = {}) => ({ k: 'ell', c, r, m, ...extra });
const S = (c, r, m = 'body', extra = {}) => ({ k: 'sph', c, r, m, ...extra });
const C = (a, b, r, m = 'body', extra = {}) => ({ k: 'cap', a, b, r, m, ...extra });
const B = (c, h, m = 'card', extra = {}) => ({ k: 'box', c, h, m, ...extra });
const eye = (x, y, z, r = 0.0075) => S([x, y, z], r, 'eye', { vis: 1 });

export const PRIZES = {
  bear: {
    cat: 'Plush', label: 'Bear', note: 'Neck and armpits give the prongs something to hook. The classic "grab here" target.',
    fabric: 'plush', friction: 0.95, density: 95,
    palettes: [['#b07a4f', '#f0d9bf'], ['#e8e2d6', '#f7c6cf'], ['#6d4c3d', '#d9b99b'], ['#f2b8c6', '#fff1f3']],
    parts: [
      E([0, 0.062, 0], [0.055, 0.064, 0.047]),
      S([0, 0.152, 0.004], 0.047),
      S([-0.036, 0.19, -0.004], 0.016), S([0.036, 0.19, -0.004], 0.016),
      S([-0.036, 0.19, 0.004], 0.009, 'accent', { vis: 1 }), S([0.036, 0.19, 0.004], 0.009, 'accent', { vis: 1 }),
      E([0, 0.14, 0.043], [0.022, 0.017, 0.014], 'accent'),
      S([0, 0.147, 0.056], 0.0065, 'nose', { vis: 1 }),
      eye(-0.017, 0.163, 0.042), eye(0.017, 0.163, 0.042),
      C([-0.05, 0.094, 0.008], [-0.066, 0.045, 0.03], 0.017), C([0.05, 0.094, 0.008], [0.066, 0.045, 0.03], 0.017),
      E([-0.029, 0.014, 0.034], [0.021, 0.017, 0.03]), E([0.029, 0.014, 0.034], [0.021, 0.017, 0.03]),
      E([0, 0.06, 0.04], [0.032, 0.036, 0.012], 'accent', { vis: 1 }),
    ],
  },
  bunny: {
    cat: 'Plush', label: 'Bunny', note: 'Long ears are tempting but floppy and thin, so prongs slide off them. Go for the body.',
    fabric: 'plush', friction: 0.9, density: 90,
    palettes: [['#f4f1ec', '#f7c0cc'], ['#c9b8e8', '#fbe7ff'], ['#9fd6c9', '#f1fff9'], ['#cfc4b6', '#f3d7dc']],
    parts: [
      E([0, 0.058, 0], [0.052, 0.06, 0.05]),
      E([0, 0.14, 0.004], [0.045, 0.042, 0.042]),
      C([-0.017, 0.17, -0.006], [-0.024, 0.255, -0.012], 0.013), C([0.017, 0.17, -0.006], [0.024, 0.255, -0.012], 0.013),
      C([-0.018, 0.18, 0.003], [-0.024, 0.245, -0.002], 0.007, 'accent', { vis: 1 }), C([0.018, 0.18, 0.003], [0.024, 0.245, -0.002], 0.007, 'accent', { vis: 1 }),
      eye(-0.017, 0.148, 0.039), eye(0.017, 0.148, 0.039),
      S([0, 0.136, 0.046], 0.006, 'nose', { vis: 1 }),
      C([-0.045, 0.085, 0.015], [-0.052, 0.05, 0.035], 0.014), C([0.045, 0.085, 0.015], [0.052, 0.05, 0.035], 0.014),
      E([-0.026, 0.013, 0.036], [0.018, 0.014, 0.032]), E([0.026, 0.013, 0.036], [0.018, 0.014, 0.032]),
      S([0, 0.04, -0.052], 0.016, 'accent'),
    ],
  },
  duck: {
    cat: 'Plush', label: 'Duck', note: 'A fat body and small head: a medium-difficulty neck grab.',
    fabric: 'plush', friction: 0.9, density: 90,
    palettes: [['#ffd84a', '#ff9a2e'], ['#ffffff', '#ffb02e'], ['#8fd1ff', '#ffb02e']],
    parts: [
      E([0, 0.05, -0.006], [0.058, 0.05, 0.068]),
      S([0, 0.122, 0.03], 0.039),
      E([0, 0.115, 0.074], [0.022, 0.009, 0.02], 'accent'),
      eye(-0.019, 0.132, 0.058), eye(0.019, 0.132, 0.058),
      E([-0.056, 0.058, -0.01], [0.012, 0.03, 0.042]), E([0.056, 0.058, -0.01], [0.012, 0.03, 0.042]),
      E([0, 0.07, -0.07], [0.022, 0.018, 0.016]),
    ],
  },
  blob: {
    cat: 'Plush', label: 'Mochi blob', note: 'No neck, no limbs, round all over. A strong grip only helps if the prongs can reach underneath it.',
    fabric: 'plush', friction: 0.85, density: 85,
    palettes: [['#f7f3ea', '#f6a6b8'], ['#a8dadc', '#ffffff'], ['#ffd6a5', '#ff8fa3'], ['#cdb4db', '#ffffff']],
    parts: [
      E([0, 0.062, 0], [0.1, 0.062, 0.085]),
      eye(-0.03, 0.078, 0.078, 0.008), eye(0.03, 0.078, 0.078, 0.008),
      E([-0.05, 0.06, 0.068], [0.014, 0.008, 0.006], 'accent', { vis: 1 }), E([0.05, 0.06, 0.068], [0.014, 0.008, 0.006], 'accent', { vis: 1 }),
    ],
  },
  longcat: {
    cat: 'Plush', label: 'Long cat', note: 'Long and low. Grab it near the middle or it pivots out of the claw.',
    fabric: 'plush', friction: 0.9, density: 85,
    palettes: [['#f0a35e', '#fff2e2'], ['#3c3c46', '#e9e9f2'], ['#d9d4cc', '#8a7f74']],
    parts: [
      C([0, 0.038, -0.09], [0, 0.038, 0.07], 0.037),
      S([0, 0.05, 0.11], 0.04),
      C([-0.02, 0.08, 0.105], [-0.03, 0.1, 0.1], 0.011), C([0.02, 0.08, 0.105], [0.03, 0.1, 0.1], 0.011),
      eye(-0.016, 0.06, 0.145), eye(0.016, 0.06, 0.145),
      S([0, 0.048, 0.152], 0.0055, 'nose', { vis: 1 }),
      C([0, 0.035, -0.12], [0.03, 0.03, -0.17], 0.012, 'accent'),
      E([0, 0.038, 0.0], [0.03, 0.03, 0.06], 'accent', { vis: 1 }),
    ],
  },
  star: {
    cat: 'Plush', label: 'Star cushion', note: 'Flat with stiff points. It lies low, so a shallow drop-depth limit makes it nearly impossible.',
    fabric: 'plush', friction: 0.9, density: 80,
    palettes: [['#ffd23f', '#fff6c9'], ['#ff7aa2', '#ffe1ea'], ['#7bdff2', '#e8fbff']],
    star: true,
    parts: (() => {
      const p = [E([0, 0.024, 0], [0.042, 0.024, 0.042])];
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + Math.PI / 2;
        p.push(C([Math.cos(a) * 0.03, 0.022, Math.sin(a) * 0.03], [Math.cos(a) * 0.088, 0.018, Math.sin(a) * 0.088], 0.019));
      }
      p.push(eye(-0.014, 0.04, 0.03, 0.006), eye(0.014, 0.04, 0.03, 0.006));
      return p;
    })(),
  },
  capsule: {
    cat: 'Balls & capsules', label: 'Gacha ball (large)', note: 'Hard, smooth plastic with low friction. Only a perfectly centred, strong grip holds it.',
    fabric: 'plastic', friction: 0.22, density: 120,
    palettes: [['#ff4d6d', '#f8f9fa'], ['#4dabf7', '#f8f9fa'], ['#69db7c', '#f8f9fa'], ['#ffd43b', '#f8f9fa']],
    parts: [
      S([0, 0.062, 0], 0.062, 'plastic'),
    ],
    capsule: true,
  },
  box: {
    cat: 'Packs & boxes', label: 'Boxed figure', note: 'Hard edges and flat faces. Grip it across the narrow side, square to the box.', print: 'figure',
    fabric: 'card', friction: 0.55, density: 140,
    palettes: [['#2b2d42', '#ef233c'], ['#023047', '#ffb703'], ['#3a0ca3', '#4cc9f0']],
    parts: [B([0, 0.075, 0], [0.042, 0.075, 0.032], 'card')],
  },
};


// ---------- more prize categories (sizes are real-world, at size M) ----------
const scaleParts = (parts, k, dy = 0) => parts.map(p => {
  const q = { ...p };
  if (p.c) q.c = [p.c[0] * k, p.c[1] * k + dy, p.c[2] * k];
  if (p.a) { q.a = p.a.map(v => v * k); q.a[1] += dy; q.b = p.b.map(v => v * k); q.b[1] += dy; }
  if (typeof p.r === 'number') q.r = p.r * k; else if (p.r) q.r = p.r.map(v => v * k);
  if (p.h) q.h = p.h.map(v => v * k);
  return q;
});
// split ring + ball chain: rings are what the claw tips hook on keychain machines
const RING = (c, R = 0.012, r = 0.0022, n = 'z') => ({ k: 'ring', c, R, r, n, m: 'metal' });
const CHAIN = (a, b, n = 4) => ({ k: 'chain', a, b, n, m: 'metal', vis: 1 });

Object.assign(PRIZES, {
  keychain: {
    cat: 'Keychains', label: 'Plush keychain', note: 'A 7 cm plush on a ball chain and split ring. Hook a prong through the ring and the plush comes too, or pinch the body.',
    fabric: 'plush', friction: 0.95, density: 110,
    palettes: [['#f2b8c6', '#fff1f3'], ['#9fd6c9', '#f1fff9'], ['#c9b8e8', '#fbe7ff'], ['#ffd84a', '#fff4c2']],
    parts: [...scaleParts(PRIZES.bear.parts, 0.36).map((p, i) => i < 2 ? p : { ...p, vis: 1 }), CHAIN([0, 0.071, 0], [0, 0.079, 0], 3), RING([0, 0.091, 0])],
  },
  charm: {
    cat: 'Keychains', label: 'Acrylic charm', note: 'Thin, hard and slippery. It lies flat, so the only real handle is the ring.',
    fabric: 'plastic', friction: 0.3, density: 1180, print: 'charm',
    palettes: [['#ff7aa2', '#ffffff'], ['#7bdff2', '#ffffff'], ['#b8f2a2', '#ffffff']],
    parts: [{ k: 'box', c: [0, 0.0025, 0], h: [0.022, 0.0025, 0.027], m: 'acrylic' }, RING([0, 0.006, -0.036], 0.011, 0.0022, 'y'), CHAIN([0, 0.004, -0.027], [0, 0.005, -0.026], 2)],
  },
  rubberduck: {
    cat: 'Keychains', label: 'Rubber duck', note: 'The classic 2-inch mini-crane prize. Light and rounded: easy to lift, easy to drop.',
    fabric: 'plastic', friction: 0.55, density: 140,
    palettes: [['#ffd23f', '#ff8c1a'], ['#ff7aa2', '#ff8c1a'], ['#7bdff2', '#ff8c1a'], ['#f4f4f4', '#ff8c1a']],
    parts: scaleParts(PRIZES.duck.parts, 0.42).map(p => ({ ...p, m: p.m === 'body' ? 'vinyl' : p.m === 'accent' ? 'vinylAccent' : p.m })),
  },
  minicap: {
    cat: 'Balls & capsules', label: 'Gacha capsule (2")', note: 'The 2-inch capsule from bulk vending. Smooth plastic, so a centred grab or nothing.',
    fabric: 'plastic', friction: 0.25, density: 150, capsule: true,
    palettes: [['#ff4d6d', '#f8f9fa'], ['#4dabf7', '#f8f9fa'], ['#69db7c', '#f8f9fa'], ['#ffd43b', '#f8f9fa'], ['#b197fc', '#f8f9fa']],
    parts: [{ k: 'sph', c: [0, 0.025, 0], r: 0.025, m: 'plastic' }],
  },
  bouncy: {
    cat: 'Balls & capsules', label: 'Bouncy ball', note: '27 mm of rubber that bounces off everything, including the chute lip.',
    fabric: 'rubber', friction: 0.8, density: 1100, restitution: 0.85, print: 'swirl',
    palettes: [['#ff4d6d', '#ffd43b'], ['#4dabf7', '#69db7c'], ['#b197fc', '#ff922b'], ['#20c997', '#f06595']],
    parts: [{ k: 'sph', c: [0, 0.0135, 0], r: 0.0135, m: 'rubber' }],
  },
  puffer: {
    cat: 'Balls & capsules', label: 'Puffer ball', note: 'Big, soft and very light, a staple of jumbo cranes. It fills the claw but weighs almost nothing.',
    fabric: 'plush', friction: 0.9, density: 55, restitution: 0.3,
    palettes: [['#ff6bcb', '#ffd1f0'], ['#4dd4ff', '#d8f6ff'], ['#9dff6b', '#eaffd8'], ['#ffb84d', '#fff0d8']],
    parts: [{ k: 'sph', c: [0, 0.07, 0], r: 0.07, m: 'vinyl' }, { k: 'spikes', c: [0, 0.07, 0], r: 0.07, len: 0.022, n: 90, m: 'vinyl', vis: 1 }],
  },
  beachball: {
    cat: 'Balls & capsules', label: 'Inflatable beach ball', note: 'Mostly air in a thin vinyl skin: at jumbo size it is bigger than a child and weighs a few hundred grams. Air drag slows it, it bounces off the prongs, and the claw has to cage it rather than pinch it.',
    fabric: 'plastic', friction: 0.45, density: 3, restitution: 0.72, drag: 1.4, spinDrag: 0.6, print: 'stripes',
    palettes: [['#ff4d6d', '#ffffff'], ['#4dabf7', '#ffd43b'], ['#ff922b', '#ffffff'], ['#b197fc', '#69db7c']],
    parts: [{ k: 'sph', c: [0, 0.14, 0], r: 0.14, m: 'ballprint' }],
  },
  vinylball: {
    cat: 'Balls & capsules', label: 'Vinyl playground ball', note: '22 cm and air-filled: huge but light. On jumbo cranes it rolls away from a lopsided grab.',
    fabric: 'plastic', friction: 0.6, density: 12, restitution: 0.55, print: 'stripes',
    palettes: [['#ff4d6d', '#ffffff'], ['#4dabf7', '#ffffff'], ['#ffd43b', '#e8590c'], ['#69db7c', '#ffffff']],
    parts: [{ k: 'sph', c: [0, 0.11, 0], r: 0.11, m: 'ballprint' }],
  },
  tcgpack: {
    cat: 'Packs & boxes', label: 'Trading-card booster pack', note: 'A foil pack, 7 × 12 cm and a few millimetres thick. It lies flat, so prongs slide over the foil. These are among the hardest prizes.',
    fabric: 'foil', friction: 0.28, density: 420, print: 'pack',
    palettes: [['#5b3cc4', '#ffd43b'], ['#d6336c', '#74c0fc'], ['#0ca678', '#ffe066'], ['#e8590c', '#a5d8ff']],
    parts: [{ k: 'box', c: [0, 0.003, 0], h: [0.037, 0.003, 0.06], m: 'foil' }],
  },
  blindbox: {
    cat: 'Packs & boxes', label: 'Blind box', note: 'A small cube with a mystery figure inside. Square it up and pinch two faces.',
    fabric: 'card', friction: 0.5, density: 160, print: 'blind',
    palettes: [['#ffc9de', '#5f3dc4'], ['#c5f6fa', '#1864ab'], ['#fff3bf', '#e8590c'], ['#d3f9d8', '#2b8a3e']],
    parts: [{ k: 'box', c: [0, 0.045, 0], h: [0.035, 0.045, 0.035], m: 'print' }],
  },
  figbox: {
    cat: 'Packs & boxes', label: 'Figure box (UFO bridge)', note: 'The box you push across bars in a Japanese bridge machine. Turn it or stand it up so it falls between the bars.',
    fabric: 'card', friction: 0.45, density: 110, print: 'figure',
    palettes: [['#1c1c3a', '#ff6b6b'], ['#0b3d5c', '#ffd43b'], ['#3b0a45', '#63e6be']],
    parts: [{ k: 'box', c: [0, 0.07, 0], h: [0.05, 0.07, 0.105], m: 'card' }],
  },
  candybag: {
    cat: 'Lifestyle', label: 'Candy bag', note: 'A pillow bag of sweets: floppy, crinkly and wide. Pinch the middle.',
    fabric: 'foil', friction: 0.55, density: 330, print: 'candy',
    palettes: [['#ff6b6b', '#ffe066'], ['#845ef7', '#ff8cc6'], ['#20c997', '#ffffff']],
    parts: [{ k: 'ell', c: [0, 0.018, 0], r: [0.06, 0.018, 0.075], m: 'print' }, { k: 'box', c: [0, 0.006, 0.082], h: [0.05, 0.002, 0.01], m: 'print', vis: 1 }, { k: 'box', c: [0, 0.006, -0.082], h: [0.05, 0.002, 0.01], m: 'print', vis: 1 }],
  },
  bottle: {
    cat: 'Lifestyle', label: 'Water bottle', note: 'Hard, smooth and 21 cm tall. Only a grip across the barrel holds it.',
    fabric: 'plastic', friction: 0.32, density: 150, print: 'bottle',
    palettes: [['#74c0fc', '#1c7ed6'], ['#ffa8a8', '#e03131'], ['#b2f2bb', '#2f9e44'], ['#e5dbff', '#7048e8']],
    parts: [{ k: 'cyl', c: [0, 0.095, 0], r: 0.034, hh: 0.095, m: 'clear' }, { k: 'cyl', c: [0, 0.2, 0], r: 0.022, hh: 0.012, m: 'plastic2' }],
  },
});
// jumbo plush are just big plush: size J below. Category list for the UI:
export const CATEGORIES = ['Plush', 'Keychains', 'Balls & capsules', 'Packs & boxes', 'Lifestyle'];

export const PRIZE_KEYS = Object.keys(PRIZES);
export const SIZES = { S: 0.75, M: 1, L: 1.35, XL: 1.75, J: 2.6 };
