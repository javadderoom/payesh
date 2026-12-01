import { hash, verify } from "@node-rs/argon2";

const ARGON2_OPTIONS = {
  algorithm: 2, // Argon2id
  memoryCost: 65536, // 64 MiB
  timeCost: 3,
  parallelism: 1,
} as const;

const COMMON_WEAK_PASSWORDS = new Set([
  "1234567890",
  "password123!",
  "Password@123",
  "Admin@12345",
  "Qwerty@1234",
]);

// Pre-computed Argon2id hash used to equalize timing when a username is not found.
let dummyHashPromise: Promise<string> | null = null;

function getDummyHash(): Promise<string> {
  if (!dummyHashPromise) {
    dummyHashPromise = hash("Payesh#DummyTimingEqualizer99", ARGON2_OPTIONS);
  }
  return dummyHashPromise;
}

/** Hash a plaintext password with Argon2id. */
export async function hashPassword(plain: string): Promise<string> {
  return hash(plain, ARGON2_OPTIONS);
}

/** Verify a plaintext password against an Argon2id hash. */
export async function verifyPassword(
  storedHash: string,
  plain: string
): Promise<boolean> {
  try {
    return await verify(storedHash, plain);
  } catch {
    return false;
  }
}

/** Burn equivalent Argon2id CPU/memory time when an account does not exist. */
export async function verifyDummyPassword(plain: string): Promise<void> {
  const dummy = await getDummyHash();
  await verifyPassword(dummy, plain);
}

/** Validate strict password policy: 10–128 chars, lower, upper, digit, and special char. */
export function validatePasswordStrength(plain: string): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];

  if (plain.length < 10) {
    errors.push("رمز عبور باید حداقل ۱۰ کاراکتر باشد.");
  }
  if (plain.length > 128) {
    errors.push("رمز عبور نباید بیشتر از ۱۲۸ کاراکتر باشد.");
  }
  if (!/[a-z]/.test(plain)) {
    errors.push("رمز عبور باید شامل حداقل یک حرف کوچک انگلیسی باشد.");
  }
  if (!/[A-Z]/.test(plain)) {
    errors.push("رمز عبور باید شامل حداقل یک حرف بزرگ انگلیسی باشد.");
  }
  if (!/\d/.test(plain)) {
    errors.push("رمز عبور باید شامل حداقل یک عدد باشد.");
  }
  if (!/[^A-Za-z0-9\s]/.test(plain)) {
    errors.push("رمز عبور باید شامل حداقل یک علامت خاص (مانند !@#$%) باشد.");
  }
  if (COMMON_WEAK_PASSWORDS.has(plain)) {
    errors.push("این رمز عبور بیش از حد ساده و رایج است.");
  }

  return { valid: errors.length === 0, errors };
}
