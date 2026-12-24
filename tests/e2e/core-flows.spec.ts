import { expect, test, type Page } from "@playwright/test";
import {
  E2E_ADMIN,
  E2E_ENTRY_FULL_NAME,
  E2E_ENTRY_NATIONAL_CODE,
  E2E_IMPORT_CORRECTED_FULL_NAME,
  E2E_IMPORT_CORRECTED_NATIONAL_CODE,
  E2E_IMPORT_FULL_NAME,
  E2E_IMPORT_NATIONAL_CODE,
  E2E_PERSONNEL_NAME,
  E2E_UNIT_NAME,
} from "./test-data";

const VIEWPORTS = [
  { width: 375, height: 812 },
  { width: 768, height: 1024 },
  { width: 1280, height: 800 },
];

/**
 * The dev server hydrates a moment after load; a click before that submits
 * the plain form. Retry until the client-side navigation actually happens.
 */
async function login(page: Page, identifier: string, password: string) {
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    await page.goto("/login");
    await page.waitForLoadState("networkidle");
    await page.getByLabel("شناسه کاربری یا کد ملی").fill(identifier);
    await page
      .getByLabel("رمز عبور", { exact: true })
      .fill(password);
    await page.getByRole("button", { name: "ورود" }).click();
    try {
      await page.waitForURL((url) => !url.pathname.startsWith("/login"), {
        timeout: 15_000,
      });
      return;
    } catch {
      if (attempt === 3) {
        throw new Error("ورود پس از سه تلاش برقرار نشد.");
      }
    }
  }
}

test("first login forces a password change, then the portal is responsive", async ({
  page,
}) => {
  // 1. Sign in with the bootstrapped admin: a forced change comes first.
  await login(page, E2E_ADMIN.username, E2E_ADMIN.initialPassword);
  await expect(page).toHaveURL(/\/change-password/);

  // 2. Set the new password and land on the dashboard.
  await page.waitForLoadState("networkidle");
  await page.getByLabel("رمز عبور فعلی").fill(E2E_ADMIN.initialPassword);
  await page
    .getByLabel("رمز عبور جدید", { exact: true })
    .fill(E2E_ADMIN.newPassword);
  await page.getByLabel("تکرار رمز جدید").fill(E2E_ADMIN.newPassword);
  await page.getByRole("button", { name: "ذخیره رمز جدید" }).click();

  await expect(page).toHaveURL(/\/$/, { timeout: 20_000 });
  await expect(
    page.getByRole("heading", { name: "داشبورد مدیریت" })
  ).toBeVisible();

  // 3. No horizontal overflow at phone, tablet and desktop widths.
  for (const path of ["/", "/org-units", "/personnel", "/personnel/new"]) {
    for (const viewport of VIEWPORTS) {
      await page.setViewportSize(viewport);
      await page.goto(path);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth
      );
      expect(
        overflow,
        `سرریز افقی در ${path} با عرض ${viewport.width}`
      ).toBeLessThanOrEqual(0);
    }
  }

  // 4. Phone shows cards, desktop shows the table. Search narrows the list so
  //    the seeded fixture is on the first page even when real data is loaded.
  const unitSearchUrl = `/org-units?search=${encodeURIComponent(E2E_UNIT_NAME)}`;
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(unitSearchUrl);
  await expect(
    page.getByRole("list", { name: "واحدهای سازمانی" })
  ).toBeVisible();
  await expect(page.locator("table")).toBeHidden();

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(unitSearchUrl);
  await expect(page.locator("table")).toBeVisible();

  // 5. Detail pages open with their seeded rows.
  await page.getByRole("link", { name: E2E_UNIT_NAME }).first().click();
  await expect(page.getByText("نیازسنجی ساعتی")).toBeVisible();

  await page.goto(`/personnel?search=${encodeURIComponent(E2E_PERSONNEL_NAME)}`);
  await page.getByRole("link", { name: E2E_PERSONNEL_NAME }).first().click();
  await expect(page.getByRole("heading", { name: /آزمون/ })).toBeVisible();
  // The assignment dialog title only mounts when the dialog is opened.
  await page.getByRole("button", { name: "افزودن ابلاغ" }).click();
  await expect(
    page.getByText("افزودن ابلاغ (چند ردیف هم‌زمان)")
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(
    page.getByText("افزودن ابلاغ (چند ردیف هم‌زمان)")
  ).toBeHidden();

  // 5b. The custom select opens its own glass listbox instead of the
  //     browser's, keeps the chosen label on the trigger and submits through
  //     the hidden field. Screenshots double as the visual check.
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/personnel");
  await page.getByRole("button", { name: "فیلتر پرسنل" }).click();
  const filterDialog = page.getByRole("dialog");
  const staffCategory = filterDialog.getByRole("combobox").first();
  await staffCategory.click();
  const listbox = page.getByRole("listbox");
  await expect(listbox).toBeVisible();
  expect(
    await listbox.evaluate(
      (el) => getComputedStyle(el.parentElement!).backdropFilter
    )
  ).not.toBe("none");
  await page.screenshot({ path: "test-results/select-desktop.png" });
  await page.getByRole("option", { name: "کادر مدرسه" }).click();
  await expect(staffCategory).toContainText("کادر مدرسه");
  await expect(listbox).toBeHidden();

  // The hidden field carries the choice into the GET form, and reopening the
  // filter drawer on the reloaded page shows it back on the trigger.
  await page.getByRole("button", { name: "اعمال فیلتر" }).click();
  await expect(page).toHaveURL(/staffCategory=school_staff/);
  await page.getByRole("button", { name: "فیلتر پرسنل" }).click();
  await expect(filterDialog.getByRole("combobox").first()).toContainText(
    "کادر مدرسه"
  );
  await page.keyboard.press("Escape");
  await expect(filterDialog).toBeHidden();

  // On phones the same fields live in a sheet: the list opens inline there,
  // and Escape closes the list before the sheet.
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/personnel");
  await page.getByRole("button", { name: "فیلتر پرسنل" }).click();
  const filterSheet = page.getByRole("dialog");
  await filterSheet.getByRole("combobox").first().click();
  await expect(page.getByRole("listbox")).toBeVisible();
  await page.screenshot({ path: "test-results/select-mobile.png" });
  await page.keyboard.press("Escape");
  await expect(page.getByRole("listbox")).toBeHidden();
  await expect(filterSheet).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(filterSheet).toBeHidden();

  // 5c. Employee entry: register a new profile from the form, then correct
  //     one field on the edit page and land back on the profile.
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/personnel");
  await page.getByRole("link", { name: "ثبت پرسنل جدید" }).click();
  await expect(page).toHaveURL(/\/personnel\/new$/);
  await page.getByLabel("نام", { exact: true }).fill("ورود");
  await page.getByLabel("نام خانوادگی").fill("آزمون E2E");
  await page.getByLabel("کد ملی").fill(E2E_ENTRY_NATIONAL_CODE);
  await page.screenshot({ path: "test-results/personnel-entry-desktop.png" });
  await page.getByRole("button", { name: "ثبت پرسنل" }).click();
  await expect(page).toHaveURL(/\/personnel\/[0-9a-f-]{36}$/);
  await expect(
    page.getByRole("heading", { name: E2E_ENTRY_FULL_NAME })
  ).toBeVisible();
  await page.getByRole("link", { name: /ویرایش مشخصات/ }).click();
  await page.getByLabel("نام پدر").fill("پدر آزمون");
  await page.getByRole("button", { name: "ذخیره تغییرات" }).click();
  await expect(page).toHaveURL(/\/personnel\/[0-9a-f-]{36}$/);
  await expect(page.getByText("پدر آزمون")).toBeVisible();
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/personnel/new");
  await page.screenshot({
    path: "test-results/personnel-entry-mobile.png",
    fullPage: true,
  });

  // 5d. Bulk import: upload a Ministry-style CSV with one broken national
  //     code, correct it, preview again, import, and find both people.
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/personnel/import");
  await page.getByLabel("فایل کارمندان").setInputFiles({
    name: "staff-e2e.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      [
        "نام,نام خانوادگی,کد ملی,شماره پرسنلی",
        `گروهی,آزمون E2E,${E2E_IMPORT_NATIONAL_CODE},990001`,
        "اصلاحی,آزمون E2E,0,990002",
      ].join("\n")
    ),
  });
  await page.getByRole("button", { name: "بررسی فایل" }).click();
  await expect(page.getByText("ردیف فایل")).toBeVisible();
  await page.screenshot({ path: "test-results/personnel-import-desktop.png" });
  await page.setViewportSize({ width: 375, height: 812 });
  await page.screenshot({
    path: "test-results/personnel-import-mobile.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  // The correction must survive the second preview, which drops its row from
  // the rejected list, and still reach the import step.
  await page
    .getByLabel("کد ملی اصلاح‌شده ردیف 3")
    .fill(E2E_IMPORT_CORRECTED_NATIONAL_CODE);
  await page.getByRole("button", { name: "بررسی فایل" }).click();
  await page.getByRole("button", { name: "ورود ۲ نفر" }).click();
  await expect(page.getByText("نتیجه آخرین ورود")).toBeVisible();
  await expect(page.getByText(/ردیف‌های نیازمند اصلاح/)).toHaveCount(0);
  await page.goto(`/personnel?search=${encodeURIComponent("گروهی")}`);
  await expect(
    page.getByRole("link", { name: E2E_IMPORT_FULL_NAME }).first()
  ).toBeVisible();
  await page.goto(`/personnel?search=${encodeURIComponent("اصلاحی")}`);
  await expect(
    page.getByRole("link", { name: E2E_IMPORT_CORRECTED_FULL_NAME }).first()
  ).toBeVisible();

  // 6. The menu is grouped, its rows are tall and show the pointer cursor,
  //    and the admin pages no longer repeat the menu as a tab strip.
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  const firstRow = page.locator(".lg-sidebar-menu-button").first();
  await expect(firstRow).toBeVisible();
  const row = await firstRow.evaluate((el) => ({
    height: el.getBoundingClientRect().height,
    cursor: getComputedStyle(el).cursor,
  }));
  expect(row.cursor).toBe("pointer");
  expect(row.height).toBeGreaterThanOrEqual(40);
  await expect(
    page.locator(".lg-sidebar-group-label", { hasText: "مدیریت" })
  ).toBeVisible();

  await page.goto("/admin/users");
  await expect(page.locator('nav[aria-label="بخش مدیریت"]')).toHaveCount(0);

  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  const dockButton = page
    .locator('nav[aria-label="منوی پایین صفحه"] button')
    .first();
  await expect(dockButton).toBeVisible();
  expect(
    await dockButton.evaluate((el) => getComputedStyle(el).cursor)
  ).toBe("pointer");

  // 7. On phones the sheet closes from the physical right, and signing out
  //    asks first instead of dropping the session at once.
  await page.getByRole("button", { name: "منو" }).click();
  const sheetClose = page.locator(".lg-sheet-close");
  await expect(sheetClose).toBeVisible();
  const closeBox = await sheetClose.boundingBox();
  expect(closeBox!.x + closeBox!.width / 2).toBeGreaterThan(375 / 2);

  await page.getByRole("button", { name: /خروج از حساب/ }).click();
  const confirmLogout = page.getByRole("button", { name: "بله، خروج" });
  await expect(confirmLogout).toBeVisible();
  await page.getByRole("button", { name: "انصراف" }).click();
  await expect(confirmLogout).toBeHidden();
});
