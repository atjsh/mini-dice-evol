# Waiting states

* Proposal: [MD-0011](0011-waiting-states.md)
* Authors: [atjsh](https://github.com/atjsh)
* Status: **Draft**
* Depends on: [MD-0002](0002-player-api.md), [MD-0005](0005-roll-runs-and-regional-reveal.md), [MD-0006](0006-transactions-and-idempotency.md)
* Implementation: live demo at [`#/states`](https://atjsh.github.io/mini-dice-evol/#/states) and [`#/game`](https://atjsh.github.io/mini-dice-evol/#/game)

## Summary

Players see one thing while the game waits on Seoul: a "…" typing bubble in the feed, as if the game were writing its reply. Everything else about in-flight orders stays out of sight unless the debug display is switched on.

## Motivation

MD-0002 gives the client three layers (confirmed, opened, pending) and seven order states. Showing them all would turn a dice game into a network monitor. Most waits are short, and the feed already reads like a chat, so a typing bubble says enough.

## Design

![Plain and debug display](../diagrams/states.png)

### What players see

| Situation | Shown | When |
|---|---|---|
| Anything waiting on Seoul: a toll, a pool, RPS, a land draw, a trade | One "…" bubble on the game's side of the feed | After 300 ms; replaced by the result card |
| A roll or a coin-toss flip | The result card when the dice land | It comes from the edge, so there is no bubble |
| A choice was sent (a buy, a trade, a coin-toss Stop) | The pending change in the header cash at once: a spend or hold is taken off, a Stop's winnings added | Until `COMMITTED`, `WON`, `LOST`, `REJECTED` or `EXPIRED` |
| The chain of tickets has ended and the next ones are on their way | "…" on the stage | Until `GetOrderStatus` or a game view brings new tickets |
| A refill fails | "Catching up…" on the stage ([MD-0005](0005-roll-runs-and-regional-reveal.md#coin-toss)) | Until a game view arrives |
| A throw's wait loop runs long | "Still rolling…" above the dice after 8 s ([MD-0010](0010-dice-and-the-throw.md)) | Until touchdown or fizzle |
| An amount corrected ([MD-0005](0005-roll-runs-and-regional-reveal.md#amounts-that-can-change)) | One line with the new amount | Once |
| A choice rejected or voided ([MD-0006](0006-transactions-and-idempotency.md#dual-submits)) | One line with the reason | Once |
| Offline | One line, with Retry | Until it works |

![The bubble at 300 ms](../diagrams/states-bubble.png)

### Debug display

Off by default. Switched on per device in settings (developer section) or by a build flag. It adds a row of chips to every card:

| Chip | From |
|---|---|
| Layer: confirmed, opened, pending | MD-0002's client layers |
| Order state: `OPENED`, `SUBMITTED`, `ENTERED`, `COMMITTED`, `WON`, … | MD-0002's order states |
| Ticket number, request ID | The receipt |
| Time to the edge, time to Seoul | Measured on the device |
| Notes: "no effect in ticket", "relay → Seoul", "hold" | The client's own bookkeeping |

The dice stage adds the tier, the effect, frames per second and draw calls.

## V1 behaviour affected

| MD-0001 row | Effect |
|---|---|
| [D17](0001-v1-rule-parity.md#d17) | Fixed: a rejected choice says why, once, instead of one message for every failure. |

## Alternatives considered

| Alternative | Why not |
|---|---|
| A distinct visual for every layer and state | More than players need; it stays in the debug display. |
| A spinner on the roll area | Breaks the chat metaphor and hides the dice. |

## Revisions

- 2026-11-29: First draft, with the live demo.
- 2026-11-29: Revised after an independent consistency review against MD-0002, MD-0005, MD-0006 and MD-0008.

## References

- Demo: [`demo/src/routes/states.tsx`](../demo/src/routes/states.tsx), [`demo/src/ui/Feed.tsx`](../demo/src/ui/Feed.tsx), [`demo/src/game/useGame.ts`](../demo/src/game/useGame.ts)
