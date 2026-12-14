import { NextResponse } from "next/server";
import { requestPasswordResetOtp } from "@/core/auth/auth-service";
import { getClientIp, readJsonObject, stringField } from "@/core/http/request";

export async function POST(request: Request) {
  const body = await readJsonObject(request);
  const identifier = stringField(body, "identifier");

  if (!identifier) {
    return NextResponse.json(
      { ok: false, message: "شناسه کاربری یا کد ملی را وارد کنید." },
      { status: 400 }
    );
  }

  // The service returns the same generic message for unknown users, so this
  // endpoint cannot be used to enumerate accounts.
  const result = await requestPasswordResetOtp({
    identifier,
    ip: getClientIp(request),
  });

  return NextResponse.json(result);
}
