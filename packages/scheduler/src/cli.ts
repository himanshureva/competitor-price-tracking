/**
 * Lightweight worker entry: loads pilot schedule + stub adapters and runs
 * until SIGINT. Swap stubs for `@cpt/adapters` when wiring the monorepo.
 *
 *   cd packages/scheduler && npm start
 */
import {
  createPilotStubAdapters,
  InMemoryMetrics,
  loadPilotSchedule,
  Scheduler,
} from "./index.js";

async function main(): Promise<void> {
  const schedule = loadPilotSchedule();
  const metrics = new InMemoryMetrics();
  const adapters = createPilotStubAdapters();

  const scheduler = new Scheduler({
    schedule,
    adapters,
    metrics,
    observationHandler: {
      onObservation({ raw, contentHash, heartbeat }) {
        console.log(
          JSON.stringify({
            event: heartbeat ? "heartbeat" : "observation",
            competitor: raw.competitor,
            cityId: raw.cityId,
            warehouseOrStoreId: raw.warehouseOrStoreId ?? null,
            jobId: raw.jobId,
            strategy: raw.strategy,
            contentHash,
            fetchedAt: raw.fetchedAt,
          }),
        );
      },
    },
  });

  // Immediate smoke enqueue so `npm start` does something without waiting for cron.
  const n = scheduler.enqueueNow({ cadence: "priority" });
  console.log(
    `Enqueued ${n} pilot jobs for city=${schedule.pilotCityId}; draining…`,
  );
  const tick = await scheduler.tick({ maxJobs: 20 });
  console.log(
    JSON.stringify({
      at: tick.at,
      planned: tick.planned,
      outcomes: tick.processed.map((p) => ({
        competitor: p.competitor,
        outcome: p.outcome,
        latencyMs: p.latencyMs,
      })),
      health: scheduler.health(),
    }),
  );

  if (process.argv.includes("--loop")) {
    console.log("Entering cron loop (Ctrl+C to stop)…");
    process.on("SIGINT", () => scheduler.stop());
    process.on("SIGTERM", () => scheduler.stop());
    await scheduler.run({ tickIntervalMs: 30_000 });
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
