import { REST, type DiceEffect } from "../effect.ts";
import type { Vec3 } from "../math.ts";
import { bob, diceBase, DIE, fizzleFrom, tumbleToRest } from "./common.ts";

const FLOAT: [Vec3, Vec3] = [
  [-0.78, 1.9, 0.1],
  [0.78, 2.05, -0.06],
];
const AXES: [Vec3, Vec3] = [
  [0.3, 1, 0.5],
  [1, 0.2, -0.4],
];

const hover = (
  height: number,
  turns: number,
  pulse: number,
): DiceEffect["loops"][number] => ({
  duration: 333,
  cues: [{ t: 0, name: "hum" }],
  tracks: [
    ...DIE.map((node, i) => ({
      node,
      position: bob(FLOAT[i]!, height, height / 2),
      energy: true,
    })),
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
  spins: [
    ...DIE.map((node, i) => ({ node, axis: AXES[i]!, turns })),
    // The rune texture repeats every quarter turn, so a quarter turn per cycle is seamless.
    { node: "rune" as const, axis: [0, 1, 0] as Vec3, turns: 0.25 },
  ],
});

/** A magic circle draws itself; the dice float, spin, and snap down onto their faces. */
export const runeCircle: DiceEffect = {
  id: "runeCircle",
  cost: "medium",
  steering: "spinSwap",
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
      ...DIE.map((node, i) => ({
        node,
        position: [
          { t: 0, v: REST[i]! },
          { t: 1, v: FLOAT[i]!, ease: "out" as const },
        ],
        energy: true,
      })),
    ],
    spins: DIE.map((node, i) => ({ node, axis: AXES[i]!, turns: 1 })),
  },
  loops: [hover(0.12, 1, 0), hover(0.2, 2, 0.15), hover(0.3, 2, 0.3)],
  landing: {
    duration: 640,
    cues: [{ t: 0.55, name: "snap" }],
    bursts: [{ t: 0.55, at: [0, 0.3, 0], count: 40, color: "#b794ff" }],
    tracks: [
      ...tumbleToRest(FLOAT),
      {
        node: "rune",
        scale: [
          { t: 0, v: 1.6 },
          { t: 0.55, v: 1.7 },
          { t: 1, v: 2.4, ease: "out" },
        ],
        opacity: [
          { t: 0, v: 1 },
          { t: 0.55, v: 1 },
          { t: 1, v: 0, ease: "out" },
        ],
      },
    ],
  },
  fizzle: (() => {
    const f = fizzleFrom(FLOAT);
    // The ring fades with the dice instead of vanishing.
    f.tracks.push({
      node: "rune",
      scale: [
        { t: 0, v: 1.6 },
        { t: 1, v: 1.2, ease: "in" },
      ],
      opacity: [
        { t: 0, v: 1 },
        { t: 1, v: 0, ease: "in" },
      ],
    });
    return f;
  })(),
};
