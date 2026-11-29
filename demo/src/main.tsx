import {
  createHashHistory,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { I18nProvider } from "./i18n/I18n.tsx";
import { routeTree } from "./routeTree.gen.ts";
import { ThemeProvider } from "./ui-kit/components/theme-provider.tsx";

import "./styles.css";

// Hash history keeps deep links working on GitHub Pages, which serves static files only.
const router = createRouter({ routeTree, history: createHashHistory() });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

const root = document.getElementById("root");
if (!root) throw new Error("The app root is missing.");
createRoot(root).render(
  <StrictMode>
    <ThemeProvider>
      <I18nProvider>
        <RouterProvider router={router} />
      </I18nProvider>
    </ThemeProvider>
  </StrictMode>,
);
