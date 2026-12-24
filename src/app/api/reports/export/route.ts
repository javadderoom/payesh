import { NextResponse } from "next/server";
import { getCurrentUser } from "@/core/auth/auth-service";
import { exportReportToExcelBuffer } from "@/modules/reporting/excel-export";
import type { ReportQuerySpec } from "@/modules/reporting/query-engine";
import {
  ForbiddenError,
  UnauthorizedError,
  ValidationError,
} from "@/core/rbac/permissions";

/** Export a dynamic report specification as a formula-safe RTL Excel workbook. */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { ok: false, message: "نشست شما منقضی شده است؛ دوباره وارد شوید." },
      { status: 401 }
    );
  }

  let body: ReportQuerySpec;
  try {
    body = (await request.json()) as ReportQuerySpec;
  } catch {
    return NextResponse.json(
      { ok: false, message: "ساختار درخواست نامعتبر است." },
      { status: 400 }
    );
  }

  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "127.0.0.1";

  try {
    const { buffer, filename, truncated } =
      await exportReportToExcelBuffer(user, body, ip);
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
        ...(truncated ? { "X-Export-Truncated": "true" } : {}),
      },
    });
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      return NextResponse.json(
        { ok: false, message: err.message },
        { status: 401 }
      );
    }
    if (err instanceof ForbiddenError) {
      return NextResponse.json(
        { ok: false, message: err.message },
        { status: 403 }
      );
    }
    if (err instanceof ValidationError) {
      return NextResponse.json(
        { ok: false, message: err.message },
        { status: 400 }
      );
    }
    console.error("report export error:", err);
    return NextResponse.json(
      { ok: false, message: "خطای داخلی در تولید فایل اکسل." },
      { status: 500 }
    );
  }
}
