import fs from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import {
  E2E_ADMIN,
  E2E_STAFFING_SCHOOL_NAME,
  E2E_STAFFING_TEACHER_FULL_NAME,
} from "./test-data";

const SCREENSHOT_DIR = path.resolve(
  "C:/Users/Javad/.gemini/antigravity/brain/2d20df6b-ea91-4957-91a4-7a1a512ba7a1/scratch"
);

async function signInAsAdmin(page: Page) {
  await page.goto("/login");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("شناسه کاربری یا کد ملی").fill(E2E_ADMIN.username);
  await page.getByLabel("رمز عبور", { exact: true }).fill(E2E_ADMIN.newPassword);
  await page.getByRole("button", { name: "ورود" }).click();

  const moved = await page
    .waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 6_000 })
    .then(() => true)
    .catch(() => false);

  if (!moved) {
    await page
      .getByLabel("رمز عبور", { exact: true })
      .fill(E2E_ADMIN.initialPassword);
    await page.getByRole("button", { name: "ورود" }).click();
    await page.waitForURL((url) => !url.pathname.startsWith("/login"), {
      timeout: 15_000,
    });
  }

  if (page.url().includes("/change-password")) {
    await page.waitForLoadState("networkidle");
    await page.getByLabel("رمز عبور فعلی").fill(E2E_ADMIN.initialPassword);
    await page
      .getByLabel("رمز عبور جدید", { exact: true })
      .fill(E2E_ADMIN.newPassword);
    await page.getByLabel("تکرار رمز جدید").fill(E2E_ADMIN.newPassword);
    await page.getByRole("button", { name: "ذخیره رمز جدید" }).click();
    await expect(page).toHaveURL(/\/$/, { timeout: 20_000 });
  }
}

test("staffing workbench full lifecycle: pool transfer as draft, official balance isolation, Excel export, and promote", async ({
  page,
}) => {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  await page.setViewportSize({ width: 1280, height: 800 });
  await signInAsAdmin(page);

  // Record official school assigned hours shown on dashboard before draft creation.
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  const schoolBalanceSection = page.getByRole("region", {
    name: "تراز ساعتی",
  });
  const balanceTextBefore = (await schoolBalanceSection.textContent()) ?? "";

  // Navigate to /staffing through the sidebar link.
  await page.getByRole("button", { name: "جایابی و ابلاغ" }).click();
  await expect(page).toHaveURL(/\/staffing/);
  await page.waitForLoadState("networkidle");
  await expect(
    page.getByRole("heading", { name: "جای‌های خالی مدارس" })
  ).toBeVisible();
  await expect(page.getByRole("tablist")).toHaveCount(0);

  // Screenshot main desktop workbench.
  await page.screenshot({
    path: path.join(SCREENSHOT_DIR, "staffing-desktop.png"),
    fullPage: true,
  });

  // Zero horizontal overflow across phone, tablet, desktop.
  for (const viewport of [
    { width: 375, height: 812 },
    { width: 768, height: 1024 },
    { width: 1280, height: 800 },
  ]) {
    await page.setViewportSize(viewport);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    );
    expect(overflow, `سرریز افقی در /staffing با عرض ${viewport.width}`).toBeLessThanOrEqual(0);
  }
  await page.setViewportSize({ width: 375, height: 812 });
  await page.screenshot({
    path: path.join(SCREENSHOT_DIR, "staffing-mobile.png"),
    fullPage: true,
  });
  await page.setViewportSize({ width: 1280, height: 800 });

  // Open /reports/analysis via sidebar submenu (zero in-page tabs) and capture screenshot.
  await page.getByRole("button", { name: "گزارش‌ها" }).click();
  await expect(page).toHaveURL(/\/reports/);
  await page.getByRole("button", { name: "تحلیل کمبود و مازاد" }).click();
  await expect(page).toHaveURL(/\/reports\/analysis/);
  await expect(page.getByRole("tablist")).toHaveCount(0);
  await expect(page.getByText("دسته‌بندی کمبود مدارس")).toBeVisible();
  await expect(page.getByText("مازاد واحدهای اداری و استخرها")).toBeVisible();
  await page.screenshot({
    path: path.join(SCREENSHOT_DIR, "staffing-analysis.png"),
    fullPage: true,
  });
  await page.goto("/staffing");
  await page.waitForLoadState("networkidle");

  // Narrow open slots to the E2E target school and open MatchDialog.
  await page
    .getByPlaceholder("جستجوی مدرسه، کد یا رشته…")
    .fill(E2E_STAFFING_SCHOOL_NAME);
  await expect(page.getByRole("link", { name: E2E_STAFFING_SCHOOL_NAME })).toBeVisible();
  await page.getByRole("button", { name: "یافتن نیرو" }).first().click();

  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();

  // Turn on unrelated toggle so female art teacher from manual pool shows up with exact badges.
  await dialog.getByLabel("نمایش غیرمرتبط‌ها").check();
  await dialog
    .getByPlaceholder("جستجوی نام یا کد ملی…")
    .fill(E2E_STAFFING_TEACHER_FULL_NAME);

  await expect(dialog.getByText(E2E_STAFFING_TEACHER_FULL_NAME)).toBeVisible();
  await expect(dialog.getByText("غیرمرتبط", { exact: true })).toBeVisible();
  await expect(dialog.getByText("عدم تطابق جنسیت")).toBeVisible();
  await expect(dialog.getByText("استخر دستی", { exact: true })).toBeVisible();

  // Expand inline assign form (auto-selects transfer from pool + draft in simulated mode).
  await dialog.getByRole("button", { name: "ثبت ابلاغ" }).click();
  await page.screenshot({
    path: path.join(SCREENSHOT_DIR, "staffing-match-dialog.png"),
  });

  // Transfer 12h as draft.
  await dialog.locator('input[type="number"]').first().fill("12");
  await dialog.getByRole("button", { name: "ثبت پیش‌نویس" }).click();
  await expect(page.getByText("انتقال به‌صورت پیش‌نویس ثبت شد.")).toBeVisible();
  await expect(dialog).toBeHidden();

  // Verify dashboard official balance did NOT change while assignment is still draft!
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  const balanceTextDuringDraft =
    (await page.getByRole("region", { name: "تراز ساعتی" }).textContent()) ?? "";
  expect(balanceTextDuringDraft).toBe(balanceTextBefore);

  // Open target school detail page and verify draft section appears separately.
  await page.goto(
    `/org-units?search=${encodeURIComponent(E2E_STAFFING_SCHOOL_NAME)}`
  );
  await page.getByRole("link", { name: E2E_STAFFING_SCHOOL_NAME }).first().click();
  await expect(page.getByText("پیش‌نویس‌های در انتظار نهایی‌سازی")).toBeVisible();

  // Go to /staffing/drafts, export Excel plan, and promote draft -> active.
  await page.goto("/staffing/drafts");
  await page.waitForLoadState("networkidle");
  await page.getByPlaceholder("جستجو در پیش‌نویس‌ها…").fill(E2E_STAFFING_TEACHER_FULL_NAME);
  await expect(page.getByRole("link", { name: E2E_STAFFING_TEACHER_FULL_NAME })).toBeVisible();

  await page.screenshot({
    path: path.join(SCREENSHOT_DIR, "staffing-drafts.png"),
    fullPage: true,
  });

  // Download draft plan Excel and verify valid .xlsx zip header (PK).
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("link", { name: "اکسل برنامه جایابی" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/payesh-staffing-draft_plan-.*\.xlsx$/);
  const downloadedPath = await download.path();
  expect(downloadedPath).toBeTruthy();
  const fileBuf = fs.readFileSync(downloadedPath!);
  expect(fileBuf[0]).toBe(0x50); // 'P'
  expect(fileBuf[1]).toBe(0x4b); // 'K'

  // Enter decree number and bulk promote in the desktop table.
  const draftsTable = page.locator("table");
  await draftsTable
    .getByLabel(`شماره ابلاغ ${E2E_STAFFING_TEACHER_FULL_NAME}`)
    .fill("E2E-1405-99");
  await draftsTable
    .getByRole("checkbox", {
      name: new RegExp(`انتخاب ${E2E_STAFFING_TEACHER_FULL_NAME}`),
    })
    .check();
  await page.getByRole("button", { name: /نهایی‌سازی انتخاب‌شده‌ها/ }).click();
  await expect(page.getByText(/پیش‌نویس نهایی و رسمی شد/)).toBeVisible();
  await expect(
    page.getByText("هیچ ابلاغ پیش‌نویسی برای این سال تحصیلی ثبت نشده است.")
  ).toBeVisible();

  // Official dashboard school balance MUST now have changed!
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  const balanceTextAfterPromote =
    (await page.getByRole("region", { name: "تراز ساعتی" }).textContent()) ?? "";
  expect(balanceTextAfterPromote).not.toBe(balanceTextBefore);
});
