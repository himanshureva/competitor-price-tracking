import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { BlinkitAdapter } from "../src/adapters/blinkit/index.js";
import { loadPilotConfig } from "../src/config.js";
import {
  FetchStrategyNotConfiguredError,
  ManualUploadNotFoundError,
} from "../src/fetch/types.js";
import { PartnerApiStrategy } from "../src/fetch/strategies/partner-api.js";
import { ManualUploadStrategy } from "../src/fetch/strategies/manual-upload.js";
import type { FetchJob } from "../src/types.js";

function sampleJob(
  overrides: Partial<FetchJob> & { params: FetchJob["params"] },
): FetchJob {
  return {
    jobId: "job-1",
    competitor: "blinkit",
    strategy: "manual_upload",
    cityId: "bangalore",
    warehouseOrStoreId: null,
    createdAt: new Date().toISOString(),
    ...overrides,
  };
}

describe("ManualUploadStrategy", () => {
  it("reads JSON from upload dir and returns provenance", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "cpt-upload-"));
    await mkdir(path.join(dir, "blinkit"), { recursive: true });
    const file = path.join(dir, "blinkit", "bangalore.json");
    await writeFile(
      file,
      JSON.stringify({ items: [{ product_id: "1", name: "X", price: 10 }] }),
      "utf8",
    );

    const strategy = new ManualUploadStrategy({ uploadDir: dir });
    const raw = await strategy.fetch(
      sampleJob({ params: { file: "blinkit/bangalore.json" } }),
    );

    expect(raw.strategy).toBe("manual_upload");
    expect(raw.provenance.contentHash).toMatch(/^[a-f0-9]{64}$/);
    expect(raw.body).toMatchObject({
      items: [{ product_id: "1", name: "X", price: 10 }],
    });
  });

  it("supports inlineBody for tests / API ingest", async () => {
    const strategy = new ManualUploadStrategy({ uploadDir: "/tmp" });
    const raw = await strategy.fetch(
      sampleJob({
        params: { inlineBody: [{ product_id: "z", name: "Inline", price: 1 }] },
      }),
    );
    expect(raw.provenance.source).toBe("manual_upload:inline");
    expect(Array.isArray(raw.body)).toBe(true);
  });

  it("throws ManualUploadNotFoundError when file missing", async () => {
    const strategy = new ManualUploadStrategy({ uploadDir: "/tmp/cpt-missing" });
    await expect(
      strategy.fetch(sampleJob({ params: { file: "nope.json" } })),
    ).rejects.toBeInstanceOf(ManualUploadNotFoundError);
  });
});

describe("adapter fetch + normalize via manual_upload", () => {
  it("end-to-end planJobs → fetch(inline) → normalize", async () => {
    const config = loadPilotConfig(
      {},
      {
        pilotCityId: "bangalore",
        defaultStrategy: "manual_upload",
        manualUploadDir: "./uploads",
        enabledCompetitors: ["blinkit"],
      },
    );
    const adapter = new BlinkitAdapter({ config });
    const [job] = adapter.planJobs({ cityId: "bangalore" }, [
      { gtin: "8901262010016" },
    ]);
    expect(job.strategy).toBe("manual_upload");
    expect(job.params.file).toBe("blinkit/bangalore.json");

    const raw = await adapter.fetch({
      ...job,
      params: {
        inlineBody: {
          items: [
            {
              product_id: "blk-e2e",
              name: "Test Milk 500 ml",
              brand: "Amul",
              pack_size: "500 ml",
              price: 25,
              mrp: 28,
              in_stock: true,
            },
          ],
        },
      },
    });
    const listings = adapter.normalize(raw);
    expect(listings).toHaveLength(1);
    expect(listings[0]?.externalListingId).toBe("blk-e2e");
    expect(listings[0]?.sizeValue).toBe(500);
    expect(listings[0]?.sizeUnit).toBe("ml");
  });
});

describe("stub strategies", () => {
  it("partner_api refuses live calls", async () => {
    const strategy = new PartnerApiStrategy();
    await expect(
      strategy.fetch(
        sampleJob({ strategy: "partner_api", params: {} }),
      ),
    ).rejects.toBeInstanceOf(FetchStrategyNotConfiguredError);
  });
});
