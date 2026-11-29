import {
  REST_YAW,
  type Burst,
  type Cue,
  type DiceEffect,
  type Ease,
  type Key,
  type NodeName,
  type NodeTrack,
  type Phase,
} from "./effect.ts";
import { orientationFor, type Face } from "./faces.ts";
import {
  axisAngle,
  fromEulerDeg,
  IDENTITY,
  lerp,
  lerpVec,
  mul,
  slerp,
  type Quat,
  type Vec3,
} from "./math.ts";
import { rng } from "./random.ts";

/** A throw is over this long at least, so a fast reply never cuts an effect short. */
export const MIN_DWELL = 450;
/** The wait loop gets louder after these times since the throw. */
export const ESCALATE_AT = [1500, 4000] as const;
/** After this, the UI shows "still rolling…". */
export const STILL_ROLLING_AT = 8000;

export interface Throw {
  seed: number;
  /** 0.7–1.3, from the gesture's speed. Changes height and shake only. */
  energy: number;
  /** Milliseconds after the gesture when Intake's reply arrived, or null while waiting. */
  resultAt: number | null;
  faces: [Face, Face] | null;
  /** Milliseconds after the gesture when the request failed, or null. */
  failedAt: number | null;
  /** The faces showing before the throw, so it starts from the resting dice without a jump. */
  from?: [Face, Face];
}

export type PhaseName =
  "windup" | "loop" | "landing" | "fizzle" | "rest" | "gone";

export interface Schedule {
  phase: PhaseName;
  /** Position inside the phase, 0–1. */
  local: number;
  /** For "loop": 0, 1 or 2. */
  level: 0 | 1 | 2;
  /** When the loop ends (landing or fizzle starts), once known. */
  exitAt: number | null;
  landingEndsAt: number | null;
}

function levelAt(time: number): 0 | 1 | 2 {
  if (time >= ESCALATE_AT[1]) return 2;
  if (time >= ESCALATE_AT[0]) return 1;
  return 0;
}

/** The loop ends at the first cycle boundary after both the reply and the minimum dwell. */
export function exitTime(effect: DiceEffect, readyAt: number): number {
  const w = effect.windup.duration;
  const p = effect.loops[0].duration;
  const earliest = Math.max(readyAt, MIN_DWELL, w);
  return w + Math.ceil((earliest - w) / p - 1e-9) * p;
}

export function schedule(effect: DiceEffect, th: Throw, t: number): Schedule {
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
  /** True when a track in the current phase placed this node (used for shadows). */
  animated: boolean;
}

const ZERO: Vec3 = [0, 0, 0];

function pose(
  effect: DiceEffect,
  phase: Phase | null,
  local: number,
  node: NodeName,
  energy: number,
): NodePose {
  const base = effect.base[node] ?? {};
  const track: NodeTrack | undefined = phase?.tracks.find(
    (tr) => tr.node === node,
  );
  let position = base.position ?? ZERO;
  let euler = base.rotation ?? ZERO;
  let scale = base.scale ?? 1;
  let opacity = base.opacity ?? 1;
  if (track?.position) {
    position = sampleKeys(track.position, local, lerpVec);
    if (track.energy) {
      const restY = base.position?.[1] ?? 0.5;
      position = [
        position[0],
        restY + (position[1] - restY) * energy,
        position[2],
      ];
    }
  }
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
  /** Final orientation of each die: outer(t) · S(t). */
  dice: [Quat, Quat];
}

const NODES: NodeName[] = [
  "die0",
  "die1",
  "cup",
  "spoon",
  "rune",
  "shadow0",
  "shadow1",
];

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

/** The steering rotation S for one die (MD-0010). */
function steer(effect: DiceEffect, th: Throw, s: Schedule, die: 0 | 1): Quat {
  const r = rng(th.seed * 31 + die * 7 + 1);
  const guess = th.from
    ? mul(fromEulerDeg([0, REST_YAW[die], 0]), orientationFor(th.from[die], 0))
    : orientationFor((1 + Math.floor(r() * 6)) as Face, Math.floor(r() * 4));
  if (!th.faces || (s.phase !== "landing" && s.phase !== "rest")) return guess;
  const target = orientationFor(th.faces[die], 0);
  if (s.phase === "rest" || effect.steering !== "spinSwap") return target;
  // Spin-swap: blend while the die still spins too fast to read.
  const w = Math.min(1, s.local / 0.3);
  return slerp(guess, target, w * w * (3 - 2 * w));
}

export function sample(effect: DiceEffect, th: Throw, t: number): Frame {
  const s = schedule(effect, th, t);
  const phase = phaseFor(effect, s);
  const nodes = {} as Record<NodeName, NodePose>;
  for (const n of NODES) nodes[n] = pose(effect, phase, s.local, n, th.energy);
  const dice: [Quat, Quat] = [
    mul(nodes.die0.rotation, steer(effect, th, s, 0)),
    mul(nodes.die1.rotation, steer(effect, th, s, 1)),
  ];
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

/** Cues that fall in (from, to], in order. Loop cues repeat every cycle. */
export function cuesBetween(
  effect: DiceEffect,
  th: Throw,
  from: number,
  to: number,
): TimedCue[] {
  const out: TimedCue[] = [];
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
  const sEnd = schedule(effect, th, to);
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
  const s = schedule(effect, th, to);
  const out: TimedBurst[] = [];
  const add = (phase: Phase, start: number) => {
    for (const b of phase.bursts ?? []) {
      const atMs = start + b.t * phase.duration;
      if (atMs > from && atMs <= to) out.push({ ...b, at3: b.at, atMs });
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
