import { useCallback, useMemo, useRef, useState } from "react";

import type { Face } from "../dice/faces.ts";
import { rng } from "../dice/random.ts";
import { useI18n, type MessageKey } from "../i18n/I18n.tsx";
import { BOARD } from "../mock/board.ts";
import { askSeoul } from "../mock/server.ts";
import { art } from "../ui/art.ts";
import type {
  DebugInfo,
  FeedChoice,
  FeedItem,
  LandFormSpec,
  StockCardSpec,
} from "../ui/Feed.tsx";

type Value =
  | string
  | number
  | { units: number; signed?: boolean }
  | { stop: number }
  | { key: MessageKey };

export interface Msg {
  key: MessageKey;
  values?: Record<string, Value>;
}

export interface StockDef {
  ticker: string;
  name: string;
  price: number;
  upDelta: number;
  downDelta: number;
}

export const STOCK_CATALOG: StockDef[] = [
  {
    ticker: "MIDI",
    name: "MiniDice",
    price: 5_000,
    upDelta: 110,
    downDelta: 100,
  },
  {
    ticker: "MTFC",
    name: "MetaFace",
    price: 10_000,
    upDelta: 250,
    downDelta: 230,
  },
  {
    ticker: "NOVA",
    name: "NovaChip",
    price: 50_000,
    upDelta: 1_600,
    downDelta: 1_500,
  },
  {
    ticker: "BPPL",
    name: "Bapple",
    price: 1_000_000,
    upDelta: 75_000,
    downDelta: 75_000,
  },
];

export interface StockHolding {
  ticker: string;
  name: string;
  shares: number;
  startPrice: number;
  currentPrice: number;
  upDelta: number;
  downDelta: number;
  costBasis: number;
}

export interface GameNotification {
  id: string;
  title: Msg;
  body: Msg;
  art?: string;
  at: number;
  read: boolean;
}

export interface RankEntry {
  id: string;
  name: string;
  cash: number;
  stockValue: number;
  isYou?: boolean;
  minutesAgo: number;
}

interface GameChoice {
  id: string;
  label: Msg;
  onSelect: () => void;
}

interface GameItem {
  id: string;
  side: "me" | "game";
  kind:
    "dice" | "card" | "bubble" | "line" | "choices" | "landForm" | "stockForm";
  title?: Msg;
  body?: Msg;
  subtitle?: Msg;
  art?: string;
  faces?: [Face, Face];
  tone?: "good" | "bad" | "info" | "warn";
  choices?: GameChoice[];
  resolved?: boolean;
  landForm?: {
    stop: number;
    defaultName: string;
    price: number;
    toll: number;
    minutes: number;
    onBuy: (name: string) => void;
  };
  stockForm?: {
    mode: "buy" | "manage";
    onBuy: (ticker: string, qty: number) => void;
    onSellAll?: () => void;
  };
  debug?: DebugInfo;
}

const SEOUL_MS = 650;
const BUBBLE_AFTER = 300;
const RPS_MOVES = ["rock", "paper", "scissors"] as const;
type RpsMove = (typeof RPS_MOVES)[number];

const RPS_KEY: Record<RpsMove, MessageKey> = {
  rock: "feed.rpsRock",
  paper: "feed.rpsPaper",
  scissors: "feed.rpsScissors",
};

let seq = 0;
const nextId = (p: string) => `${p}-${++seq}`;

export function useGame(initialCash = 150_000) {
  const { t, money } = useI18n();
  const [items, setItems] = useState<GameItem[]>([]);
  const [position, setPosition] = useState(0);
  const [cash, setCash] = useState(initialCash);
  const [stock, setStock] = useState<StockHolding | null>(null);
  const [rollLocked, setRollLocked] = useState(false);
  const [notifications, setNotifications] = useState<GameNotification[]>([]);
  const [startedAt] = useState(() => Date.now());

  const rollNo = useRef(40);
  const positionRef = useRef(0);
  const cashRef = useRef(initialCash);
  const stockRef = useRef<StockHolding | null>(null);
  const ownersRef = useRef<Record<number, { owner: string; name: string }>>({});
  const poolTotalsRef = useRef<Record<number, number>>({
    5: 6_000,
    17: 8_000,
    20: 120_000,
  });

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
  const closeOpenForms = useCallback(() => {
    setItems((xs) =>
      xs.map((x) =>
        (x.kind === "landForm" || x.kind === "stockForm") && !x.resolved
          ? { ...x, resolved: true }
          : x,
      ),
    );
  }, []);

  const changeCash = useCallback((delta: number) => {
    cashRef.current = Math.max(0, cashRef.current + delta);
    setCash(cashRef.current);
  }, []);

  const updateStock = useCallback((next: StockHolding | null) => {
    stockRef.current = next;
    setStock(next);
  }, []);

  const pushNotif = useCallback((title: Msg, body: Msg, artName?: string) => {
    setNotifications((xs) => [
      {
        id: nextId("notif"),
        title,
        body,
        art: artName ? art(artName) : undefined,
        at: Date.now(),
        read: false,
      },
      ...xs.slice(0, 29),
    ]);
  }, []);

  const markAllRead = useCallback(() => {
    setNotifications((xs) =>
      xs.map((n) => (n.read ? n : { ...n, read: true })),
    );
  }, []);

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

  const startCoinRound = useCallback(
    (initialStreak: number, basePrize: number, ticket: number) => {
      function runRound(streak: number) {
        const promptId = nextId("coin");

        const flip = (guess: "heads" | "tails") => {
          patch(promptId, { resolved: true });
          add({
            id: nextId("me"),
            side: "me",
            kind: "card",
            body: {
              key: guess === "heads" ? "feed.coinHeads" : "feed.coinTails",
            },
          });
          const win =
            rng(ticket * 31 + streak * 17 + (guess === "heads" ? 1 : 2))() <
            0.58;
          if (!win) {
            setRollLocked(false);
            add({
              id: nextId("coin-miss"),
              side: "game",
              kind: "card",
              body: { key: "feed.coinMiss" },
              tone: "bad",
            });
            return;
          }
          const nextStreak = streak + 1;
          const wonPrize = basePrize * 2 ** (nextStreak - 1);
          const doublePrize = basePrize * 2 ** nextStreak;
          if (nextStreak >= 8) {
            changeCash(wonPrize);
            setRollLocked(false);
            add({
              id: nextId("coin-max"),
              side: "game",
              kind: "card",
              body: {
                key: "feed.coinCollect",
                values: { amount: { units: wonPrize, signed: true } },
              },
              tone: "good",
            });
            return;
          }
          const decId = nextId("coin-dec");
          add({
            id: decId,
            side: "game",
            kind: "choices",
            body: {
              key: "feed.coinHit",
              values: {
                streak: nextStreak,
                prize: { units: wonPrize },
                next: { units: doublePrize },
              },
            },
            choices: [
              {
                id: "stop",
                label: {
                  key: "feed.coinStop",
                  values: { prize: { units: wonPrize } },
                },
                onSelect: () => {
                  patch(decId, { resolved: true });
                  changeCash(wonPrize);
                  setRollLocked(false);
                  add({
                    id: nextId("coin-collect"),
                    side: "game",
                    kind: "card",
                    body: {
                      key: "feed.coinCollect",
                      values: { amount: { units: wonPrize, signed: true } },
                    },
                    tone: "good",
                  });
                },
              },
              {
                id: "continue",
                label: {
                  key: "feed.coinContinue",
                  values: { next: { units: doublePrize } },
                },
                onSelect: () => {
                  patch(decId, { resolved: true });
                  runRound(nextStreak);
                },
              },
            ],
          });
        };

        add({
          id: promptId,
          side: "game",
          kind: "choices",
          body: { key: "feed.coinPrompt" },
          choices: [
            {
              id: "heads",
              label: { key: "feed.coinHeads" },
              onSelect: () => flip("heads"),
            },
            {
              id: "tails",
              label: { key: "feed.coinTails" },
              onSelect: () => flip("tails"),
            },
          ],
        });
      }

      runRound(initialStreak);
    },
    [add, changeCash, patch],
  );

  const landOn = useCallback(
    async (stop: number, ticket: number) => {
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

      // Boom (23) and Crash (24) affect held stock.
      if (stop === 23 || stop === 24) {
        const cur = stockRef.current;
        if (!cur) {
          add({
            id: nextId("card"),
            side: "game",
            kind: "card",
            title: { key: `stop.${stop}` as MessageKey },
            body: { key: "feed.stockNone" },
            art: a,
            debug: opened,
          });
          return;
        }
        const mulFactor = stop === 23 ? 1.4 + r() * 0.55 : 0.4 + r() * 0.3;
        const newPrice = Math.max(
          500,
          Math.round(cur.currentPrice * mulFactor),
        );
        const nextStock = { ...cur, currentPrice: newPrice };
        updateStock(nextStock);
        add({
          id: nextId("card"),
          side: "game",
          kind: "card",
          title: { key: `stop.${stop}` as MessageKey },
          body: {
            key: stop === 23 ? "feed.stockBoom" : "feed.stockCrash",
            values: { ticker: cur.ticker, price: { units: newPrice } },
          },
          tone: stop === 23 ? "good" : "bad",
          art: a,
          debug: opened,
        });
        return;
      }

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
                values: { amount: { units: delta, signed: true } },
              }
            : undefined,
          tone: delta >= 0 ? "good" : "bad",
          art: a,
          debug: opened,
        });
        changeCash(delta);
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

      if (s.kind === "rps") {
        setRollLocked(true);
        add({
          id: nextId("card"),
          side: "game",
          kind: "card",
          title: { key: `stop.${stop}` as MessageKey },
          body: {
            key: "feed.rpsPrompt",
            values: {
              reward: { units: 5_000, signed: true },
              penalty: { units: -5_000, signed: true },
            },
          },
          art: a,
          debug: opened,
        });
        const choiceId = nextId("rps");
        const play = (mine: RpsMove) => {
          patch(choiceId, { resolved: true });
          add({
            id: nextId("me"),
            side: "me",
            kind: "card",
            body: { key: RPS_KEY[mine] },
          });
          void viaSeoul(null, {
            layer: "pending",
            state: "RPS",
            ticket,
          }).then(() => {
            const opp = RPS_MOVES[Math.floor(rng(ticket * 41)() * 3)]!;
            const win =
              (mine === "rock" && opp === "scissors") ||
              (mine === "paper" && opp === "rock") ||
              (mine === "scissors" && opp === "paper");
            const draw = mine === opp;
            if (win) changeCash(5_000);
            else if (!draw) changeCash(-5_000);
            setRollLocked(false);
            add({
              id: nextId("rps-res"),
              side: "game",
              kind: "card",
              body: {
                key: win
                  ? "feed.rpsWin"
                  : draw
                    ? "feed.rpsDraw"
                    : "feed.rpsLoss",
                values: {
                  opponent: "Mina",
                  move: { key: RPS_KEY[opp] },
                  amount: { units: win ? 5_000 : -5_000, signed: true },
                },
              },
              tone: win ? "good" : draw ? "info" : "bad",
              debug: {
                layer: "confirmed",
                state: "COMMITTED",
                ticket,
                seoulMs: SEOUL_MS,
              },
            });
          });
        };
        add({
          id: choiceId,
          side: "game",
          kind: "choices",
          choices: RPS_MOVES.map((m) => ({
            id: m,
            label: { key: RPS_KEY[m] },
            onSelect: () => play(m),
          })),
        });
        return;
      }

      if (s.kind === "coin") {
        setRollLocked(true);
        add({
          id: nextId("card"),
          side: "game",
          kind: "card",
          title: { key: `stop.${stop}` as MessageKey },
          art: a,
          debug: opened,
        });
        const basePrize = stop === 25 ? 20_000 : stop === 27 ? 15_000 : 10_000;
        startCoinRound(0, basePrize, ticket);
        return;
      }

      if (s.kind === "stock") {
        add({
          id: nextId("card"),
          side: "game",
          kind: "card",
          title: { key: `stop.${stop}` as MessageKey },
          body: stockRef.current
            ? {
                key: "feed.stockOwnedPrompt",
                values: { ticker: stockRef.current.ticker },
              }
            : { key: "feed.stockBuyPrompt" },
          art: a,
          debug: opened,
        });
        const formId = nextId("stock-form");
        add({
          id: formId,
          side: "game",
          kind: "stockForm",
          stockForm: {
            mode: stockRef.current ? "manage" : "buy",
            onBuy: (ticker, qty) => {
              const def = STOCK_CATALOG.find((d) => d.ticker === ticker);
              if (!def || qty <= 0) return;
              const unitPrice =
                stockRef.current?.ticker === ticker
                  ? stockRef.current.currentPrice
                  : def.price;
              const total = unitPrice * qty;
              if (total > cashRef.current) {
                add({
                  id: nextId("err"),
                  side: "game",
                  kind: "card",
                  body: { key: "feed.notEnoughCash" },
                  tone: "bad",
                });
                return;
              }
              patch(formId, { resolved: true });
              changeCash(-total);
              const existing = stockRef.current;
              const next: StockHolding =
                existing && existing.ticker === ticker
                  ? {
                      ...existing,
                      shares: existing.shares + qty,
                      costBasis: existing.costBasis + total,
                    }
                  : {
                      ticker: def.ticker,
                      name: def.name,
                      shares: qty,
                      startPrice: def.price,
                      currentPrice: def.price,
                      upDelta: def.upDelta,
                      downDelta: def.downDelta,
                      costBasis: total,
                    };
              updateStock(next);
              add({
                id: nextId("me"),
                side: "me",
                kind: "card",
                body: {
                  key: "feed.stockBought",
                  values: {
                    ticker,
                    count: qty,
                    amount: { units: total },
                  },
                },
              });
            },
            onSellAll: () => {
              const cur = stockRef.current;
              if (!cur) return;
              patch(formId, { resolved: true });
              const proceeds = cur.shares * cur.currentPrice;
              changeCash(proceeds);
              updateStock(null);
              add({
                id: nextId("me"),
                side: "me",
                kind: "card",
                body: {
                  key: "feed.stockSold",
                  values: {
                    ticker: cur.ticker,
                    amount: { units: proceeds, signed: true },
                  },
                },
              });
            },
          },
        });
        return;
      }

      if (s.kind === "land" && s.land) {
        const record = ownersRef.current[stop];
        const owner = record?.owner ?? s.land.owner;
        const landName = record?.name ?? s.land.name;
        add({
          id: nextId("card"),
          side: "game",
          kind: "card",
          title: { key: `stop.${stop}` as MessageKey },
          body:
            owner === "PlayerOne"
              ? { key: "feed.landYours", values: { land: landName } }
              : owner
                ? { key: "feed.landOwned", values: { land: landName, owner } }
                : { key: "feed.landEmpty" },
          art: a,
          debug: { ...opened, note: "no effect in ticket" },
        });
        if (owner === "PlayerOne") return;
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

        const formId = nextId("land-form");
        const land = s.land;
        add({
          id: formId,
          side: "game",
          kind: "landForm",
          landForm: {
            stop,
            defaultName: land.name,
            price: land.price,
            toll: land.toll,
            minutes: land.minutes,
            onBuy: (customName: string) => {
              const chosen = customName.trim() || land.name;
              if (cashRef.current < land.price) {
                add({
                  id: nextId("err"),
                  side: "game",
                  kind: "card",
                  body: { key: "feed.notEnoughCash" },
                  tone: "bad",
                });
                return;
              }
              patch(formId, { resolved: true });
              changeCash(-land.price);
              const req = `order-${700 + ticket}`;
              add({
                id: nextId("me"),
                side: "me",
                kind: "card",
                body: { key: "feed.landBuyTitle" },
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
              }).then(() => {
                ownersRef.current[stop] = { owner: "PlayerOne", name: chosen };
                add({
                  id: nextId("won"),
                  side: "game",
                  kind: "card",
                  body: {
                    key: "feed.won",
                    values: { land: chosen, minutes: land.minutes },
                  },
                  tone: "good",
                  debug: { layer: "confirmed", state: "WON", requestId: req },
                });
                pushNotif(
                  { key: "notifications.landTitle" },
                  {
                    key: "notifications.landBody",
                    values: { land: chosen, minutes: land.minutes },
                  },
                  s.art,
                );
              });
            },
          },
          debug: { layer: "confirmed", note: "signed offer" },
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
        const goal = s.fee * 10;
        const nextTotal = (poolTotalsRef.current[stop] ?? 0) + s.fee;
        if (nextTotal >= goal) {
          poolTotalsRef.current[stop] = 0;
          changeCash(nextTotal);
          add({
            id: nextId("pool-win"),
            side: "game",
            kind: "card",
            body: {
              key: "feed.poolWin",
              values: { amount: { units: nextTotal, signed: true } },
            },
            tone: "good",
            debug: { layer: "confirmed", state: "COMMITTED", ticket },
          });
        } else {
          poolTotalsRef.current[stop] = nextTotal;
          changeCash(-s.fee);
          add({
            id: nextId("pool"),
            side: "game",
            kind: "card",
            body: {
              key: "feed.poolPay",
              values: {
                amount: { units: s.fee },
                total: { units: nextTotal },
                goal: { units: goal },
              },
            },
            tone: "bad",
            debug: { layer: "confirmed", state: "COMMITTED", ticket },
          });
        }
      }
    },
    [add, changeCash, patch, pushNotif, startCoinRound, updateStock, viaSeoul],
  );

  /** Called when the 3D dice land. Returns the player roll bubble's DOM id for shrink-into-bubble targeting. */
  const onLanded = useCallback(
    (faces: [Face, Face]): string => {
      closeOpenForms();
      const n = faces[0] + faces[1];
      const ticket = ++rollNo.current;
      const from = positionRef.current;
      const to = (from + n) % BOARD.length;
      positionRef.current = to;
      setPosition(to);

      // Doubles move held stock price and trigger forced sale below 1,000 units (MD-0001).
      let doubleSub: Msg | undefined;
      let forcedSale: { ticker: string; proceeds: number } | null = null;
      if (faces[0] === faces[1] && stockRef.current) {
        const cur = stockRef.current;
        const even = faces[0] % 2 === 0;
        const delta = even ? cur.upDelta : -cur.downDelta;
        const nextPrice = Math.max(0, cur.currentPrice + delta);
        doubleSub = {
          key: even ? "feed.doubleUp" : "feed.doubleDown",
          values: { amount: { units: Math.abs(delta) } },
        };
        if (nextPrice < 1_000) {
          const proceeds = nextPrice * cur.shares;
          forcedSale = { ticker: cur.ticker, proceeds };
          updateStock(null);
          changeCash(proceeds);
        } else {
          updateStock({ ...cur, currentPrice: nextPrice });
        }
      }

      const diceBubbleId = nextId("dice");
      add({
        id: diceBubbleId,
        side: "me",
        kind: "dice",
        faces,
        body: { key: "feed.moved", values: { count: n } },
        subtitle: doubleSub,
        debug: { layer: "opened", state: "OPENED", ticket, intakeMs: 58 },
      });

      if (forcedSale) {
        add({
          id: nextId("forced-sale"),
          side: "game",
          kind: "card",
          body: {
            key: "feed.stockForcedSale",
            values: {
              ticker: forcedSale.ticker,
              amount: { units: forcedSale.proceeds },
            },
          },
          tone: "warn",
        });
      }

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
        pushNotif(
          { key: "notifications.lapTitle" },
          {
            key: "notifications.lapBody",
            values: { amount: { units: 10_000 } },
          },
          "mapStarter",
        );
      }

      void landOn(to, ticket);
      return diceBubbleId;
    },
    [add, changeCash, closeOpenForms, landOn, pushNotif, updateStock],
  );

  const reset = useCallback(() => {
    setItems([]);
    setPosition(0);
    positionRef.current = 0;
    cashRef.current = initialCash;
    setCash(initialCash);
    updateStock(null);
    setRollLocked(false);
    ownersRef.current = {};
    setNotifications([]);
  }, [initialCash, updateStock]);

  const resolve = useCallback(
    (m: Msg | undefined): string | undefined => {
      if (!m) return undefined;
      const values: Record<string, string | number> = {};
      for (const [k, v] of Object.entries(m.values ?? {})) {
        if (typeof v === "object" && "units" in v)
          values[k] = money(v.units, v.signed);
        else if (typeof v === "object" && "stop" in v)
          values[k] = t(`stop.${v.stop}` as MessageKey);
        else if (typeof v === "object" && "key" in v) values[k] = t(v.key);
        else values[k] = v;
      }
      return t(m.key, values);
    },
    [money, t],
  );

  const feed: FeedItem[] = useMemo(
    () =>
      items.map((it): FeedItem => {
        const choices: FeedChoice[] | undefined = it.choices?.map((c) => ({
          id: c.id,
          label: resolve(c.label)!,
          onSelect: c.onSelect,
        }));
        const landForm: LandFormSpec | undefined = it.landForm
          ? {
              title: t("feed.landBuyTitle"),
              priceLabel: t("feed.landPrice"),
              priceValue: money(it.landForm.price),
              tollLabel: t("feed.landToll"),
              tollValue: money(it.landForm.toll),
              durationLabel: t("feed.landDuration"),
              durationValue: t("feed.landDurationValue", {
                minutes: it.landForm.minutes,
              }),
              nameLabel: t("feed.landNameLabel"),
              namePlaceholder: t("feed.landNamePlaceholder"),
              defaultName: it.landForm.defaultName,
              submitLabel: t("feed.buy"),
              doneLabel: t("feed.formDone"),
              resolved: Boolean(it.resolved),
              onBuy: it.landForm.onBuy,
            }
          : undefined;
        let stockCards: StockCardSpec[] | undefined;
        if (it.stockForm) {
          const cur = stock;
          const defs =
            it.stockForm.mode === "manage" && cur
              ? STOCK_CATALOG.filter((d) => d.ticker === cur.ticker)
              : STOCK_CATALOG;
          stockCards = defs.map((def) => {
            const unitPrice =
              cur && cur.ticker === def.ticker ? cur.currentPrice : def.price;
            const maxQty = Math.floor(cash / unitPrice);
            return {
              ticker: def.ticker,
              name: def.name,
              priceLabel: t("sidebar.pricePerShare"),
              priceValue: money(unitPrice),
              deltaLabel: t("sidebar.doubleDelta"),
              deltaValue: `↑${money(def.upDelta)}  ↓${money(def.downDelta)}`,
              maxLabel: t("feed.stockMax"),
              maxValue: t("feed.stockSharesUnit", { count: maxQty }),
              maxQty,
              qtyLabel: t("feed.stockQtyLabel"),
              qtyPlaceholder: t("feed.stockQtyPlaceholder", { max: maxQty }),
              buyLabel: t("feed.buy"),
              sellLabel:
                it.stockForm!.mode === "manage" && cur
                  ? t("feed.stockSellAll", {
                      amount: money(cur.shares * cur.currentPrice),
                    })
                  : undefined,
              onBuy: (qty: number) => it.stockForm!.onBuy(def.ticker, qty),
              onSellAll: it.stockForm!.onSellAll,
            };
          });
        }
        return {
          id: it.id,
          side: it.side,
          kind: it.kind,
          title: resolve(it.title),
          body: resolve(it.body),
          subtitle: resolve(it.subtitle),
          art: it.art,
          faces: it.faces,
          tone: it.tone,
          choices,
          resolved: it.resolved,
          landForm,
          stockCards,
          doneLabel: t("feed.formDone"),
          debug: it.debug,
        };
      }),
    [items, resolve, t, money, cash, stock],
  );

  const stockValue = stock ? stock.shares * stock.currentPrice : 0;
  const totalAssets = cash + stockValue;
  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications],
  );

  const resolvedNotifications = useMemo(
    () =>
      notifications.map((n) => ({
        id: n.id,
        title: resolve(n.title)!,
        body: resolve(n.body)!,
        art: n.art,
        at: n.at,
        read: n.read,
      })),
    [notifications, resolve],
  );

  const ranking: RankEntry[] = useMemo(() => {
    const entries: RankEntry[] = [
      {
        id: "you",
        name: "PlayerOne",
        cash,
        stockValue,
        isYou: true,
        minutesAgo: 0,
      },
      {
        id: "mina",
        name: "Mina",
        cash: 245_000,
        stockValue: 140_000,
        minutesAgo: 4,
      },
      {
        id: "jun",
        name: "Jun",
        cash: 192_400,
        stockValue: 62_000,
        minutesAgo: 18,
      },
      {
        id: "sora",
        name: "Sora",
        cash: 118_000,
        stockValue: 0,
        minutesAgo: 47,
      },
      {
        id: "tae",
        name: "Tae",
        cash: 84_500,
        stockValue: 15_000,
        minutesAgo: 125,
      },
    ];
    return entries.sort(
      (a, b) => b.cash + b.stockValue - (a.cash + a.stockValue),
    );
  }, [cash, stockValue]);

  return {
    feed,
    position,
    cash,
    stock,
    stockValue,
    totalAssets,
    rollLocked,
    startedAt,
    notifications: resolvedNotifications,
    unreadCount,
    markAllRead,
    ranking,
    onLanded,
    reset,
  };
}
