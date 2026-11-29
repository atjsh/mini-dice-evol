// A throw is planned once, as a chain of segments per die whose boundaries are contacts or
// hidden moments (MD-0010). The plan is a pure function of the effect, the seed, the starting
// state and the reply or failure time, so sampling it is pure too.
//
// While the reply is outstanding, contacts are lively (the dice keep tumbling) for up to
// LIVELY_MS; after that the dice hop off the table towards the player and come back once the
// reply is in. Once the steering has switched (the swap), contacts are natural and the dice
// settle. Random numbers are drawn per die and per contact, so a later reply never changes
// what happened before it: the plan for a reply at T matches the plan with no reply for t < T.

import {
  axesOf,
  contact,
  MAX_REACH,
  reach,
  restHeight,
  ROUND,
  supportPoint,
} from "../cube.ts";
import { DEFAULT_BOUNDS, type PlayBounds } from "../effect.ts";
import { FACES, orientationFor, topFace, type Face } from "../faces.ts";
import {
  axisAngle,
  IDENTITY,
  mul,
  rotate,
  type Quat,
  type Vec3,
} from "../math.ts";
import { rng } from "../random.ts";
import {
  add,
  bounce,
  contactPoints,
  cross,
  dot,
  fly,
  G,
  knock,
  len,
  normalizeQ,
  resolve,
  scale,
  sub,
  unit,
  type State,
} from "./body.ts";

/** Below this spin the pips can be read, so the steering never switches (1,500°/s). */
export const SWAP_SPIN = (1500 * Math.PI) / 180;
/** How long dice keep tumbling for a late reply before they hop off the table. */
export const LIVELY_MS = 2000;
/** Height of the tray's rim above the felt. */
export const RIM_HEIGHT = 0.55;
const STEP = 2; // ms
const MAX_EVENTS = 60;
const MAX_MS = 30000;
const UP: Vec3 = [0, 1, 0];

export interface Pose {
  p: Vec3;
  q: Quat;
}

export type Seg =
  /** Free flight from state `s` at `t0`. */
  | { kind: "fly"; t0: number; t1: number; s: State }
  /** Tipping over the edge at `pivot` until flat, then a small rock back, while sliding to a stop. */
  | {
      kind: "tip";
      t0: number;
      t1: number;
      p0: Vec3;
      q0: Quat;
      pivot: Vec3;
      axis: Vec3;
      angle: number;
      slide: Vec3;
      lift: number;
      tipMs: number;
      rock: number;
    }
  | { kind: "rest"; t0: number; t1: number; p: Vec3; q: Quat }
  /** Out of sight (off-screen); the pose is where it was last seen. */
  | { kind: "hidden"; t0: number; t1: number; p: Vec3; q: Quat }
  /** Scripted motion (held, hovering, riding a prop): pose from a function of time. */
  | {
      kind: "script";
      t0: number;
      t1: number;
      at: (t: number) => { p: Vec3; q: Quat; opacity?: number };
    };

export interface DiePlan {
  segs: Seg[];
  /** When the steering switches from S0 (identity) to S1; null while it has not. */
  swapAt: number | null;
  S1: Quat | null;
  /** When the die lies still, or null. */
  restAt: number | null;
  /** When the die has left for good (a failed request), or null. */
  goneAt: number | null;
}

export interface PlannedCue {
  at: number;
  name: string;
  level: 0 | 1 | 2;
}

export interface ThrowPlan {
  dice: [DiePlan, DiePlan];
  /** When the dice first behave naturally after the swap (the "landing" begins). */
  settleFrom: number | null;
  restAt: number | null;
  goneAt: number | null;
  firstContact: number | null;
  cues: PlannedCue[];
}

export interface PlanInput {
  seed: number;
  /** The reply's arrival (ms after the throw began), or null. */
  replyAt: number | null;
  faces: [Face, Face] | null;
  failedAt: number | null;
  /** Each die's state when it is let go, and when (ms). */
  launch: [State, State];
  launchAt: number;
  /** Segments that come before the launch (held, hovering, riding a prop). */
  before?: [Seg[], Seg[]];
  /** Arena bounds; defaults to circular tray when omitted. */
  bounds?: PlayBounds;
}

// ——— Evaluating a plan ————————————————————————————————————————————————

export interface DiePose {
  p: Vec3;
  /** The physical orientation (what the geometry does). */
  q: Quat;
  opacity: number;
  /** The segment kind, for tests: contact rules differ in flight and in contact. */
  kind: Seg["kind"];
}

export function segAt(segs: Seg[], t: number): Seg {
  for (const s of segs) if (t < s.t1) return s;
  return segs[segs.length - 1]!;
}

export function poseIn(seg: Seg, t: number): DiePose {
  switch (seg.kind) {
    case "fly": {
      const s = fly(seg.s, Math.max(0, t - seg.t0) / 1000);
      return { p: s.p, q: s.q, opacity: 1, kind: "fly" };
    }
    case "tip": {
      const u = Math.max(0, t - seg.t0);
      let alpha: number;
      let k: number;
      if (u < seg.tipMs) {
        const s = u / seg.tipMs;
        alpha = seg.angle * s * s;
        k = 2 * s - s * s;
      } else {
        const s = Math.min(
          1,
          (u - seg.tipMs) / Math.max(1, seg.t1 - seg.t0 - seg.tipMs),
        );
        alpha = seg.angle - seg.rock * Math.sin(Math.PI * s) * (1 - s);
        k = 1;
      }
      const R = axisAngle(seg.axis, alpha);
      const q = normalizeQ(mul(R, seg.q0));
      const arm = rotate(R, sub(seg.p0, seg.pivot));
      const p = add(add(seg.pivot, arm), scale(seg.slide, k));
      p[1] += seg.lift * Math.min(1, u / seg.tipMs);
      // In contact: the lowest point stays on the felt.
      p[1] = Math.max(p[1], restHeight(q));
      return { p, q, opacity: 1, kind: "tip" };
    }
    case "rest":
      return { p: seg.p, q: seg.q, opacity: 1, kind: "rest" };
    case "hidden":
      return { p: seg.p, q: seg.q, opacity: 0, kind: "hidden" };
    case "script": {
      const a = seg.at(t);
      return { p: a.p, q: a.q, opacity: a.opacity ?? 1, kind: "script" };
    }
  }
}

export function dieAt(plan: DiePlan, t: number): DiePose & { drawn: Quat } {
  const pose = poseIn(segAt(plan.segs, t), t);
  const S =
    plan.swapAt !== null && plan.S1 && t >= plan.swapAt ? plan.S1 : IDENTITY;
  return { ...pose, drawn: mul(pose.q, S) };
}

// ——— Planning ————————————————————————————————————————————————————

interface Sim {
  i: 0 | 1;
  segs: Seg[];
  /** The current free flight, or null when the die is settling, resting or hidden. */
  flight: { t0: number; s: State } | null;
  contacts: number;
  /** When it last touched anything (ms): touches close together are a die rolling in contact. */
  lastTouch: number;
  swapAt: number | null;
  done: boolean;
  leaving: boolean;
  /** Being thrown back in from outside: the rim does not hold it until it is fully inside. */
  entering: boolean;
}

/** Random numbers for die `i`'s contact number `k`: independent of everything else. */
function draw(seed: number, i: number, k: number): () => number {
  return rng((seed * 2654435761) ^ (i * 40503 + k * 9973 + 17));
}

function stateAt(sim: Sim, t: number): State | null {
  if (!sim.flight) return null;
  return fly(sim.flight.s, (t - sim.flight.t0) / 1000);
}

/** Where a die is at `t`, flying or not (for collisions with a die that is settling). */
function solidAt(sim: Sim, t: number): Pose | null {
  const st = stateAt(sim, t);
  if (st) return { p: st.p, q: st.q };
  const seg = segAt(sim.segs, t);
  if (seg.kind === "hidden" || seg.t0 > t) return null;
  const p = poseIn(seg, t);
  return { p: p.p, q: p.q };
}

/** Steering may switch now: the reply is in and the die spins too fast to read (or is hidden). */
function maybeSwap(
  sim: Sim,
  replyAt: number | null,
  from: number,
  to: number,
  spin: number,
) {
  if (sim.swapAt !== null || replyAt === null || replyAt > to) return;
  if (spin < SWAP_SPIN) return;
  // At least 30 ms of fast spin on one side of the switch, so it falls inside a blur.
  const at = Math.max(replyAt, from);
  if (to - at >= SWAP_BLUR_MS || at - from >= SWAP_BLUR_MS) sim.swapAt = at;
}

/** How long a die must spin fast around the moment its steering switches. */
export const SWAP_BLUR_MS = 30;

/** Nearest arena wall: signed gap (< 0 means penetration), inward normal, and plane offset. */
function wallCheck(
  p: Vec3,
  q: Quat,
  bounds: PlayBounds,
): { gap: number; inward: Vec3; planeD: number } {
  if (bounds.kind === "circle") {
    const rh = Math.hypot(p[0], p[2]);
    if (rh < 1e-6)
      return { gap: bounds.radius, inward: [1, 0, 0], planeD: -bounds.radius };
    const dir: Vec3 = [p[0] / rh, 0, p[2] / rh];
    return {
      gap: bounds.radius - (rh + reach(q, dir)),
      inward: [-dir[0], 0, -dir[2]],
      planeD: -bounds.radius,
    };
  }
  const walls: { gap: number; inward: Vec3; planeD: number }[] = [
    {
      gap: p[0] - reach(q, [-1, 0, 0]) - bounds.minX,
      inward: [1, 0, 0],
      planeD: bounds.minX,
    },
    {
      gap: bounds.maxX - (p[0] + reach(q, [1, 0, 0])),
      inward: [-1, 0, 0],
      planeD: -bounds.maxX,
    },
    {
      gap: p[2] - reach(q, [0, 0, -1]) - bounds.minZ,
      inward: [0, 0, 1],
      planeD: bounds.minZ,
    },
    {
      gap: bounds.maxZ - (p[2] + reach(q, [0, 0, 1])),
      inward: [0, 0, -1],
      planeD: -bounds.maxZ,
    },
  ];
  let best = walls[0]!;
  for (let i = 1; i < walls.length; i++)
    if (walls[i]!.gap < best.gap) best = walls[i]!;
  return best;
}

function isCenterInside(p: Vec3, bounds: PlayBounds): boolean {
  if (bounds.kind === "circle") return Math.hypot(p[0], p[2]) <= bounds.radius;
  return (
    p[0] >= bounds.minX &&
    p[0] <= bounds.maxX &&
    p[2] >= bounds.minZ &&
    p[2] <= bounds.maxZ
  );
}

function isFullyInside(p: Vec3, margin: number, bounds: PlayBounds): boolean {
  if (bounds.kind === "circle")
    return Math.hypot(p[0], p[2]) + margin < bounds.radius;
  return (
    p[0] - margin > bounds.minX &&
    p[0] + margin < bounds.maxX &&
    p[2] - margin > bounds.minZ &&
    p[2] + margin < bounds.maxZ
  );
}

/** Just clear of the floor and inside the arena walls after a touch, so it is not found again. */
function clear(s: State, bounds: PlayBounds): State {
  const p: Vec3 = [...s.p];
  p[1] = Math.max(p[1], restHeight(s.q) + 2e-4);
  if (bounds.kind === "circle") {
    const rh = Math.hypot(p[0], p[2]);
    if (rh > 1e-6) {
      const dir: Vec3 = [p[0] / rh, 0, p[2] / rh];
      const over = rh + reach(s.q, dir) - (bounds.radius - 2e-4);
      if (over > 0) {
        p[0] -= dir[0] * over;
        p[2] -= dir[2] * over;
      }
    }
  } else {
    const rxL = reach(s.q, [-1, 0, 0]);
    const rxR = reach(s.q, [1, 0, 0]);
    const rzT = reach(s.q, [0, 0, -1]);
    const rzB = reach(s.q, [0, 0, 1]);
    const minX = bounds.minX + rxL + 2e-4;
    const maxX = bounds.maxX - rxR - 2e-4;
    const minZ = bounds.minZ + rzT + 2e-4;
    const maxZ = bounds.maxZ - rzB - 2e-4;
    if (minX <= maxX) p[0] = Math.max(minX, Math.min(maxX, p[0]));
    if (minZ <= maxZ) p[2] = Math.max(minZ, Math.min(maxZ, p[2]));
  }
  return { ...s, p };
}

function endFlight(sim: Sim, t: number) {
  if (sim.flight) {
    sim.segs.push({ kind: "fly", t0: sim.flight.t0, t1: t, s: sim.flight.s });
    sim.flight = null;
  }
}

/** The settle: tip over the lowest edge until the most upward face is flat, then rock, then rest. */
function settle(
  sim: Sim,
  s: State,
  t: number,
  other: { now: Pose | null; at: ((x: number) => Pose | null) | null },
  bounds: PlayBounds,
  force = false,
): Pose | null {
  const lim = bounds.kind === "circle" ? bounds.radius - 0.8 : 0;
  const axes = [
    rotate(s.q, [1, 0, 0]),
    rotate(s.q, [0, 1, 0]),
    rotate(s.q, [0, 0, 1]),
  ];
  // The faces it could fall onto, the nearest first. A die tips towards where its upward
  // face leans, pivoting on the bottom edge on that side; one blocked by the other die falls
  // the other way instead.
  const ups = axes
    .flatMap((a) => [a, scale(a, -1)])
    .filter((u) => u[1] > -0.2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3);
  const plan = (up: Vec3) => {
    const angle = Math.acos(Math.min(1, Math.max(-1, up[1])));
    const axis = angle > 1e-4 ? unit(cross(up, UP)) : ([1, 0, 0] as Vec3);
    const lean = unit([up[0], 0, up[2]]);
    const raw = supportPoint(
      s.p,
      s.q,
      unit(add(scale(up, -1), scale(lean, 0.6))),
      0,
    );
    const pivot: Vec3 = [raw[0], 0, raw[2]];
    const R = axisAngle(axis, angle);
    const qf = normalizeQ(mul(R, s.q));
    const landed = add(pivot, rotate(R, sub(s.p, pivot)));
    // Quick, as real dice tip: up to a quarter second for a 45° lean.
    const tipMs = Math.min(
      240,
      Math.max(60, 60 + 180 * (angle / (Math.PI / 4))),
    );
    // Friction stops the slide within the tip.
    let slide = scale([s.v[0], 0, s.v[2]], (tipMs / 1000) * 0.5);
    if (len(slide) > 0.9) slide = scale(slide, 0.9 / len(slide));
    const rock = Math.min(angle * 0.12, (5 * Math.PI) / 180);
    const rockMs = rock > 0.005 ? 90 : 0;
    return { angle, axis, pivot, qf, landed, tipMs, slide, rock, rockMs };
  };
  const segOf = (c: ReturnType<typeof plan>): Seg => ({
    kind: "tip",
    t0: t,
    t1: t + c.tipMs + c.rockMs,
    p0: s.p,
    q0: s.q,
    pivot: c.pivot,
    axis: c.axis,
    angle: c.angle,
    slide: c.slide,
    lift: 0.5 - c.landed[1],
    tipMs: c.tipMs,
    rock: c.rock,
  });
  const endOf = (c: ReturnType<typeof plan>): Vec3 => [
    c.landed[0] + c.slide[0],
    0.5,
    c.landed[2] + c.slide[2],
  ];
  /** Where (if anywhere) this tip runs into the other die. */
  const hit = (c: ReturnType<typeof plan>): Pose | null => {
    const seg = segOf(c);
    const end = endOf(c);
    if (other.at)
      for (let x = t; x <= seg.t1 + 3; x += x < t + 40 ? 1.5 : 3) {
        const o = other.at(x);
        if (!o) continue;
        const me = x >= seg.t1 ? { p: end, q: c.qf } : poseIn(seg, x);
        if (Math.hypot(...sub(me.p, o.p)) > 2 * MAX_REACH + 0.1) continue;
        // Checked with both dice 3% larger, a margin for motion between samples.
        if (contact(me.p, me.q, o.p, o.q, 1.03, 1.03).depth > 0) return o;
      }
    const o = other.now;
    if (o && contact(end, c.qf, o.p, o.q, 1.03, 1.03).depth > 0) return o;
    return null;
  };
  /** Keep the end inside the arena bounds. */
  const inside = (c: ReturnType<typeof plan>) => {
    const end = endOf(c);
    if (bounds.kind === "circle") {
      const r = Math.hypot(end[0], end[2]);
      if (r > lim) {
        const k = lim / r;
        c.slide = [end[0] * k - c.landed[0], 0, end[2] * k - c.landed[2]];
      }
    } else {
      const pad = 0.78;
      const cx = (bounds.minX + bounds.maxX) / 2;
      const cz = (bounds.minZ + bounds.maxZ) / 2;
      const minX = Math.min(bounds.minX + pad, cx);
      const maxX = Math.max(bounds.maxX - pad, cx);
      const minZ = Math.min(bounds.minZ + pad, cz);
      const maxZ = Math.max(bounds.maxZ - pad, cz);
      const nx = Math.max(minX, Math.min(maxX, end[0]));
      const nz = Math.max(minZ, Math.min(maxZ, end[2]));
      c.slide = [nx - c.landed[0], 0, nz - c.landed[2]];
    }
  };
  const options = ups.map(plan);
  options.forEach(inside);
  let pick = options.find((c) => !hit(c)) ?? options[0]!;
  // Still in the way: slide a little further from it (at most 0.6), staying inside the rim.
  for (let n = 0, o = hit(pick); o && n < 12; n++, o = hit(pick)) {
    let away = unit([pick.landed[0] - o.p[0], 0, pick.landed[2] - o.p[2]]);
    if (len(away) < 0.5) away = [1, 0, 0];
    const more = add(pick.slide, scale(away, 0.05));
    if (len(more) > len(pick.slide) + 0.6) break;
    pick = { ...pick, slide: more };
    inside(pick);
  }
  // Nowhere to fall clear of the other die (it is sliding into this spot): not yet.
  if (!force && hit(pick)) return null;
  const end = endOf(pick);
  sim.segs.push(segOf(pick));
  sim.segs.push({
    kind: "rest",
    t0: t + pick.tipMs + pick.rockMs,
    t1: Infinity,
    p: end,
    q: pick.qf,
  });
  sim.done = true;
  return { p: end, q: pick.qf };
}

function rectExitZ(bounds: Extract<PlayBounds, { kind: "rect" }>): number {
  return bounds.exitZ ?? bounds.maxZ + 3.6;
}

/** A hop over the near edge towards the player and out of view. */
function leave(
  s: State,
  side: -1 | 1,
  r: () => number,
  bounds: PlayBounds,
): State {
  const isRect = bounds.kind === "rect";
  const T = isRect ? 0.62 : 0.5;
  // Each die has its own lane out, on its own side, so the two never cross on the way.
  const outZ = isRect ? rectExitZ(bounds) + 0.8 : 5.4;
  const cx = isRect ? (bounds.minX + bounds.maxX) / 2 : 0;
  const target: Vec3 = [
    cx + side * (1.3 + 0.4 * r()),
    isRect ? 1.2 : 1.8,
    outZ,
  ];
  let vy = (target[1] - s.p[1] + 0.5 * G * T * T) / T;
  const v: Vec3 = [(target[0] - s.p[0]) / T, vy, (target[2] - s.p[2]) / T];
  // Clear the rim with room to spare (circle tray mode).
  if (bounds.kind === "circle") {
    for (let n = 0; n < 20; n++) {
      let clearRim = true;
      for (let tau = 0; tau < T; tau += 0.01) {
        const st = fly({ ...s, v }, tau);
        const rh = Math.hypot(st.p[0], st.p[2]);
        if (
          rh > bounds.radius - 0.9 &&
          rh < bounds.radius + 0.9 &&
          st.p[1] - MAX_REACH < RIM_HEIGHT + 0.15
        ) {
          clearRim = false;
          break;
        }
      }
      if (clearRim) break;
      vy += 1.5;
      v[1] = vy;
    }
  }
  const spin = Math.max(len(s.w), SWAP_SPIN * 1.15);
  const w = scale(unit(len(s.w) > 1e-6 ? s.w : [1, 0, 0]), spin);
  return { ...s, v, w };
}

export function planThrow(input: PlanInput): ThrowPlan {
  const { seed, replyAt, faces, failedAt, launch, launchAt } = input;
  const bounds = input.bounds ?? DEFAULT_BOUNDS;
  const sims: [Sim, Sim] = [0, 1].map((i) => ({
    i: i as 0 | 1,
    segs: [...(input.before?.[i] ?? [])],
    flight: { t0: launchAt, s: launch[i]! },
    contacts: 0,
    lastTouch: -Infinity,
    swapAt: null,
    done: false,
    leaving: false,
    entering: false,
  })) as [Sim, Sim];
  const cues: PlannedCue[] = [];
  let lastKnock = -Infinity;
  let firstContact: number | null = null;
  let settleFrom: number | null = null;
  // A reply that came in before the launch (while held or hovering) switches at the launch,
  // which always spins fast.
  for (const sim of sims)
    maybeSwap(sim, replyAt, launchAt, launchAt, len(launch[sim.i].w));
  const failed = (t: number) => failedAt !== null && failedAt <= t;
  /** The side of the table a die leaves by: the side it is on, relative to the other. */
  const sideOf = (sim: Sim, t: number): -1 | 1 => {
    const me = solidAt(sim, t);
    const o = solidAt(sims[1 - sim.i]!, t);
    if (!me || !o || Math.abs(me.p[0] - o.p[0]) < 1e-6) return sim.i ? 1 : -1;
    return me.p[0] < o.p[0] ? -1 : 1;
  };
  /** The other die, for a settling one: its whole settled path, or where it is now. */
  const otherPose = (sim: Sim, t: number) => {
    const o = sims[1 - sim.i]!;
    if (o.done)
      return {
        now: null,
        at: (x: number) => {
          const seg = segAt(o.segs, x);
          if (seg.kind === "hidden" || seg.t0 > x) return null;
          const p = poseIn(seg, x);
          return { p: p.p, q: p.q };
        },
      };
    return { now: solidAt(o, t), at: null };
  };

  type Ev = { at: number; kind: "floor" | "rim" | "pair" | "out"; i: 0 | 1 };
  let t = launchAt;
  let prev = launchAt;
  for (;;) {
    // Finer steps while the dice are close, so two fast-spinning dice never pass through.
    // Finer steps only when the dice could touch within a coarse step: the gap against how
    // fast their surfaces can close (speeds plus spins times a corner's reach).
    const pa0 = solidAt(sims[0], t);
    const pb0 = solidAt(sims[1], t);
    let near = false;
    if (pa0 && pb0) {
      const speed = (sim: Sim) =>
        sim.flight
          ? len(sim.flight.s.v) + G * 0.05 + len(sim.flight.s.w) * MAX_REACH
          : 6;
      const closing = speed(sims[0]) + speed(sims[1]);
      near =
        Math.hypot(...sub(pa0.p, pb0.p)) - 2 * MAX_REACH <
        closing * (STEP / 1000) * 1.5;
    }
    prev = t;
    t += near ? 0.5 : STEP;
    if (t >= launchAt + MAX_MS) break;
    const active = sims.filter((s) => !s.done && s.flight);
    if (!active.length) break;
    // Nothing in the air yet (a die waiting to be thrown back in): skip ahead.
    const nextStart = Math.min(...active.map((s) => s.flight!.t0));
    if (nextStart >= t) {
      t = nextStart;
      continue;
    }
    const flying = (sim: Sim) => !!sim.flight && sim.flight.t0 < t - 0.5;
    const evs: Ev[] = [];
    const find = (
      f: (x: number) => number,
      from: number,
      i: 0 | 1,
      kind: Ev["kind"],
    ) => {
      if (f(t) >= 0) return;
      let lo = Math.max(prev, from + 0.5);
      let hi = t;
      if (f(lo) < 0) {
        evs.push({ at: lo, kind, i });
        return;
      }
      for (let n = 0; n < 14; n++) {
        const mid = (lo + hi) / 2;
        if (f(mid) < 0) hi = mid;
        else lo = mid;
      }
      evs.push({ at: hi, kind, i });
    };
    for (const sim of sims) {
      if (!flying(sim)) continue;
      const t0 = sim.flight!.t0;
      if (sim.leaving) {
        // Out of view once past the true bottom viewport edge (rect) or near rim (circle).
        if (bounds.kind === "rect") {
          const outEdge = rectExitZ(bounds);
          find(
            (x) => {
              const st = stateAt(sim, x)!;
              return st.p[2] > outEdge ? -1 : 1;
            },
            t0,
            sim.i,
            "out",
          );
        } else {
          const outEdge = bounds.radius + 1.6;
          find(
            (x) => {
              const st = stateAt(sim, x)!;
              return st.p[2] > outEdge && st.p[1] < 1.5 ? -1 : 1;
            },
            t0,
            sim.i,
            "out",
          );
        }
        continue;
      }
      find(
        (x) => {
          const st = stateAt(sim, x)!;
          return st.p[1] - restHeight(st.q);
        },
        t0 - 0.5,
        sim.i,
        "floor",
      );
      if (sim.entering) {
        const st = stateAt(sim, t)!;
        if (isFullyInside(st.p, MAX_REACH, bounds)) sim.entering = false;
      }
      if (!sim.entering)
        find(
          (x) => {
            const st = stateAt(sim, x)!;
            // A wall at any height: a die inside never sails out (only a planned hop off
            // the table does, and that skips this check).
            if (!isCenterInside(st.p, bounds)) return 1;
            return wallCheck(st.p, st.q, bounds).gap;
          },
          t0 - 0.5,
          sim.i,
          "rim",
        );
    }
    // The dice against each other (at least one in the air), from the very moment of the
    // last contact: a push off the felt or the rim must not leave them touching.
    if (sims.some((s) => s.flight && s.flight.t0 < t)) {
      const a = solidAt(sims[0], t);
      const b = solidAt(sims[1], t);
      if (a && b && Math.hypot(...sub(a.p, b.p)) < 2 * MAX_REACH) {
        const from = Math.max(
          ...sims.map((s) => (s.flight ? s.flight.t0 : -Infinity)),
        );
        find(
          (x) => {
            const pa = solidAt(sims[0], x);
            const pb = solidAt(sims[1], x);
            if (!pa || !pb) return 1;
            return -contact(pa.p, pa.q, pb.p, pb.q).depth;
          },
          from - 0.5,
          0,
          "pair",
        );
      }
    }
    if (!evs.length) {
      // Steering switches mid-flight once the reply is in.
      for (const sim of sims)
        if (flying(sim))
          maybeSwap(sim, replyAt, sim.flight!.t0, t, len(sim.flight!.s.w));
      continue;
    }
    // Earliest first; at the same instant, the felt and the rim before a knock (a die
    // squeezed between the other and the felt must not sink while the knock repeats).
    const rank = { floor: 0, rim: 1, out: 2, pair: 3 } as const;
    evs.sort((x, y) => x.at - y.at || rank[x.kind] - rank[y.kind]);
    const ev = evs[0]!;
    const tc = ev.at;
    // Resume stepping from the event.
    t = tc;

    if (ev.kind === "out") {
      const sim = sims[ev.i];
      const last = stateAt(sim, tc)!;
      endFlight(sim, tc);
      sim.leaving = false;
      if (failed(tc) || replyAt === null) {
        // Gone (failed), or waiting for the reply; the plan is made again when it comes.
        sim.segs.push({
          kind: "hidden",
          t0: tc,
          t1: Infinity,
          p: last.p,
          q: last.q,
        });
        sim.done = true;
        continue;
      }
      // Thrown back in from the player's side, steered while out of sight.
      const back = Math.max(replyAt, tc) + 150;
      sim.segs.push({ kind: "hidden", t0: tc, t1: back, p: last.p, q: last.q });
      sim.swapAt ??= Math.max(replyAt, tc);
      const r = draw(seed, sim.i, 1000);
      const cx = bounds.kind === "rect" ? (bounds.minX + bounds.maxX) / 2 : 0;
      const cz = bounds.kind === "rect" ? (bounds.minZ + bounds.maxZ) / 2 : 0;
      const x0 = cx + (sim.i ? 0.95 : -0.95);
      const z0 = bounds.kind === "rect" ? rectExitZ(bounds) + 0.6 : 6.2;
      const dz = cz - z0;
      sim.flight = {
        t0: back,
        s: {
          p: [x0, bounds.kind === "rect" ? 2.2 : 2.6, z0],
          v: [
            -(x0 - cx) * 0.4 + (r() - 0.5) * 0.6,
            bounds.kind === "rect" ? 10.2 : 9.5,
            bounds.kind === "rect" ? dz * 1.15 - r() : -8.4 - r(),
          ],
          q: last.q,
          w: scale(
            unit([1, (r() - 0.5) * 0.6, (r() - 0.5) * 0.6]),
            SWAP_SPIN * 1.2,
          ),
        },
      };
      sim.entering = true;
      cues.push({ at: back, name: "toss", level: 1 });
      continue;
    }

    firstContact ??= tc;
    if (ev.kind === "pair") {
      const pa = solidAt(sims[0], tc)!;
      const pb = solidAt(sims[1], tc)!;
      const c = contact(pa.p, pa.q, pb.p, pb.q);
      const n = scale(c.axis, -1); // from die 1 towards die 0
      const point = scale(
        add(supportPoint(pa.p, pa.q, c.axis), supportPoint(pb.p, pb.q, n)),
        0.5,
      );
      const sa = sims[0].flight ? stateAt(sims[0], tc) : null;
      const sb = sims[1].flight ? stateAt(sims[1], tc) : null;
      cues.push({ at: tc, name: "knock", level: 1 });
      for (const sim of sims)
        if (sim.flight)
          maybeSwap(sim, replyAt, sim.flight.t0, tc, len(sim.flight.s.w));
      if (sa && sb) {
        const [na, nb] = knock(sa, sb, point, n, 0.45, 0.2);
        endFlight(sims[0], tc);
        endFlight(sims[1], tc);
        // Pushed just apart, so the same touch is not found again.
        // Knocking again at once means they are pressed together: part them for real.
        const pressed = tc - lastKnock < 2;
        lastKnock = tc;
        const sep = c.depth / 2 + (pressed ? 0.01 : 3e-3);
        const part = pressed ? 1.2 : 0;
        const out = [
          clear(
            {
              ...na,
              p: add(na.p, scale(n, sep)),
              v: add(na.v, scale(n, part)),
            },
            bounds,
          ),
          clear(
            {
              ...nb,
              p: sub(nb.p, scale(n, sep)),
              v: sub(nb.v, scale(n, part)),
            },
            bounds,
          ),
        ];
        for (const sim of sims) {
          // A die on its way off the table is re-aimed at its lane.
          const st = out[sim.i]!;
          sim.flight = {
            t0: tc,
            s: sim.leaving
              ? leave(
                  st,
                  sideOf(sim, tc),
                  draw(seed, sim.i, 500 + sim.contacts),
                  bounds,
                )
              : st,
          };
        }
        sims[0].lastTouch = sims[1].lastTouch = tc;
      } else {
        // One die is settling: it holds its place; the flying one bounces off it, or, when
        // it keeps touching (resting against it), settles beside it.
        const [fl, normal] = sa ? [sims[0], n] : [sims[1], scale(n, -1)];
        const st = (sa ?? sb)!;
        const chatter = tc - fl.lastTouch < 25;
        endFlight(fl, tc);
        fl.lastTouch = tc;
        const out = clear(
          {
            ...bounce(st, point, normal, 0.4, 0.2),
            p: add(st.p, scale(normal, c.depth + 2e-3)),
          },
          bounds,
        );
        const swappedFl = fl.swapAt !== null && fl.swapAt <= tc;
        const onFelt = out.p[1] - restHeight(out.q) < 0.08;
        if (
          chatter &&
          swappedFl &&
          onFelt &&
          settle(fl, out, tc, otherPose(fl, tc), bounds)
        ) {
          // Settled beside it.
        } else if (chatter) {
          // Pressed against it (or lying on it): slide off, away from it.
          // Away from the other die's centre (its normal may point straight up).
          const o = sa ? pb.p : pa.p;
          let dir = unit([out.p[0] - o[0], 0, out.p[2] - o[2]]);
          if (len(dir) < 0.5) dir = [0, 0, 1];
          fl.flight = {
            t0: tc,
            s: { ...out, v: [dir[0] * 2.5, 3, dir[2] * 2.5] },
          };
        } else fl.flight = { t0: tc, s: out };
      }
      continue;
    }

    const sim = sims[ev.i];
    const st = stateAt(sim, tc)!;
    maybeSwap(sim, replyAt, sim.flight!.t0, tc, len(st.w));
    endFlight(sim, tc);
    const r = draw(seed, sim.i, sim.contacts++);
    const swapped = sim.swapAt !== null && sim.swapAt <= tc;
    const speed = Math.abs(st.v[1]);
    const level = (speed > 9 ? 2 : speed > 4 ? 1 : 0) as 0 | 1 | 2;

    if (ev.kind === "rim") {
      const wall = wallCheck(st.p, st.q, bounds);
      let out = resolve(
        st,
        wall.inward,
        contactPoints(
          st,
          wall.inward,
          wall.planeD,
          0.5 - ROUND,
          ROUND,
          axesOf(st.q),
        ),
        0.5,
        0.2,
      );
      if (!swapped && !failed(tc)) out = lively(out, r, bounds);
      cues.push({ at: tc, name: "rim", level });
      sim.lastTouch = tc;
      sim.flight = { t0: tc, s: clear(out, bounds) };
      continue;
    }

    // The floor.
    cues.push({ at: tc, name: "clack", level });
    const points = contactPoints(st, UP, 0, 0.5 - ROUND, ROUND, axesOf(st.q));
    const chatter = tc - sim.lastTouch < 25;
    sim.lastTouch = tc;
    if (sim.contacts > MAX_EVENTS) {
      // Out of contacts (never in practice): settle if steered, else leave and come back.
      if (swapped)
        settle(sim, clear(st, bounds), tc, otherPose(sim, tc), bounds, true);
      else {
        sim.leaving = true;
        sim.flight = {
          t0: tc,
          s: leave(clear(st, bounds), sideOf(sim, tc), r, bounds),
        };
      }
      continue;
    }
    const livelyMs = bounds.kind === "rect" ? 2400 : LIVELY_MS;
    if (failed(tc) || (!swapped && tc - launchAt >= livelyMs)) {
      sim.leaving = true;
      cues.push({ at: tc, name: "hop", level: 2 });
      sim.flight = {
        t0: tc,
        s: leave(clear(st, bounds), sideOf(sim, tc), r, bounds),
      };
      continue;
    }
    if (!swapped) {
      // Lively: the reply is still out, so the dice keep tumbling.
      const out = resolve(st, UP, points, 0.5 + 0.1 * r(), 0.3);
      sim.flight = { t0: tc, s: clear(lively(out, r, bounds), bounds) };
      continue;
    }
    settleFrom ??= tc;
    const out = resolve(st, UP, points, 0.34 + 0.1 * r(), 0.55);
    // A low bounce, or touching again at once (rolling in contact): it settles, sliding off
    // what speed it has left.
    const settled =
      (out.v[1] < 2 || chatter) &&
      settle(sim, clear(out, bounds), tc, otherPose(sim, tc), bounds);
    if (settled) {
      cues.push({
        at: sim.segs[sim.segs.length - 2]!.t1,
        name: "land",
        level: 0,
      });
    } else if (out.v[1] < 2 || chatter) {
      // The other die is in the way: knocked aside, a small hop away from it.
      const o = solidAt(sims[1 - sim.i]!, tc);
      let away = o
        ? unit([out.p[0] - o.p[0], 0, out.p[2] - o.p[2]])
        : ([0, 0, 1] as Vec3);
      if (len(away) < 0.5) away = [0, 0, 1];
      sim.flight = {
        t0: tc,
        s: clear({ ...out, v: [away[0] * 2.2, 2.6, away[2] * 2.2] }, bounds),
      };
    } else {
      sim.flight = { t0: tc, s: clear(out, bounds) };
    }
  }

  const dice = sims.map((sim) => ({
    segs: sim.segs,
    swapAt: sim.swapAt,
    S1: null,
    restAt: null,
    goneAt: null,
  })) as [DiePlan, DiePlan];
  return finish(dice, faces, failedAt, cues, settleFrom, firstContact);
}

/** Lively contact: a hop and a fast spin, so the die keeps tumbling (and can still be steered). */
function lively(s: State, r: () => number, bounds: PlayBounds): State {
  const v: Vec3 = [...s.v];
  if (v[1] < 4) v[1] = 4 + 1.5 * r();
  // Near a wall, head back in rather than out.
  if (bounds.kind === "circle") {
    const rh = Math.hypot(s.p[0], s.p[2]);
    if (rh > bounds.radius - 1.4 && v[0] * s.p[0] + v[2] * s.p[2] > 0) {
      const n: Vec3 = [s.p[0] / rh, 0, s.p[2] / rh];
      const out = v[0] * n[0] + v[2] * n[2];
      v[0] -= 2 * out * n[0];
      v[2] -= 2 * out * n[2];
    }
  } else {
    if (s.p[0] < bounds.minX + 1.4 && v[0] < 0) v[0] = -v[0];
    if (s.p[0] > bounds.maxX - 1.4 && v[0] > 0) v[0] = -v[0];
    if (s.p[2] < bounds.minZ + 1.4 && v[2] < 0) v[2] = -v[2];
    if (s.p[2] > bounds.maxZ - 1.4 && v[2] > 0) v[2] = -v[2];
  }
  const h = Math.hypot(v[0], v[2]);
  if (h < 1.5) {
    // Keep travelling: away from the middle if near it, else on its way.
    const dir =
      h > 1e-6
        ? [v[0] / h, v[2] / h]
        : [Math.cos(r() * 6.283), Math.sin(r() * 6.283)];
    v[0] = dir[0]! * 1.8;
    v[2] = dir[1]! * 1.8;
  }
  const spin = len(s.w);
  const axis =
    spin > 1e-6 ? scale(s.w, 1 / spin) : unit(cross(UP, [v[0], 0, v[2]]));
  const w =
    spin < SWAP_SPIN * 1.1 ? scale(axis, SWAP_SPIN * (1.1 + 0.3 * r())) : s.w;
  return { ...s, v, w };
}

/** Settles the steering (S1, the one of 24 turns that shows the server's faces) and the times. */
export function finish(
  dice: [DiePlan, DiePlan],
  faces: [Face, Face] | null,
  failedAt: number | null,
  cues: PlannedCue[],
  settleFrom: number | null,
  firstContact: number | null,
): ThrowPlan {
  for (const [i, d] of dice.entries()) {
    const last = d.segs[d.segs.length - 1]!;
    if (last.kind === "rest") d.restAt = last.t0;
    if (failedAt !== null && last.kind === "hidden" && last.t1 === Infinity)
      d.goneAt = last.t0;
    if (faces && last.kind === "rest") {
      // The one of the cube's 24 turns that puts the server's face on top: geometry unchanged.
      const target = faces[i]!;
      for (const f of FACES)
        for (let k = 0; k < 4; k++) {
          const S = orientationFor(f, k);
          if (!d.S1 && topFace(mul(last.q, S)) === target) d.S1 = S;
        }
    }
  }
  const restAt = dice.every((d) => d.restAt !== null)
    ? Math.max(...dice.map((d) => d.restAt!))
    : null;
  const goneAt =
    failedAt !== null &&
    dice.every((d) => d.goneAt !== null || d.restAt !== null)
      ? Math.max(...dice.map((d) => d.goneAt ?? d.restAt!))
      : null;
  return {
    dice,
    settleFrom,
    restAt,
    goneAt,
    firstContact,
    cues: cues.sort((x, y) => x.at - y.at),
  };
}

/** The state of a die at rest in pose `pose` (for a throw that starts from the felt). */
export function atRest(pose: Pose): State {
  return { p: pose.p, q: pose.q, v: [0, 0, 0], w: [0, 0, 0] };
}

export { dot };
