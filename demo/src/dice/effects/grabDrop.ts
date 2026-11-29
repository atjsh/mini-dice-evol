import type { DiceEffect } from "../effect.ts";
import { diceBase, plain } from "./common.ts";

/**
 * The player holds the dice under a finger or the cursor and lets go: they fall from there,
 * with the speed they had, and bounce and roll like any thrown dice (MD-0010).
 */
export const grabDrop: DiceEffect = {
  id: "grabDrop",
  held: true,
  cost: "light",
  steering: "spinSwap",
  physics: "release",
  props: [],
  base: diceBase,
  windup: plain(0),
  loops: [plain(340), plain(340), plain(340)],
  landing: plain(660),
  fizzle: plain(600),
};
