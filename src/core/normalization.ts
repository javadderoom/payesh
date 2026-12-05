const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";

/** Convert Persian and Arabic-Indic digits to ASCII digits. */
export function normalizeDigits(input: string): string {
  return input
    .replace(/[۰-۹]/g, (ch) => String(PERSIAN_DIGITS.indexOf(ch)))
    .replace(/[٠-٩]/g, (ch) => String(ARABIC_DIGITS.indexOf(ch)));
}

/** Convert ASCII and Arabic-Indic digits to Persian digits for UI display. */
export function toPersianDigits(input: string | number): string {
  return normalizeDigits(String(input)).replace(
    /\d/g,
    (d) => PERSIAN_DIGITS[Number(d)]
  );
}

/** Normalize Arabic variants (ي/ى -> ی, ك -> ک), digits, and whitespace in Persian text. */
export function normalizePersianText(input: string): string {
  return normalizeDigits(input)
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/ۀ/g, "ه")
    .replace(/\s+/g, " ")
    .trim();
}

/** Escape PostgreSQL ILIKE wildcard characters (\\, %, _) for literal substring search. */
export function escapeIlikePattern(input: string): string {
  return input.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

/** Validate and normalize a 10-digit Iranian national code (کد ملی). */
export function validateIranianNationalCode(input: string): {
  valid: boolean;
  normalized: string;
} {
  const normalized = normalizeDigits(input).replace(/\s+/g, "");
  if (!/^\d{10}$/.test(normalized)) {
    return { valid: false, normalized };
  }
  if (/^(\d)\1{9}$/.test(normalized)) {
    return { valid: false, normalized };
  }

  let sum = 0;
  for (let i = 0; i < 9; i++) {
    sum += Number(normalized[i]) * (10 - i);
  }
  const remainder = sum % 11;
  const checkDigit = Number(normalized[9]);
  const valid =
    remainder < 2 ? checkDigit === remainder : checkDigit === 11 - remainder;

  return { valid, normalized };
}

/** Validate and normalize an Iranian mobile number to 09xxxxxxxxx. */
export function validateIranianMobile(input: string): {
  valid: boolean;
  normalized: string;
} {
  let normalized = normalizeDigits(input).replace(/[\s\-()]/g, "");
  if (normalized.startsWith("+98")) {
    normalized = "0" + normalized.slice(3);
  } else if (normalized.startsWith("0098")) {
    normalized = "0" + normalized.slice(4);
  } else if (normalized.startsWith("98") && normalized.length === 12) {
    normalized = "0" + normalized.slice(2);
  }

  const valid = /^09\d{9}$/.test(normalized);
  return { valid, normalized };
}
