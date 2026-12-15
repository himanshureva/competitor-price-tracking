import { BlinkitAdapter } from "./adapters/blinkit/index.js";
import { InstamartAdapter } from "./adapters/instamart/index.js";
import { loadPilotConfig } from "./config.js";
import type { CompetitorAdapter, CompetitorId, PilotConfig } from "./types.js";
import type { AdapterDeps } from "./adapters/base.js";

export type AdapterFactory = (deps: AdapterDeps) => CompetitorAdapter;

const DEFAULT_FACTORIES: Record<string, AdapterFactory> = {
  blinkit: (deps) => new BlinkitAdapter(deps),
  instamart: (deps) => new InstamartAdapter(deps),
};

/**
 * Registry of competitor adapters. Core pipeline looks up by id only.
 */
export class AdapterRegistry {
  private readonly adapters = new Map<CompetitorId, CompetitorAdapter>();
  private readonly factories = new Map<string, AdapterFactory>(
    Object.entries(DEFAULT_FACTORIES),
  );

  constructor(private readonly config: PilotConfig) {}

  registerFactory(id: CompetitorId, factory: AdapterFactory): void {
    this.factories.set(id, factory);
  }

  /** Lazily construct and cache adapters for enabled competitors. */
  get(id: CompetitorId): CompetitorAdapter {
    const existing = this.adapters.get(id);
    if (existing) return existing;

    const factory = this.factories.get(id);
    if (!factory) {
      throw new Error(`No adapter registered for competitor "${id}"`);
    }
    if (
      this.config.enabledCompetitors.length > 0 &&
      !this.config.enabledCompetitors.includes(id)
    ) {
      throw new Error(
        `Competitor "${id}" is not in CPT_ENABLED_COMPETITORS / enabledCompetitors`,
      );
    }

    const adapter = factory({ config: this.config });
    this.adapters.set(id, adapter);
    return adapter;
  }

  listEnabled(): CompetitorAdapter[] {
    return this.config.enabledCompetitors.map((id) => this.get(id));
  }

  has(id: CompetitorId): boolean {
    return this.factories.has(id);
  }

  knownIds(): CompetitorId[] {
    return [...this.factories.keys()];
  }
}

/** Build a registry from env (or overrides). */
export function createDefaultRegistry(
  overrides: Partial<PilotConfig> = {},
  env: NodeJS.ProcessEnv = process.env,
): AdapterRegistry {
  const config = loadPilotConfig(env, overrides);
  return new AdapterRegistry(config);
}
