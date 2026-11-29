import { useCallback, useMemo, useRef, useState } from "react";

import type { Face } from "../dice/faces.ts";
import { rng } from "../dice/random.ts";
import { useI18n, type MessageKey } from "../i18n/I18n.tsx";
import { BOARD } from "../mock/board.ts";
import { askSeoul } from "../mock/server.ts";
import { art } from "../ui/art.ts";
import type { DebugInfo, FeedItem } from "../ui/Feed.tsx";

/** A feed item is stored as a template and values, never as text (MD-0002), so it re-renders in any language. */
type Value =
  string | number | { units: number; signed?: boolean } | { stop: number };
export interface Msg {
  key: MessageKey;
  values?: Record<string, Value>;
}

export interface GameItem extends Omit<FeedItem, "title" | "body" | "action"> {
  title?: Msg;
  body?: Msg;
  action?: { label: Msg; onClick: () => void; disabled?: boolean };
}

const SEOUL_MS = 650;
const BUBBLE_AFTER = 300;
let seq = 0;
const nextId = (p: string) => `${p}-${++seq}`;

export function useGame(initialCash = 150_000) {
  const { t, money } = useI18n();
  const [items, setItems] = useState<GameItem[]>([]);
  const [position, setPosition] = useState(0);
  const [cash, setCash] = useState(initialCash);
  const [owners, setOwners] = useState<Record<number, string>>({});
  const rollNo = useRef(40);
  const positionRef = useRef(0);
  const cashRef = useRef(initialCash);

  const add = useCallback((it: GameItem) => setItems((xs) => [...xs, it]), []);
  const patch = useCallback(
    (id: string, p: Partial<GameItem>) =>
      setItems((xs) => xs.map((x) => (x.id === id ? { ...x, ...p } : x))),
    [],
  );
  const remove = useCallback(
    (id: string) => setItems((xs) => xs.filter((x) => x.id !== id)),
    [],
  );
  const changeCash = useCallback((delta: number) => {
    cashRef.current = Math.max(0, cashRef.current + delta);
    setCash(cashRef.current);
  }, []);

  /** Waits on Seoul. Players see one "…" bubble after 300 ms (MD-0011); the debug display sees the order state. */
  const viaSeoul = useCallback(
    async <T>(value: T, debug: DebugInfo): Promise<T> => {
      const bubble = nextId("bubble");
      const timer = setTimeout(
        () => add({ id: bubble, side: "game", kind: "bubble", debug }),
        BUBBLE_AFTER,
      );
      const v = await askSeoul(value, SEOUL_MS);
      clearTimeout(timer);
      remove(bubble);
      return v;
    },
    [add, remove],
  );

  const landOn = useCallback(
    async (stop: number, faces: [Face, Face], ticket: number) => {
      const s = BOARD[stop]!;
      const a = s.art ? art(s.art) : undefined;
      const r = rng(ticket * 97);
      const opened: DebugInfo = {
        layer: "opened",
        state: "OPENED",
        ticket,
        intakeMs: 58,
        note: "relay → Seoul",
      };
      if (s.kind === "own" || s.kind === "start") {
        let delta = 0;
        if (s.share) delta = -Math.floor(cashRef.current * s.share);
        else if (s.range)
          delta = s.range[0] + Math.floor(r() * (s.range[1] - s.range[0] + 1));
        const id = nextId("card");
        add({
          id,
          side: "game",
          kind: "card",
          title: { key: `stop.${stop}` as MessageKey },
          body: delta
            ? {
                key: delta > 0 ? "feed.gain" : "feed.loss",
                values: {
                  stop: { stop },
                  amount: { units: delta, signed: true },
                },
              }
            : undefined,
          tone: delta >= 0 ? "good" : "bad",
          art: a,
          debug: opened,
        });
        changeCash(delta);
        // The opened result is final; Seoul confirms it quietly later.
        setTimeout(
          () =>
            patch(id, {
              debug: {
                ...opened,
                layer: "confirmed",
                state: "COMMITTED",
                seoulMs: 410,
                note: undefined,
              },
            }),
          SEOUL_MS,
        );
        return;
      }
      if (s.kind === "land" && s.land) {
        const owner = owners[stop] ?? s.land.owner;
        add({
          id: nextId("card"),
          side: "game",
          kind: "card",
          title: { key: `stop.${stop}` as MessageKey },
          body: owner
            ? { key: "feed.landOwned", values: { land: s.land.name, owner } }
            : undefined,
          art: a,
          debug: { ...opened, note: "no effect in ticket" },
        });
        if (owner) {
          const paid = Math.min(cashRef.current, s.land.toll);
          await viaSeoul(null, {
            layer: "pending",
            state: "toll",
            ticket,
            note: "waiting on Seoul",
          });
          changeCash(-paid);
          add({
            id: nextId("toll"),
            side: "game",
            kind: "card",
            body:
              paid < s.land.toll
                ? {
                    key: "feed.tollPartial",
                    values: {
                      owner,
                      paid: { units: paid },
                      toll: { units: s.land.toll },
                    },
                  }
                : {
                    key: "feed.toll",
                    values: { owner, amount: { units: s.land.toll } },
                  },
            tone: "bad",
            debug: {
              layer: "confirmed",
              state: "COMMITTED",
              ticket,
              seoulMs: SEOUL_MS,
            },
          });
          return;
        }
        const offer = nextId("offer");
        const land = s.land;
        add({
          id: offer,
          side: "game",
          kind: "card",
          body: {
            key: "feed.landOffer",
            values: { land: land.name, price: { units: land.price } },
          },
          debug: { layer: "confirmed", note: "signed offer" },
          action: {
            label: { key: "feed.buy" },
            onClick: () => {
              patch(offer, { action: undefined });
              // The header shows the pending spend at once (MD-0002); the hold becomes the price if won.
              changeCash(-land.price);
              const req = `order-${700 + ticket}`;
              add({
                id: nextId("me"),
                side: "me",
                kind: "card",
                body: { key: "feed.buy" },
                debug: {
                  layer: "pending",
                  state: "SUBMITTED",
                  requestId: req,
                  intakeMs: 61,
                },
              });
              void viaSeoul(null, {
                layer: "pending",
                state: "SUBMITTED",
                requestId: req,
              }).then(async () => {
                add({
                  id: nextId("entered"),
                  side: "game",
                  kind: "card",
                  body: { key: "feed.entered", values: { land: land.name } },
                  debug: {
                    layer: "confirmed",
                    state: "ENTERED",
                    requestId: req,
                    note: "hold " + land.price,
                  },
                });
                await viaSeoul(null, {
                  layer: "pending",
                  state: "ENTERED",
                  requestId: req,
                  note: "draw after cutoff",
                });
                setOwners((o) => ({ ...o, [stop]: "you" }));
                add({
                  id: nextId("won"),
                  side: "game",
                  kind: "card",
                  body: {
                    key: "feed.won",
                    values: { land: land.name, minutes: land.minutes },
                  },
                  tone: "good",
                  debug: { layer: "confirmed", state: "WON", requestId: req },
                });
              });
            },
          },
        });
        return;
      }
      if (s.kind === "pool" && s.fee) {
        add({
          id: nextId("card"),
          side: "game",
          kind: "card",
          title: { key: `stop.${stop}` as MessageKey },
          art: a,
          debug: { ...opened, note: "no effect in ticket" },
        });
        await viaSeoul(null, { layer: "pending", state: "pool", ticket });
        changeCash(-s.fee);
        add({
          id: nextId("pool"),
          side: "game",
          kind: "card",
          body: {
            key: "feed.loss",
            values: { stop: { stop }, amount: { units: -s.fee, signed: true } },
          },
          tone: "bad",
          debug: { layer: "confirmed", state: "COMMITTED", ticket },
        });
        return;
      }
      const prompt: MessageKey =
        s.kind === "coin"
          ? "feed.coinToss"
          : s.kind === "rps"
            ? "feed.rps"
            : (`stop.${stop}` as MessageKey);
      add({
        id: nextId("card"),
        side: "game",
        kind: "card",
        title: { key: `stop.${stop}` as MessageKey },
        body: { key: prompt },
        art: a,
        debug: opened,
      });
    },
    [add, changeCash, owners, patch, viaSeoul],
  );

  const onLanded = useCallback(
    (faces: [Face, Face]) => {
      const n = faces[0] + faces[1];
      const ticket = ++rollNo.current;
      const from = positionRef.current;
      const to = (from + n) % BOARD.length;
      positionRef.current = to;
      setPosition(to);
      add({
        id: nextId("dice"),
        side: "me",
        kind: "dice",
        faces,
        body: { key: "feed.moved", values: { count: n, stop: { stop: to } } },
        debug: { layer: "opened", state: "OPENED", ticket, intakeMs: 58 },
      });
      if (from + n >= BOARD.length) {
        add({
          id: nextId("lap"),
          side: "game",
          kind: "line",
          body: {
            key: "feed.lap",
            values: { amount: { units: 10_000, signed: true } },
          },
          tone: "good",
        });
        changeCash(10_000);
      }
      void landOn(to, faces, ticket);
    },
    [add, changeCash, landOn],
  );

  const resolve = useCallback(
    (m: Msg | undefined): string | undefined => {
      if (!m) return undefined;
      const values: Record<string, string | number> = {};
      for (const [k, v] of Object.entries(m.values ?? {})) {
        if (typeof v === "object" && "units" in v)
          values[k] = money(v.units, v.signed);
        else if (typeof v === "object" && "stop" in v)
          values[k] = t(`stop.${v.stop}` as MessageKey);
        else values[k] = v;
      }
      return t(m.key, values);
    },
    [money, t],
  );

  const feed: FeedItem[] = useMemo(
    () =>
      items.map((it) => ({
        ...it,
        title: resolve(it.title),
        body: resolve(it.body),
        action: it.action
          ? { ...it.action, label: resolve(it.action.label)! }
          : undefined,
      })),
    [items, resolve],
  );

  return { feed, position, cash, onLanded, add };
}
