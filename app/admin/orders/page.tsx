"use client";

import { useCallback, useEffect, useState } from "react";

type Order = Record<string, string | number | boolean | null | undefined>;
const field = (o: Order, name: string) => String(o[name] ?? "");
const money = (v: unknown) => `₹${Number(v || 0).toFixed(2)}`;
const indiaDate = (date: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
const dateOffset = (days: number) => { const d = new Date(); d.setDate(d.getDate() + days); return indiaDate(d); };
const orderDate = (o: Order) => {
  const raw = field(o, "Created At");
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? "" : indiaDate(parsed);
};

export default function AdminOrdersPage() {
  const [password, setPassword] = useState("");
  const [signedIn, setSignedIn] = useState(false);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [diagnostic, setDiagnostic] = useState<Record<string, any> | null>(null);
  const [fromDate, setFromDate] = useState(() => dateOffset(-1));
  const [toDate, setToDate] = useState(() => dateOffset(0));
  const [statusFilter, setStatusFilter] = useState("All");
  const [searchText, setSearchText] = useState("");

  const loadOrders = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/admin/orders", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not load orders.");
      setOrders(data.orders || []);
      setSignedIn(true);
      setMessage("");
    } catch (error) {
      setSignedIn(false);
      setMessage(error instanceof Error ? error.message : "Could not load orders.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void loadOrders(); }, [loadOrders]);

  const login = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy("login"); setMessage("");
    try {
      const response = await fetch("/api/admin/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Sign-in failed.");
      setPassword(""); await loadOrders();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Sign-in failed."); }
    finally { setBusy(""); }
  };

  const perform = async (order: Order, action: "book" | "pickup" | "cancel" | "retry_awb") => {
    const id = field(order, "Order ID");
    if (action === "cancel" && !window.confirm("Request cancellation of this Shiprocket shipment? This does not refund the customer.")) return;
    if (action === "retry_awb" && !window.confirm("Retry AWB assignment on the existing Shiprocket shipment using the cheapest currently eligible courier? No new shipment will be created and pickup will not be scheduled.")) return;
    if (action === "pickup" && !window.confirm("Schedule courier pickup now? Only continue if the parcel is packed and labelled.")) return;
    setBusy(id + action); setMessage("");
    try {
      const parts = field(order, "Shipping Address").split(",").map(s => s.trim()).filter(Boolean);
      const pincode = field(order, "Delivery PIN") || parts[parts.length - 1] || "";
      // Only split a full legacy address when it clearly includes street, city, state and PIN.
      // Otherwise send the complete address and let the API resolve city/state from the PIN.
      const hasFullAddress = parts.length >= 4 && /^\d{6}$/.test(parts[parts.length - 1]);
      const state = hasFullAddress ? parts[parts.length - 2] : "";
      const city = hasFullAddress ? parts[parts.length - 3] : "";
      const street = hasFullAddress ? parts.slice(0, -3).join(", ") : field(order, "Shipping Address");
      const payload: Record<string, unknown> = { action, orderId: id, shipmentId: Number(field(order, "Shiprocket Shipment ID")), awb: field(order, "AWB"), pincode };
      if (action === "book") Object.assign(payload, {
        name: field(order, "Customer Name"), email: field(order, "Email"), phone: field(order, "Phone"),
        address: street, city, state, pincode, quantity: Number(field(order, "Quantity")), paymentMethod: field(order, "Payment Method"),
      });
      const response = await fetch("/api/admin/shiprocket", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Shiprocket action failed.");
      if ((action === "book" || action === "retry_awb") && data.labelUrl) window.open(data.labelUrl, "_blank", "noopener,noreferrer");
      setDiagnostic(action === "retry_awb" || (action === "book" && data.awbDiagnostic) ? { ...data, action } : null);
      setMessage(action === "book" ? (data.warning || "Shipment booked. Pickup has NOT been scheduled.") : action === "retry_awb" ? (data.awbAssigned ? `AWB assigned successfully: ${data.awb} (${data.courier}).` : data.warning || "AWB assignment did not succeed.") : action === "pickup" ? "Pickup request sent to Shiprocket." : "Cancellation request sent. Check Shiprocket for final confirmation.");
      await loadOrders();
    } catch (error) { const detail = error instanceof Error ? error.message : "Shiprocket action failed."; setMessage(detail); if (action === "retry_awb") setDiagnostic({ action, warning: detail, awbDiagnostic: { error: detail } }); }
    finally { setBusy(""); }
  };

  const checkCourier = async (order: Order) => {
    const id = field(order, "Order ID");
    const parts = field(order, "Shipping Address").split(",").map(s => s.trim()).filter(Boolean);
    const pincode = field(order, "Delivery PIN") || parts[parts.length - 1] || "";
    setBusy(id + "diagnostic"); setMessage(""); setDiagnostic(null);
    try {
      const response = await fetch("/api/admin/shiprocket", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "check_serviceability", pincode, quantity: Number(field(order, "Quantity")), paymentMethod: field(order, "Payment Method") }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not check courier availability.");
      setDiagnostic(data); setMessage(data.message || "Courier check completed.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Courier check failed."); }
    finally { setBusy(""); }
  };

  const updatePacking = async (order: Order, status: "Packing" | "Packed") => {
    setBusy(field(order, "Order ID") + status); setMessage("");
    try {
      const response = await fetch("/api/admin/orders", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ orderId: field(order, "Order ID"), status }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not update packing status.");
      setOrders(current => current.map(item => field(item, "Order ID") === field(order, "Order ID") ? { ...item, "Order Status": status } : item));
      setMessage(`Order marked as ${status}.`);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not update packing status."); }
    finally { setBusy(""); }
  };

  const signOut = async () => { await fetch("/api/admin/logout", { method: "POST" }); setSignedIn(false); setOrders([]); };

  if (!signedIn) return (
    <main className="min-h-screen bg-slate-950 px-4 pt-28 text-white">
      <form onSubmit={login} className="mx-auto max-w-sm rounded-2xl border border-slate-700 bg-slate-900 p-6">
        <h1 className="text-2xl font-bold">Lin and Leo · Admin</h1>
        <p className="mt-2 text-sm text-slate-400">Sign in to manage orders and Shiprocket shipments.</p>
        <input type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Admin password" className="mt-5 w-full rounded-lg border border-slate-600 bg-slate-800 p-3 text-white" required />
        <button disabled={busy === "login"} className="mt-3 w-full rounded-lg bg-blue-600 p-3 font-bold disabled:opacity-50">{busy === "login" ? "Signing in…" : "Sign in"}</button>
        {message && <p className="mt-3 text-sm text-rose-300">{message}</p>}
      </form>
    </main>
  );

  const newOrders = orders.filter(o => field(o, "Order Status") === "New").length;
  const booked = orders.filter(o => field(o, "Shiprocket Shipment ID")).length;
  const today = dateOffset(0);
  const overdueOrders = orders.filter(o => {
    const status = field(o, "Order Status");
    const paymentReady = field(o, "Payment Method").toLowerCase() === "cod" || field(o, "Payment Status").toLowerCase() === "paid";
    return orderDate(o) !== "" && orderDate(o) < today && ["New", "Packing"].includes(status) && paymentReady;
  });
  const visibleOrders = orders.filter(o => {
    const created = orderDate(o);
    const inDateRange = created && created >= fromDate && created <= toDate;
    const status = field(o, "Order Status") || "New";
    const matchesStatus = statusFilter === "All" || (statusFilter === "Pending packing" ? ["New", "Packing"].includes(status) && (field(o, "Payment Method").toLowerCase() === "cod" || field(o, "Payment Status").toLowerCase() === "paid") : status === statusFilter);
    const q = searchText.trim().toLowerCase();
    const matchesSearch = !q || [field(o, "Customer Name"), field(o, "Phone"), field(o, "Order ID"), field(o, "Shipping Address")].some(v => v.toLowerCase().includes(q));
    return inDateRange && matchesStatus && matchesSearch;
  });

  return (
    <main className="min-h-screen bg-slate-950 px-3 pb-12 pt-24 text-white sm:px-6">
      <div className="mx-auto max-w-7xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h1 className="text-3xl font-extrabold">Order management</h1><p className="mt-1 text-sm text-slate-400">Manage packing, shipment booking and courier pickup.</p></div>
          <div className="flex gap-2"><button onClick={loadOrders} className="rounded-lg border border-slate-600 px-3 py-2 text-sm">Refresh</button><button onClick={signOut} className="rounded-lg border border-slate-600 px-3 py-2 text-sm">Sign out</button></div>
        </div>
        <div className="mt-5 grid grid-cols-3 gap-2">
          <div className="rounded-xl bg-slate-900 p-3"><p className="text-xs text-slate-400">Total orders</p><p className="mt-1 text-2xl font-bold">{orders.length}</p></div>
          <div className="rounded-xl bg-slate-900 p-3"><p className="text-xs text-slate-400">New orders</p><p className="mt-1 text-2xl font-bold">{newOrders}</p></div>
          <div className="rounded-xl bg-slate-900 p-3"><p className="text-xs text-slate-400">Shipment booked</p><p className="mt-1 text-2xl font-bold">{booked}</p></div>
        </div>
        {overdueOrders.length > 0 && <section className="mt-5 rounded-xl border border-amber-500/60 bg-amber-950/60 p-4" role="alert">
          <p className="font-bold text-amber-200">⚠️ Packing reminder: {overdueOrders.length} order{overdueOrders.length === 1 ? "" : "s"} from before today still need packing.</p>
          <p className="mt-1 text-sm text-amber-100/90">{overdueOrders.map(o => `${field(o, "Customer Name")} (${orderDate(o)})`).join(" · ")}</p>
          <button onClick={() => { setFromDate(""); setToDate(today); setStatusFilter("Pending packing"); setSearchText(""); }} className="mt-3 rounded-lg bg-amber-400 px-3 py-2 text-xs font-bold text-slate-950">Show pending orders</button>
        </section>}
        {message && <p role="status" className="mt-4 rounded-lg border border-slate-700 bg-slate-900 p-3 text-sm text-amber-200">{message}</p>}
        <section className="mt-5 rounded-xl border border-slate-800 bg-slate-900 p-4">
          <div className="flex flex-wrap items-end gap-3">
            <label className="grid gap-1 text-xs text-slate-400">From date
              <input type="date" value={fromDate} onChange={e => setFromDate(e.target.value)} className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white" />
            </label>
            <label className="grid gap-1 text-xs text-slate-400">To date
              <input type="date" value={toDate} onChange={e => setToDate(e.target.value)} className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white" />
            </label>
            <label className="grid min-w-36 gap-1 text-xs text-slate-400">Order status
              <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white">
                {["All", "Pending packing", "New", "Packing", "Packed", "Shipment booked", "Pickup scheduled", "Delivered", "Cancelled"].map(s => <option key={s}>{s}</option>)}
              </select>
            </label>
            <label className="grid min-w-48 flex-1 gap-1 text-xs text-slate-400">Search customer / phone / order
              <input value={searchText} onChange={e => setSearchText(e.target.value)} placeholder="Search orders…" className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white" />
            </label>
            <button onClick={() => { setFromDate(dateOffset(-1)); setToDate(today); setStatusFilter("All"); setSearchText(""); }} className="rounded-lg border border-slate-600 px-3 py-2 text-sm">Yesterday + today</button>
            <button onClick={() => { setFromDate(""); setToDate(today); }} className="rounded-lg border border-slate-600 px-3 py-2 text-sm">All dates</button>
          </div>
          <p className="mt-3 text-xs text-slate-400">Showing {visibleOrders.length} of {orders.length} orders · Default view: yesterday and today (India time).</p>
        </section>
        <div className="mt-5 space-y-3">
          {loading && <p className="text-slate-400">Loading orders…</p>}
          {!loading && visibleOrders.length === 0 && <p className="rounded-xl bg-slate-900 p-5 text-slate-400">No orders match these filters.</p>}
          {visibleOrders.map((order, index) => {
            const id = field(order, "Order ID");
            const shipmentId = field(order, "Shiprocket Shipment ID");
            const awb = field(order, "AWB");
            const status = field(order, "Order Status") || "New";
            const isBusy = busy.startsWith(id);
            return <article key={id || index} className="rounded-xl border border-slate-800 bg-slate-900 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div><p className="font-bold">{field(order, "Customer Name") || "Customer"} <span className="ml-1 text-xs font-normal text-slate-400">{id}</span></p><p className="mt-1 text-xs text-slate-400">{field(order, "Created At")} · {field(order, "Phone")}</p><p className="mt-2 text-sm">{field(order, "Shipping Address")}</p></div>
                <div className="text-right"><p className="text-lg font-bold">{money(order["Total (INR)"])}</p><p className="text-xs text-slate-400">{field(order, "Payment Method")} · {field(order, "Payment Status")}</p></div>
              </div>
              <div className="mt-3 flex flex-wrap gap-2 text-xs">
                <span className="rounded-full bg-blue-950 px-3 py-1 text-blue-200">{status}</span>
                {field(order, "Shipment Status") && <span className="rounded-full bg-slate-800 px-3 py-1 text-slate-200">{field(order, "Shipment Status")}</span>}
                {awb && <span className="rounded-full bg-slate-800 px-3 py-1">AWB: {awb}</span>}
                {field(order, "Courier") && <span className="rounded-full bg-slate-800 px-3 py-1">{field(order, "Courier")}</span>}
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                {status === "New" && (field(order, "Payment Method").toLowerCase() === "cod" || field(order, "Payment Status").toLowerCase() === "paid") && <button disabled={isBusy} onClick={() => updatePacking(order, "Packing")} className="rounded-lg border border-slate-600 px-3 py-2 text-xs font-bold">Mark packing</button>}{status === "Packing" && <button disabled={isBusy} onClick={() => updatePacking(order, "Packed")} className="rounded-lg bg-emerald-800 px-3 py-2 text-xs font-bold">Mark packed</button>}{!shipmentId && status === "Packed" && <><button disabled={isBusy} onClick={() => checkCourier(order)} className="rounded-lg border border-cyan-700 px-3 py-2 text-xs font-bold disabled:opacity-50">{busy === id+"diagnostic" ? "Checking…" : "Check courier availability"}</button><button disabled={isBusy} onClick={() => perform(order, "book")} className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-bold disabled:opacity-50">{busy === id+"book" ? "Booking…" : "Book shipment + label"}</button></>}
                {shipmentId && awb && !["Pickup scheduled","Picked up","Delivered","Cancelled","Cancellation Requested"].includes(status) && <button disabled={isBusy} onClick={() => perform(order, "pickup")} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold disabled:opacity-50">{busy === id+"pickup" ? "Scheduling…" : "Schedule pickup"}</button>}{shipmentId && !awb && <><p className="rounded-lg bg-amber-950 px-3 py-2 text-xs text-amber-200">AWB not assigned yet. Do not schedule pickup.</p><button disabled={isBusy} onClick={() => perform(order, "retry_awb")} className="rounded-lg bg-amber-600 px-3 py-2 text-xs font-bold disabled:opacity-50">{busy === id+"retry_awb" ? "Retrying AWB…" : "Retry AWB · cheapest courier"}</button></>}
                {awb && !["Picked up","Delivered","Cancelled","Cancellation Requested"].includes(status) && <button disabled={isBusy} onClick={() => perform(order, "cancel")} className="rounded-lg border border-rose-700 px-3 py-2 text-xs font-bold text-rose-300 disabled:opacity-50">{busy === id+"cancel" ? "Cancelling…" : "Cancel shipment"}</button>}
                {field(order, "Shipping Label URL") && <a href={field(order, "Shipping Label URL")} target="_blank" rel="noreferrer" className="rounded-lg border border-slate-600 px-3 py-2 text-xs">Open label</a>}
                {field(order, "Tracking URL") && <a href={field(order, "Tracking URL")} target="_blank" rel="noreferrer" className="rounded-lg border border-slate-600 px-3 py-2 text-xs">Track shipment</a>}
              </div>
              <p className="mt-3 text-[11px] text-slate-500">Booking a shipment does not request pickup. Schedule pickup only after the parcel is packed and labelled.</p>
            </article>;
          })}
        </div>
        {diagnostic && <section className="mt-4 rounded-xl border border-cyan-800 bg-slate-900 p-4 text-sm">
          <h2 className="font-bold text-cyan-200">{diagnostic.action === "retry_awb" || diagnostic.awbDiagnostic ? "Shiprocket AWB assignment diagnostic" : "Shiprocket courier availability check"}</h2>
          {(diagnostic.action === "retry_awb" || diagnostic.awbDiagnostic) && <><p className="mt-2 text-slate-300">Selected courier: {diagnostic.selectedCourier?.name || diagnostic.awbDiagnostic?.selectedCourier?.name || "Not returned"} · Quoted rate: ₹{diagnostic.quotedRate ?? diagnostic.awbDiagnostic?.selectedCourier?.quotedRate ?? "—"} · Shipment ID: {diagnostic.shipmentId ?? diagnostic.awbDiagnostic?.shipmentId ?? "—"}</p><p className="mt-2 text-amber-200">{diagnostic.warning || (diagnostic.awbAssigned ? "AWB assigned." : "AWB not assigned.")}</p><pre className="mt-3 max-h-80 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-slate-950 p-3 text-xs text-slate-300">{JSON.stringify(diagnostic.awbDiagnostic ?? diagnostic, null, 2)}</pre></>}
          <p className="mt-2 text-slate-300">Pickup PIN {diagnostic.pickupPincode} · Delivery PIN {diagnostic.deliveryPincode} · {diagnostic.paymentMethod} · {diagnostic.parcel?.weightKg} kg · {diagnostic.parcel?.lengthCm} × {diagnostic.parcel?.breadthCm} × {diagnostic.parcel?.heightCm} cm</p>
          <p className="mt-2">{diagnostic.message} ({diagnostic.courierCount} options)</p>
          {diagnostic.couriers?.map((c: any) => <p key={c.courierId} className="mt-2 border-t border-slate-700 pt-2">{c.courierName} · ID {c.courierId} · ₹{c.rate} · COD {c.cod ? "Yes" : "No"} · {c.etd || "ETA unavailable"}</p>)}
        </section>}
      </div>
    </main>
  );
}
