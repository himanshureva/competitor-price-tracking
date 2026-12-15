export { createPool, getPool, closePool, type DbPool, type DbClient } from "./client.js";
export {
  migrate,
  listMigrationFiles,
  appliedVersions,
  migrationsDir,
  ensureMigrationsTable,
  checksum,
} from "./migrate.js";
export * from "./types.js";
export {
  upsertPriceObservation,
  getProductCurrentPrices,
  getProductPriceHistory,
  listPriceGaps,
} from "./queries/prices.js";
export {
  upsertProduct,
  upsertOwnPrice,
  getProduct,
} from "./queries/products.js";
export {
  createAlertRule,
  listAlertRules,
  getAlertRule,
  updateAlertRule,
  deleteAlertRule,
  type CreateAlertRuleInput,
  type UpdateAlertRuleInput,
} from "./queries/alert-rules.js";
