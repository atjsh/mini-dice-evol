import { cn } from "cn";
import { useState } from "react";

import type { RankEntry } from "../game/useGame.ts";
import { useI18n } from "../i18n/I18n.tsx";
import { Badge } from "../ui-kit/components/badge.tsx";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "../ui-kit/components/sheet.tsx";
import { Tabs, TabsList, TabsTrigger } from "../ui-kit/components/tabs.tsx";

export function RankingSheet({
  open,
  onOpenChange,
  entries,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  entries: RankEntry[];
}) {
  const { t, locale, money } = useI18n();
  const [period, setPeriod] = useState("24h");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  const formatAgo = (mins: number) =>
    mins === 0
      ? rtf.format(0, "second")
      : mins < 60
        ? rtf.format(-mins, "minute")
        : rtf.format(-Math.round(mins / 60), "hour");

  const filtered =
    period === "24h"
      ? entries
      : period === "7d"
        ? [...entries].sort(
            (a, b) =>
              b.cash + b.stockValue * 1.05 - (a.cash + a.stockValue * 1.05),
          )
        : entries;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full max-w-md p-0">
        <SheetHeader className="border-b px-5 py-4">
          <SheetTitle className="text-lg font-bold">
            🏆 {t("ranking.title")}
          </SheetTitle>
        </SheetHeader>
        <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-5">
          <Tabs value={period} onValueChange={(v) => setPeriod(String(v))}>
            <TabsList className="w-full">
              <TabsTrigger value="24h">{t("ranking.tab24h")}</TabsTrigger>
              <TabsTrigger value="7d">{t("ranking.tab7d")}</TabsTrigger>
              <TabsTrigger value="all">{t("ranking.tabAll")}</TabsTrigger>
            </TabsList>
          </Tabs>

          <div className="flex flex-col gap-2.5">
            {filtered.map((entry, idx) => {
              const rank = idx + 1;
              const openDetail = expandedId === entry.id;
              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => setExpandedId(openDetail ? null : entry.id)}
                  className={cn(
                    "w-full cursor-pointer rounded-2xl border p-4 text-left transition-colors hover:bg-muted/60",
                    entry.isYou
                      ? "border-minidice-blue/50 bg-muted/40"
                      : "bg-card",
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={cn(
                        "text-sm font-bold",
                        rank === 1
                          ? "text-amber-500"
                          : rank === 2
                            ? "text-zinc-400"
                            : rank === 3
                              ? "text-amber-700"
                              : "text-muted-foreground",
                      )}
                    >
                      {t("ranking.rank", { rank })}
                    </span>
                    {entry.isYou ? (
                      <Badge variant="secondary">{t("ranking.you")}</Badge>
                    ) : null}
                  </div>
                  <p className="mt-1 text-base font-bold text-foreground">
                    {entry.name}
                  </p>
                  <p className="mt-0.5 text-sm font-semibold text-muted-foreground tabular-nums">
                    {t("ranking.balance", {
                      amount: money(entry.cash + entry.stockValue),
                    })}
                  </p>
                  <p className="text-xs text-muted-foreground/75">
                    {formatAgo(entry.minutesAgo)}
                  </p>
                  {openDetail ? (
                    <div className="mt-3 grid grid-cols-2 gap-2 border-t pt-2.5 text-xs">
                      <div>
                        <p className="text-muted-foreground">
                          {t("sidebar.cash")}
                        </p>
                        <p className="font-semibold tabular-nums">
                          {money(entry.cash)}
                        </p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">
                          {t("sidebar.stockValue")}
                        </p>
                        <p className="font-semibold tabular-nums">
                          {money(entry.stockValue)}
                        </p>
                      </div>
                    </div>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
