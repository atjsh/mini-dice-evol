# Affordable mutable gameplay engines and stores

Modeled 13 September 2026. USD/month. This models actual state changes and their processing, separately from public snapshots. No infrastructure was deployed.

## Important correction: native provisioned Global Tables can qualify for free capacity

The current [AWS DynamoDB pricing page](https://aws.amazon.com/dynamodb/pricing/) lists 25 ordinary WCUs, 25 RCUs, 25 GB Standard storage per Region/payer and 25 replicated WCUs for Global Tables deployed across two Regions. Earlier estimates used on-demand mode and did not apply provisioned-capacity allowances. They remain valid for their stated on-demand scenario.

AWS's summary explicitly specifies two Regions. Detailed examples and public regional catalogs have less restrictive wording/zero tiers. This model conservatively applies the replicated allowance only to two Regions; further free replicas need account-level billing confirmation.

## Comparable engine and store budgets

Each action budgets 10 read units and 10 write units at every replica receiving it. These are billable-unit planning assumptions, not measured SQL calls or claims about exact destination billing for transactions. Traffic is split evenly; Lambda runs once/action at 512 MiB for 200 ms including initialization. Standard storage stays within unused 25 GB per-Region allowances. Lambda's shared 1M requests/400,000 GB-seconds allowance is unused elsewhere. No signup credits are included.

| Architecture | 10k actions | 100k actions | 1M actions |
|---|---:|---:|---:|
| 2-Region provisioned Global Table + Lambda | $0.00 | $0.00 | $0.00 |
| 3 regional provisioned tables + Lambda | $0.00 | $0.00 | $0.00 |
| 3 regional on-demand tables + Lambda | $0.08 | $0.83 | $8.27 |
| 3-Region on-demand Global Table + Lambda | $0.22 | $2.21 | $22.05 |
| 34-Region on-demand Global Table + Lambda | $2.46 | $24.65 | $246.48 |

**Zero provisioned costs are conditional on peak demand fitting the allocated capacity and free allowances being available.** This is not unlimited free throughput. Lambda costs can rise with longer execution or extra invocations. Gateways, DNS, CDN, queues, backups, logging, initial import/restore and cross-Region application transfers are outside this table.

The on-demand comparison is reproducible using the regional AWS catalog URLs embedded in the companion JSON. A global table pays for every replicated write; regional sharding pays for each write only in its responsible Region. The designs have different locality, consistency and recovery behavior.

## Throughput limits of the free provisioned options

| Conservative write budget per action | Two-Region Global Table: nominal global actions/sec | At 70% utilization |
|---|---:|---:|
| 10 units | 2.50 | 1.75 |
| 6 units | 4.17 | 2.92 |
| 4 units | 6.25 | 4.38 |

Each replica receives combined writes from all origins. Capacity cannot be multiplied by two merely because there are two replicas. Four units can represent a two-item <=1 KiB transaction at the origin; six can represent debit + credit + command record. The same budget at every replica is conservative sizing, not an assertion that replication performs both transaction phases. Indexes, retries, TTL replication, additional state changes, hot partitions and replication catch-up require headroom.

At the 10-unit budget, 25 ordinary WCUs supports roughly 2.5 actions/sec per independent regional shard, subject to the same limitations. Instantaneous throughput matters: the supplied log aggregation does not establish total action volume or peak demand. Queueing interactive overflow preserves work but adds latency; cap/autoscaling policy must be selected accordingly.

## Smaller mutable operations

For an illustrative local operation with two <=1 KiB items committed transactionally (player state plus durable command record) and two <=4 KiB strongly consistent reads, the budget is four WRUs and two RRUs. Across three regional on-demand stores:

| Actions | DynamoDB + modeled Lambda |
|---:|---:|
| 10,000 | $0.0303 |
| 100,000 | $0.3032 |
| 1,000,000 | $3.0320 |

This is a redesigned operation, not a forecast for every Mini Dice action. Toll transfers, land purchases, shared pools, extra indexes and durable outgoing transfer records can need more writes. Preserve current authoritative position before moving history out of the gameplay table.

## Example access-layer addition for the free two-Region native option

Seoul + Virginia; one HTTP API request/action, current first-tier regional rates; one Route 53 hosted zone; Lambda@Edge on 10% of requests at 128 MiB/10 ms; 1 KiB CloudFront-to-origin upload charged at the AP rate. Viewer traffic is 10 KiB/action and stays within available pay-as-you-go CloudFront allowances. This is a partial package estimate, not a full invoice.

| Actions | Modeled engine, store, HTTP API, edge and DNS |
|---:|---:|
| 10,000 | $0.5124 |
| 100,000 | $0.6238 |
| 1,000,000 | $1.7385 |

Other endpoints, SQS workers, logs, alarms, S3 history, backups/PITR, initial replica restore, customer KMS, NAT, health probes, domain renewal, taxes and retries are additional. This retains HTTP API, unlike the prior 34-Region model's uniform REST API comparison.

## Alternative engines and mutable stores

**Cloudflare Workers + SQLite Durable Objects:** modeled $0 at 100k actions/month if every day fits Free quotas; $5/month at 1M actions on Paid. Assumes one Worker and one DO request/action, 10 billable row reads and writes including indexes, 5 ms frontend CPU, 100 ms active DO duration/action, <=5 GB storage and no permanently active objects. Free row writes cap this budget at 10,000 actions/day, across the account, before other activity. Exhausting Free limits fails operations; it does not provide automatic paid overflow. Workers/DO counters differ from DynamoDB request units.

Each DO has one assigned location and its own transactional SQLite store. For a room-scoped economy, placing room balances and land in one object allows local atomic transactions. Mini Dice currently has shared land and a common economy; introducing independent room economies would change gameplay. A wallet shared across rooms must retain one authority rather than being copied into independently spendable balances. Distant participants still contact the assigned object location; cross-object transfers require a protocol. [DO pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/), [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/), [location behavior](https://developers.cloudflare.com/durable-objects/reference/data-location/).

**Lambda + S3 conditional object writes:** one uncontended GET + PUT/action in Seoul costs $0.485 per 100k or $4.85 per 1M in request fees. Lambda is within the modeled free allowance; storage, versions, retries and transfer add cost. Both wallets and command deduplication state must fit into one atomic room object. Rewriting the whole object and resolving contention are application responsibilities. One bucket remains one regional mutation origin. This does not solve worldwide local writes. [S3 conditional writes](https://docs.aws.amazon.com/AmazonS3/latest/userguide/conditional-writes.html).

## Suggested Mini Dice design

First validate the two-Region provisioned Global Table allowance and actual consumed capacity. Keep compact player state, shared-resource state and needed deduplication records in the operational design; move old history out of the frequently replicated write path. Use one responsible writer Region per wallet or shared resource under MREC. A local transaction does not become atomic at every replica, and cross-Region failover needs fencing and replication-lag-aware recovery. Global reads of balances must not authorize spending on stale data. [AWS transaction behavior](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/transaction-apis.html).

If more local mutation Regions are required within almost-free capacity, partition player authority into regional provisioned tables. This has explicitly regional free allowances, but loses automatic cross-Region copies. Shared land and pools still need a designated authority; creating separate regional copies of the economy would change the game. Backups and disaster recovery must be designed and priced. Cross-player cash transfers spanning authorities need durable IDs, debit/outgoing-event atomicity, recipient credit/inbox atomicity and reconciliation. SQS transport alone does not provide these properties.

The main tradeoff is between global replication, sustained throughput, single-writer locality and operational work. None of these low-cost plans guarantees instant globally coordinated mutation in every country.
