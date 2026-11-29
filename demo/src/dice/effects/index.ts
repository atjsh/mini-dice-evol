import type { DiceEffect, EffectId } from "../effect.ts";
import { rng } from "../random.ts";
import { cupSlam } from "./cupSlam.ts";
import { grabDrop } from "./grabDrop.ts";
import { quickDrop } from "./quickDrop.ts";
import { runeCircle } from "./runeCircle.ts";
import { spoonCatapult } from "./spoonCatapult.ts";

export const EFFECTS: Record<EffectId, DiceEffect> = {
  grabDrop,
  cupSlam,
  spoonCatapult,
  runeCircle,
  quickDrop,
};

export const EFFECT_IDS = Object.keys(EFFECTS) as EffectId[];

export type EffectChoice = EffectId | "random";

/**
 * Random, as MD-0010 defines it: never the same effect twice in a row, and no heavy effects
 * on a low tier.
 */
export function pickRandom(
  previous: EffectId[],
  seed: number,
  lowTier: boolean,
): EffectId {
  const r = rng(seed);
  const last = previous[previous.length - 1];
  const pool = EFFECT_IDS.filter(
    (id) => id !== last && !(lowTier && EFFECTS[id].cost === "heavy"),
  );
  return pool[Math.floor(r() * pool.length)] ?? "quickDrop";
}
