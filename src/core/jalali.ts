import { isValidJalaaliDate, toGregorian, toJalaali } from "jalaali-js";
import { normalizeDigits } from "@/core/normalization";

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/** Format a Date or ISO date string to Jalali YYYY/MM/DD using UTC calendar date. */
export function formatJalaliDate(date: Date | string | null): string {
  if (!date) return "";
  const parsed = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(parsed.getTime())) return "";

  const { jy, jm, jd } = toJalaali(
    parsed.getUTCFullYear(),
    parsed.getUTCMonth() + 1,
    parsed.getUTCDate()
  );

  return `${jy}/${pad2(jm)}/${pad2(jd)}`;
}

/** Parse a Jalali date string (YYYY/MM/DD, YYYY-MM-DD, or YYYYMMDD) into a UTC midnight Date. */
export function parseJalaliDate(input: string): Date {
  const normalized = normalizeDigits(input).trim();
  const match =
    /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/.exec(normalized) ??
    /^(\d{4})(\d{2})(\d{2})$/.exec(normalized);
  if (!match) {
    throw new Error(`Invalid Jalali date format: "${input}"`);
  }

  const jy = Number(match[1]);
  const jm = Number(match[2]);
  const jd = Number(match[3]);

  if (!isValidJalaaliDate(jy, jm, jd)) {
    throw new Error(`Invalid Jalali calendar date: "${input}"`);
  }

  const { gy, gm, gd } = toGregorian(jy, jm, jd);
  return new Date(Date.UTC(gy, gm - 1, gd, 0, 0, 0, 0));
}
