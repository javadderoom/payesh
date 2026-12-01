import { createHmac, randomInt, timingSafeEqual } from "node:crypto";

export type OtpPurpose = "password_reset" | "login";

export interface SmsOtpPayload {
  mobile: string;
  code: string;
  purpose: OtpPurpose;
}

export interface SmsProvider {
  sendOtp(payload: SmsOtpPayload): Promise<void>;
}

function getOtpSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error("SESSION_SECRET must be configured (at least 16 chars)");
  }
  return secret;
}

/** Generate a cryptographically random 6-digit numeric OTP. */
export function generateNumericOtp(): string {
  return String(randomInt(100000, 1000000));
}

/** Hash an OTP code bound to userId and purpose using HMAC-SHA256. */
export function hashOtpCode(
  userId: string,
  purpose: OtpPurpose,
  code: string
): string {
  return createHmac("sha256", getOtpSecret())
    .update(`${userId}:${purpose}:${code}`)
    .digest("hex");
}

/** Constant-time verification of a candidate OTP against a stored HMAC hash. */
export function verifyOtpHash(
  userId: string,
  purpose: OtpPurpose,
  candidateCode: string,
  storedHash: string
): boolean {
  const candidateHash = hashOtpCode(userId, purpose, candidateCode);
  const a = Buffer.from(candidateHash, "hex");
  const b = Buffer.from(storedHash, "hex");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/**
 * Expose OTP to the client ONLY in development when explicitly opted in.
 * Hard-disabled in production regardless of DEV_EXPOSE_OTP_TO_CLIENT.
 */
export function shouldExposeOtpToClient(): boolean {
  return (
    process.env.NODE_ENV === "development" &&
    process.env.DEV_EXPOSE_OTP_TO_CLIENT === "true"
  );
}

class ConsoleSmsProvider implements SmsProvider {
  async sendOtp(payload: SmsOtpPayload): Promise<void> {
    if (process.env.NODE_ENV !== "production") {
      console.info(
        `[DEV SMS] purpose=${payload.purpose} mobile=${payload.mobile} code=${payload.code}`
      );
    }
  }
}

export function getSmsProvider(): SmsProvider {
  return new ConsoleSmsProvider();
}
