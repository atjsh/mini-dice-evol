# Mini Dice: Lambda background processing without SQS

USD/month, estimated 13 September 2026. Uses the AWS regional catalogs published 11 September 2026. No infrastructure deployed. These are workload scenarios, not a measured forecast.

Base architecture: CloudFront → Seoul HTTP API → API Lambda → primary Postgres; API Lambda invokes one background worker asynchronously. No S3 snapshots or regional fan-out.

| Monthly actions | Lambda | HTTP API | Edge + origin upload | Route53 | Modeled subtotal |
|---:|---:|---:|---:|---:|---:|
| 10,000 | $0.00 | $0.01 | $0.00 | $0.50 | **$0.51** |
| 100,000 | $0.00 | $0.12 | $0.01 | $0.50 | **$0.64** |
| 1,000,000 | $0.20 | $1.23 | $0.12 | $0.50 | **$2.05** |
| 10,000,000 | $22.13 | $12.30 | $1.23 | $0.50 | **$36.17** |

## Assumptions

- Each action causes one API Gateway HTTP API call; all modeled API/Lambda backend work is in Seoul.
- Standard on-demand x86 Lambda, 256 MiB, average billed duration 500 ms API and 100 ms worker. Billed-duration budgets include initialization, database and SDK waiting. Assumptions, not production measurements.
- Worker on every action; async payload <=256 KiB. No separate Lambda authorizer, command Lambda or proxy Lambda in base case.
- Lambda monthly 1M requests and 400k GB-s free allowance wholly available, shared across functions and Regions; no introductory API Gateway credits.
- CloudFront pay-as-you-go; 10 KiB response and 1 KiB origin upload per action. Viewer requests and bytes fit wholly available 10M requests / 1 TB allowance through 10M actions.
- CloudFront Functions and Lambda@Edge each run on 10% of actions as budgeting assumptions; edge 128 MiB / 10 ms; CFF within 2M allowance.
- CloudFront origin upload budgeted at $0.06/GB, matching Seoul and several Asian edge locations; actual geographic mix differs.
- One Route53 zone with CloudFront alias A/AAAA queries. Current Supabase $0 retained only if workload remains within plan limits.

## One million actions: comparisons

| Scenario | Modeled subtotal |
|---|---:|
| Async worker on every action | $2.05 |
| Worker on 10% of actions | $1.87 |
| Lambda free allowance already consumed | $4.75 |
| Single Lambda with REST API streaming; same compute budget | $4.12 |

## Formula

A = monthly actions; f = fraction invoking one worker. Invocations = A × (1 + f). Compute = A × 0.25 GB × (0.5 s  + 0.1 s × f).
Lambda = max(invocations−1,000,000,0) × $0.20/1M + max(compute−400,000,0) × $0.0000166667.
HTTP API = A × $1.23/1M. Edge and upload budget = A × ($0.06625125/1M +1024/1024³ × $0.06). Add $0.50 for one DNS zone.
For same-Lambda streaming the invocation count becomes A, total compute is unchanged, and REST API costs $3.50/1M small responses. Extension/custom-runtime paths can retain HTTP API pricing but have different implementation complexity and no automatic background retry.
Direct async invocation has no separate queue fee. A 256 MiB / 100 ms worker costs approximately $0.6166675 per 1M jobs before the Lambda free allowance. The worker does not generate an additional API Gateway call.

## Limitations

The supplied log export contains 268 matching messages in 24 qualifying minute bins across the 100-day query. It excludes low-traffic minutes and cannot establish real API request frequency. No traffic forecast is inferred.
Supabase is priced at the user’s current $0 bill; these scenarios do not establish whether the free database can handle their workload.
Excluded: Other API endpoints, static asset requests and download volume; CloudWatch logs, alarms and tracing; Retries, failed-event destinations, scheduled outbox recovery and extra microservice invocations; Cross-Region transfer; Supabase egress/compute/storage upgrade; Provisioned Concurrency, NAT, private endpoints, WAF, KMS; Domain registration, taxes and deployment storage/build services.
Deploying unused functions in more Regions does not itself create per-action invocations. Calling every Region does multiply worker execution. A regional proxy in front of the primary adds a separately billed invocation and waiting duration.

## Sources

- https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AWSLambda/current/ap-northeast-2/index.json
- https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonApiGateway/current/ap-northeast-2/index.json
- https://aws.amazon.com/lambda/pricing/
- https://aws.amazon.com/api-gateway/pricing/
- https://aws.amazon.com/cloudfront/pricing/pay-as-you-go/
- https://aws.amazon.com/route53/pricing/
- https://docs.aws.amazon.com/apigateway/latest/developerguide/response-transfer-mode.html
