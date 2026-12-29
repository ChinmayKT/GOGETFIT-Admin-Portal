import { describe, expect, it } from "vitest";
import { PHONE_EMPTY, formatNormalizedPhone, formatPhone, formatUserPhone, phoneGroupSizes } from "./phone";

describe("phoneGroupSizes", () => {
  it("groups in 4s with no trailing group under 3", () => {
    expect(phoneGroupSizes(4)).toEqual([4]);
    expect(phoneGroupSizes(5)).toEqual([5]);
    expect(phoneGroupSizes(6)).toEqual([3, 3]);
    expect(phoneGroupSizes(7)).toEqual([4, 3]);
    expect(phoneGroupSizes(8)).toEqual([4, 4]);
    expect(phoneGroupSizes(9)).toEqual([3, 3, 3]);
    expect(phoneGroupSizes(10)).toEqual([4, 3, 3]);
    expect(phoneGroupSizes(11)).toEqual([4, 4, 3]);
    expect(phoneGroupSizes(12)).toEqual([4, 4, 4]);
    expect(phoneGroupSizes(13)).toEqual([4, 3, 3, 3]);
  });
});

describe("formatNormalizedPhone (E.164 digits without +)", () => {
  it("shows each number with its own country calling code", () => {
    expect(formatNormalizedPhone("919876543210")).toBe("+91 9876 543 210");
    expect(formatNormalizedPhone("447400123456")).toBe("+44 7400 123 456");
    expect(formatNormalizedPhone("8613812345678")).toBe("+86 138 1234 5678");
    expect(formatNormalizedPhone("971501234567")).toBe("+971 50 123 4567");
  });

  it("keeps a country's own grouping when no group is longer than 4 digits", () => {
    expect(formatNormalizedPhone("14165550123")).toBe("+1 416 555 0123");
    expect(formatNormalizedPhone("61412345678")).toBe("+61 412 345 678");
    expect(formatNormalizedPhone("6581234567")).toBe("+65 8123 4567");
  });

  it("never re-reads a foreign number as Indian", () => {
    // 44... is the UK, not an Indian number starting with 4.
    expect(formatNormalizedPhone("447400123456").startsWith("+44 ")).toBe(true);
    expect(formatNormalizedPhone("14165550123").startsWith("+1 ")).toBe(true);
  });

  it("shows digits that are not a valid number as stored, with their +", () => {
    expect(formatNormalizedPhone("91900000003")).toBe("+91900000003");
    expect(formatNormalizedPhone("123")).toBe("+123");
  });

  it("tolerates a leading + and empty values", () => {
    expect(formatNormalizedPhone("+919876543210")).toBe("+91 9876 543 210");
    expect(formatNormalizedPhone(null)).toBe(PHONE_EMPTY);
    expect(formatNormalizedPhone(undefined)).toBe(PHONE_EMPTY);
    expect(formatNormalizedPhone("  ")).toBe(PHONE_EMPTY);
  });
});

describe("formatPhone (stored text)", () => {
  it("formats numbers that carry a + or 00 country prefix, however they are spaced", () => {
    expect(formatPhone("+919876543210")).toBe("+91 9876 543 210");
    expect(formatPhone("+91 98765 43210")).toBe("+91 9876 543 210");
    expect(formatPhone("0044 7400 123456")).toBe("+44 7400 123 456");
    expect(formatPhone("+1 (416) 555-0123")).toBe("+1 416 555 0123");
  });

  it("shows a number with no country code as stored instead of guessing one", () => {
    expect(formatPhone("9876543210")).toBe("9876543210");
    expect(formatPhone(" 98765 43210 ")).toBe("98765 43210");
  });

  it("shows invalid or non-phone text as stored", () => {
    expect(formatPhone("+12")).toBe("+12");
    expect(formatPhone("call after 6pm")).toBe("call after 6pm");
  });

  it("shows a dash for missing values", () => {
    expect(formatPhone(null)).toBe(PHONE_EMPTY);
    expect(formatPhone(undefined)).toBe(PHONE_EMPTY);
    expect(formatPhone("")).toBe(PHONE_EMPTY);
  });
});

describe("formatUserPhone", () => {
  it("prefers the normalized digits, so every page groups the same way", () => {
    expect(formatUserPhone({ normalized: "447400123456", formatted: "+44 7400 123456" })).toBe("+44 7400 123 456");
  });

  it("falls back to the stored international text, then a dash", () => {
    expect(formatUserPhone({ normalized: null, formatted: "+61 412 345 678" })).toBe("+61 412 345 678");
    expect(formatUserPhone({ normalized: null, formatted: null })).toBe(PHONE_EMPTY);
    expect(formatUserPhone(null)).toBe(PHONE_EMPTY);
  });
});
