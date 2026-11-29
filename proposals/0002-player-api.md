# Player API

* Proposal: [MD-0002](0002-player-api.md)
* Authors: [atjsh](https://github.com/atjsh)
* Status: **Awaiting review**
* Depends on: [MD-0001](0001-v1-rule-parity.md)
* Implementation: none yet. The monorepo has only `minidice.v1.GreetingService/Greet`.

## Summary

One authenticated Connect RPC API for web, Apple and Android. The server sends the game view with the offers a player may take; clients render them and send back only inputs. Four procedures replace v1's REST endpoints. Future outcomes travel encrypted and become readable only when the player submits them.

## Design

![Where each procedure runs](../diagrams/action-routing.png)

### Procedures

Unary Connect over HTTPS with binary Protobuf (`application/proto`), mounted at `/rpc`. The full path of the first row is `POST /rpc/minidice.v1.GameService/GetGameView`.

| Procedure | Runs in | Request | Reply |
|---|---|---|---|
| `GameService/GetGameView` | Primary | Known revision, outstanding order IDs and receipts, last ticket held | [Game view](../glossary.md#an-action-from-tap-to-result): snapshot, offers, feed items, activity summary, order results, the newest receipts, the next N roll tickets. A compact "unchanged" reply when nothing moved. |
| `GameService/TakeAction` | Edge, in [Intake](../glossary.md#the-system), once [MD-0003](0003-regions-and-async-handoff.md) exists | Request ID, snapshot, and either a ticket with the previous receipt, or a signed offer with inputs; plus the receipts of earlier orders it names | Receipt, and the opened roll or flip or the pending change; when to check back |
| `GameService/GetOrderStatus` | Primary | Order ID, receipt if held | Order state, next check time while pending, the result when final |
| `PeerService/ExchangeSignals` | Primary | Presence, outbound signals, cursor | Peer availability, inbound signals, next cursor |

### Offers replace allowed routes

V1 stores the routes a player may call (`submitAllowedMapStop`) and sends forms. Some limits, such as the land-name length, are enforced only by the web client. The rewrite sends **offers**.

| Rule | Detail |
|---|---|
| An offer is signed and single-use | It names the stop, the land sale or stock, the price and the revision it was issued at. Two devices cannot both spend it. |
| An offer lists its inputs | Field ID, type, min and max, required or not. A roll or a coin-toss guess is not an offer: it is a ticket ([MD-0005](0005-roll-runs-and-regional-reveal.md)). |
| The server validates every input | Length, range and type are checked again by Intake and by the primary. |
| A required stop withholds the roll | RPS and coin toss send their choices, and the roll stays locked until they are answered. |
| An unused offer lapses on the next landing | As in v1, minus its one leak: landing on a non-buyable land ([D16](0001-v1-rule-parity.md#d16)). A submitted order survives the next roll. |
| Clients render, they do not decide | Labels, limits, cooldown and button states come from the game view. |

### What v1 sends, and where it goes

| V1 | Rewrite |
|---|---|
| `POST` dice toss | `TakeAction` with the next roll ticket |
| `POST /user-interaction-web` with a route and params | `TakeAction` with an offer ID and inputs |
| `PlainMessage`, `FormMessage`, `LinkGroup` | Feed items and offers in the game view |
| `GET /scenarios/d1/map` (stop names, live land names) | The stop strip in the game view |
| `GET /recent-skill-logs` | Feed items in the game view |
| `GET /land-events` and the "new notifications" summary | Activity summary in the game view, see [MD-0008](0008-activity-feed-and-push.md) |

### What travels, and in what form

![What travels, and in what form](../diagrams/data-forms.png)

| Data | Made by | Read by | Form | Client can read |
|---|---|---|---|---|
| Snapshot: cash, position, shares, price, revision | View handler | Client, Intake, command handler | Clear, signed by Seoul (Ed25519) | Yes |
| Offer: stop, sale or stock, price, inputs | View handler | Client, Intake, command handler | Clear, signed by Seoul | Yes |
| Roll or flip ticket | View handler | Intake | AES-256-GCM, padded to one size. Associated data in clear: player, roll or flip number, expiry, key ID | No |
| Opened roll or flip: dice, landing, effect, feed item | Intake, from the ticket | Client | Clear, in the `TakeAction` reply | Only after submitting it |
| Receipt: player, kind, decision point, Intake time, cooldown, required stop, flip outcome | Intake | Client keeps it; Intake and the command handler verify it; game views return it | Clear, HMAC-SHA-256 | Yes, but cannot forge one |
| Pending change | Intake, from the signed offer | Client | Clear | Yes |
| Order | Intake, through the relay | Command handler | Clear JSON; SQS encrypts it at rest; IAM-authorised | Never sent to it |
| Committed result: feed items, activity summary, order states | Seoul | Client | Clear, in `GetGameView` and `GetOrderStatus` | Yes |
| Push | Command handler | Device | Web Push encryption (RFC 8291), APNs or FCM; generic text in the device's language | Yes |
| Rate table: version and rates per US dollar | Admin app, stored in Seoul | Client | Clear, in the game view by version; cached ([MD-0012](0012-languages-and-currency.md)) | Yes |
| Device locale | Client, with its push subscription, again on every language change | Command handler | Clear | Yes |

| Key | Who holds it |
|---|---|
| Snapshot signing key | Seoul holds the private key; Intake has only the public key, built into its bundle. |
| Ticket key | Seoul encrypts; Intake decrypts. Never on a device. |
| Receipt key | Intake signs; Intake and the command handler verify. |

### What the client keeps

![What the client keeps and draws](../diagrams/client-pipeline.png)

| Step | What happens |
|---|---|
| 1 | A game view replaces the confirmed layer and adds tickets, which the client stores unread. |
| 2 | An Intake reply adds an opened roll or flip, its receipt, or a pending change. |
| 3 | Order results drop what Seoul has confirmed, show any corrected amount once, and show a rejection's reason. |
| 4 | The screen draws confirmed state, then opened results, then pending changes on top. |

### Order states

![Order states](../diagrams/order-states.png)

| State | Kind | What Seoul knows | What the client does |
|---|---|---|---|
| `OPENED` | Ticket | Possibly nothing yet. The order is in the relay queue. | Show the result as final. |
| `COMMITTED` | Ticket or choice | Applied. For a ticket, an amount may differ from the one shown ([MD-0005](0005-roll-runs-and-regional-reveal.md#amounts-that-can-change)). | Drop the layer; show any correction or result once. |
| `SUBMITTED` | Choice | Possibly nothing yet. The order is in the relay queue. | Show the pending change. Check again when told. |
| `ENTERED` | Land choice | The entry and its hold exist; the cutoff is known. | Replace the pending spend with the hold. |
| `WON` or `LOST` | Land choice | The draw ran once and the result is recorded. | Remove the pending change, update the view, show the result once. |
| `REJECTED` | Choice | It arrived and could not take effect: an opened ticket beat it, an earlier choice won, the sale closed, too little cash. | Remove the pending change, show the reason. |
| `EXPIRED` | Choice | Its deadline passed before Seoul applied it. | Remove the pending change, show the expiry message. |

An opened ticket is never rejected and never expires: the player has seen it, so it must commit. The one exception is a flip opened after a stop had already closed that step of the ladder; it is void, and nothing it showed counts ([MD-0006](0006-transactions-and-idempotency.md#dual-submits) rule 3).

### A choice that waits on Seoul: rock-paper-scissors

![Rock-paper-scissors](../diagrams/ux-rps.png)

| Step | What happens |
|---|---|
| 1–3 | The signed RPS offer and "rock" go to Intake, which queues order 801: `SUBMITTED`. There is nothing to open. |
| 4–5 | The command handler locks the shared RPS row: Jun's scissors loses to rock, rock is stored, +₩5,000 (G2–G4). |
| 6–7 | `GetOrderStatus` 801 returns the win and the next ticket chain. The roll opens with no cooldown (R8). A loss is −₩5,000; a draw ₩0. |

### Feed items

| Rule | Detail |
|---|---|
| Stored as data | A feed item stores the structured result (stop, amounts, roll number) with a template ID and version, never rendered text. |
| Rendered by clients | Web, Apple and Android render from bundled templates, and keep every old version. |
| Inside a ticket | The opened roll carries the same structured item, so the edge never renders text. |

### Before MD-0003 is built

This API can ship in Seoul alone. `TakeAction` then runs on the primary and replies with the committed result and the new snapshot. Receipts, tickets, pending changes, order states and `GetOrderStatus` come into use with [MD-0003](0003-regions-and-async-handoff.md) and [MD-0005](0005-roll-runs-and-regional-reveal.md), and land is bought at once, as in v1, until [MD-0004](0004-land-draw.md).

### On the wire

Decoded for readability. Real messages are Protobuf; IDs and signed values are illustrative.

One roll:

```text
POST /rpc/minidice.v1.GameService/TakeAction
  requestId:  "r-41"              # reused on every retry
  snapshot:   <signed, revision 118>
  ticket:     <encrypted, roll 41>
  previous:   <receipt 40>

200 OK
  state:    OPENED
  roll:     {dice: [2, 2], to: "B8", lap: false,
             effects: [{double: "+110"}, {fire: "-4379"}]}
  receipt:  <HMAC by Intake, roll 41, Intake time>
```

One land order:

```text
POST /rpc/minidice.v1.GameService/TakeAction
  offerId:    "offer-17"         # signed: land 2, this sale, ₩7,000
  requestId:  "order-782"        # reused on every retry
  snapshot:   <signed, revision 41>
  inputs:     [{fieldId: "landName", text: "Harbor"}]

200 OK
  orderId:       "order-782"
  state:         SUBMITTED
  receipt:       <signed by Intake>
  pendingSpend:  7000
  checkAfterMs:  2200
```

The client retries only when Intake's reply is lost or is an error, with the same request ID and inputs ([MD-0003](0003-regions-and-async-handoff.md#the-handoff)). Once it holds a receipt, the relay queue keeps the order and the client only reads status. Reusing a request ID with different inputs is rejected.

### Clients

| Client | Stack | In the monorepo today |
|---|---|---|
| Web | React, Connect-Web, Protobuf-ES, `useBinaryFormat: true` | Yes, for the greeting |
| Apple | SwiftUI, Connect-Swift, `URLSession`, `ProtoCodec` | Yes, for the greeting |
| Android | Compose, Connect-Kotlin, OkHttp, protobuf-javalite | Yes, for the greeting |
| Seoul handlers | TypeScript Event Functions, API Gateway HTTP API payload 2.0, base64 bodies | Yes, `backend-ts/lambda`. The `/rpc` prefix is already fixed in the handler and the client configs. |
| Edge handlers | TypeScript on Lambda@Edge, CloudFront origin-request event with the body included | Yes, `backend-ts/lambda-edge`, as a greeting demo. |
| Relay | TypeScript Event Function per Region, SQS event source | No |

## V1 behaviour affected

| MD-0001 row | Effect |
|---|---|
| [D16](0001-v1-rule-parity.md#d16) | Fixed: an offer is single-use and bound to the visit that issued it. |
| [D18](0001-v1-rule-parity.md#d18), [D19](0001-v1-rule-parity.md#d19), [D31](0001-v1-rule-parity.md#d31) | Fixed: every input is validated on the server. |
| [D25](0001-v1-rule-parity.md#d25) | Fixed: an offer carries its real limits. |
| [C6](0001-v1-rule-parity.md#c6), [D39](0001-v1-rule-parity.md#d39) | Fixed: feed items store the result and a template version, so old items read the same after rule changes. |
| [R10](0001-v1-rule-parity.md#r10), [L8](0001-v1-rule-parity.md#l8) | Kept: actions are those offered at the landing, and rolling stays open at optional stops. |

## Revisions

- 2026-11-29: `RevealStep` removed; rolls and coin-toss guesses are tickets sent through `TakeAction`. Added what travels in what form, what the client keeps, and order states for tickets. The client no longer resends after a receipt.
- 2026-11-29: Open questions answered: feed items are structured results with versioned templates. Ranking, comments, preferences and the notification center move to a later proposal (README).

## References

- [Connect protocol](https://connectrpc.com/docs/protocol/), [unary responses](https://connectrpc.com/docs/protocol/#unary-response)
- [API Gateway HTTP API Lambda proxy format](https://docs.aws.amazon.com/apigateway/latest/developerguide/http-api-develop-integrations-lambda.html)
- Monorepo: `proto/minidice/v1/greeting.proto`, `backend-ts/lambda/src/routes.ts`, `backend-ts/lambda/src/handler.ts`
- V1 at `b7f7d23`: `packages/shared-types/src/minidice-web-ui-ts/core-components`, `apps/server/src/user-interaction-web`
