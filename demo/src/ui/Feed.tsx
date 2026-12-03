import { cn } from "cn";
import { gsap } from "gsap";
import {
  forwardRef,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";

import type { Face } from "../dice/faces.ts";
import { DieFace } from "../dice/stage/Dice2D.tsx";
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
import { Field, FieldLabel } from "../ui-kit/components/field.tsx";
import { Input } from "../ui-kit/components/input.tsx";

export type Layer = "confirmed" | "opened" | "pending";

export interface DebugInfo {
  layer: Layer;
  state?: string;
  requestId?: string;
  ticket?: number;
  intakeMs?: number;
  seoulMs?: number;
  note?: string;
}

export interface FeedChoice {
  id: string;
  label: string;
  onSelect: () => void;
}

export interface LandFormSpec {
  title: string;
  priceLabel: string;
  priceValue: string;
  tollLabel: string;
  tollValue: string;
  durationLabel: string;
  durationValue: string;
  nameLabel: string;
  namePlaceholder: string;
  defaultName: string;
  submitLabel: string;
  doneLabel: string;
  resolved: boolean;
  onBuy: (name: string) => void;
}

export interface StockCardSpec {
  ticker: string;
  name: string;
  priceLabel: string;
  priceValue: string;
  deltaLabel: string;
  deltaValue: string;
  maxLabel: string;
  maxValue: string;
  maxQty: number;
  qtyLabel: string;
  qtyPlaceholder: string;
  buyLabel: string;
  sellLabel?: string;
  onBuy: (qty: number) => void;
  onSellAll?: () => void;
}

export interface FeedItem {
  id: string;
  side: "me" | "game";
  kind:
    "dice" | "card" | "bubble" | "line" | "choices" | "landForm" | "stockForm";
  title?: string;
  body?: string;
  subtitle?: string;
  art?: string;
  faces?: [Face, Face];
  tone?: "good" | "bad" | "info" | "warn";
  choices?: FeedChoice[];
  resolved?: boolean;
  landForm?: LandFormSpec;
  stockCards?: StockCardSpec[];
  doneLabel?: string;
  debug?: DebugInfo;
}

const TONE: Record<NonNullable<FeedItem["tone"]>, string> = {
  good: "text-minidice-gain font-medium",
  bad: "text-minidice-loss font-medium",
  info: "text-foreground/90",
  warn: "text-minidice-pending font-medium",
};

function DebugChips({ d }: { d: DebugInfo }) {
  return (
    <div className="mt-2 flex flex-wrap gap-1 font-mono text-[10px] leading-tight">
      <Badge
        variant="secondary"
        className={cn(
          "h-4 px-1.5 text-[10px]",
          d.layer === "confirmed" &&
            "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300",
          d.layer === "opened" &&
            "bg-amber-500/15 text-amber-600 dark:text-amber-300",
          d.layer === "pending" &&
            "bg-violet-500/15 text-violet-600 dark:text-violet-300",
        )}
      >
        {d.layer}
      </Badge>
      {d.state ? (
        <Badge variant="outline" className="h-4 px-1.5 text-[10px]">
          {d.state}
        </Badge>
      ) : null}
      {d.ticket !== undefined ? (
        <Badge variant="secondary" className="h-4 px-1.5 text-[10px]">
          #{d.ticket}
        </Badge>
      ) : null}
      {d.intakeMs !== undefined ? (
        <Badge variant="secondary" className="h-4 px-1.5 text-[10px]">
          edge {d.intakeMs}ms
        </Badge>
      ) : null}
      {d.seoulMs !== undefined ? (
        <Badge variant="secondary" className="h-4 px-1.5 text-[10px]">
          Seoul {d.seoulMs}ms
        </Badge>
      ) : null}
      {d.note ? (
        <Badge variant="secondary" className="h-4 px-1.5 text-[10px]">
          {d.note}
        </Badge>
      ) : null}
    </div>
  );
}

export function TypingBubble() {
  return (
    <span
      className="typing inline-flex gap-1 text-xl leading-none font-bold text-muted-foreground"
      aria-label="…"
    >
      <span>•</span>
      <span>•</span>
      <span>•</span>
    </span>
  );
}

function LandFormBubble({ spec }: { spec: LandFormSpec }) {
  const [name, setName] = useState(spec.defaultName);

  if (spec.resolved) {
    return (
      <Card size="sm" className="w-64 border bg-card">
        <CardHeader>
          <CardTitle className="text-base">{spec.title}</CardTitle>
        </CardHeader>
        <CardContent className="text-xs text-muted-foreground">
          {spec.doneLabel}
        </CardContent>
      </Card>
    );
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    spec.onBuy(name);
  };

  return (
    <Card size="sm" className="w-72 border bg-card">
      <CardHeader>
        <CardTitle className="text-lg font-bold">{spec.title}</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <div>
            <p className="text-xs font-semibold text-muted-foreground">
              {spec.priceLabel}
            </p>
            <p className="text-lg font-bold tabular-nums">{spec.priceValue}</p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <p className="text-xs font-semibold text-muted-foreground">
                {spec.tollLabel}
              </p>
              <p className="text-sm font-semibold tabular-nums">
                {spec.tollValue}
              </p>
            </div>
            <div>
              <p className="text-xs font-semibold text-muted-foreground">
                {spec.durationLabel}
              </p>
              <p className="text-sm font-semibold tabular-nums">
                {spec.durationValue}
              </p>
            </div>
          </div>
          <Field>
            <FieldLabel className="text-xs">{spec.nameLabel}</FieldLabel>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={spec.namePlaceholder}
              maxLength={24}
            />
          </Field>
          <Button
            type="submit"
            className="w-full bg-minidice-blue text-white hover:bg-blue-500"
          >
            {spec.submitLabel}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

function StockCardItem({ card }: { card: StockCardSpec }) {
  const [qty, setQty] = useState(card.maxQty > 0 ? "1" : "");

  const handleBuy = (e: FormEvent) => {
    e.preventDefault();
    const parsed = Math.max(
      1,
      Math.min(card.maxQty, Math.floor(Number(qty) || 0)),
    );
    if (parsed > 0) card.onBuy(parsed);
  };

  return (
    <Card size="sm" className="w-64 shrink-0 border bg-card">
      <CardHeader>
        <p className="text-xs font-medium text-muted-foreground">{card.name}</p>
        <CardTitle className="text-xl font-extrabold tracking-tight">
          {card.ticker}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-2">
          <div>
            <p className="text-[11px] font-semibold text-muted-foreground">
              {card.priceLabel}
            </p>
            <p className="text-sm font-bold tabular-nums">{card.priceValue}</p>
          </div>
          <div>
            <p className="text-[11px] font-semibold text-muted-foreground">
              {card.maxLabel}
            </p>
            <p className="text-sm font-semibold tabular-nums">
              {card.maxValue}
            </p>
          </div>
        </div>
        <div>
          <p className="text-[11px] font-semibold text-muted-foreground">
            {card.deltaLabel}
          </p>
          <p className="text-xs font-medium tabular-nums">{card.deltaValue}</p>
        </div>
        <form onSubmit={handleBuy} className="flex flex-col gap-2">
          <Field>
            <FieldLabel className="text-xs">{card.qtyLabel}</FieldLabel>
            <Input
              type="number"
              min={1}
              max={Math.max(1, card.maxQty)}
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              placeholder={card.qtyPlaceholder}
              disabled={card.maxQty <= 0}
            />
          </Field>
          <Button
            type="submit"
            disabled={card.maxQty <= 0}
            className="w-full bg-minidice-blue text-white hover:bg-blue-500"
          >
            {card.buyLabel}
          </Button>
          {card.sellLabel && card.onSellAll ? (
            <Button
              type="button"
              variant="outline"
              onClick={card.onSellAll}
              className="w-full"
            >
              {card.sellLabel}
            </Button>
          ) : null}
        </form>
      </CardContent>
    </Card>
  );
}

const FeedRow = forwardRef<
  HTMLLIElement,
  { item: FeedItem; debug: boolean; hideDiceSlots: boolean }
>(function FeedRow({ item, debug, hideDiceSlots }, ref) {
  const mine = item.side === "me";

  if (item.kind === "landForm" && item.landForm) {
    return (
      <li ref={ref} className="flex justify-start">
        <div>
          <LandFormBubble spec={item.landForm} />
          {debug && item.debug ? <DebugChips d={item.debug} /> : null}
        </div>
      </li>
    );
  }

  if (item.kind === "stockForm" && item.stockCards) {
    if (item.resolved) {
      return (
        <li ref={ref} className="flex justify-start">
          <Card size="sm" className="w-64 border bg-card">
            <CardContent className="text-xs text-muted-foreground">
              {item.doneLabel}
            </CardContent>
          </Card>
        </li>
      );
    }
    return (
      <li ref={ref} className="flex w-full justify-start">
        <div className="flex max-w-full gap-2.5 overflow-x-auto pb-1">
          {item.stockCards.map((card) => (
            <StockCardItem key={card.ticker} card={card} />
          ))}
        </div>
      </li>
    );
  }

  let content: ReactNode;
  if (item.kind === "bubble") {
    content = <TypingBubble />;
  } else if (item.kind === "dice" && item.faces) {
    content = (
      <div className="flex flex-col items-end gap-1.5">
        {item.body ? (
          <span className="text-xs font-semibold text-zinc-400">
            {item.body}
          </span>
        ) : null}
        <div className="flex items-center gap-2">
          <span
            data-die-slot={`${item.id}-0`}
            className={cn(
              "inline-flex transition-opacity duration-200",
              hideDiceSlots ? "opacity-0" : "opacity-100",
            )}
          >
            <DieFace value={item.faces[0]} size={32} />
          </span>
          <span
            className={cn(
              "text-sm font-bold text-zinc-400 transition-opacity duration-200",
              hideDiceSlots ? "opacity-0" : "opacity-100",
            )}
          >
            +
          </span>
          <span
            data-die-slot={`${item.id}-1`}
            className={cn(
              "inline-flex transition-opacity duration-200",
              hideDiceSlots ? "opacity-0" : "opacity-100",
            )}
          >
            <DieFace value={item.faces[1]} size={32} />
          </span>
        </div>
        {item.subtitle ? (
          <span className="text-xs font-semibold text-blue-300">
            {item.subtitle}
          </span>
        ) : null}
      </div>
    );
  } else if (item.kind === "choices" && item.choices) {
    content = (
      <div className="flex flex-col gap-2.5">
        {item.body ? (
          <p className="text-sm text-foreground">{item.body}</p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          {item.choices.map((c) => (
            <Button
              key={c.id}
              type="button"
              size="lg"
              disabled={item.resolved}
              onClick={c.onSelect}
              className={cn(
                "px-5 font-semibold",
                item.resolved
                  ? "bg-muted text-muted-foreground"
                  : "bg-minidice-blue text-white hover:bg-blue-500",
              )}
            >
              {c.label}
            </Button>
          ))}
        </div>
      </div>
    );
  } else {
    content = (
      <div className="flex items-start gap-3.5">
        <div className="min-w-0 flex-1">
          {item.title ? (
            <p className="text-base leading-snug font-bold md:text-lg">
              {item.title}
            </p>
          ) : null}
          {item.body ? (
            <p
              className={cn(
                "text-sm md:text-base",
                item.title && "mt-0.5",
                mine ? "text-zinc-100" : TONE[item.tone ?? "info"],
              )}
            >
              {item.body}
            </p>
          ) : null}
        </div>
        {item.art ? (
          <img
            src={item.art}
            alt=""
            className="size-20 shrink-0 rounded-xl bg-background/80 object-contain object-bottom md:size-24"
          />
        ) : null}
      </div>
    );
  }

  const line = item.kind === "line";

  return (
    <li
      ref={ref}
      className={cn("flex", mine ? "justify-end" : "justify-start")}
    >
      <div
        className={
          line
            ? "w-full rounded-2xl bg-[var(--surface-line)] px-4 py-2 text-center text-xs font-semibold md:text-sm"
            : cn(
                "max-w-[88%] px-4 py-3 md:max-w-[78%] md:px-5",
                mine
                  ? "rounded-2xl rounded-br-sm bg-zinc-800 text-zinc-100 dark:bg-slate-800"
                  : "rounded-3xl rounded-bl-md bg-muted text-foreground dark:bg-zinc-800/95",
              )
        }
      >
        {line ? (
          <span className={TONE[item.tone ?? "info"]}>{item.body}</span>
        ) : (
          content
        )}
        {debug && item.debug ? <DebugChips d={item.debug} /> : null}
      </div>
    </li>
  );
});

export function Feed({
  items,
  debug,
  pendingRevealId,
  dockInsetPx = 180,
  onUserScroll,
}: {
  items: FeedItem[];
  debug: boolean;
  pendingRevealId: string | null;
  dockInsetPx?: number;
  onUserScroll?: () => void;
}) {
  const { t } = useI18n();
  const reduced = useReducedMotion();
  const scrollRef = useRef<HTMLDivElement>(null);
  const isNearBottomRef = useRef(true);
  const listRef = useRef<HTMLOListElement>(null);
  const seen = useRef(new Set<string>());

  useLayoutEffect(() => {
    if (items.length === 0) {
      seen.current.clear();
      return;
    }
    const list = listRef.current;
    if (!list) return;
    const fresh: Element[] = [];
    const freshIds = new Set<string>();
    for (const el of list.children) {
      const id = (el as HTMLElement).dataset.id;
      if (!id || seen.current.has(id)) continue;
      seen.current.add(id);
      fresh.push(el);
      freshIds.add(id);
    }
    if (fresh.length === 0) return;

    if (!reduced) {
      gsap.from(fresh, {
        y: 12,
        opacity: 0,
        scale: 0.97,
        duration: 0.25,
        ease: "power2.out",
        stagger: 0.04,
      });
    }

    const hasNewMeItem = items.some(
      (it) => it.side === "me" && freshIds.has(it.id),
    );
    if (!isNearBottomRef.current && !hasNewMeItem) return;

    const raf = requestAnimationFrame(() => {
      const el = scrollRef.current;
      if (!el) return;
      el.scrollTo({
        top: el.scrollHeight,
        behavior: reduced ? "auto" : "smooth",
      });
    });
    return () => cancelAnimationFrame(raf);
  }, [items, reduced]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    isNearBottomRef.current =
      el.scrollHeight - el.scrollTop - el.clientHeight < 96;
  };

  return (
    <div
      ref={scrollRef}
      onScroll={handleScroll}
      onWheel={onUserScroll}
      onTouchMove={onUserScroll}
      style={{
        paddingBottom: dockInsetPx + 24,
        WebkitOverflowScrolling: "touch",
      }}
      className="h-full overflow-y-auto overscroll-y-contain px-3 pt-4 [overflow-anchor:none] md:px-6 md:pt-6"
    >
      <div className="mx-auto flex max-w-4xl flex-col gap-3">
        <div className="mx-auto my-2 w-fit rounded-2xl bg-blue-100 px-5 py-2.5 text-center text-sm font-semibold text-blue-950 md:text-base dark:bg-slate-800 dark:text-slate-100">
          {t("app.welcome")}
        </div>
        <ol ref={listRef} className="flex flex-col gap-2.5">
          {items.map((it) => (
            <FeedRowWithId
              key={it.id}
              item={it}
              debug={debug}
              hideDiceSlots={pendingRevealId === it.id}
            />
          ))}
        </ol>
      </div>
    </div>
  );
}

function FeedRowWithId({
  item,
  debug,
  hideDiceSlots,
}: {
  item: FeedItem;
  debug: boolean;
  hideDiceSlots: boolean;
}) {
  return (
    <FeedRow
      item={item}
      debug={debug}
      hideDiceSlots={hideDiceSlots}
      ref={(el) => {
        if (el) el.dataset.id = item.id;
      }}
    />
  );
}
