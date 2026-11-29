# Regional S3 + multiple Lambda functions: cost model

USD/month, modeled 13 September 2026. These are estimates from stated operation counts and current public AWS regional rates, not workload measurements. No services were deployed.

## Monthly modeled subtotal

Includes S3, the six Lambda executions involved per single-destination action, SQS, API Gateway, selected edge functions, one Route 53 zone and current $0 primary database. Counts grow by two Lambda invocations per added snapshot destination. Cross-Region transfer, logs, retries, backups and potential Supabase upgrade are excluded.

| Total Regions, including primary | 10k actions | 100k actions | 1M actions |
|---|---:|---:|---:|
| 1 | $0.59 | $1.18 | $8.98 |
| 3 | $0.75 | $2.41 | $26.33 |
| 5 | $0.90 | $3.83 | $43.38 |
| 10 | $1.35 | $7.85 | $90.89 |
| 34 | $3.39 | $25.71 | $304.60 |

The 1-Region design retains all functions for a comparable baseline; it could be simplified. Region sets are nested: ap-northeast-2, us-east-1, eu-central-1, ap-northeast-1, us-west-2, ap-southeast-1, ap-southeast-2, sa-east-1, ap-south-1, af-south-1, then the other 24 Regions listed in JSON. The 34-Region row is the previously surveyed commercial Region set, not all AWS partitions.

## One million actions: breakdown

| Component | 3 Regions | 34 Regions |
|---|---:|---:|
| S3 snapshot GET + PUT | $16.0800 | $191.1600 |
| S3 gameplay reads | $0.3933 | $0.4119 |
| S3 live storage | $0.0725 | $0.8483 |
| Lambda requests | $1.8000 | $14.4819 |
| Lambda duration | $2.9167 | $55.1523 |
| SQS Standard | $3.3040 | $40.5040 |
| API Gateway | $1.1433 | $1.4149 |
| Lambda@Edge | $0.0663 | $0.0663 |
| CloudFront origin upload | $0.0572 | $0.0572 |
| Route 53 zone | $0.5000 | $0.5000 |
| Primary database | $0.0000 | $0.0000 |

## Publish fewer regional snapshots

This scenario delivers only 10% as many regional snapshots. It still commits every action and retains all per-action Lambda budgets. Coalescing works only when updates affect the same replaceable state, or fewer Regions need the state. Queue API batching alone does not reduce S3 PUTs.

| Regions | Every action to every Region | 90% fewer regional deliveries |
|---|---:|---:|
| 1 | $8.98 | $3.35 |
| 3 | $26.33 | $4.62 |
| 5 | $43.38 | $6.04 |
| 10 | $90.89 | $10.17 |
| 34 | $304.60 | $31.83 |

## Assumptions and limitations

- **actions:** Each action changes one complete regional snapshot; traffic evenly split across deployment Regions.
- **lambda:** x86; per action: regional API 256 MiB / 500 ms, regional calculation 256 MiB / 100 ms, primary command 512 MiB / 200 ms, primary publisher 256 MiB / 100 ms. Per destination job: primary dispatcher 256 MiB / 300 ms + regional apply 256 MiB / 100 ms. Billed durations include initialization and waiting budgets, not CPU-only measurements.
- **storage:** 1 GB live S3 Standard snapshots per Region; no retained old versions, archives or backups included.
- **sqs:** Standard without MessageGroupId/Fair Queue, unbatched send + receive + delete per destination by default; payload <=64 KiB; 260k empty/other polling requests/month illustrative reserve; no provisioned pollers.
- **free:** Unused shared Lambda 1M requests / 400k GB-seconds and SQS 1M requests; Lambda allowance approximated proportionally across regional charges. No S3 introductory credits.
- **access:** One API Gateway request/action, HTTP where catalog present, REST for ap-east-2/ap-southeast-6/mx-central-1. One Route 53 zone. CloudFront pay-as-you-go, 10 KiB response/action within available 1 TB / 10M viewer allowances. CloudFront Functions runs on 10% within available 2M invocations; Lambda@Edge on 10% at 128 MiB / 10 ms. A 1 KiB CloudFront-to-origin upload/action is budgeted at $0.06/GB.
- **primary_db:** User currently pays $0 for Supabase. Conditional on database size/egress/compute remaining within Free limits; actual primary workload not benchmarked.
- **excluded:** Cross-Region Lambda transfer, Supabase egress beyond allowances/upgrade, CloudWatch logs/alarms, reconciliation/bootstrap traffic, retries/failures, extra affected snapshot objects, source code storage, domain registration, KMS, NAT, S3 version history/archiving/backups, taxes.
- **reduced_propagation:** 90% fewer regional deliveries via same-entity coalescing or selective destinations. No economic actions discarded; primary commits/publisher work unchanged. Requires application staleness policy and achievable access pattern.
- **queue_batch:** Ideal batches of 10 only change SQS request units in this sensitivity; assumes all batch payloads <=64 KiB and conservatively retains per-job dispatcher invocation counts.

## Sensitivities

- Ideal SQS batches of 10: 3 Regions  / 1M actions → $23.09; S3 cost unchanged.
- Ideal SQS batches of 10: 34 Regions  / 1M actions → $267.88; S3 cost unchanged.
- If Lambda/SQS free allowances are already consumed: 3 Regions  / 1M actions → $33.60, before the same excluded costs.
- If Lambda/SQS free allowances are already consumed: 34 Regions  / 1M actions → $311.94, before the same excluded costs.
- Regional Lambda waiting on the primary and dispatcher waiting on the regional function are both billed. Longer real durations raise the model; the budgets must be benchmarked.
- Supabase Free currently includes a 500 MB database and 5 GB egress. The supplied existing table inventory is already near the storage allowance. Outbox/action history retention and archiving must fit; Pro starts at $25/month. The $0 database assumption is not a guarantee at 1M actions.
- Approximate one-way regional propagation payload: jobs × payload_bytes. At 34M jobs and 1 KiB/job, total payload is 32.42 GiB, of which 31.47 GiB goes to the 33 remote Regions. Responses and primary-command traffic add further transfer. Actual cross-Region transfer prices vary by endpoints and billing rules; transfer is excluded from the subtotal.
- S3 current-state object overwrite keeps live storage bounded, but enabled Versioning retains old copies unless lifecycle removes them.

## Sources

- [sqs](https://aws.amazon.com/sqs/pricing/)
- [sqs_seoul](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AWSQueueService/current/ap-northeast-2/index.json)
- [lambda](https://aws.amazon.com/lambda/pricing/)
- [s3](https://aws.amazon.com/s3/pricing/)
- [cloudfront](https://aws.amazon.com/cloudfront/pricing/pay-as-you-go/)
- [supabase](https://supabase.com/pricing)
- [lambda_waiting](https://aws.amazon.com/blogs/compute/optimizing-your-aws-lambda-costs-part-2/)
- Exact S3/Lambda/API regional rates, SKUs and catalog URLs are embedded in the companion JSON.
