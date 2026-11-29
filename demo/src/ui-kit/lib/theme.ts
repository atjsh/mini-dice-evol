import { createContext } from "react";

export const themes = ["light", "dark", "system"] as const;

export type Theme = (typeof themes)[number];

export interface ThemeState {
  theme: Theme;
  setTheme: (theme: Theme) => void;
}

export const themeStorageKey = "mini-dice-theme";

export const ThemeContext = createContext<ThemeState | undefined>(undefined);

export function isTheme(value: unknown): value is Theme {
  return themes.includes(value as Theme);
}

export function storedTheme(): Theme {
  try {
    const value = localStorage.getItem(themeStorageKey);
    return isTheme(value) ? value : "system";
  } catch {
    return "system";
  }
}
