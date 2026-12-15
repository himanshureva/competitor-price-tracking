import type { FetchJob, RawCompetitorPayload } from "../../types.js";
import { FetchStrategy, FetchStrategyNotConfiguredError } from "../types.js";

/**
 * Stub / hook for partner API fetch after credentials + legal sign-off.
 * Does not perform network I/O.
 */
export class PartnerApiStrategy implements FetchStrategy {
  readonly id = "partner_api" as const;

  async fetch(job: FetchJob): Promise<RawCompetitorPayload> {
    void job;
    throw new FetchStrategyNotConfiguredError(
      this.id,
      job.competitor,
      "partner_api hook: configure credentials and enable after legal/ToS review. " +
        "No live partner calls are implemented in this package.",
    );
  }
}
