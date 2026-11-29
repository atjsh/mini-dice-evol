import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";

import { useI18n, type MessageKey } from "../i18n/I18n.tsx";
import { buttonVariants } from "../ui-kit/components/button.tsx";
import {
  Card,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "../ui-kit/components/card.tsx";

const REPO = "https://github.com/atjsh/mini-dice-evol/blob/main/proposals/";

const DEMOS: {
  to: "/game" | "/dice" | "/states" | "/i18n";
  title: MessageKey;
  about: MessageKey;
  id: string;
  file: string;
}[] = [
  {
    to: "/game",
    title: "nav.game",
    about: "home.game",
    id: "MD-0009",
    file: "0009-game-screen.md",
  },
  {
    to: "/dice",
    title: "nav.dice",
    about: "home.dice",
    id: "MD-0010",
    file: "0010-dice-and-the-throw.md",
  },
  {
    to: "/states",
    title: "nav.states",
    about: "home.states",
    id: "MD-0011",
    file: "0011-waiting-states.md",
  },
  {
    to: "/i18n",
    title: "nav.i18n",
    about: "home.i18n",
    id: "MD-0012",
    file: "0012-languages-and-currency.md",
  },
];

function Home() {
  const { t } = useI18n();
  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <h1 className="font-heading text-2xl font-semibold">{t("app.title")}</h1>
      <p className="mt-1 text-muted-foreground">{t("app.tagline")}</p>
      <p className="mt-4 max-w-2xl text-sm">{t("home.intro")}</p>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        {DEMOS.map((d) => (
          <Card key={d.to}>
            <CardHeader>
              <CardTitle>{t(d.title)}</CardTitle>
              <CardDescription>{t(d.about)}</CardDescription>
            </CardHeader>
            <CardFooter className="justify-between">
              <a
                href={REPO + d.file}
                className="text-xs text-muted-foreground underline-offset-4 hover:underline"
              >
                {t("home.proposal", { id: d.id })}
              </a>
              <Link to={d.to} className={buttonVariants({ size: "sm" })}>
                {t(d.title)} <ArrowRight data-icon="inline-end" />
              </Link>
            </CardFooter>
          </Card>
        ))}
      </div>
    </div>
  );
}

export const Route = createFileRoute("/")({ component: Home });
