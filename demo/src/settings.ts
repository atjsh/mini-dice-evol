import { useSyncExternalStore } from "react";

import type { EffectChoice } from "./dice/effects/index.ts";
import type { Face } from "./dice/faces.ts";
import type { Tier } from "./dice/tier.ts";

/** Per-device settings (MD-0010: the throw effect is kept per device, like the language). */
export interface Settings {
  effect: EffectChoice;
  /** null: follow `prefers-reduced-motion`. */
  reducedMotion: boolean | null;
  /** null: detect. */
  tier: Tier | null;
  /** Mock server reply delay in ms; "fail" makes the request fail. */
  latency: number | "fail";
  faces: [Face, Face] | null;
  debug: boolean;
}

const DEFAULTS: Settings = {
  effect: "random",
  reducedMotion: null,
  tier: null,
  latency: 60,
  faces: null,
  debug: false,
};
const KEY = "md-settings";

function load(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    return raw
      ? { ...DEFAULTS, ...(JSON.parse(raw) as Partial<Settings>) }
      : DEFAULTS;
  } catch {
    return DEFAULTS;
  }
}

let current: Settings = load();
const listeners = new Set<() => void>();

export function updateSettings(patch: Partial<Settings>) {
  current = { ...current, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {}
  for (const l of listeners) l();
}

export function getSettings(): Settings {
  return current;
}

export function useSettings(): Settings {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
  );
}

const motionQuery =
  typeof matchMedia === "function"
    ? matchMedia("(prefers-reduced-motion: reduce)")
    : null;

export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    (l) => {
      motionQuery?.addEventListener("change", l);
      return () => motionQuery?.removeEventListener("change", l);
    },
    () => motionQuery?.matches ?? false,
  );
}

export function useReducedMotion(): boolean {
  const s = useSettings();
  const prefers = usePrefersReducedMotion();
  return s.reducedMotion ?? prefers;
}
