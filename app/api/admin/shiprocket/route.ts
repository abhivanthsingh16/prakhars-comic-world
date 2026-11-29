import { NextRequest, NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/admin-auth";
import { assignShiprocketAwb, cancelShiprocketShipment, createShiprocketOrder, generateShiprocketLabel, generateShiprocketManifest, requestShiprocketPickup, shiprocketGet } from "@/lib/shiprocket";

export const runtime = "nodejs";
async function updateSheet(values: Record<string, unknown>) {
  const url = process.env.GOOGLE_SHEETS_WEBHOOK_URL;
  const secret = process.env.GOOGLE_SHEETS_WEBHOOK_SECRET;
  if (!url || !secret) throw new Error("Order register is not configured.");
  const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "shipping_update", ...values, secret }), cache: "no-store" });
  const data = await response.json();
  if (!response.ok || !data.ok) throw new Error(data.error || "Could not update the order register.");
}
export async function POST(request: NextRequest) {
  if (!isAdminRequest(request)) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  try {
    const body = await request.json();
    const action = String(body.action || "");
    if (action === "check_serviceability") {
      const pincode = String(body.pincode || "").trim();
      const quantity = Number(body.quantity || 1);
      const paymentMethod = String(body.paymentMethod || "").toLowerCase() === "cod" ? "COD" : "Prepaid";
      if (!/^\d{6}$/.test(pincode) || !Number.isInteger(quantity) || quantity < 1 || quantity > 10) {
        return NextResponse.json({ error: "A valid delivery PIN and quantity are required." }, { status: 400 });
      }
      const params = new URLSearchParams({
        pickup_postcode: "263139", delivery_postcode: pincode,
        cod: paymentMethod === "COD" ? "1" : "0",
        weight: (0.2 * quantity).toFixed(2), length: "25", breadth: "15",
        height: String(Math.max(1, quantity)), declared_value: String(299 * quantity),
      });
      const result = await shiprocketGet(`/courier/serviceability/?${params.toString()}`);
      const available = Array.isArray(result?.data?.available_courier_companies) ? result.data.available_courier_companies : [];
      const couriers = available.map((c: Record<string, unknown>) => ({
        courierId: Number(c.courier_company_id || 0),
        courierName: String(c.courier_name || "Unknown courier"),
        rate: Number(c.rate ?? c.freight_charge ?? 0),
        cod: c.cod === true || c.cod === 1 || c.cod === "1",
        etd: String(c.etd || c.estimated_delivery_days || ""),
        rating: c.rating ?? null,
      }));
      return NextResponse.json({
        ok: true, pickupPincode: "263139", deliveryPincode: pincode, paymentMethod,
        parcel: { weightKg: 0.2 * quantity, lengthCm: 25, breadthCm: 15, heightCm: Math.max(1, quantity) },
        courierCount: couriers.length, couriers, rawStatus: result?.status ?? null,
        message: couriers.length ? "Courier options returned by Shiprocket." : "Shiprocket returned no available courier for these details.",
      });
    }
    if (action === "retry_awb") {
      const sheetUrl = process.env.GOOGLE_SHEETS_WEBHOOK_URL;
      const sheetSecret = process.env.GOOGLE_SHEETS_WEBHOOK_SECRET;
      if (!sheetUrl || !sheetSecret) throw new Error("Order register is not configured.");
      const listResponse = await fetch(sheetUrl, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "orders_list", secret: sheetSecret }), cache: "no-store" });
      const listData = await listResponse.json();
      const savedOrder = (listData.orders || []).find((o: Record<string, unknown>) => String(o["Order ID"]) === String(body.orderId));
      if (!listResponse.ok || !listData.ok || !savedOrder) throw new Error("Could not verify this order in the order register.");
      const shipmentId = Number(savedOrder["Shiprocket Shipment ID"] || 0);
      if (!Number.isInteger(shipmentId) || shipmentId <= 0) throw new Error("This order has no existing Shiprocket shipment to retry.");
      if (String(savedOrder["AWB"] || "").trim()) throw new Error("This shipment already has an AWB. Refresh the dashboard.");
      const pincode = String(savedOrder["Delivery PIN"] || "").trim() || String(body.pincode || "").trim();
      const quantity = Number(savedOrder["Quantity"] || 1);
      const paymentMethod = String(savedOrder["Payment Method"] || "").toLowerCase() === "cod" ? "COD" : "Prepaid";
      if (!/^\\d{6}$/.test(pincode) || !Number.isInteger(quantity) || quantity < 1 || quantity > 10) throw new Error("Saved delivery PIN or quantity is invalid.");
      const params = new URLSearchParams({
        pickup_postcode: "263139", delivery_postcode: pincode,
        cod: paymentMethod === "COD" ? "1" : "0",
        weight: (0.2 * quantity).toFixed(2), length: "25", breadth: "15",
        height: String(Math.max(1, quantity)),
        declared_value: String(Number(savedOrder["Book Subtotal (INR)"] || 299 * quantity)),
      });
      const serviceability = await shiprocketGet(`/courier/serviceability/?${params.toString()}`);
      const options = Array.isArray(serviceability?.data?.available_courier_companies) ? serviceability.data.available_courier_companies : [];
      const eligible = options.filter((c: Record<string, unknown>) =>
        Number(c.courier_company_id) > 0 &&
        Number.isFinite(Number(c.rate ?? c.freight_charge)) &&
        (paymentMethod !== "COD" || c.cod === true || c.cod === 1 || c.cod === "1")
      ).sort((a: Record<string, unknown>, b: Record<string, unknown>) =>
        Number(a.rate ?? a.freight_charge) - Number(b.rate ?? b.freight_charge));
      if (!eligible.length) throw new Error("No eligible courier is currently available for this shipment and payment method.");
      const selected = eligible[0];
      const courierId = Number(selected.courier_company_id);
      const courierName = String(selected.courier_name || "Cheapest available courier");
      const quotedRate = Number(selected.rate ?? selected.freight_charge);
      const awbResult = await assignShiprocketAwb(shipmentId, courierId);
      const awbData = awbResult?.response?.data || awbResult?.data || awbResult?.response || awbResult;
      const awb = String(awbData?.awb_code || awbData?.awb || awbResult?.awb_code || "").trim();
      const assignedCourier = String(awbData?.courier_name || awbResult?.courier_name || courierName);
      if (!awb) {
        const diagnostic = {
          httpResult: awbResult,
          selectedCourier: { id: courierId, name: courierName, quotedRate },
          shipmentId,
        };
        await updateSheet({ orderId: body.orderId, shipmentId, courier: courierName, shipmentStatus: "AWB assignment failed; retry available", orderStatus: "Shipment booked" });
        return NextResponse.json({ ok: true, awbAssigned: false, warning: "Shiprocket did not return an AWB. No pickup has been scheduled.", awbDiagnostic: diagnostic });
      }
      const labelResult = await generateShiprocketLabel(shipmentId);
      const labelUrl = String(labelResult?.label_url || labelResult?.response?.label_url || labelResult?.data?.label_url || "");
      await updateSheet({ orderId: body.orderId, shipmentId, awb, courier: assignedCourier, labelUrl, shipmentStatus: "AWB assigned", orderStatus: "Shipment booked", trackingUrl: `https://www.shiprocket.in/shipment-tracking/${awb}` });
      return NextResponse.json({ ok: true, awbAssigned: true, shipmentId, awb, courier: assignedCourier, quotedRate, labelUrl, pickupScheduled: false });
    }
    if (action === "book") {
      const sheetUrl = process.env.GOOGLE_SHEETS_WEBHOOK_URL;
      const sheetSecret = process.env.GOOGLE_SHEETS_WEBHOOK_SECRET;
      if (!sheetUrl || !sheetSecret) throw new Error("Order register is not configured.");
      const listResponse = await fetch(sheetUrl, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "orders_list", secret: sheetSecret }), cache: "no-store" });
      const listData = await listResponse.json();
      const savedOrder = (listData.orders || []).find((o: Record<string, unknown>) => String(o["Order ID"]) === String(body.orderId));
      if (!listResponse.ok || !listData.ok || !savedOrder) throw new Error("Could not verify this order in the order register.");
      if (String(savedOrder["Order Status"]) !== "Packed") throw new Error("Mark this order as Packed in the dashboard before booking its shipment.");

      const required = ["orderId", "name", "email", "phone", "address", "pincode"];
      if (required.some(k => typeof body[k] !== "string" || !body[k].trim()) ||
          !/^\d{6}$/.test(String(body.pincode).trim()) ||
          !Number.isInteger(Number(body.quantity)) || Number(body.quantity) < 1 || Number(body.quantity) > 10) {
        return NextResponse.json({ error: "The order is missing required delivery details. Check customer name, email, phone, address, six-digit PIN and quantity." }, { status: 400 });
      }
      let city = String(body.city || "").trim();
      let state = String(body.state || "").trim();
      const pincode = String(body.pincode || "").trim();
      // Older orders may contain only street/area in Shipping Address. Resolve
      // missing city/state from the six-digit PIN instead of guessing from commas.
      if ((!city || !state) && /^\d{6}$/.test(pincode)) {
        const pinResponse = await fetch(`https://api.postalpincode.in/pincode/${pincode}`, { cache: "no-store" });
        const pinData = await pinResponse.json();
        const office = pinData?.[0]?.Status === "Success" ? pinData?.[0]?.PostOffice?.[0] : null;
        if (office?.District && office?.State) {
          city = city || String(office.District);
          state = state || String(office.State);
        }
      }
      if (!city || !state) {
        throw new Error("The delivery city/state could not be determined from this order's PIN code. Update the customer address before booking.");
      }
      const quantity = Number(body.quantity);
      const paymentMethod = String(savedOrder["Payment Method"] || body.paymentMethod).toLowerCase() === "cod" ? "COD" : "Razorpay";
      const serviceParams = new URLSearchParams({
        pickup_postcode: "263139", delivery_postcode: pincode,
        cod: paymentMethod === "COD" ? "1" : "0",
        weight: (0.2 * quantity).toFixed(2), length: "25", breadth: "15",
        height: String(Math.max(1, quantity)),
        declared_value: String(Number(savedOrder["Book Subtotal (INR)"] || 299 * quantity)),
      });
      const serviceability = await shiprocketGet(`/courier/serviceability/?${serviceParams.toString()}`);
      const options = Array.isArray(serviceability?.data?.available_courier_companies) ? serviceability.data.available_courier_companies : [];
      const eligible = options
        .filter((c: Record<string, unknown>) => Number(c.courier_company_id) > 0 &&
          Number.isFinite(Number(c.rate ?? c.freight_charge)) &&
          (paymentMethod !== "COD" || c.cod === true || c.cod === 1 || c.cod === "1"))
        .sort((a: Record<string, unknown>, b: Record<string, unknown>) =>
          Number(a.rate ?? a.freight_charge) - Number(b.rate ?? b.freight_charge));
      if (!eligible.length) throw new Error(paymentMethod === "COD"
        ? "Shiprocket has no courier available for this PIN and parcel that supports COD."
        : "Shiprocket has no courier available for this PIN and parcel.");
      const selectedCourier = eligible[0];
      const courierId = Number(selectedCourier.courier_company_id);
      const courierName = String(selectedCourier.courier_name || "Selected courier");
      const quotedRate = Number(selectedCourier.rate ?? selectedCourier.freight_charge);

      // Reuse an existing shipment if its AWB assignment previously failed.
      // This prevents creating duplicate Shiprocket shipments on a retry.
      let shipmentId = Number(savedOrder["Shiprocket Shipment ID"] || 0);
      let shiprocketOrderId = Number(savedOrder["Shiprocket Order ID"] || 0);
      const existingAwb = String(savedOrder["AWB"] || "").trim();
      if (existingAwb) throw new Error(`This order already has AWB ${existingAwb}. Refresh the dashboard instead of booking another shipment.`);
      if (!shipmentId) {
        const order = await createShiprocketOrder({
          orderId: String(body.orderId), name: String(body.name), email: String(body.email), phone: String(body.phone),
          address: String(body.address), city, state, pincode,
          quantity,
          subtotal: Number(savedOrder["Book Subtotal (INR)"] || 299 * quantity),
          shippingCharges: Number(savedOrder["Shipping Charge (INR)"] || 0),
          paymentMethod,
        });
        shipmentId = Number(order?.shipment_id || order?.shipment?.shipment_id);
        shiprocketOrderId = Number(order?.order_id || order?.order?.order_id);
        if (!shipmentId) throw new Error(order?.message || "Shiprocket created no shipment ID. Check the Shiprocket response in your account.");
        await updateSheet({ orderId: body.orderId, shiprocketOrderId, shipmentId, courier: courierName, shipmentStatus: "Shipment created; AWB pending", orderStatus: "Shipment booked" });
      }
      const awbResult = await assignShiprocketAwb(shipmentId, courierId);
      const awb = String(awbResult?.response?.data?.awb_code || awbResult?.awb_code || "");
      const courier = String(awbResult?.response?.data?.courier_name || awbResult?.courier_name || "");
      if (!awb) {
        await updateSheet({ orderId: body.orderId, shiprocketOrderId, shipmentId, courier: courierName, shipmentStatus: "Shipment created; AWB pending", orderStatus: "Shipment booked" });
        return NextResponse.json({ ok: true, shipmentId, shiprocketOrderId, selectedCourier: courierName, quotedRate, warning: "Shipment exists, but AWB assignment is still pending. You can retry assignment without creating another shipment. Pickup has not been scheduled.", awbDiagnostic: awbResult });
      }
      const labelResult = await generateShiprocketLabel(shipmentId);
      const labelUrl = String(labelResult?.label_url || labelResult?.response?.label_url || "");
      await updateSheet({ orderId: body.orderId, shiprocketOrderId, shipmentId, awb, courier: courier || courierName, labelUrl, shipmentStatus: "AWB assigned", orderStatus: "Shipment booked", trackingUrl: `https://www.shiprocket.in/shipment-tracking/${awb}` });
      return NextResponse.json({ ok: true, shipmentId, shiprocketOrderId, awb, courier: courier || courierName, quotedRate, selectedCourier: courierName, labelUrl, pickupScheduled: false });
    }
    if (action === "pickup") {
      const shipmentId = Number(body.shipmentId);
      if (!Number.isInteger(shipmentId) || shipmentId <= 0) return NextResponse.json({ error: "Invalid shipment ID." }, { status: 400 });
      const result = await requestShiprocketPickup(shipmentId);
      const manifest = await generateShiprocketManifest(shipmentId);
      const manifestUrl = String(manifest?.manifest_url || "");
      await updateSheet({ orderId: String(body.orderId), shipmentStatus: "Pickup requested", orderStatus: "Pickup scheduled", manifestUrl });
      return NextResponse.json({ ok: true, result, manifestUrl });
    }
    if (action === "cancel") {
      const awb = String(body.awb || "").trim();
      if (!awb) return NextResponse.json({ error: "AWB is required to cancel a shipment." }, { status: 400 });
      const result = await cancelShiprocketShipment(awb);
      await updateSheet({ orderId: String(body.orderId), shipmentStatus: "Cancellation requested", orderStatus: "Cancellation Requested" });
      return NextResponse.json({ ok: true, result, note: "Shiprocket cancellation can take time to reflect. Verify the final status in Shiprocket." });
    }
    return NextResponse.json({ error: "Unknown Shiprocket action." }, { status: 400 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Shiprocket operation failed." }, { status: 502 });
  }
}
