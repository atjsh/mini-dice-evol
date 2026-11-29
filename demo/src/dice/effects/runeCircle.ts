import type { DiceEffect } from "../effect.ts";
import type { Vec3 } from "../math.ts";
import { diceBase } from "./common.ts";

/** Where the dice hover (relative heights; x and z follow where they lay). */
export const FLOAT_HEIGHT: [number, number] = [1.9, 2.05];
/** Each die's spin axis while hovering. */
export const HOVER_AXES: [Vec3, Vec3] = [
  [0.3, 1, 0.5],
  [1, 0.2, -0.4],
];
/** Bob height and spin (× the steering threshold) at rest, after 1.5 s and after 4 s. */
export const HOVER_BOB = [0.12, 0.2, 0.3] as const;
export const HOVER_SPIN = [1.15, 1.4, 1.7] as const;

const ring = (pulse: number): DiceEffect["loops"][number] => ({
  duration: 333,
  cues: [{ t: 0, name: "hum" }],
  tracks: [
    {
      node: "rune",
      scale: [
        { t: 0, v: 1.6 },
        { t: 0.5, v: 1.6 + pulse },
        { t: 1, v: 1.6 },
      ],
      opacity: [{ t: 0, v: 1 }],
    },
  ],
  // The rune texture repeats every quarter turn, so a quarter turn per cycle is seamless.
  spins: [{ node: "rune", axis: [0, 1, 0], turns: 0.25 }],
});

/**
 * The one magic effect (owner's choice): a circle draws itself and lifts the dice, which
 * hover and spin; when it lets go they fall, bounce and settle like real dice.
 */
export const runeCircle: DiceEffect = {
  id: "runeCircle",
  cost: "medium",
  steering: "spinSwap",
  physics: "hover",
  props: ["rune"],
  base: { ...diceBase, rune: { position: [0, 0.02, 0], scale: 0, opacity: 0 } },
  windup: {
    duration: 380,
    cues: [{ t: 0, name: "chime" }],
    tracks: [
      {
        node: "rune",
        scale: [
          { t: 0, v: 0 },
          { t: 0.6, v: 1.6, ease: "outBack" },
        ],
        opacity: [
          { t: 0, v: 0 },
          { t: 0.4, v: 1 },
        ],
      },
    ],
  },
  loops: [ring(0), ring(0.15), ring(0.3)],
  landing: {
    duration: 640,
    cues: [{ t: 0, name: "release" }],
    bursts: [{ t: 0.05, at: [0, 0.3, 0], count: 40, color: "#b794ff" }],
    tracks: [
      {
        node: "rune",
        scale: [
          { t: 0, v: 1.6 },
          { t: 0.2, v: 1.75 },
          { t: 1, v: 2.4, ease: "out" },
        ],
        opacity: [
          { t: 0, v: 1 },
          { t: 0.2, v: 1 },
          { t: 1, v: 0, ease: "out" },
        ],
      },
    ],
  },
  fizzle: {
    duration: 600,
    cues: [{ t: 0, name: "fizzle" }],
    tracks: [
      {
        node: "rune",
        scale: [
          { t: 0, v: 1.6 },
          { t: 1, v: 1.2, ease: "in" },
        ],
        opacity: [
          { t: 0, v: 1 },
          { t: 1, v: 0, ease: "in" },
        ],
      },
    ],
  },
};
