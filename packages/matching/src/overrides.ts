import type {
  MatchBinding,
  MatchOverrideEvent,
  OverrideInput,
  OverrideResult,
} from "./types.js";

function listingKeyOf(competitor: string, externalListingId: string, cityId?: string | null): string {
  const city = cityId ?? "*";
  return `${competitor}::${externalListingId}::${city}`;
}

/**
 * Stable key for a competitor listing binding (city-scoped when provided).
 * Other packages should use this when calling override helpers.
 */
export function makeListingKey(
  competitor: string,
  externalListingId: string,
  cityId?: string | null,
): string {
  return listingKeyOf(competitor, externalListingId, cityId);
}

function nowIso(at?: Date): string {
  return (at ?? new Date()).toISOString();
}

function emptyBinding(listingKey: string, at: string): MatchBinding {
  return {
    listingKey,
    productId: null,
    matchConfidence: null,
    matchMethod: null,
    matchLocked: false,
    noEquivalent: false,
    updatedAt: at,
    updatedBy: null,
  };
}

/**
 * Apply a manual override (link / unlink / lock / unlock / mark_no_equivalent).
 * Pure function: returns the next binding + audit event for storage to persist.
 *
 * Locked bindings reject unlink/relink unless unlock is called first (or lock:false on link).
 */
export function applyOverride(
  current: MatchBinding | null,
  input: OverrideInput,
): OverrideResult {
  const at = nowIso(input.at);
  const previous = current;
  const base = current ?? emptyBinding(input.listingKey, at);
  const actor = input.actor ?? null;

  switch (input.action) {
    case "link": {
      if (!input.productId) {
        throw new Error("link requires productId");
      }
      if (base.matchLocked && base.productId && base.productId !== input.productId) {
        throw new Error("match is locked; unlock before linking to a different product");
      }
      const lock = input.lock ?? true;
      const binding: MatchBinding = {
        listingKey: input.listingKey,
        productId: input.productId,
        matchConfidence: 1,
        matchMethod: "manual",
        matchLocked: lock,
        noEquivalent: false,
        updatedAt: at,
        updatedBy: actor,
      };
      return {
        binding,
        previous,
        event: eventFrom(input, binding, at, actor),
      };
    }

    case "unlink": {
      if (base.matchLocked) {
        throw new Error("match is locked; unlock before unlinking");
      }
      const binding: MatchBinding = {
        listingKey: input.listingKey,
        productId: null,
        matchConfidence: null,
        matchMethod: null,
        matchLocked: false,
        noEquivalent: false,
        updatedAt: at,
        updatedBy: actor,
      };
      return {
        binding,
        previous,
        event: eventFrom(input, binding, at, actor),
      };
    }

    case "lock": {
      if (!base.productId) {
        throw new Error("cannot lock an unmatched listing; link first");
      }
      const binding: MatchBinding = {
        ...base,
        matchLocked: true,
        updatedAt: at,
        updatedBy: actor,
      };
      return {
        binding,
        previous,
        event: eventFrom(input, binding, at, actor),
      };
    }

    case "unlock": {
      const binding: MatchBinding = {
        ...base,
        matchLocked: false,
        updatedAt: at,
        updatedBy: actor,
      };
      return {
        binding,
        previous,
        event: eventFrom(input, binding, at, actor),
      };
    }

    case "mark_no_equivalent": {
      if (base.matchLocked && base.productId) {
        throw new Error("match is locked; unlock before marking no equivalent");
      }
      const binding: MatchBinding = {
        listingKey: input.listingKey,
        productId: null,
        matchConfidence: 1,
        matchMethod: "manual",
        matchLocked: true,
        noEquivalent: true,
        updatedAt: at,
        updatedBy: actor,
      };
      return {
        binding,
        previous,
        event: eventFrom(input, binding, at, actor),
      };
    }

    default: {
      const _exhaustive: never = input.action;
      throw new Error(`unknown override action: ${_exhaustive}`);
    }
  }
}

function eventFrom(
  input: OverrideInput,
  binding: MatchBinding,
  at: string,
  actor: string | null,
): MatchOverrideEvent {
  return {
    listingKey: input.listingKey,
    action: input.action,
    productId: binding.productId,
    actor,
    at,
    matchLocked: binding.matchLocked,
  };
}

type OverrideOpts = { actor?: string | null; lock?: boolean; at?: Date };

function withOpts(
  base: Omit<OverrideInput, "actor" | "lock" | "at" | "productId"> & {
    productId?: string | null;
  },
  opts: OverrideOpts = {},
): OverrideInput {
  const input: OverrideInput = { ...base };
  if (opts.actor !== undefined) input.actor = opts.actor;
  if (opts.lock !== undefined) input.lock = opts.lock;
  if (opts.at !== undefined) input.at = opts.at;
  return input;
}

/** Convenience wrappers other packages can call */

export function linkMatch(
  current: MatchBinding | null,
  listingKey: string,
  productId: string,
  opts: OverrideOpts = {},
): OverrideResult {
  return applyOverride(
    current,
    withOpts({ listingKey, action: "link", productId }, opts),
  );
}

export function unlinkMatch(
  current: MatchBinding | null,
  listingKey: string,
  opts: OverrideOpts = {},
): OverrideResult {
  return applyOverride(
    current,
    withOpts({ listingKey, action: "unlink" }, opts),
  );
}

export function lockMatch(
  current: MatchBinding | null,
  listingKey: string,
  opts: OverrideOpts = {},
): OverrideResult {
  return applyOverride(current, withOpts({ listingKey, action: "lock" }, opts));
}

export function unlockMatch(
  current: MatchBinding | null,
  listingKey: string,
  opts: OverrideOpts = {},
): OverrideResult {
  return applyOverride(
    current,
    withOpts({ listingKey, action: "unlock" }, opts),
  );
}

export function markNoEquivalent(
  current: MatchBinding | null,
  listingKey: string,
  opts: OverrideOpts = {},
): OverrideResult {
  return applyOverride(
    current,
    withOpts({ listingKey, action: "mark_no_equivalent" }, opts),
  );
}

/**
 * Whether the ladder may overwrite this binding (unlocked, not manually locked).
 */
export function canAutoRematch(binding: MatchBinding | null | undefined): boolean {
  if (!binding) return true;
  if (binding.matchLocked) return false;
  if (binding.noEquivalent) return false;
  return true;
}
