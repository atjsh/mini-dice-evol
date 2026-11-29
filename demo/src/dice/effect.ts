// An effect is data, shaped like the `dice_effect.proto` MD-0010 proposes.
// The runtime (sampler.ts) is a pure function of this data, the time and a seed.

import type { Vec3 } from "./math.ts";

export type EffectId =
  "cupSlam" | "spoonCatapult" | "runeCircle" | "grabDrop" | "quickDrop";

export type Ease = "linear" | "in" | "out" | "inOut" | "outBack" | "outBounce";

/** A keyframe. `t` runs 0–1 across its phase; `ease` shapes the segment that ends here. */
export interface Key<T> {
  t: number;
  v: T;
  ease?: Ease;
  /**
   * For positions: `v` is an offset from where the die was grabbed ("grab") or where it
   * came down after the fall ("drop"), which differ per throw (Grab & Drop).
   */
  anchor?: "grab" | "drop";
}

export type NodeName =
  "die0" | "die1" | "cup" | "spoon" | "rune" | "shadow0" | "shadow1";

export interface NodeTrack {
  node: NodeName;
  position?: Key<Vec3>[];
  /** Euler degrees, X then Y then Z. Whole turns are allowed, so 720 means two turns. */
  rotation?: Key<Vec3>[];
  scale?: Key<number>[];
  opacity?: Key<number>[];
  /** Height above rest is multiplied by the throw's energy (0.7–1.3). */
  energy?: boolean;
  /** Position follows a gravity fall from the grab point with the release velocity. */
  ballistic?: boolean;
}

/** A constant spin over the phase, applied after the node's rotation track. */
export interface Spin {
  node: NodeName;
  axis: Vec3;
  /** Whole turns per run of the phase. Loops must use whole turns so cycles join seamlessly. */
  turns: number;
}

export interface Cue {
  t: number;
  /** Sound, haptic or UI hook, e.g. "slam", "clack". */
  name: string;
}

export interface Burst {
  t: number;
  at: Vec3;
  count: number;
  color: string;
}

export interface Phase {
  /** Milliseconds. For a loop, the cycle length. */
  duration: number;
  tracks: NodeTrack[];
  spins?: Spin[];
  cues?: Cue[];
  bursts?: Burst[];
}

/** How the dice reach the server's faces (MD-0010). */
export type Steering = "hidden" | "offscreen" | "spinSwap";

export type Cost = "light" | "medium" | "heavy";

export type Prop = "cup" | "spoon" | "rune";

export interface DiceEffect {
  id: EffectId;
  /** The player holds the dice under a finger or the cursor before letting go (Grab & Drop). */
  held?: boolean;
  cost: Cost;
  steering: Steering;
  props: Prop[];
  /** Default pose of every node that a phase does not animate. */
  base: Partial<
    Record<
      NodeName,
      { position?: Vec3; rotation?: Vec3; scale?: number; opacity?: number }
    >
  >;
  windup: Phase;
  /** The wait loop at rest, after 1.5 s, and after 4 s. Same cycle length, same pose at cycle ends. */
  loops: [Phase, Phase, Phase];
  landing: Phase;
  fizzle: Phase;
}

/**
 * Where each die rests. Landings end here, turned only about the vertical. 1.56 apart, more
 * than two corner reaches (2 × 0.763), so the dice cannot touch whatever way they are turned.
 */
export const REST: [Vec3, Vec3] = [
  [-0.78, 0.5, 0.1],
  [0.78, 0.5, -0.06],
];
/** Dice kept this far apart (centre to centre) never touch, whatever way they are turned. */
export const APART = 1.56;
/** Radius of the felt inside the tray's rim. */
export const TRAY_RADIUS = 3.6;
export const REST_YAW: [number, number] = [18, -24];
