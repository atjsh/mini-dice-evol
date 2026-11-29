import { REST, REST_YAW, type DiceEffect, type Key } from "../effect.ts";
import type { Vec3 } from "../math.ts";
import { add, diceBase, DIE } from "./common.ts";

const AXES: [Vec3, Vec3] = [
  [1, 0.35, 0.15],
  [0.25, 0.3, 1],
];

const drop = (v: Vec3, t: number, ease?: Key<Vec3>["ease"]): Key<Vec3> => ({
  t,
  v,
  anchor: "drop",
  ease,
});

/** Rattling where they came down, while the reply is still on its way. */
const rattle = (
  hop: number,
  sway: number,
  turns: number,
): DiceEffect["loops"][number] => ({
  duration: 340,
  cues: [{ t: 0, name: "rattle" }],
  tracks: DIE.map((node) => ({
    node,
    position: [
      drop([0, 0, 0], 0),
      drop([sway, hop, 0], 0.5, "out"),
      drop([0, 0, 0], 1, "in"),
    ],
  })),
  spins: DIE.map((node, i) => ({ node, axis: AXES[i]!, turns })),
});

/**
 * Hold the dice under a finger or the cursor; let go and gravity takes them, with the speed
 * of the release. The fall is a closed-form path (sampler.ts `ballistic`), so it is the same
 * on every platform, then the dice hop once and settle on the server's faces.
 */
export const grabDrop: DiceEffect = {
  id: "grabDrop",
  held: true,
  cost: "light",
  steering: "spinSwap",
  props: [],
  base: diceBase,
  windup: {
    // Long enough for the highest allowed release to have landed and bounced.
    duration: 800,
    cues: [
      { t: 0, name: "release" },
      { t: 0.72, name: "clack" },
    ],
    tracks: DIE.map((node) => ({ node, ballistic: true })),
    spins: DIE.map((node, i) => ({ node, axis: AXES[i]!, turns: 2 })),
  },
  loops: [rattle(0.22, 0, 1), rattle(0.36, 0.08, 2), rattle(0.5, 0.18, 2)],
  landing: {
    duration: 660,
    cues: [
      { t: 0.62, name: "clack" },
      { t: 0.88, name: "land" },
    ],
    tracks: DIE.map((node, i) => {
      const rest = REST[i]!;
      return {
        node,
        position: [
          drop([0, 0, 0], 0),
          drop([0, 1.1, 0], 0.32, "out"),
          { t: 0.62, v: rest, ease: "in" },
          { t: 0.76, v: add(rest, [0, 0.36, 0]), ease: "out" },
          { t: 0.88, v: rest, ease: "in" },
          { t: 0.94, v: add(rest, [0, 0.06, 0]), ease: "out" },
          { t: 1, v: rest, ease: "in" },
        ],
        rotation: [
          { t: 0, v: [0, 0, 0] },
          { t: 0.88, v: [720, REST_YAW[i]!, 360], ease: "out" },
          { t: 1, v: [720, REST_YAW[i]!, 360] },
        ],
      };
    }),
  },
  fizzle: {
    duration: 600,
    cues: [{ t: 0, name: "fizzle" }],
    tracks: DIE.map((node) => ({
      node,
      position: [drop([0, 0, 0], 0), drop([0, 2.2, 4.5], 1, "in")],
      opacity: [
        { t: 0, v: 1 },
        { t: 1, v: 0, ease: "in" },
      ],
    })),
  },
};
