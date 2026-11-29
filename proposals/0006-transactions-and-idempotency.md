# Transactions and idempotency

* Proposal: [MD-0006](0006-transactions-and-idempotency.md)
* Authors: [atjsh](https://github.com/atjsh)
* Status: **Awaiting review**
* Depends on: [MD-0001](0001-v1-rule-parity.md)
* Implementation: none yet

## Summary

Every action is one PostgreSQL transaction that locks what it touches, and every request ID or ticket has exactly one recorded result. Orders that compete for one decision are settled by fixed rules over the set of orders, never by the order they arrive in. This closes v1's double-pay and lost-update holes and makes retries, two devices, queued orders and dual submits safe.

## Motivation

V1 has no transactions and no row locks. It reads a balance, computes a new one and writes the absolute value back. Two requests at once can roll twice, pay a pool out twice, charge two buyers for one land or lose a toll.

The rewrite adds retries, at-least-once delivery through queues that may reorder, and results shown at the edge before Seoul sees the order. Without rules, these would turn rare races into routine ones and let a client act on a result it has already seen.

## Design

![What each action locks](../diagrams/transactions.png)

### One transaction per action

| Action | Rows locked | Committed together |
|---|---|---|
| Roll on an automatic stop | Player | Position, cash, share price, cooldown, feed item |
| Roll onto a land | Player and owner, land | Visitor's toll, owner's income, activity, buy offer |
| Enter a land draw | Player, land sale | Entry, hold |
| Settle a due land draw, first step of the command and view handlers | Entrants, land sale, land | Owner, name, charge, released holds, results, activity |
| Roll onto a pool | Player, pool | Fee or payout, contributions cleared, activities (inserts, no lock on the contributors) |
| RPS move | Player, RPS game | Result, cash, the stored move |
| Coin-toss flip or stop | Player, coin toss round | Flip result or payout, roll offer restored |
| Buy, buy more or sell shares | Player | Cash, shares, share price, offer consumed |

Lock order, the same for every transaction:

1. Player rows, in ID order, whether the acting player or another.
2. Land sale, land, pool, RPS game, coin-toss round, in that order.

A transaction often learns which other players it needs only from a shared row: the owner from the land, the entrants from the land sale. It reads that row without a lock, takes its locks in order, then checks the row again and starts over if it changed. PostgreSQL aborts whatever deadlock remains; the handler retries, which is safe because every action has one result per request ID.

### Rules

| Rule | Detail |
|---|---|
| Cash changes are relative | `cash = cash + delta` inside the transaction, never a value computed outside it. |
| Cash never goes below zero | V1's floor is kept. A result of exactly zero is written like any other. A shortfall left by a replay is recorded as debt (rule 7 below). |
| Spendable cash | Cash minus holds. Every spend checks spendable cash. |
| One result per request ID | For choices: keyed by player and request ID, with a digest of the offer and inputs. A repeat with the same digest returns the stored result; a different digest is rejected. The deadline and Intake time are outside the digest, so a resent order matches. |
| One result per ticket | An opened roll or flip is keyed by player and ticket only. Its request ID is ignored, and it is never rejected on a digest, a stale base or lateness ([MD-0005](0005-roll-runs-and-regional-reveal.md)). |
| Turn-aways | An order that arrives before an order it names (rule 5) fails without a result, and the relay tries it again. A choice that arrives after its deadline is stored as `EXPIRED`, so an order naming it goes ahead with it void. |
| Settle first, separately | Each invocation of the command handler or the view handler begins with a short transaction that settles any land draw past its cutoff ([MD-0004](0004-land-draw.md)). It commits before the action's own transaction starts, so the action sees released holds and the lock order below is never mixed. |
| Results outlive retries | Kept at least as long as the relay queue keeps a message: 14 days. |
| Offers are single-use | Consuming an offer is part of the transaction. A second device presenting it gets a conflict and the current snapshot. |
| Stale base | A choice names the revision it was built on. It is rejected, with the current snapshot, only if the rows it depends on changed since then; an activity from another player that touched other rows does not reject it. An opened ticket is never rejected for a stale base: it is applied, replaying if needed (rule 6). |
| Position is a column | V1 derives the position from the newest history row. The rewrite stores it on the player. |
| Coin toss state lives in the database | V1 keeps it in a signed token with no player, stop or expiry. The rewrite stores a round per visit, with its flips drawn ahead ([MD-0005](0005-roll-runs-and-regional-reveal.md#coin-toss)). |
| Pooler-safe | No session locks or prepared statements; the transaction pooler does not carry session state. |

### Two devices, one balance

![A stock purchase from two devices](../diagrams/stock-purchase.png)

| Step | What happens |
|---|---|
| 1 | Both devices show revision 41 and ₩100,000. The phone buys five MTFC shares at ₩10,000. |
| 2 | Intake returns a receipt; the phone shows a pending spend of ₩50,000. |
| 3 | The command handler locks the player, checks the offer and spendable cash, and commits revision 42 with ₩50,000 cash and five shares. |
| 4 | The phone's next game view carries revision 42. The pending change is replaced once, by request ID. |
| 5 | If the laptop sent the same offer in the meantime, it gets a conflict and the snapshot at revision 42. |

### Dual submits

A **dual submit** is two or more actions sent for one decision point, from one client or several devices, close enough that neither has reached Seoul. Intake keeps no state, so it cannot see that two requests belong together, and the relay queues may deliver them in either order. So the result is a fixed function of the **set** of orders a player submitted. Intake answers every request alone and never asks Seoul; Seoul only applies the rules.

A **decision point** is one stop visit, named by roll number, and for a coin toss one step of its ladder, named by roll and flip number. Receipts carry it.

![Dual submits, settled by rules](../diagrams/dual-submit-rules.png)

| # | Rule | Why it is safe |
|---|---|---|
| 1 | **One ticket, one result.** Opening a ticket twice, from any device, returns the same roll values. Seoul keeps one order per player and ticket, whatever request ID or names it carries; the first to arrive is kept, and later copies add nothing. | Roll values are fixed per ticket. |
| 2 | **Tickets open in turn.** A ticket opens only with the previous ticket's receipt and after the cooldown that receipt carries. Flip k+1 also needs receipt k to say flip k won. A roll after a required stop (RPS, coin toss) also needs the receipt of the answer. | Nobody skips ahead, opens faster or rolls past a required stop. |
| 3 | **The first opened ticket closes its decision point.** A choice at that decision point with a later Intake time is void, and so is any unnamed choice stamped less than 1 s before it. A choice stamped earlier stands, named or not. A flip opened after a stop has closed the ladder is void too: what it shows no longer counts. | A choice made after seeing a result never counts. The 1 s band covers clock skew between edges. Once closed, a decision point stays closed, so a commit is final. |
| 4 | **Among the remaining choices at one decision point, the earliest Intake time wins.** The rest are `REJECTED`. | Every one of them was made before any result was shown. |
| 5 | **A roll names the choices made at its own decision point.** It presents their receipts; Intake checks each signature, that each receipt is for this decision point, and that it is older. Seoul applies the named orders first, and the ticket opens without its effect (MD-0005). A named order that was rejected or expired is applied as void. | A client can name only what it already submitted, and only at this decision point. |
| 6 | **Commit on arrival, replay when late.** No waiting window. An order that arrives after an order it should follow makes Seoul **replay** that player's own state from that point: same roll values, same rules, and the shared values recorded the first time (the RPS move faced, a pool's count, a toll). | Nothing waits, so nothing is slow. The result depends only on Intake times, never on arrival. Choices have a deadline, so a replay reaches back seconds, not hours. |
| 7 | **Shared results stay final.** A replay never reopens a settled land draw, a pool payout or the stored RPS move. A shortfall it leaves is recorded as debt and taken from later income; cash never shows below ₩0, and the ranking counts cash minus debt. | Only a dual submit or AWS delay can cause it. |

Alarms: one player with three or more voids or replays in an hour, or any opened ticket in the redrive queue.

Known residual: R8 skips the cooldown after a trade, and Intake waives it on the trade's receipt before Seoul knows whether the trade succeeds. A trade that later fails lets one roll come up to 2 s early, once per stock-stop visit.

**Coin toss**

| Sent together | Result | What the sender learns |
|---|---|---|
| Stop at flip k and flip k+1 | Whichever Intake stamped first closes the ladder (rule 3); a stop within 1 s before the flip counts as after it. Flip first: lost pays ₩0, won continues. Stop first: the stop pays, the flip is void. | Nothing usable: both outcomes were fixed before the flip was shown. |
| Flip k+1 from two devices, different faces | One result (rule 1). Faces are cosmetic. | The same flip twice. |
| Flip k+2 before flip k+1 | Intake refuses it: no receipt k+1 (rule 2). | Nothing. |
| Stop at flip k from two devices | One stop (rule 4). | Nothing. |
| Stop at flip k, then a roll | The roll names the stop (rule 5): payout, then the roll. | An honest sequence. |

**Other decision points**

| Sent together | Result |
|---|---|
| Sale sent after a roll was opened | The sale is void (rule 3). |
| Sale, then roll, honestly | The roll names the sale (rule 5). Unnamed, the sale still stands; the roll's shown effect is corrected. |
| Buy and sale at one stock stop | The earliest Intake time wins (rule 4, S10). |
| One roll ticket from two devices | One roll (rule 1). |
| Two RPS moves | The earliest wins (rule 4). The result came from Seoul, so nothing was seen first. |
| A land entry from two devices | One entry per player per sale ([MD-0004](0004-land-draw.md)). |

When rule 3 voids a choice, the client drops its pending change and shows why: "You had already flipped, so the stop no longer counts." An honest client never sends a dual submit, so honest players never see a void or a replay.

#### S11 · A stop and a flip sent together

![A stop and a flip sent together](../diagrams/ux-dual-submit.png)

| Step | What happens |
|---|---|
| 1–3 | The honest client taps Stop at flip 2: `SUBMITTED`, +₩40,000. |
| 4–6 | Seoul pays ₩40,000: `COMMITTED`, cash ₩171,597. |
| 7–8 | The modified client sends Stop and Flip 3 at the same moment. |
| 9–10 | Intake queues both; it opens flip 3: lost. The stop is `SUBMITTED`. |
| 11 | Arrival order 1, flip first: the ladder ends at ₩0 and the stop is `REJECTED` (rule 3). |
| 12 | Arrival order 2, stop first: the stop pays ₩40,000, then flip 3 arrives; replay, the stop is `REJECTED` and ₩40,000 is taken back. |
| 13 | Same end state either way: ₩0, with an activity giving the reason. |
| 14–16 | `GetOrderStatus` says the stop was rejected because flip 3 was already opened; the client drops the +₩40,000 and shows why. |

#### S9 · One ticket, two devices

![One ticket, two devices](../diagrams/ux-two-devices.png)

| Step | What happens |
|---|---|
| 1–3 | Device A opens ticket 42: 3 + 4 → B22 speeding, −₩12,400. The order names nothing. |
| 4–5 | Device B, not yet synced, buys B15 on its stale offer: `SUBMITTED`, receipt b1. |
| 6–8 | Device B opens ticket 42, naming b1: same roll values, same result (rule 1). |
| 9 | Seoul keeps one order for ticket 42 (rule 1). The buy was stamped after device A opened ticket 42, so it is void (rule 3), named or not. |
| 10–12 | Device B gets "buy `REJECTED`, roll `COMMITTED`" and drops its −₩4,000 pending; device A's next view matches. |

## V1 behaviour affected

| MD-0001 row | Effect |
|---|---|
| [D42](0001-v1-rule-parity.md#d42) | Fixed: cash changes are relative and locked. |
| [D43](0001-v1-rule-parity.md#d43) | Fixed: the roll offer is single-use and the player row is locked. |
| [D44](0001-v1-rule-parity.md#d44) | Fixed: land, pool, coin toss and RPS each check and pay in one transaction. |
| [D6](0001-v1-rule-parity.md#d6) | Fixed: a change to ₩0 is saved. |
| [D33](0001-v1-rule-parity.md#d33) | Fixed: coin-toss progress is stored per visit and used once. |
| [D4](0001-v1-rule-parity.md#d4) | Fixed: position is a column. |
| [D16](0001-v1-rule-parity.md#d16) | Fixed with [MD-0002](0002-player-api.md): offers are consumed in the transaction. |
| [D5](0001-v1-rule-parity.md#d5), [C2](0001-v1-rule-parity.md#c2) | Kept: cash never goes below ₩0. |

## Revisions

- 2026-11-29: Dual submits and their seven rules, revised after an adversarial review: decision points close at the first opened ticket, ticket orders are keyed by ticket only, receipts carry the decision point; one result per ticket; opened tickets are never rejected for a stale base; results kept as long as the relay queue keeps a message.
- 2026-11-29: Open questions answered: debt is recorded and repaid from income, the ranking counts it; alarm thresholds set; a stale base rejects only when the choice's own rows changed.

## References

- V1 at `b7f7d23`: `apps/server/src/user/user.service.ts`, `apps/server/src/dice-toss/dice-toss.service.ts`, `apps/server/src/scenarios/d1/common/land/land.service.ts`, `apps/server/src/scenarios/d1/common/minigame/minigame.service.ts`, `apps/server/src/scenarios/d1/skill-groups/money-collection-1/money-collection-1.service.ts`
- [Supabase connection modes](https://supabase.com/docs/guides/database/connecting-to-postgres)
- Study: [`reference/option-studies/dynamodb-migration-assessment.md`](../reference/option-studies/dynamodb-migration-assessment.md), which lists the same races in v1
