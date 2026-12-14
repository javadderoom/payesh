import { NextResponse } from "next/server";
import { getCurrentUser, logout } from "@/core/auth/auth-service";
import {
  getSessionCookieOptions,
  SESSION_COOKIE_NAME,
} from "@/core/auth/session";
import { getClientIp } from "@/core/http/request";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (user) {
    await logout(user.sessionId, user.id, getClientIp(request));
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE_NAME, "", getSessionCookieOptions(0));
  return response;
}
