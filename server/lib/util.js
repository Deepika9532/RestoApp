"use strict";
/* Shared helpers: errors, validation, hashing, .env loading. */
const crypto = require("node:crypto");
const fs = require("node:fs");

class ApiError extends Error {
  constructor(status, message, extra) { super(message); this.status = status; this.extra = extra || {}; }
}
const fail = (status, message, extra) => { throw new ApiError(status, message, extra); };
const sha256 = (s) => crypto.createHash("sha256").update(String(s)).digest("hex");
const hmac = (key, s) => crypto.createHmac("sha256", key).update(s).digest("hex");
const token = () => crypto.randomBytes(32).toString("base64url");
const safeEqual = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const now = () => new Date().toISOString();
/* Trimmed text with a maximum length. Anything that is not a string becomes "". */
const text = (v, max) => (typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim().slice(0, max || 200) : "");
const isInt = (v, min, max) => Number.isSafeInteger(v) && v >= min && v <= max;
const isDate = (s) => { if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s))) return false; const d = new Date(s + "T12:00:00Z"); return !isNaN(d) && d.toISOString().slice(0, 10) === s; };
const isTime = (s) => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(s));
const isEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(s));
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

/* Fixed-window rate limiter kept in memory. */
const buckets = new Map();
function rateLimit(key, max, seconds, message) {
  const t = Date.now(); let b = buckets.get(key);
  if (!b || b.until <= t) { b = { n: 0, until: t + seconds * 1000 }; buckets.set(key, b); }
  if (++b.n > max) { const s = Math.ceil((b.until - t) / 1000); fail(429, message || "Too many requests. Please try again in " + Math.ceil(s / 60) + " min.", { retry_after: s }); }
}
setInterval(() => { const t = Date.now(); for (const [k, b] of buckets) if (b.until <= t) buckets.delete(k); }, 60000).unref();

/* KEY=value lines; variables already set in the shell win. */
function loadEnv(file) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "").split(/\r?\n/)) {
    const m = /^\s*([A-Z][A-Z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^(["'])(.*)\1$/, "$2");
  }
}
const production = () => process.env.NODE_ENV === "production";

module.exports = { ApiError, fail, sha256, hmac, token, safeEqual, now, text, isInt, isDate, isTime, isEmail, has, rateLimit, loadEnv, production };
