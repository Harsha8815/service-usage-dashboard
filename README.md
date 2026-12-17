# Service health dashboard

A small, dependency-free dashboard for the supplied 30-day service usage data. It includes a local JSON API, service and date filters, service search, an error-rate trend, service comparison, an aggregated breakdown, and a data quality note.

## Run

Requires Node.js 18 or newer. From this directory:

```sh
node server.js
```

Open <http://127.0.0.1:8000>. The API is at `/api/usage`; `/api/health` is a health check.

## Data handling

- The source contains 241 rows for 30 days and eight intended services.
- One exact duplicate daily record is removed.
- A `Payments-API` capitalization variant is normalized to `payments-api` and merged. Request, error, and cost measures are added; p95 latency uses the maximum observed value because percentiles cannot be averaged from these daily aggregates.
- Two missing p95 readings remain missing and are excluded from the latency summary.
- One negative cost is treated as invalid and excluded from cost totals; the other measures on that record remain usable.
- Error rate is calculated as total errors divided by total requests, a weighted rate. The trend uses the same calculation per day.

No external packages or credentials are required.
