import type { FetchJob, RawCompetitorPayload } from "../../types.js";
import { FetchStrategy, FetchStrategyNotConfiguredError } from "../types.js";

/**
 * Stub / hook for licensed third-party market data feeds.
 * Does not perform network I/O.
 */
export class LicensedFeedStrategy implements FetchStrategy {
  readonly id = "licensed_feed" as const;

  async fetch(job: FetchJob): Promise<RawCompetitorPayload> {
    void job;
    throw new FetchStrategyNotConfiguredError(
      this.id,
      job.competitor,
      "licensed_feed hook: wire vendor feed client after contract + legal sign-off. " +
        "No live licensed pulls are implemented in this package.",
    );
  }
}
