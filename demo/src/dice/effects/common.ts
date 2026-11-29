import type { DiceEffect } from "../effect.ts";

export const DIE = ["die0", "die1"] as const;

export const diceBase: DiceEffect["base"] = {};

/** A phase with nothing keyframed: the dice are physical, and these effects have no props. */
export const plain = (duration: number): DiceEffect["windup"] => ({
  duration,
  tracks: [],
});
