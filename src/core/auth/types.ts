export interface SessionUser {
  id: string;
  username: string;
  nationalCode: string;
  mobile: string;
  fullName: string;
  mustChangePassword: boolean;
  roleKeys: string[];
  permissions: string[];
}

export type AuthErrorCode =
  | "INVALID_CREDENTIALS"
  | "ACCOUNT_LOCKED"
  | "RATE_LIMITED"
  | "PASSWORD_WEAK"
  | "OTP_INVALID_OR_EXPIRED"
  | "UNAUTHORIZED";

export type AuthResult<T = unknown> =
  | (T extends Record<string, unknown> ? { ok: true } & T : { ok: true })
  | { ok: false; code: AuthErrorCode; message: string; retryAfterSeconds?: number };

export interface AuthProvider {
  readonly method: "password" | "sms_otp";
}
