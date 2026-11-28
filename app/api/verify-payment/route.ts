import { createHmac, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { saveOrder } from "@/lib/orders";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const secret = process.env.RAZORPAY_KEY_SECRET;
    if (!secret) return NextResponse.json({ verified: false, error: "Payment verification is not configured." }, { status: 500 });
    const body = await request.json();
    const orderId = body?.razorpay_order_id;
    const paymentId = body?.razorpay_payment_id;
    const signature = body?.razorpay_signature;
    if (typeof orderId !== "string" || typeof paymentId !== "string" || typeof signature !== "string") {
      return NextResponse.json({ verified: false, error: "Missing payment details." }, { status: 400 });
    }
    const expected = createHmac("sha256", secret).update(`${orderId}|${paymentId}`).digest("hex");
    const a = Buffer.from(expected, "hex");
    const b = Buffer.from(signature, "hex");
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      return NextResponse.json({ verified: false, error: "Payment signature is invalid." }, { status: 400 });
    }
    await saveOrder({
      action: "paid", orderId, paymentId,
      name: typeof body.name === "string" ? body.name : undefined,
      email: typeof body.email === "string" ? body.email : undefined,
      phone: typeof body.phone === "string" ? body.phone : undefined,
      address: typeof body.address === "string" ? body.address : undefined,
      quantity: Number.isInteger(Number(body.quantity)) ? Number(body.quantity) : undefined,
      subtotal: Number.isFinite(Number(body.subtotal)) ? Number(body.subtotal) : undefined,
      shippingCharge: Number.isFinite(Number(body.shippingCharge)) ? Number(body.shippingCharge) : undefined,
      total: Number.isFinite(Number(body.total)) ? Number(body.total) : undefined,
      pincode: typeof body.pincode === "string" ? body.pincode : undefined,
      paymentMethod: "Razorpay", paymentStatus: "Paid", razorpayOrderId: orderId,
    });
    return NextResponse.json({ verified: true });
  } catch (error) {
    return NextResponse.json({ verified: false, error: error instanceof Error ? error.message : "Unable to verify payment." }, { status: 500 });
  }
}
