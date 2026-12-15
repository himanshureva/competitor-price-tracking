import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { FetchJob, RawCompetitorPayload } from "../../types.js";
import {
  FetchStrategy,
  ManualUploadNotFoundError,
} from "../types.js";

export interface ManualUploadOptions {
  /** Root directory for competitor uploads. */
  uploadDir: string;
}

/**
 * Fully working MVP strategy: read a JSON (or JSON-lines) drop from disk.
 *
 * Job params:
 * - `file` or `relativePath`: path under uploadDir (or absolute)
 * - `inlineBody`: optional in-memory payload (tests / API ingest)
 */
export class ManualUploadStrategy implements FetchStrategy {
  readonly id = "manual_upload" as const;

  constructor(private readonly options: ManualUploadOptions) {}

  async fetch(job: FetchJob): Promise<RawCompetitorPayload> {
    const fetchedAt = new Date().toISOString();

    if (job.params.inlineBody !== undefined) {
      const body = job.params.inlineBody;
      const serialized = JSON.stringify(body);
      return {
        competitor: job.competitor,
        strategy: this.id,
        jobId: job.jobId,
        cityId: job.cityId,
        warehouseOrStoreId: job.warehouseOrStoreId ?? null,
        fetchedAt,
        body,
        provenance: {
          source: "manual_upload:inline",
          contentHash: sha256(serialized),
          notes: "Inline body supplied on FetchJob.params",
        },
      };
    }

    const relative =
      (job.params.file as string | undefined) ??
      (job.params.relativePath as string | undefined);

    if (!relative) {
      throw new Error(
        "manual_upload requires job.params.file (or relativePath) or inlineBody",
      );
    }

    const filePath = path.isAbsolute(relative)
      ? relative
      : path.join(this.options.uploadDir, relative);

    let rawText: string;
    try {
      rawText = await readFile(filePath, "utf8");
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      if (code === "ENOENT") throw new ManualUploadNotFoundError(filePath);
      throw err;
    }

    const body = parseUploadBody(rawText, filePath);

    return {
      competitor: job.competitor,
      strategy: this.id,
      jobId: job.jobId,
      cityId: job.cityId,
      warehouseOrStoreId: job.warehouseOrStoreId ?? null,
      fetchedAt,
      body,
      provenance: {
        source: `manual_upload:${filePath}`,
        contentHash: sha256(rawText),
      },
    };
  }
}

function parseUploadBody(rawText: string, filePath: string): unknown {
  const trimmed = rawText.trim();
  if (!trimmed) return [];

  if (filePath.toLowerCase().endsWith(".csv")) {
    return { format: "csv", text: rawText };
  }

  // JSON Lines: treat as array of objects when every non-empty line is JSON object
  if (trimmed.includes("\n") && !trimmed.startsWith("[") && !trimmed.startsWith("{")) {
    const lines = trimmed.split(/\r?\n/).filter((l) => l.trim());
    try {
      return lines.map((line) => JSON.parse(line));
    } catch {
      // fall through to single JSON parse
    }
  }

  return JSON.parse(trimmed) as unknown;
}

function sha256(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}
