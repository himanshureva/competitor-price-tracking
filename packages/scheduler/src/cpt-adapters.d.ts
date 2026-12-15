/**
 * Ambient module so TypeScript accepts optional peer `@cpt/adapters`
 * when typechecking this package in isolation.
 */
declare module "@cpt/adapters" {
  export type CompetitorId = string;
  export type FetchStrategyId = string;
  export interface CompetitorAdapter {
    readonly id: CompetitorId;
  }
  const _default: unknown;
  export default _default;
}
