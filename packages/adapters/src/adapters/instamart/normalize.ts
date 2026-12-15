import { parseSize } from "../../helpers/size.js";
import type {
  CanonicalListing,
  RawCompetitorPayload,
  SizeUnit,
} from "../../types.js";

/**
 * Expected manual-upload / partner shape for Instamart snapshots.
 */
export interface InstamartRawItem {
  sku_id?: string | number;
  product_id?: string | number;
  id?: string | number;
  display_name?: string;
  name?: string;
  brand_name?: string;
  brand?: string;
  size_string?: string;
  uom?: string;
  weight?: string | number;
  variant_label?: string;
  flavor?: string;
  gtin?: string;
  barcode?: string;
  mrp?: number | string;
  offer_price?: number | string;
  price?: number | string;
  currency?: string;
  is_available?: boolean;
  stock_status?: string;
  product_url?: string;
  store_code?: string;
}

export interface InstamartRawEnvelope {
  city?: string;
  city_id?: string;
  store_code?: string;
  listings?: InstamartRawItem[];
  data?: InstamartRawItem[];
}

function asItems(body: unknown): {
  items: InstamartRawItem[];
  cityId?: string;
  storeId?: string;
} {
  if (Array.isArray(body)) {
    return { items: body as InstamartRawItem[] };
  }
  if (body && typeof body === "object") {
    const env = body as InstamartRawEnvelope;
    const items = env.listings ?? env.data ?? [];
    return {
      items,
      cityId: env.city_id || env.city,
      storeId: env.store_code,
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

function stockOf(item: InstamartRawItem): boolean | null {
  if (typeof item.is_available === "boolean") return item.is_available;
  if (item.stock_status) {
    const s = item.stock_status.toLowerCase();
    if (["in_stock", "available", "instock"].includes(s)) return true;
    if (["out_of_stock", "unavailable", "oos"].includes(s)) return false;
  }
  return null;
}

export function normalizeInstamart(
  raw: RawCompetitorPayload,
): CanonicalListing[] {
  const { items, cityId: bodyCity, storeId: bodyStore } = asItems(raw.body);
  const cityId = bodyCity || raw.cityId;
  const warehouseOrStoreId =
    bodyStore ?? raw.warehouseOrStoreId ?? null;
  const rawRef =
    raw.provenance.contentHash ??
    raw.provenance.source ??
    `instamart:${raw.jobId}`;

  return items
    .map((item): CanonicalListing | null => {
      const externalListingId =
        strId(item.sku_id) ??
        strId(item.product_id) ??
        strId(item.id);
      if (!externalListingId) return null;

      const title = (item.display_name || item.name || "").trim();
      if (!title) return null;

      const sizeSource =
        item.size_string ||
        (item.weight != null ? String(item.weight) : null) ||
        item.uom ||
        title;
      const parsed = parseSize(sizeSource);
      let sizeValue = parsed.sizeValue;
      let sizeUnit: SizeUnit | null = parsed.sizeUnit;
      if (
        sizeValue == null &&
        typeof item.weight === "number" &&
        item.uom
      ) {
        const u = parseSize(`1 ${item.uom}`);
        sizeValue = item.weight;
        sizeUnit = u.sizeUnit;
      }

      const variant =
        item.variant_label?.trim() ||
        item.flavor?.trim() ||
        parsed.remainder ||
        null;

      const gtin = item.gtin || item.barcode || null;

      return {
        competitor: "instamart",
        externalListingId,
        url: item.product_url || null,
        title,
        brand: (item.brand_name || item.brand)?.trim() || null,
        sizeValue,
        sizeUnit,
        variant,
        gtin,
        barcode: item.barcode || gtin,
        mrp: money(item.mrp),
        sellingPrice: money(item.offer_price ?? item.price),
        currency: item.currency || "INR",
        inStock: stockOf(item),
        cityId,
        warehouseOrStoreId,
        fetchedAt: raw.fetchedAt,
        rawRef,
      };
    })
    .filter((x): x is CanonicalListing => x != null);
}
