// ClawTrainer physics core. No rendering here, so it also runs under Node for calibration.
// Claw prongs are dynamic bodies on revolute joints; the coil is a closing torque that scales
// with the square of coil voltage (solenoid force ~ current^2). Payout logic only ever changes
// that voltage: exactly the lever real boards have.
import { PRIZES, SIZES } from './specs.js';

// Cabinet formats (interior metres). Real references: mini cranes ~18-24" wide with a ~3" claw
// (often 4-player banks on two levels); standard 28-32" with a medium 3-prong; jumbo/mega
// cranes for 10-12 cm capsules, puffer balls and jumbo plush; Japanese UFO "bridge"
// (hashiwatashi) machines where a box rests on two parallel bars over a pit.
export const FORMATS = {
  standard: { label: 'Standard crane', W: 0.80, D: 0.66, TOP: 0.86, hole: 0.26 },
  mini: { label: 'Mini crane (stacked)', W: 0.50, D: 0.44, TOP: 0.38, hole: 0.15, floor: -1.0 }, // squat window, upper row of a 2-high stack
  jumbo: { label: 'Jumbo crane', W: 1.30, D: 1.10, TOP: 1.45, hole: 0.48 },
  giant: { label: 'Giant walk-in crane', W: 2.10, D: 1.80, TOP: 2.30, hole: 0.80 },
  human: { label: 'Human claw rig', W: 2.80, D: 2.40, TOP: 3.00, hole: 0.90 },
  ufo: { label: 'UFO catcher bridge', W: 0.80, D: 0.70, TOP: 0.90, bridge: { zc: -0.1, gap: 0.178, barR: 0.012, hx: 0.26, hz: 0.22 } },
};
export const CAB = { W: 0.80, D: 0.66, TOP: 0.86, FLOOR: 0, format: 'standard', bridge: null };
export const CHUTE = { x0: -0.40, x1: -0.14, z0: 0.07, z1: 0.33 };
// every opening in the floor: [CHUTE] normally; a bridge machine has the pit AND a corner chute
export const HOLES = [CHUTE];
const inHole = (x, z, R = 0) => HOLES.some(H => x + R > H.x0 - 0.01 && x - R < H.x1 + 0.01 && z + R > H.z0 - 0.01 && z - R < H.z1 + 0.01);
export const HOME = { x: -0.27, z: 0.20 };
export function applyFormat(name) {
  const f = FORMATS[name] || FORMATS.standard;
  Object.assign(CAB, { W: f.W, D: f.D, TOP: f.TOP, format: FORMATS[name] ? name : 'standard', bridge: f.bridge || null, floor: f.floor ?? -0.67 }); // floor: where the arcade floor is below the playfield
  if (f.bridge) { // the "chute" is the pit under the bars, in the middle of the playfield
    const b = f.bridge; Object.assign(CHUTE, { x0: -b.hx, x1: b.hx, z0: b.zc - b.hz, z1: b.zc + b.hz });
    // ...plus the ordinary corner chute at home, for the rare box that gets lifted clean off
    const c = 0.22; CAB.corner = { x0: -f.W / 2, x1: -f.W / 2 + c, z0: f.D / 2 - c, z1: f.D / 2 };
    Object.assign(HOME, { x: -f.W / 2 + c / 2, z: f.D / 2 - c / 2 });
    HOLES.length = 0; HOLES.push(CHUTE, CAB.corner);
  } else {
    CAB.corner = null; HOLES.length = 0; HOLES.push(CHUTE);
    Object.assign(CHUTE, { x0: -f.W / 2, x1: -f.W / 2 + f.hole, z0: f.D / 2 - f.hole, z1: f.D / 2 });
    Object.assign(HOME, { x: (CHUTE.x0 + CHUTE.x1) / 2, z: (CHUTE.z0 + CHUTE.z1) / 2 });
  }
  return CAB;
}
const G_STATIC = 1, G_PLUSH = 2, G_CLAW = 4, G_QUERY = 8, G_BED = 16;
const FUR = 0.016; // depth of the fur/foam bed the prong tips can dig into
const grp = (member, filter) => ((member & 0xffff) << 16) | (filter & 0xffff);
let HEAD_HALF = 0.03, HEAD_R = 0.034, PIVOT_R = 0.026, PIVOT_Y = -0.034, TROLLEY_Y = 0.9, ROPE_MIN = 0.04;
function clawScale(cs) { HEAD_HALF = 0.03 * cs; HEAD_R = 0.034 * cs; PIVOT_R = 0.026 * cs; PIVOT_Y = -0.034 * cs; ROPE_MIN = 0.04 * cs; TROLLEY_Y = CAB.TOP + 0.04 * cs; }
const V_REF = 48;

const v3 = (x = 0, y = 0, z = 0) => ({ x, y, z });
const sub = (a, b) => v3(a.x - b.x, a.y - b.y, a.z - b.z);
const len = (a) => Math.hypot(a.x, a.y, a.z);
function quatFromTo(u) { // rotation taking +Y to unit vector u
  const d = u.y;
  if (d > 0.99999) return { x: 0, y: 0, z: 0, w: 1 };
  if (d < -0.99999) return { x: 1, y: 0, z: 0, w: 0 };
  const ax = { x: u.z, y: 0, z: -u.x }; // Y x u
  const s = Math.sqrt((1 + d) * 2);
  return { x: ax.x / s, y: ax.y / s, z: ax.z / s, w: s / 2 };
}
function quatAxisAngle(a, th) { const s = Math.sin(th / 2); return { x: a.x * s, y: a.y * s, z: a.z * s, w: Math.cos(th / 2) }; }

export function capsuleDesc(R, a, b, r) {
  const A = v3(...a), Bp = v3(...b), d = sub(Bp, A), L = len(d);
  const u = L > 1e-6 ? v3(d.x / L, d.y / L, d.z / L) : v3(0, 1, 0);
  return R.ColliderDesc.capsule(Math.max(L / 2, 1e-4), r)
    .setTranslation((A.x + Bp.x) / 2, (A.y + Bp.y) / 2, (A.z + Bp.z) / 2)
    .setRotation(quatFromTo(u));
}
function quatFromBasis(x, y, z) { // columns = local axes in world
  const m00 = x.x, m11 = y.y, m22 = z.z, tr = m00 + m11 + m22;
  let qw, qx, qy, qz;
  if (tr > 0) { const S = Math.sqrt(tr + 1) * 2; qw = 0.25 * S; qx = (y.z - z.y) / S; qy = (z.x - x.z) / S; qz = (x.y - y.x) / S; }
  else if (m00 > m11 && m00 > m22) { const S = Math.sqrt(1 + m00 - m11 - m22) * 2; qw = (y.z - z.y) / S; qx = 0.25 * S; qy = (y.x + x.y) / S; qz = (z.x + x.z) / S; }
  else if (m11 > m22) { const S = Math.sqrt(1 + m11 - m00 - m22) * 2; qw = (z.x - x.z) / S; qx = (y.x + x.y) / S; qy = 0.25 * S; qz = (z.y + y.z) / S; }
  else { const S = Math.sqrt(1 + m22 - m00 - m11) * 2; qw = (x.y - y.x) / S; qx = (z.x + x.z) / S; qy = (z.y + y.z) / S; qz = 0.25 * S; }
  return { x: qx, y: qy, z: qz, w: qw };
}
// a flat pad from a to b, `w` wide along tangent t, `th` thick
export function padDesc(R, a, b, w, th, t) {
  const d = v3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = len(d);
  const u = v3(d.x / L, d.y / L, d.z / L);
  const n = v3(t.y * u.z - t.z * u.y, t.z * u.x - t.x * u.z, t.x * u.y - t.y * u.x);
  return R.ColliderDesc.roundCuboid(w / 2 - 0.0015, L / 2, th / 2, 0.0015)
    .setTranslation((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2)
    .setRotation(quatFromBasis(t, u, n));
}
function ellipsoidDesc(R, c, r) {
  const pts = [], n = 7;
  for (let i = 0; i <= n; i++) {
    const th = (i / n) * Math.PI;
    const m = i === 0 || i === n ? 1 : 10;
    for (let j = 0; j < m; j++) {
      const ph = (j / m) * Math.PI * 2;
      pts.push(c[0] + r[0] * Math.sin(th) * Math.cos(ph), c[1] + r[1] * Math.cos(th), c[2] + r[2] * Math.sin(th) * Math.sin(ph));
    }
  }
  return R.ColliderDesc.convexHull(new Float32Array(pts));
}

export class Sim {
  constructor(R) {
    this.R = R;
    this.world = null;
    this.events = [];
    this.dt = 1 / 240;
  }

  // ---------- build ----------
  build(m, { settle = true } = {}) {
    const R = this.R;
    if (this.world) this.world.free();
    this.m = m;
    applyFormat(m.format || 'standard');
    clawScale(m.clawScale ?? 1);
    this.world = new R.World(v3(0, -9.81, 0));
    this.world.timestep = this.dt;
    this.world.numSolverIterations = m.iters ?? 8;
    // softer contacts let prongs sink into plush a little, like fabric does
    this.world.integrationParameters.contact_natural_frequency = m.softness ?? 30;
    this.plush = [];
    this._buildCabinet();
    this._buildClaw();
    this._spawnPrizes(settle);
    this.phase = 'idle';
    this.t = 0;
    this.gv = { x: 0, z: 0 };
    this.volt = 0;
    this.input = { x: 0, z: 0, drop: false, hold: false };
    this.play = null;
  }

  _static(desc) { desc.setCollisionGroups(grp(G_STATIC, G_PLUSH | G_CLAW | G_QUERY)).setFriction(0.5); return this.world.createCollider(desc, this.ground); }

  _buildCabinet() {
    const R = this.R, { W, D, TOP } = CAB, m = this.m;
    this.ground = this.world.createRigidBody(R.RigidBodyDesc.fixed());
    const box = (cx, cy, cz, hx, hy, hz) => { if (hx > 1e-4 && hy > 1e-4 && hz > 1e-4) this._static(R.ColliderDesc.cuboid(hx, hy, hz).setTranslation(cx, cy, cz)); };
    const T = 0.02;
    // fur bed: prizes rest on its surface (y = 0); prong tips can sink FUR into it before
    // hitting the firm base, which is what lets a claw scoop under a lying prize
    const bed = (x0, x1, z0, z1) => {
      if (x1 - x0 < 1e-3 || z1 - z0 < 1e-3) return;
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, hx = (x1 - x0) / 2, hz = (z1 - z0) / 2;
      this.world.createCollider(R.ColliderDesc.cuboid(hx, T, hz).setTranslation(cx, -T, cz).setFriction(0.9)
        .setCollisionGroups(grp(G_BED, G_PLUSH | G_QUERY)), this.ground);
      this.world.createCollider(R.ColliderDesc.cuboid(hx, T, hz).setTranslation(cx, -T - FUR, cz).setFriction(0.35)
        .setCollisionGroups(grp(G_STATIC, G_CLAW)), this.ground);
    };
    // floor = cabinet rectangle minus the holes (corner chute, and the pit under a bridge):
    // cut into a grid at every hole edge and keep the cells that aren't a hole
    const xs = [...new Set([-W / 2, W / 2, ...HOLES.flatMap(h => [h.x0, h.x1])])].filter(x => x >= -W / 2 && x <= W / 2).sort((a, b) => a - b);
    const zs = [...new Set([-D / 2, D / 2, ...HOLES.flatMap(h => [h.z0, h.z1])])].filter(z => z >= -D / 2 && z <= D / 2).sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < zs.length; j++) {
      const cx = (xs[i] + xs[i + 1]) / 2, cz = (zs[j] + zs[j + 1]) / 2;
      if (!HOLES.some(h => cx > h.x0 && cx < h.x1 && cz > h.z0 && cz < h.z1)) bed(xs[i], xs[i + 1], zs[j], zs[j + 1]);
    }
    // glass walls (thick: nothing can sink through or get stuck inside), tall enough for the format
    const WT = 0.1, hy = (TOP + 0.6) / 2, cy = TOP + 0.15 - hy;
    box(-W / 2 - WT, cy, 0, WT, hy, D / 2 + 2 * WT);
    box(W / 2 + WT, cy, 0, WT, hy, D / 2 + 2 * WT);
    box(0, cy, -D / 2 - WT, W / 2 + 2 * WT, hy, WT);
    box(0, cy, D / 2 + WT, W / 2 + 2 * WT, hy, WT);
    const t = 0.004;
    for (const H of HOLES) {
    const lip = H === CHUTE && CAB.bridge ? 0 : Math.max(0.01, m.chuteLip);
    // hole walls: an acrylic lip above the floor on open sides, and a shaft below
    const sides = [ // [cx, cz, hx, hz, open?]
      [H.x0 - t, (H.z0 + H.z1) / 2, t, (H.z1 - H.z0) / 2, H.x0 > -W / 2 + 1e-3],
      [H.x1 + t, (H.z0 + H.z1) / 2, t, (H.z1 - H.z0) / 2, H.x1 < W / 2 - 1e-3],
      [(H.x0 + H.x1) / 2, H.z0 - t, (H.x1 - H.x0) / 2 + t, t, H.z0 > -D / 2 + 1e-3],
      [(H.x0 + H.x1) / 2, H.z1 + t, (H.x1 - H.x0) / 2 + t, t, H.z1 < D / 2 - 1e-3],
    ];
    for (const [cx, cz, hx, hz, open] of sides) {
      if (!open) continue;
      if (lip > 0) box(cx, lip / 2, cz, hx, lip / 2, hz);
      box(cx, -0.25, cz, hx, 0.23, hz);
    }
    box((H.x0 + H.x1) / 2, -0.5, (H.z0 + H.z1) / 2, (H.x1 - H.x0) / 2 + 0.05, 0.01, (H.z1 - H.z0) / 2 + 0.05);
    }
    // UFO bridge: two parallel bars across the pit, tops flush with the platform
    if (CAB.bridge) {
      const b = CAB.bridge, rot = quatAxisAngle(v3(0, 0, 1), Math.PI / 2);
      for (const sz of [-1, 1]) this._static(R.ColliderDesc.capsule(b.hx, b.barR).setTranslation(0, -b.barR, b.zc + sz * b.gap / 2).setRotation(rot)).setFriction(0.35);
    }
    // optional display shelf at the back (prizes on it are mostly for show)
    if (m.shelf) box(0.05 * W / 0.8, 0.16 * TOP / 0.86, -D / 2 + 0.06, 0.28 * W / 0.8, 0.006, 0.06);
  }

  _buildClaw() {
    const R = this.R, m = this.m, w = this.world;
    // Kinematic trolley on the gantry; the claw head hangs below it on a "string":
    // a prismatic joint whose max extension is the paid-out string length. One-sided like a
    // real string, so the claw can be pushed up (slack) but never fall below the string.
    this.gpos = { x: HOME.x, y: TROLLEY_Y, z: HOME.z };
    this.rope = ROPE_MIN;
    this.trolley = w.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(this.gpos.x, TROLLEY_Y, this.gpos.z));
    this.head = w.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(this.gpos.x, TROLLEY_Y - ROPE_MIN, this.gpos.z).setLinearDamping(1.5).setAngularDamping(5));
    w.createCollider(R.ColliderDesc.cylinder(HEAD_HALF, HEAD_R).setDensity(m.headMass / (Math.PI * HEAD_R ** 2 * 2 * HEAD_HALF)).setCollisionGroups(grp(G_CLAW, G_STATIC | G_PLUSH)).setFriction(0.5), this.head);
    const sj = R.JointData.prismatic(v3(0, 0, 0), v3(0, 0, 0), v3(0, -1, 0));
    sj.limitsEnabled = true; sj.limits = [ROPE_MIN - 0.02, ROPE_MIN];
    this.string = w.createImpulseJoint(sj, this.trolley, this.head, true);
    this.string.setLimits(-0.05, ROPE_MIN);
    const N = m.prongs, L = m.prongLen;
    this.prongs = [];
    const off = (N === 2 ? 0 : Math.PI / 2) + (m.prongYaw ?? 0);
    // prong profile in (rho = outward, y) about the pivot, closed pose
    const prof = m.clawStyle === 'wire' // mini cranes: three thin wire fingers, long for the head, tips hooked in
      ? [[0, 0], [0.03 * L, -0.08 * L], [0.004 * L, -0.158 * L], [-0.024 * L, -0.148 * L]]
      : N === 2
      ? [[0, 0], [0.036 * L, -0.07 * L], [0.006 * L, -0.142 * L], [-0.016 * L, -0.142 * L]]
      : [[0, 0], [0.032 * L, -0.074 * L], [-0.006 * L, -0.134 * L], [-0.02 * L, -0.124 * L]];
    const h0 = this.head.translation();
    for (let i = 0; i < N; i++) {
      const ph = off + (i / N) * Math.PI * 2;
      const rho = v3(Math.cos(ph), 0, Math.sin(ph));
      const axis = v3(-Math.sin(ph), 0, Math.cos(ph));
      const pivot = v3(PIVOT_R * rho.x, PIVOT_Y, PIVOT_R * rho.z);
      const body = w.createRigidBody(R.RigidBodyDesc.dynamic()
        .setTranslation(h0.x + pivot.x, h0.y + pivot.y, h0.z + pivot.z)
        .setAngularDamping(m.prongDamp ?? 3).setLinearDamping(0.5).setCcdEnabled(m.prongCcd ?? true));
      const P = prof.map(([r, y]) => [r * rho.x, y, r * rho.z]);
      const rad = (N === 2 ? 0.0055 : 0.0048) * (m.clawScale ?? 1) * (m.clawStyle === 'wire' ? 0.6 : 1);
      const cg = grp(G_CLAW, G_STATIC | G_PLUSH);
      const fin = (d) => w.createCollider(d.setDensity(m.prongDensity ?? 2600).setFriction(m.prongGrip ?? 1.2).setFrictionCombineRule(R.CoefficientCombineRule.Min).setCollisionGroups(cg), body);
      const cols = [];
      const mk = (a, b) => cols.push(fin(capsuleDesc(R, a, b, rad)));
      mk(P[0], P[1]);
      if (m.tips === 'pad') { // flat rubber-tipped fingers
        cols.push(fin(padDesc(R, P[1], P[2], (N === 2 ? 0.026 : 0.016) * L, 0.006, axis)));
        cols.push(fin(padDesc(R, P[2], P[3], (N === 2 ? 0.026 : 0.016) * L, 0.006, axis)));
      } else { mk(P[1], P[2]); mk(P[2], P[3]); } // round wire
      if (N === 2) { // wide fork foot on two-prong claws
        const tp = P[2], s = 0.024 * L;
        if (m.tips !== 'pad') mk([tp[0] - axis.x * s, tp[1], tp[2] - axis.z * s], [tp[0] + axis.x * s, tp[1], tp[2] + axis.z * s]);
      }
      // closed limit: the angle at which the tips just meet on the centre line (they don't cross)
      const [tr, ty] = prof[2];
      let close = 0;
      for (let th = 0.3; th >= -0.6; th -= 0.002) { if (PIVOT_R + tr * Math.cos(th) - ty * Math.sin(th) <= 0.005) { close = th; break; } }
      const joint = w.createImpulseJoint(R.JointData.revolute(pivot, v3(0, 0, 0), axis), this.head, body, true);
      this.restAngle = Math.min(m.openAngle, 0.35);
      joint.setLimits(close, this.restAngle);
      this.prongs.push({ body, joint, axis, pivot, ph, prof: P, rad, cols, close });
    }
    this._setProngAngle(this.restAngle);
    this._openFull = false;
  }

  teleportGantry(x, z) { // test/debug helper
    this.gpos.x = x; this.gpos.z = z;
    this.trolley.setTranslation(v3(x, TROLLEY_Y, z), true);
    const h = this.head.translation();
    this.head.setTranslation(v3(x, h.y, z), true);
    this._setProngAngle(this.restAngle);
  }

  headPos() { return this.head.translation(); }
  depth() { return TROLLEY_Y - this.head.translation().y; }

  _setProngAngle(th) {
    const h = this.head.translation();
    for (const p of this.prongs) {
      p.body.setRotation(quatAxisAngle(p.axis, th), true);
      p.body.setTranslation(v3(h.x + p.pivot.x, h.y + p.pivot.y, h.z + p.pivot.z), true);
      p.body.setLinvel(v3(), true); p.body.setAngvel(v3(), true);
    }
  }

  tipWorld(p, k = 2) {
    const t = p.body.translation(), q = p.body.rotation(), v = p.prof[k];
    return rotv(q, v3(v[0], v[1], v[2]), t);
  }

  prongAngle(p) {
    const q = p.body.rotation();
    return 2 * Math.atan2(q.x * p.axis.x + q.y * p.axis.y + q.z * p.axis.z, q.w);
  }

  _makePrize(type, s, pos, rot, palette) {
    const R = this.R, spec = PRIZES[type], m = this.m;
    const body = this.world.createRigidBody(R.RigidBodyDesc.dynamic()
      .setTranslation(pos.x, pos.y, pos.z).setRotation(rot)
      .setLinearDamping(spec.drag ?? 0.3).setAngularDamping(spec.spinDrag ?? 2.0).setCcdEnabled(s < 0.9)); // inflatables: air drag matters
    let fr = spec.friction * (spec.fabric === 'plush' ? m.fabricGrip : 1);
    const g = grp(G_PLUSH, G_STATIC | G_BED | G_PLUSH | G_CLAW | G_QUERY);
    for (const p of spec.parts) {
      if (p.vis) continue;
      let d;
      if (p.k === 'ell') d = ellipsoidDesc(R, p.c.map(v => v * s), p.r.map(v => v * s));
      else if (p.k === 'sph') d = R.ColliderDesc.ball(p.r * s).setTranslation(p.c[0] * s, p.c[1] * s, p.c[2] * s);
      else if (p.k === 'cap') d = capsuleDesc(R, p.a.map(v => v * s), p.b.map(v => v * s), p.r * s);
      else if (p.k === 'box') { const rr = Math.min(0.003, ...p.h.map(v => v * s * 0.45)); d = R.ColliderDesc.roundCuboid(p.h[0] * s - rr, p.h[1] * s - rr, p.h[2] * s - rr, rr).setTranslation(p.c[0] * s, p.c[1] * s, p.c[2] * s); }
      else if (p.k === 'cyl') d = R.ColliderDesc.roundCylinder(p.hh * s - 0.002, p.r * s - 0.002, 0.002).setTranslation(p.c[0] * s, p.c[1] * s, p.c[2] * s);
      else if (p.k === 'ring') { // torus as a loop of thin capsules — hookable
        const n = 8, Rr = p.R * s, rr = Math.max(0.0018, p.r * s);
        for (let i = 0; i < n; i++) {
          const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
          const pt = (a) => p.n === 'y' ? [p.c[0] * s + Rr * Math.cos(a), p.c[1] * s, p.c[2] * s + Rr * Math.sin(a)] : [p.c[0] * s + Rr * Math.cos(a), p.c[1] * s + Rr * Math.sin(a), p.c[2] * s];
          const dd = capsuleDesc(R, pt(a0), pt(a1), rr);
          dd.setDensity(7800).setFriction(0.4).setRestitution(0.1).setCollisionGroups(g);
          this.world.createCollider(dd, body);
        }
        continue;
      }
      if (!d) continue;
      d.setDensity(spec.fabric === "plush" && s > 1 ? spec.density * s ** -0.9 : spec.density).setFriction(fr).setRestitution(spec.restitution ?? (spec.fabric === 'plastic' ? 0.25 : 0.02)).setCollisionGroups(g);
      this.world.createCollider(d, body);
    }
    const cols = [];
    for (let i = 0; i < body.numColliders(); i++) cols.push(body.collider(i));
    const pz = { id: this.plush.length + 1, type, s, body, palette, alive: true, cols, mu: fr };
    this.plush.push(pz);
    return pz;
  }

  // the stock level this machine is filled to (a fill fraction if set, else a fixed count)
  targetCount() { const pr = this.m.prize; return pr.fill != null ? fillCount(this.m) : pr.count; }

  _spawnPrizes(settle) {
    const m = this.m, pr = m.prize;
    const types = pr.types.length ? pr.types : ['bear'];
    const s = SIZES[pr.size] || 1;
    const count = Math.min(80, Math.round(this.targetCount() * (pr.packing === 'tight' ? 1.35 : 1)));
    const { W, D } = CAB;
    const placed = [];
    if (CAB.bridge) { // one box across the bars, long side spanning the gap
      const type = types[0], spec = PRIZES[type];
      const yaw = (Math.random() - 0.5) * 0.15, rot = quatAxisAngle(v3(0, 1, 0), yaw);
      this._makePrize(type, s, v3((Math.random() - 0.5) * 0.04, 0.002, CAB.bridge.zc), rot, spec.palettes[Math.floor(Math.random() * spec.palettes.length)]);
      if (settle) for (let k = 0; k < 360; k++) this.world.step();
      return;
    }
    for (let i = 0; i < count; i++) {
      const type = types[i % types.length];
      const spec = PRIZES[type];
      const yaw = Math.random() * Math.PI * 2;
      let rot = quatAxisAngle(v3(0, 1, 0), yaw);
      if (Math.random() < 0.45 && !spec.capsule) { // some lie on their backs/sides
        const tip = quatAxisAngle(v3(Math.cos(yaw), 0, Math.sin(yaw)), (Math.random() < 0.5 ? 1 : -1) * Math.PI / 2);
        rot = qmul(tip, rot);
      }
      // bounding sphere of the prize (local), so it spawns fully inside the glass
      const { c0, R } = boundSphere(spec, s);
      const cw = rotv(rot, c0, v3());
      let best = null;
      for (let tries = 0; tries < 40; tries++) {
        const x = (Math.random() - 0.5) * (W - 2 * R - 0.01), z = (Math.random() - 0.5) * (D - 2 * R - 0.01);
        if (inHole(x, z, R)) continue; // keep off the chute / pit
        let yc = R + 0.004;
        for (const q of placed) { const d = Math.hypot(x - q.x, z - q.z); if (d < R + q.R) yc = Math.max(yc, q.yc + Math.sqrt((R + q.R) ** 2 - d * d) + 0.004); }
        if (!best || yc < best.yc) best = { x, z, yc };
        if (yc < R + 0.01) break;
      }
      if (!best) { // very large prize: right-hand side, on top of whatever is there
        const x = Math.max(0, W / 2 - R - 0.006), z = 0;
        let yc = R + 0.004; for (const q of placed) { const d = Math.hypot(x - q.x, z - q.z); if (d < R + q.R) yc = Math.max(yc, q.yc + Math.sqrt((R + q.R) ** 2 - d * d) + 0.004); }
        best = { x, z, yc };
      }
      placed.push({ ...best, R });
      const pal = spec.palettes[Math.floor(Math.random() * spec.palettes.length)];
      this._makePrize(type, s, v3(best.x - cw.x, best.yc - cw.y, best.z - cw.z), rot, pal);
    }
    if (!settle) return;
    const tight = pr.packing === 'tight';
    this.world.gravity = v3(0, tight ? -40 : -9.81, 0);
    this._settle(900);
    this.world.gravity = v3(0, -9.81, 0);
    this._settle(300);
    // anything that rolled into the chute during settling is put back on top
    for (const p of this.plush) {
      const t = p.body.translation();
      if (t.y < 0.0 || t.y > 0.42 * CAB.TOP / 0.86 + 0.1 || inHole(t.x, t.z)) {
        p.body.setTranslation(v3(CAB.W * (0.06 + Math.random() * 0.3), 0.37 * CAB.TOP / 0.86, CAB.D * (-0.22 + Math.random() * 0.3)), true);
        p.body.setLinvel(v3(), true);
      }
    }
    this._settle(240);
    for (let round = 0; round < 3; round++) {
      const bad = this.plush.filter(p => this._wallPen(p) < -0.002);
      if (!bad.length) break;
      for (const p of bad) {
        p.body.setTranslation(v3(CAB.W * (0.08 + Math.random() * 0.3), CAB.TOP * 0.5, CAB.D * (Math.random() - 0.5) * 0.4), true);
        p.body.setLinvel(v3(), true); p.body.setAngvel(v3(), true);
      }
      this._settle(360);
    }
    if (tight) for (const p of this.plush) p.body.sleep();
  }

  // step until the pile is still (or the step budget runs out)
  // let the stock fall into place before play: coarser steps (it's only setup), stop once still
  _settle(maxSteps) {
    const w = this.world, dt0 = w.timestep, it0 = w.numSolverIterations;
    w.timestep = dt0 * 2; w.numSolverIterations = Math.min(it0, 6);
    let k = 0;
    for (; k < maxSteps / 2; k++) {
      w.step();
      if (k > 45 && k % 15 === 0) {
        let vmax = 0;
        for (const p of this.plush) { if (!p.alive || p.body.isSleeping()) continue; const v = p.body.linvel(); vmax = Math.max(vmax, Math.abs(v.x) + Math.abs(v.y) + Math.abs(v.z)); }
        if (vmax < 0.02) break;
      }
    }
    w.timestep = dt0; w.numSolverIterations = it0;
    for (let j = 0; j < 30; j++) w.step(); // a few fine steps so contacts match the play timestep
    return k * 2;
  }

  // deepest penetration of a prize into the cabinet's fixed geometry (negative = inside)
  _wallPen(p) {
    let worst = 0;
    for (const c of p.cols) this.world.contactPairsWith(c, (o) => {
      if (o.parent()?.handle !== this.ground.handle) return;
      this.world.contactPair(c, o, (m) => { for (let j = 0; j < m.numContacts(); j++) worst = Math.min(worst, m.contactDist(j)); });
    });
    return worst;
  }

  // ---------- play control ----------
  coin(play) { // play = { strong, vMul } decided by the payout engine
    if (this.phase !== 'idle') return false;
    this.play = { ...play, startY: new Map(), lifted: new Set(), won: [], t0: 0, maxLift: 0 };
    if (this.m.human) { this.holdT = 0; this.form = 0.85 + Math.random() * 0.3; this.tired = Math.min(1, (this.tired || 0) + 0.25); } // some grabs you're on form, some you're not
    for (const p of this.plush) if (p.alive) this.play.startY.set(p.id, p.body.translation().y);
    this.phase = this.m.controls === 'oneshot' ? 'shotX' : 'aim';
    this.t = 0;
    this.timeLeft = this.m.timer;
    this._emit('phase', this.phase);
    return true;
  }

  _emit(type, data) { this.events.push({ type, data }); }

  voltages() {
    const m = this.m, p = this.play || {};
    if (p.strong) return { pick: m.strongV, carry: m.strongV };
    const k = p.vMul ?? 1;
    return { pick: Math.min(V_REF, m.pickupV * k), carry: Math.min(V_REF, m.carryV * k) };
  }

  _coilTorque(V) { return this.m.torque48 * (V / V_REF) ** 2 * (this.m.human ? this.humanGrip ?? 1 : 1); }

  _moveGantry(tvx, tvz, dt) {
    const a = this.m.gantryAccel;
    const ax = Math.max(-a * dt, Math.min(a * dt, tvx - this.gv.x));
    const az = Math.max(-a * dt, Math.min(a * dt, tvz - this.gv.z));
    this.gv.x += ax; this.gv.z += az;
    const mg = 0.03 + 0.04 * (this.m.clawScale ?? 1);
    const lim = { x0: -CAB.W / 2 + mg, x1: CAB.W / 2 - mg, z0: -CAB.D / 2 + mg, z1: CAB.D / 2 - mg };
    this.gpos.x = Math.max(lim.x0, Math.min(lim.x1, this.gpos.x + this.gv.x * dt));
    this.gpos.z = Math.max(lim.z0, Math.min(lim.z1, this.gpos.z + this.gv.z * dt));
    if (this.gpos.x === lim.x0 || this.gpos.x === lim.x1) this.gv.x = 0;
    if (this.gpos.z === lim.z0 || this.gpos.z === lim.z1) this.gv.z = 0;
  }

  step(frameDt) {
    const n = Math.min(12, Math.max(1, Math.round(frameDt / this.dt)));
    for (let i = 0; i < n; i++) this._substep(this.dt);
  }

  _substep(dt) {
    const m = this.m, inp = this.input;
    this.t += dt;
    if (m.human) { // a person's grip, not a coil: it tires while held (and a little across back-to-back plays)
      if (this.phase === 'close' || this.phase === 'rise' || this.phase === 'carry') this.holdT = (this.holdT || 0) + dt;
      else if (this.phase === 'idle') this.tired = Math.max(0, (this.tired || 0) - dt / 40);
      this.humanGrip = (this.form ?? 1) * (1 - 0.35 * (this.tired || 0)) * Math.max(0.12, Math.exp(-(this.holdT || 0) / (m.endurance || 5)));
    }
    let coil = 0; // volts; 0 = open spring
    const V = this.voltages();
    switch (this.phase) {
      case 'idle': this._moveGantry(0, 0, dt); break;
      case 'aim': {
        this.timeLeft -= dt;
        this._moveGantry(inp.x * m.gantrySpeed, inp.z * m.gantrySpeed, dt);
        if (inp.drop || this.timeLeft <= 0) { inp.drop = false; this._go('drop'); }
        break;
      }
      case 'shotX': case 'shotZ': { // old two-button cranes: each axis once, one direction only
        this.timeLeft -= dt;
        const mv = inp.hold ? m.gantrySpeed : 0;
        if (this.phase === 'shotX') this._moveGantry(mv, 0, dt); else this._moveGantry(0, -mv, dt);
        if (inp.hold) this.shotStarted = true;
        if ((this.shotStarted && !inp.hold) || this.timeLeft <= 0) {
          this.shotStarted = false;
          if (this.phase === 'shotX' && this.timeLeft > 0) { this.phase = 'shotZ'; this._emit('phase', 'shotZ'); }
          else this._go('drop');
        }
        break;
      }
      case 'drop': {
        this._moveGantry(0, 0, dt);
        this.rope = Math.min(m.dropLimit, this.rope + 0.24 * dt);
        // slack string = the claw is resting on something (head, or prong tips)
        const slack = this.rope - this.depth();
        // must stay slack and stopped: prongs slamming their open stop can bounce the head
        this.slackT = slack > 0.008 * (m.clawScale ?? 1) && this.head.linvel().y > -0.04 ? (this.slackT || 0) + dt : 0;
        if (this.t > 0.2 && this.slackT > 0.08) { this.slackT = 0; this.rope = this.depth() + 0.004; this._go('close'); }
        else if (this.rope >= m.dropLimit && this.t > 0.3) this._go('close');
        break;
      }
      case 'close': coil = V.pick; if (this.t >= m.closeTime) { this.sinceRise = 0; this._go('rise'); } break;
      case 'rise': {
        this.sinceRise += dt;
        coil = this.sinceRise < m.holdTime ? V.pick : V.carry;
        this.rope = Math.max(ROPE_MIN, Math.min(this.rope, this.depth() + 0.01) - 0.2 * dt);
        if (this.rope <= ROPE_MIN && this.depth() < ROPE_MIN + 0.01) this._go('carry');
        break;
      }
      case 'carry': {
        this.sinceRise += dt;
        coil = this.sinceRise < m.holdTime ? V.pick : V.carry;
        const dx = HOME.x - this.gpos.x, dz = HOME.z - this.gpos.z, d = Math.hypot(dx, dz);
        const sp = m.gantrySpeed * 1.2;
        const stopDist = (this.gv.x ** 2 + this.gv.z ** 2) / (2 * m.gantryAccel) + 0.002;
        const tv = d > stopDist ? sp : 0;
        this._moveGantry(d > 1e-4 ? dx / d * tv : 0, d > 1e-4 ? dz / d * tv : 0, dt);
        if (d < 0.006 && Math.hypot(this.gv.x, this.gv.z) < 0.02) { this.gpos.x = HOME.x; this.gpos.z = HOME.z; this.gv = { x: 0, z: 0 }; this._go('release'); }
        break;
      }
      case 'release': if (this.t > 1.0) this._go('settle'); break;
      case 'settle': if (this.t > 1.2) this._finish(); break;
    }
    this.volt = coil;
    // coil torque (closing) or return spring (opening)
    // prongs hang mostly closed at rest; they only open fully to drop and to release
    const wantFull = this.phase === 'drop' || this.phase === 'release' || this.phase === 'settle';
    if (wantFull !== this._openFull) { this._openFull = wantFull; for (const p of this.prongs) p.joint.setLimits(p.close, wantFull ? m.openAngle : Math.max(this.restAngle, Math.min(m.openAngle, this.prongAngle(p)))); }
    if (!wantFull && coil > 0) for (const p of this.prongs) p.joint.setLimits(p.close, m.openAngle); // closed by the coil: limit irrelevant
    // the opening spring scales with prong weight x lever (bigger claws need stronger springs)
    const cs = m.clawScale ?? 1, spring = m.springTorque * cs * cs * (m.prongLen / 1.45) ** 2;
    const T = coil > 0 ? -this._coilTorque(coil) : spring;
    // prongs share one plunger/linkage: pry one open and the others follow
    let mean = 0, wmean = 0;
    const ang = this.prongs.map(p => this.prongAngle(p));
    const av = this.prongs.map(p => { const w = p.body.angvel(); return w.x * p.axis.x + w.y * p.axis.y + w.z * p.axis.z; });
    for (let i = 0; i < ang.length; i++) { mean += ang[i]; wmean += av[i]; }
    mean /= ang.length; wmean /= ang.length;
    // a rigid linkage can route at most the whole coil's torque onto one blocked prong
    const kc = m.linkStiff ?? 3, cc = 0.02, cap = Math.abs(T) * (this.prongs.length - 1);
    this.prongs.forEach((p, i) => {
      const link = Math.max(-cap, Math.min(cap, -kc * (ang[i] - mean) - cc * (av[i] - wmean)));
      const Ti = T + link;
      p.body.applyTorqueImpulse(v3(p.axis.x * Ti * dt, p.axis.y * Ti * dt, p.axis.z * Ti * dt), true);
    });
    this._grip(coil, dt);
    this.trolley.setNextKinematicTranslation(v3(this.gpos.x, TROLLEY_Y, this.gpos.z));
    this.string.setLimits(-0.05, this.rope);
    this.world.step();
    this._track();
  }

  // Where (and how hard) each prong is pressing on plush p. "Pressing" = the solver applied a
  // normal impulse between them last step. (Rapier reports contact distance for rounded shapes
  // from the capsule's core, so a distance threshold is unreliable; the impulse is not.)
  _pressing(p) {
    const out = [];
    this.prongs.forEach((pr, i) => {
      let n = 0, imp = 0, x = 0, y = 0, z = 0;
      for (const c of pr.cols) for (const pc of p.cols) {
        this.world.contactPair(c, pc, (man) => {
          let mi = 0;
          for (let j = 0; j < man.numContacts(); j++) mi += Math.max(0, man.contactImpulse(j));
          if (mi <= 1e-7) return;
          imp += mi;
          for (let j = 0; j < man.numSolverContacts(); j++) {
            const pt = man.solverContactPoint(j); if (!pt) continue;
            x += pt.x; y += pt.y; z += pt.z; n++;
          }
        });
      }
      if (n && imp > 1e-7) out.push({ i, pr, pt: v3(x / n, y / n, z / n), imp });
    });
    return out;
  }

  // A real grab: at least two prongs in contact with the plush AND its centre of mass inside the
  // ring of prong tips (below the head). Prongs closing on air beside a toy, or brushing it from
  // one side, fail this — so they can't lift it.
  _pinch(p) {
    const press = this._pressing(p);
    if (press.length < 2) return { ok: false, press };
    const h = this.head.translation(), c = p.body.worldCom();
    if (c.y > h.y) return { ok: false, press };
    let ring = 0;
    // the ring the prongs enclose: each prong's widest point (tips, or elbows once tips curl under)
    for (const pr of this.prongs) { let r = 0; for (let k = 0; k < pr.prof.length; k++) { const t = this.tipWorld(pr, k); r = Math.max(r, Math.hypot(t.x - h.x, t.z - h.z)); } ring += r; }
    ring /= this.prongs.length;
    const dc = Math.hypot(c.x - h.x, c.z - h.z);
    if (dc < Math.max(0.02, 0.8 * ring)) return { ok: true, press, ring, dc };
    // or: prongs pressing from opposite sides of its centre of mass (> ~85 degrees apart)
    const P = press.map(q => [q.pt.x - c.x, q.pt.z - c.z]);
    for (let a = 0; a < P.length; a++) for (let b = a + 1; b < P.length; b++) {
      const la = Math.hypot(...P[a]), lb = Math.hypot(...P[b]);
      if (la < 1e-4 || lb < 1e-4 || (P[a][0] * P[b][0] + P[a][1] * P[b][1]) / (la * lb) < 0.08) return { ok: true, press, ring, dc };
    }
    return { ok: false, press, ring, dc };
  }

  // Fabric grip. Rigid bodies can't sink into fabric, so on top of the engine's own friction we
  // add the extra hold that squeezed plush gives. It is plain Coulomb friction, evaluated every
  // physics step: it exists only while prongs physically pinch the plush (from opposite sides of
  // its centre of mass), and it is capped at mu * squeeze (coil torque / lever, per pinching
  // prong). Need more than that (weight + claw acceleration) and it slides. The reaction goes
  // back onto the pinching prongs, so a weak coil gets pried open. No pinch, no hold.
  _grip(coil, dt) {
    const active = coil > 0 && ['rise', 'carry'].includes(this.phase);
    if (!active) { this.grip = null; this.gripInfo = null; return; }
    const g = this.grip || (this.grip = { p: null, lost: 0, wasHolding: false });
    if (g.p && !g.p.alive) { g.p = null; g.wasHolding = false; }
    let pin = null;
    if (g.p && g.p.alive) pin = this._pinch(g.p);
    if (!pin || !pin.ok) {
      if (g.p) g.lost += dt;
      g.scan = (g.scan || 0) + 1;
      if ((!g.p || g.lost > 0.3) && g.scan % 4 === 0) { // look for whatever the prongs are pinching now
        const h = this.head.translation();
        let best = null, bestImp = 0, bestPin = null;
        for (const p of this.plush) {
          if (!p.alive) continue;
          const t = p.body.translation();
          if (Math.hypot(t.x - h.x, t.z - h.z) > 0.25 * (this.m.clawScale ?? 1) || t.y > h.y) continue;
          const q = this._pinch(p);
          if (!q.ok) continue;
          const imp = q.press.reduce((a, r) => a + r.imp, 0);
          if (imp > bestImp) { bestImp = imp; best = p; bestPin = q; }
        }
        if (best) { if (g.p !== best) this._emit('grip', { p: best }); g.p = best; pin = bestPin; }
      }
    }
    if ((!pin || !pin.ok) && g.p && g.last && g.lost < 0.06) pin = g.last; // contact flicker
    if (!g.p || !pin || !pin.ok) {
      if (g.wasHolding) { g.wasHolding = false; this._emit('slip', { p: g.p, why: 'lost contact', cap: 0, need: g.p ? g.p.body.mass() * 9.81 : 0 }); }
      this.gripInfo = { cap: 0, load: g.p ? g.p.body.mass() * 9.81 : 0, state: g.p ? 'no pinch' : 'none' };
      return;
    }
    if (pin !== g.last) { g.lost = 0; g.last = pin; }
    const p = g.p, press = pin.press;
    const n = Math.min(press.length, this.prongs.length);
    const mass = p.body.mass(), v = p.body.linvel(), hv = this.head.linvel();
    // static friction as a velocity constraint: cancel the plush's slip relative to the claw
    // this step (plus its weight), if mu*N allows — otherwise it slides at the cap (kinetic)
    const D = 1 / dt;
    let F = v3(mass * D * (hv.x - v.x), mass * (D * (hv.y - v.y) + 9.81), mass * D * (hv.z - v.z));
    const need = len(F);
    const squeeze = n * this._coilTorque(coil) / (0.12 * this.m.prongLen);
    const cap = p.mu * this.m.gripMu * squeeze;
    let state = 'holding';
    if (need > cap) { const k = cap / need; F = v3(F.x * k, F.y * k, F.z * k); state = 'slipping'; }
    if (state === 'slipping' && g.wasHolding && need > cap * 1.05) this._emit('slip', { p, why: 'slipped', cap, need });
    g.wasHolding = state === 'holding';
    p.body.applyImpulse(v3(F.x * dt, F.y * dt, F.z * dt), true);
    // a pinched patch of fabric also resists twisting (area contact, not a point): torsional
    // friction ~ the same mu*N acting over a few-cm contact patch
    const w = p.body.angvel(), Ieff = mass * (0.05 * p.s) ** 2;
    let Tq = v3(-Ieff * w.x / dt, -Ieff * w.y / dt, -Ieff * w.z / dt);
    const tcap = cap * 0.03 * p.s, tn = len(Tq);
    if (tn > tcap) Tq = v3(Tq.x * tcap / tn, Tq.y * tcap / tn, Tq.z * tcap / tn);
    p.body.applyTorqueImpulse(v3(Tq.x * dt, Tq.y * dt, Tq.z * dt), true);
    for (const q of press) q.pr.body.applyImpulseAtPoint(v3(-F.x * dt / n, -F.y * dt / n, -F.z * dt / n), q.pt, true);
    this.gripInfo = { cap, load: Math.min(need, 99), weight: mass * 9.81, state, n };
  }

  _go(ph) { this.phase = ph; this.t = 0; this._emit('phase', ph); }

  _track() {
    for (const p of this.plush) {
      if (!p.alive) continue;
      const t = p.body.translation();
      if (t.y < -0.16) {
        p.alive = false;
        this.world.removeRigidBody(p.body);
        if (this.play) this.play.won.push(p);
        this._emit('win', p);
        continue;
      }
      if (this.play && (this.phase === 'rise' || this.phase === 'carry')) {
        const y0 = this.play.startY.get(p.id);
        if (y0 !== undefined && t.y - y0 > 0.05 && !this.play.lifted.has(p.id)) { this.play.lifted.add(p.id); this._emit('lift', p); }
        if (y0 !== undefined) this.play.maxLift = Math.max(this.play.maxLift, t.y - y0);
      }
    }
  }

  _finish() {
    const pl = this.play;
    const res = { strong: !!pl.strong, won: pl.won.length, lifted: pl.lifted.size > 0, maxLift: pl.maxLift, prizes: pl.won.map(p => p.type) };
    res.outcome = res.won ? 'win' : res.lifted ? 'dropped' : 'miss';
    this.phase = 'idle';
    this.play = null;
    this._emit('end', res);
  }

  aliveCount() { return this.plush.filter(p => p.alive).length; }

  restock() { // top the machine back up without resetting the payout ledger
    const alive = this.plush.filter(p => p.alive).length;
    if (CAB.bridge) {
      if (alive) return;
      const type = this.m.prize.types[0], spec = PRIZES[type];
      const pz = this._makePrize(type, SIZES[this.m.prize.size] || 1, v3(0, 0.002, CAB.bridge.zc), quatAxisAngle(v3(0, 1, 0), (Math.random() - 0.5) * 0.15), spec.palettes[Math.floor(Math.random() * spec.palettes.length)]);
      this._emit('spawn', pz); return;
    }
    const want = this.targetCount();
    const types = this.m.prize.types, s = SIZES[this.m.prize.size] || 1;
    for (let i = alive; i < want; i++) {
      const type = types[i % types.length], spec = PRIZES[type];
      const { c0, R } = boundSphere(spec, s), rot = quatAxisAngle(v3(0, 1, 0), Math.random() * 6.28), cw = rotv(rot, c0, v3());
      const x = Math.max(CHUTE.x1 + R + 0.01, Math.min(CAB.W / 2 - R - 0.01, (Math.random() - 0.3) * (CAB.W - 2 * R)));
      const z = (Math.random() - 0.5) * (CAB.D - 2 * R - 0.02);
      const pz = this._makePrize(type, s, v3(x - cw.x, 0.42 * CAB.TOP / 0.86 + (i - alive) * 2.1 * R - cw.y, z - cw.z), rot, spec.palettes[i % spec.palettes.length]);
      this._emit('spawn', pz);
    }
  }
}

// How many prizes a given fill level means for this cabinet and prize mix. Fill 1 = one loose
// layer covering the floor (around the holes); 0.3 = sparse; 1.6+ = piled up against the glass.
export function fillCount(m) {
  const pr = m.prize, s = SIZES[pr.size] || 1, types = pr.types.length ? pr.types : ['bear'];
  if (CAB.bridge) return 1;
  const area = CAB.W * CAB.D - HOLES.reduce((a, h) => a + (h.x1 - h.x0) * (h.z1 - h.z0), 0);
  const foot = types.reduce((a, t) => { const d = boundDims(PRIZES[t], s); return a + d[1] * d[2]; }, 0) / types.length; // lying on its biggest face
  return Math.max(1, Math.min(70, Math.round((pr.fill ?? 1) * area * 0.8 / foot)));
}

// extents of a prize's collider parts, sorted small to large
function boundDims(spec, s) {
  const lo = [9, 9, 9], hi = [-9, -9, -9];
  for (const p of spec.parts) {
    if (p.vis) continue;
    const ext = p.k === 'box' ? [p.c, p.h] : p.k === 'cap' ? null : p.k === 'cyl' ? [p.c, [p.r, p.hh, p.r]] : p.k === 'ring' ? [p.c, [p.R + p.r, p.R + p.r, p.R + p.r]] : [p.c, typeof p.r === 'number' ? [p.r, p.r, p.r] : p.r];
    const add = (c, h) => { for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], c[i] - h[i]); hi[i] = Math.max(hi[i], c[i] + h[i]); } };
    if (ext) add(...ext); else { add(p.a, [p.r, p.r, p.r]); add(p.b, [p.r, p.r, p.r]); }
  }
  return [0, 1, 2].map(i => (hi[i] - lo[i]) * s).sort((a, b) => a - b);
}

function boundSphere(spec, s) {
  const pts = [];
  for (const p of spec.parts) {
    if (p.k === 'ell') pts.push([p.c, Math.max(...p.r)]);
    else if (p.k === 'sph') pts.push([p.c, p.r]);
    else if (p.k === 'cap') { pts.push([p.a, p.r]); pts.push([p.b, p.r]); }
    else if (p.k === 'box') pts.push([p.c, Math.hypot(...p.h)]);
    else if (p.k === 'cyl') pts.push([p.c, Math.hypot(p.r, p.hh)]);
    else if (p.k === 'ring') pts.push([p.c, p.R + p.r]);
  }
  const c = [0, 1, 2].map(i => pts.reduce((a, [q]) => a + q[i], 0) / pts.length);
  let R = 0; for (const [q, r] of pts) R = Math.max(R, Math.hypot(q[0] - c[0], q[1] - c[1], q[2] - c[2]) + r);
  return { c0: v3(c[0] * s, c[1] * s, c[2] * s), R: R * s };
}
function rotv(q, v, t) {
  const ix = q.w * v.x + q.y * v.z - q.z * v.y, iy = q.w * v.y + q.z * v.x - q.x * v.z,
    iz = q.w * v.z + q.x * v.y - q.y * v.x, iw = -q.x * v.x - q.y * v.y - q.z * v.z;
  return v3(t.x + ix * q.w + iw * -q.x + iy * -q.z - iz * -q.y, t.y + iy * q.w + iw * -q.y + iz * -q.x - ix * -q.z, t.z + iz * q.w + iw * -q.z + ix * -q.y - iy * -q.x);
}
function qmul(a, b) {
  return {
    w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
    x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
    y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
    z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
  };
}
