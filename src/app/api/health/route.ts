import { NextResponse } from "next/server";

/** Lightweight liveness probe for Docker HEALTHCHECK and uptime checks. */
export function GET() {
  return NextResponse.json({ status: "ok" });
}
