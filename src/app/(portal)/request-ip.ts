import { headers } from "next/headers";

/** Client address for audit logs, read from the request headers. */
export async function requestIp(): Promise<string> {
  const headerList = await headers();
  const forwarded = headerList.get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() || "127.0.0.1";
}
