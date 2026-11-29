import { REST, type DiceEffect } from "../effect.ts";
import type { Vec3 } from "../math.ts";
import { diceBase, DIE, tumbleToRest } from "./common.ts";

const GONE: [Vec3, Vec3] = [
  [7, 0.5, 0.15],
  [7.6, 0.5, -0.1],
];
/** Below the bottom edge of the stage, near the roll button. */
const RETURN: [Vec3, Vec3] = [
  [3.4, 0.5, 6],
  [4.1, 0.5, 6.4],
];

const away = (cue: string): DiceEffect["loops"][number] => ({
  duration: 380,
  cues: [{ t: 0, name: cue }],
  tracks: DIE.map((node, i) => ({ node, position: [{ t: 0, v: GONE[i]! }] })),
});

/**
 * Meta: the dice roll off the edge of the stage and travel under the app's own feed cards,
 * which bulge as they pass (drawn by the page from the "feed:lump" cue), then pop out
 * by the roll button. Never imitates anything outside the game.
 */
export const underTheFeed: DiceEffect = {
  id: "underTheFeed",
  meta: true,
  cost: "light",
  steering: "offscreen",
  props: [],
  base: diceBase,
  windup: {
    duration: 360,
    cues: [
      { t: 0, name: "roll" },
      { t: 1, name: "feed:enter" },
    ],
    tracks: DIE.map((node, i) => ({
      node,
      position: [
        { t: 0, v: REST[i]! },
        { t: 1, v: GONE[i]!, ease: "in" as const },
      ],
      rotation: [
        { t: 0, v: [0, 0, 0] as Vec3 },
        { t: 1, v: [0, 0, -720] as Vec3, ease: "in" as const },
      ],
    })),
  },
  loops: [away("feed:lump"), away("feed:lump"), away("feed:wiggle")],
  landing: {
    duration: 720,
    cues: [
      { t: 0, name: "feed:pop" },
      { t: 0.7, name: "clack" },
    ],
    tracks: tumbleToRest(GONE, 0.02, [
      [1.7, 2.4, 2.6],
      [2.3, 2.6, 2.9],
    ]).map((tr, i) => ({
      ...tr,
      // Jump from the far right to below the stage while both spots are out of view.
      position: tr.position!.map((k) =>
        k.t === 0.02 ? { ...k, v: RETURN[i]! } : k,
      ),
    })),
  },
  fizzle: {
    duration: 400,
    cues: [{ t: 0, name: "feed:lost" }],
    tracks: DIE.map((node, i) => ({ node, position: [{ t: 0, v: GONE[i]! }] })),
  },
};
