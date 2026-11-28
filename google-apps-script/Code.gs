const SHARED_SECRET = "REPLACE_WITH_A_LONG_RANDOM_SECRET";

function setupSheet() {
  const ss = SpreadsheetApp.create("Lin and Leo Orders");
  const sheet = ss.getActiveSheet();
  sheet.setName("Orders");
  sheet.appendRow([
    "Order ID", "Created At", "Customer Name", "Email", "Phone", "Shipping Address",
    "Quantity", "Book Subtotal (INR)", "Payment Method", "Payment Status", "Order Status",
    "Razorpay Order ID", "Razorpay Payment ID", "Shipping Charge (INR)", "Total (INR)", "Delivery PIN"
  ]);
  const customers = ss.insertSheet("Customers");
  customers.appendRow(["Phone", "Customer Name", "Email", "Address", "City", "State", "PIN Code", "Updated At"]);
  customers.setFrozenRows(1);
  customers.getRange(1, 1, 1, 8).setFontWeight("bold");
  sheet.setFrozenRows(1);
  sheet.getRange(1, 1, 1, 16).setFontWeight("bold");
  PropertiesService.getScriptProperties().setProperty("SPREADSHEET_ID", ss.getId());
  Logger.log("Your order sheet: " + ss.getUrl());
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    const data = JSON.parse((e.postData && e.postData.contents) || "{}");
    if (data.secret !== SHARED_SECRET || SHARED_SECRET.indexOf("REPLACE_") === 0) {
      return json({ ok: false, error: "Unauthorized" });
    }
    lock.waitLock(10000);
    const id = PropertiesService.getScriptProperties().getProperty("SPREADSHEET_ID");
    if (!id) return json({ ok: false, error: "Run setupSheet first" });
    const ss = SpreadsheetApp.openById(id);
    const sheet = ss.getSheetByName("Orders");
    if (data.action === "customer_lookup") {
      let customers = ss.getSheetByName("Customers");
      if (!customers) { customers = ss.insertSheet("Customers"); customers.appendRow(["Phone", "Customer Name", "Email", "Address", "City", "State", "PIN Code", "Updated At"]); customers.setFrozenRows(1); }
      const phone = String(data.phone || "").replace(/\D/g, "");
      const rows = customers.getDataRange().getValues();
      for (let i = rows.length - 1; i >= 1; i--) {
        if (String(rows[i][0]).replace(/\D/g, "") === phone) {
          return json({ ok: true, customer: { phone, name: rows[i][1] || "", email: rows[i][2] || "", address: rows[i][3] || "", city: rows[i][4] || "", state: rows[i][5] || "", pincode: String(rows[i][6] || "") } });
        }
      }
      return json({ ok: true, customer: null });
    }
    if (data.action === "customer_save") {
      const customers = ss.getSheetByName("Customers") || ss.insertSheet("Customers");
      if (customers.getLastRow() === 0) customers.appendRow(["Phone", "Customer Name", "Email", "Address", "City", "State", "PIN Code", "Updated At"]);
      const phone = String(data.phone || "").replace(/\D/g, "");
      if (!/^91\d{10}$/.test(phone) || !data.name || !data.email || !data.address || !/^\d{6}$/.test(String(data.pincode || ""))) return json({ ok: false, error: "Invalid customer profile" });
      const row = [phone, data.name, data.email, data.address, data.city || "", data.state || "", String(data.pincode), new Date()];
      const rows = customers.getDataRange().getValues();
      let target = 0;
      for (let i = 1; i < rows.length; i++) if (String(rows[i][0]).replace(/\D/g, "") === phone) { target = i + 1; break; }
      if (target) customers.getRange(target, 1, 1, row.length).setValues([row]);
      else customers.appendRow(row);
      return json({ ok: true });
    }
    if (data.action === "orders_list") {
      ensureShippingColumns_(sheet);
      const values = sheet.getDataRange().getValues();
      const headers = values[0].map(String);
      const rows = values.slice(1).filter(r => r[0]).map(r => {
        const item = {};
        headers.forEach((h, i) => item[h] = r[i] instanceof Date ? r[i].toISOString() : r[i]);
        return item;
      }).reverse();
      return json({ ok: true, orders: rows });
    }
    if (data.action === "shipping_update") {
      ensureShippingColumns_(sheet);
      const values = sheet.getDataRange().getValues();
      const headers = values[0].map(String);
      const rowIndex = values.findIndex((r, i) => i > 0 && String(r[0]) === String(data.orderId));
      if (rowIndex < 1) return json({ ok: false, error: "Order not found" });
      const set = (header, value) => {
        const col = headers.indexOf(header);
        if (col >= 0 && value !== undefined) sheet.getRange(rowIndex + 1, col + 1).setValue(value);
      };
      set("Shiprocket Order ID", data.shiprocketOrderId);
      set("Shiprocket Shipment ID", data.shipmentId);
      set("AWB", data.awb);
      set("Courier", data.courier);
      set("Shipping Label URL", data.labelUrl);
      set("Shipment Status", data.shipmentStatus);
      set("Order Status", data.orderStatus);
      set("Tracking URL", data.trackingUrl);
      set("Manifest URL", data.manifestUrl);
      return json({ ok: true });
    }
    if (data.action === "create") {
      if (sheet.getLastColumn() < 16) sheet.getRange(1, 14, 1, 3).setValues([["Shipping Charge (INR)", "Total (INR)", "Delivery PIN"]]);
      sheet.appendRow([
        data.orderId, new Date(), data.name, data.email, data.phone, data.address,
        data.quantity, data.subtotal, data.paymentMethod, data.paymentStatus,
        "New", data.razorpayOrderId || "", "", data.shippingCharge || 0, data.total || data.subtotal || 0, data.pincode || ""
      ]);
      return json({ ok: true });
    }
    if (data.action === "paid") {
      const values = sheet.getDataRange().getValues();
      for (let i = values.length - 1; i >= 1; i--) {
        if (values[i][0] === data.orderId) {
          sheet.getRange(i + 1, 10).setValue("Paid");
          sheet.getRange(i + 1, 13).setValue(data.paymentId);
          return json({ ok: true });
        }
      }
      if (data.name && data.email && data.phone && data.address && data.quantity) {
        sheet.appendRow([
          data.orderId, new Date(), data.name, data.email, data.phone, data.address,
          data.quantity, data.subtotal || 0, "Razorpay", "Paid", "New",
          data.razorpayOrderId || data.orderId, data.paymentId || "",
          data.shippingCharge || 0, data.total || data.subtotal || 0, data.pincode || ""
        ]);
        return json({ ok: true, createdFromVerifiedPayment: true });
      }
      return json({ ok: false, error: "Order not found" });
    }
    return json({ ok: false, error: "Unknown action" });
  } catch (err) {
    return json({ ok: false, error: String(err) });
  } finally {
    try { lock.releaseLock(); } catch (_) {}
  }
}

function json(value) {
  return ContentService.createTextOutput(JSON.stringify(value))
    .setMimeType(ContentService.MimeType.JSON);
}

function ensureShippingColumns_(sheet) {
  const required = ["Shiprocket Order ID", "Shiprocket Shipment ID", "AWB", "Courier", "Shipping Label URL", "Shipment Status", "Tracking URL", "Manifest URL"];
  const last = Math.max(1, sheet.getLastColumn());
  const headers = sheet.getRange(1, 1, 1, last).getValues()[0].map(String);
  required.forEach(name => {
    if (headers.indexOf(name) === -1) {
      sheet.getRange(1, sheet.getLastColumn() + 1).setValue(name).setFontWeight("bold");
      headers.push(name);
    }
  });
}
