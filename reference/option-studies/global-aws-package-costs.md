# Global AWS package: cost from 1 to 34 Regions

Calculated 13 September 2026 using AWS public price catalogs published 11 September 2026. USD per month. These are workload scenarios, not a forecast from the supplied logs or a complete production invoice.

The regional package is API Gateway Regional REST API + on-demand Lambda + DynamoDB Standard on-demand. The global package is one CloudFront distribution + CloudFront Functions + Lambda@Edge. Route 53 has one hosted zone. Edge services are not multiplied by the number of origin Regions.

For one Region, the DynamoDB table is a normal single-Region table. For two or more, this model uses current-version MREC global tables with one replica per selected Region. MRSC is not the 34-Region option.

## Supported footprint and API type

The public commercial AWS partition has 34 Regions in the intersection of the API Gateway, Lambda, and DynamoDB service lists and price catalogs. This excludes China, GovCloud, European Sovereign Cloud, and other separate partitions. Opt-in Regions must be enabled and account quotas checked before deployment; no deployments were attempted.

The current HTTP API price catalog contains entries for 31 of those Regions, with no HTTP API rate found for Taipei (ap-east-2), New Zealand (ap-southeast-6), or Mexico Central (mx-central-1). A missing price entry alone does not prove feature unavailability. To avoid inventing prices, the uniform package below uses verified Regional REST API prices in all 34. This differs from the repository’s existing HTTP API configuration and would require integration/event compatibility validation. No source code was changed.

Sources: [API Gateway endpoints](https://docs.aws.amazon.com/general/latest/gr/apigateway.html), [Lambda endpoints](https://docs.aws.amazon.com/general/latest/gr/lambda-service.html), [DynamoDB endpoints](https://docs.aws.amazon.com/general/latest/gr/ddb.html), [AWS regional service table](https://aws.amazon.com/about-aws/global-infrastructure/regional-product-services/), [DynamoDB global table availability](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/V2globaltables_HowItWorks.html).

## Assumptions

- Request counts are the total across the application, not per Region. Traffic is divided evenly among selected Regions for arithmetic; actual geographic distribution will differ.
- Every modeled API request reaches API Gateway, one regional Lambda invocation, and DynamoDB. API cache hit rate is zero. Static website traffic is additional.
- Each request averages 10 DynamoDB read units and 10 base-table write units per replica. These are assumed billable units, not 10 SQL queries or a measurement of the current application. This report uses HTTP requests; the earlier migration report used gameplay actions, which are a different unit.
- Regional Lambda: x86, 512 MB, 200 ms average billed duration including initialization. No provisioned concurrency.
- Each edge function runs on 10% of requests. Lambda@Edge: 128 MB, 10 ms, no database/network work. CloudFront Function: one invocation on selected requests. The user chose selective edge use; 10% is an assumption, not a measured percentage.
- If both run on the same request, associate the CloudFront Function with a viewer event and Lambda@Edge with an origin event. Use selected cache behaviors to avoid unwanted invocations. An early return from code still counts as an invocation.
- Each replica averages 0.5 GB of data for the month. This is a planning value inspired by the supplied Postgres inventory; PostgreSQL table/index disk bytes are not DynamoDB item bytes. Log growth is not predicted.
- 10 KiB viewer response and 1 KiB CloudFront-to-origin upload allowance per request. Asia Pacific CloudFront edge rates are used independently of the origin-region selection. AWS-origin response transfer to CloudFront is free; viewer delivery and uploads are distinct.
- CloudFront uses pay-as-you-go pricing. No paid flat-rate plan, WAF, Origin Shield, KVS, dedicated IPs, or provisioned caches.
- One Route 53 hosted zone costs $0.50/month. Matching alias queries to CloudFront are free. Domain renewal and other DNS queries are outside the model.

## Ongoing free allowances

The primary table assumes the account/payer’s applicable ongoing allowances are eligible and unused elsewhere: Lambda 1 million requests and 400,000 GB-seconds across Regions; CloudFront 10 million HTTP/HTTPS requests, 1 TB delivery, and 2 million CloudFront Function invocations; DynamoDB Standard 25 GB storage per Region. Lambda@Edge is still billed. API Gateway requests and DynamoDB on-demand request units are charged normally. No signup credits or temporary API Gateway free trial are applied.

The final column removes these allowances entirely, including DynamoDB storage allowances. It is still an estimate of the modeled services, not an upper bound on the full bill. For the 10-million-request scenario in the JSON, remaining Lambda allowances are allocated proportionally to the assumed even traffic mix.

Sources: [Lambda pricing](https://aws.amazon.com/lambda/pricing/), [CloudFront pay-as-you-go pricing](https://aws.amazon.com/cloudfront/pricing/pay-as-you-go/), [DynamoDB pricing](https://aws.amazon.com/dynamodb/pricing/), [Route 53 pricing](https://aws.amazon.com/route53/pricing/).

## Every regional count

Each row adds the listed Region to all preceding Regions. The first ten provide an illustrative geographic expansion; remaining Regions are added in code order. This is not an optimized Region selection. A different selection changes intermediate prices.

| Regions | Added Region | 10,000 total requests | 100,000 total requests | 1,000,000 total requests | 1M, no available allowances |
|---:|---|---:|---:|---:|---:|
| 1 | Asia Pacific (Seoul) (`ap-northeast-2`) | $0.62 | $1.68 | $12.28 | $16.63 |
| 2 | US East (N. Virginia) (`us-east-1`) | $0.68 | $2.30 | $18.48 | $22.96 |
| 3 | EU (Frankfurt) (`eu-central-1`) | $0.76 | $3.07 | $26.24 | $30.88 |
| 4 | Asia Pacific (Sydney) (`ap-southeast-2`) | $0.83 | $3.78 | $33.34 | $38.11 |
| 5 | South America (Sao Paulo) (`sa-east-1`) | $0.92 | $4.74 | $42.95 | $47.91 |
| 6 | Africa (Cape Town) (`af-south-1`) | $1.01 | $5.60 | $51.46 | $56.70 |
| 7 | Asia Pacific (Mumbai) (`ap-south-1`) | $1.08 | $6.30 | $58.51 | $63.87 |
| 8 | Asia Pacific (Singapore) (`ap-southeast-1`) | $1.15 | $7.02 | $65.66 | $71.16 |
| 9 | US West (Oregon) (`us-west-2`) | $1.21 | $7.64 | $71.85 | $77.47 |
| 10 | Middle East (UAE) (`me-central-1`) | $1.29 | $8.41 | $79.63 | $85.43 |
| 11 | Asia Pacific (Hong Kong) (`ap-east-1`) | $1.37 | $9.21 | $87.57 | $93.58 |
| 12 | Asia Pacific (Taipei) (`ap-east-2`) | $1.43 | $9.85 | $93.98 | $100.10 |
| 13 | Asia Pacific (Tokyo) (`ap-northeast-1`) | $1.51 | $10.57 | $101.16 | $107.41 |
| 14 | Asia Pacific (Osaka) (`ap-northeast-3`) | $1.58 | $11.28 | $108.33 | $114.71 |
| 15 | Asia Pacific (Hyderabad) (`ap-south-2`) | $1.65 | $11.99 | $115.40 | $121.92 |
| 16 | Asia Pacific (Jakarta) (`ap-southeast-3`) | $1.72 | $12.70 | $122.52 | $129.18 |
| 17 | Asia Pacific (Melbourne) (`ap-southeast-4`) | $1.79 | $13.41 | $129.60 | $136.39 |
| 18 | Asia Pacific (Malaysia) (`ap-southeast-5`) | $1.85 | $14.05 | $135.99 | $142.89 |
| 19 | Asia Pacific (New Zealand) (`ap-southeast-6`) | $1.93 | $14.79 | $143.43 | $150.49 |
| 20 | Asia Pacific (Thailand) (`ap-southeast-7`) | $1.99 | $15.43 | $149.82 | $156.99 |
| 21 | Canada (Central) (`ca-central-1`) | $2.06 | $16.12 | $156.68 | $163.98 |
| 22 | Canada West (Calgary) (`ca-west-1`) | $2.13 | $16.80 | $163.53 | $170.97 |
| 23 | Europe (Zurich) (`eu-central-2`) | $2.21 | $17.64 | $171.90 | $179.51 |
| 24 | EU (Stockholm) (`eu-north-1`) | $2.28 | $18.31 | $178.59 | $186.33 |
| 25 | EU (Milan) (`eu-south-1`) | $2.35 | $19.05 | $185.98 | $193.88 |
| 26 | Europe (Spain) (`eu-south-2`) | $2.43 | $19.75 | $193.02 | $201.06 |
| 27 | EU (Ireland) (`eu-west-1`) | $2.50 | $20.46 | $200.06 | $208.23 |
| 28 | EU (London) (`eu-west-2`) | $2.57 | $21.20 | $207.47 | $215.79 |
| 29 | EU (Paris) (`eu-west-3`) | $2.64 | $21.94 | $214.89 | $223.36 |
| 30 | Israel (Tel Aviv) (`il-central-1`) | $2.73 | $22.79 | $223.40 | $232.04 |
| 31 | Middle East (Bahrain) (`me-south-1`) | $2.81 | $23.57 | $231.15 | $239.96 |
| 32 | Mexico (Central) (`mx-central-1`) | $2.87 | $24.22 | $237.69 | $246.64 |
| 33 | US East (Ohio) (`us-east-2`) | $2.93 | $24.84 | $243.93 | $252.99 |
| 34 | US West (N. California) (`us-west-1`) | $3.00 | $25.54 | $250.87 | $260.07 |

## 34 Regions, one million total API requests

| Component | USD/month |
|---|---:|
| api gateway | $3.7624 |
| lambda requests | $0.0000 |
| lambda compute | $0.0000 |
| ddb reads | $1.4431 |
| ddb writes all replicas | $245.0410 |
| ddb storage | $0.0000 |
| lambda at edge | $0.0663 |
| cloudfront functions | $0.0000 |
| cloudfront https requests | $0.0000 |
| cloudfront viewer transfer | $0.0000 |
| cloudfront to origin transfer | $0.0572 |
| route53 hosted zone | $0.5000 |
| total | $250.8700 |

CloudFront Functions and regional Lambda are deployed and used in this example; their zero net charges come from available free allowances. They are not omitted from the package.

## What changes the result

For Q total requests, W average billable base writes per request, and selected Regions S:

DynamoDB write cost = Q × W × sum(regional replicated-write prices for S).

Read cost uses the traffic-weighted regional read rate. API and regional compute costs use the traffic-weighted regional API/compute rate. The whole bill is not multiplied by the replica count.

Across all 34 Regions, one million 1 KB base-table writes cost $24.5041. At ten writes per API request and one million requests, writes cost $245.04.

Keeping all other assumptions unchanged, one base write per request would reduce the 34-Region, one-million-request core estimate to $30.33; 100 writes would increase it to $2456.24. This sensitivity is much larger than changing API Gateway type.

Lambda@Edge costs $0.60 per million invocations plus $0.00005001 per GB-second. At 128 MB and 10 ms, this is $0.6625125 per million edge invocations. At one million API requests and 10% selection, it is about $0.066. At 100% selection, it is about $0.663. Longer execution, higher memory, extra triggers, or waiting for database calls increases that cost.

A CloudFront Function costs $0.10 per million billable invocations beyond its available allowance. Associating it with every request for routing would change the fraction to 100%, even if only selected requests do additional work.

Using the existing HTTP API in Seoul reduces its gateway charge from $3.50 to $1.23 per million requests; the one-Region total here would become about $10.01 at one million requests. The 31 Regions with published HTTP API rates, each with a replica, cost about $227.87 in the same one-million-request model. That figure has three fewer replicas and should not be read as a pure API-type saving.

Sources: [Global-table billing](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/global-tables-billing.html), [API Gateway pricing](https://aws.amazon.com/api-gateway/pricing/), [combining edge functions](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/edge-function-restrictions-all.html).

## Additional production costs and limitations

- Storage growth: at 100 GB average per replica, the 34-Region storage charge alone would be about $736.39/month after 25 GB free per Region. History retention is therefore material for this application.
- Initial replica creation: adding the other 33 replicas from a 0.5 GB Seoul source has about $2.87 of one-time restore charges. Initial source loading, indexes, migration tooling, and other import costs are additional. New empty replicas do not require loading that historical volume.
- Every additional index write is charged in each Region. Transactions, retries, replicated TTL deletes, Streams consumers, and secondary writes can increase the unit budget.
- CloudWatch application/access logs, retention, Insights scans, custom metrics, and alarms are not included. The source application logs SQL and request data, so log volume must be measured and controlled.
- Health-check fees and probe traffic are additional. One probe per minute per Region adds 1,468,800 API requests per 30 days across 34 Regions; the REST API calls alone cost about $5.53 at these rates, before Lambda/database/log work. Actual Route 53 multi-location probes can generate more traffic than this single-probe example.
- Cross-Region application calls and forwarding a game command to a primary writer add network charges and potentially another invocation plus billed waiting time. This model assumes one regional Lambda invocation per request. Native DynamoDB global-table replication itself has no separate cross-Region data-transfer fee.
- Backups/PITR, NAT gateways, provisioned concurrency, customer-managed encryption keys, secrets, WAF, deployment artifacts, domain renewal, other workloads, and tax are not included.
- There is no large fixed capacity reservation for the modeled on-demand core. With zero requests and available storage allowances, its baseline is approximately the $0.50 DNS zone; monitoring, probes, deployment artifacts, and optional services can change the idle bill.
- This is a service cost model, not approval of arbitrary multi-Region writes for the current game. MREC conflict resolution does not preserve all shared balance/land invariants; the migration still needs an appropriate transaction and write-routing design.
- The supplied log query filters out quiet minutes and can match startup messages. It does not establish total monthly API traffic, so none of these request scenarios is claimed to be actual production usage.

## Per-Region published rates

All request prices below are USD per million units at the first paid tier. Storage is USD per GB-month beyond the applicable free allowance. The companion JSON contains publication timestamps and a direct AWS catalog URL for every regional service.

| Region | REST API / M | HTTP API / M | DynamoDB read / M | DynamoDB write / M / replica | Storage / GB-month |
|---|---:|---:|---:|---:|---:|
| `ap-northeast-2` | $3.5000 | $1.2300 | $0.1355 | $0.6800 | $0.27075 |
| `us-east-1` | $3.5000 | $1.0000 | $0.1250 | $0.6250 | $0.25000 |
| `eu-central-1` | $3.7000 | $1.2000 | $0.1525 | $0.7625 | $0.30600 |
| `ap-southeast-2` | $3.5000 | $1.2900 | $0.1425 | $0.7100 | $0.28500 |
| `sa-east-1` | $4.2500 | $1.5900 | $0.1875 | $0.9375 | $0.37500 |
| `af-south-1` | $4.1700 | $1.3200 | $0.1680 | $0.8400 | $0.33677 |
| `ap-south-1` | $3.5000 | $1.0500 | $0.1425 | $0.7100 | $0.28500 |
| `ap-southeast-1` | $4.2500 | $1.2500 | $0.1425 | $0.7100 | $0.28500 |
| `us-west-2` | $3.5000 | $1.0000 | $0.1250 | $0.6250 | $0.25000 |
| `me-central-1` | $3.8500 | $1.2200 | $0.1555 | $0.7755 | $0.31130 |
| `ap-east-1` | $4.6750 | $1.3800 | $0.1550 | $0.7850 | $0.31350 |
| `ap-east-2` | $3.8250 | Unverified | $0.1282 | $0.6435 | $0.25650 |
| `ap-northeast-1` | $4.2500 | $1.2900 | $0.1425 | $0.7150 | $0.28500 |
| `ap-northeast-3` | $4.2500 | $1.2900 | $0.1425 | $0.7150 | $0.28500 |
| `ap-south-2` | $3.5000 | $1.0500 | $0.1425 | $0.7100 | $0.28500 |
| `ap-southeast-3` | $4.2500 | $1.2900 | $0.1425 | $0.7100 | $0.28500 |
| `ap-southeast-4` | $3.5000 | $1.2900 | $0.1425 | $0.7100 | $0.28500 |
| `ap-southeast-5` | $3.8250 | $1.1250 | $0.1285 | $0.6400 | $0.25650 |
| `ap-southeast-6` | $3.6750 | Unverified | $0.1496 | $0.7455 | $0.29925 |
| `ap-southeast-7` | $3.8250 | $1.1250 | $0.1285 | $0.6400 | $0.25650 |
| `ca-central-1` | $3.5000 | $1.1100 | $0.1375 | $0.6875 | $0.27500 |
| `ca-west-1` | $3.5000 | $1.1100 | $0.1375 | $0.6875 | $0.27500 |
| `eu-central-2` | $4.0700 | $1.3200 | $0.1680 | $0.8350 | $0.33660 |
| `eu-north-1` | $3.5000 | $1.0600 | $0.1345 | $0.6700 | $0.26900 |
| `eu-south-1` | $3.6800 | $1.1700 | $0.1485 | $0.7400 | $0.29715 |
| `eu-south-2` | $3.5000 | $1.1100 | $0.1415 | $0.7050 | $0.28300 |
| `eu-west-1` | $3.5000 | $1.1100 | $0.1415 | $0.7050 | $0.28300 |
| `eu-west-2` | $3.5000 | $1.1600 | $0.1487 | $0.7423 | $0.29715 |
| `eu-west-3` | $3.5000 | $1.1700 | $0.1487 | $0.7423 | $0.29715 |
| `il-central-1` | $3.8500 | $1.2200 | $0.1700 | $0.8500 | $0.33960 |
| `me-south-1` | $3.8500 | $1.2300 | $0.1555 | $0.7750 | $0.31130 |
| `mx-central-1` | $3.6750 | Unverified | $0.1315 | $0.6550 | $0.26250 |
| `us-east-2` | $3.5000 | $1.0000 | $0.1250 | $0.6250 | $0.25000 |
| `us-west-1` | $3.5000 | $1.1700 | $0.1395 | $0.6950 | $0.28000 |

Public catalog indexes: [API Gateway](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonApiGateway/current/region_index.json), [Lambda](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AWSLambda/current/region_index.json), [DynamoDB](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonDynamoDB/current/region_index.json).
