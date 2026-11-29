import { useEffect, useState, type ReactNode } from "react";

import {
  storedTheme,
  ThemeContext,
  themeStorageKey,
  type Theme,
} from "../lib/theme.ts";

const darkQuery = "(prefers-color-scheme: dark)";

function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(storedTheme);

  useEffect(() => {
    const media = window.matchMedia(darkQuery);
    const apply = () => {
      const dark = theme === "dark" || (theme === "system" && media.matches);
      document.documentElement.classList.toggle("dark", dark);
    };
    apply();
    if (theme !== "system") return;
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [theme]);

  function choose(next: Theme) {
    try {
      localStorage.setItem(themeStorageKey, next);
    } catch {}
    setTheme(next);
  }

  return (
    <ThemeContext value={{ theme, setTheme: choose }}>{children}</ThemeContext>
  );
}

export { ThemeProvider };
