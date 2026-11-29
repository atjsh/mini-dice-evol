import { REST, type DiceEffect } from "../effect.ts";
import type { Vec3 } from "../math.ts";
import { bob, diceBase, DIE, fizzleFrom, tumbleToRest } from "./common.ts";

const HOVER: [Vec3, Vec3] = [
  [-0.5, 2.2, 0.1],
  [0.5, 2.35, -0.1],
];
const AXES: [Vec3, Vec3] = [
  [1, 0.3, 0.2],
  [0.2, 0.4, 1],
];

const loop = (
  height: number,
  sway: number,
  turns: number,
): DiceEffect["loops"][number] => ({
  duration: 330,
  cues: [{ t: 0, name: "hum" }],
  tracks: DIE.map((node, i) => ({
    node,
    position: bob(HOVER[i]!, height, sway),
    energy: true,
  })),
  spins: DIE.map((node, i) => ({ node, axis: AXES[i]!, turns })),
});

/** Short toss, hover-spin, one bounce. The light default for low-end devices. */
export const quickDrop: DiceEffect = {
  id: "quickDrop",
  meta: false,
  cost: "light",
  steering: "spinSwap",
  props: [],
  base: diceBase,
  windup: {
    duration: 220,
    cues: [{ t: 0, name: "toss" }],
    tracks: DIE.map((node, i) => ({
      node,
      position: [
        { t: 0, v: REST[i]! },
        { t: 1, v: HOVER[i]!, ease: "out" },
      ],
      energy: true,
    })),
    spins: DIE.map((node, i) => ({ node, axis: AXES[i]!, turns: 1 })),
  },
  loops: [loop(0.18, 0, 1), loop(0.34, 0.1, 2), loop(0.5, 0.25, 2)],
  landing: {
    duration: 650,
    cues: [
      { t: 0.62, name: "clack" },
      { t: 0.88, name: "land" },
    ],
    tracks: tumbleToRest(HOVER),
  },
  fizzle: fizzleFrom(HOVER),
};
