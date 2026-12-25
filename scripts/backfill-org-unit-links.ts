// Idempotent backfill for org_units annex parent links and newly added HRM facility fields.
// Reads local-data/1405-chamestan/org-units-raw.json (gitignored) without touching manualOverrides.
// Usage: npx tsx --env-file=.env scripts/backfill-org-unit-links.ts
import { readFileSync } from "node:fs";
import { eq, isNull } from "drizzle-orm";
import { db } from "../src/core/db";
import { orgUnits } from "../src/core/db/schema";
import { normalizePersianText } from "../src/core/normalization";

const ZERO_UUID = "00000000-0000-0000-0000-000000000000";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function cleanUuid(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim().toLowerCase();
  if (!UUID_RE.test(trimmed) || trimmed === ZERO_UUID) return null;
  return trimmed;
}

function cleanInt(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? Math.trunc(n) : 0;
}

function cleanBool(value: unknown): boolean {
  return value === true || value === 1 || value === "1" || value === "true";
}

function cleanText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const normalized = normalizePersianText(value);
  return normalized && normalized !== "_" ? normalized.slice(0, 64) : null;
}

async function main() {
  const raw = JSON.parse(
    readFileSync("local-data/1405-chamestan/org-units-raw.json", "utf8")
  ) as { items?: Record<string, unknown>[] };
  const items = Array.isArray(raw.items) ? raw.items : [];

  const existing = await db
    .select()
    .from(orgUnits)
    .where(isNull(orgUnits.deletedAt));
  const byExtKey = new Map(
    existing
      .filter((u) => Boolean(u.externalKey))
      .map((u) => [u.externalKey!.toLowerCase(), u])
  );
  const byCode = new Map(existing.map((u) => [u.unitCode, u]));

  let fieldsUpdated = 0;
  let linksUpdated = 0;

  for (const item of items) {
    const extKey = cleanUuid(item.Key);
    const code = item.Code !== undefined && item.Code !== null ? String(item.Code).trim() : "";
    const row = (extKey && byExtKey.get(extKey)) || byCode.get(code);
    if (!row) continue;

    const overrides = new Set(row.sourceMeta?.manualOverrides ?? []);
    const patch: Partial<typeof orgUnits.$inferInsert> = {};

    const depKey = cleanUuid(item.DependencyParentKey);
    if (depKey && !overrides.has("dependencyParentKey") && row.dependencyParentKey !== depKey) {
      patch.dependencyParentKey = depKey;
      row.dependencyParentKey = depKey;
    }

    const subModality = cleanText(item.EduUnitSubModalityDesc);
    if (subModality && !overrides.has("subModality") && row.subModality !== subModality) {
      patch.subModality = subModality;
    }

    const classrooms = cleanInt(item.Old_ClassRoomsCount);
    if (!overrides.has("classroomCount") && row.classroomCount !== classrooms) {
      patch.classroomCount = classrooms;
    }

    const computerRooms = cleanInt(item.Old_Computerrooms);
    if (!overrides.has("computerRoomCount") && row.computerRoomCount !== computerRooms) {
      patch.computerRoomCount = computerRooms;
    }

    const isShahed = cleanBool(item.Old_Shahed);
    if (!overrides.has("isShahed") && row.isShahed !== isShahed) {
      patch.isShahed = isShahed;
    }

    const isQuranic = cleanBool(item.Old_MadaresGhorani);
    if (!overrides.has("isQuranic") && row.isQuranic !== isQuranic) {
      patch.isQuranic = isQuranic;
    }

    if (Object.keys(patch).length > 0) {
      await db.update(orgUnits).set(patch).where(eq(orgUnits.id, row.id));
      fieldsUpdated += 1;
    }
  }

  for (const row of existing) {
    if (!row.dependencyParentKey) continue;
    const overrides = new Set(row.sourceMeta?.manualOverrides ?? []);
    if (overrides.has("parentSchoolId")) continue;
    const parent = byExtKey.get(row.dependencyParentKey.toLowerCase());
    if (parent && parent.id !== row.id && row.parentSchoolId !== parent.id) {
      await db
        .update(orgUnits)
        .set({ parentSchoolId: parent.id })
        .where(eq(orgUnits.id, row.id));
      linksUpdated += 1;
    }
  }

  console.log(`Backfill complete: ${fieldsUpdated} units updated with facility/subModality fields, ${linksUpdated} annexes linked to parent schools.`);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
