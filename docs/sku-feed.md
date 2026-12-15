# Amzed SKU feed — proposed schema

Proposal for the internal catalog feed that drives competitor price matching (plan todo `confirm-sku-feed`).  
**Status:** draft defaults — Amzed has not confirmed. Assumptions are marked; §6 lists what must be confirmed before production sync.

This feed populates `products` (and optional city-scoped own prices) so adapters and matching can use GTIN → brand+size+variant → fuzzy layers.

---

## 1. Goals

| Need | Why |
|------|-----|
| Stable `product_id` / `sku` | Join observations, alerts, and manual match overrides |
| GTIN when available | Highest-confidence auto-match |
| Brand, size, variant (normalized) | Rules-based match when GTIN missing |
| City / warehouse scope | Prices and assortment vary by dark store |
| Refresh cadence + freshness | Scheduler knows when catalog is stale |
| Machine-readable batch | Catalog sync pull or push without bespoke parsing |

**Non-goals for this feed:** competitor listing payloads, match results, or alert config.

---

## 2. Delivery (proposed defaults)

| Aspect | Default | Assumption |
|--------|---------|------------|
| Format | JSON Lines (`.jsonl`) primary; CSV secondary for ops drops | A |
| Encoding | UTF-8 | — |
| Transport | HTTPS pull from Amzed (or S3/GCS signed URL); optional push webhook later | A |
| Auth | Service token / IAM (details TBD) | C |
| Cadence | Full snapshot every **6 hours**; optional daily “heartbeat” even if unchanged | A |
| Scope per file | One **city** (and optional warehouse set) per snapshot | A |
| Pilot city | `blr` (Bengaluru) | A |
| Currency | `INR` | — |
| Idempotency | `feed_id` + `generated_at`; upsert products by `product_id` | — |

---

## 3. Envelope (JSON snapshot)

When delivering a full JSON document (not JSONL), wrap rows in an envelope:

```json
{
  "schema_version": "1.0.0",
  "feed_id": "amzed-sku-blr-2026-03-15T06:00:00Z",
  "generated_at": "2026-03-15T06:00:00Z",
  "refresh_cadence": "PT6H",
  "scope": {
    "city_id": "blr",
    "city_name": "Bengaluru",
    "warehouse_ids": ["blr-koramangala-01", "blr-indiranagar-01"],
    "price_grain": "city"
  },
  "currency": "INR",
  "product_count": 20,
  "products": [ /* Product objects */ ]
}
```

| Field | Type | Required | Notes |
|-------|------|----------|-------|
| `schema_version` | string (semver) | yes | Bump major on breaking field changes |
| `feed_id` | string | yes | Unique per snapshot |
| `generated_at` | string (ISO-8601 UTC) | yes | Catalog extract time |
| `refresh_cadence` | string (ISO-8601 duration) | yes | Expected max gap between full refreshes; default `PT6H` |
| `scope.city_id` | string | yes | Stable city code (`blr`, `del`, `mum`, …) |
| `scope.city_name` | string | no | Human label |
| `scope.warehouse_ids` | string[] | no | Dark stores covered; empty = city-wide / unknown |
| `scope.price_grain` | `"city"` \| `"warehouse"` | yes | Whether `own_price` is city-level or per warehouse |
| `currency` | string | yes | ISO 4217; default `INR` |
| `product_count` | integer | yes | Must equal `products.length` |
| `products` | Product[] | yes | See §4 |

**JSONL alternative:** one Product object per line; put envelope fields in a sibling `manifest.json` (same fields except `products` / `product_count`; use `product_count` + path to the `.jsonl`).

**CSV alternative:** flat columns (see §5); scope and cadence live in filename + optional `manifest.json`.

---

## 4. Product record

Maps 1:1 to plan `products` plus fields matching needs for catalog sync and own-price comparison.

### 4.1 Required fields

| Field | Type | Example | Notes |
|-------|------|---------|-------|
| `product_id` | string | `"prd_10001"` | Internal immutable id (PK) |
| `sku` | string | `"AMZ-DARY-001"` | Business SKU code |
| `name` | string | `"Amul Taaza Toned Milk"` | Display / fuzzy title baseline |
| `brand` | string | `"Amul"` | Prefers short trade brand (pre-normalized if possible) |
| `size_value` | number | `500` | Numeric magnitude after parse |
| `size_unit` | string | `"ml"` | Canonical: `g`, `kg`, `ml`, `l`, `pcs` (see §4.4) |
| `is_active` | boolean | `true` | Inactive SKUs skipped by fetch/match jobs |
| `updated_at` | string (ISO-8601 UTC) | `"2026-03-15T05:55:00Z"` | Last change in Amzed master |

### 4.2 Strongly recommended (matching quality)

| Field | Type | Example | Notes |
|-------|------|---------|-------|
| `gtin` | string \| null | `"8901262010047"` | GTIN-13/EAN-13 preferred; digits only; null if unknown |
| `variant` | string \| null | `"toned"` | Flavor, fat %, pack form, diet flags — free text, lowercase preferred |
| `pack_count` | integer \| null | `1` | Units in multipack (`6` for 6×200 ml); null if N/A |
| `category_id` | string \| null | `"dairy-milk"` | Stable category key for fuzzy scoping / blocklists |
| `category_name` | string \| null | `"Dairy / Milk"` | Ops display |

### 4.3 Scope & own price (city / warehouse)

| Field | Type | Example | Notes |
|-------|------|---------|-------|
| `city_id` | string | `"blr"` | Must match envelope `scope.city_id` when present on row |
| `warehouse_id` | string \| null | `"blr-koramangala-01"` | Required if `price_grain` = `warehouse`; else null |
| `own_price` | number \| null | `28.00` | Amzed selling price for this scope; INR major units |
| `own_mrp` | number \| null | `30.00` | MRP if tracked |
| `own_in_stock` | boolean \| null | `true` | Assortment / availability for this scope |
| `own_price_observed_at` | string \| null | `"2026-03-15T05:50:00Z"` | When own price was sampled |

If Amzed only has a city-average own price, set `price_grain` = `city` and leave `warehouse_id` null on all rows.

### 4.4 Size / unit conventions (for matchers)

| Input examples | `size_value` | `size_unit` | `pack_count` |
|----------------|--------------|-------------|--------------|
| `500 ml` | `500` | `ml` | `1` |
| `1 L` | `1000` | `ml` | `1` |
| `1 kg` | `1000` | `g` | `1` |
| `500 g` | `500` | `g` | `1` |
| `6 × 200 ml` | `200` | `ml` | `6` |
| `12 pcs` | `12` | `pcs` | `1` |

Matchers convert `kg`↔`g` and `l`↔`ml` before compare. Prefer always emitting base units `g` / `ml` / `pcs` in the feed so adapters do less guessing.

### 4.5 Optional enrichment

| Field | Type | Notes |
|-------|------|-------|
| `barcode_alt` | string[] | Other barcodes (case UPC, inner pack) |
| `brand_normalized` | string | Already casefolded / suffix-stripped if Amzed has it |
| `image_url` | string | Ops UI only |
| `tags` | string[] | e.g. `["priority-gmv", "pilot"]` |

---

## 5. CSV column mapping

Header row (order flexible; unknown columns ignored with warning):

```text
product_id,sku,gtin,name,brand,size_value,size_unit,pack_count,variant,category_id,category_name,is_active,city_id,warehouse_id,own_price,own_mrp,own_in_stock,own_price_observed_at,updated_at
```

- Booleans: `true` / `false` (lowercase).
- Nulls: empty cell.
- Numbers: `.` decimal separator; no currency symbol.
- Multipack: encode in `pack_count` + per-unit `size_*`, not only in `name`.

---

## 6. Assumptions vs confirmations

### Assumptions (used until Amzed answers)

| ID | Assumption |
|----|------------|
| A | Full catalog snapshot every **6 hours** for pilot city; JSON (+ CSV twin) is acceptable |
| A | Pilot **Bengaluru (`blr`)**; own price grain is **city** until warehouse-level pricing is confirmed |
| A | Size stored as numeric + unit (`g`/`ml`/`pcs`); multipacks use `pack_count` |
| A | `product_id` is stable across refreshes; SKU may be remapped only with notice |
| A | Inactive products remain in feed with `is_active: false` for one refresh cycle (tombstone), then may drop |
| A | GTIN coverage will be incomplete; matching must rely on brand+size+variant for the rest |
| C | Auth and hosting for the feed will be provided by Amzed infra (exact mechanism TBD) |

### Must confirm with Amzed

1. **Fields available today** — Which of §4.1–4.3 exist in the product master? Especially **GTIN coverage %**, brand, size, variant, category.
2. **Push vs pull** — Preferred delivery (pull URL, S3 drop, webhook push)? Who owns the schedule?
3. **Refresh cadence** — Is `PT6H` OK for pilot? Target max staleness for ops (plan open Q: e.g. &lt; 6h)?
4. **City / warehouse** — Single pilot city? Do **own prices** vary by dark store? Should competitor compares be store-aligned or city-average? (`price_grain`)
5. **IDs** — Canonical `product_id` format; is `sku` unique globally or per city?
6. **GTIN quality** — EAN-13 only, or mix of UPC/ISBN? Any known bad/shared barcodes?
7. **Volume** — Active SKU count for pilot (e.g. top 500 GMV vs full catalog)?
8. **Own price source** — Same feed vs separate pricing API join at query time?

Until confirmed, fixtures and catalog sync should treat this schema as the **contract**; map Amzed’s real export into it rather than special-casing matching code.

---

## 7. Validation rules (ingest)

Reject or quarantine a row if:

- Missing any §4.1 required field
- `gtin` present but not 8–14 digits
- `size_value` ≤ 0 or `size_unit` not in `{g,kg,ml,l,pcs}`
- `price_grain` = `warehouse` and `warehouse_id` is null while `own_price` is set
- Duplicate `product_id` within one snapshot
- `city_id` on row ≠ envelope `scope.city_id`

Soft warnings (still ingest):

- `gtin` null
- `variant` null on categories where flavor/fat usually matters (dairy, beverages)
- `own_price` null (match still useful; gap alerts skip until own price present)

---

## 8. Fixtures

Sample pilot-city catalog (~20 SKUs) for matching / adapter tests:

| File | Description |
|------|-------------|
| [`fixtures/sku-feed/sample-products.json`](../fixtures/sku-feed/sample-products.json) | Full envelope + products |
| [`fixtures/sku-feed/sample-products.csv`](../fixtures/sku-feed/sample-products.csv) | Same rows, flat CSV |
| [`fixtures/sku-feed/manifest.json`](../fixtures/sku-feed/manifest.json) | Envelope without product bodies (JSONL-style companion) |

Categories covered: dairy, beverages, snacks, staples, personal care, household — typical Blinkit/Instamart overlap for a Bengaluru pilot.

---

## 9. Downstream usage

| Consumer | Uses |
|----------|------|
| Catalog sync | Upsert `products`; mirror city-scoped own price |
| Adapter `planJobs` | Active SKUs + optional GTIN/search hints |
| Matching v1 | GTIN exact → brand + size + variant → fuzzy |
| Alerts / gaps | Compare `own_price` vs competitor observation for same `city_id` |

Schema version `1.0.0` is the baseline for those packages; breaking changes require a version bump and sync-side migration notes.
