import { sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { logAuditEvent } from "@/core/audit/audit-service";
import type { SessionUser } from "@/core/auth/types";
import { db } from "@/core/db";
import { ASSIGNMENT_STATUS_LABELS } from "@/core/domain-constants";
import {
  escapeIlikePattern,
  normalizeDigits,
  normalizePersianText,
} from "@/core/normalization";
import {
  ForbiddenError,
  requirePermission,
  ValidationError,
} from "@/core/rbac/permissions";
import {
  buildCatalogLabelMap,
  DEFAULT_STAFF_CATEGORY_LABELS,
  DEFAULT_UNIT_TYPE_LABELS,
} from "@/modules/catalogs/categories";
import { listCatalogOptionsByCategories } from "@/modules/catalogs/service";
import {
  DATASET_KEYS,
  type DatasetKey,
  REPORT_DATASETS,
  type ReportColumnDef,
  type ReportColumnType,
  type ReportDatasetDef,
} from "./datasets";

const AGGREGATES = ["count", "sum", "avg", "min", "max"] as const;
export type ReportAggregate = (typeof AGGREGATES)[number];

const FILTER_OPERATORS = [
  "eq",
  "neq",
  "contains",
  "gt",
  "gte",
  "lt",
  "lte",
  "in",
  "is_null",
  "is_not_null",
] as const;
export type ReportOperator = (typeof FILTER_OPERATORS)[number];

const HAVING_OPERATORS = ["eq", "neq", "gt", "gte", "lt", "lte"] as const;
export type ReportHavingOperator = (typeof HAVING_OPERATORS)[number];

const PRE_AGGREGATED_DATASETS = new Set<DatasetKey>([
  "school_staffing_balance",
  "personnel_load_balance",
]);

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SAFE_ALIAS_RE = /^[a-zA-Z_][a-zA-Z0-9_]{0,63}$/;

const columnSpecSchema = z.union([
  z
    .string()
    .trim()
    .min(1)
    .transform(
      (field): { field: string; aggregate?: ReportAggregate; alias?: string } => ({
        field,
      })
    ),
  z.object({
    field: z.string().trim().min(1),
    aggregate: z.enum(AGGREGATES).optional(),
    alias: z.string().trim().min(1).max(64).optional(),
  }),
]);

const filterSpecSchema = z.object({
  field: z.string().trim().min(1),
  operator: z.enum(FILTER_OPERATORS),
  value: z.unknown().optional(),
});

const havingValueSchema = z.unknown().transform((raw, ctx) => {
  let numeric: number;
  if (typeof raw === "number") {
    numeric = raw;
  } else if (typeof raw === "string") {
    const trimmed = normalizeDigits(raw).trim();
    numeric = trimmed ? Number(trimmed) : Number.NaN;
  } else {
    numeric = Number.NaN;
  }
  if (!Number.isFinite(numeric)) {
    ctx.addIssue({
      code: "custom",
      message: "مقدار شرط HAVING باید عددی معتبر باشد.",
    });
    return z.NEVER;
  }
  return numeric;
});

const havingSpecSchema = z.object({
  field: z.string().trim().min(1),
  aggregate: z.enum(AGGREGATES).optional(),
  operator: z.enum(HAVING_OPERATORS),
  value: havingValueSchema,
});

const orderSpecSchema = z.object({
  field: z.string().trim().min(1),
  aggregate: z.enum(AGGREGATES).optional(),
  direction: z.enum(["asc", "desc"]).optional().default("asc"),
});

/** Default hard cap for interactive queries; exports may pass a higher `maxPageSize`. */
export const REPORT_MAX_PAGE_SIZE = 500;
/** Outer bound accepted by the spec schema (Excel export uses the full range). */
export const REPORT_PAGE_SIZE_HARD_MAX = 10_000;

export const reportQuerySpecSchema = z.object({
  dataset: z.enum(DATASET_KEYS),
  columns: z.array(columnSpecSchema).max(40).optional(),
  filters: z.array(filterSpecSchema).max(30).optional(),
  groupBy: z.array(z.string().trim().min(1)).max(15).optional(),
  having: z.array(havingSpecSchema).max(15).optional(),
  orderBy: z.array(orderSpecSchema).max(10).optional(),
  page: z.coerce.number().int().min(1).max(10000).optional().default(1),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(REPORT_PAGE_SIZE_HARD_MAX)
    .optional()
    .default(50),
});

export type ReportColumnSpec = z.output<typeof columnSpecSchema>;
export type ReportFilterSpec = z.output<typeof filterSpecSchema>;
export type ReportHavingSpec = z.output<typeof havingSpecSchema>;
export type ReportOrderSpec = z.output<typeof orderSpecSchema>;
export type ReportQuerySpec = z.input<typeof reportQuerySpecSchema>;

export interface ReportOutputColumn {
  key: string;
  field: string;
  label: string;
  type: ReportColumnType;
  aggregate?: ReportAggregate;
}

export interface ReportResult {
  dataset: DatasetKey;
  title: string;
  columns: ReportOutputColumn[];
  rows: Array<Record<string, unknown>>;
  total: number;
  page: number;
  pageSize: number;
}

const AGGREGATE_LABELS: Record<ReportAggregate, string> = {
  count: "تعداد",
  sum: "جمع",
  avg: "میانگین",
  min: "حداقل",
  max: "حداکثر",
};

function getAllowedColumn(datasetDef: ReportDatasetDef, field: string): ReportColumnDef {
  if (!Object.hasOwn(datasetDef.columns, field)) {
    throw new ValidationError(`ستون «${field}» در دیتاست «${datasetDef.title}» مجاز نیست.`);
  }
  return datasetDef.columns[field];
}

function buildAggregateSql(col: ReportColumnDef, aggregate: ReportAggregate): SQL {
  if (!col.aggregatable) {
    throw new ValidationError(
      `تابع تجمیعی «${AGGREGATE_LABELS[aggregate]}» روی ستون «${col.label}» مجاز نیست.`
    );
  }
  if ((aggregate === "sum" || aggregate === "avg") && col.type !== "number") {
    throw new ValidationError(
      `تابع تجمیعی ${aggregate} فقط روی ستون‌های عددی مجاز است («${col.label}»).`
    );
  }
  switch (aggregate) {
    case "count":
      return sql`COUNT(${col.sqlRef})::int`;
    case "sum":
      return sql`COALESCE(SUM(${col.sqlRef}), 0)::double precision`;
    case "avg":
      return sql`COALESCE(AVG(${col.sqlRef}), 0)::double precision`;
    case "min":
      return sql`MIN(${col.sqlRef})`;
    case "max":
      return sql`MAX(${col.sqlRef})`;
  }
}

function coerceTypedScalar(col: ReportColumnDef, rawValue: unknown): unknown {
  if (col.type === "uuid") {
    const str = String(rawValue ?? "").trim();
    if (!UUID_RE.test(str)) {
      throw new ValidationError(`مقدار شناسه برای ستون «${col.label}» معتبر نیست.`);
    }
    return str;
  }

  if (col.type === "number") {
    if (rawValue === null || rawValue === undefined || rawValue === "") {
      throw new ValidationError(`مقدار عددی برای ستون «${col.label}» نامعتبر است.`);
    }
    const num = Number(normalizeDigits(String(rawValue)).trim());
    if (!Number.isFinite(num)) {
      throw new ValidationError(`مقدار عددی برای ستون «${col.label}» نامعتبر است.`);
    }
    return num;
  }

  if (col.type === "boolean") {
    if (typeof rawValue === "boolean") return rawValue;
    const norm = String(rawValue ?? "").trim().toLowerCase();
    if (norm === "true" || norm === "1") return true;
    if (norm === "false" || norm === "0") return false;
    throw new ValidationError(`مقدار بولی برای ستون «${col.label}» نامعتبر است.`);
  }

  if (rawValue === null || rawValue === undefined) {
    throw new ValidationError(`مقدار فیلتر برای ستون «${col.label}» الزامی است.`);
  }

  return normalizePersianText(String(rawValue));
}

function buildComparisonSql(
  lhs: SQL,
  operator: ReportHavingOperator,
  boundValue: unknown,
  colType: ReportColumnType
): SQL {
  const rhs =
    colType === "uuid"
      ? sql`${String(boundValue)}::uuid`
      : sql`${boundValue}`;

  switch (operator) {
    case "eq":
      return sql`${lhs} = ${rhs}`;
    case "neq":
      return sql`${lhs} IS DISTINCT FROM ${rhs}`;
    case "gt":
      return sql`${lhs} > ${rhs}`;
    case "gte":
      return sql`${lhs} >= ${rhs}`;
    case "lt":
      return sql`${lhs} < ${rhs}`;
    case "lte":
      return sql`${lhs} <= ${rhs}`;
  }
}

function buildFilterCondition(
  datasetDef: ReportDatasetDef,
  filter: ReportFilterSpec
): SQL {
  const col = getAllowedColumn(datasetDef, filter.field);
  if (!col.filterable) {
    throw new ValidationError(`امکان فیلتر روی ستون «${col.label}» وجود ندارد.`);
  }

  if (filter.operator === "is_null") {
    return sql`${col.sqlRef} IS NULL`;
  }
  if (filter.operator === "is_not_null") {
    return sql`${col.sqlRef} IS NOT NULL`;
  }

  if (filter.operator === "contains") {
    if (col.type === "string_array") {
      const target = normalizePersianText(String(filter.value ?? ""));
      if (!target) {
        throw new ValidationError(`مقدار جست‌وجو برای «${col.label}» الزامی است.`);
      }
      return sql`${col.sqlRef} @> ARRAY[${target}]::text[]`;
    }
    if (col.type !== "string") {
      throw new ValidationError(
        `عملگر «شامل» فقط برای ستون‌های متنی مجاز است («${col.label}»).`
      );
    }
    const text = normalizePersianText(String(filter.value ?? ""));
    if (!text) {
      throw new ValidationError(`مقدار جست‌وجو برای «${col.label}» الزامی است.`);
    }
    const escaped = escapeIlikePattern(text);
    return sql`${col.sqlRef} ILIKE ${`%${escaped}%`}`;
  }

  if (filter.operator === "in") {
    if (!Array.isArray(filter.value) || filter.value.length === 0) {
      throw new ValidationError(`لیست مقادیر برای فیلتر «${col.label}» خالی است.`);
    }
    if (filter.value.length > 200) {
      throw new ValidationError("تعداد مقادیر عملگر «در لیست» بیش از حد مجاز است.");
    }
    if (col.type === "string_array") {
      const branches = filter.value.map((v) => {
        const str = normalizePersianText(String(v ?? ""));
        return sql`${col.sqlRef} @> ARRAY[${str}]::text[]`;
      });
      return sql`(${sql.join(branches, sql` OR `)})`;
    }
    const items = filter.value.map((v) => {
      const typed = coerceTypedScalar(col, v);
      return col.type === "uuid"
        ? sql`${String(typed)}::uuid`
        : sql`${typed}`;
    });
    return sql`${col.sqlRef} IN (${sql.join(items, sql`, `)})`;
  }

  if (col.type === "string_array") {
    throw new ValidationError(
      `این عملگر برای ستون آرایه‌ای «${col.label}» پشتیبانی نمی‌شود.`
    );
  }

  const typedVal = coerceTypedScalar(col, filter.value);
  return buildComparisonSql(col.sqlRef, filter.operator, typedVal, col.type);
}

/** Validate a report specification strictly against dataset allowlists without executing it. */
export function validateReportSpec(
  rawSpec: ReportQuerySpec,
  datasetOverride?: DatasetKey
) {
  const parsed = reportQuerySpecSchema.safeParse(rawSpec);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? "ساختار گزارش نامعتبر است."
    );
  }
  const spec = parsed.data;
  if (datasetOverride && spec.dataset !== datasetOverride) {
    throw new ValidationError("عدم تطابق دیتاست انتخاب‌شده با مشخصات گزارش.");
  }

  const datasetDef = REPORT_DATASETS[spec.dataset];
  const requestedColumns: ReportColumnSpec[] =
    spec.columns && spec.columns.length > 0
      ? spec.columns
      : datasetDef.defaultColumns.map((field) => ({ field }));

  const outputColumns: ReportOutputColumn[] = [];
  const selectExpressions: SQL[] = [];
  const usedAliases = new Set<string>();
  const nonAggregatedSelectedFields: string[] = [];

  for (const colSpec of requestedColumns) {
    const def = getAllowedColumn(datasetDef, colSpec.field);
    const key =
      colSpec.alias ??
      (colSpec.aggregate ? `${colSpec.aggregate}_${colSpec.field}` : colSpec.field);

    if (!SAFE_ALIAS_RE.test(key) || key.startsWith("__")) {
      throw new ValidationError(`نام مستعار ستون «${key}» معتبر نیست.`);
    }
    if (usedAliases.has(key)) {
      throw new ValidationError(`ستون تکراری در خروجی گزارش: «${key}».`);
    }
    usedAliases.add(key);

    if (colSpec.aggregate) {
      const aggSql = buildAggregateSql(def, colSpec.aggregate);
      selectExpressions.push(sql`${aggSql} AS ${sql.raw(`"${key}"`)}`);
      outputColumns.push({
        key,
        field: colSpec.field,
        label: `${AGGREGATE_LABELS[colSpec.aggregate]} ${def.label}`,
        type: colSpec.aggregate === "min" || colSpec.aggregate === "max" ? def.type : "number",
        aggregate: colSpec.aggregate,
      });
    } else {
      nonAggregatedSelectedFields.push(colSpec.field);
      selectExpressions.push(sql`${def.sqlRef} AS ${sql.raw(`"${key}"`)}`);
      outputColumns.push({
        key,
        field: colSpec.field,
        label: def.label,
        type: def.type,
      });
    }
  }

  const whereConditions: SQL[] = (spec.filters ?? []).map((f) =>
    buildFilterCondition(datasetDef, f)
  );

  const rawGroupBy = Array.from(new Set(spec.groupBy ?? []));
  for (const gbField of rawGroupBy) {
    getAllowedColumn(datasetDef, gbField);
  }

  const hasAggregatedSelect = outputColumns.some((c) => c.aggregate !== undefined);
  const hasAggregatedHaving = (spec.having ?? []).some(
    (h) => h.aggregate !== undefined
  );
  const isGroupedQuery =
    rawGroupBy.length > 0 || hasAggregatedSelect || hasAggregatedHaving;

  let groupByExpressions: SQL[] = [];
  let effectiveGroupBySet = new Set<string>(rawGroupBy);

  if (isGroupedQuery) {
    // Automatically include non-aggregated selected columns in GROUP BY for SQL validity.
    for (const field of nonAggregatedSelectedFields) {
      effectiveGroupBySet.add(field);
    }
    if (effectiveGroupBySet.size === 0 && !hasAggregatedSelect) {
      throw new ValidationError("در کوئری گروه‌بندی، انتخاب حداقل یک ستون الزامی است.");
    }
    groupByExpressions = Array.from(effectiveGroupBySet).map(
      (f) => getAllowedColumn(datasetDef, f).sqlRef
    );
  }

  const havingConditions: SQL[] = [];
  for (const h of spec.having ?? []) {
    const col = getAllowedColumn(datasetDef, h.field);
    if (!Number.isFinite(h.value)) {
      throw new ValidationError(`مقدار شرط HAVING برای «${col.label}» نامعتبر است.`);
    }

    if (h.aggregate) {
      const aggExpr = buildAggregateSql(col, h.aggregate);
      havingConditions.push(buildComparisonSql(aggExpr, h.operator, h.value, "number"));
    } else if (isGroupedQuery) {
      if (!effectiveGroupBySet.has(h.field)) {
        throw new ValidationError(
          `فیلتر HAVING بدون تابع تجمیعی فقط روی ستون‌های گروه‌بندی مجاز است («${col.label}»).`
        );
      }
      if (col.type !== "number") {
        throw new ValidationError(
          `فیلتر HAVING بدون تابع تجمیعی فقط روی ستون‌های عددی گروه‌بندی مجاز است («${col.label}»).`
        );
      }
      havingConditions.push(
        buildComparisonSql(col.sqlRef, h.operator, h.value, "number")
      );
    } else if (PRE_AGGREGATED_DATASETS.has(spec.dataset)) {
      // Pre-aggregated balance datasets already compute grouped metrics per unit/person.
      if (col.type !== "number") {
        throw new ValidationError(
          `فیلتر HAVING در دیتاست تراز فقط روی ستون‌های عددی مجاز است («${col.label}»).`
        );
      }
      whereConditions.push(
        buildComparisonSql(col.sqlRef, h.operator, h.value, "number")
      );
    } else {
      throw new ValidationError(
        "فیلتر HAVING بدون گروه‌بندی نیازمند تابع تجمیعی یا دیتاست تراز است."
      );
    }
  }

  const orderExpressions: SQL[] = [];
  const requestedOrders: ReportOrderSpec[] =
    spec.orderBy && spec.orderBy.length > 0
      ? spec.orderBy
      : isGroupedQuery
        ? []
        : [datasetDef.defaultOrderBy];

  for (const ord of requestedOrders) {
    const dirSql = ord.direction === "desc" ? sql.raw("DESC") : sql.raw("ASC");

    // Allow ordering by an already-selected aggregate/output alias in grouped queries.
    if (!ord.aggregate && usedAliases.has(ord.field)) {
      orderExpressions.push(sql`${sql.raw(`"${ord.field}"`)} ${dirSql}`);
      continue;
    }

    const col = getAllowedColumn(datasetDef, ord.field);
    if (ord.aggregate) {
      const aggSql = buildAggregateSql(col, ord.aggregate);
      orderExpressions.push(sql`${aggSql} ${dirSql}`);
    } else if (isGroupedQuery && !effectiveGroupBySet.has(ord.field)) {
      throw new ValidationError(
        `مرتب‌سازی در حالت گروه‌بندی باید روی ستون‌های گروه‌بندی یا تجمیعی باشد («${col.label}»).`
      );
    } else {
      orderExpressions.push(sql`${col.sqlRef} ${dirSql}`);
    }
  }

  // Stable pagination: grouped rows are unique by their GROUP BY columns;
  // flat rows by the dataset's declared unique key.
  if (isGroupedQuery) {
    for (const groupExpr of groupByExpressions) {
      orderExpressions.push(sql`${groupExpr} ASC`);
    }
  } else {
    for (const key of datasetDef.tiebreakColumns) {
      const tiebreak = datasetDef.columns[key];
      const tiebreakRef = tiebreak ? tiebreak.sqlRef : sql.raw(`ds.${key}`);
      orderExpressions.push(sql`${tiebreakRef} ASC`);
    }
  }

  return {
    spec,
    datasetDef,
    outputColumns,
    selectExpressions,
    whereConditions,
    groupByExpressions,
    havingConditions,
    orderExpressions,
  };
}

/** Execute a dynamic report query safely against allowlisted columns and log `report.execute`. */
export async function executeReport(
  actor: SessionUser | null | undefined,
  rawSpec: ReportQuerySpec,
  ipAddress?: string,
  options?: { maxPageSize?: number; skipAudit?: boolean; skipCount?: boolean }
): Promise<ReportResult> {
  requirePermission(actor, "reports:view");

  const requestedDataset = (rawSpec as { dataset?: unknown } | null | undefined)?.dataset;
  if (
    typeof requestedDataset === "string" &&
    (DATASET_KEYS as readonly string[]).includes(requestedDataset)
  ) {
    const datasetDef = REPORT_DATASETS[requestedDataset as DatasetKey];
    for (const perm of datasetDef.requiredPermissions) {
      if (!actor.permissions.includes(perm)) {
        throw new ForbiddenError(
          `شما مجوز لازم برای مشاهده دیتاست «${datasetDef.title}» را ندارید.`
        );
      }
    }
  }

  const built = validateReportSpec(rawSpec);

  const maxPageSize = options?.maxPageSize ?? REPORT_MAX_PAGE_SIZE;
  if (built.spec.pageSize > maxPageSize) {
    throw new ValidationError(
      `حداکثر تعداد سطر در هر صفحه ${maxPageSize.toLocaleString("fa-IR")} است.`
    );
  }
  const page = built.spec.page;
  const pageSize = built.spec.pageSize;
  const offset = (page - 1) * pageSize;

  const whereClause =
    built.whereConditions.length > 0
      ? sql`WHERE ${sql.join(built.whereConditions, sql` AND `)}`
      : sql``;

  const groupByClause =
    built.groupByExpressions.length > 0
      ? sql`GROUP BY ${sql.join(built.groupByExpressions, sql`, `)}`
      : sql``;

  const havingClause =
    built.havingConditions.length > 0
      ? sql`HAVING ${sql.join(built.havingConditions, sql` AND `)}`
      : sql``;

  const orderClause =
    built.orderExpressions.length > 0
      ? sql`ORDER BY ${sql.join(built.orderExpressions, sql`, `)}`
      : sql``;

  const includeTotalCount = !options?.skipCount;
  const selectWithOptionalTotal = includeTotalCount
    ? sql`${sql.join(built.selectExpressions, sql`, `)}, COUNT(*) OVER()::int AS __total_count`
    : sql.join(built.selectExpressions, sql`, `);

  const dataQuery = sql`
    WITH ds AS (${built.datasetDef.baseQuery})
    SELECT ${selectWithOptionalTotal}
    FROM ds
    ${whereClause}
    ${groupByClause}
    ${havingClause}
    ${orderClause}
    LIMIT ${pageSize}
    OFFSET ${offset}
  `;

  const rawResult = await db.execute<Record<string, unknown>>(dataQuery);

  let total = rawResult.rows.length;
  if (includeTotalCount) {
    if (rawResult.rows.length > 0) {
      total = Number(rawResult.rows[0]?.__total_count ?? 0);
    } else if (offset > 0) {
      const countQuery = sql`
        WITH ds AS (${built.datasetDef.baseQuery}),
        cnt_src AS (
          SELECT 1
          FROM ds
          ${whereClause}
          ${groupByClause}
          ${havingClause}
        )
        SELECT COUNT(*)::int AS total FROM cnt_src
      `;
      const countResult = await db.execute<{ total: number }>(countQuery);
      total = Number(countResult.rows[0]?.total ?? 0);
    } else {
      total = 0;
    }
  }

  const outputKeys = built.outputColumns.map((c) => c.key);
  const rows: Array<Record<string, unknown>> = rawResult.rows.map((rawRow) => {
    const cleanRow: Record<string, unknown> = {};
    for (const k of outputKeys) {
      cleanRow[k] = rawRow[k] ?? null;
    }
    return cleanRow;
  });

  // Enum-backed columns are filtered/sorted by raw code in SQL, then displayed
  // (and exported) using Persian labels (catalog-backed where editable).
  const enumColumns = new Map<string, "unit_type" | "staff_category">();
  const statusColumns: string[] = [];
  for (const col of built.outputColumns) {
    if (col.aggregate) continue;
    if (col.field === "unit_type" || col.field === "staff_category") {
      enumColumns.set(col.key, col.field);
    } else if (col.field === "status") {
      statusColumns.push(col.key);
    }
  }
  if (statusColumns.length > 0 && rows.length > 0) {
    const statusLabels = ASSIGNMENT_STATUS_LABELS as Record<string, string>;
    for (const row of rows) {
      for (const key of statusColumns) {
        const raw = row[key];
        if (typeof raw === "string") {
          const label = statusLabels[raw];
          if (label) row[key] = label;
        }
      }
    }
  }
  if (enumColumns.size > 0 && rows.length > 0) {
    const categories = Array.from(new Set(enumColumns.values()));
    const optionsByCategory = await listCatalogOptionsByCategories(
      actor,
      categories
    );
    const labelMaps: Record<"unit_type" | "staff_category", Record<string, string>> = {
      unit_type: buildCatalogLabelMap(
        optionsByCategory.unit_type,
        DEFAULT_UNIT_TYPE_LABELS
      ),
      staff_category: buildCatalogLabelMap(
        optionsByCategory.staff_category,
        DEFAULT_STAFF_CATEGORY_LABELS
      ),
    };
    for (const row of rows) {
      for (const [key, field] of enumColumns) {
        const raw = row[key];
        if (typeof raw === "string") {
          const label = labelMaps[field][raw];
          if (label) row[key] = label;
        }
      }
    }
  }

  if (!options?.skipAudit) {
    await logAuditEvent({
      actorId: actor.id,
      action: "report.execute",
      module: "reporting",
      metadata: {
        dataset: built.spec.dataset,
        columns: outputKeys,
        filterCount: built.spec.filters?.length ?? 0,
        groupBy: built.spec.groupBy ?? [],
        havingCount: built.spec.having?.length ?? 0,
        rowCount: rows.length,
        total,
      },
      ipAddress,
    });
  }

  return {
    dataset: built.spec.dataset,
    title: built.datasetDef.title,
    columns: built.outputColumns,
    rows,
    total,
    page,
    pageSize,
  };
}
