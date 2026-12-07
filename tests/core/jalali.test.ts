import { describe, expect, it } from "vitest";
import { formatJalaliDate, parseJalaliDate } from "@/core/jalali";

describe("jalali date utilities", () => {
  it("formats UTC Date and ISO strings to Jalali YYYY/MM/DD", () => {
    expect(formatJalaliDate(new Date("2026-03-21T00:00:00Z"))).toBe(
      "1405/01/01"
    );
    expect(formatJalaliDate("2026-11-29T12:00:00Z")).toBe("1405/09/08");
    expect(formatJalaliDate(null)).toBe("");
  });

  it("parses Jalali date strings with Persian digits to UTC Date", () => {
    const parsed = parseJalaliDate("۱۴۰۵/۰۱/۰۱");
    expect(parsed.toISOString()).toBe("2026-03-21T00:00:00.000Z");

    const compact = parseJalaliDate("13850505");
    expect(compact.toISOString()).toBe("2006-07-27T00:00:00.000Z");
  });

  it("throws on invalid Jalali dates", () => {
    expect(() => parseJalaliDate("1405/13/01")).toThrow();
    expect(() => parseJalaliDate("1405/12/30")).toThrow();
  });
});
