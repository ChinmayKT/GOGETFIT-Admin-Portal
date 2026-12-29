import { parsePhoneNumberFromString } from "libphonenumber-js/min";

/**
 * THE way the portal shows a phone number: "+<country code> <national number
 * in groups>", e.g. "+91 9876 543 210", "+44 7400 123 456", "+1 416 555 0123",
 * "+61 412 345 678". Display only: stored values, search terms and inputs are
 * never changed by it.
 *
 * Country code: always the number's own, read with libphonenumber-js (the
 * library the backend validates numbers with). Nothing is assumed to be Indian.
 *
 * Grouping: the country's own international grouping is kept when every group
 * is at most 4 digits (US/Canada 3-3-4, Australia 3-3-3, Singapore 4-4). A
 * country whose convention has a longer group (India 5-5, UK 4-6) is regrouped
 * left to right in 4s with no group shorter than 3 (10 digits: 4-3-3, 8: 4-4,
 * 11: 4-4-3).
 *
 * Fallbacks, never a guessed country:
 *   - null / empty                        -> "—"
 *   - E.164 digits that do not parse      -> "+" and the digits, as stored
 *   - free text with no country code      -> the text as stored (trimmed)
 */

export const PHONE_EMPTY = "—";

/** Group sizes for [n] national digits: 4s first, no trailing group under 3 (n <= 4 is one group). */
export function phoneGroupSizes(n: number): number[] {
  if (n <= 4) return [n];
  const tail: Record<number, number[]> = { 0: [], 3: [3], 2: [3, 3], 1: [3, 3, 3] };
  const rest = tail[n % 4];
  const restDigits = rest.reduce((a, b) => a + b, 0);
  // 5 digits: too short for a 3-3-3 tail, one group.
  if (restDigits > n) return [n];
  return [...Array<number>((n - restDigits) / 4).fill(4), ...rest];
}

function groupDigits(digits: string, sizes: number[]): string {
  const out: string[] = [];
  let at = 0;
  for (const size of sizes) {
    out.push(digits.slice(at, at + size));
    at += size;
  }
  return out.join(" ");
}

/** "+<code> <groups>" for "+<digits>", or null when it is not a valid number for its country. */
function formatInternationalDigits(digits: string): string | null {
  const parsed = parsePhoneNumberFromString(`+${digits}`);
  if (!parsed || !parsed.isValid()) return null;
  const code = parsed.countryCallingCode;
  const national = parsed.nationalNumber;
  // The country's own grouping, e.g. "+1 416 555 0123" -> ["416", "555", "0123"].
  const conventional = parsed
    .formatInternational()
    .replace(new RegExp(`^\\+${code}\\s*`), "")
    .split(/[^\d]+/)
    .filter(Boolean);
  const keepsConvention = conventional.join("") === national && conventional.every((g) => g.length <= 4);
  const grouped = keepsConvention ? conventional.join(" ") : groupDigits(national, phoneGroupSizes(national.length));
  return `+${code} ${grouped}`;
}

/**
 * A phone number as stored with its country code: "+919876543210",
 * "+44 7400 123456", "0044 7400 123456". Free text without a "+" or "00"
 * prefix has no known country and is shown as stored.
 */
export function formatPhone(value: string | null | undefined): string {
  const text = value?.trim();
  if (!text) return PHONE_EMPTY;
  const digits = text.replace(/\D/g, "");
  const international = text.startsWith("+") || (/^00\d/.test(digits) && /^[\d\s().-]+$/.test(text));
  if (!international || !digits) return text;
  return formatInternationalDigits(text.startsWith("+") ? digits : digits.slice(2)) ?? text;
}

/**
 * A login phone as the backend stores it: E.164 digits without the "+"
 * ("919876543210" - `phone.normalized`). Digits that do not parse are shown as
 * "+" and the digits.
 */
export function formatNormalizedPhone(normalized: string | null | undefined): string {
  const digits = normalized?.trim().replace(/^\+/, "");
  if (!digits) return PHONE_EMPTY;
  if (!/^\d+$/.test(digits)) return normalized!.trim();
  return formatInternationalDigits(digits) ?? `+${digits}`;
}

/**
 * A member's phone object ({ normalized, formatted? }): the normalized digits
 * when present, else the backend's international `formatted` text.
 */
export function formatUserPhone(phone: { normalized: string | null; formatted?: string | null } | null | undefined): string {
  if (phone?.normalized) return formatNormalizedPhone(phone.normalized);
  return formatPhone(phone?.formatted ?? null);
}
