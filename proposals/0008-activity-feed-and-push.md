# Activity feed and push

* Proposal: [MD-0008](0008-activity-feed-and-push.md)
* Authors: [atjsh](https://github.com/atjsh)
* Status: **Awaiting review**
* Depends on: [MD-0001](0001-v1-rule-parity.md)
* Implementation: none yet

## Summary

The rewrite keeps v1's way of telling a player what others did to them: an activity record, a summary on their next roll, a notification center and a push when they are away. It adds land draw results and records what the player has read.

## Design

![From another player's action to a notification](../diagrams/activity-and-push.png)

| Step | What happens |
|---|---|
| 1 | A transaction that affects another player writes an activity for them in the same commit. |
| 2 | If that player has no recent presence and has a push subscription, a push is sent after the commit: awaited briefly, best effort. |
| 3 | Their next game view carries a summary of activities since the last one they saw. |
| 4 | The notification center lists activities, newest first. |

### Activities

| Activity | Written when | V1 |
|---|---|---|
| Toll income | A visitor pays your toll. If they could pay only part, you are credited that part and told so ([D15](0001-v1-rule-parity.md#d15)). | Yes; v1 credited the full toll |
| Land taken over | Another player now owns your expired land | Yes |
| Pool payout | Someone collected a pool you contributed to | Yes |
| Lap reward | You passed start. Activity only, never a push. | Yes, to yourself, with a push |
| Land won | Your entry won a draw while you were elsewhere | New, [MD-0004](0004-land-draw.md) |
| Land lost | Your entry lost a draw | New |
| Order rejected | A choice of yours was turned down by the primary, including one an opened ticket beat ([MD-0006](0006-transactions-and-idempotency.md#dual-submits)) | New |
| Amount corrected | Fire, or a loss clipped at ₩0, came out different at commit because money reached you first ([MD-0005](0005-roll-runs-and-regional-reveal.md#amounts-that-can-change)) | New |
| Debt recorded | A replay left a shortfall, which later income repays (MD-0006 rule 7) | New |

### Rules

| Rule | V1 | Rewrite |
|---|---|---|
| Written with the change | After or alongside it, without a transaction | In the same transaction ([MD-0006](0006-transactions-and-idempotency.md)) |
| Summary on the next roll or action | Activities since the previous feed item, grouped by kind. A 14-day limit exists but never applies. | Since the last activity the player was shown, at most 14 days back |
| Notification center | 50 newest | Same, with paging |
| Read state | A flag that is never set | Set when the summary or the center shows the activity |
| Push when | Every activity, unless a heartbeat arrived in the last two minutes | Every activity another player caused, unless the player is present. A lap reward never pushes. |
| Push preference | Having a subscription. A stored flag exists and is never read. | Having a subscription. The flag is dropped. |
| Push content | Generic title and body, opens the notification center | Same, in the language each device registered ([MD-0012](0012-languages-and-currency.md)). No amounts or names in the payload. |
| Push channels | Web Push only | Web Push for browsers; APNs for the Apple app and FCM for the Android app, each sent directly by the command handler. No third-party service. |
| RPS results | The previous player is never told their stored move was beaten | Same. |
| Dead subscriptions | Meant to be deactivated on 404 or 410. The check reads the error message, which never holds the status, so none are. | Deactivated on 404 or 410 |
| Names in activities | Copied when written; a rename does not change old ones | Same |

Push never carries a decision. A client that receives one fetches its game view.

There is no outbox. The activity row is committed with the change and is the record; the push is a hint, and Web Push itself guarantees no delivery. A push that fails to send is not retried. V1 sends it without waiting; here the handler waits for the send under one short timeout, so it is not cut off when the invocation ends. Because the view handler can settle a draw, a player's read may wait that long on other entrants' pushes; the timeout is the bound. If pushes ever have to be retried, a sent-at column on the activity table is enough.

## V1 behaviour affected

| MD-0001 row | Effect |
|---|---|
| [C7](0001-v1-rule-parity.md#c7), [L4](0001-v1-rule-parity.md#l4), [L7](0001-v1-rule-parity.md#l7), [P4](0001-v1-rule-parity.md#p4), [R4](0001-v1-rule-parity.md#r4) | Kept: activities for toll income, takeover, pool payout and lap. |
| [C8](0001-v1-rule-parity.md#c8) | Kept: the summary of new activities on the next roll or action. |
| [C10](0001-v1-rule-parity.md#c10), [D35](0001-v1-rule-parity.md#d35) | Kept: push for every activity another player caused, unless the player was recently present. Changed: lap rewards no longer push. |
| [D36](0001-v1-rule-parity.md#d36) | Dropped: the stored push flag nobody reads. Subscribing is the preference, as in v1's client. |
| [D37](0001-v1-rule-parity.md#d37) | Fixed: read state is recorded. |
| [D47](0001-v1-rule-parity.md#d47) | Fixed: dead subscriptions are deactivated. |
| [D38](0001-v1-rule-parity.md#d38) | Fixed: the 14-day limit, which never applies in v1, counts from now. |

## Revisions

- 2026-11-29: Activities for corrected amounts and debt after a replay; rejected orders include choices beaten by an opened ticket.
- 2026-11-29: Open questions answered: APNs and FCM sent directly beside Web Push; lap rewards are activity only; the previous RPS player is not told, as in v1; partial tolls are credited as paid.

## References

- V1 at `b7f7d23`: `apps/server/src/user-activity/`, `apps/server/src/push-notification/push-notification.service.ts`, `apps/server/src/scenarios/d1/land-event-groups/`
- [Web Push, RFC 8030](https://www.rfc-editor.org/rfc/rfc8030.html)
- Play notes: [`reference/v1-screens/`](../reference/v1-screens/README.md), screens 07 and 08
