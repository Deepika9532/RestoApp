"use strict";
/* SMS one-time codes. Codes are stored only as HMAC hashes. Without a provider, development mode shows the code on screen; production never does. */
const crypto = require("node:crypto");
const { fail, hmac, sha256, token, safeEqual, now, rateLimit, production } = require("./util");
const TTL = 5 * 60e3, COOLDOWN = 60e3, MAX_ATTEMPTS = 5, SESSION = 12 * 3600e3;

async function call(url, opts) {
  const r = await fetch(url, { ...opts, signal: AbortSignal.timeout(12000) });
  return { ok: r.ok, body: await r.json().catch(() => ({})) };
}
const adapters = {
  smsru: { ready: () => !!process.env.SMSRU_API_ID, async send(phone, code) {
    const q = new URLSearchParams({ api_id: process.env.SMSRU_API_ID, to: phone.slice(1), msg: "RestoApp: код подтверждения " + code, json: "1" });
    if (process.env.SMSRU_FROM) q.set("from", process.env.SMSRU_FROM);
    const r = await call("https://sms.ru/sms/send", { method: "POST", body: q }), s = Object.values(r.body.sms || {})[0];
    if (!r.ok || r.body.status !== "OK" || !s || s.status !== "OK") throw new Error("SMS.ru: " + ((s && s.status_text) || r.body.status_text || "request failed"));
  } },
  msg91: { ready: () => !!(process.env.MSG91_AUTH_KEY && process.env.MSG91_TEMPLATE_ID), async send(phone, code) {
    const q = new URLSearchParams({ template_id: process.env.MSG91_TEMPLATE_ID, mobile: phone.slice(1), otp: code });
    const r = await call("https://control.msg91.com/api/v5/otp?" + q, { method: "POST", headers: { authkey: process.env.MSG91_AUTH_KEY, "Content-Type": "application/json" }, body: "{}" });
    if (!r.ok || r.body.type !== "success") throw new Error("MSG91: " + (r.body.message || "request failed"));
  } }
};
const FOR = { RU: "smsru", IN: "msg91" };

module.exports = function otp(db) {
  const secret = process.env.OTP_SECRET || crypto.randomBytes(32).toString("hex");
  const adapter = (cc) => { const n = process.env["SMS_PROVIDER_" + cc]; return n && n === FOR[cc] && adapters[n].ready() ? adapters[n] : null; };
  const status = (cc) => ({ available: !!adapter(cc) || !production(), demo: !adapter(cc) && !production() });

  async function send(country, phone, ip) {
    const ad = adapter(country); if (!ad && production()) fail(503, "SMS verification is not available for this country yet. Please call the restaurant.");
    const old = db.get("SELECT * FROM otp_codes WHERE phone_e164 = ?", phone), t = Date.now();
    if (old && t - old.sent_at < COOLDOWN) { const s = Math.ceil((COOLDOWN - (t - old.sent_at)) / 1000); fail(429, "Please wait " + s + " seconds before asking for a new code.", { retry_after: s }); }
    rateLimit("otp-ip:" + ip, 20, 3600); rateLimit("otp-ph:" + phone, 5, 3600, "Too many codes were sent to this number. Please try again in an hour.");
    const code = String(crypto.randomInt(0, 1e6)).padStart(6, "0");
    db.run("INSERT INTO otp_codes (phone_e164, code_hash, sent_at, expires_at, attempts) VALUES (?,?,?,?,0) ON CONFLICT DO UPDATE SET code_hash = excluded.code_hash, sent_at = excluded.sent_at, expires_at = excluded.expires_at, attempts = 0", phone, hmac(secret, phone + code), t, t + TTL);
    if (ad) {
      try { await ad.send(phone, code); } catch (e) { console.error("[sms]", e.message); db.run("DELETE FROM otp_codes WHERE phone_e164 = ?", phone); fail(502, "The SMS could not be sent. Please try again in a few minutes."); }
      return { phone_e164: phone, resend_after: 60, expires_in: 300 };
    }
    console.log("[DEMO SMS] " + phone + ": " + code);
    return { phone_e164: phone, resend_after: 60, expires_in: 300, demo_code: code };
  }

  function verify(country, phone, code, ip) {
    rateLimit("otpv-ip:" + ip, 60, 3600);
    const o = db.get("SELECT * FROM otp_codes WHERE phone_e164 = ?", phone);
    if (!o || o.expires_at < Date.now()) fail(422, "This code has expired. Please request a new one.");
    if (o.attempts >= MAX_ATTEMPTS) fail(429, "Too many wrong attempts. Please request a new code.");
    if (!safeEqual(o.code_hash, hmac(secret, phone + String(code || "").trim()))) {
      db.run("UPDATE otp_codes SET attempts = attempts + 1 WHERE phone_e164 = ?", phone);
      const left = MAX_ATTEMPTS - 1 - o.attempts; fail(422, "That code is not correct." + (left ? " " + left + (left === 1 ? " attempt" : " attempts") + " left." : " Please request a new code."));
    }
    const tk = token(), t = now();
    db.tx(() => {
      db.run("DELETE FROM otp_codes WHERE phone_e164 = ?", phone);
      db.run("INSERT INTO customers (phone_e164, country_code, phone_verified, verified_at, created_at) VALUES (?,?,1,?,?) ON CONFLICT (phone_e164) DO UPDATE SET phone_verified = 1, verified_at = excluded.verified_at", phone, country, t, t);
      db.run("DELETE FROM customer_sessions WHERE expires_at < ?", Date.now());
      db.insert("customer_sessions", { token_hash: sha256(tk), customer_id: db.get("SELECT customer_id FROM customers WHERE phone_e164 = ?", phone).customer_id, expires_at: Date.now() + SESSION });
    });
    return { token: tk, phone_e164: phone, verified_at: t };
  }
  const customer = (tk) => (tk ? db.get("SELECT c.* FROM customer_sessions s JOIN customers c USING (customer_id) WHERE s.token_hash = ? AND s.expires_at > ?", sha256(tk), Date.now()) : null) || null;

  return { status, send, verify, customer };
};
