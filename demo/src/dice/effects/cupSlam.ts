import type { DiceEffect } from "../effect.ts";
import type { Vec3 } from "../math.ts";
import { diceBase } from "./common.ts";

// The cup's position is its mouth, relative to where the dice are gathered (the plan places
// it). On the felt, the mouth is at height 0.
const UP: Vec3 = [0, 7, 0];
const DOWN: Vec3 = [0, 0, 0];

/** The windup: the dice hop together (to 0.55) and the cup comes down over them (at 0.6). */
export const CUP_WINDUP = 420;
export const CUP_HOP_END = 0.55;
export const CUP_COVER = 0.6;
/** The landing: slammed by 0.22, lifted from 0.55. The dice rock onto their faces from 0.5. */
export const CUP_LANDING = 760;
export const CUP_TIP_FROM = 0.5;

/**
 * The cup slides on the felt in small circles, as players shake a dice cup on a table. Its
 * mouth never leaves the felt, so nothing shows under it while the dice are steered.
 */
const shake = (amp: number): DiceEffect["loops"][number] => ({
  duration: 320,
  cues: [
    { t: 0, name: "rattle" },
    { t: 0.5, name: "rattle" },
  ],
  tracks: [
    {
      node: "cup",
      position: [
        { t: 0, v: DOWN },
        { t: 0.25, v: [0.16 * amp, 0, 0.08 * amp], ease: "out" },
        { t: 0.5, v: [0, 0, 0.14 * amp], ease: "inOut" },
        { t: 0.75, v: [-0.16 * amp, 0, 0.08 * amp], ease: "inOut" },
        { t: 1, v: DOWN, ease: "in" },
      ],
    },
  ],
});

/**
 * The dice hop together, a cup comes down over them and is shaken on the felt, slammed and
 * lifted: they lie at new spots, still rocking onto a face. Steered while hidden.
 */
export const cupSlam: DiceEffect = {
  id: "cupSlam",
  cost: "light",
  steering: "hidden",
  physics: "cup",
  props: ["cup"],
  base: { ...diceBase, cup: { position: UP } },
  windup: {
    duration: CUP_WINDUP,
    cues: [{ t: CUP_COVER, name: "cover" }],
    tracks: [
      {
        node: "cup",
        position: [
          { t: 0, v: UP },
          { t: CUP_COVER, v: DOWN, ease: "in" },
          { t: 1, v: DOWN },
        ],
      },
    ],
  },
  loops: [shake(1), shake(1.6), shake(2.2)],
  landing: {
    duration: CUP_LANDING,
    cues: [
      { t: 0.22, name: "slam" },
      { t: 0.6, name: "lift" },
    ],
    bursts: [{ t: 0.22, at: [0, 0.08, 0], count: 16, color: "#d9c5a3" }],
    tracks: [
      {
        node: "cup",
        position: [
          { t: 0, v: DOWN },
          { t: 0.12, v: [0, 0.32, 0], ease: "out" },
          { t: 0.22, v: DOWN, ease: "in" },
          { t: 0.55, v: DOWN },
          { t: 1, v: UP, ease: "in" },
        ],
      },
    ],
  },
  fizzle: {
    duration: 500,
    cues: [{ t: 0, name: "fizzle" }],
    tracks: [
      {
        node: "cup",
        position: [
          { t: 0, v: DOWN },
          { t: 1, v: UP, ease: "in" },
        ],
      },
    ],
  },
};
