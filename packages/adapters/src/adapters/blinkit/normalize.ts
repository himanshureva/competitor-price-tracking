import { parseSize } from "../../helpers/size.js";
import type {
  CanonicalListing,
  RawCompetitorPayload,
  SizeUnit,
} from "../../types.js";

/**
 * Expected manual-upload / partner shape for Blinkit snapshots.
 * Fields are intentionally loose — real partner feeds vary.
 */
export interface BlinkitRawItem {
  product_id?: string | number;
  id?: string | number;
  listing_id?: string | number;
  name?: string;
  title?: string;
  brand?: string;
  unit?: string;
  quantity?: string | number;
  variant?: string;
  pack_size?: string;
  gtin?: string;
  barcode?: string;
  ean?: string;
  mrp?: number | string;
  price?: number | string;
  selling_price?: number | string;
  currency?: string;
  in_stock?: boolean;
  inventory?: number;
  available?: boolean;
  url?: string;
  deep_link?: string;
  store_id?: string;
}

export interface BlinkitRawEnvelope {
  city_id?: string;
  store_id?: string;
  items?: BlinkitRawItem[];
  products?: BlinkitRawItem[];
}

function asItems(body: unknown): {
  items: BlinkitRawItem[];
  cityId?: string;
  storeId?: string;
} {
  if (Array.isArray(body)) {
    return { items: body as BlinkitRawItem[] };
  }
  if (body && typeof body === "object") {
    const env = body as BlinkitRawEnvelope;
    const items = env.items ?? env.products ?? [];
    return {
      items,
      cityId: env.city_id,
      storeId: env.store_id,
    };
  }
  return { items: [] };
}

function money(v: number | string | undefined): number | null {
  if (v == null || v === "") return null;
  const n = typeof v === "number" ? v : Number(String(v).replace(/[^\d.-]/g, ""));
  return Number.isFinite(n) ? n : null;
}

function strId(v: string | number | undefined): string | null {
  if (v == null || v === "") return null;
  return String(v);
}

export function normalizeBlinkit(raw: RawCompetitorPayload): CanonicalListing[] {
  const { items, cityId: bodyCity, storeId: bodyStore } = asItems(raw.body);
  const cityId = bodyCity || raw.cityId;
  const warehouseOrStoreId =
    bodyStore ?? raw.warehouseOrStoreId ?? null;
  const rawRef =
    raw.provenance.contentHash ??
    raw.provenance.source ??
    `blinkit:${raw.jobId}`;

  return items
    .map((item): CanonicalListing | null => {
      const externalListingId =
        strId(item.product_id) ??
        strId(item.listing_id) ??
        strId(item.id);
      if (!externalListingId) return null;

      const title = (item.name || item.title || "").trim();
      if (!title) return null;

      const sizeSource =
        item.pack_size ||
        (item.quantity != null ? String(item.quantity) : null) ||
        item.unit ||
        title;
      const parsed = parseSize(sizeSource);
      let sizeValue = parsed.sizeValue;
      let sizeUnit: SizeUnit | null = parsed.sizeUnit;
      // If quantity was numeric and unit is a separate field
      if (
        sizeValue == null &&
        typeof item.quantity === "number" &&
        item.unit
      ) {
        const u = parseSize(`1 ${item.unit}`);
        sizeValue = item.quantity;
        sizeUnit = u.sizeUnit;
      }

      const gtin = item.gtin || item.ean || item.barcode || null;
      const inStock =
        item.in_stock ??
        item.available ??
        (typeof item.inventory === "number" ? item.inventory > 0 : null);

      return {
        competitor: "blinkit",
        externalListingId,
        url: item.url || item.deep_link || null,
        title,
        brand: item.brand?.trim() || null,
        sizeValue,
        sizeUnit,
        variant: item.variant?.trim() || parsed.remainder || null,
        gtin,
        barcode: item.barcode || gtin,
        mrp: money(item.mrp),
        sellingPrice: money(item.selling_price ?? item.price),
        currency: item.currency || "INR",
        inStock,
        cityId,
        warehouseOrStoreId,
        fetchedAt: raw.fetchedAt,
        rawRef,
      };
    })
    .filter((x): x is CanonicalListing => x != null);
}
