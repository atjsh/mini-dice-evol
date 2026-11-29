# Roll tickets and ticket chains

* Proposal: [MD-0005](0005-roll-runs-and-regional-reveal.md)
* Authors: [atjsh](https://github.com/atjsh)
* Status: **Awaiting review**
* Depends on: [MD-0002](0002-player-api.md), [MD-0003](0003-regions-and-async-handoff.md), [MD-0006](0006-transactions-and-idempotency.md)
* Implementation: none yet

## Summary

Seoul draws each player's next rolls in advance and sends them encrypted in the game view as **roll tickets**. A tap sends one ticket to Intake, which queues the order and only then decrypts it. The player sees the roll at edge speed, and the client cannot read any roll before submitting it.

## Motivation

| Need | Why |
|---|---|
| Speed | A roll decided in Seoul costs a distant player a round trip to Seoul before anything moves. |
| Secrecy | Knowing future rolls is perfect foresight at every choice: sell before a crash, spend cash before a fire, stop a coin toss before a loss. Every such action is legal, so the server cannot spot it. |
| One source of rules | Effects are computed in Seoul only. The edge decrypts; it never evaluates a rule. |

## Design

### Worked example

On B1, the player's last game view carried tickets 40–42. Each tap opens one.

| Tap | Client sends | Intake returns | Client can now read |
|---|---|---|---|
| — | nothing | — | that it holds three tickets, and what each is bound to |
| 1 | ticket 40, receipt 39 | 1 + 2 → B4, +₩23,410, receipt 40 | roll 40 |
| 2 | ticket 41, receipt 40, ≥ 2 s later | 2 + 2 → B8, double +₩110, fire −3% of cash, receipt 41 | roll 41 |
| 3 | ticket 42, receipt 41, ≥ 2 s later | 1 + 1 → B10, receipt 42; no effect inside | roll 42's dice and landing. The toll comes from Seoul. |

![Ticket chain](../diagrams/ticket-chain.png)

### What a ticket holds

A ticket always holds the dice and the destination. It holds the **effect** and its feed item only when the landing stop touches nothing shared and asks the player nothing. The first ticket without an effect ends the **ticket chain**.

| Stop kind | Stops ([MD-0001](0001-v1-rule-parity.md#board)) | Opening the roll that lands there shows | Waits on Seoul |
|---|---|---|---|
| Automatic, own state | B0, B1, B4, B6, B7, B8, B12, B14, B16, B18, B21, B22, B23, B24 | Dice, effect, feed item | Nothing. Fire and losses clipped at ₩0 may be corrected. |
| Land | B3, B10, B13, B15, B19, B26 | Dice, destination | Toll, owner, buy offer; then the draw ([MD-0004](0004-land-draw.md)). On your own land, expired or not, nothing happens. |
| Pool | B5, B17, B20 | Dice, destination | Fee and payout |
| RPS | B2 | Dice, destination | The match |
| Coin toss | B11, B25, B27 | Dice, destination, flip tickets | The payout's commit |
| Stock | B9 | Dice, destination, signed trade offer | The trade's commit |

Lap rewards and a double's stock change are part of every roll and travel inside the ticket.

### Rules

| Rule | Detail |
|---|---|
| Roll values are fixed | Seoul picks the dice and the stop's random values per player and roll number, stores them, and never picks them again. A refill or a second device gets the same values. |
| Issued by | The view handler, always five tickets per game view, each valid for 10 minutes; an expired ticket is reissued with the same values. Tickets past the end of the chain are placeholders that Intake refuses to open, so the count never shows where the chain ends. A refill returns the tickets after the last real one issued. |
| Encrypted | AES-256-GCM with the ticket key, which exists only in Seoul and Intake. Every ticket is padded to one fixed size, so its length shows nothing. The associated data is readable and authenticated: player, roll or flip number, expiry, key ID. Nothing in it depends on an outcome. |
| Opened by | Intake only, inside `TakeAction`. Intake decrypts and checks the ticket first: player, number, expiry, placeholder. Only then does it `SendMessage` to the relay ([MD-0003](0003-regions-and-async-handoff.md#the-handoff)), and only after that succeeds does it return the contents. A ticket Intake refuses is never queued and never shown, so expiry and key retirement never strand an opened roll. |
| Opens in turn | Ticket n+1 needs receipt n, signed by Intake. Ticket n's contents say the cooldown after roll n (R7, R8) and whether its stop must be answered first; Intake copies both into receipt n. Opening n+1 needs `now ≥ Intake time(n) + cooldown(n)` and, after a required stop, the answer's receipt. A client cannot open ahead, faster, or past RPS or a coin toss. |
| Effect assumes no trade | The effect inside a ticket assumes the player did nothing at the stop being left. A roll that names a trade at that stop ([MD-0006](0006-transactions-and-idempotency.md#dual-submits) rule 5) opens with dice and destination only; Seoul sends the effect. A land entry does not void the effect. |
| An opened roll must commit | Roll orders carry no deadline. The relay retries until Seoul accepts them. |
| Same ticket twice | Same roll values, same result. Seoul keeps one order. |

### Receipts

A receipt is Intake's signed record of one submitted action, HMAC-SHA-256 with the receipt key. Intake and the command handler hold that key.

| Field | Used for |
|---|---|
| Player, kind (roll, flip, choice), ticket or offer, request ID | Matching it to its order |
| Decision point: roll number, and flip number on a coin toss | Rule 5: a roll may name only choices at its own decision point |
| Intake time | Ordering choices against opened tickets (rule 3) and the cooldown |
| Cooldown after this roll, and whether its stop must be answered | Opening the next ticket |
| For a flip: won or lost | Opening the next flip |

Game views return the newest receipts, so a second device can open the next ticket.

### Coin toss

Landing on B11, B25 or B27 issues flip tickets with the roll.

| Rule | Detail |
|---|---|
| One flip per guess | Each guess sends one flip ticket to Intake, which queues the guess and opens the flip. |
| In turn | Flip k+1 opens only with flip k's receipt, and only if that receipt says flip k won. |
| Faces are cosmetic | A guess wins 50% whichever face is picked (G7). A flip ticket holds win or lose; the face shown follows the guess. |
| Stop is a choice | "Stop" is a choice order. Whichever of a stop and flip k+1 Intake stamped first closes that step of the ladder ([MD-0006](0006-transactions-and-idempotency.md#dual-submits) rule 3). |
| No cap | B27 has no cap: flips are issued eight at a time and refilled like rolls. |
| Never expires | A pending coin toss waits for the player, as in v1 ([D34](0001-v1-rule-parity.md#d34)). Expired flip tickets are reissued with the same values. |
| A refill that fails | Play stops at the last ticket held, with "Catching up…", until a game view arrives ([S10](0003-regions-and-async-handoff.md#s10--when-something-is-down)). |

### Amounts that can change

| Final when opened | Can be corrected by Seoul |
|---|---|
| Dice, move, lap reward, fixed and ranged amounts, stock price changes | Fire, a share of cash (B8), and any loss clipped at ₩0 (C2), when another player's money reached the player before the roll committed |

A correction is shown in the feed and recorded as an activity ([MD-0008](0008-activity-feed-and-push.md)).

## Scenarios

Times in every storyboard are illustrative for a player in Europe. Nothing is measured. How the client layers what it draws is in [MD-0002](0002-player-api.md#what-the-client-keeps).

### S1 · Opening the app

![Opening the app](../diagrams/ux-cold-open.png)

| Step | What happens |
|---|---|
| 1 | The client calls `GetGameView` with no known revision. |
| 2 | The view handler settles any due draw, then reads the player, board, feed, activity and stored draws. |
| 3 | Reply: signed snapshot and offers, feed and activity summary in clear, tickets 41–45 encrypted. |
| 4 | The client draws the board, strip, feed and summary, and enables the roll. The tickets stay unread: the device has no key. |

### S2 · Rolling through own-state stops

![Rolling through own-state stops](../diagrams/ux-own-stops.png)

| Step | What happens |
|---|---|
| 1–3 | Ticket 41 with receipt 40. Intake queues order 41, opens 1 + 3 → B8 fire, −₩3,000, and returns receipt 41. |
| 4 | The relay invokes the command handler; roll 41 commits. |
| 5–6 | Ticket 42 with receipt 41. Intake checks the receipt and the 2 s cooldown, opens 3 + 1 → B12 lottery, +₩48,200. |
| 7–8 | One ticket left: the client fetches `GetGameView` in the background and receives tickets 44–48 with the same roll values. |
| 9–10 | Ticket 43 with receipt 42 opens 1 + 1 → B14 part-time work, +₩39,990, with no pause. |

### S3 · Landing on another player's land

![Landing on another player's land](../diagrams/ux-shared-stop.png)

| Step | What happens |
|---|---|
| 1 | Ticket 42 with receipt 41. |
| 2 | Intake queues order 42 in its Region's relay queue. |
| 3 | Intake opens the ticket: 1 + 1 → B10 Harbor, no effect inside. The client draws the dice, the land card and a waiting toll card. The roll button waits: the chain has ended. |
| 4–5 | The relay invokes the command handler, which charges the ₩10,000 toll and writes Mina's activity. |
| 6–7 | `GetOrderStatus` returns the committed toll, the new cash and the next ticket chain. The roll button opens again. |

### S5 · Trading stock, then rolling

![Trading stock, then rolling](../diagrams/ux-stock-then-roll.png)

| Step | What happens |
|---|---|
| 1–3 | Buy 10 MIDI at the player's price, ₩5,000 (at most 36 affordable). Intake checks cash against the signed snapshot: `SUBMITTED`, −₩50,000, +10 MIDI. |
| 4–7 | No cooldown after a trade (R8). Ticket 44 with receipts 43 and 790: the roll names the trade, so Intake opens dice and destination only, 6 + 6 → B21. The double and allowance cards wait. |
| 8–9 | The relay delivers 790 and 44. The trade commits, then roll 44 on top of it: price +₩110 to ₩5,110, allowance +₩62,400. |
| 10–11 | `GetOrderStatus` 44 returns the effects and new tickets; cash ₩192,400. |

### S6 · Coin toss

![Coin toss](../diagrams/ux-coin-toss.png)

| Step | What happens |
|---|---|
| 1–3 | Ticket 43 with receipt 42. Intake queues order 43 and opens 4 + 5 → B25, with flip tickets 1–8 still encrypted. |
| 4–6 | Flip 1 with receipt 43: queued, opened, won. ₩20,000 banked; receipt f1. |
| 7–9 | Flip 2 with receipt f1, allowed because flip 1 won: won. ₩40,000 banked; receipt f2. |
| 10–11 | Stop with receipt f2 is a choice order: `SUBMITTED`, +₩40,000 pending. The roll waits: the chain ended at B25. |
| 12–13 | The relay delivers order 43, both flips and the stop; Seoul pays ₩40,000. |
| 14–15 | `GetOrderStatus` returns `COMMITTED`, the new cash and the next ticket chain. |

### S8 · An amount corrected

![An amount corrected](../diagrams/ux-correction.png)

| Step | What happens |
|---|---|
| 1–3 | Ticket 41 opens 2 + 2 → B8 fire, 3% of ₩145,976: −₩4,379. Cash shown ₩141,597. |
| 4–5 | Mina's order reaches Seoul first: a ₩10,000 toll to this player. Cash in Seoul ₩155,976. |
| 6–7 | Order 41 commits with the same roll values: 3% of ₩155,976 is −₩4,679. An "amount corrected" activity is written. |
| 8 | The client strikes −₩4,379, shows −₩4,679 and cash ₩151,297. |

## V1 behaviour affected

| MD-0001 row | Effect |
|---|---|
| [B0](0001-v1-rule-parity.md#b0)–[B27](0001-v1-rule-parity.md#b27) | Changed: rolls are drawn ahead and shown when opened. The **Effect in ticket** column says which stops are resolved inside the ticket. |
| [R7](0001-v1-rule-parity.md#r7), [R8](0001-v1-rule-parity.md#r8) | Kept: the cooldown, enforced by Intake from the previous receipt's time. |
| [R5](0001-v1-rule-parity.md#r5), [R6](0001-v1-rule-parity.md#r6) | Kept: lap, doubles, then the stop, in that order, inside the ticket. |
| [B8](0001-v1-rule-parity.md#b8), [C2](0001-v1-rule-parity.md#c2) | Kept, and correctable: fire's share and ₩0 clipping use the cash at commit. |
| [G6](0001-v1-rule-parity.md#g6)–[G10](0001-v1-rule-parity.md#g10) | Kept: same odds and ladder; flips are drawn ahead and opened per guess. |
| [D33](0001-v1-rule-parity.md#d33) | Fixed: flip tickets are bound to one visit and used once. |

## Alternatives considered

| Alternative | Why not |
|---|---|
| Roll runs: commit several rolls at once, show each through a separate Reveal function | The previous revision. It committed rolls before the player chose them and still needed one Seoul trip per run. |
| Committed rolls sent in clear | The client could read rolls it had not yet submitted. Ruled out by the owner. |
| Every roll decided in Seoul, synchronously | One Seoul round trip per roll for every distant player. |
| The edge computes effects from the roll values | Puts rule code at the edge: a second copy of the Rust rules, in TypeScript. |
| Decrypting in CloudFront Functions | They offer hash and HMAC only, no decryption. |

Study: [`reference/option-studies/encrypted-ticket-architecture.md`](../reference/option-studies/encrypted-ticket-architecture.md).

## Revisions

- 2026-11-29: Rewritten. Roll runs and the Reveal function are replaced by roll tickets that Intake opens on submission, one per tap.
- 2026-11-29: Open questions answered: five tickets per view, valid 10 minutes; eight flip tickets at a time on B27; a failed refill stops play at the last ticket with "Catching up…"; a pending coin toss never expires.

## References

- Compute classes: [`reference/aws-lambda-classes.md`](../reference/aws-lambda-classes.md), [CloudFront Functions runtime](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/functions-javascript-runtime-20.html)
- V1 at `b7f7d23`: `apps/server/src/dice-toss/dice-toss.service.ts`, `apps/server/src/scenarios/scenarios.commons.ts`, `apps/server/src/scenarios/d1/common/minigame/minigame.service.ts`
