# eazly · Ops Dashboard

Internal ops UI for competitor price tracking (Blinkit / Instamart pilot).

## Views

1. **Coverage & health** — match rates, job success, last fetch age
2. **Price gaps** — filterable under/over pricing table
3. **Product detail** — side-by-side prices + 30-day history chart
4. **Match review** — accept / reject / no-equivalent queue
5. **Alerts** — fired alerts, mute 24h, rule preview

## Run

From the monorepo root (preferred):

```bash
pnpm install
pnpm --filter @cpt/ops-dashboard dev
# or: pnpm dev:ops
```

Or from this package:

```bash
cd apps/ops-dashboard
pnpm install
pnpm dev
```

Default mode uses an in-memory **mock API** (fixtures). No backend required.

## API client

- `src/api/client.ts` — shared `ApiClient` interface + factory
- `src/api/mockClient.ts` — fixture-backed implementation (default)
- `src/api/httpClient.ts` — real `fetch` client for `/v1/...` routes

Switch to HTTP when the serve layer is ready:

```bash
VITE_API_MODE=http VITE_API_BASE_URL=http://localhost:8080/v1 pnpm dev
```

Endpoints mirror plan §8 (`/products/{id}/prices`, `/gaps`, `/matches/queue`, etc.).

## Scripts

| Command           | Purpose                         |
|-------------------|---------------------------------|
| `pnpm dev`        | Vite dev server                 |
| `pnpm build`      | Typecheck + production build    |
| `pnpm typecheck`  | Typecheck only                  |
| `pnpm preview`    | Preview production build        |
| `pnpm lint`       | oxlint                          |
