import { REST, type DiceEffect } from "../effect.ts";
import type { Vec3 } from "../math.ts";
import { diceBase, DIE, tumbleToRest } from "./common.ts";

const BOWL: [Vec3, Vec3] = [
  [-0.24, 0.78, 2.78],
  [0.24, 0.78, 2.78],
];
const SKY: [Vec3, Vec3] = [
  [-0.4, 13, -1],
  [0.5, 13.5, -1.2],
];

const circle = (radius: number, offset: number): Vec3[] => {
  const pts: Vec3[] = [];
  for (let k = 0; k <= 8; k++) {
    const a = ((k / 8 + offset) % 1) * Math.PI * 2;
    pts.push([Math.cos(a) * radius, 0.01, Math.sin(a) * radius * 0.8]);
  }
  return pts;
};

const circling = (radius: number): DiceEffect["loops"][number] => ({
  duration: 360,
  cues: [{ t: 0, name: "whistle" }],
  tracks: [
    ...DIE.map((node, i) => ({ node, position: [{ t: 0, v: SKY[i]! }] })),
    ...(["shadow0", "shadow1"] as const).map((node, i) => ({
      node,
      position: circle(radius, i * 0.5).map((v, k) => ({
        t: k / 8,
        v,
        ease: "linear" as const,
      })),
      opacity: [{ t: 0, v: 0.4 }],
      scale: [{ t: 0, v: 0.85 }],
    })),
  ],
});

/** A wooden spoon flings the dice off-screen; their shadows circle the board; the dice drop back in. */
export const spoonCatapult: DiceEffect = {
  id: "spoonCatapult",
  meta: false,
  cost: "light",
  steering: "offscreen",
  props: ["spoon"],
  base: { ...diceBase, spoon: { position: [0, 0.12, 2.25] } },
  windup: {
    duration: 440,
    cues: [
      { t: 0.35, name: "creak" },
      { t: 0.72, name: "launch" },
    ],
    tracks: [
      {
        node: "spoon",
        rotation: [
          { t: 0, v: [0, 0, 0] },
          { t: 0.3, v: [0, 0, 0] },
          { t: 0.62, v: [-28, 0, 0], ease: "inOut" },
          { t: 0.76, v: [62, 0, 0], ease: "in" },
          { t: 1, v: [0, 0, 0], ease: "out" },
        ],
      },
      ...DIE.map((node, i) => ({
        node,
        position: [
          { t: 0, v: REST[i]! },
          { t: 0.3, v: BOWL[i]!, ease: "outBack" as const },
          {
            t: 0.62,
            v: [BOWL[i]![0], BOWL[i]![1] - 0.12, BOWL[i]![2] + 0.1] as Vec3,
          },
          { t: 1, v: SKY[i]!, ease: "in" as const },
        ],
      })),
    ],
    spins: DIE.map((node, i) => ({
      node,
      axis: [1, i ? -0.4 : 0.4, 0.1],
      turns: 2,
    })),
  },
  loops: [circling(1.6), circling(2.1), circling(2.6)],
  landing: {
    duration: 760,
    cues: [
      { t: 0, name: "whistle-down" },
      { t: 0.62, name: "clack" },
    ],
    tracks: tumbleToRest(SKY),
  },
  fizzle: {
    duration: 400,
    cues: [{ t: 0, name: "fizzle" }],
    tracks: DIE.map((node, i) => ({
      node,
      position: [{ t: 0, v: SKY[i]! }],
      opacity: [{ t: 0, v: 0 }],
    })),
  },
};
