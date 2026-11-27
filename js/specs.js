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
    label: 'Bear', note: 'Neck and armpits give the prongs something to hook. The classic "grab here" target.',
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
    label: 'Bunny', note: 'Long ears are tempting but floppy and thin, so prongs slide off them. Go for the body.',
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
    label: 'Duck', note: 'A fat body and small head: a medium-difficulty neck grab.',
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
    label: 'Mochi blob', note: 'No neck, no limbs, round all over. A strong grip only helps if the prongs can reach underneath it.',
    fabric: 'plush', friction: 0.85, density: 85,
    palettes: [['#f7f3ea', '#f6a6b8'], ['#a8dadc', '#ffffff'], ['#ffd6a5', '#ff8fa3'], ['#cdb4db', '#ffffff']],
    parts: [
      E([0, 0.062, 0], [0.1, 0.062, 0.085]),
      eye(-0.03, 0.078, 0.078, 0.008), eye(0.03, 0.078, 0.078, 0.008),
      E([-0.05, 0.06, 0.068], [0.014, 0.008, 0.006], 'accent', { vis: 1 }), E([0.05, 0.06, 0.068], [0.014, 0.008, 0.006], 'accent', { vis: 1 }),
    ],
  },
  longcat: {
    label: 'Long cat', note: 'Long and low. Grab it near the middle or it pivots out of the claw.',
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
    label: 'Star cushion', note: 'Flat with stiff points. It lies low, so a shallow drop-depth limit makes it nearly impossible.',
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
    label: 'Gacha ball', note: 'Hard, smooth plastic with low friction. Only a perfectly centred, strong grip holds it.',
    fabric: 'plastic', friction: 0.22, density: 120,
    palettes: [['#ff4d6d', '#f8f9fa'], ['#4dabf7', '#f8f9fa'], ['#69db7c', '#f8f9fa'], ['#ffd43b', '#f8f9fa']],
    parts: [
      S([0, 0.062, 0], 0.062, 'plastic'),
    ],
    capsule: true,
  },
  box: {
    label: 'Boxed figure', note: 'Hard edges and flat faces. Grip it across the narrow side, square to the box.',
    fabric: 'card', friction: 0.55, density: 140,
    palettes: [['#2b2d42', '#ef233c'], ['#023047', '#ffb703'], ['#3a0ca3', '#4cc9f0']],
    parts: [B([0, 0.075, 0], [0.042, 0.075, 0.032], 'card')],
  },
};

export const PRIZE_KEYS = Object.keys(PRIZES);
export const SIZES = { S: 0.75, M: 1, L: 1.35, XL: 1.75 };
