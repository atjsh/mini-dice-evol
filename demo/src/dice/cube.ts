// Geometry of one die: a unit cube with rounded edges (the same shape the renderers draw).
// Used to keep dice on the felt and apart from each other, in the sampler and in tests.

import { rotate, type Quat, type Vec3 } from "./math.ts";

/** Edge rounding radius, matching `RoundedBoxGeometry(1, 1, 1, 3, 0.14)`. */
export const ROUND = 0.14;
const CORE = 0.5 - ROUND;
const AXES: Vec3[] = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
];

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** The die's local axes in world space. */
export function axesOf(q: Quat): [Vec3, Vec3, Vec3] {
  return AXES.map((a) => rotate(q, a)) as [Vec3, Vec3, Vec3];
}

/** How far the die reaches from its centre along unit direction `d` (its support). */
export function reach(q: Quat, d: Vec3, scale = 1): number {
  const ax = axesOf(q);
  return (
    scale *
    (CORE *
      (Math.abs(dot(ax[0], d)) +
        Math.abs(dot(ax[1], d)) +
        Math.abs(dot(ax[2], d))) +
      ROUND)
  );
}

/** Height of the centre above the felt when the die's lowest point touches it. */
export function restHeight(q: Quat, scale = 1): number {
  return reach(q, [0, 1, 0], scale);
}

/** The largest reach in any direction: a corner. */
export const MAX_REACH = CORE * Math.sqrt(3) + ROUND;

/**
 * How deep two dice overlap, by separating axes, and along which axis (unit, from die 1
 * towards die 2). Depth 0 when apart. The 15 axes of two boxes, with the rounding added to
 * each support, which is exact enough for dice this round.
 */
export function contact(
  c1: Vec3,
  q1: Quat,
  c2: Vec3,
  q2: Quat,
  s1 = 1,
  s2 = 1,
): { depth: number; axis: Vec3 } {
  const none = { depth: 0, axis: [1, 0, 0] as Vec3 };
  const d: Vec3 = [c2[0] - c1[0], c2[1] - c1[1], c2[2] - c1[2]];
  const dist = Math.hypot(...d);
  if (dist > MAX_REACH * (s1 + s2) + 1e-9) return none;
  const a1 = axesOf(q1);
  const a2 = axesOf(q2);
  const cand: Vec3[] = [...a1, ...a2];
  for (const x of a1)
    for (const y of a2) {
      const c: Vec3 = [
        x[1] * y[2] - x[2] * y[1],
        x[2] * y[0] - x[0] * y[2],
        x[0] * y[1] - x[1] * y[0],
      ];
      const l = Math.hypot(...c);
      if (l > 1e-6) cand.push([c[0] / l, c[1] / l, c[2] / l]);
    }
  let min = Infinity;
  let axis: Vec3 = none.axis;
  for (const L of cand) {
    const along = dot(d, L);
    const p = reach(q1, L, s1) + reach(q2, L, s2) - Math.abs(along);
    if (p <= 0) return none;
    if (p < min) {
      min = p;
      axis = along < 0 ? [-L[0], -L[1], -L[2]] : L;
    }
  }
  return { depth: min, axis };
}

/** How deep two dice overlap (0 when apart). */
export function overlap(
  c1: Vec3,
  q1: Quat,
  c2: Vec3,
  q2: Quat,
  s1 = 1,
  s2 = 1,
): number {
  return contact(c1, q1, c2, q2, s1, s2).depth;
}

/**
 * The die's farthest point in unit direction `d`. A face or edge almost square to `d` counts
 * as square (its middle is the point), so a nearly flat landing does not pivot on a corner.
 */
export function supportPoint(c: Vec3, q: Quat, d: Vec3, flat = 0.09): Vec3 {
  const out: Vec3 = [
    c[0] + d[0] * ROUND,
    c[1] + d[1] * ROUND,
    c[2] + d[2] * ROUND,
  ];
  for (const a of axesOf(q)) {
    const s = dot(a, d);
    const k = Math.abs(s) < flat ? 0 : Math.sign(s) * CORE;
    out[0] += a[0] * k;
    out[1] += a[1] * k;
    out[2] += a[2] * k;
  }
  return out;
}
