import { useSyncExternalStore } from "react";

import type { Face } from "./dice/faces.ts";
import type { Tier } from "./dice/tier.ts";

export type ThrowInput = "adaptive" | "button" | "grabDrop" | "quickDrop";

const VALID_INPUTS: readonly ThrowInput[] = [
  "adaptive",
  "button",
  "grabDrop",
  "quickDrop",
];

/** Per-device settings. */
export interface Settings {
  throwInput: ThrowInput;
  haptics: boolean;
  /** null: follow `prefers-reduced-motion`. */
  reducedMotion: boolean | null;
  /** null: auto-detect. */
  tier: Tier | null;
  /** Mock server reply delay in ms; "fail" makes the request fail. */
  latency: number | "fail";
  faces: [Face, Face] | null;
  debug: boolean;
}

const DEFAULTS: Settings = {
  throwInput: "adaptive",
  haptics: true,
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
    if (!raw) return DEFAULTS;
    const parsed = JSON.parse(raw) as Partial<Settings>;
    const throwInput =
      parsed.throwInput && VALID_INPUTS.includes(parsed.throwInput)
        ? parsed.throwInput
        : DEFAULTS.throwInput;
    return {
      ...DEFAULTS,
      ...parsed,
      throwInput,
    };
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
