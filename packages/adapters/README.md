# `@cpt/adapters`

Competitor ingest adapters for Blinkit and Instamart: `planJobs` → `fetch` → `normalize` to `CanonicalListing`, with pluggable fetch strategies.

Prefer partner, licensed, or officially permitted fetch strategies, or manual upload. Do not add bypass scrapers.

## Scope

- **In:** `CompetitorAdapter` contract, registry, size/brand helpers, `manual_upload` strategy, stubs for `partner_api` / `licensed_feed` / `official_public`.
- **Out:** Matching, storage, scheduling, and any production scrapers that bypass CAPTCHA/ToS. No live unprotected scraping in CI.

## Pilot config (env)

| Variable | Default | Purpose |
|----------|---------|---------|
| `CPT_PILOT_CITY_ID` | `bangalore` | Pilot city |
| `CPT_PILOT_WAREHOUSE_ID` | — | Optional dark-store pin |
| `CPT_DEFAULT_FETCH_STRATEGY` | `manual_upload` | Default strategy |
| `CPT_MANUAL_UPLOAD_DIR` | `./uploads` | Manual JSON/CSV drop root |
| `CPT_ENABLED_COMPETITORS` | `blinkit,instamart` | Enabled adapter ids |
| `CPT_STRATEGY_BLINKIT` | (default) | Per-competitor override |
| `CPT_STRATEGY_INSTAMART` | (default) | Per-competitor override |

Manual uploads resolve to `{uploadDir}/{competitor}/{cityId}.json` unless `job.params.file` / `inlineBody` is set.

## Usage

```ts
import { createDefaultRegistry } from "@cpt/adapters";

const registry = createDefaultRegistry();
const blinkit = registry.get("blinkit");
const [job] = blinkit.planJobs({ cityId: "bangalore" }, []);
const raw = await blinkit.fetch(job);
const listings = blinkit.normalize(raw);
```

## Develop

```bash
# from repo root (pnpm workspace)
pnpm --filter @cpt/adapters test
pnpm --filter @cpt/adapters build

# or from this package
pnpm install
pnpm test
pnpm build
```

Golden fixtures live under `fixtures/{blinkit,instamart}/`.
