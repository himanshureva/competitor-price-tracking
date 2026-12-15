import type { FetchJob, RawCompetitorPayload } from "../../types.js";
import { FetchStrategy, FetchStrategyNotConfiguredError } from "../types.js";

/**
 * Stub / hook for documented public / officially permitted endpoints only.
 * Explicitly does not scrape app-private surfaces or bypass protections.
 */
export class OfficialPublicStrategy implements FetchStrategy {
  readonly id = "official_public" as const;

  async fetch(job: FetchJob): Promise<RawCompetitorPayload> {
    void job;
    throw new FetchStrategyNotConfiguredError(
      this.id,
      job.competitor,
      "official_public hook: only documented permitted endpoints may be enabled after review. " +
        "This package ships no unprotected scraping or CAPTCHA/ToS bypass.",
    );
  }
}
