# Two-device sync

* Proposal: [MD-0007](0007-two-device-sync.md)
* Authors: [atjsh](https://github.com/atjsh)
* Status: **Awaiting review**
* Depends on: [MD-0002](0002-player-api.md)
* Implementation: none yet

## Summary

A player's phone and laptop can pass each other the latest signed snapshot over a direct WebRTC channel, so the second screen updates without waiting for its next fetch. Each device still reaches the primary on its own; the game works the same with one device.

## Design

![Pairing, direct transfer and recovery](../diagrams/device-sync.png)

| Step | What happens |
|---|---|
| 1 | Each foreground device renews its presence every 30 seconds, every 10 while pairing, on a game-view request it was making anyway or on a small `ExchangeSignals` call. |
| 2 | When two devices of one player are present, the primary gives them a short-lived pairing ID and picks one to start. |
| 3 | The devices exchange an offer, an answer and ICE candidates through `ExchangeSignals`. Each call sends outbound messages and a cursor, and returns at once. |
| 4 | ICE opens a direct data channel, using STUN to find a path. |
| 5 | After a confirmed change, a device sends its new snapshot, or a hint when it has none to send. |
| 6 | Without a channel, each device simply fetches its game view. |

### What a device may send

| Payload | The receiver |
|---|---|
| Snapshot | Verifies the primary's signature, the player and the revision. Applies it if newer. Fetches the game view if it cannot tell. |
| Hint | Fetches the game view. |

Tickets, receipts, opened results and pending changes stay on the device that created or received them. A snapshot from either device can still resolve an order ID the receiver already knows.

### Rules

| Rule | Detail |
|---|---|
| A peer message never decides anything | Entry, spendable cash and ownership come from the primary. Two devices spending the same cash is settled there ([MD-0006](0006-transactions-and-idempotency.md)). |
| Pairing is within one player | The signaling handler checks both devices belong to the authenticated player before storing or returning a message. |
| Signaling is retry-safe | Message IDs and cursors let a repeated call resume. |
| Setup polling is temporary | Faster than presence while negotiating; it stops when the channel opens, the attempt times out or a device leaves. |
| Resume | Fetch the game view first, sending locally pending order IDs. |
| TURN | None. Networks that block a direct path fall back to fetching. |
| Background | Presence and timers stop. |
| Same tickets on both devices | Both game views carry the same tickets with the same roll values. Whichever device opens one first, the other gets the same roll if it opens it too ([MD-0006](0006-transactions-and-idempotency.md#dual-submits) rule 1). |
| A stale offer on the other device | Loses to a roll ticket the first device opened at that revision, unless the roll names it (rules 3 and 5). Scenario S9 in [MD-0006](0006-transactions-and-idempotency.md#s9--one-ticket-two-devices) shows it. |

An idle foreground device at a 30-second interval makes 120 presence calls an hour. Presence is the same signal [MD-0008](0008-activity-feed-and-push.md) uses to hold back push.

## V1 behaviour affected

| MD-0001 row | Effect |
|---|---|
| [C10](0001-v1-rule-parity.md#c10) | Extended: v1's online heartbeat, one row per player, becomes presence per device. |
| [C5](0001-v1-rule-parity.md#c5) | Changed: a second device catches up by snapshot or by its next game view, not by reloading. |

## Revisions

- 2026-11-29: Tickets on two devices, and stale offers beaten by an opened ticket.
- 2026-11-29: Open questions answered: in scope for the first release; presence every 30 s (10 s while pairing); no TURN.

## References

- [WebRTC peer connections](https://webrtc.org/getting-started/peer-connections), [RTCDataChannel](https://www.w3.org/TR/webrtc/#rtcdatachannel), [TURN, RFC 8656](https://www.rfc-editor.org/rfc/rfc8656)
- V1 at `b7f7d23`: `apps/server/src/push-notification/push-notification.service.ts` (online sessions)
