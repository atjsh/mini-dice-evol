import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useMemo, useState } from "react";

import { ThrowController } from "../dice/controller.ts";
import { DiceStage } from "../dice/stage/DiceStage.tsx";
import { useI18n } from "../i18n/I18n.tsx";
import { art } from "../ui/art.ts";
import { Feed, type FeedItem } from "../ui/Feed.tsx";
import { SettingsPanel } from "../ui/SettingsPanel.tsx";

/** MD-0010's playground: every effect, any latency, any tier, forced faces. */
function DicePage() {
  const { t, money } = useI18n();
  const controller = useMemo(() => new ThrowController(), []);
  const [log, setLog] = useState<string[]>([]);

  const sample: FeedItem[] = [
    {
      id: "a",
      side: "game",
      kind: "card",
      title: t("stop.4"),
      body: t("feed.gain", { stop: t("stop.4"), amount: money(23_410, true) }),
      tone: "good",
    },
    {
      id: "b",
      side: "game",
      kind: "card",
      title: t("stop.8"),
      body: t("feed.loss", { stop: t("stop.8"), amount: money(-4_379, true) }),
      tone: "bad",
      art: art("fire"),
    },
    {
      id: "c",
      side: "game",
      kind: "card",
      title: t("stop.10"),
      body: t("feed.landOwned", { land: "Harbor", owner: "Mina" }),
      art: art("land2"),
    },
  ];

  const onCue = useCallback((name: string, level: number) => {
    setLog((l) => [...l.slice(-7), `${name}${level ? ` ·L${level}` : ""}`]);
  }, []);

  return (
    <div className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="grid gap-4">
        <DiceStage
          controller={controller}
          onCue={onCue}
          showStats
          className="h-[58svh] min-h-[360px]"
        />
        <div className="grid gap-3 sm:grid-cols-[1fr_200px]">
          <div className="overflow-hidden rounded-3xl bg-card text-card-foreground shadow-sm ring-1 ring-foreground/5 dark:ring-foreground/10">
            <Feed items={sample} debug={false} />
          </div>
          <div className="rounded-3xl border p-3 font-mono text-[11px] leading-5 text-muted-foreground">
            <p className="mb-1 font-sans text-xs font-medium text-foreground">
              cues
            </p>
            {log.map((l, i) => (
              <p key={i}>{l}</p>
            ))}
          </div>
        </div>
      </div>
      <aside className="h-fit rounded-3xl bg-card p-5 text-card-foreground shadow-sm ring-1 ring-foreground/5 dark:ring-foreground/10">
        <SettingsPanel />
      </aside>
    </div>
  );
}

export const Route = createFileRoute("/dice")({ component: DicePage });
