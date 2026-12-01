try {
  process.loadEnvFile?.(".env");
} catch {
  // .env may not exist if environment variables are injected directly
}

import { createInterface } from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { and, eq, isNull } from "drizzle-orm";
import { hashPassword, validatePasswordStrength } from "@/core/auth/password";
import { db, pool } from "@/core/db";
import { roles, userRoles, users } from "@/core/db/schema";
import { seedDefaultRolesAndCatalogs } from "@/core/db/seed-defaults";
import {
  normalizeDigits,
  normalizePersianText,
  validateIranianMobile,
  validateIranianNationalCode,
} from "@/core/normalization";

async function readAdminInputs() {
  const envUsername = process.env.BOOTSTRAP_ADMIN_USERNAME;
  const envNationalCode = process.env.BOOTSTRAP_ADMIN_NATIONAL_CODE;
  const envMobile = process.env.BOOTSTRAP_ADMIN_MOBILE;
  const envFullName = process.env.BOOTSTRAP_ADMIN_FULL_NAME;
  const envPassword = process.env.BOOTSTRAP_ADMIN_PASSWORD;

  if (
    envUsername &&
    envNationalCode &&
    envMobile &&
    envFullName &&
    envPassword
  ) {
    return {
      username: envUsername,
      nationalCode: envNationalCode,
      mobile: envMobile,
      fullName: envFullName,
      password: envPassword,
    };
  }

  const rl = createInterface({ input, output });
  try {
    const username = await rl.question("نام کاربری مدیر سامانه (انگلیسی): ");
    const nationalCode = await rl.question("کد ملی ۱۰ رقمی: ");
    const mobile = await rl.question("شماره همراه (09xxxxxxxxx): ");
    const fullName = await rl.question("نام و نام خانوادگی: ");
    const password = await rl.question(
      "رمز عبور اولیه (حداقل ۱۰ کاراکتر با حروف بزرگ/کوچک، عدد و علامت خاص): "
    );
    return { username, nationalCode, mobile, fullName, password };
  } finally {
    rl.close();
  }
}

async function main() {
  await seedDefaultRolesAndCatalogs();

  const raw = await readAdminInputs();
  const username = normalizeDigits(raw.username).trim().toLowerCase();
  const ncCheck = validateIranianNationalCode(raw.nationalCode);
  const mobileCheck = validateIranianMobile(raw.mobile);
  const fullName = normalizePersianText(raw.fullName);
  const strength = validatePasswordStrength(raw.password);

  if (!/^[a-z0-9_.-]{3,32}$/.test(username)) {
    throw new Error("نام کاربری باید بین ۳ تا ۳۲ کاراکتر مجاز انگلیسی باشد.");
  }
  if (!ncCheck.valid) {
    throw new Error("کد ملی واردشده معتبر نیست.");
  }
  if (!mobileCheck.valid) {
    throw new Error("شماره همراه واردشده معتبر نیست.");
  }
  if (!fullName) {
    throw new Error("نام و نام خانوادگی الزامی است.");
  }
  if (!strength.valid) {
    throw new Error(strength.errors.join(" "));
  }

  const existing = await db
    .select({ id: users.id, username: users.username })
    .from(users)
    .where(and(eq(users.username, username), isNull(users.deletedAt)))
    .limit(1);

  if (existing.length > 0) {
    console.log(`کاربر مدیر «${username}» از قبل وجود دارد (بدون تغییر).`);
    return;
  }

  const passwordHash = await hashPassword(raw.password);

  const [superAdminRole] = await db
    .select({ id: roles.id })
    .from(roles)
    .where(eq(roles.key, "super_admin"))
    .limit(1);

  if (!superAdminRole) {
    throw new Error("نقش super_admin یافت نشد.");
  }

  await db.transaction(async (tx) => {
    const [createdUser] = await tx
      .insert(users)
      .values({
        username,
        nationalCode: ncCheck.normalized,
        mobile: mobileCheck.normalized,
        fullName,
        passwordHash,
        mustChangePassword: true,
        isActive: true,
      })
      .returning({ id: users.id });

    await tx.insert(userRoles).values({
      userId: createdUser.id,
      roleId: superAdminRole.id,
    });
  });

  console.log(
    `مدیر سامانه «${username}» با موفقیت ایجاد شد (تغییر رمز در اولین ورود الزامی است).`
  );
}

main()
  .catch((err) => {
    console.error("خطا در راه‌اندازی مدیر سامانه:", err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
