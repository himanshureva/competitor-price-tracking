<<<<<<< HEAD
# Ops dashboard (placeholder)

Coverage, price gaps, match review, and alert UI.

Owned by sibling workers (`ops-dashboard`).
=======
# Amzed Reva · Ops Dashboard

Internal ops UI for competitor price tracking (Blinkit / Instamart pilot).

## Views

1. **Coverage & health** — match rates, job success, last fetch age
2. **Price gaps** — filterable under/over pricing table
3. **Product detail** — side-by-side prices + 30-day history chart
4. **Match review** — accept / reject / no-equivalent queue
5. **Alerts** — fired alerts, mute 24h, rule preview

## Run

```bash
cd apps/ops-dashboard
npm install
npm run dev
```

Default mode uses an in-memory **mock API** (fixtures). No backend required.

## API client

- `src/api/client.ts` — shared `ApiClient` interface + factory
- `src/api/mockClient.ts` — fixture-backed implementation (default)
- `src/api/httpClient.ts` — real `fetch` client for `/v1/...` routes

Switch to HTTP when the serve layer is ready:

```bash
VITE_API_MODE=http VITE_API_BASE_URL=http://localhost:8080/v1 npm run dev
```

Endpoints mirror plan §8 (`/products/{id}/prices`, `/gaps`, `/matches/queue`, etc.).

## Scripts

| Command        | Purpose              |
|----------------|----------------------|
| `npm run dev`  | Vite dev server      |
| `npm run build`| Typecheck + production build |
| `npm run preview` | Preview production build |
| `npm run lint` | oxlint                |
>>>>>>> d0fa6b0 (Add ops dashboard for coverage, gaps, matches, and alerts)
