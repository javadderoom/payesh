import { sql, type SQL } from "drizzle-orm";
import type { SessionUser } from "@/core/auth/types";
import { hasPermission, type PermissionKey } from "@/core/rbac/permissions";

export const DATASET_KEYS = [
  "org_units",
  "personnel",
  "assignments",
  "school_staffing_balance",
  "personnel_load_balance",
] as const;

export type DatasetKey = (typeof DATASET_KEYS)[number];

export type ReportColumnType =
  | "uuid"
  | "string"
  | "number"
  | "boolean"
  | "string_array";

export interface ReportColumnDef {
  key: string;
  label: string;
  type: ReportColumnType;
  sqlRef: SQL;
  filterable: boolean;
  aggregatable: boolean;
}

export interface ReportDatasetDef {
  key: DatasetKey;
  title: string;
  description: string;
  requiredPermissions: readonly PermissionKey[];
  baseQuery: SQL;
  defaultColumns: readonly string[];
  defaultOrderBy: { field: string; direction: "asc" | "desc" };
  /** Column keys forming a unique row key; always appended to ORDER BY for stable pagination. */
  tiebreakColumns: readonly string[];
  columns: Readonly<Record<string, ReportColumnDef>>;
}

export interface ReportDatasetMeta {
  key: DatasetKey;
  title: string;
  description: string;
  requiredPermissions: readonly PermissionKey[];
  defaultColumns: readonly string[];
  columns: Array<{
    key: string;
    label: string;
    type: ReportColumnType;
    filterable: boolean;
    aggregatable: boolean;
  }>;
}

function col(
  key: string,
  label: string,
  type: ReportColumnType,
  filterable = true,
  aggregatable = type === "number"
): ReportColumnDef {
  return {
    key,
    label,
    type,
    // Key is validated to safe lowercase snake_case identifier inside static registry definitions.
    sqlRef: sql.raw(`ds.${key}`),
    filterable,
    aggregatable,
  };
}

function toColumnRecord(
  defs: readonly ReportColumnDef[]
): Readonly<Record<string, ReportColumnDef>> {
  const record: Record<string, ReportColumnDef> = {};
  for (const def of defs) {
    record[def.key] = def;
  }
  return record;
}

export const REPORT_DATASETS: Readonly<Record<DatasetKey, ReportDatasetDef>> = {
  org_units: {
    key: "org_units",
    title: "واحدهای سازمانی و مدارس",
    description: "فهرست مدارس و بخش‌های اداری همراه با آمار دانش‌آموزی و اطلاعات استقرار",
    requiredPermissions: ["reports:view", "org_units:view"],
    baseQuery: sql`
      SELECT
        ou.id AS id,
        ou.unit_code AS unit_code,
        ou.name AS name,
        ou.unit_type::text AS unit_type,
        ou.province AS province,
        ou.district AS district,
        ou.education_level AS education_level,
        ou.gender_type AS gender_type,
        ou.shift_type AS shift_type,
        ou.location_type AS location_type,
        ou.annex_status AS annex_status,
        ou.governance_type AS governance_type,
        ou.school_grade AS school_grade,
        ou.complex_type AS complex_type,
        ou.activity_status AS activity_status,
        ou.is_active AS is_active,
        ou.postal_code AS postal_code,
        ou.phone AS phone,
        ou.student_count_total AS student_count_total,
        ou.student_count AS student_count,
        ou.dorm_student_count AS dorm_student_count,
        ou.inclusive_student_count AS inclusive_student_count
      FROM org_units ou
      WHERE ou.deleted_at IS NULL
    `,
    defaultColumns: [
      "unit_code",
      "name",
      "unit_type",
      "education_level",
      "gender_type",
      "shift_type",
      "student_count",
      "is_active",
    ],
    defaultOrderBy: { field: "name", direction: "asc" },
    tiebreakColumns: ["id"],
    columns: toColumnRecord([
      col("id", "شناسه", "uuid", true, false),
      col("unit_code", "کد واحد", "string"),
      col("name", "نام واحد سازمانی", "string"),
      col("unit_type", "نوع واحد", "string"),
      col("province", "استان", "string"),
      col("district", "منطقه", "string"),
      col("education_level", "دوره تحصیلی", "string"),
      col("gender_type", "جنسیت", "string"),
      col("shift_type", "نوبت", "string"),
      col("location_type", "محل استقرار", "string"),
      col("annex_status", "وضعیت ضمیمه", "string"),
      col("governance_type", "نوع اداره", "string"),
      col("school_grade", "درجه مدرسه", "number"),
      col("complex_type", "نوع مجتمع", "string"),
      col("activity_status", "حالت فعالیت", "string"),
      col("is_active", "فعال", "boolean"),
      col("postal_code", "کد پستی", "string"),
      col("phone", "تلفن", "string"),
      col("student_count_total", "کل دانش‌آموزان و ضمیمه‌ها", "number"),
      col("student_count", "تعداد دانش‌آموز واحد", "number"),
      col("dorm_student_count", "دانش‌آموز خوابگاهی", "number"),
      col("inclusive_student_count", "دانش‌آموز تلفیقی", "number"),
    ]),
  },

  personnel: {
    key: "personnel",
    title: "پرسنل مدارس و اداری",
    description: "اطلاعات کامل همکاران همراه با رسته، رشته‌های اصلی و فعلی، سمت‌ها و صلاحیت‌ها",
    requiredPermissions: ["reports:view", "personnel:view"],
    baseQuery: sql`
      SELECT
        p.id AS id,
        p.national_code AS national_code,
        p.personnel_code AS personnel_code,
        p.first_name AS first_name,
        p.last_name AS last_name,
        (p.first_name || ' ' || p.last_name) AS full_name,
        p.gender AS gender,
        p.staff_category::text AS staff_category,
        p.employment_type AS employment_type,
        p.employment_status AS employment_status,
        p.current_status AS current_status,
        p.employment_state AS employment_state,
        p.payroll_status AS payroll_status,
        p.mobile AS mobile,
        p.phone AS phone,
        p.service_years AS service_years,
        p.degree AS degree,
        p.study_field AS study_field,
        p.occupational_category AS occupational_category,
        p.primary_job_family AS primary_job_family,
        p.current_job_family AS current_job_family,
        p.teaching_job_family AS teaching_job_family,
        p.primary_post_title AS primary_post_title,
        p.educational_post_title AS educational_post_title,
        pc.title AS primary_position_title,
        td_prim.name AS primary_discipline_name,
        td_curr.name AS current_discipline_name,
        p.default_obligated_hours::double precision AS default_obligated_hours,
        COALESCE((
          SELECT string_agg(td_q.name, '، ' ORDER BY td_q.name)
          FROM personnel_qualified_disciplines pqd
          JOIN teaching_disciplines td_q ON td_q.id = pqd.teaching_discipline_id
          WHERE pqd.personnel_id = p.id
        ), '') AS qualified_disciplines
      FROM personnel p
      LEFT JOIN position_catalog pc ON pc.id = p.primary_position_id
      LEFT JOIN teaching_disciplines td_prim ON td_prim.id = p.primary_discipline_id
      LEFT JOIN teaching_disciplines td_curr ON td_curr.id = p.current_discipline_id
      WHERE p.deleted_at IS NULL
    `,
    defaultColumns: [
      "national_code",
      "personnel_code",
      "full_name",
      "employment_type",
      "employment_status",
      "current_status",
      "primary_post_title",
      "current_discipline_name",
      "default_obligated_hours",
    ],
    defaultOrderBy: { field: "last_name", direction: "asc" },
    tiebreakColumns: ["id"],
    columns: toColumnRecord([
      col("id", "شناسه", "uuid", true, false),
      col("national_code", "کد ملی", "string"),
      col("personnel_code", "شماره پرسنلی", "string"),
      col("first_name", "نام", "string"),
      col("last_name", "نام خانوادگی", "string"),
      col("full_name", "نام و نام خانوادگی", "string"),
      col("gender", "جنسیت", "string"),
      col("staff_category", "گروه پرسنلی", "string"),
      col("employment_type", "نوع استخدام", "string"),
      col("employment_status", "وضعیت اشتغال", "string"),
      col("current_status", "وضعیت جاری", "string"),
      col("employment_state", "حالت اشتغال", "string"),
      col("payroll_status", "وضعیت حقوق‌بگیری", "string"),
      col("mobile", "موبایل", "string"),
      col("phone", "تلفن", "string"),
      col("service_years", "سابقه خدمت (سال)", "number"),
      col("degree", "مدرک تحصیلی", "string"),
      col("study_field", "رشته تحصیلی", "string"),
      col("occupational_category", "رسته", "string"),
      col("primary_job_family", "رشته شغلی اصلی", "string"),
      col("current_job_family", "رشته شغلی فعلی", "string"),
      col("teaching_job_family", "رشته شغلی آموزشی", "string"),
      col("primary_post_title", "پست اصلی", "string"),
      col("educational_post_title", "پست آموزشی", "string"),
      col("primary_position_title", "سمت پایه کاتالوگ", "string"),
      col("primary_discipline_name", "رشته تدریس اصلی", "string"),
      col("current_discipline_name", "رشته تدریس فعلی", "string"),
      col("default_obligated_hours", "ساعت موظفی پیش‌فرض", "number"),
      col("qualified_disciplines", "رشته‌های تدریس قابل تصدی", "string"),
    ]),
  },

  assignments: {
    key: "assignments",
    title: "ابلاغ‌ها و ساعات تخصیصی",
    description: "جزئیات ابلاغ‌های موظف و غیرموظف پرسنل به تفکیک سال تحصیلی، واحد و رشته",
    requiredPermissions: ["reports:view", "personnel:view"],
    baseQuery: sql`
      SELECT
        a.id AS id,
        a.academic_year_id AS academic_year_id,
        ay.code AS academic_year_code,
        ay.title AS academic_year_title,
        a.personnel_id AS personnel_id,
        p.national_code AS national_code,
        p.personnel_code AS personnel_code,
        (p.first_name || ' ' || p.last_name) AS full_name,
        a.org_unit_id AS org_unit_id,
        ou.unit_code AS unit_code,
        ou.name AS org_unit_name,
        ou.unit_type::text AS unit_type,
        ou.education_level AS education_level,
        a.position_id AS position_id,
        pc.title AS position_title,
        a.teaching_discipline_id AS teaching_discipline_id,
        td.code AS discipline_code,
        td.name AS discipline_name,
        a.decree_number AS decree_number,
        COALESCE(
          NULLIF(a.extra_data->>'hrmHourTypeLabel', ''),
          CASE
            WHEN a.obligated_hours > 0 AND a.non_obligated_hours = 0 THEN 'موظف'
            WHEN a.non_obligated_hours > 0 AND a.obligated_hours = 0 THEN 'غیر موظف'
            ELSE NULL
          END
        ) AS teaching_hour_type,
        a.obligated_hours::double precision AS obligated_hours,
        a.non_obligated_hours::double precision AS non_obligated_hours,
        (a.obligated_hours + a.non_obligated_hours)::double precision AS total_hours,
        a.status::text AS status
      FROM assignments a
      JOIN academic_years ay ON ay.id = a.academic_year_id
      JOIN personnel p ON p.id = a.personnel_id AND p.deleted_at IS NULL
      JOIN org_units ou ON ou.id = a.org_unit_id AND ou.deleted_at IS NULL
      LEFT JOIN position_catalog pc ON pc.id = a.position_id
      LEFT JOIN teaching_disciplines td ON td.id = a.teaching_discipline_id
      WHERE a.deleted_at IS NULL
    `,
    defaultColumns: [
      "academic_year_code",
      "full_name",
      "national_code",
      "org_unit_name",
      "discipline_name",
      "teaching_hour_type",
      "obligated_hours",
      "non_obligated_hours",
      "total_hours",
      "status",
    ],
    defaultOrderBy: { field: "full_name", direction: "asc" },
    tiebreakColumns: ["id"],
    columns: toColumnRecord([
      col("id", "شناسه ابلاغ", "uuid", true, false),
      col("academic_year_id", "شناسه سال تحصیلی", "uuid", true, false),
      col("academic_year_code", "کد سال تحصیلی", "string"),
      col("academic_year_title", "عنوان سال تحصیلی", "string"),
      col("personnel_id", "شناسه پرسنل", "uuid", true, false),
      col("national_code", "کد ملی", "string"),
      col("personnel_code", "شماره پرسنلی", "string"),
      col("full_name", "نام همکار", "string"),
      col("org_unit_id", "شناسه واحد", "uuid", true, false),
      col("unit_code", "کد واحد", "string"),
      col("org_unit_name", "نام واحد/مدرسه", "string"),
      col("unit_type", "نوع واحد", "string"),
      col("education_level", "دوره تحصیلی", "string"),
      col("position_id", "شناسه سمت", "uuid", true, false),
      col("position_title", "عنوان سمت", "string"),
      col("teaching_discipline_id", "شناسه رشته", "uuid", true, false),
      col("discipline_code", "کد رشته تدریس", "string"),
      col("discipline_name", "رشته تدریس", "string"),
      col("decree_number", "شماره ابلاغ", "string"),
      col("teaching_hour_type", "نوع ساعت تدریس", "string"),
      col("obligated_hours", "ساعت موظف", "number"),
      col("non_obligated_hours", "ساعت غیرموظف", "number"),
      col("total_hours", "مجموع ساعات", "number"),
      col("status", "وضعیت ابلاغ", "string"),
    ]),
  },

  school_staffing_balance: {
    key: "school_staffing_balance",
    title: "تراز ساعتی کمبود و مازاد مدارس",
    description: "مقایسه دوطرفه نیاز ساعتی مدارس با مجموع ساعات موظف و غیرموظف تخصیص‌یافته",
    requiredPermissions: ["reports:view", "org_units:view", "personnel:view"],
    baseQuery: sql`
      SELECT
        COALESCE(n.academic_year_id, a.academic_year_id) AS academic_year_id,
        ay.code AS academic_year_code,
        ay.title AS academic_year_title,
        COALESCE(n.org_unit_id, a.org_unit_id) AS org_unit_id,
        ou.unit_code AS unit_code,
        ou.name AS org_unit_name,
        ou.unit_type::text AS unit_type,
        ou.education_level AS education_level,
        COALESCE(n.role_type, a.role_type)::text AS role_type,
        COALESCE(n.teaching_discipline_id, a.teaching_discipline_id) AS teaching_discipline_id,
        td.name AS discipline_name,
        COALESCE(n.required_hours, 0)::double precision AS required_hours,
        COALESCE(n.required_headcount, 0)::int AS required_headcount,
        COALESCE(a.assigned_obligated_hours, 0)::double precision AS assigned_obligated_hours,
        COALESCE(a.assigned_non_obligated_hours, 0)::double precision AS assigned_non_obligated_hours,
        COALESCE(a.total_assigned_hours, 0)::double precision AS total_assigned_hours,
        COALESCE(a.assigned_headcount, 0)::int AS assigned_headcount,
        (COALESCE(a.total_assigned_hours, 0) - COALESCE(n.required_hours, 0))::double precision AS balance_hours,
        (COALESCE(a.assigned_obligated_hours, 0) - COALESCE(n.required_hours, 0))::double precision AS obligated_balance_hours,
        CASE
          WHEN COALESCE(a.total_assigned_hours, 0) - COALESCE(n.required_hours, 0) < 0 THEN 'کمبود'
          WHEN COALESCE(a.total_assigned_hours, 0) - COALESCE(n.required_hours, 0) > 0 THEN 'مازاد'
          ELSE 'تراز'
        END AS balance_status
      FROM (
        SELECT
          usn.academic_year_id,
          usn.org_unit_id,
          usn.role_type,
          usn.teaching_discipline_id,
          usn.discipline_key,
          SUM(usn.required_hours)::double precision AS required_hours,
          COALESCE(SUM(usn.required_headcount), 0)::int AS required_headcount
        FROM unit_staffing_needs usn
        JOIN org_units ou ON ou.id = usn.org_unit_id AND ou.deleted_at IS NULL
        WHERE usn.deleted_at IS NULL
        GROUP BY usn.academic_year_id, usn.org_unit_id, usn.role_type, usn.teaching_discipline_id, usn.discipline_key
      ) n
      FULL OUTER JOIN (
        SELECT
          a.academic_year_id,
          a.org_unit_id,
          a.role_type,
          a.teaching_discipline_id,
          a.discipline_key,
          SUM(a.obligated_hours)::double precision AS assigned_obligated_hours,
          SUM(a.non_obligated_hours)::double precision AS assigned_non_obligated_hours,
          SUM(a.obligated_hours + a.non_obligated_hours)::double precision AS total_assigned_hours,
          COUNT(DISTINCT a.personnel_id)::int AS assigned_headcount
        FROM assignments a
        JOIN personnel p ON p.id = a.personnel_id AND p.deleted_at IS NULL
        JOIN org_units ou ON ou.id = a.org_unit_id AND ou.deleted_at IS NULL
        WHERE a.deleted_at IS NULL AND a.status = 'active'
        GROUP BY a.academic_year_id, a.org_unit_id, a.role_type, a.teaching_discipline_id, a.discipline_key
      ) a
        ON n.academic_year_id = a.academic_year_id
        AND n.org_unit_id = a.org_unit_id
        AND n.role_type = a.role_type
        AND n.discipline_key = a.discipline_key
      JOIN academic_years ay ON ay.id = COALESCE(n.academic_year_id, a.academic_year_id)
      JOIN org_units ou ON ou.id = COALESCE(n.org_unit_id, a.org_unit_id) AND ou.deleted_at IS NULL
      LEFT JOIN teaching_disciplines td ON td.id = COALESCE(n.teaching_discipline_id, a.teaching_discipline_id)
    `,
    defaultColumns: [
      "academic_year_code",
      "unit_code",
      "org_unit_name",
      "discipline_name",
      "required_hours",
      "assigned_obligated_hours",
      "assigned_non_obligated_hours",
      "total_assigned_hours",
      "balance_hours",
      "balance_status",
    ],
    defaultOrderBy: { field: "balance_hours", direction: "asc" },
    tiebreakColumns: [
      "academic_year_id",
      "org_unit_id",
      "role_type",
      "teaching_discipline_id",
    ],
    columns: toColumnRecord([
      col("academic_year_id", "شناسه سال تحصیلی", "uuid", true, false),
      col("academic_year_code", "کد سال تحصیلی", "string"),
      col("academic_year_title", "عنوان سال تحصیلی", "string"),
      col("org_unit_id", "شناسه واحد", "uuid", true, false),
      col("unit_code", "کد واحد", "string"),
      col("org_unit_name", "نام واحد/مدرسه", "string"),
      col("unit_type", "نوع واحد", "string"),
      col("education_level", "دوره تحصیلی", "string"),
      col("teaching_discipline_id", "شناسه رشته", "uuid", true, false),
      col("discipline_name", "رشته تدریس", "string"),
      col("required_hours", "ساعت مورد نیاز", "number"),
      col("required_headcount", "نفر مورد نیاز", "number"),
      col("assigned_obligated_hours", "ساعت موظف تخصیصی", "number"),
      col("assigned_non_obligated_hours", "ساعت غیرموظف تخصیصی", "number"),
      col("total_assigned_hours", "جمع کل ساعات تخصیصی", "number"),
      col("assigned_headcount", "تعداد همکار تخصیصی", "number"),
      col("balance_hours", "تراز کل (کسری/مازاد)", "number"),
      col("obligated_balance_hours", "تراز فقط موظف", "number"),
      col("balance_status", "وضعیت تراز", "string"),
    ]),
  },

  personnel_load_balance: {
    key: "personnel_load_balance",
    title: "تراز ساعتی بار کاری پرسنل",
    description: "مقایسه سقف موظفی سالانه هر همکار با جمع ساعات ابلاغ‌های فعال برای شناسایی کسری موظفی و مازاد",
    requiredPermissions: ["reports:view", "personnel:view"],
    baseQuery: sql`
      SELECT
        ay.id AS academic_year_id,
        ay.code AS academic_year_code,
        ay.title AS academic_year_title,
        p.id AS personnel_id,
        p.national_code AS national_code,
        p.personnel_code AS personnel_code,
        (p.first_name || ' ' || p.last_name) AS full_name,
        p.employment_type AS employment_type,
        p.employment_status AS employment_status,
        p.current_status AS current_status,
        p.employment_state AS employment_state,
        p.service_years AS service_years,
        p.primary_job_family AS primary_job_family,
        p.current_job_family AS current_job_family,
        p.teaching_job_family AS teaching_job_family,
        p.primary_post_title AS primary_post_title,
        p.educational_post_title AS educational_post_title,
        pc.title AS primary_position_title,
        td_prim.name AS primary_discipline_name,
        td_curr.name AS current_discipline_name,
        COALESCE(qd.qualified_disciplines, '') AS qualified_disciplines,
        COALESCE(
          pyp.obligated_hours_target,
          p.default_obligated_hours,
          pc.default_obligated_hours,
          CASE
            WHEN p.service_years >= 20
              AND COALESCE(a_stats.has_executive_role, false) = false
              AND COALESCE(pc.role_type::text, '') NOT IN ('principal', 'vice_principal', 'admin_staff')
            THEN 20
            ELSE 24
          END
        )::double precision AS obligated_target,
        COALESCE(a_stats.assigned_obligated_hours, 0)::double precision AS assigned_obligated_hours,
        COALESCE(a_stats.assigned_non_obligated_hours, 0)::double precision AS assigned_non_obligated_hours,
        COALESCE(a_stats.total_assigned_hours, 0)::double precision AS total_assigned_hours,
        COALESCE(a_stats.assignment_count, 0)::int AS assignment_count,
        (
          COALESCE(a_stats.assigned_obligated_hours, 0)
          - COALESCE(
            pyp.obligated_hours_target,
            p.default_obligated_hours,
            pc.default_obligated_hours,
            CASE
              WHEN p.service_years >= 20
                AND COALESCE(a_stats.has_executive_role, false) = false
                AND COALESCE(pc.role_type::text, '') NOT IN ('principal', 'vice_principal', 'admin_staff')
              THEN 20
              ELSE 24
            END
          )
        )::double precision AS obligated_gap
      FROM personnel p
      CROSS JOIN academic_years ay
      LEFT JOIN position_catalog pc ON pc.id = p.primary_position_id
      LEFT JOIN teaching_disciplines td_prim ON td_prim.id = p.primary_discipline_id
      LEFT JOIN teaching_disciplines td_curr ON td_curr.id = p.current_discipline_id
      LEFT JOIN personnel_yearly_profiles pyp
        ON pyp.personnel_id = p.id
        AND pyp.academic_year_id = ay.id
        AND pyp.deleted_at IS NULL
      LEFT JOIN (
        SELECT
          a.personnel_id,
          a.academic_year_id,
          SUM(a.obligated_hours)::double precision AS assigned_obligated_hours,
          SUM(a.non_obligated_hours)::double precision AS assigned_non_obligated_hours,
          SUM(a.obligated_hours + a.non_obligated_hours)::double precision AS total_assigned_hours,
          COUNT(*)::int AS assignment_count,
          BOOL_OR(a.role_type IN ('principal', 'vice_principal', 'admin_staff')) AS has_executive_role
        FROM assignments a
        WHERE a.deleted_at IS NULL
          AND a.status = 'active'
          AND EXISTS (
            SELECT 1 FROM org_units ou_chk
            WHERE ou_chk.id = a.org_unit_id AND ou_chk.deleted_at IS NULL
          )
        GROUP BY a.personnel_id, a.academic_year_id
      ) a_stats
        ON a_stats.personnel_id = p.id AND a_stats.academic_year_id = ay.id
      LEFT JOIN (
        SELECT
          pqd.personnel_id,
          string_agg(td_q.name, '، ' ORDER BY td_q.name) AS qualified_disciplines
        FROM personnel_qualified_disciplines pqd
        JOIN teaching_disciplines td_q ON td_q.id = pqd.teaching_discipline_id
        GROUP BY pqd.personnel_id
      ) qd ON qd.personnel_id = p.id
      WHERE p.deleted_at IS NULL
    `,
    defaultColumns: [
      "academic_year_code",
      "national_code",
      "full_name",
      "primary_post_title",
      "current_discipline_name",
      "obligated_target",
      "assigned_obligated_hours",
      "assigned_non_obligated_hours",
      "obligated_gap",
      "qualified_disciplines",
    ],
    defaultOrderBy: { field: "obligated_gap", direction: "asc" },
    tiebreakColumns: ["academic_year_id", "personnel_id"],
    columns: toColumnRecord([
      col("academic_year_id", "شناسه سال تحصیلی", "uuid", true, false),
      col("academic_year_code", "کد سال تحصیلی", "string"),
      col("academic_year_title", "عنوان سال تحصیلی", "string"),
      col("personnel_id", "شناسه پرسنل", "uuid", true, false),
      col("national_code", "کد ملی", "string"),
      col("personnel_code", "شماره پرسنلی", "string"),
      col("full_name", "نام و نام خانوادگی", "string"),
      col("employment_type", "نوع استخدام", "string"),
      col("employment_status", "وضعیت اشتغال", "string"),
      col("current_status", "وضعیت جاری", "string"),
      col("employment_state", "حالت اشتغال", "string"),
      col("service_years", "سابقه خدمت (سال)", "number"),
      col("primary_job_family", "رشته شغلی اصلی", "string"),
      col("current_job_family", "رشته شغلی فعلی", "string"),
      col("teaching_job_family", "رشته شغلی آموزشی", "string"),
      col("primary_post_title", "پست اصلی", "string"),
      col("educational_post_title", "پست آموزشی", "string"),
      col("primary_position_title", "سمت پایه کاتالوگ", "string"),
      col("primary_discipline_name", "رشته تدریس اصلی", "string"),
      col("current_discipline_name", "رشته تدریس فعلی", "string"),
      col("qualified_disciplines", "رشته‌های تدریس قابل تصدی", "string"),
      col("obligated_target", "سقف موظفی سالانه", "number"),
      col("assigned_obligated_hours", "جمع موظف تخصیصی", "number"),
      col("assigned_non_obligated_hours", "جمع غیرموظف تخصیصی", "number"),
      col("total_assigned_hours", "مجموع کل ساعات", "number"),
      col("assignment_count", "تعداد ابلاغ فعال", "number"),
      col("obligated_gap", "تراز موظفی (کسری/مازاد)", "number"),
    ]),
  },
};

/** Return metadata only for datasets the current user holds permissions to query. */
export function getPermittedDatasets(
  user: SessionUser | null | undefined
): ReportDatasetMeta[] {
  if (!user) return [];
  return Object.values(REPORT_DATASETS)
    .filter((ds) => ds.requiredPermissions.every((perm) => hasPermission(user, perm)))
    .map((ds) => ({
      key: ds.key,
      title: ds.title,
      description: ds.description,
      requiredPermissions: ds.requiredPermissions,
      defaultColumns: ds.defaultColumns,
      columns: Object.values(ds.columns).map((c) => ({
        key: c.key,
        label: c.label,
        type: c.type,
        filterable: c.filterable,
        aggregatable: c.aggregatable,
      })),
    }));
}
