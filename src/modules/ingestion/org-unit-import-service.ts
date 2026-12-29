import { randomUUID } from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import { withAudit } from "@/core/audit/with-audit";
import type { SessionUser } from "@/core/auth/types";
import { db } from "@/core/db";
import {
  academicYears,
  ingestionRuns,
  orgUnits,
  personnel,
  positionCatalog,
  teachingDisciplines,
  unitStaffingNeeds,
} from "@/core/db/schema";
import {
  NotFoundError,
  requirePermission,
  ValidationError,
} from "@/core/rbac/permissions";
import {
  compactHrmCatalogKey,
  ensureHrmCatalogs,
  extractHrmCatalogsFromPayload,
} from "./hrm-catalogs";
import { analyzePayload, detectHrmJsonFormat } from "./org-unit-import-parser";
import {
  cleanCode,
  type HrmImportFormat,
  type OrgUnitImportInput,
  type OrgUnitImportOutcome,
  type OrgUnitImportPreview,
  type OrgUnitImportScope,
  type UnmatchedAssignmentSample,
} from "./org-unit-import-types";
import {
  findExistingUnit,
  upsertOrgUnitsAndAnnexLinks,
  upsertSignifAssignments,
  upsertStaffingNeeds,
} from "./org-unit-import-writers";

export {
  detectHrmJsonFormat,
  type HrmImportFormat,
  type OrgUnitImportInput,
  type OrgUnitImportOutcome,
  type OrgUnitImportPreview,
  type OrgUnitImportScope,
  type UnmatchedAssignmentSample,
};

/** Preview an HRM org-unit or full-report JSON import without writing to the database. */
export async function previewOrgUnitImport(
  actor: SessionUser | null | undefined,
  input: OrgUnitImportInput
): Promise<OrgUnitImportPreview> {
  requirePermission(actor, "org_units:edit");
  const analyzed = analyzePayload(input);
  const includeAssignments = input.includeAssignments ?? true;

  if (analyzed.format === "units_full" && !input.academicYearId) {
    throw new ValidationError("برای ورود گزارش کامل، انتخاب سال تحصیلی الزامی است.");
  }

  const existingUnits = await db
    .select()
    .from(orgUnits)
    .where(isNull(orgUnits.deletedAt));
  const unitByExtKey = new Map<string, typeof orgUnits.$inferSelect>();
  const unitByCode = new Map<string, typeof orgUnits.$inferSelect>();
  for (const u of existingUnits) {
    if (u.externalKey) unitByExtKey.set(u.externalKey.toLowerCase(), u);
    unitByCode.set(u.unitCode, u);
  }

  let newUnitsCount = 0;
  let existingUnitsCount = 0;
  for (const unit of analyzed.units) {
    if (findExistingUnit(unit, unitByExtKey, unitByCode)) {
      existingUnitsCount += 1;
    } else {
      newUnitsCount += 1;
    }
  }

  let newNeedRows = 0;
  let existingNeedRows = 0;
  let matchedSignifRows = 0;
  let unmatchedSignifRows = 0;
  let missingPersonnelCodeSignifRows = 0;
  const unmatchedPersonnelSample: UnmatchedAssignmentSample[] = [];

  if (analyzed.format === "units_full" && input.academicYearId) {
    const [year] = await db
      .select({ id: academicYears.id })
      .from(academicYears)
      .where(eq(academicYears.id, input.academicYearId))
      .limit(1);
    if (!year) throw new NotFoundError("سال تحصیلی یافت نشد.");

    const existingNeeds = await db
      .select({ externalKey: unitStaffingNeeds.externalKey })
      .from(unitStaffingNeeds)
      .where(
        and(
          eq(unitStaffingNeeds.academicYearId, input.academicYearId),
          isNull(unitStaffingNeeds.deletedAt)
        )
      );
    const needKeys = new Set(
      existingNeeds
        .map((n) => n.externalKey)
        .filter((k): k is string => Boolean(k))
    );
    for (const need of analyzed.needs) {
      if (needKeys.has(need.externalKey)) existingNeedRows += 1;
      else newNeedRows += 1;
    }

    if (includeAssignments && analyzed.signifs.length > 0) {
      const existingPersonnel = await db
        .select({ personnelCode: personnel.personnelCode })
        .from(personnel)
        .where(isNull(personnel.deletedAt));
      const personnelCodes = new Set(
        existingPersonnel
          .map((p) => (p.personnelCode ? cleanCode(p.personnelCode, 32).replace(/\D/g, "") : ""))
          .filter(Boolean)
      );
      for (const s of analyzed.signifs) {
        if (!s.personnelCode) {
          missingPersonnelCodeSignifRows += 1;
          if (unmatchedPersonnelSample.length < 20) {
            unmatchedPersonnelSample.push({
              unitCode: s.unitCode,
              fullName: s.fullName,
              personnelCode: "—",
              reason: "missing_personnel_code",
            });
          }
        } else if (personnelCodes.has(s.personnelCode)) {
          matchedSignifRows += 1;
        } else {
          unmatchedSignifRows += 1;
          if (unmatchedPersonnelSample.length < 20) {
            unmatchedPersonnelSample.push({
              unitCode: s.unitCode,
              fullName: s.fullName,
              personnelCode: s.personnelCode,
              reason: "personnel_not_found",
            });
          }
        }
      }
    }
  }

  return {
    format: analyzed.format,
    totalUnits: analyzed.units.length,
    newUnitsCount,
    existingUnitsCount,
    totalNeedRows: analyzed.needs.length + (input.skipZeroHours ?? true ? analyzed.zeroNeedCount : 0),
    acceptedNeedRows: analyzed.needs.length,
    skippedZeroNeedRows: input.skipZeroHours ?? true ? analyzed.zeroNeedCount : 0,
    newNeedRows,
    existingNeedRows,
    totalSignifRows: includeAssignments ? analyzed.signifs.length : 0,
    matchedSignifRows,
    unmatchedSignifRows,
    missingPersonnelCodeSignifRows,
    unmatchedPersonnelSample,
    warnings: analyzed.warnings,
  };
}

/**
 * Import an HRM org-units-raw.json or all-units-full.json payload transactionally.
 * Records an ingestion_runs entry and an append-only audit log event.
 */
export async function importOrgUnitsFromJson(
  actor: SessionUser | null | undefined,
  input: OrgUnitImportInput,
  ipAddress?: string
): Promise<OrgUnitImportOutcome> {
  requirePermission(actor, "org_units:edit");
  const analyzed = analyzePayload(input);
  const includeAssignments = input.includeAssignments ?? true;
  const skipZeroHours = input.skipZeroHours ?? true;
  const isFullFormat = analyzed.format === "units_full";

  if (isFullFormat && !input.academicYearId) {
    throw new ValidationError("برای ورود گزارش کامل، انتخاب سال تحصیلی الزامی است.");
  }

  if (isFullFormat && input.academicYearId) {
    const [year] = await db
      .select({ id: academicYears.id })
      .from(academicYears)
      .where(eq(academicYears.id, input.academicYearId))
      .limit(1);
    if (!year) throw new NotFoundError("سال تحصیلی یافت نشد.");
  }

  let positionIdByTitle = new Map<string, string>();
  const positionRoleById = new Map<string, (typeof positionCatalog.$inferSelect)["roleType"]>();
  const disciplineIdByCompact = new Map<string, string>();

  if (isFullFormat && analyzed.rawFullPayload) {
    const catalogResult = await ensureHrmCatalogs(
      extractHrmCatalogsFromPayload(analyzed.rawFullPayload)
    );
    positionIdByTitle = catalogResult.positionIdByTitle;

    const allPos = await db
      .select({ id: positionCatalog.id, roleType: positionCatalog.roleType })
      .from(positionCatalog);
    for (const p of allPos) positionRoleById.set(p.id, p.roleType);

    const allDisc = await db
      .select({
        id: teachingDisciplines.id,
        name: teachingDisciplines.name,
        aliases: teachingDisciplines.aliases,
      })
      .from(teachingDisciplines);
    for (const d of allDisc) {
      disciplineIdByCompact.set(compactHrmCatalogKey(d.name), d.id);
      for (const alias of d.aliases ?? []) {
        const aliasKey = compactHrmCatalogKey(alias);
        if (aliasKey && !disciplineIdByCompact.has(aliasKey)) {
          disciplineIdByCompact.set(aliasKey, d.id);
        }
      }
    }
  }

  const runId = randomUUID();

  return withAudit(
    async (tx) => {
      const { unitByExtKey, unitByCode, unitsInserted, unitsUpdated, unitsSkipped } =
        await upsertOrgUnitsAndAnnexLinks(tx, {
          units: analyzed.units,
          isFullFormat,
          runId,
          actorId: actor.id,
        });

      let needsInserted = 0;
      let needsUpdated = 0;
      let needsSkipped = 0;
      let assignmentsInserted = 0;
      let assignmentsUpdated = 0;
      let assignmentsSkipped = 0;
      let assignmentsUnmatched = 0;
      let assignmentsMissingPersonnelCode = 0;

      if (isFullFormat && input.academicYearId) {
        const needRes = await upsertStaffingNeeds(tx, {
          needs: analyzed.needs,
          yearId: input.academicYearId,
          runId,
          actorId: actor.id,
          unitByExtKey,
          unitByCode,
          positionIdByTitle,
          positionRoleById,
          disciplineIdByCompact,
        });
        needsInserted = needRes.needsInserted;
        needsUpdated = needRes.needsUpdated;
        needsSkipped = needRes.needsSkipped;

        if (includeAssignments) {
          const asgRes = await upsertSignifAssignments(tx, {
            signifs: analyzed.signifs,
            yearId: input.academicYearId,
            runId,
            actorId: actor.id,
            unitByExtKey,
            unitByCode,
            positionIdByTitle,
            positionRoleById,
            disciplineIdByCompact,
          });
          assignmentsInserted = asgRes.assignmentsInserted;
          assignmentsUpdated = asgRes.assignmentsUpdated;
          assignmentsSkipped = asgRes.assignmentsSkipped;
          assignmentsUnmatched = asgRes.assignmentsUnmatched;
          assignmentsMissingPersonnelCode = asgRes.assignmentsMissingPersonnelCode;
        }
      }

      const totalInserted = unitsInserted + needsInserted + assignmentsInserted;
      const totalUpdated = unitsUpdated + needsUpdated + assignmentsUpdated;
      const totalErrors = assignmentsUnmatched + assignmentsMissingPersonnelCode;
      const needsZeroSkipped = skipZeroHours ? analyzed.zeroNeedCount : 0;

      await tx.insert(ingestionRuns).values({
        id: runId,
        sourceType: "automated_connector",
        mode: "partial",
        targetEntity: "org_units",
        filename: input.filename?.slice(0, 255) ?? null,
        insertedCount: totalInserted,
        updatedCount: totalUpdated,
        errorCount: totalErrors,
        summary: {
          format: analyzed.format,
          scope: input.scope ?? "all",
          skipZeroHours,
          includeAssignments,
          unitsInserted,
          unitsUpdated,
          unitsSkipped,
          needsInserted,
          needsUpdated,
          needsSkipped,
          needsZeroSkipped,
          assignmentsInserted,
          assignmentsUpdated,
          assignmentsSkipped,
          assignmentsUnmatched,
          assignmentsMissingPersonnelCode,
          warnings: analyzed.warnings,
        },
        executedBy: actor.id,
      });

      return {
        runId,
        format: analyzed.format,
        unitsInserted,
        unitsUpdated,
        unitsSkipped,
        needsInserted,
        needsUpdated,
        needsSkipped,
        needsZeroSkipped,
        assignmentsInserted,
        assignmentsUpdated,
        assignmentsSkipped,
        assignmentsUnmatched,
        assignmentsMissingPersonnelCode,
        warnings: analyzed.warnings,
      };
    },
    (result) => ({
      actorId: actor.id,
      action: "org_unit.import",
      module: "org_units",
      entityId: result.runId,
      metadata: {
        format: result.format,
        unitsInserted: result.unitsInserted,
        unitsUpdated: result.unitsUpdated,
        needsInserted: result.needsInserted,
        needsUpdated: result.needsUpdated,
        assignmentsInserted: result.assignmentsInserted,
        assignmentsUnmatched: result.assignmentsUnmatched,
      },
      ipAddress,
    })
  );
}
