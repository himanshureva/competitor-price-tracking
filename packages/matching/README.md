# `@cpt/matching`

Product matching ladder (§4):

1. GTIN exact
2. Brand + size + variant rules (normalized brand / size units)
3. Fuzzy title within brand/category (ambiguity → review)
4. Manual override helpers (`link` / `unlink` / `lock` / `unlock` / `markNoEquivalent`)

```ts
import { matchListing, linkMatch } from "@cpt/matching";
```

```bash
pnpm --filter @cpt/matching test
pnpm --filter @cpt/matching build
```
