# Land draw

* Proposal: [MD-0004](0004-land-draw.md)
* Authors: [atjsh](https://github.com/atjsh)
* Status: **Awaiting review**
* Depends on: [MD-0003](0003-regions-and-async-handoff.md)
* Implementation: none yet

## Summary

A buyable land goes to one random player among everyone who entered within two seconds of the first entry. The player taps Buy, keeps rolling, and learns the result later. This replaces v1's "first write wins, answered at once".

## Motivation

In v1 the first request to reach Seoul gets the land, overlapping requests can both be charged, and every failure reads "another user bought it faster". Once orders arrive through Intake from several Regions, arrival order mostly reflects distance to Seoul. A short draw removes that advantage and gives each entrant a recorded, specific result.

## Design

![What the player sees](../diagrams/land-screens.png)

| Screen | State | Who answered | What changed |
|---|---|---|---|
| 1 | Offer | Primary, in the game view | Nothing yet. The roll offer stays available. |
| 2 | `SUBMITTED` | Intake | A pending spend of the price. No cash has moved. |
| 3 | `ENTERED` | Primary | One entry and a hold of the price. The draw window is open. |
| 4 | `WON` or `LOST` | Primary, after the cutoff | Winner: land, charge, ownership time counted from the cutoff. Others: hold released. |

### Sequence

![Land order sequence](../diagrams/land-order.png)

| Step | What happens |
|---|---|
| 1 | The client stores a request ID, then sends `TakeAction` with the buy offer and the land name. |
| 2 | Intake verifies the snapshot and offer, checks the name and sends the order to the relay queue in its own Region. Its IAM role is what authorises the order ([MD-0003](0003-regions-and-async-handoff.md#at-the-edge)). |
| 3 | Intake returns the receipt, the pending spend and `checkAfterMs` without waiting on Seoul. The relay forwards the order. |
| 4 | The command handler checks the land sale, eligibility and spendable cash. In one transaction it records the entry and the hold. The first entry sets the cutoff two seconds ahead. |
| 5 | The client asks for the order status when told to, or simply fetches its next game view. |
| 6 | The first primary transaction after the cutoff, whoever sends it, locks the land sale and settles it: one winner, the charge, the released holds, every entrant's result, and an activity for the previous owner. |
| 7 | The client removes the pending change and shows the result once. |

### Rules

| Rule | Detail |
|---|---|
| One entry per player per land sale | Across all devices and Regions. |
| Entry needs spendable cash | Spendable cash (cash minus existing holds) must cover the price, checked once, after any toll on this landing ([D12](0001-v1-rule-parity.md#d12)). |
| Who may enter | Anyone landing on a land that is unowned or expired, except its expired owner, who may not enter until another player has bought it. Landing on your own expired land does nothing; you roll on with the normal cooldown ([D11](0001-v1-rule-parity.md#d11)). |
| Tolls while a draw is open | The recorded owner keeps collecting tolls, even after expiry, until a draw settles a new owner ([D10](0001-v1-rule-parity.md#d10)). |
| A toll the visitor cannot cover | The visitor pays what they have; the owner is credited only that ([D15](0001-v1-rule-parity.md#d15)). |
| The price | Goes to nobody, as in v1 ([D13](0001-v1-rule-parity.md#d13)). |
| Only the primary's clock counts | Intake's timestamp proves receipt. Entry is decided by when the primary records it. |
| After the cutoff | A late order is `REJECTED` with reason "sale closed". |
| The draw runs once | The command handler and the view handler, for any player, first settle whatever draw is due. Whichever is called first after the cutoff takes the lock; the others read the result. |
| Ownership time counts from the cutoff | Not from the moment settlement ran, so the result is the same whoever triggers it and whenever. If nobody calls the primary for longer than the whole ownership time, the winner is still charged for a land whose time has run out; the owner accepts this as rare. |
| No timer | Nothing runs on a schedule. A draw stays unsettled only while no request from anyone reaches the primary ([MD-0003](0003-regions-and-async-handoff.md#deliberately-not-built)). |
| Losing says nothing about speed | The message is "Another player bought Harbor." |
| A single entrant | Wins after the same two seconds. |
| Window length | Two seconds. Revisited only if the relay's p95 delay exceeds 1.5 s ([MD-0003](0003-regions-and-async-handoff.md#before-acceptance)). |
| The player moved on | The order stays valid. The next roll names the entry by its receipt ([MD-0006](0006-transactions-and-idempotency.md#dual-submits) rule 5), so the entry is applied first. An entry does not void the effect inside that roll's ticket. |

### Order states

![Order states](../diagrams/order-states.png)

`SUBMITTED` → `ENTERED` → `WON` or `LOST`. `REJECTED` covers a closed sale, insufficient spendable cash, an invalid name or a second entry. `EXPIRED` means the deadline passed before the primary applied the order. A roll ticket opened at the same stop and not naming the entry beats it: `REJECTED` ([MD-0006](0006-transactions-and-idempotency.md#dual-submits) rule 3). The state table is in [MD-0002](0002-player-api.md#order-states).

### When the client checks

![Timing examples](../diagrams/land-timing.png)

| Situation | Check |
|---|---|
| Just submitted | After `checkAfterMs`, about 2.2 s. |
| `SUBMITTED` and the primary has not seen the order | Check again later. The relay queue keeps the order ([MD-0003](0003-regions-and-async-handoff.md#the-handoff)); no resend is needed. |
| `ENTERED` | At the time left until the cutoff plus about 200 ms. |
| No hint | 1, 2, then 4 s, with jitter, and never past the order's deadline. After the deadline, one last check. |
| Always | One status request in flight. Stop when a result arrives by any route. Pause in the background; fetch the game view on resume. |

A result also reaches a player who has left as an activity and a push ([MD-0008](0008-activity-feed-and-push.md)).

### S4 · Buying land while rolling on

![Buying land while rolling on](../diagrams/ux-land-draw.png)

| Step | What happens |
|---|---|
| 1–3 | `TakeAction` with the signed buy offer and "Harbor". Intake checks the signature and the name and queues order 783: `SUBMITTED`, pending −₩7,000. |
| 4–5 | The command handler records the entry and a ₩7,000 hold: `ENTERED`. The first entry sets the cutoff 2 s ahead. |
| 6–8 | Ticket 43 with receipts 42 and 783: the roll names the entry. Intake opens 3 + 1 → B14, +₩39,990; the entry keeps the effect. |
| 9–11 | `GetOrderStatus` 783 after the cutoff: lock the sale, draw once, settle. `WON`: ₩7,000 charged, owned for 5 minutes from the cutoff. `LOST`: the hold is released. |

## V1 behaviour affected

| MD-0001 row | Effect |
|---|---|
| [L5](0001-v1-rule-parity.md#l5), [L6](0001-v1-rule-parity.md#l6) | Replaced: a purchase is an entry in a draw, not an immediate write. |
| [L8](0001-v1-rule-parity.md#l8), [D17](0001-v1-rule-parity.md#d17) | Replaced: `LOST`, `REJECTED` with a reason, or `EXPIRED`, in place of one message for every failure. |
| [LC1](0001-v1-rule-parity.md#lc1)–[LC6](0001-v1-rule-parity.md#lc6) | Kept: prices, tolls and ownership times. Ownership time counts from the cutoff. |
| [L4](0001-v1-rule-parity.md#l4) | Kept: the toll is charged on landing and settled with the roll, not with the draw. |
| [L7](0001-v1-rule-parity.md#l7), [D14](0001-v1-rule-parity.md#d14) | Kept: the previous owner's takeover activity, written when the draw settles. |
| [R10](0001-v1-rule-parity.md#r10) | Kept: an unused buy offer lapses on the next landing; rolling is allowed with the form open. |
| [D44](0001-v1-rule-parity.md#d44) | Fixed: the hold and the settlement are transactional ([MD-0006](0006-transactions-and-idempotency.md)). |
| [D10](0001-v1-rule-parity.md#d10), [D11](0001-v1-rule-parity.md#d11), [D13](0001-v1-rule-parity.md#d13) | Kept: tolls until a new owner; no re-entry by the expired owner; the price goes to nobody. |
| [D12](0001-v1-rule-parity.md#d12), [D15](0001-v1-rule-parity.md#d15) | Fixed: one cash check; a partial toll credits only what was paid. |

## Alternatives considered

| Alternative | Why not |
|---|---|
| A sweep: a function on a one-minute schedule that settles due draws | In the previous draft. Settling first in every transaction leaves it nothing to do. |
| The first entry's invocation stays alive until the cutoff and settles | Makes the result push prompt when every entrant has left. At most about 66 land sales an hour exist in the whole game, so it would be cheap; left out until a late push proves to matter. |
| A delayed SQS message per land sale (delay of 0 to 900 seconds), whose consumer settles the draw | Settles within seconds without a request. Adds a queue and a consumer for the same small gain. |
| A durable function per land sale that waits out the draw window | Same benefit. Adds a second execution model; its waits are approximate with a one-second minimum against a two-second window. |

## Revisions

- 2026-11-29: Entries travel through the regional relay; Intake answers without waiting on Seoul; no resend after a receipt. Added scenario S4.
- 2026-11-29: Open questions answered: one cash check, the expired owner may not re-enter, tolls continue until a new owner, partial tolls credit only what was paid, the price goes to nobody, a late settlement still charges, the window stays two seconds.

## References

- V1 at `b7f7d23`: `apps/server/src/scenarios/d1/common/land/land.service.ts`, `land.skillgroup-methods.ts`, `entity/land.entity.ts`
- [Lambda with SQS](https://docs.aws.amazon.com/lambda/latest/dg/with-sqs.html), [SQS delay queues](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-delay-queues.html), [durable functions](https://docs.aws.amazon.com/lambda/latest/dg/durable-functions.html)
- Compute classes: [`reference/aws-lambda-classes.md`](../reference/aws-lambda-classes.md)
- Play notes: [`reference/v1-screens/`](../reference/v1-screens/README.md)
