# Fetch strategy — Blinkit & Instamart (MVP)

**Status:** Decision for Phase 0 / Phase 1 MVP  
**Scope:** Collection posture only (no adapter implementation in this doc)  
**Related:** [legal-posture.md](./legal-posture.md)

## Decision summary

| Competitor | MVP strategy | Adapter hooks now | Live automated collection |
|------------|--------------|-------------------|---------------------------|
| **Blinkit** | `manual_upload` | `partner_api` (config-selectable, disabled) | **Blocked** until Amzed confirms a compliant source and legal signs off |
| **Instamart** | `manual_upload` | `partner_api` (config-selectable, disabled) | **Blocked** until Amzed confirms a compliant source and legal signs off |

**Default for both:** `manual_upload`. No partner contract, licensed feed, or officially documented public price API is confirmed today. Automated bypass scraping is out of scope and must not ship.

## Allowed strategies (ordered preference)

When a compliant source becomes available, prefer in this order:

1. **`partner_api`** — Contracted partner / seller / marketplace API with written permission for price/assortment use.
2. **`licensed_feed`** — Third-party market-data license that explicitly covers Blinkit and/or Instamart SKU prices for Amzed’s internal ops use.
3. **`official_public`** — Documented, publicly permitted endpoints or data dumps only (robots/ToS/terms reviewed).
4. **`manual_upload`** — Ops or partner drops CSV/JSON snapshots into the ingest path (`POST /v1/ingest/manual/{competitor}` or equivalent file drop).

Adapters select strategy via config (e.g. `competitors.blinkit.fetch_strategy`). Secrets stay in vault; adapters never embed credentials.

## Why MVP defaults to `manual_upload`

1. **No confirmed contract** — Plan open question #5 (partner relationships / licensed price data) is unanswered. Enabling `partner_api` or `licensed_feed` without a signed source would be speculative.
2. **Compliance-first architecture** — The pipeline (normalize → match → store → alert) must work with uploaded snapshots so product matching, history, and alerts can ship without waiting on BD/legal.
3. **Adapter readiness** — Blinkit and Instamart adapters should implement the `FetchStrategy` plug-in surface now: `manual_upload` wired for MVP; `partner_api` stubbed behind config (`enabled: false`) so flipping strategy later is config + credentials + go-live checklist, not a rewrite.
4. **Risk containment** — Consumer app/website scraping that bypasses bot protections, CAPTCHA, or device attestation is explicitly disallowed (see legal posture).

## Per-competitor posture

### Blinkit

| Item | MVP |
|------|-----|
| Strategy | `manual_upload` |
| Pilot | One city; priority SKU subset (aligned with catalog sync) |
| Location | City (and warehouse/store if known) must be columns on the upload; do not invent lat/long pinning until Amzed confirms how assortment resolves |
| Provenance | Each row / file batch records `strategy=manual_upload`, `upload_id`, `uploaded_at`, uploader identity |
| Upgrade path | If Amzed lands a Blinkit partner API or licensed feed → set `fetch_strategy=partner_api` or `licensed_feed`, complete [go-live checklist](./legal-posture.md#go-live-checklist-per-competitor), enable for pilot city only |

### Instamart

| Item | MVP |
|------|-----|
| Strategy | `manual_upload` |
| Pilot | Same pilot city as Blinkit when possible (comparable gaps) |
| Location | Same city/store-scope rules as Blinkit; separate rate-limit and strategy config even though MVP is manual |
| Provenance | Same as Blinkit |
| Upgrade path | Identical pattern; do not share Blinkit’s credentials or contract assumptions |

Zepto and further competitors are out of this decision; each needs its own strategy memo + legal gate before enablement.

## Manual upload contract (MVP)

Minimum fields for a usable snapshot (CSV or JSON lines):

| Field | Required | Notes |
|-------|----------|-------|
| `external_listing_id` | Yes | Competitor listing / product id |
| `title` | Yes | |
| `selling_price` | Yes | Numeric; currency INR unless stated |
| `city_id` | Yes | Pilot city key |
| `fetched_at` or `observed_at` | Yes | When the price was true on-competitor |
| `brand`, `size_value`, `size_unit`, `variant` | Strongly preferred | Matching quality |
| `gtin` / `barcode` | Preferred | Exact match layer |
| `mrp`, `in_stock`, `url`, `warehouse_or_store_id` | Optional | |

Invalid or incomplete rows fail closed (reject or quarantine); do not invent prices. Raw upload blobs retained per retention policy for audit.

## Adapter hooks for `partner_api` (build now, enable later)

Without implementing a live client:

- Config keys: `competitors.{blinkit|instamart}.fetch_strategy`, `.partner_api.base_url`, `.partner_api.auth_secret_ref`, `.cities`, `.enabled`.
- `fetch(job)` branches on strategy; `manual_upload` reads from the ingest store; `partner_api` returns a clear “strategy not enabled / missing credentials” error until go-live.
- Normalize + match paths are strategy-agnostic and must run on manual fixtures in CI (no live network dependency).

Do **not** add scraper, CAPTCHA-bypass, or app-private reverse-engineering code under any strategy name.

## What Amzed must confirm before live collection

Blockers for leaving `manual_upload` on either competitor:

1. **Data source** — Named partner API, licensed vendor, or official public surface (with docs/URL and contract id).
2. **Permitted use** — Written confirmation that Amzed may store historical prices, match to own catalog, and alert ops (internal use at minimum).
3. **Location model** — How prices/assortment pin (lat-long, dark store id, city). Pilot city identifiers and whether own prices are store-aligned or city-level.
4. **Cadence & SLA** — Max staleness (e.g. &lt; 6h for priority SKUs) and whether the source supports that refresh rate.
5. **Legal sign-off** — Completed [go-live checklist](./legal-posture.md#go-live-checklist-per-competitor) for that competitor × strategy.
6. **Credentials & egress** — Vault secrets, allowlisted hosts, and ops owner for rotation.

Until all of the above are confirmed per competitor, keep `fetch_strategy=manual_upload` and `competitors.*.partner_api` disabled in production.

## Explicit non-goals

- Production scrapers that bypass ToS, CAPTCHA, device attestation, or anti-bot controls.
- Assuming undocumented mobile/private APIs are “official_public.”
- Enabling Zepto (or others) under this memo.

## Handoff to adapter / ingest work

- Implement `manual_upload` ingest for Blinkit and Instamart first.
- Keep `partner_api` as a disabled config branch + interface hook.
- Gate any non-manual strategy behind feature flag + documented legal approval artifact.
