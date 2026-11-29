import { useState } from "react";

import { useReducedMotion, useSettings } from "../../settings.ts";
import { detectTier, type Tier } from "../tier.ts";

/** The tier in use: reduced motion forces T0, a chosen tier wins, else detection (MD-0010). */
export function useEffectiveTier(): { tier: Tier; reason: string } {
  const settings = useSettings();
  const reduced = useReducedMotion();
  const [detected] = useState(() => detectTier(false));
  if (reduced) return { tier: 0, reason: "reduced motion" };
  if (settings.tier !== null) return { tier: settings.tier, reason: "chosen" };
  return detected;
}
