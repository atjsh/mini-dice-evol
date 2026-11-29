// How each physical effect starts its dice, and the plan → sampler glue (MD-0010).

import { contact, restHeight, ROUND } from "../cube.ts";
import { REST, REST_YAW, TRAY_RADIUS, type DiceEffect } from "../effect.ts";
import {
  CUP_COVER,
  CUP_HOP_END,
  CUP_LANDING,
  CUP_TIP_FROM,
  CUP_WINDUP,
} from "../effects/cupSlam.ts";
import {
  FLOAT_HEIGHT,
  HOVER_AXES,
  HOVER_BOB,
  HOVER_SPIN,
} from "../effects/runeCircle.ts";
import {
  armAngle,
  HOP_END,
  PIVOT,
  RELEASE,
  SEAT,
  SPOON_WINDUP,
} from "../effects/spoonCatapult.ts";
import { orientationFor } from "../faces.ts";
import {
  axisAngle,
  fromEulerDeg,
  mul,
  rotate,
  type Quat,
  type Vec3,
} from "../math.ts";
import { rng } from "../random.ts";
import {
  clampVelocity,
  DEFAULT_GRAB,
  ESCALATE_AT,
  exitTime,
  type Schedule,
  type Throw,
} from "../sampler.ts";
import {
  add,
  cross,
  fly,
  G,
  len,
  normalizeQ,
  scale,
  sub,
  unit,
  type State,
} from "./body.ts";
import {
  finish,
  planThrow,
  SWAP_SPIN,
  type DiePlan,
  type Pose,
  type Seg,
  type ThrowPlan,
} from "./plan.ts";

/** The flick that lifts the dice off the felt and sets them spinning, before they fly. */
export const FLICK_MS = 120;
const UP: Vec3 = [0, 1, 0];

/** A plan's props are placed where the dice are (the cup over them, the spoon in front). */
export interface Placed extends ThrowPlan {
  propOffset: Vec3;
  /**
   * The plan holds for times before this (ms); later, it is planned in full. A throw whose
   * first moments are scripted (the flick, the lift) waits to plan its physics until they
   * end, by when the reply is usually in: one plan per throw instead of two.
   */
  validUntil: number;
}

const inverse = (q: Quat): Quat => [-q[0], -q[1], -q[2], q[3]];

/** The nearest orientation lying flat on a face (geometry only; the steering picks the face). */
export function flatten(q: Quat): Quat {
  const ax = [rotate(q, [1, 0, 0]), rotate(q, [0, 1, 0]), rotate(q, [0, 0, 1])];
  let best = ax[0]!;
  for (const a of ax) if (Math.abs(a[1]) > Math.abs(best[1])) best = a;
  const up = best[1] < 0 ? scale(best, -1) : best;
  const angle = Math.acos(Math.min(1, Math.max(-1, up[1])));
  if (angle < 1e-6) return q;
  return normalizeQ(mul(axisAngle(unit(cross(up, UP)), angle), q));
}

/** A constant spin turning `from` into `to` over `ms`, returned as orientation at `t` (0–ms). */
function turn(from: Quat, to: Quat, ms: number): (t: number) => Quat {
  let d = mul(to, inverse(from));
  if (d[3] < 0) d = [-d[0], -d[1], -d[2], -d[3]];
  const s = Math.hypot(d[0], d[1], d[2]);
  const angle = 2 * Math.atan2(s, d[3]);
  const axis: Vec3 = s > 1e-9 ? [d[0] / s, d[1] / s, d[2] / s] : [0, 1, 0];
  return (t) =>
    normalizeQ(
      mul(axisAngle(axis, (angle * Math.min(1, Math.max(0, t))) / ms), from),
    );
}

/**
 * A hop under gravity from `a` to `b` (both lying flat, so turning about the vertical keeps
 * the lowest point on or above the felt), over [t0, t0 + ms].
 */
function hop(a: Pose, b: Pose, t0: number, ms: number, over = 0): Seg {
  const T = ms / 1000;
  const v: Vec3 = [
    (b.p[0] - a.p[0]) / T,
    (b.p[1] - a.p[1]) / T + 0.5 * G * T,
    (b.p[2] - a.p[2]) / T,
  ];
  const q = turn(a.q, b.q, ms);
  return {
    kind: "script",
    t0,
    t1: t0 + ms,
    at: (t) => {
      const tau = Math.min(T, Math.max(0, (t - t0) / 1000));
      return {
        p: [
          a.p[0] + v[0] * tau,
          // `over`: lifted higher by hand, to pass over the other die.
          a.p[1] +
            v[1] * tau -
            0.5 * G * tau * tau +
            over * 4 * (tau / T) * (1 - tau / T),
          a.p[2] + v[2] * tau,
        ],
        q: q(t - t0),
      };
    },
  };
}

const still = (pose: Pose, t0: number, t1: number, opacity = 1): Seg => ({
  kind: "script",
  t0,
  t1,
  at: () => ({ p: pose.p, q: pose.q, opacity }),
});

/** A plan that waits (the reply is not in yet): the given segments, nothing settled. */
function pending(segs: [Seg[], Seg[]], offset: Vec3 = [0, 0, 0]): Placed {
  const dice = segs.map((s) => ({
    segs: s,
    swapAt: null,
    S1: null,
    restAt: null,
    goneAt: null,
  })) as [DiePlan, DiePlan];
  return {
    dice,
    settleFrom: null,
    restAt: null,
    goneAt: null,
    firstContact: null,
    cues: [],
    propOffset: offset,
    validUntil: Infinity,
  };
}

/**
 * The hand's flick, from a die lying at `pose` to the flight state `fly`: height a·τ² + b·τ³
 * (lifting clear before the spin can tip a corner into the felt), horizontal speed and spin
 * ramping up, so position, velocity, orientation and spin all match the flight at release.
 */
function flick(pose: Pose, fly: State): { seg: Seg; launch: State } {
  const T = FLICK_MS / 1000;
  const lift = Math.max(0.9, (fly.v[1] * T) / 3 + 0.25);
  const a = (3 * lift - fly.v[1] * T) / (T * T);
  const b = (fly.v[1] * T - 2 * lift) / (T * T * T);
  const spin = len(fly.w);
  const axis = scale(fly.w, 1 / spin);
  const at = (ms: number) => {
    const tau = Math.min(T, Math.max(0, ms / 1000));
    const q = normalizeQ(
      mul(axisAngle(axis, (spin * tau ** 3) / (3 * T * T)), pose.q),
    );
    const p: Vec3 = [
      pose.p[0] + (fly.v[0] * tau * tau) / (2 * T),
      pose.p[1] + a * tau * tau + b * tau ** 3,
      pose.p[2] + (fly.v[2] * tau * tau) / (2 * T),
    ];
    return { p, q };
  };
  const end = at(FLICK_MS);
  return {
    seg: { kind: "script", t0: 0, t1: FLICK_MS, at },
    launch: { p: end.p, q: end.q, v: fly.v, w: fly.w },
  };
}

/**
 * Which side each die goes to (−1 left, +1 right): the side it is on now, so scripted moves
 * (a flick, a lift, a hop into a seat) never make the two cross.
 */
export function sidesOf(rest: [Pose, Pose]): [-1 | 1, -1 | 1] {
  return rest[0].p[0] <= rest[1].p[0] ? [-1, 1] : [1, -1];
}

/** Where the dice lie before the throw: the last throw's rest, or the default spots. */
export function restPoses(th: Throw): [Pose, Pose] {
  if (th.rest) return th.rest;
  return [0, 1].map((i) => ({
    p: REST[i]!,
    q: mul(
      fromEulerDeg([0, REST_YAW[i]!, 0]),
      orientationFor(th.from?.[i] ?? (i ? 3 : 5), 0),
    ),
  })) as [Pose, Pose];
}

/** A spin about the horizontal axis across `v` (or a random one), fast enough to steer under. */
function tumble(v: Vec3, r: () => number, top = 0.6): Vec3 {
  const h = Math.hypot(v[0], v[2]);
  const across =
    h > 0.3 ? unit(cross(UP, [v[0], 0, v[2]])) : unit([1, 0, r() - 0.5]);
  const sign = r() < top ? 1 : -1;
  const axis = unit([
    sign * across[0] + (r() - 0.5) * 0.5,
    (r() - 0.5) * 0.5,
    sign * across[2] + (r() - 0.5) * 0.5,
  ]);
  return scale(axis, SWAP_SPIN * (1.12 + 0.35 * r()));
}

/**
 * The spin dice leave the hand with: from how fast the hand moved (a fling spins hard, a
 * gentle drop hardly at all), about the axis across the motion. A slow die cannot be steered
 * (MD-0010), so its first bounce stays lively, spins it up, and it is steered in that hop.
 */
function handSpin(v: Vec3, r: () => number): Vec3 {
  const speed = Math.hypot(v[0], v[1], v[2]);
  const rate = Math.min(SWAP_SPIN * 1.45, 2 + speed * 2.6);
  const h = Math.hypot(v[0], v[2]);
  const across =
    h > 0.3 ? unit(cross(UP, [v[0], 0, v[2]])) : unit([1, 0, r() - 0.5]);
  const axis = unit([
    across[0] + (r() - 0.5) * 0.4,
    (r() - 0.5) * 0.4,
    across[2] + (r() - 0.5) * 0.4,
  ]);
  return scale(axis, rate);
}

/** Where the reply stands for a throw: the time it came (or failed), or null. */
const replyOf = (th: Throw) =>
  th.faces && th.resultAt !== null ? th.resultAt : null;

/** Quick Drop: both dice tossed off the felt (or launched from the Roll button across the chat bubbles). */
function plannedToss(th: Throw, full: boolean): Placed {
  const rest = restPoses(th);
  const r = rng(th.seed * 7 + 3);
  const k = Math.sqrt(th.energy);
  const b = th.bounds;
  const isRect = b?.kind === "rect";
  const flicks = rest.map((pose, i) => {
    const vy = (isRect ? 10.5 + 2.5 * r() : 8.5 + 2 * r()) * k;
    let target: Vec3;
    if (isRect) {
      const cx = (b.minX + b.maxX) / 2;
      const cz = (b.minZ + b.maxZ) / 2;
      const halfW = (b.maxX - b.minX) / 2;
      const halfH = (b.maxZ - b.minZ) / 2;
      target = [
        cx +
          sidesOf(rest)[i]! * Math.min(1.6, halfW * 0.34) * (0.7 + 0.5 * r()),
        0,
        cz - halfH * (0.05 + 0.25 * r()),
      ];
    } else {
      target = [sidesOf(rest)[i]! * (0.85 + 0.3 * r()), 0, -0.2 - 0.6 * r()];
    }
    // The time to fall from the release height (flick lift ≈ 0.9) back to the floor, and the
    // horizontal speed that reaches the spot in that time.
    const T = (vy + Math.sqrt(vy * vy + 2 * G * 0.9)) / G;
    let vx = (target[0] - pose.p[0]) / T;
    let vz = (target[2] - pose.p[2]) / T;
    const maxH = isRect ? 6.5 : 3.5;
    const h = Math.hypot(vx, vz);
    if (h > maxH) {
      vx *= maxH / h;
      vz *= maxH / h;
    }
    const v: Vec3 = [vx, vy, vz];
    return flick(pose, { p: pose.p, q: pose.q, v, w: tumble(v, r) });
  });
  if (!full && replyOf(th) === null && th.failedAt === null)
    return {
      ...pending([[flicks[0]!.seg], [flicks[1]!.seg]]),
      validUntil: FLICK_MS,
    };
  return {
    ...planThrow({
      seed: th.seed,
      replyAt: replyOf(th),
      faces: th.faces,
      failedAt: th.failedAt,
      launch: [flicks[0]!.launch, flicks[1]!.launch],
      launchAt: FLICK_MS,
      before: [[flicks[0]!.seg], [flicks[1]!.seg]],
      bounds: th.bounds,
    }),
    propOffset: [0, 0, 0],
    validUntil: Infinity,
  };
}

/** Grab & Drop: held where the player let go, then falling with the speed they had. */
/** A key press picks the dice up (this long) before letting go. */
export const LIFT_MS = 200;

function plannedRelease(th: Throw, full: boolean): Placed {
  const rest = restPoses(th);
  // A key press: lifted from where the dice lie to the hand's height, then let go.
  if (th.releasedAt === undefined && !th.grab) {
    const r = rng(th.seed * 13 + 5);
    // To the hand's height above the middle, the pair kept along the line it lay on, so
    // the dice draw no closer than they may (1.56 apart) and never cross.
    const dir = across(rest);
    const rawMid = scale(add(rest[0].p, rest[1].p), 0.5);
    const mid: Vec3 =
      th.bounds?.kind === "rect"
        ? [
            Math.max(
              th.bounds.minX + 1.2,
              Math.min(th.bounds.maxX - 1.2, rawMid[0]),
            ),
            rawMid[1],
            Math.max(
              th.bounds.minZ + 1.2,
              Math.min(th.bounds.maxZ - 1.2, rawMid[2]),
            ),
          ]
        : within(rawMid, 1.6);
    const spot = (i: number): Vec3 => [
      mid[0] + dir[0] * (i ? 0.78 : -0.78),
      DEFAULT_GRAB.at[i as 0 | 1][1],
      mid[2] + dir[2] * (i ? 0.78 : -0.78),
    ];
    const lift = [0, 1].map((i) => {
      const from = rest[i]!;
      const to = spot(i);
      return {
        kind: "script" as const,
        t0: 0,
        t1: LIFT_MS,
        at: (t: number) => {
          const u = Math.min(1, Math.max(0, t / LIFT_MS));
          const e = u * u * (3 - 2 * u);
          return {
            p: [
              from.p[0] + (to[0] - from.p[0]) * e,
              from.p[1] + (to[1] - from.p[1]) * e,
              from.p[2] + (to[2] - from.p[2]) * e,
            ] as Vec3,
            q: from.q,
          };
        },
      };
    });
    if (!full && replyOf(th) === null && th.failedAt === null)
      return { ...pending([[lift[0]!], [lift[1]!]]), validUntil: LIFT_MS };
    const launch = [0, 1].map((i) => ({
      p: spot(i),
      q: rest[i]!.q,
      v: [0, 0, 0] as Vec3,
      w: handSpin([0, 0, 0], r),
    })) as [State, State];
    return {
      ...planThrow({
        seed: th.seed,
        replyAt: replyOf(th),
        faces: th.faces,
        failedAt: th.failedAt,
        launch,
        launchAt: LIFT_MS,
        before: [[lift[0]!], [lift[1]!]],
        bounds: th.bounds,
      }),
      propOffset: [0, 0, 0],
      validUntil: Infinity,
    };
  }
  const g = th.grab ?? DEFAULT_GRAB;
  const held = [0, 1].map((i) => ({
    // As the hand has them (the renderer keeps held dice over the felt).
    p: g.at[i as 0 | 1],
    q: g.rot?.[i as 0 | 1] ?? rest[i]!.q,
  }));
  if (th.releasedAt === null)
    return pending([
      [still(held[0]!, 0, Infinity)],
      [still(held[1]!, 0, Infinity)],
    ]);
  const at = th.releasedAt ?? 0;
  const r = rng(th.seed * 13 + 5);
  const launch = held.map((h, i) => {
    const v = clampVelocity(g.vel[i as 0 | 1], th.bounds);
    return { p: h.p, q: h.q, v, w: handSpin(v, r) };
  }) as [State, State];
  return {
    ...planThrow({
      seed: th.seed,
      replyAt: replyOf(th),
      faces: th.faces,
      failedAt: th.failedAt,
      launch,
      launchAt: at,
      before: [[still(held[0]!, 0, at)], [still(held[1]!, 0, at)]],
      bounds: th.bounds,
    }),
    propOffset: [0, 0, 0],
    validUntil: Infinity,
  };
}

/** The keyframed props' exit: the first loop boundary after the reply (or failure). */
function exitOf(effect: DiceEffect, th: Throw): number | null {
  const ready = replyOf(th) ?? th.failedAt;
  return ready === null ? null : exitTime(effect, ready);
}

/** A horizontal unit vector from die 0 to die 1 (or across, if they are on top of each other). */
function across(rest: [Pose, Pose]): Vec3 {
  const d = unit([rest[1].p[0] - rest[0].p[0], 0, rest[1].p[2] - rest[0].p[2]]);
  return len(d) > 0.5 ? d : [1, 0, 0];
}

/** Keeps a point within `r` of the tray's centre. */
function within(p: Vec3, r: number): Vec3 {
  const h = Math.hypot(p[0], p[2]);
  return h > r ? [(p[0] * r) / h, p[1], (p[2] * r) / h] : p;
}

/**
 * A die lying at `final`, revealed leaning on an edge (`lean` radians, towards `dir`) and
 * tipping flat from `from` (ms): the end of a settle.
 */
function rocking(final: Pose, dir: Vec3, lean: number, from: number): Seg[] {
  const u = unit(cross(dir, UP));
  // The bottom edge's rounding: turning about its axis keeps the edge on the felt.
  const pivot: Vec3 = [
    final.p[0] + dir[0] * (0.5 - ROUND),
    ROUND,
    final.p[2] + dir[2] * (0.5 - ROUND),
  ];
  const back = axisAngle(u, -lean);
  const p0 = add(pivot, rotate(back, sub(final.p, pivot)));
  const q0 = normalizeQ(mul(back, final.q));
  const tipMs = 60 + 180 * (lean / (Math.PI / 4));
  const rock = lean * 0.12;
  return [
    still({ p: p0, q: q0 }, -Infinity, from),
    {
      kind: "tip",
      t0: from,
      t1: from + tipMs + 90,
      p0,
      q0,
      pivot,
      axis: u,
      angle: lean,
      slide: [0, 0, 0],
      lift: 0,
      tipMs,
      rock,
    },
    {
      kind: "rest",
      t0: from + tipMs + 90,
      t1: Infinity,
      p: final.p,
      q: final.q,
    },
  ];
}

/** Cup Slam: hop together, hidden under the cup, revealed elsewhere still rocking. */
function plannedCup(effect: DiceEffect, th: Throw): Placed {
  const rest = restPoses(th);
  const r = rng(th.seed * 17 + 9);
  // The cup comes down where the dice are (its outer radius is 1.93).
  const mid = within(scale(add(rest[0].p, rest[1].p), 0.5), TRAY_RADIUS - 2.05);
  const c: Vec3 = [mid[0], 0, mid[2]];
  const dir = across(rest);
  const hopEnd = CUP_HOP_END * CUP_WINDUP;
  const cover = CUP_COVER * CUP_WINDUP;
  const gathered = [0, 1].map((i) => ({
    p: add(c, [dir[0] * (i ? 0.8 : -0.8), 0.5, dir[2] * (i ? 0.8 : -0.8)]),
    q: normalizeQ(mul(axisAngle(UP, (r() - 0.5) * 0.6), flatten(rest[i]!.q))),
  }));
  const before = [0, 1].map((i) => [
    hop(rest[i]!, gathered[i]!, 0, hopEnd),
    still(gathered[i]!, hopEnd, cover),
  ]) as [Seg[], Seg[]];
  const exitAt = exitOf(effect, th);
  const hiddenUntil = (to: number) =>
    before.map((b, i) => [
      ...b,
      {
        kind: "hidden" as const,
        t0: cover,
        t1: to,
        p: gathered[i]!.p,
        q: gathered[i]!.q,
      },
    ]) as [Seg[], Seg[]];
  if (exitAt === null) return pending(hiddenUntil(Infinity), c);
  if (replyOf(th) === null) {
    // Failed: the cup lifts on nothing.
    const plan = pending(hiddenUntil(Infinity), c);
    for (const d of plan.dice) d.goneAt = exitAt;
    return { ...plan, goneAt: exitAt + effect.fizzle.duration };
  }
  // Revealed at new spots inside the cup, each leaning on an edge and tipping flat as the
  // cup lifts. Steered while hidden.
  const a = (r() - 0.5) * Math.PI;
  const dir2: Vec3 = [
    dir[0] * Math.cos(a) - dir[2] * Math.sin(a),
    0,
    dir[0] * Math.sin(a) + dir[2] * Math.cos(a),
  ];
  const from = exitAt + CUP_TIP_FROM * CUP_LANDING;
  const segs = hiddenUntil(exitAt).map((b, i) => {
    const final = {
      p: add(c, [dir2[0] * (i ? 0.8 : -0.8), 0.5, dir2[2] * (i ? 0.8 : -0.8)]),
      q: normalizeQ(mul(axisAngle(UP, r() * Math.PI * 2), gathered[i]!.q)),
    };
    // Leaning on one of its bottom edges: square to one of its own sides.
    const lean = 0.14 + 0.12 * r();
    const sides = [
      rotate(final.q, [1, 0, 0]),
      rotate(final.q, [0, 0, 1]),
      rotate(final.q, [0, 1, 0]),
    ].filter((v) => Math.abs(v[1]) < 0.5);
    const side = sides[Math.floor(r() * sides.length)]!;
    const sgn = r() < 0.5 ? 1 : -1;
    const tip = rocking(
      final,
      unit([side[0] * sgn, 0, side[2] * sgn]),
      lean,
      from,
    );
    tip[0] = { ...tip[0]!, t0: exitAt } as Seg;
    return [...b, ...tip];
  }) as [Seg[], Seg[]];
  const dice = segs.map((s) => ({
    segs: s,
    swapAt: exitAt,
    S1: null,
    restAt: null,
    goneAt: null,
  })) as [DiePlan, DiePlan];
  const plan = finish(dice, th.faces, null, [], exitAt, null);
  return { ...plan, propOffset: c, validUntil: Infinity };
}

/** Rune Circle: lifted by magic, hovering and spinning; let go, they fall and settle. */
function plannedHover(effect: DiceEffect, th: Throw): Placed {
  const rest = restPoses(th);
  const w = effect.windup.duration;
  const p = effect.loops[0].duration;
  // The ring is drawn under the dice; they gather above it as they rise.
  const mid = within(scale(add(rest[0].p, rest[1].p), 0.5), 1.0);
  const c: Vec3 = [mid[0], 0, mid[2]];
  const dir = across(rest);
  const float = [0, 1].map(
    (i) =>
      [
        c[0] + dir[0] * (i ? 0.78 : -0.78),
        FLOAT_HEIGHT[i]!,
        c[2] + dir[2] * (i ? 0.78 : -0.78),
      ] as Vec3,
  );
  const axes = HOVER_AXES.map(unit);
  // Spin: ramps up over the windup, then eases between levels over 200 ms at the loop
  // boundaries where the wait gets louder. Its angle is the integral, so it never jumps.
  const cycleAfter = (ms: number) => w + Math.ceil((ms - w) / p - 1e-9) * p;
  const steps = [cycleAfter(ESCALATE_AT[0]), cycleAfter(ESCALATE_AT[1])];
  const rate = HOVER_SPIN.map((k) => k * SWAP_SPIN);
  const omega = (t: number) => {
    if (t < w) return (rate[0]! * t) / w;
    let o = rate[0]!;
    for (const [k, at] of steps.entries())
      if (t > at) o += (rate[k + 1]! - rate[k]!) * Math.min(1, (t - at) / 200);
    return o;
  };
  const angleAt = (t: number) => {
    // ∫ω: exact for the ramps and plateaus, summed piecewise.
    if (t <= w) return (rate[0]! * t * t) / (2 * w) / 1000;
    let a = (rate[0]! * w) / 2 / 1000;
    let o = rate[0]!;
    let x = w;
    for (const [k, at] of steps.entries()) {
      if (t <= at) break;
      a += (o * (at - x)) / 1000;
      const end = Math.min(t, at + 200);
      const o2 = rate[k + 1]!;
      const f = (end - at) / 200;
      a += ((o + (o + (o2 - o) * f)) / 2) * ((end - at) / 1000);
      o = o + (o2 - o) * f;
      x = end;
      if (t <= at + 200) return a;
    }
    return a + (o * (t - x)) / 1000;
  };
  const level = (t: number) => (t >= steps[1]! ? 2 : t >= steps[0]! ? 1 : 0);
  const hoverAt = (i: number) => (t: number) => {
    let pos: Vec3;
    if (t < w) {
      const s = t / w;
      const e = s * s * (3 - 2 * s);
      pos = add(rest[i]!.p, scale(sub(float[i]!, rest[i]!.p), e));
    } else {
      const cyc = Math.floor((t - w) / p);
      const ph = (t - w - cyc * p) / p;
      const bob = HOVER_BOB[level(w + cyc * p)]!;
      pos = [
        float[i]![0],
        float[i]![1] + bob * Math.sin(Math.PI * ph) ** 2,
        float[i]![2],
      ];
    }
    const q = normalizeQ(mul(axisAngle(axes[i]!, angleAt(t)), rest[i]!.q));
    return { p: pos, q };
  };
  const exitAt = exitOf(effect, th);
  if (exitAt === null)
    return pending(
      [0, 1].map((i) => [
        { kind: "script", t0: 0, t1: Infinity, at: hoverAt(i) },
      ]) as [Seg[], Seg[]],
      c,
    );
  const before = [0, 1].map((i) => [
    { kind: "script", t0: 0, t1: exitAt, at: hoverAt(i) },
  ]) as [Seg[], Seg[]];
  if (replyOf(th) === null) {
    // Failed: the dice drift back towards the player and fade.
    const segs = before.map((b, i) => {
      const from = hoverAt(i)(exitAt);
      const to: Vec3 = [from.p[0], 2.6, 5.4];
      return [
        ...b,
        {
          kind: "script" as const,
          t0: exitAt,
          t1: exitAt + 600,
          at: (t: number) => {
            const s = Math.min(1, (t - exitAt) / 600);
            const e = s * s * s;
            const h = hoverAt(i)(t);
            return {
              p: add(from.p, scale(sub(to, from.p), e)),
              q: h.q,
              opacity: 1 - e,
            };
          },
        },
        {
          kind: "hidden" as const,
          t0: exitAt + 600,
          t1: Infinity,
          p: to,
          q: from.q,
        },
      ];
    }) as [Seg[], Seg[]];
    const plan = pending(segs, c);
    for (const d of plan.dice) d.goneAt = exitAt + 600;
    return { ...plan, goneAt: exitAt + 600 };
  }
  // Let go at a loop boundary (the bob is at rest there) with a little push apart, different
  // every throw; the spin carries on.
  const r = rng(th.seed * 23 + 7);
  const launch = [0, 1].map((i) => {
    const h = hoverAt(i)(exitAt);
    const out = (i ? 1 : -1) * (0.6 + 0.9 * r());
    const v: Vec3 = [
      dir[0] * out + (r() - 0.5) * 1.2,
      1 + r(),
      dir[2] * out + (r() - 0.5) * 1.2,
    ];
    return { p: h.p, q: h.q, v, w: scale(axes[i]!, omega(exitAt)) };
  }) as [State, State];
  return {
    ...planThrow({
      seed: th.seed,
      replyAt: replyOf(th),
      faces: th.faces,
      failedAt: th.failedAt,
      launch,
      launchAt: exitAt,
      before,
    }),
    propOffset: c,
    validUntil: Infinity,
  };
}

/** Spoon Catapult: into the bowl, flung out of sight, dropped back in once the reply is in. */
function plannedSpoon(effect: DiceEffect, th: Throw): Placed {
  const rest = restPoses(th);
  const r = rng(th.seed * 19 + 11);
  // The bowl (about 1.8 × 1.15) goes in front of the dice, wholly on the felt.
  const mid = scale(add(rest[0].p, rest[1].p), 0.5);
  let bowl: Vec3 = [mid[0], 0, mid[2] + 1.9];
  for (let n = 0; n < 60; n++) {
    let out = false;
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      const x = bowl[0] + Math.cos(a) * 1.85;
      const z = bowl[2] + Math.sin(a) * 1.2;
      if (Math.hypot(x, z) > TRAY_RADIUS - 0.1) out = true;
    }
    // The hinge behind the bowl must be on the felt too.
    if (Math.hypot(bowl[0], bowl[2] - 1.55) > TRAY_RADIUS - 0.4) out = true;
    if (!out) break;
    bowl = [bowl[0] * 0.93, 0, bowl[2] * 0.93];
  }
  const offset: Vec3 = [bowl[0], 0, bowl[2] - 1.55];
  const pivot = add(PIVOT, offset);
  // A negative turn about X: the bowl (towards +z from the hinge) swings up.
  const arm = (ms: number) =>
    axisAngle(
      [1, 0, 0],
      (-armAngle(Math.min(1, ms / SPOON_WINDUP)) * Math.PI) / 180,
    );
  // Seats by the shorter total hop (so the two hops never cross), taken one after the
  // other, the nearer die first.
  const seatFlat = (k: 0 | 1) => add(pivot, SEAT[k]);
  const far = (i: number, k: 0 | 1) =>
    Math.hypot(rest[i]!.p[0] - seatFlat(k)[0], rest[i]!.p[2] - seatFlat(k)[2]);
  const seatOf: [0 | 1, 0 | 1] =
    far(0, 0) + far(1, 1) <= far(0, 1) + far(1, 0) ? [0, 1] : [1, 0];
  const nearer = far(0, seatOf[0]) <= far(1, seatOf[1]) ? 0 : 1;
  const seatAt = (i: number, ms: number) =>
    add(pivot, rotate(arm(ms), SEAT[seatOf[i as 0 | 1]]));
  // Squared up in the bowl, so no corner leaves it.
  const seated = [0, 1].map((i) => {
    const f = flatten(rest[i]!.q);
    const x = rotate(f, [1, 0, 0]);
    const z = rotate(f, [0, 0, 1]);
    const side = Math.abs(x[1]) < Math.abs(z[1]) ? x : z;
    const yaw = Math.atan2(side[2], side[0]);
    const snap = Math.round(yaw / (Math.PI / 2)) * (Math.PI / 2);
    return {
      p: seatAt(i, 0),
      q: normalizeQ(mul(axisAngle(UP, yaw - snap), f)),
    };
  });
  const hopEnd = HOP_END * SPOON_WINDUP;
  const rel = RELEASE * SPOON_WINDUP;
  // Released at the arm's speed: velocity and spin measured from the arm's motion.
  // Released from the bowl: its lip kicks the die up (a contact), slightly back and apart;
  // the arm's turn carries over as the spin.
  const launchOf = (i: number): State => {
    const dt = 1;
    const da =
      ((armAngle((rel + dt) / SPOON_WINDUP) -
        armAngle((rel - dt) / SPOON_WINDUP)) *
        Math.PI) /
      180 /
      ((2 * dt) / 1000);
    const v: Vec3 = [
      (SEAT[seatOf[i as 0 | 1]][0] < 0 ? -1 : 1) * (0.3 + 0.6 * r()),
      27 + 3 * r(),
      -(1.5 + 1.5 * r()),
    ];
    return {
      p: seatAt(i, rel),
      q: normalizeQ(mul(arm(rel), seated[i]!.q)),
      v,
      w: [-da, (r() - 0.5) * 6, (r() - 0.5) * 6],
    };
  };
  // One hop after the other; the order (and, if both orders would touch, a hop lifted over
  // the other die) chosen so the dice never meet on the way in.
  const hopsFor = (first: number, over: number) =>
    [0, 1].map((i) =>
      i === first
        ? [
            hop(rest[i]!, seated[i]!, 0, hopEnd / 2),
            still(seated[i]!, hopEnd / 2, hopEnd),
          ]
        : [
            still(rest[i]!, 0, hopEnd / 2),
            hop(rest[i]!, seated[i]!, hopEnd / 2, hopEnd / 2, over),
          ],
    );
  const clearOf = (h: Seg[][]) => {
    for (let t = 0; t <= hopEnd; t += 2) {
      const [a, b] = h.map((segs) => {
        const seg = segs.find((g) => t < g.t1) ?? segs[segs.length - 1]!;
        return (seg as Extract<Seg, { kind: "script" }>).at(t);
      });
      if (contact(a!.p, a!.q, b!.p, b!.q, 1.03, 1.03).depth > 0) return false;
    }
    return true;
  };
  const hops =
    [
      hopsFor(nearer, 0),
      hopsFor(1 - nearer, 0),
      hopsFor(nearer, 1.7),
      hopsFor(1 - nearer, 1.7),
    ].find(clearOf) ?? hopsFor(nearer, 1.7);
  const before = [0, 1].map((i) => {
    const up = launchOf(i);
    // Out of sight once well above the board.
    let out = 0;
    for (let x = 0; x < 2000; x += 2) {
      out = x;
      if (fly(up, x / 1000).p[1] > 7.5) break;
    }
    const gone = fly(up, out / 1000);
    return [
      ...hops[i]!,
      {
        kind: "script" as const,
        t0: hopEnd,
        t1: rel,
        at: (t: number) => ({
          p: seatAt(i, t),
          q: normalizeQ(mul(arm(t), seated[i]!.q)),
        }),
      },
      {
        kind: "script" as const,
        t0: rel,
        t1: rel + out,
        at: (t: number) => {
          const s = fly(up, (t - rel) / 1000);
          return { p: s.p, q: s.q };
        },
      },
      {
        kind: "hidden" as const,
        t0: rel + out,
        t1: Infinity,
        p: gone.p,
        q: gone.q,
      },
    ];
  }) as [Seg[], Seg[]];
  const exitAt = exitOf(effect, th);
  if (exitAt === null || replyOf(th) === null) {
    const plan = pending(before, offset);
    if (exitAt !== null) {
      for (const d of plan.dice) d.goneAt = exitAt;
      return { ...plan, goneAt: exitAt + effect.fizzle.duration };
    }
    return plan;
  }
  // Back in from high above (its shadow fades in as it falls), steered out of sight, spinning: at the exit, or once both dice are
  // out of sight if that is later.
  const outAt = Math.max(
    ...before.map((b) => (b[b.length - 1] as { t0: number }).t0),
  );
  const back = Math.max(exitAt, outAt + 50);
  for (const b of before) (b[b.length - 1] as { t1: number }).t1 = back;
  const launch = [0, 1].map((i) => {
    const spot: Vec3 = [(i ? 1 : -1) * (0.8 + 0.3 * r()), 8, -0.5 + 0.8 * r()];
    const v: Vec3 = [(r() - 0.5) * 0.8, -2.5, (r() - 0.5) * 0.8];
    const last = before[i]![before[i]!.length - 1] as { q: Quat };
    return { p: spot, q: last.q, v, w: tumble([1, 0, 0], r) };
  }) as [State, State];
  return {
    ...planThrow({
      seed: th.seed,
      replyAt: replyOf(th),
      faces: th.faces,
      failedAt: th.failedAt,
      launch,
      launchAt: back,
      before,
    }),
    propOffset: offset,
    validUntil: Infinity,
  };
}

const cache = new WeakMap<Throw, Placed>();

/** The plan for a throw, made once per throw state. */
export function planFor(effect: DiceEffect, th: Throw, t = Infinity): Placed {
  const hit = cache.get(th);
  if (hit && t < hit.validUntil) return hit;
  // Provisional plans cover the scripted start; past it, plan in full.
  const full = hit !== undefined || t === Infinity;
  let plan: Placed;
  switch (effect.physics) {
    case "release":
      plan = plannedRelease(th, full || t >= LIFT_MS);
      break;
    case "cup":
      plan = plannedCup(effect, th);
      break;
    case "hover":
      plan = plannedHover(effect, th);
      break;
    case "spoon":
      plan = plannedSpoon(effect, th);
      break;
    default:
      plan = plannedToss(th, full || t >= FLICK_MS);
  }
  cache.set(th, plan);
  return plan;
}

/** True for effects whose timeline is all physics (no keyframed props to wait for). */
export const physicsOnly = (effect: DiceEffect) =>
  effect.physics === "toss" || effect.physics === "release";

/** The phases of a physical throw, read off its plan. */
export function plannedSchedule(
  plan: ThrowPlan,
  th: Throw,
  t: number,
  escalateAt: readonly [number, number],
): Schedule {
  const exitAt = plan.settleFrom;
  const landingEndsAt = plan.restAt ?? plan.goneAt;
  const base = { exitAt, landingEndsAt };
  if (plan.restAt !== null && t >= plan.restAt)
    return { ...base, phase: "rest", local: 1, level: 0 };
  if (plan.goneAt !== null && t >= plan.goneAt)
    return { ...base, phase: "gone", local: 1, level: 0 };
  if (th.failedAt !== null && t >= th.failedAt) {
    const end = plan.goneAt ?? th.failedAt + 1000;
    return {
      ...base,
      phase: "fizzle",
      local: Math.min(1, (t - th.failedAt) / Math.max(1, end - th.failedAt)),
      level: 0,
    };
  }
  if (plan.settleFrom !== null && t >= plan.settleFrom) {
    const end = plan.restAt ?? plan.settleFrom + 1000;
    return {
      ...base,
      phase: "landing",
      local: Math.min(
        1,
        (t - plan.settleFrom) / Math.max(1, end - plan.settleFrom),
      ),
      level: 0,
    };
  }
  if (plan.firstContact === null || t < plan.firstContact)
    return {
      ...base,
      phase: "windup",
      local: plan.firstContact ? t / plan.firstContact : 0,
      level: 0,
    };
  const level = t >= escalateAt[1] ? 2 : t >= escalateAt[0] ? 1 : 0;
  return { ...base, phase: "loop", local: 0, level };
}

/**
 * An effect with keyframed props (cup, spoon, rune): the props' schedule, held at the end of
 * the landing until the dice have settled too.
 */
export function heldSchedule(
  kf: Schedule,
  plan: ThrowPlan,
  t: number,
): Schedule {
  const end =
    kf.landingEndsAt === null
      ? null
      : Math.max(
          kf.landingEndsAt,
          plan.restAt ?? plan.goneAt ?? kf.landingEndsAt,
        );
  const out = { ...kf, landingEndsAt: end };
  if (kf.phase === "rest" && plan.restAt !== null && t < plan.restAt)
    return { ...out, phase: "landing", local: 1 };
  if (kf.phase === "rest" && plan.restAt === null)
    return { ...out, phase: "landing", local: 1 };
  void restHeight;
  return out;
}
