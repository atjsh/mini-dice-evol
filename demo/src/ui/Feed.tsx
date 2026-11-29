import { gsap } from "gsap";
import { forwardRef, useLayoutEffect, useRef, type ReactNode } from "react";

import type { Face } from "../dice/faces.ts";
import { DieFace } from "../dice/stage/Dice2D.tsx";
import { useReducedMotion } from "../settings.ts";

/** MD-0002's client layers, shown only in the debug display (MD-0011). */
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

export interface FeedItem {
  id: string;
  side: "me" | "game";
  kind: "dice" | "card" | "bubble" | "line";
  title?: string;
  body?: string;
  art?: string;
  faces?: [Face, Face];
  tone?: "good" | "bad" | "info" | "warn";
  action?: { label: string; onClick: () => void; disabled?: boolean };
  debug?: DebugInfo;
}

const TONE: Record<NonNullable<FeedItem["tone"]>, string> = {
  good: "text-v1-gain",
  bad: "text-v1-loss",
  info: "text-v1-text/90",
  warn: "text-v1-pending",
};

const LAYER: Record<Layer, string> = {
  confirmed: "bg-emerald-950 text-emerald-300",
  opened: "bg-amber-950 text-amber-300",
  pending: "bg-violet-950 text-violet-300",
};

function Debug({ d }: { d: DebugInfo }) {
  return (
    <div className="mt-2 flex flex-wrap gap-1 font-mono text-[10px] leading-tight">
      <span className={`rounded px-1.5 py-0.5 ${LAYER[d.layer]}`}>
        {d.layer}
      </span>
      {d.state ? (
        <span className="rounded bg-v1-text px-1.5 py-0.5 text-v1-bg">
          {d.state}
        </span>
      ) : null}
      {d.ticket !== undefined ? (
        <span className="rounded bg-white/10 px-1.5 py-0.5 text-v1-dim">
          ticket {d.ticket}
        </span>
      ) : null}
      {d.requestId ? (
        <span className="rounded bg-white/10 px-1.5 py-0.5 text-v1-dim">
          {d.requestId}
        </span>
      ) : null}
      {d.intakeMs !== undefined ? (
        <span className="rounded bg-white/10 px-1.5 py-0.5 text-v1-dim">
          edge {d.intakeMs} ms
        </span>
      ) : null}
      {d.seoulMs !== undefined ? (
        <span className="rounded bg-white/10 px-1.5 py-0.5 text-v1-dim">
          Seoul {d.seoulMs} ms
        </span>
      ) : null}
      {d.note ? (
        <span className="rounded bg-white/10 px-1.5 py-0.5 text-v1-dim">
          {d.note}
        </span>
      ) : null}
    </div>
  );
}

export function TypingBubble() {
  return (
    <span
      className="typing inline-flex gap-1 text-2xl leading-none font-bold text-v1-dim"
      aria-label="…"
    >
      <span>•</span>
      <span>•</span>
      <span>•</span>
    </span>
  );
}

export const FeedRow = forwardRef<
  HTMLLIElement,
  { item: FeedItem; debug: boolean }
>(function FeedRow({ item, debug }, ref) {
  const mine = item.side === "me";
  let content: ReactNode;
  if (item.kind === "bubble") content = <TypingBubble />;
  else if (item.kind === "dice" && item.faces)
    content = (
      <div className="flex items-center gap-2">
        <DieFace value={item.faces[0]} size={30} />
        <DieFace value={item.faces[1]} size={30} />
        {item.body ? (
          <span className="text-sm font-semibold">{item.body}</span>
        ) : null}
      </div>
    );
  else
    content = (
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          {item.title ? (
            <p className="text-sm font-semibold">{item.title}</p>
          ) : null}
          {item.body ? (
            <p className={`text-sm ${TONE[item.tone ?? "info"]}`}>
              {item.body}
            </p>
          ) : null}
          {item.action ? (
            <button
              type="button"
              onClick={item.action.onClick}
              disabled={item.action.disabled}
              className="mt-2 rounded-lg bg-v1-blue px-4 py-1.5 text-sm font-semibold text-white active:translate-y-px disabled:opacity-50"
            >
              {item.action.label}
            </button>
          ) : null}
        </div>
        {item.art ? (
          <img
            src={item.art}
            alt=""
            className="size-14 shrink-0 rounded-xl object-cover"
          />
        ) : null}
      </div>
    );
  const line = item.kind === "line";
  return (
    <li ref={ref} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
      <div
        className={
          line
            ? "w-full rounded-lg bg-v1-panel px-3 py-2 text-center text-xs font-medium"
            : `max-w-[85%] rounded-2xl px-3.5 py-2.5 ${mine ? "rounded-br-md bg-v1-mine text-v1-text" : "rounded-bl-md bg-v1-card text-v1-text"}`
        }
      >
        {line ? (
          <>
            <span className={TONE[item.tone ?? "info"]}>{item.body}</span>
            {item.action ? (
              <button
                type="button"
                onClick={item.action.onClick}
                className="ml-2 underline"
              >
                {item.action.label}
              </button>
            ) : null}
          </>
        ) : (
          content
        )}
        {debug && item.debug ? <Debug d={item.debug} /> : null}
      </div>
    </li>
  );
});

/** The chat-style feed (MD-0009). New items slide in; reduced motion turns that off. */
export function Feed({
  items,
  debug,
  listRef,
}: {
  items: FeedItem[];
  debug: boolean;
  listRef?: React.RefObject<HTMLOListElement | null>;
}) {
  const reduced = useReducedMotion();
  const own = useRef<HTMLOListElement>(null);
  const ref = listRef ?? own;
  const seen = useRef(new Set<string>());
  const bottom = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const list = ref.current;
    if (!list) return;
    const fresh = [...list.children].filter((el) => {
      const id = (el as HTMLElement).dataset.id!;
      if (seen.current.has(id)) return false;
      seen.current.add(id);
      return true;
    });
    if (!reduced && fresh.length)
      gsap.from(fresh, {
        y: 14,
        opacity: 0,
        scale: 0.96,
        duration: 0.28,
        ease: "back.out(2)",
        stagger: 0.05,
      });
    bottom.current?.scrollIntoView({
      block: "end",
      behavior: reduced ? "auto" : "smooth",
    });
  }, [items, reduced, ref]);

  return (
    <div className="h-full overflow-y-auto bg-v1-bg px-3 py-3">
      <ol ref={ref} className="flex flex-col gap-2">
        {items.map((it) => (
          <FeedRowWithId key={it.id} item={it} debug={debug} />
        ))}
      </ol>
      <div ref={bottom} />
    </div>
  );
}

function FeedRowWithId({ item, debug }: { item: FeedItem; debug: boolean }) {
  return (
    <FeedRow
      item={item}
      debug={debug}
      ref={(el) => {
        if (el) el.dataset.id = item.id;
      }}
    />
  );
}
