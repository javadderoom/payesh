import { NextResponse } from "next/server";
import { changePassword, getCurrentUser } from "@/core/auth/auth-service";
import { readJsonObject, stringField } from "@/core/http/request";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { ok: false, message: "احراز هویت الزامی است." },
      { status: 401 }
    );
  }

  const body = await readJsonObject(request);
  const currentPassword = stringField(body, "currentPassword");
  const newPassword = stringField(body, "newPassword");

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
