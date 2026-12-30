import { NextResponse } from "next/server";
import { confirmPasswordResetOtp } from "@/core/auth/auth-service";
import { getClientIp, readJsonObject, stringField } from "@/core/http/request";

export async function POST(request: Request) {
  const body = await readJsonObject(request);
  const identifier = stringField(body, "identifier");
  const code = stringField(body, "code");
  const newPassword = typeof body.newPassword === "string" ? body.newPassword : "";

  if (!identifier || !code || !newPassword) {
    return NextResponse.json(
      { ok: false, message: "شناسه، کد تایید و رمز جدید الزامی است." },
      { status: 400 }
    );
  }

  const result = await confirmPasswordResetOtp({
    identifier,
    code,
    newPassword,
    ip: getClientIp(request),
  });

  return NextResponse.json(result, { status: result.ok ? 200 : 400 });
}
