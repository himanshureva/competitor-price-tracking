# Legal / ToS posture — competitor price collection

**Status:** Binding gate for MVP and any later live fetch  
**Related:** [fetch-strategy.md](./fetch-strategy.md)

## Principle

Collection must be **compliance-first**. Prefer contractual or licensed sources. Architecture remains valid with **manual CSV/JSON upload** if automated collection is unavailable or blocked.

**Hard rule:** Do not ship or enable scrapers, bots, or tooling that bypass bot protections, CAPTCHAs, device attestation, or other technical access controls—regardless of competitor, environment (including “localhost” / lab framing), or urgency.

## Risk framing

| Approach | Risk | MVP stance |
|----------|------|------------|
| Partner API under contract | Low (if use case covered) | Preferred when available; disabled until contract confirmed |
| Licensed market-data feed | Low–medium (license scope) | Preferred alternative; verify SKU/price/history rights |
| Official documented public endpoints | Medium (ToS + robots) | Allowed only after written legal review of terms |
| Manual upload of ops-sourced snapshots | Low (process/control) | **Default MVP** |
| Automated scraping / anti-bot bypass | High | **Forbidden** |

Scraping consumer apps or websites may violate Terms of Service and applicable law. Treat as high risk; do not normalize it as a temporary engineering shortcut.

## Gate before any live non-manual strategy

For each competitor × strategy (`partner_api`, `licensed_feed`, `official_public`):

1. Named source and written permission or license on file.
2. Legal/compliance review recorded (owner, date, conclusion).
3. Technical config: strategy set explicitly; secrets in vault; egress allowlist.
4. Feature flag off until checklist below is complete; pilot city only on first enablement.
5. Observability: treat 403/429 and “access denied” classes as compliance-sensitive signals (circuit-break, do not retry-hammer).

`manual_upload` may proceed for MVP development and ops pilots without a partner contract, subject to internal data-handling rules (access control on raw uploads, retention).

## Go-live checklist (per competitor)

Copy one row per competitor when promoting beyond `manual_upload`. All items must be **Yes** (or N/A with rationale) before production enablement.

| # | Check | Blinkit | Instamart |
|---|--------|---------|-----------|
| 1 | Strategy chosen (`partner_api` / `licensed_feed` / `official_public`) and documented in [fetch-strategy.md](./fetch-strategy.md) | ☐ | ☐ |
| 2 | Contract, license, or official terms on file; Amzed permitted to store prices and use for internal competitive ops / alerts | ☐ | ☐ |
| 3 | Legal/compliance sign-off (name + date) attached or linked | ☐ | ☐ |
| 4 | No bypass scraper, CAPTCHA solver, or anti-bot evasion in the adapter or job path | ☐ | ☐ |
| 5 | Credentials in vault; rotation owner named; no secrets in repo | ☐ | ☐ |
| 6 | Egress allowlist limited to approved hosts | ☐ | ☐ |
| 7 | Rate limits, backoff, and circuit-breaker configured; 403/429 alert to eng + compliance contact | ☐ | ☐ |
| 8 | Pilot city (and store scope if required) confirmed with Amzed | ☐ | ☐ |
| 9 | Retention for raw payloads and observations agreed | ☐ | ☐ |
| 10 | Feature flag / config: strategy enabled **only** for approved competitor × city | ☐ | ☐ |
| 11 | Runbook: disable strategy immediately if ToS dispute or unusual block responses | ☐ | ☐ |
| 12 | Adapter tests use fixtures only; CI does not hit live competitor surfaces | ☐ | ☐ |

**MVP today:** All non-manual rows remain unchecked. Production fetch strategy for Blinkit and Instamart stays `manual_upload` until this checklist is completed for a named compliant source.

## Roles

| Role | Responsibility |
|------|----------------|
| Amzed (BD / partnerships) | Confirm partner or licensed source; share contract constraints |
| Legal / compliance | Sign off permitted use and strategy |
| Eng (adapters / platform) | Implement only approved strategies; keep hooks for `partner_api`; refuse bypass paths |
| Ops | Manual upload quality, city scope, alert triage |

## Escalation

If the only apparent way to obtain prices is an unprotected scrape or anti-bot bypass: **stop**, keep `manual_upload`, and escalate to Amzed + legal. Do not open a “temporary” scraper PR.

## Document control

- Update this memo when a competitor’s strategy changes or legal sign-off lands.
- Fetch strategy defaults and Amzed confirmation list live in [fetch-strategy.md](./fetch-strategy.md).
