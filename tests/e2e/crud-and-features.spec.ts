import { expect, test, type Page } from "@playwright/test";
import {
  E2E_ADMIN,
  E2E_ANNEX_UNIT_CODE,
  E2E_ANNEX_UNIT_NAME,
  E2E_CRUD_PERSONNEL_FULL_NAME,
  E2E_CRUD_PERSONNEL_NATIONAL_CODE,
  E2E_PARENT_UNIT_CODE,
  E2E_PARENT_UNIT_NAME,
} from "./test-data";

/** Sign in with whichever password is active (handles standalone runs too). */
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

test("full CRUD lifecycles for org units, personnel, assignments, catalogs and reports", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await signInAsAdmin(page);

  // 1. Org units: create parent school -> create linked annex -> edit (check activityStatus kept)
  //    -> archive annex -> view archived -> restore annex.
  await page.goto("/org-units/new");
  await page.getByLabel("کد واحد").fill(E2E_PARENT_UNIT_CODE);
  await page.getByLabel("نام واحد").fill(E2E_PARENT_UNIT_NAME);
  await page.getByRole("button", { name: "ثبت واحد" }).click();
  await expect(page).toHaveURL(/\/org-units\/[0-9a-f-]{36}$/);
  const parentUrl = page.url();
  await expect(
    page.getByRole("heading", { name: E2E_PARENT_UNIT_NAME })
  ).toBeVisible();

  await page.goto("/org-units/new");
  await page.getByLabel("کد واحد").fill(E2E_ANNEX_UNIT_CODE);
  await page.getByLabel("نام واحد").fill(E2E_ANNEX_UNIT_NAME);
  await page.getByRole("combobox", { name: /مدرسه مادر/ }).click();
  await page.getByRole("searchbox").fill(E2E_PARENT_UNIT_CODE);
  await page.getByRole("option", { name: new RegExp(E2E_PARENT_UNIT_NAME) }).click();
  await page.getByLabel("تعداد کلاس").fill("6");
  await page.getByRole("button", { name: "ثبت واحد" }).click();
  await expect(page).toHaveURL(/\/org-units\/[0-9a-f-]{36}$/);
  const annexUrl = page.url();

  // Annex links to parent school, and parent school lists annex.
  await expect(
    page.getByRole("link", { name: new RegExp(E2E_PARENT_UNIT_NAME) })
  ).toBeVisible();
  await expect(page.getByText("کلاس درس: ۶")).toBeVisible();
  await page.goto(parentUrl);
  await expect(
    page.getByRole("link", { name: new RegExp(E2E_ANNEX_UNIT_NAME) })
  ).toBeVisible();

  // Edit annex and confirm activityStatus is preserved (not wiped to null / "—").
  await page.goto(annexUrl);
  await page.getByRole("link", { name: /ویرایش واحد/ }).click();
  await page.getByLabel("تعداد کلاس").fill("8");
  await page.getByRole("button", { name: "ذخیره تغییرات" }).click();
  await expect(page).toHaveURL(annexUrl);
  await expect(page.getByText("کلاس درس: ۸")).toBeVisible();
  await expect(page.getByText("شرح وضعیت فعالیت").locator("..")).toContainText(
    "فعال"
  );

  // Archive annex -> appears under archived filter -> restore it.
  await page.getByRole("button", { name: "بایگانی واحد" }).click();
  await page.getByRole("button", { name: "تأیید بایگانی" }).click();
  await expect(page).toHaveURL(/\/org-units$/);
  await page.goto(
    `/org-units?status=archived&search=${encodeURIComponent(E2E_ANNEX_UNIT_CODE)}`
  );
  await expect(page.getByText(E2E_ANNEX_UNIT_NAME).first()).toBeVisible();
  await page.getByRole("button", { name: "بازیابی" }).first().click();
  await expect(page.getByText("واحد سازمانی بازیابی شد.")).toBeVisible();
  await page.goto(
    `/org-units?search=${encodeURIComponent(E2E_ANNEX_UNIT_CODE)}`
  );
  await expect(
    page.getByRole("link", { name: E2E_ANNEX_UNIT_NAME }).first()
  ).toBeVisible();

  // 2. Personnel: create -> edit -> add assignment -> edit assignment
  //    -> blocked archive while active -> delete assignment -> archive personnel.
  await page.goto("/personnel/new");
  await page.getByLabel("نام", { exact: true }).fill("چرخه");
  await page.getByLabel("نام خانوادگی").fill("آزمون E2E");
  await page.getByLabel("کد ملی").fill(E2E_CRUD_PERSONNEL_NATIONAL_CODE);
  await page.getByLabel("ایمیل").fill("crud-e2e@example.com");
  await page.getByLabel("کد پستی").fill("4641112345");
  await page.getByRole("button", { name: "ثبت پرسنل" }).click();
  await expect(page).toHaveURL(/\/personnel\/[0-9a-f-]{36}$/);
  const personUrl = page.url();
  await expect(
    page.getByRole("heading", { name: E2E_CRUD_PERSONNEL_FULL_NAME })
  ).toBeVisible();
  await expect(page.getByText("crud-e2e@example.com")).toBeVisible();
  await expect(page.getByText("4641112345")).toBeVisible();

  // Edit personnel profile.
  await page.getByRole("link", { name: /ویرایش مشخصات/ }).click();
  await page.getByLabel("نام پدر").fill("پدر چرخه");
  await page.getByRole("button", { name: "ذخیره تغییرات" }).click();
  await expect(page).toHaveURL(personUrl);
  await expect(page.getByText("پدر چرخه")).toBeVisible();

  // Add assignment via popup with searchable Select.
  await page.getByRole("button", { name: "افزودن ابلاغ" }).click();
  const addDialog = page.getByRole("dialog");
  await addDialog.getByRole("combobox", { name: "واحد سازمانی" }).click();
  await page.getByRole("searchbox").fill(E2E_PARENT_UNIT_NAME);
  await page.getByRole("option", { name: E2E_PARENT_UNIT_NAME }).click();
  await addDialog.getByRole("combobox", { name: "نوع نقش" }).click();
  await page.getByRole("option", { name: "مدیر" }).click();
  await addDialog.getByLabel("ساعت موظف").fill("12");
  await addDialog.getByRole("button", { name: "ثبت ابلاغ‌ها" }).click();
  await expect(page.getByText("ابلاغ‌ها ثبت شدند.")).toBeVisible();
  await expect(page.getByText("۱۲ ساعت").first()).toBeVisible();

  // Edit assignment hours 12 -> 18.
  await page.locator("table").getByRole("button", { name: "ویرایش" }).first().click();
  const editDialog = page.getByRole("dialog");
  await editDialog.getByLabel("ساعت موظف").fill("18");
  await editDialog.getByRole("button", { name: "ذخیره تغییرات" }).click();
  await expect(page.getByText("ابلاغ ویرایش شد.")).toBeVisible();
  await expect(page.getByText("۱۸ ساعت").first()).toBeVisible();

  // Archiving must be blocked while an active assignment exists.
  await page.getByRole("button", { name: "بایگانی پرونده" }).click();
  await page.getByRole("button", { name: "تأیید بایگانی" }).click();
  await expect(
    page.getByText(/امکان بایگانی پرسنل وجود ندارد.*ابلاغ فعال/)
  ).toBeVisible();
  await expect(page).toHaveURL(personUrl);

  // Delete assignment via in-app confirmation dialog, then archive personnel cleanly.
  await page.locator("table").getByRole("button", { name: "حذف" }).first().click();
  await page.getByRole("button", { name: "تأیید حذف" }).click();
  await expect(page.getByText("ابلاغ حذف شد.")).toBeVisible();
  await page.getByRole("button", { name: "بایگانی پرونده" }).click();
  await page.getByRole("button", { name: "تأیید بایگانی" }).click();
  await expect(page).toHaveURL(/\/personnel$/);
  await page.goto(
    `/personnel?search=${encodeURIComponent(E2E_CRUD_PERSONNEL_NATIONAL_CODE)}`
  );
  await expect(
    page.getByText("پرونده‌ای مطابق فیلترها پیدا نشد.")
  ).toBeVisible();

  // 3. Catalogs: navigate via sidebar sub-routes (no in-page tabs) and verify system badge inline-flex wrapper.
  await page.goto("/admin/catalogs");
  await expect(page).toHaveURL(/\/admin\/catalogs\/years$/);
  await expect(page.getByRole("tablist")).toHaveCount(0);
  await page.getByRole("button", { name: "سمت‌ها" }).click();
  await expect(page).toHaveURL(/\/admin\/catalogs\/positions$/);
  await expect(page.getByRole("columnheader", { name: "عنوان سمت" })).toBeVisible();
  await page.getByRole("button", { name: "رشته‌های تدریس" }).click();
  await expect(page).toHaveURL(/\/admin\/catalogs\/disciplines$/);
  await expect(page.getByRole("columnheader", { name: "نام رشته" })).toBeVisible();
  await page.getByRole("button", { name: "مقادیر پایه" }).click();
  await expect(page).toHaveURL(/\/admin\/catalogs\/lookups$/);
  await page.getByRole("combobox", { name: "دسته‌بندی مقادیر پایه" }).click();
  await page.getByRole("searchbox").fill("نوع واحد");
  await page.getByRole("option", { name: /نوع واحد سازمانی/ }).click();
  const sysBadge = page.getByText("سیستمی").first();
  await expect(sysBadge).toBeVisible();
  expect(
    await sysBadge.evaluate((el) => getComputedStyle(el.parentElement!).display)
  ).toBe("inline-flex");

  // 4. Reports: run query and verify Excel download works.
  await page.goto("/reports");
  await page.getByRole("button", { name: "اجرای گزارش" }).click();
  await expect(page.locator("table tbody tr").first()).toBeVisible();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: /خروجی Excel/ }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/\.xlsx$/);
});
