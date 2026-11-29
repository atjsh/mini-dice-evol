import { createFileRoute } from "@tanstack/react-router";
import { gsap } from "gsap";
import { Settings2, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { ThrowController } from "../dice/controller.ts";
import { DiceStage } from "../dice/stage/DiceStage.tsx";
import { useGame } from "../game/useGame.ts";
import { useI18n, type MessageKey } from "../i18n/I18n.tsx";
import { BOARD } from "../mock/board.ts";
import { useReducedMotion, useSettings } from "../settings.ts";
import { art } from "../ui/art.ts";
import { Feed } from "../ui/Feed.tsx";
import { SettingsPanel } from "../ui/SettingsPanel.tsx";

/** The cash counter ticks to its new value (MD-0009), formatted in the display currency. */
function CashTicker({ units }: { units: number }) {
  const { money } = useI18n();
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(units);
  const from = useRef(units);
  useEffect(() => {
    if (reduced) {
      from.current = units;
      return;
    }
    const o = { v: from.current };
    const tw = gsap.to(o, {
      v: units,
      duration: 0.6,
      ease: "power2.out",
      onUpdate: () => setShown(Math.round(o.v)),
    });
    from.current = units;
    return () => void tw.kill();
  }, [units, reduced]);
  return <span className="tabular-nums">{money(reduced ? units : shown)}</span>;
}

/** The next stops, sliding along as the token moves (MD-0009). */
function StopStrip({ position }: { position: number }) {
  const { t } = useI18n();
  const reduced = useReducedMotion();
  const strip = useRef<HTMLOListElement>(null);
  useEffect(() => {
    if (!reduced && strip.current)
      gsap.from(strip.current.children, {
        x: 40,
        opacity: 0,
        duration: 0.35,
        stagger: 0.04,
        ease: "back.out(1.6)",
      });
  }, [position, reduced]);
  const next = Array.from(
    { length: 7 },
    (_, k) => (position + k) % BOARD.length,
  );
  return (
    <ol ref={strip} className="flex gap-2 overflow-x-auto px-3 py-2">
      {next.map((stop, k) => {
        const a = BOARD[stop]!.art;
        return (
          <li
            key={`${position}-${stop}`}
            className={`flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${k === 0 ? "bg-v1-blue text-white" : "bg-v1-card text-v1-text"}`}
          >
            {a ? (
              <img
                src={art(a)}
                alt=""
                className="size-5 rounded-full object-cover"
              />
            ) : null}
            {k > 0 ? <span className="text-v1-dim">+{k}</span> : null}
            {t(`stop.${stop}` as MessageKey)}
          </li>
        );
      })}
    </ol>
  );
}

function Game() {
  const { t } = useI18n();
  const settings = useSettings();
  const reduced = useReducedMotion();
  const controller = useMemo(() => new ThrowController(), []);
  const { feed, position, cash, onLanded } = useGame();
  const [open, setOpen] = useState(false);
  const [lump, setLump] = useState(false);
  const list = useRef<HTMLOListElement>(null);

  // Under the Feed (MD-0010, meta): the dice travel under the feed cards, which bulge as they pass.
  const wave = useCallback(() => {
    const rows = list.current ? [...list.current.children].reverse() : [];
    if (reduced || !rows.length) return;
    gsap.fromTo(
      rows,
      { y: 0, scale: 1 },
      {
        y: -7,
        scale: 1.025,
        duration: 0.14,
        yoyo: true,
        repeat: 1,
        stagger: 0.05,
        ease: "sine.inOut",
      },
    );
  }, [reduced]);
  const onCue = useCallback(
    (name: string) => {
      if (name === "feed:enter") setLump(true);
      if (
        name === "feed:enter" ||
        name === "feed:lump" ||
        name === "feed:wiggle"
      )
        wave();
      if (name === "feed:pop" || name === "feed:lost") setLump(false);
    },
    [wave],
  );

  return (
    <div className="mx-auto grid h-[calc(100svh-49px)] max-w-6xl grid-cols-[minmax(0,1fr)] grid-rows-[auto_1fr_auto_minmax(280px,42svh)] bg-v1-bg text-v1-text lg:grid-cols-[minmax(0,1fr)_440px] lg:grid-rows-[auto_1fr_auto] lg:gap-x-4 lg:px-4 lg:pb-4">
      <div className="flex items-center justify-between px-4 py-2 lg:col-span-2">
        <div>
          <p className="text-xs font-medium text-v1-dim">{t("game.cash")}</p>
          <p className="text-2xl font-semibold">
            <CashTicker units={cash} />
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="rounded-xl bg-v1-card p-2 text-v1-text hover:bg-white/15"
          aria-label={t("settings.title")}
        >
          <Settings2 className="size-5" />
        </button>
      </div>

      <section className="relative min-h-0 lg:row-span-2">
        {lump ? (
          <p className="absolute inset-x-0 top-1 z-10 text-center text-xs font-medium text-v1-meta">
            {t("feed.lumpHint")}
          </p>
        ) : null}
        <Feed items={feed} debug={settings.debug} listRef={list} />
      </section>

      <div className="border-y border-white/10 bg-v1-panel lg:col-start-2 lg:row-start-2 lg:self-end lg:rounded-xl lg:border lg:border-0">
        <StopStrip position={position} />
      </div>

      <DiceStage
        controller={controller}
        onCue={onCue}
        onLanded={onLanded}
        showStats={settings.debug}
        className="m-3 lg:col-start-2 lg:row-start-3 lg:m-0 lg:h-[420px]"
      />

      {open ? (
        <div
          className="fixed inset-0 z-40 flex justify-end bg-black/50"
          onClick={() => setOpen(false)}
        >
          <aside
            className="h-full w-full max-w-sm overflow-y-auto bg-background p-5 text-foreground"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-xl font-semibold">{t("settings.title")}</h2>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="close"
                className="rounded-full p-1 hover:bg-muted"
              >
                <X className="size-5" />
              </button>
            </div>
            <SettingsPanel />
          </aside>
        </div>
      ) : null}
    </div>
  );
}

export const Route = createFileRoute("/game")({ component: Game });
