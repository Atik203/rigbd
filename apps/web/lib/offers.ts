export interface OfferInfo {
  onSale: boolean;
  /** Regular price before discount, only when a live deal exists. */
  compareAt: number | null;
  price: number;
  discountPct: number;
  savings: number;
  endsAt: string | null;
}

/**
 * Compute live offer state from price + compare-at price + optional expiry.
 * The API already nulls expired compare-at prices, but the UI stays defensive.
 */
export function getOffer(
  price: string | number,
  compareAt?: string | number | null,
  endsAt?: string | null,
  now: number = Date.now(),
): OfferInfo {
  const p = Number(price);
  const c = compareAt === null || compareAt === undefined || compareAt === "" ? NaN : Number(compareAt);
  const endMs = endsAt ? Date.parse(endsAt) : null;
  const live = Number.isFinite(p) && Number.isFinite(c) && c > p && (endMs === null || Number.isNaN(endMs) || endMs > now);
  if (!live) {
    return { onSale: false, compareAt: null, price: p, discountPct: 0, savings: 0, endsAt: null };
  }
  return {
    onSale: true,
    compareAt: c,
    price: p,
    discountPct: Math.round(((c - p) / c) * 100),
    savings: Math.round(c - p),
    endsAt: endsAt ?? null,
  };
}

const DHAKA = "Asia/Dhaka";

/** e.g. "25 Dec" in Bangladesh time (deterministic, no hydration drift). */
export function formatDhakaDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: DHAKA }).format(d);
}

/** e.g. "25 Dec 2026, 11:59 pm" in Bangladesh time. */
export function formatDhakaDateTime(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: DHAKA,
  }).format(d);
}

/** Convert an ISO string to the value format used by <input type="datetime-local"> in Dhaka. */
export function toDhakaLocalInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: DHAKA,
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}

/** Interpret a datetime-local value as Asia/Dhaka (UTC+6, no DST) and return ISO. */
export function dhakaInputToIso(value: string): string | null {
  if (!value) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value);
  if (!m) return null;
  const [, y, mo, d, h, mi] = m;
  const utc = Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(h) - 6, Number(mi));
  return new Date(utc).toISOString();
}
