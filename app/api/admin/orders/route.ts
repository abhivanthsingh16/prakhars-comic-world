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

export async function POST(request: NextRequest) {
  if (!isAdminRequest(request)) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  const orderId = String(body.orderId || "");
  const status = String(body.status || "");
  if (!orderId || !["Packing", "Packed"].includes(status)) return NextResponse.json({ error: "Invalid order status update." }, { status: 400 });
  const url = process.env.GOOGLE_SHEETS_WEBHOOK_URL;
  const secret = process.env.GOOGLE_SHEETS_WEBHOOK_SECRET;
  if (!url || !secret) return NextResponse.json({ error: "Order register is not configured." }, { status: 503 });
  const listResponse = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "orders_list", secret }), cache: "no-store" });
  const listData = await listResponse.json();
  const order = (listData.orders || []).find((o: Record<string, unknown>) => String(o["Order ID"]) === orderId);
  if (!listResponse.ok || !listData.ok || !order) return NextResponse.json({ error: "Order not found." }, { status: 404 });
  if (String(order["Payment Method"]).toLowerCase() !== "cod" && String(order["Payment Status"]).toLowerCase() !== "paid") {
    return NextResponse.json({ error: "This order is not paid yet. Do not pack it until payment is confirmed." }, { status: 409 });
  }
  const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "shipping_update", orderId, orderStatus: status, secret }), cache: "no-store" });
  const data = await response.json();
  if (!response.ok || !data.ok) return NextResponse.json({ error: data.error || "Could not update order status." }, { status: 502 });
  return NextResponse.json({ ok: true });
}
