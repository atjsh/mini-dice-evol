// One die as a rigid body (MD-0010): exact flight under gravity with a constant spin, and
// impulses at the point where it touches the felt, the rim or the other die. Pure maths, no
// three.js, so it ports line for line to Swift and Kotlin.

import { axisAngle, mul, type Quat, type Vec3 } from "../math.ts";

/** Gravity in units (die widths) per second squared: about a tenth of real, so throws read. */
export const G = 60;
/** Inverse inertia of a solid unit cube of unit mass (I = 1/6), the same about every axis. */
export const INV_I = 6;

export interface State {
  p: Vec3;
  v: Vec3;
  q: Quat;
  /** Angular velocity in world space, radians per second. */
  w: Vec3;
}

export const add = (a: Vec3, b: Vec3): Vec3 => [
  a[0] + b[0],
  a[1] + b[1],
  a[2] + b[2],
];
export const sub = (a: Vec3, b: Vec3): Vec3 => [
  a[0] - b[0],
  a[1] - b[1],
  a[2] - b[2],
];
export const scale = (a: Vec3, k: number): Vec3 => [
  a[0] * k,
  a[1] * k,
  a[2] * k,
];
export const dot = (a: Vec3, b: Vec3) =>
  a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const len = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
export const unit = (a: Vec3): Vec3 => {
  const l = len(a);
  return l > 1e-12 ? scale(a, 1 / l) : [0, 0, 0];
};

export function normalizeQ(q: Quat): Quat {
  const l = Math.hypot(q[0], q[1], q[2], q[3]);
  return [q[0] / l, q[1] / l, q[2] / l, q[3] / l];
}

/** The state `tau` seconds into a free flight: a parabola, and a spin about a fixed axis. */
export function fly(s: State, tau: number): State {
  const wl = len(s.w);
  return {
    p: [
      s.p[0] + s.v[0] * tau,
      s.p[1] + s.v[1] * tau - 0.5 * G * tau * tau,
      s.p[2] + s.v[2] * tau,
    ],
    v: [s.v[0], s.v[1] - G * tau, s.v[2]],
    q: wl > 1e-9 ? normalizeQ(mul(axisAngle(s.w, wl * tau), s.q)) : s.q,
    w: s.w,
  };
}

/**
 * A collision with a fixed surface at `point`, whose normal `n` points out of the surface
 * towards the die. Restitution `e` along the normal, Coulomb friction `mu` along it. Where the
 * die touches decides the outcome: a corner hit kicks sideways and spins, a flat hit doesn't.
 */
export function bounce(
  s: State,
  point: Vec3,
  n: Vec3,
  e: number,
  mu: number,
): State {
  const r = sub(point, s.p);
  const vc = add(s.v, cross(s.w, r));
  const vn = dot(vc, n);
  if (vn >= 0) return s;
  const rn = cross(r, n);
  const jn = (-(1 + e) * vn) / (1 + INV_I * dot(rn, rn));
  let J = scale(n, jn);
  const vt = sub(vc, scale(n, vn));
  const vtl = len(vt);
  if (vtl > 1e-9) {
    const t = scale(vt, 1 / vtl);
    const rt = cross(r, t);
    const jt = Math.min(mu * jn, vtl / (1 + INV_I * dot(rt, rt)));
    J = sub(J, scale(t, jt));
  }
  return {
    p: s.p,
    q: s.q,
    v: add(s.v, J),
    w: add(s.w, scale(cross(r, J), INV_I)),
  };
}

/** Two dice knock together at `point`; `n` points from die b towards die a. */
export function knock(
  a: State,
  b: State,
  point: Vec3,
  n: Vec3,
  e: number,
  mu: number,
): [State, State] {
  const ra = sub(point, a.p);
  const rb = sub(point, b.p);
  const va = add(a.v, cross(a.w, ra));
  const vb = add(b.v, cross(b.w, rb));
  const vr = sub(va, vb);
  const vn = dot(vr, n);
  if (vn >= 0) return [a, b];
  const ran = cross(ra, n);
  const rbn = cross(rb, n);
  const jn = (-(1 + e) * vn) / (2 + INV_I * (dot(ran, ran) + dot(rbn, rbn)));
  let J = scale(n, jn);
  const vt = sub(vr, scale(n, vn));
  const vtl = len(vt);
  if (vtl > 1e-9) {
    const t = scale(vt, 1 / vtl);
    const rat = cross(ra, t);
    const rbt = cross(rb, t);
    const jt = Math.min(
      mu * jn,
      vtl / (2 + INV_I * (dot(rat, rat) + dot(rbt, rbt))),
    );
    J = sub(J, scale(t, jt));
  }
  return [
    { ...a, v: add(a.v, J), w: add(a.w, scale(cross(ra, J), INV_I)) },
    { ...b, v: sub(b.v, J), w: sub(b.w, scale(cross(rb, J), INV_I)) },
  ];
}

/** Kinetic energy of a die of unit mass: moving plus spinning. */
export function energy(s: State): number {
  return 0.5 * dot(s.v, s.v) + (0.5 / INV_I) * dot(s.w, s.w);
}

/**
 * Every corner of the die within `slop` of touching a surface with normal `n` (pointing
 * towards the die) whose plane is at height `plane` along `n`: the points of a face, edge or
 * corner contact.
 */
export function contactPoints(
  s: State,
  n: Vec3,
  plane: number,
  core: number,
  round: number,
  axes: [Vec3, Vec3, Vec3],
  slop = 0.03,
): Vec3[] {
  const pts: Vec3[] = [];
  let min = Infinity;
  for (const sx of [-1, 1])
    for (const sy of [-1, 1])
      for (const sz of [-1, 1]) {
        const c: Vec3 = [
          s.p[0] + core * (sx * axes[0][0] + sy * axes[1][0] + sz * axes[2][0]),
          s.p[1] + core * (sx * axes[0][1] + sy * axes[1][1] + sz * axes[2][1]),
          s.p[2] + core * (sx * axes[0][2] + sy * axes[1][2] + sz * axes[2][2]),
        ];
        // The rounded corner's nearest point to the surface.
        const pt = sub(c, scale(n, round));
        const h = dot(pt, n) - plane;
        pts.push(pt);
        min = Math.min(min, h);
      }
  return pts.filter((pt) => dot(pt, n) - plane < min + slop);
}

/**
 * A collision over several touching points (a face or an edge), resolved by sequential
 * impulses: restitution on the first pass only, and none for a slow touch, so a die lying
 * on a face does not chatter.
 */
export function resolve(
  s: State,
  n: Vec3,
  points: Vec3[],
  e: number,
  mu: number,
): State {
  let out = s;
  for (let pass = 0; pass < 8; pass++) {
    let any = false;
    for (const pt of points) {
      const r = sub(pt, out.p);
      const vn = dot(add(out.v, cross(out.w, r)), n);
      if (vn < -1e-4) {
        out = bounce(out, pt, n, pass === 0 && vn < -0.6 ? e : 0, mu);
        any = true;
      }
    }
    if (!any) break;
  }
  return out;
}
