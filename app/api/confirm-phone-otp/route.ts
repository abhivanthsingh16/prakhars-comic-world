import { NextRequest, NextResponse } from "next/server";
import { createPhoneVerificationProof } from "@/lib/phone-verification";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const authkey = process.env.MSG91_AUTHKEY;
    const widgetId = process.env.NEXT_PUBLIC_MSG91_WIDGET_ID || "366b676a4a76353033363535";
    if (!authkey) return NextResponse.json({ error: "OTP verification is not configured on the server." }, { status: 503 });

    const body = await request.json();
    const requestId = body?.requestId;
    const otp = String(body?.otp || "").trim();
    const phone = String(body?.phone || "").replace(/\\D/g, "");
    if (typeof requestId !== "string" || requestId.length < 8 || !/^\\d{4}$/.test(otp) || !/^91\\d{10}$/.test(phone)) {
      return NextResponse.json({ error: "Invalid OTP verification details. Please request a new code." }, { status: 400 });
    }

    const verifyResponse = await fetch("https://api.msg91.com/api/v5/widget/verifyOtp", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json", authkey },
      body: JSON.stringify({ widgetId, reqId: requestId, otp }),
      cache: "no-store",
    });
    const verifyResult = await verifyResponse.json().catch(() => ({}));
    const accessToken = verifyResult?.message;
    if (!verifyResponse.ok || String(verifyResult?.type || "").toLowerCase() !== "success" || typeof accessToken !== "string" || accessToken.length < 20) {
      return NextResponse.json({ error: verifyResult?.message || "Incorrect or expired OTP. Please try again." }, { status: 401 });
    }

    const tokenResponse = await fetch("https://control.msg91.com/api/v5/widget/verifyAccessToken", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json", authkey },
      body: JSON.stringify({ "access-token": accessToken }),
      cache: "no-store",
    });
    const tokenResult = await tokenResponse.json().catch(() => ({}));
    const verifiedPhone = String(tokenResult?.message || "").replace(/\\D/g, "");
    if (!tokenResponse.ok || String(tokenResult?.type || "").toLowerCase() !== "success" || verifiedPhone !== phone) {
      return NextResponse.json({ error: tokenResult?.message || "MSG91 could not validate the verified mobile number." }, { status: 401 });
    }

    return NextResponse.json({ verified: true, phoneVerificationProof: createPhoneVerificationProof(phone) });
  } catch {
    return NextResponse.json({ error: "Could not verify this mobile number. Please try again." }, { status: 500 });
  }
}
