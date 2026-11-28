import { createHmac, timingSafeEqual } from "node:crypto";
import { NextRequest } from "next/server";

const COOKIE = "ll_admin_session";
function signature(value: string, secret: string) {
  return createHmac("sha256", secret).update(value).digest("hex");
}
export function createAdminSession() {
  const secret = process.env.ADMIN_DASHBOARD_PASSWORD;
  if (!secret) throw new Error("Admin dashboard password is not configured.");
  const value = String(Date.now());
  return `${value}.${signature(value, secret)}`;
}
export function isAdminRequest(request: NextRequest) {
  const secret = process.env.ADMIN_DASHBOARD_PASSWORD;
  const token = request.cookies.get(COOKIE)?.value || "";
  if (!secret || !token.includes(".")) return false;
  const [value, supplied] = token.split(".");
  if (!/^\d{13}$/.test(value) || Date.now() - Number(value) > 7 * 24 * 60 * 60 * 1000) return false;
  const expected = signature(value, secret);
  const a = Buffer.from(supplied || "");
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
export const ADMIN_COOKIE = COOKIE;
