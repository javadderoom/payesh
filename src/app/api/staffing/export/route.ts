import { NextResponse } from "next/server";
import { Workbook } from "@cj-tech-master/excelts";
import { logAuditEvent } from "@/core/audit/audit-service";
import { getCurrentUser } from "@/core/auth/auth-service";
import { getClientIp } from "@/core/http/request";
import { ROLE_TYPE_LABELS } from "@/core/domain-constants";
import { formatJalaliDate, todayInTehran } from "@/core/jalali";
import { normalizePersianText } from "@/core/normalization";
import {
  ForbiddenError,
  requirePermission,
  UnauthorizedError,
} from "@/core/rbac/permissions";
import { neutralizeExcelCell } from "@/modules/reporting/excel-export";
import {
  POOL_SOURCE_LABELS,
  TARGET_SOURCE_LABELS,
} from "@/modules/staffing/matcher";
import { getStaffingWorkbenchData } from "@/modules/staffing/service";

type ExportDataset = "open_slots" | "pool_staff" | "draft_plan";

function buildSheet<T>(
  workbook: Workbook,
  title: string,
  columns: readonly { key: string; header: string; get: (row: T) => unknown }[],
  rows: readonly T[]
) {
  const sheet = workbook.addWorksheet(title.slice(0, 31), {
    views: [{ rightToLeft: true, state: "frozen", ySplit: 1 }],
  });

  const maxLengths = columns.map((col) => col.header.length);
  const safeRows = rows.map((row) => {
    const out: Record<string, unknown> = {};
    columns.forEach((col, idx) => {
      const val = neutralizeExcelCell(col.get(row));
      out[col.key] = val;
      const len = String(val ?? "").length;
      if (len > maxLengths[idx]) maxLengths[idx] = len;
    });
    return out;
  });

  sheet.columns = columns.map((col, idx) => ({
    header: String(neutralizeExcelCell(col.header)),
    key: col.key,
    width: Math.min(48, Math.max(14, maxLengths[idx] + 4)),
  }));

  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true };
  headerRow.alignment = { horizontal: "right", vertical: "middle" };
  headerRow.height = 24;

  for (const row of safeRows) {
    const added = sheet.addRow(row);
    added.alignment = { horizontal: "right", vertical: "middle" };
  }
}

/** Export staffing workbench datasets (open slots, pool/available staff, draft plan) as RTL `.xlsx`. */
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { ok: false, message: "نشست شما منقضی شده است؛ دوباره وارد شوید." },
      { status: 401 }
    );
  }

  try {
    requirePermission(user, "reports:export");
    requirePermission(user, "org_units:view");
    requirePermission(user, "personnel:view");

    const url = new URL(request.url);
    const rawDataset = url.searchParams.get("dataset") ?? "open_slots";
    const dataset: ExportDataset =
      rawDataset === "pool_staff" || rawDataset === "draft_plan"
        ? rawDataset
        : "open_slots";
    const academicYearId = url.searchParams.get("academicYearId") || undefined;
    if (
      academicYearId &&
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        academicYearId
      )
    ) {
      return NextResponse.json(
        { ok: false, message: "شناسه سال تحصیلی نامعتبر است." },
        { status: 400 }
      );
    }
    const includeAdminUnits = url.searchParams.get("includeAdminUnits") === "1";
    const hideServices = url.searchParams.get("hideServices") === "1";
    const poolOnly = url.searchParams.get("poolOnly") === "1";

    const data = await getStaffingWorkbenchData(user, { academicYearId });
    const workbook = new Workbook();
    workbook.creator = "پایش";
    workbook.created = new Date();

    let rowCount = 0;

    if (dataset === "open_slots") {
      const filtered = data.openSlots.filter((slot) => {
        if (!includeAdminUnits && slot.unitType === "admin_unit") return false;
        if (
          hideServices &&
          slot.disciplineName &&
          normalizePersianText(slot.disciplineName).includes("خدمات")
        ) {
          return false;
        }
        return true;
      });
      rowCount = filtered.length;
      buildSheet(
        workbook,
        "جای‌های خالی",
        [
          { key: "unitCode", header: "کد واحد", get: (r) => r.unitCode },
          { key: "unitName", header: "نام واحد", get: (r) => r.unitName },
          {
            key: "unitType",
            header: "نوع واحد",
            get: (r) => (r.unitType === "school" ? "مدرسه" : "واحد اداری"),
          },
          { key: "educationLevel", header: "دوره", get: (r) => r.educationLevel ?? "" },
          { key: "genderType", header: "جنسیت", get: (r) => r.genderType ?? "" },
          {
            key: "poolSource",
            header: "وضعیت استخر",
            get: (r) => POOL_SOURCE_LABELS[r.poolSource],
          },
          {
            key: "roleType",
            header: "نقش",
            get: (r) => ROLE_TYPE_LABELS[r.roleType] ?? r.roleType,
          },
          { key: "disciplineName", header: "رشته تدریس", get: (r) => r.disciplineName ?? "" },
          { key: "requiredHours", header: "نیاز ساعتی", get: (r) => r.requiredHours },
          { key: "activeAssignedHours", header: "ابلاغ رسمی", get: (r) => r.activeAssignedHours },
          { key: "officialShortageHours", header: "کسری رسمی", get: (r) => r.officialShortageHours },
          { key: "draftAssignedHours", header: "پیش‌نویس", get: (r) => r.draftAssignedHours },
          { key: "simulatedShortageHours", header: "کسری شبیه‌سازی", get: (r) => r.simulatedShortageHours },
          { key: "matchedCandidatesCount", header: "کاندیدای مرتبط", get: (r) => r.matchedCandidatesCount },
        ],
        filtered
      );
    } else if (dataset === "pool_staff") {
      const filtered = data.candidates.filter((c) => {
        if (poolOnly) return c.isPoolMember;
        return c.isActivelyWorking && (c.availableHoursOfficial > 0 || c.isPoolMember);
      });
      rowCount = filtered.length;
      buildSheet(
        workbook,
        "نیروهای آزاد و استخر",
        [
          { key: "fullName", header: "نام و نام خانوادگی", get: (r) => r.fullName },
          { key: "nationalCode", header: "کد ملی", get: (r) => r.nationalCode },
          { key: "gender", header: "جنسیت", get: (r) => r.gender ?? "" },
          { key: "employmentStatus", header: "وضعیت اشتغال", get: (r) => r.employmentStatus },
          { key: "poolSource", header: "منبع استخر", get: (r) => POOL_SOURCE_LABELS[r.poolSource] },
          {
            key: "currentDisciplineName",
            header: "رشته فعلی",
            get: (r) => r.currentDisciplineName ?? r.primaryDisciplineName ?? "",
          },
          {
            key: "qualifiedDisciplineNames",
            header: "صلاحیت‌ها",
            get: (r) => r.qualifiedDisciplineNames.join("، "),
          },
          {
            key: "historicalDisciplineNames",
            header: "سابقه تدریس",
            get: (r) => r.historicalDisciplineNames.join("، "),
          },
          { key: "obligatedTarget", header: "موظفی مبنا", get: (r) => r.obligatedTarget },
          {
            key: "targetSource",
            header: "منبع موظفی مبنا",
            get: (r) => TARGET_SOURCE_LABELS[r.targetSource],
          },
          { key: "assignedActiveObligated", header: "موظف رسمی", get: (r) => r.assignedActiveObligated },
          { key: "poolActiveObligated", header: "ساعت در استخر", get: (r) => r.poolActiveObligated },
          { key: "assignedDraftObligated", header: "موظف پیش‌نویس", get: (r) => r.assignedDraftObligated },
          { key: "availableHoursOfficial", header: "آزاد رسمی", get: (r) => r.availableHoursOfficial },
          { key: "availableHoursSimulated", header: "آزاد شبیه‌سازی", get: (r) => r.availableHoursSimulated },
          {
            key: "units",
            header: "واحدهای فعلی",
            get: (r) => r.currentAssignments.map((a) => a.unitName).join("، "),
          },
        ],
        filtered
      );
    } else {
      rowCount = data.draftAssignments.length;
      buildSheet(
        workbook,
        "برنامه پیش‌نویس جایابی",
        [
          { key: "unitCode", header: "کد واحد", get: (r) => r.unitCode },
          { key: "unitName", header: "نام واحد مقصد", get: (r) => r.unitName },
          { key: "unitGenderType", header: "جنسیت واحد", get: (r) => r.unitGenderType ?? "" },
          { key: "fullName", header: "نام پرسنل", get: (r) => r.fullName },
          { key: "nationalCode", header: "کد ملی", get: (r) => r.nationalCode },
          { key: "gender", header: "جنسیت پرسنل", get: (r) => r.gender ?? "" },
          {
            key: "roleType",
            header: "نقش",
            get: (r) => ROLE_TYPE_LABELS[r.roleType] ?? r.roleType,
          },
          { key: "disciplineName", header: "رشته تدریس", get: (r) => r.disciplineName ?? "" },
          { key: "obligatedHours", header: "ساعت موظف", get: (r) => r.obligatedHours },
          { key: "nonObligatedHours", header: "ساعت غیرموظف", get: (r) => r.nonObligatedHours },
          { key: "totalHours", header: "جمع ساعت", get: (r) => r.totalHours },
          { key: "decreeNumber", header: "شماره ابلاغ", get: (r) => r.decreeNumber ?? "" },
          { key: "notes", header: "یادداشت", get: (r) => r.notes ?? "" },
        ],
        data.draftAssignments
      );
    }

    const rawBuffer = await workbook.xlsx.writeBuffer();
    const buffer = Buffer.isBuffer(rawBuffer) ? rawBuffer : Buffer.from(rawBuffer);
    const dateTag = formatJalaliDate(todayInTehran()).replace(/\//g, "-");
    const filename = `payesh-staffing-${dataset}-${dateTag}.xlsx`;

    const ip = getClientIp(request);

    await logAuditEvent({
      actorId: user.id,
      action: "staffing.export",
      module: "staffing",
      metadata: {
        dataset,
        academicYearId: data.academicYear?.id ?? null,
        rowCount,
        filename,
      },
      ipAddress: ip,
    });

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      return NextResponse.json({ ok: false, message: err.message }, { status: 401 });
    }
    if (err instanceof ForbiddenError) {
      return NextResponse.json({ ok: false, message: err.message }, { status: 403 });
    }
    console.error("staffing export error:", err);
    return NextResponse.json(
      { ok: false, message: "خطای داخلی در تولید فایل اکسل جایابی." },
      { status: 500 }
    );
  }
}
