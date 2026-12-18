import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hashPassword } from "@/core/auth/password";
import type { SessionUser } from "@/core/auth/types";
import { db, pool } from "@/core/db";
import { ingestionRuns, personnel, users } from "@/core/db/schema";
import { createPersonnel, updatePersonnel } from "@/modules/personnel";
import {
  importPersonnelFromCsv,
  previewPersonnelImport,
} from "@/modules/ingestion/personnel-import-service";

/** Build a national code that passes the real check-digit rule. */
function validNationalCode(base: string): string {
  const digits = base.padStart(9, "0").slice(0, 9);
  let sum = 0;
  for (let index = 0; index < 9; index += 1) {
    sum += Number(digits[index]) * (10 - index);
  }
  const remainder = sum % 11;
  const check = remainder < 2 ? remainder : 11 - remainder;
  return `${digits}${check}`;
}

const HEADER = [
  "نام",
  "نام خانوادگی",
  "کد ملی",
  "شماره پرسنلی",
  "مدرک تحصیلی",
];

function csv(rows: string[][]): string {
  return [HEADER, ...rows].map((row) => row.join(",")).join("\n");
}

describe("personnel import from a Ministry CSV", () => {
  const unique = String(Math.floor(100000 + Math.random() * 900000));
  const codeA = validNationalCode(`${unique}001`);
  const codeB = validNationalCode(`${unique}002`);
  const codeC = validNationalCode(`${unique}003`);
  const codeD = validNationalCode(`${unique}004`);
  const usedCodes = [codeA, codeB, codeC, codeD];
  const runIds: string[] = [];
  const userIds: string[] = [];

  let actor: SessionUser;

  const baseCsv = () =>
    csv([
      ["علی", "رضایی", codeA, "900001", "کارشناسی"],
      ["مریم", "احمدی", codeB, "900002", "کارشناسی ارشد"],
      ["ناقص", "کد ملی", "0", "900003", ""],
    ]);

  beforeAll(async () => {
    const [user] = await db
      .insert(users)
      .values({
        username: `import_spec_${unique}`,
        nationalCode: validNationalCode(`${unique}900`),
        mobile: `09123${unique}`,
        fullName: "کارشناس ورود داده آزمایشی",
        passwordHash: await hashPassword("Import!2026"),
        mustChangePassword: false,
        isActive: true,
      })
      .returning();
    userIds.push(user.id);

    actor = {
      id: user.id,
      username: user.username,
      nationalCode: user.nationalCode,
      mobile: user.mobile,
      fullName: user.fullName,
      mustChangePassword: false,
      roleKeys: ["hr_specialist"],
      permissions: ["personnel:view", "personnel:edit"],
    };
  });

  afterAll(async () => {
    await db
      .delete(personnel)
      .where(inArray(personnel.nationalCode, usedCodes));
    if (runIds.length > 0) {
      await db.delete(ingestionRuns).where(inArray(ingestionRuns.id, runIds));
    }
    if (userIds.length > 0) {
      await db.delete(users).where(inArray(users.id, userIds));
    }
    await pool.end();
  });

  it("previews the file without writing anything", async () => {
    const preview = await previewPersonnelImport(actor, { csv: baseCsv() });

    expect(preview.totalRows).toBe(3);
    expect(preview.accepted).toBe(2);
    expect(preview.newCount).toBe(2);
    expect(preview.existingCount).toBe(0);
    expect(preview.rejected).toHaveLength(1);
    expect(preview.rejected[0].reason).toContain("کد ملی");

    const saved = await db
      .select({ id: personnel.id })
      .from(personnel)
      .where(inArray(personnel.nationalCode, [codeA, codeB]));
    expect(saved).toHaveLength(0);
  });

  it("imports the valid rows and records the run", async () => {
    const outcome = await importPersonnelFromCsv(
      actor,
      { filename: "staff.xls", csv: baseCsv() },
      "127.0.0.1"
    );
    runIds.push(outcome.runId);

    expect(outcome.inserted).toBe(2);
    expect(outcome.updated).toBe(0);
    expect(outcome.rejected).toHaveLength(1);

    const [run] = await db
      .select()
      .from(ingestionRuns)
      .where(eq(ingestionRuns.id, outcome.runId));
    expect(run.insertedCount).toBe(2);
    expect(run.errorCount).toBe(1);
    expect(run.targetEntity).toBe("personnel");
    expect(run.filename).toBe("staff.xls");

    const [saved] = await db
      .select()
      .from(personnel)
      .where(eq(personnel.nationalCode, codeA));
    expect(saved.firstName).toBe("علی");
    expect(saved.personnelCode).toBe("900001");
    expect(saved.degree).toBe("کارشناسی");
    expect(saved.sourceMeta?.lastRunId).toBe(outcome.runId);
  });

  it("changes nothing when the same file is imported again", async () => {
    const outcome = await importPersonnelFromCsv(actor, { csv: baseCsv() });
    runIds.push(outcome.runId);

    expect(outcome.inserted).toBe(0);
    expect(outcome.updated).toBe(0);
    expect(outcome.skipped).toBe(2);
  });

  it("keeps a manual edit and refreshes the other fields", async () => {
    const [person] = await db
      .select()
      .from(personnel)
      .where(eq(personnel.nationalCode, codeA));
    await updatePersonnel(
      actor,
      person.id,
      { firstName: "اصلاح دستی" },
      "127.0.0.1"
    );

    const outcome = await importPersonnelFromCsv(actor, {
      csv: csv([
        ["علی", "رضایی", codeA, "900001", "دکتری"],
        ["مریم", "احمدی", codeB, "900002", "کارشناسی ارشد"],
      ]),
    });
    runIds.push(outcome.runId);

    expect(outcome.updated).toBe(1);
    expect(outcome.skipped).toBe(1);

    const [saved] = await db
      .select()
      .from(personnel)
      .where(eq(personnel.nationalCode, codeA));
    expect(saved.firstName).toBe("اصلاح دستی");
    expect(saved.degree).toBe("دکتری");
  });

  it("applies an operator's national-code correction", async () => {
    const preview = await previewPersonnelImport(actor, {
      csv: baseCsv(),
      corrections: { "4": codeC },
    });
    expect(preview.accepted).toBe(3);
    expect(preview.rejected).toHaveLength(0);

    const outcome = await importPersonnelFromCsv(actor, {
      csv: baseCsv(),
      corrections: { "4": codeC },
    });
    runIds.push(outcome.runId);

    expect(outcome.inserted).toBe(1);
    expect(outcome.rejected).toHaveLength(0);

    const [saved] = await db
      .select()
      .from(personnel)
      .where(eq(personnel.nationalCode, codeC));
    expect(saved.lastName).toBe("کد ملی");
  });

  it("reports a personnel-code conflict without aborting the batch", async () => {
    const outcome = await importPersonnelFromCsv(actor, {
      csv: csv([
        ["دوباره", "کارمند اول", codeD, "900001"],
        ["کارمند", "تازه", validNationalCode(`${unique}005`), "900005"],
      ]),
    });
    runIds.push(outcome.runId);
    usedCodes.push(validNationalCode(`${unique}005`));

    expect(outcome.inserted).toBe(1);
    expect(outcome.rejected).toHaveLength(1);
    expect(outcome.rejected[0].reason).toContain("شماره پرسنلی");
  });

  it("marks only filled fields as manual on create", async () => {
    const code = validNationalCode(`${unique}006`);
    usedCodes.push(code);

    const created = await createPersonnel(actor, {
      nationalCode: code,
      firstName: "خالی",
      lastName: "آزمون",
      degree: null,
      mobile: null,
      fatherName: null,
    });

    const overrides = created.sourceMeta?.manualOverrides ?? [];
    expect(overrides).toContain("nationalCode");
    expect(overrides).toContain("firstName");
    expect(overrides).not.toContain("degree");
    expect(overrides).not.toContain("mobile");
    expect(overrides).not.toContain("fatherName");
  });

  it("marks only fields that really changed on update", async () => {
    const [person] = await db
      .select()
      .from(personnel)
      .where(eq(personnel.nationalCode, codeB));

    const updated = await updatePersonnel(actor, person.id, {
      firstName: person.firstName,
      employmentStatus: person.employmentStatus,
      mobile: person.mobile,
      degree: "دکتری",
    });

    expect(updated.sourceMeta?.manualOverrides).toEqual(["degree"]);
  });
});
