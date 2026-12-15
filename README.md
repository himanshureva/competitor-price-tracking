# Competitor Price Tracking

Internal ops platform to compare Amzed Reva quick-commerce catalog prices against Blinkit, Instamart, and later Zepto—via compliant adapters, product matching, price history, and alerts.

**Compliance:** Prefer partner APIs, licensed feeds, or officially permitted endpoints. This repo does **not** ship scrapers that bypass bot protections, CAPTCHAs, or ToS. Manual / partner upload is a first-class ingest path.

## Monorepo layout

| Path | Owner / role |
|------|----------------|
| `packages/db` | Schema, migrations, current-price upsert helpers |
| `packages/alerts` | Price-diff alert evaluation (₹ / %), Slack + email stubs |
| `packages/api` | Storage-backed HTTP APIs (prices, history, gaps, alert rules, manual ingest) |
| `packages/adapters` | Competitor adapter contracts (sibling workers) |
| `packages/matching` | Matching pipeline (sibling workers) |
| `packages/scheduler` | Fetch job scheduling, rate limits, retries, observability (`@cpt/scheduler`) |
| `apps/ops-dashboard` | eazly ops UI — coverage, gaps, match review, alerts (`@cpt/ops-dashboard`) |

## Quick start

```bash
# Start Postgres
docker compose up -d

# Install & build
pnpm install
pnpm build

# Migrate
cp .env.example .env
pnpm db:migrate

# Run API
pnpm dev:api

# Run ops dashboard (mock API by default)
pnpm dev:ops

# Tests
pnpm test
```

Default DB URL: `postgres://cpt:cpt@localhost:5432/cpt`

## Storage-backed APIs

| Method | Path | Purpose |
|--------|------|---------|
| `GET` | `/v1/products/:id/prices?city=` | Own + competitor current prices |
| `GET` | `/v1/products/:id/price-history?city=&from=&to=` | Observation time series |
| `GET` | `/v1/gaps?city=&competitor=&min_pct=` | Ranked price gaps |
| `GET` / `POST` / `PATCH` / `DELETE` | `/v1/alerts/rules` | Alert rule CRUD |
| `POST` | `/v1/ingest/manual/:competitor` | Manual / partner snapshot ingest stub |

Match-queue and manual match endpoints are owned by the matching package/workers.

## Alerts

Rules support absolute ₹ and % thresholds. Evaluation ignores listings below the confidence floor unless `match_locked`. Channels: Slack webhook and email (stubbed when env is unset—messages are logged).

Env: see `.env.example`.
