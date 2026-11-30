import { describe, expect, it } from "vitest";
import {
  normalizeDigits,
  normalizePersianText,
  toPersianDigits,
  validateIranianMobile,
  validateIranianNationalCode,
} from "@/core/normalization";

describe("normalization", () => {
  it("normalizes Persian and Arabic-Indic digits to ASCII", () => {
    expect(normalizeDigits("۰۱۲۳۴۵۶۷۸۹")).toBe("0123456789");
    expect(normalizeDigits("٠١٢٣٤٥٦٧٨٩")).toBe("0123456789");
  });

  it("converts ASCII digits and numbers to Persian digits for UI display", () => {
    expect(toPersianDigits("1405/09/08 - 24 ساعت")).toBe(
      "۱۴۰۵/۰۹/۰۸ - ۲۴ ساعت"
    );
    expect(toPersianDigits(2026)).toBe("۲۰۲۶");
    expect(toPersianDigits("٠٩١٢")).toBe("۰۹۱۲");
  });

  it("normalizes Arabic characters, digits, and whitespace in Persian text", () => {
    expect(normalizePersianText("  عربي   كلاس   ۱۲  ")).toBe("عربی کلاس 12");
    expect(normalizePersianText("مدرسه\u200cي شهيد بهشتى")).toBe(
      "مدرسه\u200cی شهید بهشتی"
    );
  });

  it("validates Iranian national codes including Persian digits", () => {
    expect(validateIranianNationalCode("۰۰۱۰۳۵۰۸۲۹")).toEqual({
      valid: true,
      normalized: "0010350829",
    });
    expect(validateIranianNationalCode("1111111111")).toEqual({
      valid: false,
      normalized: "1111111111",
    });
    expect(validateIranianNationalCode("0010350828")).toEqual({
      valid: false,
      normalized: "0010350828",
    });
    expect(validateIranianNationalCode("12345")).toEqual({
      valid: false,
      normalized: "12345",
    });
  });

  it("validates and normalizes Iranian mobile numbers", () => {
    expect(validateIranianMobile("۰۹۱۲۳۴۵۶۷۸۹")).toEqual({
      valid: true,
      normalized: "09123456789",
    });
    expect(validateIranianMobile("+989123456789")).toEqual({
      valid: true,
      normalized: "09123456789",
    });
    expect(validateIranianMobile("08123456789").valid).toBe(false);
  });
});
