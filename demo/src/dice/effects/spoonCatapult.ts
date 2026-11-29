import type { DiceEffect, Key } from "../effect.ts";
import type { Vec3 } from "../math.ts";
import { diceBase } from "./common.ts";

/** The arm's hinge, relative to the spoon's place (the plan puts it in front of the dice). */
export const PIVOT: Vec3 = [0, 0.08, 0];
/** Where each die sits in the bowl, relative to the hinge, with the arm flat. */
export const SEAT: [Vec3, Vec3] = [
  [-0.7, 0.66, 1.55],
  [0.7, 0.66, 1.55],
];
export const SPOON_WINDUP = 760;
/** The windup: the dice hop into the bowl by 0.32, the arm swings up from 0.45 to 0.58. */
export const HOP_END = 0.32;
const SWING_FROM = 0.45;
const SWING_TO = 0.58;

/**
 * The arm's angle in degrees over the windup (`s` 0–1): flat, a swing up to 100° that
 * speeds up, then a fall back onto the felt that bounces twice and stops (the twang).
 */
export function armAngle(s: number): number {
  if (s <= SWING_FROM) return 0;
  if (s <= SWING_TO)
    return 100 * ((s - SWING_FROM) / (SWING_TO - SWING_FROM)) ** 3;
  const u = (s - SWING_TO) / (1 - SWING_TO);
  // Falls back and bounces on the felt: |cos| under a decaying envelope, flat at the end.
  return (
    100 * Math.exp(-4.5 * u) * Math.abs(Math.cos(u * Math.PI * 2.5)) * (1 - u)
  );
}

/** When the dice leave the bowl: the arm passes 55°. */
export const RELEASE = SWING_FROM + (SWING_TO - SWING_FROM) * Math.cbrt(0.55);

const armKeys: Key<Vec3>[] = Array.from({ length: 77 }, (_, k) => {
  const s = k / 76;
  // A negative turn about X lifts the bowl (it lies towards +z from the hinge).
  return { t: s, v: [-armAngle(s), 0, 0] as Vec3, ease: "linear" as const };
});

/** A wooden spoon flings the dice out of sight; they fall back in and settle. */
export const spoonCatapult: DiceEffect = {
  id: "spoonCatapult",
  cost: "light",
  steering: "offscreen",
  physics: "spoon",
  props: ["spoon"],
  base: { ...diceBase, spoon: { position: PIVOT } },
  windup: {
    duration: SPOON_WINDUP,
    cues: [
      { t: HOP_END, name: "clack" },
      { t: SWING_FROM, name: "creak" },
      { t: RELEASE, name: "launch" },
      { t: 0.75, name: "twang" },
    ],
    tracks: [{ node: "spoon", rotation: armKeys }],
  },
  // Off-screen: the dice are high above the board while the reply is awaited.
  loops: [0, 1, 2].map(() => ({
    duration: 360,
    cues: [{ t: 0, name: "whistle" }],
    tracks: [],
  })) as unknown as DiceEffect["loops"],
  landing: {
    duration: 760,
    cues: [{ t: 0, name: "whistle-down" }],
    tracks: [],
  },
  fizzle: { duration: 400, cues: [{ t: 0, name: "fizzle" }], tracks: [] },
};
