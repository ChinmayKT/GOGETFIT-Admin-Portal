import { afterEach, describe, expect, it } from "vitest";
import {
  ADMIN_TIMEZONE,
  adminDay,
  businessToday,
  formatCalendarDay,
  formatDate,
  formatDateTime,
  formatInZone,
  formatPlanDay,
  formatUserPhone,
  fromAdminDateTimeInput,
  toAdminDateTimeInput,
} from "./format";

describe("dates are shown as DD/MM/YYYY in IST", () => {
  it("formatDate", () => {
    expect(formatDate("2026-10-01T05:00:00.000Z")).toBe("01/10/2026");
    expect(formatDate("1998-09-19T18:30:00.000Z")).toBe("20/09/1998");
    expect(formatDate(null)).toBe("—");
    expect(formatDate("not a date")).toBe("—");
  });

  it("a bare yyyy-mm-dd is a calendar day and is never shifted", () => {
    expect(formatDate("2026-12-25")).toBe("25/12/2026");
  });

  it("calendar days stored at UTC midnight keep their day in every timezone", () => {
    expect(formatDate("2026-10-31T00:00:00.000Z", { timeZone: "UTC" })).toBe("31/10/2026");
  });

  it("formatDateTime adds a 24-hour IST time, and the zone label on request", () => {
    expect(formatDateTime("2026-10-01T08:35:00.000Z")).toBe("01/10/2026, 14:05");
    expect(formatDateTime("2026-10-01T08:35:00.000Z", { zone: true })).toBe("01/10/2026, 14:05 IST");
    expect(formatDateTime("2026-10-01T18:30:00.000Z")).toBe("02/10/2026, 00:00");
    expect(formatDateTime(null, { zone: true })).toBe("—");
  });

  it("formatCalendarDay reads yyyy-mm-dd without any timezone shift", () => {
    expect(formatCalendarDay("2026-12-25")).toBe("25/12/2026");
    expect(formatCalendarDay("")).toBe("—");
  });

  it("formatInZone reads an instant on another zone's wall clock", () => {
    expect(formatInZone("2026-12-26T02:00:00.000Z", "America/New_York", { time: true })).toBe("25/12/2026, 21:00");
    expect(formatInZone("2026-12-26T02:00:00.000Z", ADMIN_TIMEZONE)).toBe("26/12/2026");
  });

  it("formatPlanDay prefers the day field, else the IST-midnight instant", () => {
    expect(formatPlanDay("2023-10-08", "2023-10-07T18:30:00.000Z")).toBe("08/10/2023");
    expect(formatPlanDay(undefined, "2023-10-07T18:30:00.000Z")).toBe("08/10/2023");
    expect(formatPlanDay("2023-10-07T18:30:00.000Z")).toBe("08/10/2023");
    expect(formatPlanDay(null, null)).toBe("—");
  });

  it("businessToday / adminDay are the IST calendar day", () => {
    expect(businessToday(new Date("2026-12-22T18:29:59.000Z"))).toBe("2026-12-22");
    expect(businessToday(new Date("2026-12-22T18:30:00.000Z"))).toBe("2026-12-23");
    expect(adminDay("2026-12-25")).toBe("2026-12-25");
    expect(adminDay(null)).toBe("");
  });

  it("datetime-local values are read and written on the IST wall clock", () => {
    expect(toAdminDateTimeInput("2026-12-26T04:30:00.000Z")).toBe("2026-12-26T10:00");
    expect(fromAdminDateTimeInput("2026-12-26T10:00")).toBe("2026-12-26T04:30:00.000Z");
    expect(fromAdminDateTimeInput("")).toBeNull();
  });
});

/**
 * The admin's browser can be anywhere: the same instant must read the same.
 * Node re-reads process.env.TZ when it changes, so one run covers the matrix;
 * `npm run test:tz` also runs the whole suite under several TZ values.
 */
describe("output never depends on the browser's timezone", () => {
  const ZONES = ["Asia/Kolkata", "UTC", "America/New_York", "America/Los_Angeles", "Pacific/Kiritimati", "Pacific/Pago_Pago"];
  const original = process.env.TZ;
  afterEach(() => {
    if (original === undefined) delete process.env.TZ;
    else process.env.TZ = original;
  });

  const render = () => ({
    // A plan day stored at IST midnight (8 Oct in India).
    planInstant: formatDate("2023-10-07T18:30:00.000Z"),
    planDay: formatPlanDay("2023-10-08"),
    // Coupon validity stored at UTC midnight.
    utcDay: formatDate("2026-10-31T00:00:00.000Z", { timeZone: "UTC" }),
    // Date-times either side of IST midnight.
    beforeMidnight: formatDateTime("2026-12-25T18:29:00.000Z", { zone: true }),
    atMidnight: formatDateTime("2026-12-25T18:30:00.000Z", { zone: true }),
    // An export cell / "updated" stamp.
    exportCell: `${formatDate("2026-03-31T20:00:00.000Z")} ${formatDateTime("2026-03-31T20:00:00.000Z", { zone: true })}`,
    today: businessToday(new Date("2026-12-25T18:30:00.000Z")),
    input: toAdminDateTimeInput("2026-12-25T18:30:00.000Z"),
    parsed: fromAdminDateTimeInput("2026-12-26T00:00"),
  });

  const EXPECTED = {
    planInstant: "08/10/2023",
    planDay: "08/10/2023",
    utcDay: "31/10/2026",
    beforeMidnight: "25/12/2026, 23:59 IST",
    atMidnight: "26/12/2026, 00:00 IST",
    exportCell: "01/04/2026 01/04/2026, 01:30 IST",
    today: "2026-12-26",
    input: "2026-12-26T00:00",
    parsed: "2026-12-25T18:30:00.000Z",
  };

  it.each(ZONES)("TZ=%s renders exactly the IST values", (zone) => {
    process.env.TZ = zone;
    expect(render()).toEqual(EXPECTED);
  });

  it("the matrix really changes the local clock (so the test above proves something)", () => {
    const hours = ZONES.map((zone) => {
      process.env.TZ = zone;
      return new Date("2026-12-25T18:30:00.000Z").getHours();
    });
    expect(new Set(hours).size).toBeGreaterThan(1);
  });
});

describe("formatUserPhone", () => {
  it("is the shared phone format, re-exported (see phone.test.ts)", () => {
    expect(formatUserPhone({ normalized: "447400123456", formatted: "+44 7400 123456" })).toBe("+44 7400 123 456");
    expect(formatUserPhone({ normalized: "919000000001" })).toBe("+91 9000 000 001");
    expect(formatUserPhone({ normalized: null, formatted: null })).toBe("—");
  });
});
