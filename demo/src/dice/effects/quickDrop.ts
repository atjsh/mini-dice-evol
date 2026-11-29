import type { DiceEffect } from "../effect.ts";
import { diceBase, plain } from "./common.ts";

/**
 * A flick off the felt, a tumble through the air, bounces and a roll onto a face: the plain
 * physical throw (MD-0010). The light default for low-end devices.
 */
export const quickDrop: DiceEffect = {
  id: "quickDrop",
  cost: "light",
  steering: "spinSwap",
  physics: "toss",
  props: [],
  base: diceBase,
  windup: plain(120),
  loops: [plain(330), plain(330), plain(330)],
  landing: plain(650),
  fizzle: plain(600),
};
