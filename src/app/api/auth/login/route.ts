import { NextResponse } from "next/server";
import { loginWithPassword } from "@/core/auth/auth-service";
import {
  getSessionCookieOptions,
  SESSION_COOKIE_NAME,
} from "@/core/auth/session";
import { getClientIp, readJsonObject, stringField } from "@/core/http/request";

export async function POST(request: Request) {
  const body = await readJsonObject(request);
  const identifier = stringField(body, "identifier");
  const password = typeof body.password === "string" ? body.password : "";

  if (!identifier || !password) {
    return NextResponse.json(
      { ok: false, message: "شناسه کاربری و رمز عبور الزامی است." },
      { status: 400 }
    );
  }

  const result = await loginWithPassword({
    identifier,
    password,
    ip: getClientIp(request),
    userAgent: request.headers.get("user-agent") ?? "unknown",
  });

  if (!result.ok) {
    const status =
      result.code === "ACCOUNT_LOCKED"
        ? 423
        : result.code === "RATE_LIMITED"
          ? 429
          : 401;
    return NextResponse.json(result, { status });
  }

  const response = NextResponse.json({ ok: true, user: result.user });
  response.cookies.set(
    SESSION_COOKIE_NAME,
    result.token,
    getSessionCookieOptions()
  );
  return response;
}
