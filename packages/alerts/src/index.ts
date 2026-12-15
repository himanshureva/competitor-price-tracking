export {
  computePriceDiff,
  passesConfidence,
  matchesScope,
  evaluateRule,
  evaluateRules,
} from "./evaluate.js";
export {
  loadChannelConfig,
  formatAlertMessage,
  notifySlack,
  notifyEmail,
  dispatchAlert,
  type AlertChannelConfig,
} from "./channels.js";
export type {
  AlertCandidate,
  AlertRuleLike,
  PriceDiff,
  AlertMatch,
  NotifyResult,
} from "./types.js";
