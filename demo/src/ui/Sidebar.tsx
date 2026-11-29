import { cn } from "cn";
import { gsap } from "gsap";
import { Bell, RotateCcw, Settings2, Trophy } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import type { StockHolding } from "../game/useGame.ts";
import { useI18n } from "../i18n/I18n.tsx";
import { useReducedMotion } from "../settings.ts";
import { Badge } from "../ui-kit/components/badge.tsx";
import { Button } from "../ui-kit/components/button.tsx";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "../ui-kit/components/card.tsx";
import { Separator } from "../ui-kit/components/separator.tsx";
import { ThemePicker } from "../ui-kit/components/theme-picker.tsx";
import { Wordmark } from "./Wordmark.tsx";

export function CashTicker({
  units,
  className,
}: {
  units: number;
  className?: string;
}) {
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
      duration: 0.55,
      ease: "power2.out",
      onUpdate: () => setShown(Math.round(o.v)),
    });
    from.current = units;
    return () => {
      tw.kill();
    };
  }, [units, reduced]);

  return (
    <span className={cn("tabular-nums", className)}>
      {money(reduced ? units : shown)}
    </span>
  );
}

export interface SidebarProps {
  cash: number;
  stock: StockHolding | null;
  stockValue: number;
  totalAssets: number;
  startedAt: number;
  unreadCount: number;
  onOpenRanking: () => void;
  onOpenNotifications: () => void;
  onOpenSettings: () => void;
  onReset: () => void;
  compactHeader?: boolean;
}

export function SidebarContent({
  cash,
  stock,
  stockValue,
  totalAssets,
  startedAt,
  unreadCount,
  onOpenRanking,
  onOpenNotifications,
  onOpenSettings,
  onReset,
  compactHeader = false,
}: SidebarProps) {
  const { t, locale, money } = useI18n();
  const startDate = new Intl.DateTimeFormat(locale, {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(new Date(startedAt));

  const pnl = stock ? stockValue - stock.costBasis : null;

  return (
    <div className="flex h-full flex-col gap-3">
      {!compactHeader ? (
        <div className="flex items-center justify-between px-1 pt-1">
          <Wordmark size="lg" />
          <div className="flex items-center gap-1">
            <ThemePicker />
            <Button
              variant="ghost"
              size="icon"
              onClick={onOpenSettings}
              aria-label={t("sidebar.settings")}
            >
              <Settings2 />
            </Button>
          </div>
        </div>
      ) : null}

      <div className="flex flex-1 flex-col gap-3 overflow-y-auto pr-0.5 pb-4">
        <Card size="sm">
          <CardHeader className="pb-0">
            <CardTitle className="flex items-center gap-2 text-lg font-bold">
              <span aria-hidden>😀</span>
              {t("sidebar.account")}
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <div>
              <p className="text-base font-bold text-foreground">PlayerOne</p>
              <p className="text-xs font-medium text-muted-foreground">
                {t("sidebar.started", { date: startDate })}
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <Button
                variant="secondary"
                size="sm"
                onClick={onOpenRanking}
                className="gap-1.5"
              >
                <Trophy className="size-3.5" />
                {t("sidebar.ranking")}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={onOpenNotifications}
                className="gap-1.5"
              >
                <Bell className="size-3.5" />
                {t("sidebar.notifications")}
                {unreadCount > 0 ? (
                  <Badge className="ml-0.5 h-4 min-w-4 px-1 text-[10px]">
                    {unreadCount}
                  </Badge>
                ) : null}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={onOpenSettings}
                className="gap-1.5"
              >
                <Settings2 className="size-3.5" />
                {t("sidebar.settings")}
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card size="sm">
          <CardHeader className="pb-0">
            <CardTitle className="flex items-center gap-2 text-lg font-bold">
              <span aria-hidden>💵</span>
              {t("sidebar.assets")}
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <div>
              <p className="text-xs font-semibold text-muted-foreground">
                {t("sidebar.totalAssets")}
              </p>
              <p className="text-2xl font-extrabold tracking-tight text-foreground">
                <CashTicker units={totalAssets} />
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <p className="text-xs font-semibold text-muted-foreground">
                  {t("sidebar.cash")}
                </p>
                <p className="text-base font-bold text-foreground">
                  <CashTicker units={cash} />
                </p>
              </div>
              <div>
                <p className="text-xs font-semibold text-muted-foreground">
                  {t("sidebar.stockValue")}
                </p>
                <p className="text-base font-bold text-foreground">
                  <CashTicker units={stockValue} />
                </p>
              </div>
            </div>

            <Separator />

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <p className="font-semibold text-muted-foreground">
                  {t("sidebar.holding")}
                </p>
                <p className="mt-0.5 font-semibold text-foreground">
                  {stock
                    ? t("sidebar.shares", {
                        ticker: stock.ticker,
                        count: stock.shares,
                      })
                    : "—"}
                </p>
              </div>
              <div>
                <p className="font-semibold text-muted-foreground">
                  {t("sidebar.doubleDelta")}
                </p>
                <p className="mt-0.5 font-medium text-foreground tabular-nums">
                  {stock
                    ? `↑${money(stock.upDelta)} ↓${money(stock.downDelta)}`
                    : "—"}
                </p>
              </div>
              <div>
                <p className="font-semibold text-muted-foreground">
                  {t("sidebar.pricePerShare")}
                </p>
                <p className="mt-0.5 font-medium text-foreground tabular-nums">
                  {stock
                    ? `${money(stock.startPrice)} → ${money(stock.currentPrice)}`
                    : "—"}
                </p>
              </div>
              <div>
                <p className="font-semibold text-muted-foreground">
                  {t("sidebar.pnl")}
                </p>
                <p
                  className={cn(
                    "mt-0.5 font-semibold tabular-nums",
                    pnl === null
                      ? "text-foreground"
                      : pnl >= 0
                        ? "text-minidice-gain"
                        : "text-minidice-loss",
                  )}
                >
                  {pnl !== null ? money(pnl, true) : "—"}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="mt-auto flex items-center justify-between px-1 pt-2 text-xs text-muted-foreground">
          <span>{t("app.credit")}</span>
          <Button
            variant="ghost"
            size="xs"
            onClick={onReset}
            className="gap-1 text-muted-foreground"
          >
            <RotateCcw className="size-3" />
            {t("app.reset")}
          </Button>
        </div>
      </div>
    </div>
  );
}
