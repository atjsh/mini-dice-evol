import { REST, type DiceEffect } from "../effect.ts";
import type { Vec3 } from "../math.ts";
import { diceBase, DIE, tumbleToRest } from "./common.ts";

/** Where the page draws the council card, in stage coordinates (upper left). */
const CARD: [Vec3, Vec3] = [
  [-2.3, 4.2, -2.1],
  [-2.0, 4.3, -2.2],
];

const meeting = (cue: string): DiceEffect["loops"][number] => ({
  duration: 380,
  cues: [{ t: 0, name: cue }],
  tracks: DIE.map((node, i) => ({
    node,
    position: [{ t: 0, v: CARD[i]! }],
    scale: [{ t: 0, v: 0.25 }],
    opacity: [{ t: 0, v: 0 }],
  })),
});

/**
 * Meta: the dice zip into a cartoon council card drawn by the page in the game's own style.
 * While waiting it shows jokey status lines; a stamp shows the faces; the dice pop back out.
 */
export const diceCouncil: DiceEffect = {
  id: "diceCouncil",
  meta: true,
  cost: "light",
  steering: "hidden",
  props: [],
  base: diceBase,
  windup: {
    duration: 340,
    cues: [{ t: 0.3, name: "council:open" }],
    tracks: DIE.map((node, i) => ({
      node,
      position: [
        { t: 0, v: REST[i]! },
        { t: 1, v: CARD[i]!, ease: "in" as const },
      ],
      scale: [
        { t: 0, v: 1 },
        { t: 1, v: 0.25, ease: "in" as const },
      ],
      opacity: [
        { t: 0, v: 1 },
        { t: 0.85, v: 1 },
        { t: 1, v: 0 },
      ],
    })),
    spins: DIE.map((node) => ({ node, axis: [0.4, 1, 0.2] as Vec3, turns: 2 })),
  },
  loops: [
    meeting("council:line"),
    meeting("council:line"),
    meeting("council:argue"),
  ],
  landing: {
    duration: 860,
    cues: [
      { t: 0, name: "council:stamp" },
      { t: 0.9, name: "council:close" },
    ],
    tracks: tumbleToRest(CARD, 0.42).map((tr) => ({
      ...tr,
      scale: [
        { t: 0, v: 0.25 },
        { t: 0.42, v: 0.25 },
        { t: 0.7, v: 1, ease: "outBack" as const },
      ],
      opacity: [
        { t: 0, v: 0 },
        { t: 0.42, v: 0 },
        { t: 0.43, v: 1, ease: "linear" as const },
      ],
    })),
  },
  fizzle: {
    duration: 400,
    cues: [{ t: 0, name: "council:fizzle" }],
    tracks: DIE.map((node, i) => ({
      node,
      position: [{ t: 0, v: CARD[i]! }],
      opacity: [{ t: 0, v: 0 }],
    })),
  },
};
