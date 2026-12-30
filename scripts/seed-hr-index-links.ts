import { and, eq, isNull } from "drizzle-orm";
import { db, pool } from "@/core/db";
import { positionCatalog } from "@/core/db/schema/catalogs";
import { hrIndexes, type HrIndexQuotaScope } from "@/core/db/schema/hr-indexes";
import { normalizePersianText } from "@/core/normalization";

interface SeedLinkRule {
  match: RegExp;
  unit: "person" | "hour";
  roleTypes: string[];
  positionTitles: string[];
  effectiveRatio: string;
  quotaScope: HrIndexQuotaScope;
}

const RULES: SeedLinkRule[] = [
  {
    match: /مشاور مدارس/,
    unit: "person",
    roleTypes: ["counselor"],
    positionTitles: [],
    effectiveRatio: "80.00",
    quotaScope: "all",
  },
  {
    match: /معاون\/مربی پرورشی/,
    unit: "person",
    roleTypes: ["parvareshi_trainer"],
    positionTitles: ["معاون پرورشی و فرهنگی مدرسه"],
    effectiveRatio: "80.00",
    quotaScope: "all",
  },
  {
    match: /مراقب سلامت مدارس/,
    unit: "person",
    roleTypes: [],
    positionTitles: ["مراقب سلامت مدارس"],
    effectiveRatio: "80.00",
    quotaScope: "all",
  },
  {
    match: /عوامل اجرائی مدارس/,
    unit: "person",
    roleTypes: [],
    positionTitles: [
      "معاون آموزشی مدرسه",
      "معاون اجرایی مدارس",
      "معاون فنی و مهارتی",
      "سرپرست بخش",
    ],
    effectiveRatio: "80.00",
    quotaScope: "all",
  },
  {
    match: /مدیر غیردولتی/,
    unit: "person",
    roleTypes: ["principal"],
    positionTitles: [],
    effectiveRatio: "80.00",
    quotaScope: "non_public",
  },
  {
    match: /غیرموظف گروه معلم/,
    unit: "hour",
    roleTypes: ["teacher"],
    positionTitles: [],
    effectiveRatio: "80.00",
    quotaScope: "non_obligated",
  },
];

async function main() {
  const positions = await db.select().from(positionCatalog);
  const posIdByTitle = new Map(
    positions.map((p) => [normalizePersianText(p.title), p.id])
  );

  const rows = await db
    .select()
    .from(hrIndexes)
    .where(isNull(hrIndexes.deletedAt));

  let updatedCount = 0;
  for (const row of rows) {
    if (
      (row.linkedPositionIds?.length ?? 0) > 0 ||
      (row.linkedRoleTypes?.length ?? 0) > 0
    ) {
      continue;
    }
    const normTitle = normalizePersianText(row.title);
    const rule = RULES.find((r) => r.unit === row.unit && r.match.test(normTitle));
    if (!rule) continue;

    const positionIds = rule.positionTitles
      .map((t) => posIdByTitle.get(normalizePersianText(t)))
      .filter((id): id is string => Boolean(id));

    await db
      .update(hrIndexes)
      .set({
        linkedPositionIds: positionIds,
        linkedRoleTypes: rule.roleTypes,
        effectiveRatio: rule.effectiveRatio,
        quotaScope: rule.quotaScope,
        updatedAt: new Date(),
      })
      .where(and(eq(hrIndexes.id, row.id), isNull(hrIndexes.deletedAt)));

    updatedCount += 1;
    console.log(
      `Linked "${row.title}" -> roles=${JSON.stringify(rule.roleTypes)}, positions=${positionIds.length}, ratio=${rule.effectiveRatio}%, scope=${rule.quotaScope}`
    );
  }

  console.log(`Done. Updated ${updatedCount} hr_indexes rows.`);
  await pool.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
