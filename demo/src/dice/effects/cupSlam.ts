import { REST, REST_YAW, type DiceEffect } from "../effect.ts";
import type { Vec3 } from "../math.ts";
import { diceBase, DIE } from "./common.ts";

const UP: Vec3 = [0, 7, 0];
const COVER: Vec3 = [0, 0.82, 0];
const HELD: Vec3 = [0, 1.15, 0];

const hidden = DIE.map((node) => ({ node, opacity: [{ t: 0, v: 0 }] }));

const shake = (amp: number, hop: number): DiceEffect["loops"][number] => ({
  duration: 320,
  cues: [
    { t: 0, name: "rattle" },
    { t: 0.5, name: "rattle" },
  ],
  tracks: [
    {
      node: "cup",
      position: [
        { t: 0, v: HELD },
        { t: 0.25, v: [0.22 * amp, HELD[1] + 0.17 + hop, 0.05], ease: "out" },
        {
          t: 0.75,
          v: [-0.22 * amp, HELD[1] + 0.1 + hop, -0.05],
          ease: "inOut",
        },
        { t: 1, v: HELD, ease: "in" },
      ],
      rotation: [
        { t: 0, v: [0, 0, 0] },
        { t: 0.25, v: [0, 0, 9 * amp], ease: "out" },
        { t: 0.75, v: [0, 0, -9 * amp], ease: "inOut" },
        { t: 1, v: [0, 0, 0], ease: "in" },
      ],
    },
    ...hidden,
  ],
});

/** Shake a cup with the dice inside, slam it down, lift it. The dice are hidden while they are steered. */
export const cupSlam: DiceEffect = {
  id: "cupSlam",
  meta: false,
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
          { t: 0.6, v: COVER, ease: "in" },
          { t: 1, v: HELD, ease: "out" },
        ],
      },
      ...DIE.map((node) => ({
        node,
        opacity: [
          { t: 0, v: 1 },
          { t: 0.58, v: 1 },
          { t: 0.6, v: 0, ease: "linear" as const },
        ],
      })),
    ],
  },
  loops: [shake(1, 0), shake(1.6, 0.1), shake(1.9, 0.55)],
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
        position: [
          { t: 0, v: HELD },
          { t: 0.22, v: COVER, ease: "in" },
          { t: 0.55, v: COVER },
          { t: 1, v: UP, ease: "in" },
        ],
      },
      ...DIE.map((node, i) => ({
        node,
        position: [{ t: 0, v: REST[i]! }],
        rotation: [{ t: 0, v: [0, REST_YAW[i]!, 0] as Vec3 }],
        opacity: [
          { t: 0, v: 0 },
          { t: 0.22, v: 0 },
          { t: 0.23, v: 1, ease: "linear" as const },
        ],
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
          { t: 0, v: HELD },
          { t: 1, v: UP, ease: "in" },
        ],
      },
      ...hidden,
    ],
  },
};
