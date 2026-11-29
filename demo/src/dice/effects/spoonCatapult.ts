import { REST, REST_YAW, type DiceEffect, type Key } from "../effect.ts";
import type { Vec3 } from "../math.ts";
import { add, diceBase, DIE, tumbleToRest } from "./common.ts";

/** The arm's hinge on the felt. The bowl sits 1.55 in front of it, towards the player. */
const PIVOT: Vec3 = [0, 0.08, 1.1];
/** Where each die sits in the bowl, relative to the hinge, with the arm flat. */
const SEAT: [Vec3, Vec3] = [
  [-0.7, 0.66, 1.55],
  [0.7, 0.66, 1.55],
];
/** High above the board, out of view. */
const SKY: [Vec3, Vec3] = [
  [-0.8, 13, -1],
  [0.8, 13.5, -1.2],
];
/** A seat carried by the arm turned up by `deg` degrees about the hinge. */
function seatAt(i: 0 | 1, deg: number): Vec3 {
  const a = (deg * Math.PI) / 180;
  const [x, y, z] = SEAT[i];
  return add(PIVOT, [
    x,
    y * Math.cos(a) + z * Math.sin(a),
    -y * Math.sin(a) + z * Math.cos(a),
  ]);
}

// The arm swings from 0° to 100° between t = 0.6 and 0.76 (ease "in": angle = 100·s³).
const RIDE: [number, number][] = [
  [0.66, 100 * 0.375 ** 3],
  [0.7, 100 * 0.625 ** 3],
  [0.73, 100 * 0.8125 ** 3],
];

/** A wooden spoon flings the dice off-screen; they drop back in. */
export const spoonCatapult: DiceEffect = {
  id: "spoonCatapult",
  cost: "light",
  steering: "offscreen",
  props: ["spoon"],
  base: { ...diceBase, spoon: { position: PIVOT } },
  windup: {
    duration: 440,
    cues: [
      { t: 0.3, name: "clack" },
      { t: 0.6, name: "creak" },
      { t: 0.73, name: "launch" },
    ],
    tracks: [
      {
        node: "spoon",
        rotation: [
          { t: 0, v: [0, 0, 0] },
          { t: 0.6, v: [0, 0, 0] },
          { t: 0.76, v: [100, 0, 0], ease: "in" },
          { t: 1, v: [0, 0, 0], ease: "out" },
        ],
      },
      ...DIE.map((node, i) => {
        const d = i as 0 | 1;
        const seat = seatAt(d, 0);
        const position: Key<Vec3>[] = [
          { t: 0, v: REST[d] },
          // A hop from the felt into the bowl.
          {
            t: 0.15,
            v: [(REST[d][0] + seat[0]) / 2, 1.9, (REST[d][2] + seat[2]) / 2],
            ease: "out",
          },
          { t: 0.3, v: seat, ease: "in" },
          { t: 0.6, v: seat },
          ...RIDE.map(([t, deg]) => ({ t, v: seatAt(d, deg) })),
          { t: 1, v: SKY[d], ease: "out" },
        ];
        const yaw = -REST_YAW[d];
        const rotation: Key<Vec3>[] = [
          { t: 0, v: [0, 0, 0] },
          // Squared up in the bowl, so no corner leaves it.
          { t: 0.3, v: [0, yaw, 0] },
          { t: 0.6, v: [0, yaw, 0] },
          ...RIDE.map(([t, deg]) => ({
            t,
            v: [deg, yaw, 0] as Vec3,
          })),
          { t: 1, v: [720, 0, 0], ease: "linear" },
        ];
        return { node, position, rotation };
      }),
    ],
  },
  // Off-screen: the dice are high above the board while the reply is awaited.
  loops: [0, 1, 2].map(() => ({
    duration: 360,
    cues: [{ t: 0, name: "whistle" }],
    tracks: DIE.map((node, i) => ({ node, position: [{ t: 0, v: SKY[i]! }] })),
  })) as DiceEffect["loops"],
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
