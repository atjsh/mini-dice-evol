// The sampler (MD-0010): pose = f(effect, throw, time). The dice are rigid bodies whose
// motion is planned once per throw state (physics/); props (cup, spoon, rune ring) follow
// keyframes. Pure: the same inputs give the same frame on every platform.

import {
  type Burst,
  type Cue,
  type DiceEffect,
  type Ease,
  type Key,
  type NodeName,
  type NodeTrack,
  type Phase,
  type PlayBounds,
} from "./effect.ts";
import type { Face } from "./faces.ts";
import {
  axisAngle,
  fromEulerDeg,
  IDENTITY,
  lerp,
  lerpVec,
  mul,
  type Quat,
  type Vec3,
} from "./math.ts";
import { dieAt, type Pose } from "./physics/plan.ts";
import {
  heldSchedule,
  physicsOnly,
  planFor,
  plannedSchedule,
} from "./physics/throws.ts";

/** A throw is over this long at least, so a fast reply never cuts an effect short. */
export const MIN_DWELL = 450;
/** The wait loop gets louder after these times since the throw. */
export const ESCALATE_AT = [1500, 4000] as const;
/** After this, the UI shows "still rolling…". */
export const STILL_ROLLING_AT = 8000;

export interface Throw {
  seed: number;
  /** 0.7–1.3, from the gesture's speed. Changes how hard the dice are thrown, never the result. */
  energy: number;
  /** Milliseconds after the throw began when Intake's reply arrived, or null while waiting. */
  resultAt: number | null;
  faces: [Face, Face] | null;
  /** Milliseconds after the throw began when the request failed, or null. */
  failedAt: number | null;
  /** The faces showing before the throw (used when no resting pose is known). */
  from?: [Face, Face];
  /** Grab & Drop: where each die was let go, how it was turned, and its velocity. */
  grab?: Grab;
  /**
   * Grab & Drop: when the dice were let go (ms after the press, which began the throw), or
   * null while they are still held. Absent: let go at once (a key press).
   */
  releasedAt?: number | null;
  /** Where and how each die lay before the throw (a physical throw ends anywhere). */
  rest?: [Pose, Pose];
  /** Arena bounds; defaults to the circular tray when omitted. */
  bounds?: PlayBounds;
}

export interface Grab {
  at: [Vec3, Vec3];
  vel: [Vec3, Vec3];
  /** How each die was turned in the hand when let go. */
  rot?: [Quat, Quat];
}

/** Where held dice float when the throw starts without a pointer (a key press). */
export const DEFAULT_GRAB: Grab = {
  at: [
    [-0.78, 2.2, 0.4],
    [0.78, 2.3, 0.3],
  ],
  vel: [
    [0, 0, 0],
    [0, 0, 0],
  ],
};

/** Held dice stay over the felt, inside this radius. */
export const BOARD_RADIUS = 2.4;

/** Clamps a release velocity to what a hand can give a die (the walls hold the rest). */
export function clampVelocity(v: Vec3, bounds?: PlayBounds): Vec3 {
  const maxH = bounds?.kind === "rect" ? 14 : 9;
  const h = Math.hypot(v[0], v[2]);
  const k = h > maxH ? maxH / h : 1;
  return [v[0] * k, Math.max(-4, Math.min(6, v[1])), v[2] * k];
}

/** Clamps a held position to the space above the board or chat viewport. */
export function clampHeld(p: Vec3, bounds?: PlayBounds): Vec3 {
  if (bounds?.kind === "rect") {
    const pad = 0.85;
    const minX = Math.min(bounds.minX + pad, (bounds.minX + bounds.maxX) / 2);
    const maxX = Math.max(bounds.maxX - pad, (bounds.minX + bounds.maxX) / 2);
    const minZ = Math.min(bounds.minZ + pad, (bounds.minZ + bounds.maxZ) / 2);
    const maxZ = Math.max(bounds.maxZ - pad, (bounds.minZ + bounds.maxZ) / 2);
    return [
      Math.max(minX, Math.min(maxX, p[0])),
      Math.max(1.4, Math.min(3.6, p[1])),
      Math.max(minZ, Math.min(maxZ, p[2])),
    ];
  }
  const h = Math.hypot(p[0], p[2]);
  const k = h > BOARD_RADIUS ? BOARD_RADIUS / h : 1;
  return [p[0] * k, Math.max(1.2, Math.min(3, p[1])), p[2] * k];
}

export type PhaseName =
  "windup" | "loop" | "landing" | "fizzle" | "rest" | "gone";

export interface Schedule {
  phase: PhaseName;
  /** Position inside the phase, 0–1. */
  local: number;
  /** For "loop": 0, 1 or 2. */
  level: 0 | 1 | 2;
  /** When the wait ends (landing or fizzle starts), once known. */
  exitAt: number | null;
  landingEndsAt: number | null;
}

function levelAt(time: number): 0 | 1 | 2 {
  if (time >= ESCALATE_AT[1]) return 2;
  if (time >= ESCALATE_AT[0]) return 1;
  return 0;
}

/** Keyframed props leave their wait loop at the first cycle boundary after the reply. */
export function exitTime(effect: DiceEffect, readyAt: number): number {
  const w = effect.windup.duration;
  const p = effect.loops[0].duration;
  const earliest = Math.max(readyAt, MIN_DWELL, w);
  return w + Math.ceil((earliest - w) / p - 1e-9) * p;
}

/** The props' timeline: windup, a wait loop, then the landing or fizzle. */
export function keyframeSchedule(
  effect: DiceEffect,
  th: Throw,
  t: number,
): Schedule {
  const w = effect.windup.duration;
  const p = effect.loops[0].duration;
  const ready = th.faces && th.resultAt !== null ? th.resultAt : th.failedAt;
  const exitAt = ready === null ? null : exitTime(effect, ready);
  const endPhase =
    th.faces && th.resultAt !== null ? effect.landing : effect.fizzle;
  const landingEndsAt = exitAt === null ? null : exitAt + endPhase.duration;
  const base = { exitAt, landingEndsAt, level: 0 as const };
  if (t < w) return { ...base, phase: "windup", local: Math.max(0, t) / w };
  if (exitAt === null || t < exitAt) {
    const cycle = Math.floor((t - w) / p);
    const local = (t - w - cycle * p) / p;
    return { ...base, phase: "loop", local, level: levelAt(w + cycle * p) };
  }
  const phase: PhaseName = endPhase === effect.landing ? "landing" : "fizzle";
  if (landingEndsAt !== null && t < landingEndsAt)
    return { ...base, phase, local: (t - exitAt) / endPhase.duration };
  return { ...base, phase: phase === "landing" ? "rest" : "gone", local: 1 };
}

export function schedule(effect: DiceEffect, th: Throw, t: number): Schedule {
  const plan = planFor(effect, th, t);
  if (physicsOnly(effect)) return plannedSchedule(plan, th, t, ESCALATE_AT);
  return heldSchedule(keyframeSchedule(effect, th, t), plan, t);
}

const EASE: Record<Ease, (x: number) => number> = {
  linear: (x) => x,
  in: (x) => x * x * x,
  out: (x) => 1 - (1 - x) ** 3,
  inOut: (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2),
  outBack: (x) => 1 + 2.70158 * (x - 1) ** 3 + 1.70158 * (x - 1) ** 2,
  outBounce: (x) => {
    const n = 7.5625;
    const d = 2.75;
    if (x < 1 / d) return n * x * x;
    if (x < 2 / d) return n * (x -= 1.5 / d) * x + 0.75;
    if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + 0.9375;
    return n * (x -= 2.625 / d) * x + 0.984375;
  },
};

function sampleKeys<T>(
  keys: Key<T>[],
  t: number,
  mix: (a: T, b: T, k: number) => T,
): T {
  const first = keys[0];
  if (!first) throw new Error("empty track");
  if (t <= first.t) return first.v;
  for (let i = 1; i < keys.length; i++) {
    const b = keys[i]!;
    if (t <= b.t) {
      const a = keys[i - 1]!;
      const k = b.t === a.t ? 1 : (t - a.t) / (b.t - a.t);
      return mix(a.v, b.v, EASE[b.ease ?? "inOut"](k));
    }
  }
  return keys[keys.length - 1]!.v;
}

export interface NodePose {
  position: Vec3;
  rotation: Quat;
  scale: number;
  opacity: number;
  /** True when a track in the current phase placed this node. */
  animated: boolean;
}

const ZERO: Vec3 = [0, 0, 0];

/** A prop's pose from its keyframes. */
function pose(
  effect: DiceEffect,
  phase: Phase | null,
  local: number,
  node: NodeName,
): NodePose {
  const base = effect.base[node] ?? {};
  const track: NodeTrack | undefined = phase?.tracks.find(
    (tr) => tr.node === node,
  );
  let position = base.position ?? ZERO;
  let euler = base.rotation ?? ZERO;
  let scale = base.scale ?? 1;
  let opacity = base.opacity ?? 1;
  if (track?.position) position = sampleKeys(track.position, local, lerpVec);
  if (track?.rotation) euler = sampleKeys(track.rotation, local, lerpVec);
  if (track?.scale) scale = sampleKeys(track.scale, local, lerp);
  if (track?.opacity) opacity = sampleKeys(track.opacity, local, lerp);
  let rotation = fromEulerDeg(euler);
  for (const spin of phase?.spins ?? []) {
    if (spin.node === node)
      rotation = mul(
        rotation,
        axisAngle(spin.axis, spin.turns * local * 2 * Math.PI),
      );
  }
  return { position, rotation, scale, opacity, animated: Boolean(track) };
}

export interface Frame {
  schedule: Schedule;
  nodes: Record<NodeName, NodePose>;
  /** Final orientation of each die: its physical turn · S (the steering, MD-0010). */
  dice: [Quat, Quat];
}

const PROPS: NodeName[] = ["cup", "spoon", "rune", "shadow0", "shadow1"];

function phaseFor(effect: DiceEffect, s: Schedule): Phase | null {
  switch (s.phase) {
    case "windup":
      return effect.windup;
    case "loop":
      return effect.loops[s.level];
    case "landing":
    case "rest":
      return effect.landing;
    case "fizzle":
    case "gone":
      return effect.fizzle;
  }
}

export function sample(effect: DiceEffect, th: Throw, t: number): Frame {
  const s = schedule(effect, th, t);
  const phase = phaseFor(effect, s);
  const plan = planFor(effect, th, t);
  const nodes = {} as Record<NodeName, NodePose>;
  for (const n of PROPS) {
    const p = pose(effect, phase, s.local, n);
    // Props stand where the dice are (the cup over them, the spoon in front, the ring below).
    const o = plan.propOffset;
    nodes[n] = {
      ...p,
      position: [
        p.position[0] + o[0],
        p.position[1] + o[1],
        p.position[2] + o[2],
      ],
    };
  }
  const dice = [0, 1].map((i) => {
    const d = dieAt(plan.dice[i as 0 | 1], t);
    nodes[i ? "die1" : "die0"] = {
      position: d.p,
      rotation: d.q,
      scale: 1,
      opacity: d.opacity,
      animated: true,
    };
    return d.drawn;
  }) as [Quat, Quat];
  return { schedule: s, nodes, dice };
}

export interface TimedCue {
  at: number;
  name: string;
  level: 0 | 1 | 2;
}

export interface TimedBurst extends Burst {
  at3: Vec3;
  atMs: number;
}

/** Cues that fall in (from, to], in order: the props' keyframed cues and the dice's contacts. */
export function cuesBetween(
  effect: DiceEffect,
  th: Throw,
  from: number,
  to: number,
): TimedCue[] {
  const out: TimedCue[] = [];
  for (const c of planFor(effect, th, to).cues)
    if (c.at > from && c.at <= to) out.push(c);
  if (physicsOnly(effect)) {
    if (from < 0 && to >= 0) out.push({ at: 0, name: "toss", level: 0 });
    return out.sort((a, b) => a.at - b.at);
  }
  const w = effect.windup.duration;
  const p = effect.loops[0].duration;
  const push = (
    cues: Cue[] | undefined,
    start: number,
    dur: number,
    level: 0 | 1 | 2,
  ) => {
    for (const c of cues ?? []) {
      const at = start + c.t * dur;
      if (at > from && at <= to) out.push({ at, name: c.name, level });
    }
  };
  push(effect.windup.cues, 0, w, 0);
  const sEnd = keyframeSchedule(effect, th, to);
  const loopEnd = sEnd.exitAt ?? to;
  for (
    let c = Math.max(0, Math.floor((from - w) / p));
    w + c * p < Math.min(to, loopEnd) + 1e-9;
    c++
  ) {
    const start = w + c * p;
    const level = levelAt(start);
    push(effect.loops[level].cues, start, p, level);
  }
  if (sEnd.exitAt !== null) {
    const endPhase =
      th.faces && th.resultAt !== null ? effect.landing : effect.fizzle;
    push(endPhase.cues, sEnd.exitAt, endPhase.duration, 0);
  }
  return out.sort((a, b) => a.at - b.at);
}

export function burstsBetween(
  effect: DiceEffect,
  th: Throw,
  from: number,
  to: number,
): TimedBurst[] {
  if (physicsOnly(effect)) return [];
  const s = keyframeSchedule(effect, th, to);
  const o = planFor(effect, th, to).propOffset;
  const out: TimedBurst[] = [];
  const add = (phase: Phase, start: number) => {
    for (const b of phase.bursts ?? []) {
      const atMs = start + b.t * phase.duration;
      if (atMs > from && atMs <= to)
        out.push({
          ...b,
          at3: [b.at[0] + o[0], b.at[1] + o[1], b.at[2] + o[2]],
          atMs,
        });
    }
  };
  add(effect.windup, 0);
  if (s.exitAt !== null)
    add(
      th.faces && th.resultAt !== null ? effect.landing : effect.fizzle,
      s.exitAt,
    );
  return out;
}

export { IDENTITY };
