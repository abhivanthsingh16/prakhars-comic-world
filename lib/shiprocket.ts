const BASE = "https://apiv2.shiprocket.in/v1/external";

let cachedToken: string | null = null;
let tokenExpiresAt = 0;

async function getToken(): Promise<string> {
  if (cachedToken && Date.now() < tokenExpiresAt) return cachedToken;
  const email = process.env.SHIPROCKET_EMAIL;
  const password = process.env.SHIPROCKET_PASSWORD;
  if (!email || !password) throw new Error("Shiprocket API credentials are not configured.");
  const response = await fetch(`${BASE}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
    cache: "no-store",
  });
  const data = await response.json();
  if (!response.ok || !data.token) {
    throw new Error(data.message || "Shiprocket authentication failed. Check the API user credentials in Vercel.");
  }
  cachedToken = data.token as string;
  tokenExpiresAt = Date.now() + 9 * 24 * 60 * 60 * 1000;
  return cachedToken;
}

async function request(path: string, method: "GET" | "POST", body?: unknown) {
  const token = await getToken();
  const response = await fetch(`${BASE}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    cache: "no-store",
  });
  const raw = await response.text();
  let data: any = null;
  try { data = raw ? JSON.parse(raw) : null; } catch { data = { message: raw }; }
  if (!response.ok) {
    const message = data?.message || data?.errors && JSON.stringify(data.errors) || `Shiprocket request failed (${response.status}).`;
    throw new Error(message);
  }
  return data;
}

export function shiprocketGet(path: string) {
  return request(path, "GET");
}

export function shiprocketPost(path: string, body: unknown) {
  return request(path, "POST", body);
}

export async function createShiprocketOrder(input: {
  orderId: string; name: string; email: string; phone: string; address: string;
  city: string; state: string; pincode: string; quantity: number; subtotal: number; shippingCharges: number;
  paymentMethod: "COD" | "Razorpay";
}) {
  const nameParts = input.name.trim().split(/\\s+/);
  const firstName = nameParts.shift() || "Customer";
  const lastName = nameParts.join(" ") || "Customer";
  return shiprocketPost("/orders/create/adhoc", {
    order_id: input.orderId,
    order_date: new Date().toISOString().slice(0, 10) + " 10:00",
    pickup_location: "Home",
    billing_customer_name: firstName,
    billing_last_name: lastName,
    billing_address: input.address,
    billing_city: input.city,
    billing_pincode: input.pincode,
    billing_state: input.state,
    billing_country: "India",
    billing_email: input.email,
    billing_phone: input.phone.replace(/\\D/g, "").slice(-10),
    shipping_is_billing: true,
    order_items: [{
      name: "The Alien Friend Lin",
      sku: "LIN-LEO-BOOK-001",
      units: input.quantity,
      selling_price: 299,
    }],
    payment_method: input.paymentMethod === "COD" ? "COD" : "Prepaid",
    sub_total: input.subtotal,
    shipping_charges: input.shippingCharges,
    length: 25,
    breadth: 15,
    height: Math.max(1, input.quantity),
    weight: 0.2 * input.quantity,
  });
}

export async function assignShiprocketAwb(shipmentId: number, courierId?: number) {
  return shiprocketPost("/courier/assign/awb", {
    shipment_id: shipmentId,
    ...(courierId ? { courier_id: courierId } : {}),
  });
}

export async function generateShiprocketLabel(shipmentId: number) {
  return shiprocketPost("/courier/generate/label", { shipment_id: [shipmentId] });
}

export async function requestShiprocketPickup(shipmentId: number) {
  return shiprocketPost("/courier/generate/pickup", { shipment_id: shipmentId });
}

export async function cancelShiprocketShipment(awb: string) {
  return shiprocketPost("/orders/cancel/shipment/awbs", { awbs: [awb] });
}

export async function trackShiprocketShipment(awb: string) {
  return shiprocketGet(`/courier/track/awb/${encodeURIComponent(awb)}`);
}

export async function generateShiprocketManifest(shipmentId: number) {
  return shiprocketPost("/manifests/generate", { shipment_id: [shipmentId] });
}
