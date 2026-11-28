"use client";

import { FormEvent, useEffect, useState } from "react";

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

type Customer = { name: string; email: string; phone: string; address: string; city: string; state: string };
type ShippingQuote = {
  pincode: string;
  paymentMethod: "COD" | "Prepaid";
  serviceable: boolean;
  codAvailable: boolean;
  cheapest: { courierName: string; rate: number; etd: string } | null;
  couriers: { courierName: string; rate: number; etd: string }[];
  note: string;
};

export default function CheckoutPage() {
  const [quantity, setQuantity] = useState(1);
  const [customer, setCustomer] = useState<Customer>({ name: "", email: "", phone: "", address: "", city: "", state: "" });
  const [pincode, setPincode] = useState("");
  const [pincodeStatus, setPincodeStatus] = useState("");
  const [pincodeLoading, setPincodeLoading] = useState(false);
  const [quote, setQuote] = useState<ShippingQuote | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [scriptReady, setScriptReady] = useState(false);
  const [message, setMessage] = useState("");
  const [method, setMethod] = useState<"Razorpay" | "COD">("Razorpay");
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState("");
  const [otpRequestId, setOtpRequestId] = useState("");
  const [otpLoading, setOtpLoading] = useState(false);
  const [phoneVerified, setPhoneVerified] = useState(false);
  const [phoneVerificationProof, setPhoneVerificationProof] = useState("");
  const [verifiedPhone, setVerifiedPhone] = useState("");
  const [autoOtpAttemptedPhone, setAutoOtpAttemptedPhone] = useState("");
  const subtotal = 299 * quantity;
  const fullAddress = [customer.address, customer.city, customer.state, pincode].filter(Boolean).join(", ");



  useEffect(() => {
    const requestedQuantity = Number(new URLSearchParams(window.location.search).get("quantity") || "1");
    if (Number.isInteger(requestedQuantity)) setQuantity(Math.min(10, Math.max(1, requestedQuantity)));
    if (window.Razorpay) { setScriptReady(true); return; }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => setScriptReady(true);
    script.onerror = () => setMessage("Online payment could not load. You can still choose Cash on Delivery.");
    document.body.appendChild(script);
    return () => { script.onload = null; script.onerror = null; };
  }, []);

  useEffect(() => {
    if (!/^\d{6}$/.test(pincode)) {
      setPincodeStatus("");
      setPincodeLoading(false);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      setPincodeLoading(true);
      setPincodeStatus("");
      try {
        const response = await fetch(`https://api.postalpincode.in/pincode/${pincode}`);
        if (!response.ok) throw new Error("PIN code lookup failed.");
        const data = await response.json();
        const office = data?.[0]?.Status === "Success" ? data?.[0]?.PostOffice?.[0] : null;
        if (!office?.District || !office?.State) throw new Error("We couldn't find this PIN code. Please check it.");
        if (!cancelled) {
          setCustomer((current) => ({ ...current, city: office.District, state: office.State }));
          setPincodeStatus("City and state filled automatically.");
        }
      } catch (error) {
        if (!cancelled) {
          setCustomer((current) => ({ ...current, city: "", state: "" }));
          setPincodeStatus(error instanceof Error ? error.message : "Unable to verify this PIN code.");
        }
      } finally {
        if (!cancelled) setPincodeLoading(false);
      }
    }, 350);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [pincode]);

  useEffect(() => {
    if (!/^\d{6}$/.test(pincode)) { setQuote(null); return; }
    let cancelled = false;
    const timer = setTimeout(async () => {
      setQuoteLoading(true);
      setQuote(null);
      setMessage("");
      try {
        const response = await fetch("/api/shipping-rate", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ pincode, quantity, paymentMethod: method === "COD" ? "COD" : "Prepaid" }),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Could not calculate shipping.");
        if (!cancelled) {
          setQuote(result as ShippingQuote);
          if (!result.serviceable) setMessage("No courier service is available for this PIN code and parcel.");
          else if (method === "COD" && !result.codAvailable) setMessage("Courier service is available, but COD is not available for this PIN code.");
        }
      } catch (error) {
        if (!cancelled) setMessage(error instanceof Error ? error.message : "Shipping calculation failed.");
      } finally { if (!cancelled) setQuoteLoading(false); }
    }, 500);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [pincode, quantity, method]);

  const update = (field: keyof Customer, value: string) => {
    setCustomer((current) => ({ ...current, [field]: value }));
    if (field === "phone") {
      setPhoneVerified(false);
      setPhoneVerificationProof("");
      setVerifiedPhone("");
      setOtpSent(false);
      setOtp("");
      setOtpRequestId("");
      setAutoOtpAttemptedPhone("");
    }
  };

  const startPhoneVerification = async () => {
    setMessage("");
    if (!customer.name.trim()) { setMessage("Enter your name first."); return; }
    const digits = customer.phone.replace(/\D/g, "");
    const mobile = digits.length === 10 ? `91${digits}` : digits;
    if (!/^91\d{10}$/.test(mobile)) {
      setMessage("Enter a valid 10-digit Indian mobile number.");
      return;
    }
    setOtpLoading(true);
    try {
      const response = await fetch("/api/send-phone-otp", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: mobile }),
      });
      const result = await response.json();
      if (!response.ok || !result.sent || !result.requestId) throw new Error(result.error || "Could not send OTP.");
      setOtpRequestId(result.requestId);
      setOtpSent(true);
      setOtpLoading(false);
      setMessage("OTP sent. Enter the 4-digit code you received.");
    } catch (error) {
      setOtpLoading(false);
      setMessage(error instanceof Error ? error.message : "Could not send OTP. Please try again.");
    }
  };

  useEffect(() => {
    const digits = customer.phone.replace(/\D/g, "");
    if (!customer.name.trim() || digits.length !== 10 || phoneVerified || otpSent || otpLoading || autoOtpAttemptedPhone === customer.phone) return;
    const phoneAtStart = customer.phone;
    const timer = window.setTimeout(() => {
      setAutoOtpAttemptedPhone(phoneAtStart);
      void startPhoneVerification();
    }, 700);
    return () => window.clearTimeout(timer);
  }, [customer.name, customer.phone, phoneVerified, otpSent, otpLoading, autoOtpAttemptedPhone]);

  const verifyPhoneOtp = async () => {
    setMessage("");
    if (!/^\d{4}$/.test(otp) || !otpRequestId) {
      setMessage("Enter the 4-digit OTP. If the code expired, request a new one.");
      return;
    }
    setOtpLoading(true);
    try {
      const digits = customer.phone.replace(/\D/g, "");
      const mobile = digits.length === 10 ? `91${digits}` : digits;
      const response = await fetch("/api/confirm-phone-otp", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: mobile, otp, requestId: otpRequestId }),
      });
      const result = await response.json();
      if (!response.ok || !result.verified || !result.phoneVerificationProof) {
        throw new Error(result.error || "Mobile number verification failed.");
      }
      setPhoneVerificationProof(result.phoneVerificationProof);
      setVerifiedPhone(customer.phone);
      setPhoneVerified(true);
      setOtpSent(false);
      setOtp("");
      setOtpRequestId("");
      const profileResponse = await fetch("/api/customer-profile", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "lookup", phone: mobile, phoneVerificationProof: result.phoneVerificationProof }),
      });
      const profileResult = await profileResponse.json();
      if (!profileResponse.ok) throw new Error(profileResult.error || "Could not load saved details.");
      if (profileResult.customer) {
        const saved = profileResult.customer;
        setCustomer((current) => ({ ...current, name: saved.name || current.name, email: saved.email || "", phone: current.phone, address: saved.address || "", city: saved.city || "", state: saved.state || "" }));
        setPincode(String(saved.pincode || ""));
        setMessage("Mobile verified. Your saved delivery details have been filled in.");
      } else {
        setCustomer((current) => ({ ...current, email: "", address: "", city: "", state: "" }));
        setPincode("");
        setMessage("Mobile number verified. Please enter your PIN code and delivery details.");
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not verify this mobile number.");
    } finally {
      setOtpLoading(false);
    }
  };

  const handleCheckout = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setMessage("");
    if (!phoneVerified || verifiedPhone !== customer.phone || !phoneVerificationProof) { setMessage("Please verify your mobile number with OTP before placing the order."); return; }
    if (!customer.city || !customer.state) { setMessage("Please enter a valid PIN code so we can fill your city and state."); return; }
    if (!quote || quote.pincode !== pincode || quote.paymentMethod !== (method === "COD" ? "COD" : "Prepaid") || !quote.serviceable || (method === "COD" && !quote.codAvailable)) {
      setMessage("Please check shipping serviceability again for your PIN code and selected payment method.");
      return;
    }
    setLoading(true);
    try {
      const profileSave = await fetch("/api/customer-profile", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "save", ...customer, pincode, phoneVerificationProof }),
      });
      const profileSaveResult = await profileSave.json();
      if (!profileSave.ok) throw new Error(profileSaveResult.error || "Could not save your delivery details. Please try again.");
      if (method === "COD") {
        const response = await fetch("/api/cod-order", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...customer, address: fullAddress, quantity, pincode, shippingCharge: quote.cheapest?.rate || 0, phoneVerificationProof }),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Could not place COD order.");
        window.location.href = `/payment-success?method=COD&order=${encodeURIComponent(result.orderId)}`;
        return;
      }
      if (!scriptReady || !window.Razorpay) throw new Error("Online payment is still loading. Please try again or select Cash on Delivery.");
      const response = await fetch("/api/create-order", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...customer, quantity, pincode, shippingCharge: quote.cheapest?.rate || 0, phoneVerificationProof }),
      });
      const order = await response.json();
      if (!response.ok) throw new Error(order.error || "Could not start payment.");
      const options = {
        key: order.keyId, amount: order.amount, currency: order.currency,
        name: "Lin and Leo", description: `The Alien Friend Lin x ${quantity}`,
        order_id: order.orderId,
        prefill: { name: customer.name, email: customer.email, contact: customer.phone },
        notes: { shipping_address: fullAddress, quantity: String(quantity) },
        theme: { color: "#facc15" },
        handler: async (payment: Record<string, string>) => {
          try {
            const verification = await fetch("/api/verify-payment", {
              method: "POST", headers: { "Content-Type": "application/json" },
              body: JSON.stringify(payment),
            });
            const result = await verification.json();
            if (!verification.ok || !result.verified) throw new Error(result.error || "Payment could not be verified.");
            window.location.href = `/payment-success?method=Razorpay&order=${encodeURIComponent(order.orderId)}`;
          } catch (error) {
            setMessage(error instanceof Error ? error.message : "Payment verification failed. Please contact us before paying again.");
            setLoading(false);
          }
        },
        modal: { ondismiss: () => setLoading(false) },
      };
      new window.Razorpay(options).open();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Something went wrong. Please try again.");
      setLoading(false);
    }
  };

  const shippingCharge = quote?.serviceable && quote.cheapest ? quote.cheapest.rate : 0;
  const detailsComplete = Boolean(customer.name.trim() && /^\S+@\S+\.\S+$/.test(customer.email.trim()) && customer.address.trim() && customer.city.trim() && customer.state.trim() && /^\d{6}$/.test(pincode));
  const canCheckout = Boolean(detailsComplete && phoneVerified && verifiedPhone === customer.phone && phoneVerificationProof && quote?.serviceable && quote.pincode === pincode && quote.paymentMethod === (method === "COD" ? "COD" : "Prepaid") && (method !== "COD" || quote.codAvailable));
  const checkoutBlockReason = !phoneVerified || verifiedPhone !== customer.phone || !phoneVerificationProof
    ? "Verify your mobile number first"
    : !detailsComplete
      ? "Complete your delivery details"
      : quoteLoading
        ? "Calculating delivery charge…"
        : !quote || quote.pincode !== pincode || quote.paymentMethod !== (method === "COD" ? "COD" : "Prepaid")
          ? "Waiting for delivery quote…"
          : !quote.serviceable
            ? "Delivery is unavailable for this PIN code"
            : method === "COD" && !quote.codAvailable
              ? "COD is unavailable for this PIN code"
              : "";


  return (
    <main className="checkout-page min-h-screen w-full min-w-0 max-w-full overflow-x-clip bg-slate-50 pt-24 text-slate-900">
      <div className="mx-auto w-full min-w-0 max-w-3xl px-2 pb-8 sm:px-6 sm:pb-16">
        <h1 className="text-3xl font-extrabold text-slate-900 sm:text-5xl">Checkout</h1>
        <p className="mt-1 text-sm text-slate-600">Enter your delivery details to continue.</p>
        <form id="checkout-form" onSubmit={handleCheckout} className="mt-3 w-full min-w-0 max-w-full rounded-2xl border border-slate-200 bg-white p-2 shadow-sm sm:mt-6 sm:p-6">

          <section className="w-full min-w-0 max-w-full overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <div className="flex items-center gap-2 border-b border-slate-100 px-3 py-1.5 sm:px-5 sm:py-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-blue-50 text-sm" aria-hidden="true">👤</span>
              <div>
                <h2 className="text-sm font-bold text-slate-900">Contact details</h2>
                <p className="text-xs text-slate-500">Your order updates will be sent here</p>
              </div>
            </div>
            <div className="w-full min-w-0 space-y-1.5 p-2 sm:space-y-3 sm:p-4">
              <label className="block text-xs font-semibold text-slate-700">Full name
                <input required autoComplete="name" value={customer.name} onChange={(e) => update("name", e.target.value)} placeholder="Enter your full name" aria-label="Full name" className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-slate-900 outline-none transition focus:border-blue-500 sm:mt-2 sm:p-4" />
              </label>
              <label className="block text-xs font-semibold text-slate-700">Mobile number
                <input required type="tel" autoComplete="tel" pattern="[0-9+ -]{10,15}" value={customer.phone} readOnly={phoneVerified} onChange={(e) => update("phone", e.target.value)} placeholder="Enter 10-digit mobile number" aria-label="Mobile number" className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-slate-900 outline-none transition focus:border-blue-500 read-only:opacity-70 sm:mt-2 sm:p-4" />
              </label>
              <div className="mt-3">
                {phoneVerified && verifiedPhone === customer.phone ? (
                  <p className="text-xs font-semibold text-emerald-700">✓ Mobile number verified</p>
                ) : (
                  <div className="space-y-3">
                    {otpLoading && !otpSent && <p className="text-sm text-slate-600">Sending verification code automatically...</p>}
                    {otpSent && (
                      <div className="w-full min-w-0 space-y-2">
                        <p role="status" className="text-xs text-emerald-700">OTP request accepted. If the SMS has not arrived, wait a moment and use “Resend OTP”.</p>
                        <div className="flex min-w-0 flex-col gap-2 sm:flex-row">
                        <input inputMode="numeric" maxLength={4} value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="Enter 4-digit OTP" aria-label="4-digit OTP" className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white p-2.5 text-sm text-slate-900 outline-none focus:border-blue-500" />
                        <button type="button" disabled={otpLoading || otp.length !== 4} onClick={verifyPhoneOtp} className="w-full rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50 sm:w-auto">{otpLoading ? "Verifying..." : "Verify OTP"}</button>
                        </div>
                        <button type="button" disabled={otpLoading} onClick={() => { setOtp(""); setOtpRequestId(""); setOtpSent(false); setAutoOtpAttemptedPhone(""); }} className="text-xs font-semibold text-blue-600 underline disabled:opacity-50">Resend OTP</button>
                      </div>
                    )}
                    {autoOtpAttemptedPhone === customer.phone && !otpSent && !otpLoading && !phoneVerified && (
                      <button type="button" onClick={() => setAutoOtpAttemptedPhone("")} className="text-xs font-semibold text-blue-600 underline">Try sending OTP again</button>
                    )}
                    {message && !phoneVerified && <p role="alert" className="text-sm text-rose-300">{message}</p> }
                  </div>
                )}

              </div>

            </div>
          </section>
          {phoneVerified && verifiedPhone === customer.phone && (
          <section className="mb-2 rounded-xl border border-slate-200 bg-white p-2.5 sm:p-4">
            <label className="block text-sm font-semibold text-slate-700">Delivery PIN code
              <input required inputMode="numeric" autoComplete="postal-code" pattern="[0-9]{6}" maxLength={6} value={pincode} onChange={(e) => { const value = e.target.value.replace(/\D/g, "").slice(0, 6); setPincode(value); setQuote(null); setCustomer((current) => ({ ...current, city: "", state: "" })); }} placeholder="Enter 6-digit PIN code" aria-label="6-digit PIN code" className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-slate-900 outline-none transition focus:border-blue-500 sm:mt-2 sm:p-4" />
            </label>
            <div className="mt-1.5 min-h-4 text-xs" aria-live="polite">
              {pincodeLoading ? <span className="text-slate-600">Finding city and state...</span> : pincodeStatus ? <span className={pincodeStatus.includes("filled") ? "text-emerald-700" : "text-rose-700"}>{pincodeStatus}</span> : quoteLoading ? <span className="text-slate-600">Checking delivery availability...</span> : quote?.serviceable ? <span className="text-emerald-700">Delivery available to this PIN code</span> : null}
            </div>
          </section>
          )}
          {phoneVerified && verifiedPhone === customer.phone && (
            <section className="mt-3 overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <div className="flex items-center gap-3 border-b border-slate-100 px-3 py-1.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-50 text-lg" aria-hidden="true">📍</span>
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Delivery address</h2>
                  <p className="text-xs text-slate-500">Where should we deliver your comic?</p>
                </div>
              </div>
              <div className="space-y-1.5 p-2 sm:space-y-3 sm:p-4">
                <label className="block text-xs font-semibold text-slate-700">House / flat, street, area and landmark
                  <textarea required rows={2} autoComplete="street-address" value={customer.address} onChange={(e) => update("address", e.target.value)} placeholder="Enter house number, street, area and landmark" aria-label="House, street and area" className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-slate-900 outline-none transition focus:border-blue-500 sm:mt-2 sm:p-4" />
                </label>
                <label className="block text-xs font-semibold text-slate-700">Email address
                  <input required type="email" autoComplete="email" value={customer.email} onChange={(e) => update("email", e.target.value)} placeholder="Enter email address" aria-label="Email address" className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-slate-900 outline-none transition focus:border-blue-500 sm:mt-2 sm:p-4" />
                </label>

                <div className="grid grid-cols-2 gap-2 sm:gap-4">
                  <label className="block text-xs font-semibold text-slate-700">City
                    <input required readOnly autoComplete="address-level2" value={customer.city} placeholder="Auto-filled from PIN code" aria-label="City" className="mt-1 w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50 px-2 py-2 text-sm text-slate-700 outline-none sm:mt-2 sm:p-4 sm:text-base" />
                  </label>
                  <label className="block text-xs font-semibold text-slate-700">State
                    <input required readOnly autoComplete="address-level1" value={customer.state} placeholder="Auto-filled from PIN code" aria-label="State" className="mt-1 w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50 px-2 py-2 text-sm text-slate-700 outline-none sm:mt-2 sm:p-4 sm:text-base" />
                  </label>
                </div>
              </div>
            </section>
  
          )}
          {phoneVerified && verifiedPhone === customer.phone && (
            <>
            <div className="mt-2">
              <p className="mb-1.5 text-sm font-bold text-slate-900">Choose payment method</p>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => { setMethod("Razorpay"); setQuote(null); }} className={`rounded-xl border p-3 text-left ${method === "Razorpay" ? "border-blue-500 bg-blue-50" : "border-slate-200 bg-white"}`}>
                  <span className="block font-bold">Pay Online</span><span className="mt-1 block text-sm text-slate-600">UPI, cards and net banking</span>
                </button>
                <button type="button" onClick={() => { setMethod("COD"); setQuote(null); }} className={`rounded-xl border p-3 text-left ${method === "COD" ? "border-blue-500 bg-blue-50" : "border-slate-200 bg-white"}`}>
                  <span className="block font-bold">Cash on Delivery</span><span className="mt-1 block text-sm text-slate-600">Pay when your book arrives</span>
                </button>
              </div>
            </div>
            <div className="mt-2 min-h-4 text-xs" aria-live="polite">
              {quoteLoading ? (
                <p className="text-slate-600">Calculating shipping...</p>
              ) : quote?.serviceable && quote.cheapest?.etd ? (
                <p className="text-emerald-200">Estimated delivery: {quote.cheapest.etd}</p>
              ) : message ? (
                <p role="alert" className="flex items-center gap-2 text-rose-300"><span aria-hidden="true" className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-rose-300 font-bold">!</span>{message}</p>
              ) : !/^\d{6}$/.test(pincode) ? (
                <p className="text-slate-600">Enter your 6-digit PIN code to calculate shipping.</p>
              ) : null}
            </div>
  
            <div className="hidden rounded-xl bg-slate-50 p-3 sm:block">
              <div className="flex justify-between gap-4"><span>The Alien Friend Lin x {quantity}</span><span>₹{subtotal}</span></div>
              <div className="mt-2 flex justify-between gap-4 text-sm text-slate-600"><span>Shipping charge</span><span>{quote?.serviceable && quote.pincode === pincode ? `₹${shippingCharge.toFixed(2)}` : quoteLoading ? "Calculating…" : "Enter PIN to calculate"}</span></div>
              <div className="mt-3 flex justify-between border-t border-slate-200 pt-2 text-lg font-bold"><span>Total to pay</span><span>₹{(subtotal + (canCheckout ? shippingCharge : 0)).toFixed(2)}</span></div>
            </div>
            <button type="submit" disabled={loading || !canCheckout} className="hidden mt-4 w-full rounded-full bg-blue-600 py-3 text-base font-bold text-white disabled:cursor-not-allowed disabled:opacity-60 sm:block">
              {loading ? "Processing..." : canCheckout ? `Pay ₹${(subtotal + shippingCharge).toFixed(2)}${method === "COD" ? " on Delivery" : " Online"}` : checkoutBlockReason}
            </button>
  

  
            </>
          )}
          <p className="mt-3 text-center text-xs text-slate-500">Lin and Leo · Secure checkout</p>
        </form>
        <div className="h-24 sm:hidden" aria-hidden="true" />
      </div>
                {phoneVerified && verifiedPhone === customer.phone && (
            <div className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 px-4 pb-[calc(env(safe-area-inset-bottom)+12px)] pt-3 shadow-2xl backdrop-blur sm:hidden">
              <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
                <div className="min-w-0 flex-1"><div className="grid grid-cols-3 gap-2 text-[10px] leading-tight text-slate-500"><span>Book</span><span>Shipping</span><span>Total</span><strong className="text-xs text-slate-800">₹{subtotal.toFixed(2)}</strong><strong className="text-xs text-slate-800">{quote?.serviceable && quote.pincode === pincode ? `₹${shippingCharge.toFixed(2)}` : quoteLoading ? "…" : "—"}</strong><strong className="text-sm text-slate-900">₹{(subtotal + (quote?.serviceable && quote.pincode === pincode ? shippingCharge : 0)).toFixed(2)}</strong></div></div>
                <button type="submit" form="checkout-form" disabled={loading || !canCheckout} className="min-h-12 flex-1 rounded-full bg-blue-600 px-4 py-3 text-sm font-bold text-white disabled:opacity-50">
                  {loading ? "Processing..." : canCheckout ? (method === "COD" ? "Place COD order" : "Pay securely") : checkoutBlockReason}
                </button>
              </div>
            </div>
          )}
    </main>
  );
}

import { FormEvent, useEffect, useState } from "react";

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

type Customer = { name: string; email: string; phone: string; address: string; city: string; state: string };
type ShippingQuote = {
  pincode: string;
  paymentMethod: "COD" | "Prepaid";
  serviceable: boolean;
  codAvailable: boolean;
  cheapest: { courierName: string; rate: number; etd: string } | null;
  couriers: { courierName: string; rate: number; etd: string }[];
  note: string;
};

export default function CheckoutPage() {
  const [quantity, setQuantity] = useState(1);
  const [customer, setCustomer] = useState<Customer>({ name: "", email: "", phone: "", address: "", city: "", state: "" });
  const [pincode, setPincode] = useState("");
  const [pincodeStatus, setPincodeStatus] = useState("");
  const [pincodeLoading, setPincodeLoading] = useState(false);
  const [quote, setQuote] = useState<ShippingQuote | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [scriptReady, setScriptReady] = useState(false);
  const [message, setMessage] = useState("");
  const [method, setMethod] = useState<"Razorpay" | "COD">("Razorpay");
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState("");
  const [otpRequestId, setOtpRequestId] = useState("");
  const [otpLoading, setOtpLoading] = useState(false);
  const [phoneVerified, setPhoneVerified] = useState(false);
  const [phoneVerificationProof, setPhoneVerificationProof] = useState("");
  const [verifiedPhone, setVerifiedPhone] = useState("");
  const [autoOtpAttemptedPhone, setAutoOtpAttemptedPhone] = useState("");
  const subtotal = 299 * quantity;
  const fullAddress = [customer.address, customer.city, customer.state, pincode].filter(Boolean).join(", ");



  useEffect(() => {
    const requestedQuantity = Number(new URLSearchParams(window.location.search).get("quantity") || "1");
    if (Number.isInteger(requestedQuantity)) setQuantity(Math.min(10, Math.max(1, requestedQuantity)));
    if (window.Razorpay) { setScriptReady(true); return; }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => setScriptReady(true);
    script.onerror = () => setMessage("Online payment could not load. You can still choose Cash on Delivery.");
    document.body.appendChild(script);
    return () => { script.onload = null; script.onerror = null; };
  }, []);

  useEffect(() => {
    if (!/^\d{6}$/.test(pincode)) {
      setPincodeStatus("");
      setPincodeLoading(false);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      setPincodeLoading(true);
      setPincodeStatus("");
      try {
        const response = await fetch(`https://api.postalpincode.in/pincode/${pincode}`);
        if (!response.ok) throw new Error("PIN code lookup failed.");
        const data = await response.json();
        const office = data?.[0]?.Status === "Success" ? data?.[0]?.PostOffice?.[0] : null;
        if (!office?.District || !office?.State) throw new Error("We couldn't find this PIN code. Please check it.");
        if (!cancelled) {
          setCustomer((current) => ({ ...current, city: office.District, state: office.State }));
          setPincodeStatus("City and state filled automatically.");
        }
      } catch (error) {
        if (!cancelled) {
          setCustomer((current) => ({ ...current, city: "", state: "" }));
          setPincodeStatus(error instanceof Error ? error.message : "Unable to verify this PIN code.");
        }
      } finally {
        if (!cancelled) setPincodeLoading(false);
      }
    }, 350);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [pincode]);

  useEffect(() => {
    if (!/^\d{6}$/.test(pincode)) { setQuote(null); return; }
    let cancelled = false;
    const timer = setTimeout(async () => {
      setQuoteLoading(true);
      setQuote(null);
      setMessage("");
      try {
        const response = await fetch("/api/shipping-rate", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ pincode, quantity, paymentMethod: method === "COD" ? "COD" : "Prepaid" }),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Could not calculate shipping.");
        if (!cancelled) {
          setQuote(result as ShippingQuote);
          if (!result.serviceable) setMessage("No courier service is available for this PIN code and parcel.");
          else if (method === "COD" && !result.codAvailable) setMessage("Courier service is available, but COD is not available for this PIN code.");
        }
      } catch (error) {
        if (!cancelled) setMessage(error instanceof Error ? error.message : "Shipping calculation failed.");
      } finally { if (!cancelled) setQuoteLoading(false); }
    }, 500);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [pincode, quantity, method]);

  const update = (field: keyof Customer, value: string) => {
    setCustomer((current) => ({ ...current, [field]: value }));
    if (field === "phone") {
      setPhoneVerified(false);
      setPhoneVerificationProof("");
      setVerifiedPhone("");
      setOtpSent(false);
      setOtp("");
      setOtpRequestId("");
      setAutoOtpAttemptedPhone("");
    }
  };

  const startPhoneVerification = async () => {
    setMessage("");
    if (!customer.name.trim()) { setMessage("Enter your name first."); return; }
    const digits = customer.phone.replace(/\D/g, "");
    const mobile = digits.length === 10 ? `91${digits}` : digits;
    if (!/^91\d{10}$/.test(mobile)) {
      setMessage("Enter a valid 10-digit Indian mobile number.");
      return;
    }
    setOtpLoading(true);
    try {
      const response = await fetch("/api/send-phone-otp", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: mobile }),
      });
      const result = await response.json();
      if (!response.ok || !result.sent || !result.requestId) throw new Error(result.error || "Could not send OTP.");
      setOtpRequestId(result.requestId);
      setOtpSent(true);
      setOtpLoading(false);
      setMessage("OTP sent. Enter the 4-digit code you received.");
    } catch (error) {
      setOtpLoading(false);
      setMessage(error instanceof Error ? error.message : "Could not send OTP. Please try again.");
    }
  };

  useEffect(() => {
    const digits = customer.phone.replace(/\D/g, "");
    if (!customer.name.trim() || digits.length !== 10 || phoneVerified || otpSent || otpLoading || autoOtpAttemptedPhone === customer.phone) return;
    const phoneAtStart = customer.phone;
    const timer = window.setTimeout(() => {
      setAutoOtpAttemptedPhone(phoneAtStart);
      void startPhoneVerification();
    }, 700);
    return () => window.clearTimeout(timer);
  }, [customer.name, customer.phone, phoneVerified, otpSent, otpLoading, autoOtpAttemptedPhone]);

  const verifyPhoneOtp = async () => {
    setMessage("");
    if (!/^\d{4}$/.test(otp) || !otpRequestId) {
      setMessage("Enter the 4-digit OTP. If the code expired, request a new one.");
      return;
    }
    setOtpLoading(true);
    try {
      const digits = customer.phone.replace(/\D/g, "");
      const mobile = digits.length === 10 ? `91${digits}` : digits;
      const response = await fetch("/api/confirm-phone-otp", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: mobile, otp, requestId: otpRequestId }),
      });
      const result = await response.json();
      if (!response.ok || !result.verified || !result.phoneVerificationProof) {
        throw new Error(result.error || "Mobile number verification failed.");
      }
      setPhoneVerificationProof(result.phoneVerificationProof);
      setVerifiedPhone(customer.phone);
      setPhoneVerified(true);
      setOtpSent(false);
      setOtp("");
      setOtpRequestId("");
      const profileResponse = await fetch("/api/customer-profile", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "lookup", phone: mobile, phoneVerificationProof: result.phoneVerificationProof }),
      });
      const profileResult = await profileResponse.json();
      if (!profileResponse.ok) throw new Error(profileResult.error || "Could not load saved details.");
      if (profileResult.customer) {
        const saved = profileResult.customer;
        setCustomer((current) => ({ ...current, name: saved.name || current.name, email: saved.email || "", phone: current.phone, address: saved.address || "", city: saved.city || "", state: saved.state || "" }));
        setPincode(String(saved.pincode || ""));
        setMessage("Mobile verified. Your saved delivery details have been filled in.");
      } else {
        setCustomer((current) => ({ ...current, email: "", address: "", city: "", state: "" }));
        setPincode("");
        setMessage("Mobile number verified. Please enter your PIN code and delivery details.");
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not verify this mobile number.");
    } finally {
      setOtpLoading(false);
    }
  };

  const handleCheckout = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setMessage("");
    if (!phoneVerified || verifiedPhone !== customer.phone || !phoneVerificationProof) { setMessage("Please verify your mobile number with OTP before placing the order."); return; }
    if (!customer.city || !customer.state) { setMessage("Please enter a valid PIN code so we can fill your city and state."); return; }
    if (!quote || quote.pincode !== pincode || quote.paymentMethod !== (method === "COD" ? "COD" : "Prepaid") || !quote.serviceable || (method === "COD" && !quote.codAvailable)) {
      setMessage("Please check shipping serviceability again for your PIN code and selected payment method.");
      return;
    }
    setLoading(true);
    try {
      const profileSave = await fetch("/api/customer-profile", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "save", ...customer, pincode, phoneVerificationProof }),
      });
      const profileSaveResult = await profileSave.json();
      if (!profileSave.ok) throw new Error(profileSaveResult.error || "Could not save your delivery details. Please try again.");
      if (method === "COD") {
        const response = await fetch("/api/cod-order", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...customer, address: fullAddress, quantity, pincode, shippingCharge: quote.cheapest?.rate || 0, phoneVerificationProof }),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Could not place COD order.");
        window.location.href = `/payment-success?method=COD&order=${encodeURIComponent(result.orderId)}`;
        return;
      }
      if (!scriptReady || !window.Razorpay) throw new Error("Online payment is still loading. Please try again or select Cash on Delivery.");
      const response = await fetch("/api/create-order", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...customer, quantity, pincode, shippingCharge: quote.cheapest?.rate || 0, phoneVerificationProof }),
      });
      const order = await response.json();
      if (!response.ok) throw new Error(order.error || "Could not start payment.");
      const options = {
        key: order.keyId, amount: order.amount, currency: order.currency,
        name: "Lin and Leo", description: `The Alien Friend Lin x ${quantity}`,
        order_id: order.orderId,
        prefill: { name: customer.name, email: customer.email, contact: customer.phone },
        notes: { shipping_address: fullAddress, quantity: String(quantity) },
        theme: { color: "#facc15" },
        handler: async (payment: Record<string, string>) => {
          try {
            const verification = await fetch("/api/verify-payment", {
              method: "POST", headers: { "Content-Type": "application/json" },
              body: JSON.stringify(payment),
            });
            const result = await verification.json();
            if (!verification.ok || !result.verified) throw new Error(result.error || "Payment could not be verified.");
            window.location.href = `/payment-success?method=Razorpay&order=${encodeURIComponent(order.orderId)}`;
          } catch (error) {
            setMessage(error instanceof Error ? error.message : "Payment verification failed. Please contact us before paying again.");
            setLoading(false);
          }
        },
        modal: { ondismiss: () => setLoading(false) },
      };
      new window.Razorpay(options).open();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Something went wrong. Please try again.");
      setLoading(false);
    }
  };

  const shippingCharge = quote?.serviceable && quote.cheapest ? quote.cheapest.rate : 0;
  const detailsComplete = Boolean(customer.name.trim() && /^\S+@\S+\.\S+$/.test(customer.email.trim()) && customer.address.trim() && customer.city.trim() && customer.state.trim() && /^\d{6}$/.test(pincode));
  const canCheckout = Boolean(detailsComplete && phoneVerified && verifiedPhone === customer.phone && phoneVerificationProof && quote?.serviceable && quote.pincode === pincode && quote.paymentMethod === (method === "COD" ? "COD" : "Prepaid") && (method !== "COD" || quote.codAvailable));


  return (
    <main className="checkout-page min-h-screen w-full min-w-0 max-w-full overflow-x-clip bg-slate-50 pt-24 text-slate-900">
      <div className="mx-auto w-full min-w-0 max-w-3xl px-2 pb-8 sm:px-6 sm:pb-16">
        <h1 className="text-3xl font-extrabold text-slate-900 sm:text-5xl">Checkout</h1>
        <p className="mt-1 text-sm text-slate-600">Enter your delivery details to continue.</p>
        <form id="checkout-form" onSubmit={handleCheckout} className="mt-3 w-full min-w-0 max-w-full rounded-2xl border border-slate-200 bg-white p-2 shadow-sm sm:mt-6 sm:p-6">

          <section className="w-full min-w-0 max-w-full overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <div className="flex items-center gap-2 border-b border-slate-100 px-3 py-1.5 sm:px-5 sm:py-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-blue-50 text-sm" aria-hidden="true">👤</span>
              <div>
                <h2 className="text-sm font-bold text-slate-900">Contact details</h2>
                <p className="text-xs text-slate-500">Your order updates will be sent here</p>
              </div>
            </div>
            <div className="w-full min-w-0 space-y-1.5 p-2 sm:space-y-3 sm:p-4">
              <label className="block text-xs font-semibold text-slate-700">Full name
                <input required autoComplete="name" value={customer.name} onChange={(e) => update("name", e.target.value)} placeholder="Enter your full name" aria-label="Full name" className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-slate-900 outline-none transition focus:border-blue-500 sm:mt-2 sm:p-4" />
              </label>
              <label className="block text-xs font-semibold text-slate-700">Mobile number
                <input required type="tel" autoComplete="tel" pattern="[0-9+ -]{10,15}" value={customer.phone} readOnly={phoneVerified} onChange={(e) => update("phone", e.target.value)} placeholder="Enter 10-digit mobile number" aria-label="Mobile number" className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-slate-900 outline-none transition focus:border-blue-500 read-only:opacity-70 sm:mt-2 sm:p-4" />
              </label>
              <div className="mt-3">
                {phoneVerified && verifiedPhone === customer.phone ? (
                  <p className="text-xs font-semibold text-emerald-700">✓ Mobile number verified</p>
                ) : (
                  <div className="space-y-3">
                    {otpLoading && !otpSent && <p className="text-sm text-slate-600">Sending verification code automatically...</p>}
                    {otpSent && (
                      <div className="w-full min-w-0 space-y-2">
                        <p role="status" className="text-xs text-emerald-700">OTP request accepted. If the SMS has not arrived, wait a moment and use “Resend OTP”.</p>
                        <div className="flex min-w-0 flex-col gap-2 sm:flex-row">
                        <input inputMode="numeric" maxLength={4} value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="Enter 4-digit OTP" aria-label="4-digit OTP" className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white p-2.5 text-sm text-slate-900 outline-none focus:border-blue-500" />
                        <button type="button" disabled={otpLoading || otp.length !== 4} onClick={verifyPhoneOtp} className="w-full rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50 sm:w-auto">{otpLoading ? "Verifying..." : "Verify OTP"}</button>
                        </div>
                        <button type="button" disabled={otpLoading} onClick={() => { setOtp(""); setOtpRequestId(""); setOtpSent(false); setAutoOtpAttemptedPhone(""); }} className="text-xs font-semibold text-blue-600 underline disabled:opacity-50">Resend OTP</button>
                      </div>
                    )}
                    {autoOtpAttemptedPhone === customer.phone && !otpSent && !otpLoading && !phoneVerified && (
                      <button type="button" onClick={() => setAutoOtpAttemptedPhone("")} className="text-xs font-semibold text-blue-600 underline">Try sending OTP again</button>
                    )}
                    {message && !phoneVerified && <p role="alert" className="text-sm text-rose-300">{message}</p> }
                  </div>
                )}

              </div>

            </div>
          </section>
          {phoneVerified && verifiedPhone === customer.phone && (
          <section className="mb-2 rounded-xl border border-slate-200 bg-white p-2.5 sm:p-4">
            <label className="block text-sm font-semibold text-slate-700">Delivery PIN code
              <input required inputMode="numeric" autoComplete="postal-code" pattern="[0-9]{6}" maxLength={6} value={pincode} onChange={(e) => { const value = e.target.value.replace(/\D/g, "").slice(0, 6); setPincode(value); setQuote(null); setCustomer((current) => ({ ...current, city: "", state: "" })); }} placeholder="Enter 6-digit PIN code" aria-label="6-digit PIN code" className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-slate-900 outline-none transition focus:border-blue-500 sm:mt-2 sm:p-4" />
            </label>
            <div className="mt-1.5 min-h-4 text-xs" aria-live="polite">
              {pincodeLoading ? <span className="text-slate-600">Finding city and state...</span> : pincodeStatus ? <span className={pincodeStatus.includes("filled") ? "text-emerald-700" : "text-rose-700"}>{pincodeStatus}</span> : quoteLoading ? <span className="text-slate-600">Checking delivery availability...</span> : quote?.serviceable ? <span className="text-emerald-700">Delivery available to this PIN code</span> : null}
            </div>
          </section>
          )}
          {phoneVerified && verifiedPhone === customer.phone && (
            <section className="mt-3 overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <div className="flex items-center gap-3 border-b border-slate-100 px-3 py-1.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-50 text-lg" aria-hidden="true">📍</span>
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Delivery address</h2>
                  <p className="text-xs text-slate-500">Where should we deliver your comic?</p>
                </div>
              </div>
              <div className="space-y-1.5 p-2 sm:space-y-3 sm:p-4">
                <label className="block text-xs font-semibold text-slate-700">House / flat, street, area and landmark
                  <textarea required rows={2} autoComplete="street-address" value={customer.address} onChange={(e) => update("address", e.target.value)} placeholder="Enter house number, street, area and landmark" aria-label="House, street and area" className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-slate-900 outline-none transition focus:border-blue-500 sm:mt-2 sm:p-4" />
                </label>
                <label className="block text-xs font-semibold text-slate-700">Email address
                  <input required type="email" autoComplete="email" value={customer.email} onChange={(e) => update("email", e.target.value)} placeholder="Enter email address" aria-label="Email address" className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-slate-900 outline-none transition focus:border-blue-500 sm:mt-2 sm:p-4" />
                </label>

                <div className="grid grid-cols-2 gap-2 sm:gap-4">
                  <label className="block text-xs font-semibold text-slate-700">City
                    <input required readOnly autoComplete="address-level2" value={customer.city} placeholder="Auto-filled from PIN code" aria-label="City" className="mt-1 w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50 px-2 py-2 text-sm text-slate-700 outline-none sm:mt-2 sm:p-4 sm:text-base" />
                  </label>
                  <label className="block text-xs font-semibold text-slate-700">State
                    <input required readOnly autoComplete="address-level1" value={customer.state} placeholder="Auto-filled from PIN code" aria-label="State" className="mt-1 w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50 px-2 py-2 text-sm text-slate-700 outline-none sm:mt-2 sm:p-4 sm:text-base" />
                  </label>
                </div>
              </div>
            </section>
  
          )}
          {phoneVerified && verifiedPhone === customer.phone && (
            <>
            <div className="mt-2">
              <p className="mb-1.5 text-sm font-bold text-slate-900">Choose payment method</p>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => { setMethod("Razorpay"); setQuote(null); }} className={`rounded-xl border p-3 text-left ${method === "Razorpay" ? "border-blue-500 bg-blue-50" : "border-slate-200 bg-white"}`}>
                  <span className="block font-bold">Pay Online</span><span className="mt-1 block text-sm text-slate-600">UPI, cards and net banking</span>
                </button>
                <button type="button" onClick={() => { setMethod("COD"); setQuote(null); }} className={`rounded-xl border p-3 text-left ${method === "COD" ? "border-blue-500 bg-blue-50" : "border-slate-200 bg-white"}`}>
                  <span className="block font-bold">Cash on Delivery</span><span className="mt-1 block text-sm text-slate-600">Pay when your book arrives</span>
                </button>
              </div>
            </div>
            <div className="mt-2 min-h-4 text-xs" aria-live="polite">
              {quoteLoading ? (
                <p className="text-slate-600">Calculating shipping...</p>
              ) : quote?.serviceable && quote.cheapest?.etd ? (
                <p className="text-emerald-200">Estimated delivery: {quote.cheapest.etd}</p>
              ) : message ? (
                <p role="alert" className="flex items-center gap-2 text-rose-300"><span aria-hidden="true" className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-rose-300 font-bold">!</span>{message}</p>
              ) : !/^\d{6}$/.test(pincode) ? (
                <p className="text-slate-600">Enter your 6-digit PIN code to calculate shipping.</p>
              ) : null}
            </div>
  
            <div className="hidden rounded-xl bg-slate-50 p-3 sm:block">
              <div className="flex justify-between gap-4"><span>The Alien Friend Lin x {quantity}</span><span>₹{subtotal}</span></div>
              <div className="mt-2 flex justify-between gap-4 text-sm text-slate-600"><span>Shipping charge</span><span>{quote?.serviceable && quote.pincode === pincode ? `₹${shippingCharge.toFixed(2)}` : quoteLoading ? "Calculating…" : "Enter PIN to calculate"}</span></div>
              <div className="mt-3 flex justify-between border-t border-slate-200 pt-2 text-lg font-bold"><span>Total to pay</span><span>₹{(subtotal + (canCheckout ? shippingCharge : 0)).toFixed(2)}</span></div>
            </div>
            <button type="submit" disabled={loading || !canCheckout} className="hidden mt-4 w-full rounded-full bg-blue-600 py-3 text-base font-bold text-white disabled:cursor-not-allowed disabled:opacity-60 sm:block">
              {loading ? "Processing..." : canCheckout ? `Pay ₹${(subtotal + shippingCharge).toFixed(2)}${method === "COD" ? " on Delivery" : " Online"}` : checkoutBlockReason}
            </button>
  

  
            </>
          )}
          <p className="mt-3 text-center text-xs text-slate-500">Lin and Leo · Secure checkout</p>
        </form>
        <div className="h-24 sm:hidden" aria-hidden="true" />
      </div>
                {phoneVerified && verifiedPhone === customer.phone && (
            <div className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 px-4 pb-[calc(env(safe-area-inset-bottom)+12px)] pt-3 shadow-2xl backdrop-blur sm:hidden">
              <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
                <div className="min-w-0 flex-1"><div className="grid grid-cols-3 gap-2 text-[10px] leading-tight text-slate-500"><span>Book</span><span>Shipping</span><span>Total</span><strong className="text-xs text-slate-800">₹{subtotal.toFixed(2)}</strong><strong className="text-xs text-slate-800">{quote?.serviceable && quote.pincode === pincode ? `₹${shippingCharge.toFixed(2)}` : quoteLoading ? "…" : "—"}</strong><strong className="text-sm text-slate-900">₹{(subtotal + (quote?.serviceable && quote.pincode === pincode ? shippingCharge : 0)).toFixed(2)}</strong></div></div>
                <button type="submit" form="checkout-form" disabled={loading || !canCheckout} className="min-h-12 flex-1 rounded-full bg-blue-600 px-4 py-3 text-sm font-bold text-white disabled:opacity-50">
                  {loading ? "Processing..." : canCheckout ? (method === "COD" ? "Place COD order" : "Pay securely") : checkoutBlockReason}
                </button>
              </div>
            </div>
          )}
    </main>
  );
}
