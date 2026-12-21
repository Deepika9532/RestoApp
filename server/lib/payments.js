"use strict";
/* One payment service, separate provider adapters. An adapter is used only when its country AND currency match the restaurant.
   A payment becomes "paid" only through settle(), with data confirmed by the provider: never from a browser message alone. */
const crypto = require("node:crypto");
const { fail, hmac, safeEqual, now, production } = require("./util");

async function http(url, opts) {
  let r; try { r = await fetch(url, { ...opts, signal: AbortSignal.timeout(15000) }); } catch (e) { throw new Error("payment provider not reachable (" + (e.cause && e.cause.code || e.name) + ")"); }
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error("payment provider answered " + r.status + ": " + ((body.error && body.error.description) || body.description || ""));
  return body;
}
const basic = (a, b) => "Basic " + Buffer.from(a + ":" + b).toString("base64");

const razorpay = {
  id: "razorpay", country: "IN", currency: "INR",
  ready: () => !!(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET),
  call: (method, path, body) => http("https://api.razorpay.com/v1" + path, { method, headers: { Authorization: basic(process.env.RAZORPAY_KEY_ID, process.env.RAZORPAY_KEY_SECRET), "Content-Type": "application/json" }, body: body && JSON.stringify(body) }),
  async create(p) {
    const o = await this.call("POST", "/orders", { amount: p.amount_minor_units, currency: "INR", receipt: p.order_id, notes: { order_id: p.order_id, payment_id: p.payment_id } });
    return { reference: o.id, client: { type: "razorpay", key_id: process.env.RAZORPAY_KEY_ID, razorpay_order_id: o.id, amount: p.amount_minor_units, currency: "INR" } };
  },
  /* A failed attempt stays "processing": the customer can try again inside the same Razorpay order. */
  async fetch(p) {
    const list = (await this.call("GET", "/orders/" + encodeURIComponent(p.provider_reference) + "/payments")).items || [];
    let x = list.find((y) => y.status === "captured" || y.status === "refunded");
    if (!x) { const a = list.find((y) => y.status === "authorized"); if (a) x = await this.call("POST", "/payments/" + encodeURIComponent(a.id) + "/capture", { amount: a.amount, currency: a.currency }); }
    return x ? { status: "paid", txn: x.id, amount: x.amount, currency: x.currency, method: x.method } : { status: "processing" };
  },
  async refund(p) { const r = await this.call("POST", "/payments/" + encodeURIComponent(p.provider_transaction_id) + "/refund", { amount: p.amount_minor_units }); return { id: r.id, status: r.status === "processed" ? "refunded" : "refund_pending" }; },
  async refundStatus(p) { const r = await this.call("GET", "/refunds/" + encodeURIComponent(p.refund_id)); return r.status === "processed" ? "refunded" : r.status === "failed" ? "paid" : "refund_pending"; }
};
const yookassa = {
  id: "yookassa", country: "RU", currency: "RUB",
  ready: () => !!(process.env.YOOKASSA_SHOP_ID && process.env.YOOKASSA_SECRET_KEY),
  call: (method, path, body, key) => http("https://api.yookassa.ru/v3" + path, { method, headers: { Authorization: basic(process.env.YOOKASSA_SHOP_ID, process.env.YOOKASSA_SECRET_KEY), "Content-Type": "application/json", ...(key ? { "Idempotence-Key": key } : {}) }, body: body && JSON.stringify(body) }),
  money: (p) => ({ value: (p.amount_minor_units / 100).toFixed(2), currency: "RUB" }),
  async create(p) {
    const base = (process.env.PUBLIC_URL || "http://localhost:" + (process.env.PORT || 3000)).replace(/\/$/, "");
    const o = await this.call("POST", "/payments", { amount: this.money(p), capture: true, description: "RestoApp " + p.order_id, metadata: { order_id: p.order_id, payment_id: p.payment_id }, confirmation: { type: "redirect", return_url: base + "/orders.html?return=1&id=" + p.order_id } }, p.payment_id);
    return { reference: o.id, client: { type: "redirect", confirmation_url: o.confirmation.confirmation_url } };
  },
  async fetch(p) {
    const o = await this.call("GET", "/payments/" + encodeURIComponent(p.provider_reference));
    if (o.status === "succeeded") return { status: "paid", txn: o.id, amount: Math.round(Number(o.amount.value) * 100), currency: o.amount.currency, method: (o.payment_method || {}).type };
    return { status: o.status === "canceled" ? "failed" : "processing" };
  },
  async refund(p) { const r = await this.call("POST", "/refunds", { payment_id: p.provider_transaction_id, amount: this.money(p) }, "refund-" + p.payment_id); return { id: r.id, status: r.status === "succeeded" ? "refunded" : "refund_pending" }; },
  async refundStatus(p) { const r = await this.call("GET", "/refunds/" + encodeURIComponent(p.refund_id)); return r.status === "succeeded" ? "refunded" : r.status === "canceled" ? "paid" : "refund_pending"; }
};
/* Development only. */
const mock = {
  id: "mock", demo: true, ready: () => !production() && process.env.PAYMENT_MOCK === "1",
  async create(p) { return { reference: "mock_" + p.payment_id, client: { type: "mock" } }; },
  async fetch() { return { status: "processing" }; },
  async refund(p) { return { id: "mock_refund_" + p.payment_id, status: "refunded" }; },
  async refundStatus() { return "refunded"; }
};
const ADAPTERS = { razorpay, yookassa, mock };

module.exports = function payments(db) {
  function available(r) {
    if (mock.ready()) return mock;
    const c = r.payment_configuration.online, a = ADAPTERS[c.provider];
    return c.enabled && a && a !== mock && a.country === r.country_code && a.currency === r.currency_code && a.ready() ? a : null;
  }
  const history = (id, note, actor) => { const o = db.get("SELECT order_status, payment_status FROM orders WHERE order_id = ?", id); db.insert("order_history", { order_id: id, status: o.order_status, payment_status: o.payment_status, note: note || "", actor: actor || "", at: now() }); };
  function setStatus(p, status, note, actor, extra) {
    db.tx(() => {
      const e = Object.assign({ payment_status: status }, extra), k = Object.keys(e);
      db.run("UPDATE payments SET " + k.map((x) => x + " = ?").join(", ") + " WHERE payment_id = ?", ...k.map((x) => e[x]), p.payment_id);
      db.run("UPDATE orders SET payment_status = ? WHERE order_id = ?", status, p.order_id);
      history(p.order_id, note, actor);
    });
  }
  const byId = (id) => db.get("SELECT * FROM payments WHERE payment_id = ?", String(id));
  const busy = new Map();

  /* Starts, or continues, the single open online payment of an order. */
  async function start(order, r) {
    const ad = available(r); if (!ad) fail(409, "Online payment is not available at this restaurant right now.");
    let p = db.tx(() => {
      const open = db.get("SELECT * FROM payments WHERE order_id = ? AND payment_status IN ('pending','processing')", order.order_id);
      if (open) return open;
      const id = crypto.randomUUID();
      db.insert("payments", { payment_id: id, order_id: order.order_id, provider: ad.id, currency_code: order.currency_code, amount_minor_units: order.total_minor_units, payment_status: "processing", created_at: now() });
      if (order.payment_status !== "processing") { db.run("UPDATE orders SET payment_status = 'processing' WHERE order_id = ?", order.order_id); history(order.order_id, "New payment attempt"); }
      return byId(id);
    });
    if (!p.client_data) {
      if (!busy.has(p.payment_id)) busy.set(p.payment_id, ADAPTERS[p.provider].create(p).then((c) => db.run("UPDATE payments SET provider_reference = ?, client_data = ? WHERE payment_id = ?", c.reference, JSON.stringify(c.client), p.payment_id)).finally(() => busy.delete(p.payment_id)));
      try { await busy.get(p.payment_id); }
      catch (e) { console.error("[payment]", e.message); if (byId(p.payment_id).payment_status === "processing") setStatus(p, "failed", "The payment could not be started"); fail(502, "The payment could not be started. Your order is saved; you can try paying again."); }
      p = byId(p.payment_id);
    }
    return Object.assign({ payment_id: p.payment_id }, JSON.parse(p.client_data));
  }
  function client(orderId) { const p = db.get("SELECT * FROM payments WHERE order_id = ? AND payment_status = 'processing'", orderId); return p && p.client_data ? Object.assign({ payment_id: p.payment_id }, JSON.parse(p.client_data)) : null; }

  /* Applies a result that the provider confirmed. Safe to call many times. */
  function settle(id, res) {
    db.tx(() => {
      const p = byId(id); if (!p || ["paid", "refund_pending", "refunded", "partially_refunded"].includes(p.payment_status)) return;
      if (res.status === "paid") {
        if (res.amount !== p.amount_minor_units || res.currency !== p.currency_code) { console.error("[payment] amount mismatch for " + p.order_id); db.audit("system", "payment_mismatch", "payment", id, res); return; }
        const o = db.get("SELECT order_status FROM orders WHERE order_id = ?", p.order_id), late = o.order_status === "cancelled" || o.order_status === "rejected";
        setStatus(p, "paid", late ? "Paid after the order was closed: refund needed" : "Payment confirmed by the provider", "", { provider_transaction_id: res.txn, method_detail: res.method || "", verified_by: p.provider, verified_at: now() });
        db.audit("system", "payment_confirmed", "order", p.order_id, { payment_id: id, provider: p.provider });
      } else if (res.status === "failed" && p.payment_status === "processing") setStatus(p, "failed", "The provider reported that the payment was not completed");
    });
  }
  /* Asks the provider for the truth. Used by refresh, webhooks, staff and the timer below. */
  async function reconcile(orderId) {
    for (const p of db.all("SELECT * FROM payments WHERE order_id = ? AND provider <> 'pay_on_pickup' AND provider_reference IS NOT NULL AND payment_status IN ('processing','cancelled','refund_pending')", orderId)) {
      const ad = ADAPTERS[p.provider]; if (!ad || !ad.ready()) continue;
      if (p.payment_status === "refund_pending") { if (p.refund_id) { const s = await ad.refundStatus(p); if (s !== "refund_pending" && byId(p.payment_id).payment_status === "refund_pending") setStatus(p, s, s === "refunded" ? "Refund completed" : "The provider could not complete the refund"); } }
      else settle(p.payment_id, await ad.fetch(p));
    }
  }
  async function refund(orderId, actor) {
    const p = db.tx(() => {
      const x = db.get("SELECT * FROM payments WHERE order_id = ? AND provider <> 'pay_on_pickup' AND payment_status = 'paid'", orderId);
      if (!x) fail(409, "There is no paid online payment to refund.");
      setStatus(x, "refund_pending", "Refund requested", actor); return x;
    });
    try { const r = await ADAPTERS[p.provider].refund(p); if (r.status === "refunded") setStatus(p, "refunded", "Refund completed", actor, { refund_id: r.id }); else db.run("UPDATE payments SET refund_id = ? WHERE payment_id = ?", r.id, p.payment_id); }
    catch (e) { console.error("[refund]", e.message); setStatus(p, "paid", "Refund was not accepted by the provider", actor); fail(502, "The refund was not accepted: " + e.message); }
    db.audit(actor, "payment_refunded", "order", orderId, { payment_id: p.payment_id, amount_minor_units: p.amount_minor_units });
  }

  function mockComplete(id, outcome) {
    if (!mock.ready()) fail(404, "Not found.");
    const p = byId(id); if (!p || p.provider !== "mock") fail(404, "Payment not found.");
    if (p.payment_status !== "processing") fail(409, "This payment is already closed.");
    settle(id, outcome === "success" ? { status: "paid", txn: "mock_txn_" + id.slice(0, 8), amount: p.amount_minor_units, currency: p.currency_code, method: "demo" } : { status: "failed" });
  }
  async function razorpayVerify(b) {
    if (!razorpay.ready()) fail(404, "Not found.");
    const ref = String(b.razorpay_order_id || "");
    if (!safeEqual(hmac(process.env.RAZORPAY_KEY_SECRET, ref + "|" + b.razorpay_payment_id), b.razorpay_signature || "")) fail(400, "The payment signature is not valid.");
    const p = db.get("SELECT * FROM payments WHERE provider = 'razorpay' AND provider_reference = ?", ref); if (!p) fail(404, "Payment not found.");
    settle(p.payment_id, await razorpay.fetch(p));
  }
  /* Webhooks only tell us which payment to look at; the status always comes from the provider's API. */
  async function webhook(provider, raw, headers) {
    let b; try { b = JSON.parse(raw); } catch { fail(400, "Invalid JSON."); }
    let ref;
    if (provider === "razorpay") {
      const s = process.env.RAZORPAY_WEBHOOK_SECRET;
      if (!s || !safeEqual(hmac(s, raw), headers["x-razorpay-signature"] || "")) fail(400, "Invalid signature.");
      const e = b.payload || {}; ref = e.payment && e.payment.entity.order_id || e.order && e.order.entity.id;
      if (!ref && e.refund) { const t = db.get("SELECT provider_reference AS r FROM payments WHERE provider = 'razorpay' AND provider_transaction_id = ?", String(e.refund.entity.payment_id)); ref = t && t.r; }
    } else ref = b.object && (String(b.event).startsWith("refund.") ? b.object.payment_id : b.object.id);
    const p = ref && db.get("SELECT * FROM payments WHERE provider = ? AND provider_reference = ?", provider, String(ref));
    if (p) await reconcile(p.order_id);
  }
  /* Delayed or lost webhooks: check open payments every 5 minutes for 3 days. */
  function watch() {
    setInterval(async () => {
      const since = new Date(Date.now() - 3 * 864e5).toISOString();
      for (const x of db.all("SELECT DISTINCT order_id FROM payments WHERE provider IN ('razorpay','yookassa') AND payment_status IN ('processing','refund_pending') AND created_at > ?", since)) await reconcile(x.order_id).catch((e) => console.error("[reconcile]", x.order_id, e.message));
    }, 300000).unref();
  }
  return { available, start, client, settle, reconcile, refund, setStatus, mockComplete, razorpayVerify, webhook, watch, history };
};
