import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import type { ROLE_TYPES } from "@/core/domain-constants";
import { db } from "@/core/db";
import { positionCatalog, teachingDisciplines } from "@/core/db/schema";
import { normalizePersianText } from "@/core/normalization";

type RoleType = (typeof ROLE_TYPES)[number];

export interface HrmHourTypeMapping {
  bucket: "obligated" | "non_obligated";
  code: number;
  label: string;
  isKnown: boolean;
}

/** Ministry HRM TeachingHourTypeCode mapping (full 10-item list) for assignment hour buckets. */
export const HRM_HOUR_TYPE_MAP: Readonly<
  Record<number, { bucket: "obligated" | "non_obligated"; label: string }>
> = {
  1: { bucket: "obligated", label: "موظف" },
  2: { bucket: "non_obligated", label: "غیر موظف تئوری" },
  4: { bucket: "non_obligated", label: "تدریس عوامل اجرایی" },
  5: { bucket: "non_obligated", label: "تجمیعی" },
  6: { bucket: "non_obligated", label: "غیر موظف اداری" },
  9: { bucket: "non_obligated", label: "سرپرستی" },
  11: { bucket: "non_obligated", label: "خرید خدمات" },
  12: { bucket: "non_obligated", label: "برون سپاری" },
  13: { bucket: "non_obligated", label: "کسرساعت موظف" },
  20: { bucket: "non_obligated", label: "نوبت دوم" },
};

export function mapHrmHourType(
  code: number | string | null | undefined,
  fallbackDesc?: string | null
): HrmHourTypeMapping {
  const numericCode = Number(code);
  const known = Number.isInteger(numericCode)
    ? HRM_HOUR_TYPE_MAP[numericCode]
    : undefined;
  if (known) {
    return {
      bucket: known.bucket,
      code: numericCode,
      label: known.label,
      isKnown: true,
    };
  }
  const cleanLabel = normalizePersianText(fallbackDesc ?? "") || `کد ${code ?? "نامشخص"}`;
  return {
    bucket: "non_obligated",
    code: Number.isFinite(numericCode) ? numericCode : -1,
    label: cleanLabel,
    isKnown: false,
  };
}

/** Canonical comparison key for Persian HRM labels (unifies ZWNJ, Arabic forms, and spacing). */
export function normalizeHrmCatalogKey(value: string | null | undefined): string {
  if (!value) return "";
  return normalizePersianText(value)
    .replace(/\u200c/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Spaceless key used to catch variants like "طراحی و دوخت" vs "طراحی ودوخت". */
export function compactHrmCatalogKey(value: string | null | undefined): string {
  return normalizeHrmCatalogKey(value).replace(/\s+/g, "");
}

/** Prefer teaching field; fall back to teaching group when field is blank (e.g. سرپرست بخش). */
export function resolveHrmDisciplineName(
  teachingFieldDesc: string | null | undefined,
  teachingGroupDesc: string | null | undefined
): string | null {
  const field = normalizeHrmCatalogKey(teachingFieldDesc);
  if (field) return field;
  const group = normalizeHrmCatalogKey(teachingGroupDesc);
  return group || null;
}

function shortHash(value: string): string {
  return createHash("sha1").update(value, "utf8").digest("hex").slice(0, 12);
}

export function buildHrmPositionCode(
  title: string,
  externalCode?: number | string | null
): string {
  const cleanCode =
    externalCode !== null && externalCode !== undefined
      ? String(externalCode).replace(/\D/g, "")
      : "";
  if (cleanCode && cleanCode !== "0" && cleanCode.length <= 30) {
    return `hrm_pos_${cleanCode}`;
  }
  return `hrm_pos_${shortHash(normalizeHrmCatalogKey(title))}`;
}

export function buildHrmDisciplineCode(
  name: string,
  externalCode?: number | string | null
): string {
  const cleanCode =
    externalCode !== null && externalCode !== undefined
      ? String(externalCode).replace(/\D/g, "")
      : "";
  if (cleanCode && cleanCode !== "0" && cleanCode.length <= 20) {
    return `hrm_disc_${cleanCode}`;
  }
  return `hrm_disc_${shortHash(normalizeHrmCatalogKey(name))}`;
}

export interface HrmPositionSpec {
  code: string;
  title: string;
  roleType: RoleType;
  defaultObligatedHours: string;
  requiresDiscipline: boolean;
}

/** Map a Ministry HRM position title to Payesh position_catalog attributes. */
export function inferHrmPositionSpec(
  rawTitle: string,
  externalCode?: number | string | null
): HrmPositionSpec {
  const title = normalizeHrmCatalogKey(rawTitle);
  const code = buildHrmPositionCode(title, externalCode);

  if (title.startsWith("معاون")) {
    return {
      code,
      title,
      roleType: "vice_principal",
      defaultObligatedHours: "36.00",
      requiresDiscipline: false,
    };
  }
  if (
    title.startsWith("مدیرآموزگار") ||
    title.startsWith("مدیر آموزگار") ||
    title.startsWith("مدیرمعلم") ||
    title.startsWith("مدیر معلم") ||
    title.startsWith("مدیر")
  ) {
    return {
      code,
      title,
      roleType: "principal",
      defaultObligatedHours: "36.00",
      requiresDiscipline: false,
    };
  }
  if (title.includes("پرورشی") || title.includes("امور تربیتی")) {
    return {
      code,
      title,
      roleType: "parvareshi_trainer",
      defaultObligatedHours: "24.00",
      requiresDiscipline: false,
    };
  }
  if (title.includes("مشاور")) {
    return {
      code,
      title,
      roleType: "counselor",
      defaultObligatedHours: "24.00",
      requiresDiscipline: false,
    };
  }
  if (
    title.startsWith("دبیر") ||
    title.startsWith("آموزگار") ||
    title.startsWith("هنرآموز") ||
    title.startsWith("استادکار") ||
    title.includes("معلم تربیت بدنی")
  ) {
    return {
      code,
      title,
      roleType: "teacher",
      defaultObligatedHours: "24.00",
      requiresDiscipline: true,
    };
  }
  if (
    title.startsWith("راهبر") ||
    title.startsWith("سرپرست") ||
    title.includes("تدارکات") ||
    title.includes("انباردار") ||
    title.includes("متصدی سایت")
  ) {
    return {
      code,
      title,
      roleType: "admin_staff",
      defaultObligatedHours: "36.00",
      requiresDiscipline: false,
    };
  }
  return {
    code,
    title,
    roleType: "other",
    defaultObligatedHours: "36.00",
    requiresDiscipline: false,
  };
}

export interface ExtractedHrmPositionInput {
  title: string;
  externalCode?: number | string | null;
}

export interface ExtractedHrmDisciplineInput {
  name: string;
  externalCode?: number | string | null;
  aliases?: string[];
}

export interface ExtractedHrmCatalogs {
  positions: ExtractedHrmPositionInput[];
  disciplines: ExtractedHrmDisciplineInput[];
}

interface RawEntityWrapper {
  entities?: Array<Record<string, unknown>>;
}

interface RawHrmUnitEntry {
  needHours?: RawEntityWrapper | null;
  signifDetails?: RawEntityWrapper | null;
}

export interface RawHrmFullPayload {
  units?: RawHrmUnitEntry[];
}

/** Extract unique positions and disciplines (including fallback groups) from an HRM export payload. */
export function extractHrmCatalogsFromPayload(
  payload: RawHrmFullPayload
): ExtractedHrmCatalogs {
  const positions = new Map<string, ExtractedHrmPositionInput>();
  const disciplines = new Map<
    string,
    { name: string; externalCode?: number | string | null; aliases: Set<string> }
  >();

  const registerPosition = (
    rawTitle: unknown,
    rawCode?: unknown
  ) => {
    const title = normalizeHrmCatalogKey(
      typeof rawTitle === "string" ? rawTitle : ""
    );
    if (!title) return;
    const prev = positions.get(title);
    const hasCode = rawCode !== null && rawCode !== undefined && String(rawCode) !== "0";
    if (!prev) {
      positions.set(title, {
        title,
        externalCode: hasCode ? (rawCode as number | string) : null,
      });
    } else if (!prev.externalCode && hasCode) {
      prev.externalCode = rawCode as number | string;
    }
  };

  const registerDiscipline = (
    rawField: unknown,
    rawGroup: unknown,
    rawFieldCode?: unknown,
    rawGroupCode?: unknown
  ) => {
    const field = normalizeHrmCatalogKey(
      typeof rawField === "string" ? rawField : ""
    );
    const group = normalizeHrmCatalogKey(
      typeof rawGroup === "string" ? rawGroup : ""
    );
    const name = resolveHrmDisciplineName(field, group);
    if (!name) return;

    const compact = compactHrmCatalogKey(name);
    const chosenCode = field ? rawFieldCode : rawGroupCode;
    const hasCode =
      chosenCode !== null && chosenCode !== undefined && String(chosenCode) !== "0";
    const existing = disciplines.get(compact);
    if (!existing) {
      const aliases = new Set<string>();
      if (typeof rawField === "string") {
        const trimmed = normalizePersianText(rawField);
        if (trimmed && trimmed !== name) aliases.add(trimmed);
      }
      if (field && group && group !== name) {
        aliases.add(group);
      }
      disciplines.set(compact, {
        name,
        externalCode: hasCode ? (chosenCode as number | string) : null,
        aliases,
      });
    } else {
      // Prefer the variant with cleaner spacing (more words) as canonical display name
      const nameParts = name.split(" ").length;
      const existingParts = existing.name.split(" ").length;
      if (nameParts > existingParts) {
        existing.aliases.add(existing.name);
        existing.name = name;
        existing.aliases.delete(name);
      } else if (name !== existing.name) {
        existing.aliases.add(name);
      }
      if (!existing.externalCode && hasCode) {
        existing.externalCode = chosenCode as number | string;
      }
      if (typeof rawField === "string") {
        const trimmed = normalizePersianText(rawField);
        if (trimmed && trimmed !== existing.name) existing.aliases.add(trimmed);
      }
      if (field && group && group !== existing.name) {
        existing.aliases.add(group);
      }
    }
  };

  for (const unit of payload.units ?? []) {
    for (const row of unit.signifDetails?.entities ?? []) {
      registerPosition(row.OrgPositionDescription, row.OrgPositionCode);
      registerDiscipline(
        row.TeachingFieldDescription,
        row.TeachingGroupDescription,
        row.TeachingFieldCode,
        row.TeachingGroupCode
      );
    }
    for (const row of unit.needHours?.entities ?? []) {
      registerPosition(row.OrgPositionDescription, null);
      registerDiscipline(
        row.TeachingFieldDescription,
        row.TeachingGroupDescription,
        row.TeachingFieldKey,
        row.TeachingGroupKey
      );
    }
  }

  return {
    positions: Array.from(positions.values()).sort((a, b) =>
      a.title.localeCompare(b.title, "fa")
    ),
    disciplines: Array.from(disciplines.values())
      .map((d) => ({
        name: d.name,
        externalCode: d.externalCode,
        aliases: Array.from(d.aliases),
      }))
      .sort((a, b) => a.name.localeCompare(b.name, "fa")),
  };
}

export interface EnsureHrmCatalogsResult {
  positionsInserted: number;
  positionsExisting: number;
  disciplinesInserted: number;
  disciplinesExisting: number;
  positionIdByTitle: Map<string, string>;
  disciplineIdByName: Map<string, string>;
}

/**
 * Idempotently ensures HRM positions and teaching disciplines exist in catalogs.
 * Reuses existing rows matching normalized title/name to avoid creating duplicate entries.
 */
export async function ensureHrmCatalogs(
  input: ExtractedHrmCatalogs
): Promise<EnsureHrmCatalogsResult> {
  const existingPositions = await db.select().from(positionCatalog);
  const posByTitle = new Map<string, typeof positionCatalog.$inferSelect>();
  const posByCode = new Map<string, typeof positionCatalog.$inferSelect>();
  for (const p of existingPositions) {
    posByTitle.set(normalizeHrmCatalogKey(p.title), p);
    posByCode.set(p.code, p);
  }

  const positionIdByTitle = new Map<string, string>();
  let positionsInserted = 0;
  let positionsExisting = 0;

  for (const item of input.positions) {
    const key = normalizeHrmCatalogKey(item.title);
    if (!key) continue;
    const spec = inferHrmPositionSpec(key, item.externalCode);
    const match = posByTitle.get(key) ?? posByCode.get(spec.code);
    if (match) {
      positionIdByTitle.set(key, match.id);
      positionsExisting += 1;
      continue;
    }

    const [created] = await db
      .insert(positionCatalog)
      .values({
        code: spec.code,
        title: spec.title,
        roleType: spec.roleType,
        defaultObligatedHours: spec.defaultObligatedHours,
        requiresDiscipline: spec.requiresDiscipline,
      })
      .onConflictDoNothing({ target: positionCatalog.code })
      .returning();

    if (created) {
      posByTitle.set(key, created);
      posByCode.set(created.code, created);
      positionIdByTitle.set(key, created.id);
      positionsInserted += 1;
    } else {
      const [reloaded] = await db
        .select()
        .from(positionCatalog)
        .where(eq(positionCatalog.code, spec.code))
        .limit(1);
      if (reloaded) {
        posByTitle.set(key, reloaded);
        posByCode.set(reloaded.code, reloaded);
        positionIdByTitle.set(key, reloaded.id);
        positionsExisting += 1;
      }
    }
  }

  const existingDisciplines = await db.select().from(teachingDisciplines);
  const discByName = new Map<string, typeof teachingDisciplines.$inferSelect>();
  const discByCompact = new Map<string, typeof teachingDisciplines.$inferSelect>();
  const discByCode = new Map<string, typeof teachingDisciplines.$inferSelect>();
  for (const d of existingDisciplines) {
    discByName.set(normalizeHrmCatalogKey(d.name), d);
    discByCompact.set(compactHrmCatalogKey(d.name), d);
    for (const alias of d.aliases ?? []) {
      const aliasCompact = compactHrmCatalogKey(alias);
      if (aliasCompact && !discByCompact.has(aliasCompact)) {
        discByCompact.set(aliasCompact, d);
      }
    }
    discByCode.set(d.code, d);
  }

  const disciplineIdByName = new Map<string, string>();
  let disciplinesInserted = 0;
  let disciplinesExisting = 0;

  for (const item of input.disciplines) {
    const key = normalizeHrmCatalogKey(item.name);
    if (!key) continue;
    const compact = compactHrmCatalogKey(key);
    const code = buildHrmDisciplineCode(key, item.externalCode);
    const match =
      discByName.get(key) ?? discByCompact.get(compact) ?? discByCode.get(code);
    if (match) {
      disciplineIdByName.set(key, match.id);
      disciplinesExisting += 1;
      continue;
    }

    const aliases = Array.from(
      new Set((item.aliases ?? []).map((a) => normalizePersianText(a)).filter(Boolean))
    );

    const [created] = await db
      .insert(teachingDisciplines)
      .values({
        code,
        name: key,
        aliases,
      })
      .onConflictDoNothing({ target: teachingDisciplines.code })
      .returning();

    if (created) {
      discByName.set(key, created);
      discByCompact.set(compact, created);
      discByCode.set(created.code, created);
      disciplineIdByName.set(key, created.id);
      disciplinesInserted += 1;
    } else {
      const [reloaded] = await db
        .select()
        .from(teachingDisciplines)
        .where(eq(teachingDisciplines.code, code))
        .limit(1);
      if (reloaded) {
        discByName.set(key, reloaded);
        discByCompact.set(compact, reloaded);
        discByCode.set(reloaded.code, reloaded);
        disciplineIdByName.set(key, reloaded.id);
        disciplinesExisting += 1;
      }
    }
  }

  return {
    positionsInserted,
    positionsExisting,
    disciplinesInserted,
    disciplinesExisting,
    positionIdByTitle,
    disciplineIdByName,
  };
}
