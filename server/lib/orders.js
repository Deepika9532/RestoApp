"use strict";
/* Order creation, customer views and staff actions. */
const { fail, text, isEmail, isDate, isTime, now, rateLimit, production } = require("./util");
const crypto = require("node:crypto");
const NEXT = { pending: ["confirmed", "rejected"], confirmed: ["preparing", "cancelled"], preparing: ["ready_for_pickup", "cancelled"], ready_for_pickup: ["completed", "cancelled"], completed: [], cancelled: [], rejected: [] };
const P = JSON.parse;

module.exports = function orders(db, core, payments) {
  const row = (id) => db.get("SELECT * FROM orders WHERE order_id = ?", String(id));
  function full(o) {
    const { idempotency_key, customer_id, ...x } = o;
    x.order_items_snapshot = P(o.order_items_snapshot); x.restaurant_snapshot = P(o.restaurant_snapshot);
    x.tax_records = db.all("SELECT * FROM tax_records WHERE order_id = ? ORDER BY tax_record_id", o.order_id).map((t) => ({ ...t, inclusive: !!t.inclusive }));
    x.payments = db.all("SELECT payment_id, provider, provider_transaction_id, currency_code, amount_minor_units, payment_status, method_detail, reference, verified_by, verified_at, created_at FROM payments WHERE order_id = ? ORDER BY rowid", o.order_id);
    x.history = db.all("SELECT status, payment_status, note, actor AS by, at FROM order_history WHERE order_id = ? ORDER BY id", o.order_id);
    return x;
  }
  /* The customer never sees staff names or payment references; a lookup with 4 digits never shows personal details. */
  function forCustomer(o, signedIn) {
    const x = full(o); delete x.payments; x.history.forEach((h) => delete h.by);
    if (!signedIn) for (const k of ["customer_name", "customer_phone", "customer_email", "special_instructions"]) delete x[k];
    if (!signedIn) x.order_items_snapshot.forEach((l) => delete l.notes);
    return x;
  }

  async function create(b, customer) {
    const key = text(b.idempotency_key, 80); if (key.length < 8) fail(422, "The order request is incomplete. Please reload the page and try again.");
    const same = db.get("SELECT * FROM orders WHERE customer_id = ? AND idempotency_key = ?", customer.customer_id, key);
    if (same) return { order: forCustomer(same, true), payment: payments.client(same.order_id), duplicate: true };
    rateLimit("order:" + customer.customer_id, 15, 3600);
    const c = b.customer || {}, name = text(c.name, 80), email = text(c.email, 120), type = b.order_type;
    const r = core.restaurant(b.restaurant_id), pc = r.payment_configuration;
    if (c.country_code !== r.country_code || customer.country_code !== r.country_code) fail(422, "This restaurant is in " + r.country_name + ". Please use a " + r.calling_code + " mobile number.");
    if (core.phone(r.country_code, c.phone) !== customer.phone_e164) fail(401, "Please verify this mobile number first.");
    if (name.length < 2) fail(422, "Please enter your name.");
    if (email && !isEmail(email)) fail(422, "Please enter a valid email address or leave it empty.");
    if (type !== "immediate" && type !== "preorder") fail(422, "Please choose Order Now or Advance Pre-Order.");
    if (!r.pickup[type === "immediate" ? "immediate_enabled" : "preorder_enabled"]) fail(409, "This restaurant does not offer that order type right now.");
    if (!isDate(b.pickup_date) || !isTime(b.pickup_time)) fail(422, "Please choose a pickup date and time.");
    if (production() && !core.addressIsReal(r)) fail(503, "This restaurant is not taking online orders yet because its address has not been published.");
    const online = b.payment_method === "online";
    if (online ? !payments.available(r) : b.payment_method !== "pay_on_pickup" || !pc.pay_on_pickup.enabled) fail(409, "That payment method is not available at this restaurant.");

    const id = db.tx(() => {
      const q = core.quote(r, b.items, type);
      if (q.errors.length) fail(422, q.errors[0]);
      if (b.expected_total_minor_units !== q.total_minor_units) fail(409, "Prices have changed since you opened this page. Please check the new total and confirm again.", { details: { quote: q } });
      core.reserve(r, b.pickup_date, b.pickup_time, q.max_prep_minutes, type);
      const year = core.localNow(r.timezone).date.slice(0, 4);
      const n = db.get("INSERT INTO order_counters (country_code, year, last) VALUES (?,?,1) ON CONFLICT DO UPDATE SET last = last + 1 RETURNING last", r.country_code, year).last;
      const oid = "RO-" + r.country_code + "-" + year + "-" + String(n).padStart(6, "0"), t = now(), cfg = q.tax_configuration, pay = online ? "processing" : "pending";
      db.insert("orders", { order_id: oid, restaurant_id: r.restaurant_id, customer_id: customer.customer_id, customer_name: name, customer_phone: customer.phone_e164, customer_email: email, special_instructions: text(b.special_instructions, 500), order_type: type,
        order_items_snapshot: JSON.stringify(q.items), restaurant_snapshot: JSON.stringify({ restaurant_id: r.restaurant_id, name: r.name, address: r.address, city: r.city, phone: r.phone, country_code: r.country_code, country_name: r.country_name, timezone: r.timezone, currency_code: r.currency_code, tax_registration: cfg.registration }),
        currency_code: r.currency_code, subtotal_minor_units: q.subtotal_minor_units, tax_minor_units: q.tax_minor_units, total_minor_units: q.total_minor_units, pickup_date: b.pickup_date, pickup_time: b.pickup_time, estimated_prep_minutes: q.max_prep_minutes,
        order_status: "pending", payment_method: online ? "online" : "pay_on_pickup", payment_status: pay, idempotency_key: key, created_at: t });
      for (const l of q.tax_lines) db.insert("tax_records", { order_id: oid, restaurant_id: r.restaurant_id, jurisdiction: cfg.jurisdiction, tax_type: l.tax_type, tax_label: l.label, tax_rate_bp: l.rate_bp, taxable_amount_minor_units: q.taxable_minor_units, tax_amount_minor_units: l.amount, inclusive: q.tax_inclusive ? 1 : 0, configuration_version: cfg.configuration_version, effective_from: cfg.effective_from });
      if (!online) db.insert("payments", { payment_id: crypto.randomUUID(), order_id: oid, provider: "pay_on_pickup", currency_code: r.currency_code, amount_minor_units: q.total_minor_units, payment_status: "pending", created_at: t });
      payments.history(oid, "Order placed");
      db.run("UPDATE customers SET customer_name = ?, email = ? WHERE customer_id = ?", name, email || customer.email, customer.customer_id);
      return oid;
    });
    let payment = null, payment_error;
    if (online) try { payment = await payments.start(row(id), r); } catch (e) { payment_error = e.message; }
    return { order: forCustomer(row(id), true), payment, payment_error };
  }

  async function view(id, customer, last4, refresh, ip) {
    let o = row(id); const own = o && customer && o.customer_id === customer.customer_id;
    if (!own) {
      rateLimit("track-ip:" + ip, 30, 900); rateLimit("track-id:" + id, 10, 3600);
      if (!o || !/^\d{4}$/.test(last4 || "") || o.customer_phone.slice(-4) !== last4) fail(404, "We could not find an order with this number and these phone digits.");
    }
    if (refresh) { await payments.reconcile(o.order_id).catch((e) => console.error("[reconcile]", e.message)); o = row(id); }
    return { order: forCustomer(o, own) };
  }
  const account = (c) => ({ customer: { phone_e164: c.phone_e164, customer_name: c.customer_name, verified_at: c.verified_at }, orders: db.all("SELECT * FROM orders WHERE customer_id = ? ORDER BY created_at DESC LIMIT 100", c.customer_id).map((o) => forCustomer(o, true)) });
  async function pay(id, c) {
    let o = row(id); if (!o || o.customer_id !== c.customer_id) fail(404, "Order not found.");
    if (o.payment_method !== "online") fail(409, "This order is paid at the restaurant.");
    await payments.reconcile(id).catch((e) => console.error("[reconcile]", e.message)); o = row(id);
    if (!["processing", "failed"].includes(o.payment_status)) fail(409, o.payment_status === "paid" ? "This order is already paid." : "This order can no longer be paid online.");
    if (!["pending", "confirmed", "preparing", "ready_for_pickup"].includes(o.order_status)) fail(409, "This order is closed.");
    return { payment: await payments.start(o, core.restaurant(o.restaurant_id)) };
  }

  /* ---------- staff ---------- */
  const list = (rid) => db.all("SELECT * FROM orders WHERE restaurant_id = ? ORDER BY created_at DESC LIMIT 1000", rid).map(full);
  function update(id, b, actor) {
    db.tx(() => {
      const o = row(id);
      if (b.order_status !== undefined) {
        const to = b.order_status, reason = text(b.reason, 200), closing = to === "cancelled" || to === "rejected";
        if (!NEXT[o.order_status].includes(to)) fail(409, "An order that is " + o.order_status.replaceAll("_", " ") + " cannot change to " + String(to).replaceAll("_", " ") + ".");
        if (closing && !reason) fail(422, "Please enter a reason.");
        const prep = to === "preparing" ? "in_progress" : to === "ready_for_pickup" || to === "completed" ? "done" : o.preparation_status;
        let pay = o.payment_status;
        if (closing) {
          core.release(o);
          db.run("UPDATE payments SET payment_status = 'cancelled' WHERE order_id = ? AND payment_status IN ('pending','processing')", id);
          if (["pending", "processing", "failed"].includes(pay)) pay = "cancelled";
        }
        db.run("UPDATE orders SET order_status = ?, preparation_status = ?, status_reason = ?, payment_status = ? WHERE order_id = ?", to, prep, closing ? reason : "", pay, id);
        payments.history(id, reason, actor); db.audit(actor, "order_" + to, "order", id, reason ? { reason } : undefined);
      } else if (b.preparation_status !== undefined) {
        if (!["not_started", "in_progress", "done"].includes(b.preparation_status)) fail(422, "Unknown preparation status.");
        if (!["confirmed", "preparing"].includes(o.order_status)) fail(409, "Preparation can only change while the order is confirmed or preparing.");
        db.run("UPDATE orders SET preparation_status = ? WHERE order_id = ?", b.preparation_status, id); db.audit(actor, "order_preparation", "order", id, b.preparation_status);
      } else fail(422, "Nothing to update.");
    });
    return { order: full(row(id)) };
  }
  async function payment(id, b, actor) {
    if (b.action === "mark_paid") db.tx(() => {
      const o = row(id), p = db.get("SELECT * FROM payments WHERE order_id = ? AND provider = 'pay_on_pickup' AND payment_status = 'pending'", id);
      if (!p) fail(409, "There is no open pay-on-pickup payment for this order.");
      if (!core.restaurant(o.restaurant_id).payment_configuration.pay_on_pickup.methods.includes(b.method)) fail(422, "Please choose how the customer paid.");
      payments.setStatus(p, "paid", "Payment received: " + b.method, actor, { method_detail: b.method, reference: text(b.reference, 80), verified_by: actor, verified_at: now() });
      db.audit(actor, "payment_verified", "order", id, { method: b.method, amount_minor_units: p.amount_minor_units });
    });
    else if (b.action === "reconcile") { try { await payments.reconcile(id); } catch (e) { fail(502, e.message); } }
    else if (b.action === "refund") await payments.refund(id, actor);
    else fail(422, "Unknown payment action.");
    return { order: full(row(id)) };
  }

  /* Reports are per restaurant and per currency. RUB and INR are never added together. */
  function reports(rests, from, to) {
    const by_restaurant = rests.map((r) => {
      const all = db.all("SELECT * FROM orders WHERE restaurant_id = ? AND pickup_date BETWEEN ? AND ?", r.restaurant_id, from, to), live = all.filter((o) => o.order_status !== "cancelled" && o.order_status !== "rejected"), paid = all.filter((o) => o.payment_status === "paid");
      const sum = (l, k) => l.reduce((s, o) => s + o[k], 0);
      const group = (k) => Object.values(live.reduce((g, o) => { const x = (g[o[k]] = g[o[k]] || { key: o[k], orders: 0, total_minor_units: 0 }); x.orders++; x.total_minor_units += o.total_minor_units; return g; }, {})).sort((a, b) => (a.key < b.key ? -1 : 1));
      const sold = {}; for (const o of live) for (const l of P(o.order_items_snapshot)) { const x = (sold[l.menu_id] = sold[l.menu_id] || { menu_id: l.menu_id, dish_name: l.dish_name, bev: l.category === "beverages", quantity: 0, revenue_minor_units: 0 }); x.quantity += l.quantity; x.revenue_minor_units += l.total_price_minor_units; }
      const best = (bev) => Object.values(sold).filter((x) => x.bev === bev).sort((a, b) => b.quantity - a.quantity || b.revenue_minor_units - a.revenue_minor_units).slice(0, 10);
      return { restaurant_id: r.restaurant_id, name: r.name, currency_code: r.currency_code, orders: all.length, immediate: all.filter((o) => o.order_type === "immediate").length, preorders: all.filter((o) => o.order_type === "preorder").length, completed: all.filter((o) => o.order_status === "completed").length, cancelled: all.length - live.length,
        booked_value_minor_units: sum(live, "total_minor_units"), paid_revenue_minor_units: sum(paid, "total_minor_units"), tax_collected_minor_units: sum(paid, "tax_minor_units"), by_payment_method: group("payment_method"), by_day: group("pickup_date"), best_dishes: best(false), best_beverages: best(true) };
    });
    const cur = {}; for (const x of by_restaurant) { const c = (cur[x.currency_code] = cur[x.currency_code] || { currency_code: x.currency_code, orders: 0, paid_revenue_minor_units: 0, booked_value_minor_units: 0 }); for (const k of ["orders", "paid_revenue_minor_units", "booked_value_minor_units"]) c[k] += x[k]; }
    return { from, to, by_currency: Object.values(cur), by_restaurant };
  }
  return { row, create, view, account, pay, list, update, payment, reports };
};
