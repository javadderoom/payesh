import { inArray } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { db, pool } from "@/core/db";
import { positionCatalog, teachingDisciplines } from "@/core/db/schema";
import {
  ensureHrmCatalogs,
  extractHrmCatalogsFromPayload,
  inferHrmPositionSpec,
  mapHrmHourType,
  resolveHrmDisciplineName,
} from "@/modules/ingestion/hrm-catalogs";

describe("HRM catalog mapping & idempotent seeding", () => {
  const createdPositionIds: string[] = [];
  const createdDisciplineIds: string[] = [];

  afterAll(async () => {
    if (createdPositionIds.length > 0) {
      await db
        .delete(positionCatalog)
        .where(inArray(positionCatalog.id, createdPositionIds));
    }
    if (createdDisciplineIds.length > 0) {
      await db
        .delete(teachingDisciplines)
        .where(inArray(teachingDisciplines.id, createdDisciplineIds));
    }
    await pool.end();
  });

  it("maps all 10 Ministry HRM hour types accurately and flags unknown codes", () => {
    expect(mapHrmHourType(1)).toEqual({
      bucket: "obligated",
      code: 1,
      label: "موظف",
      isKnown: true,
    });
    const expectedNonObligated: Array<[number, string]> = [
      [2, "غیر موظف تئوری"],
      [4, "تدریس عوامل اجرایی"],
      [5, "تجمیعی"],
      [6, "غیر موظف اداری"],
      [9, "سرپرستی"],
      [11, "خرید خدمات"],
      [12, "برون سپاری"],
      [13, "کسرساعت موظف"],
      [20, "نوبت دوم"],
    ];
    for (const [code, label] of expectedNonObligated) {
      expect(mapHrmHourType(code)).toEqual({
        bucket: "non_obligated",
        code,
        label,
        isKnown: true,
      });
    }
    expect(mapHrmHourType(99, "نوع آزمایشی")).toEqual({
      bucket: "non_obligated",
      code: 99,
      label: "نوع آزمایشی",
      isKnown: false,
    });
  });

  it("falls back to TeachingGroupDescription when TeachingFieldDescription is empty", () => {
    expect(resolveHrmDisciplineName("ریاضی", "علوم پایه")).toBe("ریاضی");
    expect(resolveHrmDisciplineName("  ", "فناوری اطلاعات و ارتباطات")).toBe(
      "فناوری اطلاعات و ارتباطات"
    );
    expect(resolveHrmDisciplineName("", "")).toBeNull();
  });

  it("deduplicates spacing variants like طراحی و دوخت vs طراحی ودوخت and stores alias", () => {
    const extracted = extractHrmCatalogsFromPayload({
      units: [
        {
          needHours: {
            entities: [
              {
                OrgPositionDescription: "هنرآموز",
                TeachingFieldDescription: "",
                TeachingGroupDescription: "طراحی ودوخت",
                TeachingGroupKey: 55,
              },
              {
                OrgPositionDescription: "هنرآموز",
                TeachingFieldDescription: "طراحی و دوخت",
                TeachingGroupDescription: "طراحی ودوخت",
                TeachingFieldKey: 91210,
              },
            ],
          },
        },
      ],
    });
    expect(extracted.disciplines).toHaveLength(1);
    expect(extracted.disciplines[0].name).toBe("طراحی و دوخت");
    expect(extracted.disciplines[0].aliases).toContain("طراحی ودوخت");
  });

  it("classifies representative HRM position titles to Payesh role specs", () => {
    expect(inferHrmPositionSpec("دبیر", 101)).toMatchObject({
      code: "hrm_pos_101",
      roleType: "teacher",
      requiresDiscipline: true,
      defaultObligatedHours: "24.00",
    });
    expect(inferHrmPositionSpec("هنرآموز")).toMatchObject({
      roleType: "teacher",
      requiresDiscipline: true,
    });
    expect(inferHrmPositionSpec("مدیرآموزگار")).toMatchObject({
      roleType: "principal",
      requiresDiscipline: false,
      defaultObligatedHours: "36.00",
    });
    expect(inferHrmPositionSpec("معاون آموزشی مدرسه")).toMatchObject({
      roleType: "vice_principal",
      requiresDiscipline: false,
    });
    expect(inferHrmPositionSpec("مربی پرورشی و امور فرهنگی")).toMatchObject({
      roleType: "parvareshi_trainer",
      requiresDiscipline: false,
    });
    expect(inferHrmPositionSpec("مشاور مدرسه")).toMatchObject({
      roleType: "counselor",
      requiresDiscipline: false,
    });
    expect(inferHrmPositionSpec("سرپرست بخش")).toMatchObject({
      roleType: "admin_staff",
      requiresDiscipline: false,
    });
    expect(inferHrmPositionSpec("خدمتگزار")).toMatchObject({
      roleType: "other",
      requiresDiscipline: false,
    });
  });

  it("extracts unique catalogs from payload and seeds them idempotently", async () => {
    const suffix = Math.floor(100000 + Math.random() * 900000);
    const posTitle = `دبیر آزمایشی ${suffix}`;
    const discName = `رشته آزمایشی ${suffix}`;
    const groupFallback = `گروه آزمایشی ${suffix}`;

    const extracted = extractHrmCatalogsFromPayload({
      units: [
        {
          signifDetails: {
            entities: [
              {
                OrgPositionDescription: posTitle,
                OrgPositionCode: `99${suffix}`,
                TeachingFieldDescription: discName,
                TeachingFieldCode: `88${suffix}`,
                TeachingGroupDescription: `گروه بالادست ${suffix}`,
                TeachingGroupCode: `77${suffix}`,
              },
            ],
          },
          needHours: {
            entities: [
              {
                OrgPositionDescription: `سرپرست بخش آزمایشی ${suffix}`,
                TeachingFieldDescription: "",
                TeachingGroupDescription: groupFallback,
                TeachingGroupKey: `66${suffix}`,
              },
            ],
          },
        },
      ],
    });

    expect(extracted.positions).toHaveLength(2);
    expect(extracted.disciplines).toHaveLength(2);

    const first = await ensureHrmCatalogs(extracted);
    expect(first.positionsInserted).toBe(2);
    expect(first.disciplinesInserted).toBe(2);

    createdPositionIds.push(...first.positionIdByTitle.values());
    createdDisciplineIds.push(...first.disciplineIdByName.values());

    // Running again must insert nothing and resolve the exact same IDs
    const second = await ensureHrmCatalogs(extracted);
    expect(second.positionsInserted).toBe(0);
    expect(second.positionsExisting).toBe(2);
    expect(second.disciplinesInserted).toBe(0);
    expect(second.disciplinesExisting).toBe(2);
    expect(second.positionIdByTitle.get(posTitle)).toBe(
      first.positionIdByTitle.get(posTitle)
    );
    expect(second.disciplineIdByName.get(groupFallback)).toBe(
      first.disciplineIdByName.get(groupFallback)
    );
  });
});
