# `@cpt/scheduler`

Scheduling hardening for competitor price fetch jobs (architecture plan §6).

Part of the eazly competitor price-tracking monorepo (`pnpm` workspace member).

## What it does

| Concern | Implementation |
|---------|----------------|
| Cron / queue per competitor × city | Pilot config + fair in-memory queue |
| Rate limits | Per-competitor token bucket + min delay |
| Jitter / concurrency | Start jitter + hard concurrency caps |
| Retries | Exponential backoff on **429 / 403** |
| Circuit breaker | Open after N failures; cooldown → half-open |
| City / warehouse pinning | Jobs carry `cityId` + `warehouseOrStoreId`; payload mismatch fails |
| Observability | Success/fail, latency, last-fetch age hooks |
| Idempotency | Stable scope key + content hash; optional heartbeat |
| Adapter integration | `CompetitorAdapter` from `@cpt/adapters` (optional peer); local stubs for isolated tests |

**Non-goal:** No bypass scrapers. The worker only calls `adapter.planJobs` / `adapter.fetch`. Fetch strategy (manual upload / partner API / …) lives in `@cpt/adapters`.

## Quick start

From repo root:

```bash
pnpm install
pnpm --filter @cpt/scheduler test
pnpm --filter @cpt/scheduler build
pnpm --filter @cpt/scheduler start
```

Or from this package:

```bash
cd packages/scheduler
pnpm test && pnpm build && pnpm start
```

## Pilot config

See [`config/pilot.schedule.json`](./config/pilot.schedule.json): Blinkit + Instamart on city `bangalore`, staggered crons (Asia/Kolkata), separate rate-limit / breaker knobs.

## Wire real adapters

```ts
import { createDefaultRegistry, loadPilotConfig } from "@cpt/adapters";
import { Scheduler, loadPilotSchedule } from "@cpt/scheduler";

const adapterConfig = loadPilotConfig();
const registry = createDefaultRegistry(adapterConfig);
const adapters = Object.fromEntries(
  adapterConfig.enabledCompetitors.map((id) => [id, registry.get(id)]),
);

const scheduler = new Scheduler({
  schedule: loadPilotSchedule(),
  adapters,
  observationHandler: {
    async onObservation({ raw, contentHash, heartbeat }) {
      // normalize → match → store (downstream packages)
    },
  },
});

await scheduler.run();
```

Until adapters are wired in the process, use `createPilotStubAdapters()` (fixture data only).
