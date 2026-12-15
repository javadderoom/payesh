import { and, count, eq, isNull, sql } from "drizzle-orm";
import type { SessionUser } from "@/core/auth/types";
import { db } from "@/core/db";
import {
  academicYears,
  assignments,
  orgUnits,
  personnel,
} from "@/core/db/schema";
import {
  hasPermission,
  requireAuthenticated,
} from "@/core/rbac/permissions";

export interface DashboardStats {
  academicYearCode: string | null;
  /** Null when the actor lacks `org_units:view`. */
  orgUnits: {
    total: number;
    schools: number;
    adminUnits: number;
  } | null;
  /** Null when the actor lacks `personnel:view`. */
  personnelTotal: number | null;
  /** Null when the actor lacks `personnel:view`. */
  activeAssignments: number | null;
  /**
   * Current-year balance of required hours against active assigned hours,
   * per unit/role/discipline. Null without both view permissions or a year.
   */
  staffing: {
    requiredHours: number;
    assignedHours: number;
    shortageHours: number;
    surplusHours: number;
  } | null;
}

/**
 * Compact KPIs for the dashboard. Each block is filtered by the actor's
 * permissions so one query never leaks data the actor may not see.
 */
export async function getDashboardStats(
  actor: SessionUser | null | undefined
): Promise<DashboardStats> {
  requireAuthenticated(actor);

  const canViewUnits = hasPermission(actor, "org_units:view");
  const canViewPersonnel = hasPermission(actor, "personnel:view");

  const [currentYear] = await db
    .select({ id: academicYears.id, code: academicYears.code })
    .from(academicYears)
    .where(eq(academicYears.isCurrent, true))
    .limit(1);

  const [unitRows, personnelRows, assignmentRows] = await Promise.all([
    canViewUnits
      ? db
          .select({
            total: count(),
            schools: sql<number>`count(*) filter (where ${orgUnits.unitType} = 'school')`.mapWith(
              Number
            ),
            adminUnits: sql<number>`count(*) filter (where ${orgUnits.unitType} = 'admin_unit')`.mapWith(
              Number
            ),
          })
          .from(orgUnits)
          .where(isNull(orgUnits.deletedAt))
      : null,
    canViewPersonnel
      ? db
          .select({ total: count() })
          .from(personnel)
          .where(isNull(personnel.deletedAt))
      : null,
    canViewPersonnel
      ? db
          .select({ total: count() })
          .from(assignments)
          .innerJoin(
            personnel,
            and(
              eq(assignments.personnelId, personnel.id),
              isNull(personnel.deletedAt)
            )
          )
          .innerJoin(
            orgUnits,
            and(eq(assignments.orgUnitId, orgUnits.id), isNull(orgUnits.deletedAt))
          )
          .where(
            and(isNull(assignments.deletedAt), eq(assignments.status, "active"))
          )
      : null,
  ]);

  const unitRow = unitRows?.[0];
  const personnelRow = personnelRows?.[0];
  const assignmentRow = assignmentRows?.[0];

  let staffing: DashboardStats["staffing"] = null;
  if (canViewUnits && canViewPersonnel && currentYear) {
    const { rows } = await db.execute(sql`
      WITH need AS (
        SELECT
          usn.org_unit_id,
          usn.role_type,
          usn.discipline_key,
          SUM(usn.required_hours) AS required_hours
        FROM unit_staffing_needs usn
        JOIN org_units ou ON ou.id = usn.org_unit_id AND ou.deleted_at IS NULL
        WHERE usn.deleted_at IS NULL
          AND usn.academic_year_id = ${currentYear.id}::uuid
        GROUP BY usn.org_unit_id, usn.role_type, usn.discipline_key
      ),
      assigned AS (
        SELECT
          a.org_unit_id,
          a.role_type,
          a.discipline_key,
          SUM(a.obligated_hours + a.non_obligated_hours) AS assigned_hours
        FROM assignments a
        JOIN personnel p ON p.id = a.personnel_id AND p.deleted_at IS NULL
        JOIN org_units ou ON ou.id = a.org_unit_id AND ou.deleted_at IS NULL
        WHERE a.deleted_at IS NULL
          AND a.status = 'active'
          AND a.academic_year_id = ${currentYear.id}::uuid
        GROUP BY a.org_unit_id, a.role_type, a.discipline_key
      ),
      balanced AS (
        SELECT
          COALESCE(n.required_hours, 0) AS required_hours,
          COALESCE(s.assigned_hours, 0) AS assigned_hours
        FROM need n
        FULL OUTER JOIN assigned s
          ON s.org_unit_id = n.org_unit_id
         AND s.role_type = n.role_type
         AND s.discipline_key = n.discipline_key
      )
      SELECT
        COALESCE(SUM(required_hours), 0)::float8 AS required_hours,
        COALESCE(SUM(assigned_hours), 0)::float8 AS assigned_hours,
        COALESCE(SUM(GREATEST(required_hours - assigned_hours, 0)), 0)::float8 AS shortage_hours,
        COALESCE(SUM(GREATEST(assigned_hours - required_hours, 0)), 0)::float8 AS surplus_hours
      FROM balanced
    `);

    const row = rows[0] as
      | {
          required_hours: number;
          assigned_hours: number;
          shortage_hours: number;
          surplus_hours: number;
        }
      | undefined;
    staffing = {
      requiredHours: Number(row?.required_hours ?? 0),
      assignedHours: Number(row?.assigned_hours ?? 0),
      shortageHours: Number(row?.shortage_hours ?? 0),
      surplusHours: Number(row?.surplus_hours ?? 0),
    };
  }

  return {
    academicYearCode: currentYear?.code ?? null,
    orgUnits: unitRow
      ? {
          total: Number(unitRow.total),
          schools: Number(unitRow.schools),
          adminUnits: Number(unitRow.adminUnits),
        }
      : null,
    personnelTotal: personnelRow ? Number(personnelRow.total) : null,
    activeAssignments: assignmentRow ? Number(assignmentRow.total) : null,
    staffing,
  };
}
