import { REST, REST_YAW, type DiceEffect } from "../effect.ts";
import type { Vec3 } from "../math.ts";
import { diceBase, DIE } from "./common.ts";

// The cup's position is its mouth. On the felt, the mouth is at height 0.
const UP: Vec3 = [0, 7, 0];
const DOWN: Vec3 = [0, 0, 0];

const hidden = DIE.map((node) => ({ node, opacity: [{ t: 0, v: 0 }] }));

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
    ...hidden,
  ],
});

/** Cover the dice with a cup, shake it on the felt, slam it, lift it. The dice are hidden while they are steered. */
export const cupSlam: DiceEffect = {
  id: "cupSlam",
  cost: "light",
  steering: "hidden",
  props: ["cup"],
  base: { ...diceBase, cup: { position: UP } },
  windup: {
    duration: 300,
    cues: [{ t: 0.6, name: "cover" }],
    tracks: [
      {
        node: "cup",
        position: [
          { t: 0, v: UP },
          { t: 0.6, v: DOWN, ease: "in" },
          { t: 1, v: DOWN },
        ],
      },
      ...DIE.map((node) => ({
        node,
        opacity: [
          { t: 0, v: 1 },
          { t: 0.6, v: 1 },
          { t: 0.62, v: 0, ease: "linear" as const },
        ],
      })),
    ],
  },
  loops: [shake(1), shake(1.6), shake(2.2)],
  landing: {
    duration: 760,
    cues: [
      { t: 0.22, name: "slam" },
      { t: 0.6, name: "lift" },
    ],
    bursts: [{ t: 0.22, at: [0, 0.08, 0], count: 16, color: "#d9c5a3" }],
    tracks: [
      {
        node: "cup",
        // Raised a little and brought down hard; the dice inside are already steered.
        position: [
          { t: 0, v: DOWN },
          { t: 0.12, v: [0, 0.32, 0], ease: "out" },
          { t: 0.22, v: DOWN, ease: "in" },
          { t: 0.55, v: DOWN },
          { t: 1, v: UP, ease: "in" },
        ],
      },
      ...DIE.map((node, i) => ({
        node,
        position: [{ t: 0, v: REST[i]! }],
        rotation: [{ t: 0, v: [0, REST_YAW[i]!, 0] as Vec3 }],
      })),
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
      ...hidden,
    ],
  },
};
