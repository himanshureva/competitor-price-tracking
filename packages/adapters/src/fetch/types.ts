import type { FetchJob, FetchStrategyId, RawCompetitorPayload } from "../types.js";

/**
 * Pluggable fetch strategy (plan §3).
 * Implementations must not bypass CAPTCHA / anti-bot / ToS.
 */
export interface FetchStrategy {
  readonly id: FetchStrategyId;
  fetch(job: FetchJob): Promise<RawCompetitorPayload>;
}

export class FetchStrategyNotConfiguredError extends Error {
  constructor(
    public readonly strategy: FetchStrategyId,
    public readonly competitor: string,
    message?: string,
  ) {
    super(
      message ??
        `Fetch strategy "${strategy}" is not configured for competitor "${competitor}". ` +
          "Use partner/licensed/official feeds after legal sign-off, or manual_upload for MVP.",
    );
    this.name = "FetchStrategyNotConfiguredError";
  }
}

export class ManualUploadNotFoundError extends Error {
  constructor(public readonly path: string) {
    super(`Manual upload file not found: ${path}`);
    this.name = "ManualUploadNotFoundError";
  }
}
