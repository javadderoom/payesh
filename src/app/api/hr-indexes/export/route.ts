import { NextResponse } from "next/server";
import { Workbook } from "@cj-tech-master/excelts";
import { logAuditEvent } from "@/core/audit/audit-service";
import { getCurrentUser } from "@/core/auth/auth-service";
import { getClientIp } from "@/core/http/request";
import { formatJalaliDate, todayInTehran } from "@/core/jalali";
import {
  ForbiddenError,
  requirePermission,
  UnauthorizedError,
} from "@/core/rbac/permissions";
import {
  HR_INDEX_STATUS_LABELS,
  HR_INDEX_UNIT_LABELS,
  listHrIndexes,
} from "@/modules/hr-indexes/service";
import { neutralizeExcelCell } from "@/modules/reporting/excel-export";

/** Export all HR index rows (including zero-allocated rows) as a formula-safe, RTL `.xlsx` file. */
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
    requirePermission(user, "reports:view");
    requirePermission(user, "org_units:view");

    const url = new URL(request.url);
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
    const data = await listHrIndexes(user, { academicYearId });

    const workbook = new Workbook();
    workbook.creator = "پایش";
    workbook.created = new Date();

    const sheet = workbook.addWorksheet("شاخص‌های نیروی انسانی", {
      views: [{ rightToLeft: true, state: "frozen", ySplit: 1 }],
    });

    const columns = [
      { key: "rowNumber", header: "ردیف", width: 10 },
      { key: "districtCode", header: "کد منطقه", width: 14 },
      { key: "districtName", header: "منطقه", width: 18 },
      { key: "title", header: "عنوان شاخص", width: 46 },
      { key: "unit", header: "واحد سنجش", width: 12 },
      { key: "allocatedValue", header: "مقدار مصوب", width: 14 },
      { key: "usedValue", header: "توزیع/استفاده شده", width: 18 },
      { key: "remainingValue", header: "مانده", width: 14 },
      { key: "changeRequestValue", header: "درخواست تغییر", width: 15 },
      { key: "status", header: "وضعیت", width: 16 },
      { key: "notes", header: "یادداشت", width: 28 },
    ];

    sheet.columns = columns;
    const headerRow = sheet.getRow(1);
    headerRow.font = { bold: true };
    headerRow.alignment = { horizontal: "right", vertical: "middle" };
    headerRow.height = 24;

    for (const row of data.rows) {
      const added = sheet.addRow({
        rowNumber: neutralizeExcelCell(row.rowNumber ?? ""),
        districtCode: neutralizeExcelCell(row.districtCode ?? ""),
        districtName: neutralizeExcelCell(row.districtName ?? ""),
        title: neutralizeExcelCell(row.title),
        unit: HR_INDEX_UNIT_LABELS[row.unit],
        allocatedValue: row.allocatedValue,
        usedValue: row.usedValue,
        remainingValue: row.remainingValue,
        changeRequestValue: row.changeRequestValue,
        status: HR_INDEX_STATUS_LABELS[row.status],
        notes: neutralizeExcelCell(row.notes ?? ""),
      });
      added.alignment = { horizontal: "right", vertical: "middle" };
    }

    const rawBuffer = await workbook.xlsx.writeBuffer();
    const buffer = Buffer.isBuffer(rawBuffer)
      ? rawBuffer
      : Buffer.from(rawBuffer);

    const dateTag = formatJalaliDate(todayInTehran()).replace(/\//g, "-");
    const yearTag = (data.academicYear?.code ?? "all").replace(/[^\w-]/g, "");
    const filename = `payesh-hr-indexes-${yearTag}-${dateTag}.xlsx`;

    const ip = getClientIp(request);

    await logAuditEvent({
      actorId: user.id,
      action: "hr_index.export",
      module: "hr_indexes",
      metadata: {
        academicYearId: data.academicYear?.id ?? null,
        rowCount: data.rows.length,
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
    console.error("hr indexes export error:", err);
    return NextResponse.json(
      { ok: false, message: "خطای داخلی در تولید فایل اکسل شاخص‌ها." },
      { status: 500 }
    );
  }
}
