import { createRootRoute, Link, Outlet } from "@tanstack/react-router";

import { useI18n } from "../i18n/I18n.tsx";
import { buttonVariants } from "../ui-kit/components/button.tsx";
import { ThemePicker } from "../ui-kit/components/theme-picker.tsx";

function Shell() {
  const { t } = useI18n();
  const links = [
    { to: "/game", label: t("nav.game") },
    { to: "/dice", label: t("nav.dice") },
    { to: "/states", label: t("nav.states") },
    { to: "/i18n", label: t("nav.i18n") },
  ] as const;
  return (
    <div className="flex min-h-svh flex-col">
      <header className="sticky top-0 z-30 border-b bg-background/90 backdrop-blur">
        <nav className="mx-auto flex max-w-6xl items-center gap-1 px-3 py-2">
          <Link
            to="/"
            className="mr-2 shrink-0 font-heading text-base font-semibold"
          >
            Mini <span className="text-v1-blue">Dice</span>{" "}
            <span className="text-muted-foreground">evol</span>
          </Link>
          <div className="flex min-w-0 flex-1 gap-1 overflow-x-auto">
            {links.map((l) => (
              <Link
                key={l.to}
                to={l.to}
                className={buttonVariants({
                  variant: "ghost",
                  size: "sm",
                  className:
                    "shrink-0 data-[status=active]:bg-secondary data-[status=active]:text-secondary-foreground",
                })}
              >
                {l.label}
              </Link>
            ))}
          </div>
          <ThemePicker />
        </nav>
      </header>
      <main className="flex-1">
        <Outlet />
      </main>
    </div>
  );
}

export const Route = createRootRoute({ component: Shell });
