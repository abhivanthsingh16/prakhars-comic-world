import { NextRequest, NextResponse } from "next/server";
import { getCustomerProfile, saveCustomerProfile } from "@/lib/orders";
import { isPhoneVerificationProofValid } from "@/lib/phone-verification";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const digits = String(body?.phone || "").replace(/\\D/g, "");
    const phone = digits.length === 10 ? `91${digits}` : digits;
    if (!/^91\\d{10}$/.test(phone) || !isPhoneVerificationProofValid(phone, body?.phoneVerificationProof)) {
      return NextResponse.json({ error: "Please verify this mobile number again." }, { status: 401 });
    }
    if (body.action === "lookup") {
      const customer = await getCustomerProfile(phone);
      return NextResponse.json({ ok: true, customer });
    }
    if (body.action === "save") {
      const profile = {
        phone,
        name: String(body.name || "").trim(),
        email: String(body.email || "").trim(),
        address: String(body.address || "").trim(),
        city: String(body.city || "").trim(),
        state: String(body.state || "").trim(),
        pincode: String(body.pincode || "").trim(),
      };
      if (!profile.name || !/^\\S+@\\S+\\.\\S+$/.test(profile.email) || !profile.address || !profile.city || !profile.state || !/^\\d{6}$/.test(profile.pincode)) {
        return NextResponse.json({ error: "Please complete your delivery details before saving." }, { status: 400 });
      }
      await saveCustomerProfile(profile);
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json({ error: "Unknown customer action." }, { status: 400 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not access saved customer details." }, { status: 500 });
  }
}
