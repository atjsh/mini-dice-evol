import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { useI18n } from "../i18n/I18n.tsx";
import { art } from "../ui/art.ts";
import { Feed, type FeedItem } from "../ui/Feed.tsx";

/**
 * MD-0011: the same toll, as players see it and with the debug display on.
 * Steps replay on a timer so the "…" bubble can be watched.
 */
function States() {
  const { t, money } = useI18n();
  const [step, setStep] = useState(0);
  useEffect(() => {
    const times = [0, 300, 950, 2600];
    const ids = times.map((ms, i) => setTimeout(() => setStep(i + 1), ms));
    return () => ids.forEach(clearTimeout);
  }, []);
  const replay = () => {
    setStep(0);
    [0, 300, 950].forEach((ms, i) => setTimeout(() => setStep(i + 1), ms));
  };

  const seq: FeedItem[] = [
    {
      id: "roll",
      side: "me",
      kind: "dice",
      faces: [1, 1],
      body: t("feed.moved", { count: 2, stop: t("stop.10") }),
      debug: { layer: "opened", state: "OPENED", ticket: 42, intakeMs: 58 },
    },
    {
      id: "land",
      side: "game",
      kind: "card",
      title: t("stop.10"),
      body: t("feed.landOwned", { land: "Harbor", owner: "Mina" }),
      art: art("land2"),
      debug: {
        layer: "opened",
        state: "OPENED",
        ticket: 42,
        note: "no effect in ticket",
      },
    },
  ];
  if (step === 2)
    seq.push({
      id: "bubble",
      side: "game",
      kind: "bubble",
      debug: {
        layer: "pending",
        state: "toll",
        ticket: 42,
        note: "relay → Seoul",
      },
    });
  if (step >= 3)
    seq.push({
      id: "toll",
      side: "game",
      kind: "card",
      body: t("feed.toll", { owner: "Mina", amount: money(10_000) }),
      tone: "bad",
      debug: {
        layer: "confirmed",
        state: "COMMITTED",
        ticket: 42,
        seoulMs: 650,
      },
    });

  const lines: FeedItem[] = [
    {
      id: "corr",
      side: "game",
      kind: "line",
      tone: "warn",
      body: `${t("state.corrected", { old: money(-4_379, true), new: money(-4_679, true) })} · ${t("state.correctedWhy")}`,
    },
    {
      id: "rej",
      side: "game",
      kind: "line",
      tone: "bad",
      body: t("state.rejected"),
    },
    {
      id: "off",
      side: "game",
      kind: "line",
      tone: "bad",
      body: t("state.offline"),
      action: { label: t("state.retry"), onClick: replay },
    },
  ];

  return (
    <div className="mx-auto max-w-5xl p-4">
      <div className="grid gap-4 md:grid-cols-2">
        {[false, true].map((debug) => (
          <section
            key={String(debug)}
            className="overflow-hidden rounded-3xl bg-card text-card-foreground shadow-sm ring-1 ring-foreground/5 dark:ring-foreground/10"
          >
            <h2 className="border-b px-5 py-3 text-sm font-medium">
              {debug ? t("state.debug") : t("state.plain")}
            </h2>
            <div className="h-80">
              <Feed items={seq} debug={debug} />
            </div>
          </section>
        ))}
      </div>
      <button
        type="button"
        onClick={replay}
        className="mt-4 inline-flex h-8 items-center rounded-2xl bg-primary px-3 text-sm font-medium text-primary-foreground hover:bg-primary/80"
      >
        ↻ {t("state.retry")}
      </button>
      <section className="mt-4 overflow-hidden rounded-3xl bg-card text-card-foreground shadow-sm ring-1 ring-foreground/5 dark:ring-foreground/10">
        <Feed items={lines} debug={false} />
      </section>
    </div>
  );
}

export const Route = createFileRoute("/states")({ component: States });
