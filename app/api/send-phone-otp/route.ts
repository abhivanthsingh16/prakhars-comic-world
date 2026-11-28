import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const authkey = process.env.MSG91_AUTHKEY;
    const widgetId = process.env.NEXT_PUBLIC_MSG91_WIDGET_ID || "366b676a4a76353033363535";
    if (!authkey) return NextResponse.json({ error: "OTP service is not configured on the server." }, { status: 503 });
    const body = await request.json();
    const phone = String(body?.phone || "").replace(/\\D/g, "");
    if (!/^91\\d{10}$/.test(phone)) return NextResponse.json({ error: "Enter a valid Indian mobile number." }, { status: 400 });

    const response = await fetch("https://api.msg91.com/api/v5/widget/sendOtp", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json", authkey },
      body: JSON.stringify({ widgetId, identifier: phone }),
      cache: "no-store",
    });
    const result = await response.json().catch(() => ({}));
    const requestId = result?.message || result?.reqId;
    if (!response.ok || String(result?.type || "").toLowerCase() !== "success" || typeof requestId !== "string") {
      return NextResponse.json({ error: result?.message || "MSG91 could not send the OTP. Please try again." }, { status: 502 });
    }
    return NextResponse.json({ sent: true, requestId });
  } catch {
    return NextResponse.json({ error: "Could not send OTP. Please try again." }, { status: 500 });
  }
}
