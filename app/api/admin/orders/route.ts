import { NextRequest, NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/admin-auth";

export const runtime = "nodejs";
export async function GET(request: NextRequest) {
  if (!isAdminRequest(request)) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const url = process.env.GOOGLE_SHEETS_WEBHOOK_URL;
  const secret = process.env.GOOGLE_SHEETS_WEBHOOK_SECRET;
  if (!url || !secret) return NextResponse.json({ error: "Order register is not configured." }, { status: 503 });
  const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "orders_list", secret }), cache: "no-store" });
  const data = await response.json();
  if (!response.ok || !data.ok) return NextResponse.json({ error: data.error || "Could not load orders." }, { status: 502 });
  return NextResponse.json({ orders: data.orders || [] });
}
