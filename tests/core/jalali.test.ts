import { describe, expect, it, vi } from "vitest";
import {
  formatJalaliDate,
  parseJalaliDate,
  todayInTehran,
} from "@/core/jalali";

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

  it("uses the Tehran calendar date around the UTC midnight edge", () => {
    vi.useFakeTimers();
    try {
      // 21:00 UTC is already the next day in Tehran (00:30).
      vi.setSystemTime(new Date("2026-12-09T21:00:00Z"));
      expect(formatJalaliDate(todayInTehran())).toBe("1405/09/19");
      expect(formatJalaliDate(new Date())).toBe("1405/09/18");
    } finally {
      vi.useRealTimers();
    }
  });
});
