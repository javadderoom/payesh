import { NextResponse } from "next/server";
import { changePassword, getCurrentUser } from "@/core/auth/auth-service";
import { readJsonObject } from "@/core/http/request";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { ok: false, message: "احراز هویت الزامی است." },
      { status: 401 }
    );
  }

  const body = await readJsonObject(request);
  const currentPassword =
    typeof body.currentPassword === "string" ? body.currentPassword : "";
  const newPassword = typeof body.newPassword === "string" ? body.newPassword : "";

  if (!currentPassword || !newPassword) {
    return NextResponse.json(
      { ok: false, message: "رمز فعلی و رمز جدید الزامی است." },
      { status: 400 }
    );
  }

  const result = await changePassword({
    userId: user.id,
    currentPassword,
    newPassword,
    currentSessionId: user.sessionId,
  });

  return NextResponse.json(result, { status: result.ok ? 200 : 400 });
}
