"use strict";
/* RestoApp server: website files + JSON API. No npm packages needed. Start with: node server/server.js */
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");
const U = require("./lib/util");
const ROOT = path.resolve(__dirname, "..");
U.loadEnv(path.join(ROOT, ".env"));
const PROD = U.production(), PORT = Number(process.env.PORT) || 3000;
if (PROD && (process.env.OTP_SECRET || "").length < 24) { console.error("\nSet OTP_SECRET to a random text of 24 or more characters before running in production.\n"); process.exit(1); }

const db = require("./lib/db").open(ROOT, process.env.DB_FILE || path.join(__dirname, "storage", "restoapp.db"));
const payments = require("./lib/payments")(db), otp = require("./lib/otp")(db);
const core = require("./lib/core")(db, payments, otp), orders = require("./lib/orders")(db, core, payments);
const auth = require("./lib/auth")(db), admin = require("./lib/admin")(db, core, ROOT);
const madePassword = auth.bootstrap();

/* ---------- API routes ---------- */
const routes = [];
const on = (method, pattern, fn) => routes.push({ method, re: new RegExp("^/api" + pattern.replace(/:(\w+)/g, "(?<$1>[^/]+)") + "$"), fn });
const customer = (c) => otp.customer(c.token) || U.fail(401, "Please verify your mobile number first.");
/* staff route: permission check, then restaurant scope check when a restaurant is named */
const staff = (method, pattern, perm, fn) => on(method, "/admin" + pattern, (c) => {
  c.user = auth.user(c.token); if (perm) auth.need(c.user, perm);
  const rid = c.p.rid || c.q.get("restaurant"); if (rid) { core.restaurant(rid); auth.scope(c.user, rid); }
  if (c.p.oid) auth.scope(c.user, (orders.row(c.p.oid) || U.fail(404, "Order not found.")).restaurant_id);
  return fn(c, c.user.username);
});
/* shared menu data affects every branch, so it needs access to all of them */
const global = (fn) => (c, who) => { if (c.user.restaurant_scope) U.fail(403, "These details are shared by all restaurants. Ask someone with access to every restaurant."); return fn(c, who); };

on("GET", "/health", () => ({ ok: true }));
on("GET", "/restaurants", () => ({ restaurants: core.allRestaurants().map(core.publicRestaurant) }));
on("GET", "/menu", (c) => { const r = core.restaurant(c.q.get("restaurant")); return { categories: core.categories(), addons: core.addons(), milk_allergens: core.milkAllergens(), items: core.items(r.restaurant_id) }; });
on("POST", "/quote", (c) => { const q = core.quote(core.restaurant(c.b.restaurant_id), c.b.items, c.b.order_type); if (q.errors.length) U.fail(422, q.errors[0], q); return q; });
on("GET", "/slots", (c) => core.slots(core.restaurant(c.q.get("restaurant")), c.q.get("date"), Math.min(600, Math.max(0, Number(c.q.get("prep")) || 0)), c.q.get("type") === "immediate" ? "immediate" : "preorder"));
on("POST", "/otp/send", (c) => otp.send(c.b.country_code, core.phone(c.b.country_code, c.b.phone), c.ip));
on("POST", "/otp/verify", (c) => otp.verify(c.b.country_code, core.phone(c.b.country_code, c.b.phone), c.b.code, c.ip));
on("POST", "/orders", (c) => orders.create(c.b, otp.customer(c.b.verification_token) || U.fail(401, "Please verify your mobile number with the SMS code.")));
on("GET", "/orders/:id", (c) => orders.view(c.p.id, otp.customer(c.token), c.q.get("phone"), c.q.get("refresh") === "1", c.ip));
on("POST", "/orders/:id/pay", (c) => orders.pay(c.p.id, customer(c)));
on("GET", "/account/orders", (c) => orders.account(customer(c)));
on("POST", "/payments/mock/complete", (c) => { payments.mockComplete(c.b.payment_id, c.b.outcome); return { ok: true }; });
on("POST", "/payments/razorpay/verify", async (c) => { await payments.razorpayVerify(c.b); return { ok: true }; });
on("POST", "/webhooks/:provider", async (c) => { if (!["razorpay", "yookassa"].includes(c.p.provider)) U.fail(404, "Not found."); U.rateLimit("hook:" + c.ip, 300, 60); await payments.webhook(c.p.provider, c.raw, c.headers); return { ok: true }; });

on("POST", "/admin/login", (c) => auth.login(c.b.username, c.b.password, c.ip));
on("POST", "/admin/logout", (c) => { auth.logout(c.token); return { ok: true }; });
const mine = (u) => core.allRestaurants().filter((r) => !u.restaurant_scope || u.restaurant_scope.includes(r.restaurant_id));
staff("GET", "/me", null, (c) => ({ user: c.user, restaurants: mine(c.user).map(core.publicRestaurant) }));
const rid = (c) => core.restaurant(c.q.get("restaurant")).restaurant_id;
staff("GET", "/orders", "orders", (c) => ({ orders: orders.list(rid(c)) }));
staff("PATCH", "/orders/:oid", "orders", (c, who) => orders.update(c.p.oid, c.b, who));
staff("POST", "/orders/:oid/payment", "payments", (c, who) => orders.payment(c.p.oid, c.b, who));
staff("GET", "/menu", "menu", (c) => admin.menu(rid(c)));
staff("POST", "/menu", "menu", global((c, who) => admin.addItem(c.b, who)));
staff("PUT", "/menu/:id", "menu", global((c, who) => admin.editItem(c.p.id, c.b, who)));
staff("POST", "/menu/:id/image", "menu", global((c, who) => admin.image(c.p.id, c.b, who)));
staff("PUT", "/regional/:rid/:id", "menu", (c, who) => admin.regional(c.p.rid, c.p.id, c.b, who));
staff("PUT", "/beverages/:id", "beverages", global((c, who) => admin.beverage(c.p.id, c.b, who)));
staff("PUT", "/addons/:id", "beverages", global((c, who) => admin.addon(c.p.id, c.b, who)));
staff("PUT", "/restaurants/:rid", "restaurants", (c, who) => admin.editRestaurant(c.p.rid, c.b, who, c.user.permissions.includes("payment_config")));
staff("GET", "/slots", "restaurants", (c) => core.slots(core.restaurant(rid(c)), c.q.get("date"), 0, "staff"));
staff("PUT", "/slots/:rid", "restaurants", (c, who) => admin.slot(c.p.rid, c.b, who));
staff("GET", "/tax", "tax_draft", (c) => admin.tax(rid(c)));
staff("POST", "/tax/:rid", "tax_draft", (c, who) => admin.proposeTax(c.p.rid, c.b, who));
staff("POST", "/tax/:rid/:v/approve", "tax_approve", (c, who) => admin.decideTax(c.p.rid, Number(c.p.v), true, who));
staff("POST", "/tax/:rid/:v/reject", "tax_approve", (c, who) => admin.decideTax(c.p.rid, Number(c.p.v), false, who));
staff("GET", "/reports", "reports", (c) => { const f = c.q.get("from"), t = c.q.get("to"); if (!U.isDate(f) || !U.isDate(t) || f > t) U.fail(422, "Please choose a valid date range."); return orders.reports(mine(c.user), f, t); });
staff("GET", "/users", "users", () => ({ users: auth.list() }));
staff("POST", "/users", "users", (c) => { auth.save(c.user, c.b, core.allRestaurants().map((r) => r.restaurant_id)); return { ok: true }; });
staff("DELETE", "/users/:name", "users", (c) => { auth.deactivate(c.user, c.p.name); return { ok: true }; });
staff("GET", "/audit", "audit", () => ({ entries: db.all("SELECT at, actor, action, entity, entity_id, details FROM audit_log ORDER BY id DESC LIMIT 300") }));

/* ---------- HTTP ---------- */
const HEADERS = {
  "X-Content-Type-Options": "nosniff", "Referrer-Policy": "strict-origin-when-cross-origin", "X-Frame-Options": "DENY",
  "Content-Security-Policy": "default-src 'self'; script-src 'self' https://checkout.razorpay.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: https://*.razorpay.com; connect-src 'self' https://*.razorpay.com; frame-src https://www.google.com https://*.razorpay.com; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
  ...(PROD ? { "Strict-Transport-Security": "max-age=31536000" } : {})
};
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".svg": "image/svg+xml", ".ico": "image/x-icon", ".woff2": "font/woff2" };
const wantsGzip = (req) => /\bgzip\b/.test(req.headers["accept-encoding"] || "");

function send(req, res, status, type, body, extra) {
  const h = { ...HEADERS, "Content-Type": type, ...extra };
  if (body.length > 1024 && wantsGzip(req) && /^(text|application)\//.test(type)) { body = zlib.gzipSync(body, { level: 5 }); h["Content-Encoding"] = "gzip"; h.Vary = "Accept-Encoding"; }
  h["Content-Length"] = body.length; res.writeHead(status, h); res.end(req.method === "HEAD" ? undefined : body);
}
const json = (req, res, status, o) => send(req, res, status, "application/json; charset=utf-8", Buffer.from(JSON.stringify(o)), { "Cache-Control": "no-store" });

function readBody(req, max) {
  return new Promise((ok, no) => {
    const parts = []; let n = 0;
    req.on("data", (d) => { n += d.length; if (n > max) { no(new U.ApiError(413, "The request is too large.")); req.resume(); } else parts.push(d); });
    req.on("end", () => ok(Buffer.concat(parts).toString("utf8"))); req.on("error", no); req.on("aborted", () => no(new U.ApiError(400, "Request aborted.")));
  });
}
async function api(req, res, url) {
  try {
    const hits = routes.map((r) => ({ r, m: r.re.exec(url.pathname) })).filter((x) => x.m), hit = hits.find((x) => x.r.method === req.method);
    if (!hit) U.fail(hits.length ? 405 : 404, hits.length ? "Method not allowed." : "Not found.");
    const fwd = process.env.TRUST_PROXY === "1" && String(req.headers["x-forwarded-for"] || "").split(",").pop().trim();
    const c = { q: url.searchParams, p: {}, headers: req.headers, ip: fwd || req.socket.remoteAddress, token: (/^Bearer (.+)$/.exec(req.headers.authorization || "") || [])[1], raw: "", b: {} };
    try { for (const [k, v] of Object.entries(hit.m.groups || {})) c.p[k] = decodeURIComponent(v); } catch { U.fail(400, "Invalid address."); }
    if (req.method !== "GET") {
      c.raw = await readBody(req, /\/image$/.test(url.pathname) ? 6e6 : 3e5);
      if (c.raw && c.p.provider === undefined) { try { c.b = JSON.parse(c.raw); } catch { U.fail(400, "Invalid JSON."); } if (!c.b || typeof c.b !== "object" || Array.isArray(c.b)) U.fail(400, "Invalid request."); }
    }
    json(req, res, 200, await hit.r.fn(c));
  } catch (e) {
    if (!(e instanceof U.ApiError)) { console.error("[error]", req.method, url.pathname, e); e = new U.ApiError(500, "Something went wrong on our side. Please try again."); }
    if (!res.headersSent) json(req, res, e.status, { ...e.extra, error: e.message });
  }
}
/* Only root *.html pages and the css, js and images folders are public. Data, server code, .env and the database never are. */
function file(req, res, url) {
  let p; try { p = decodeURIComponent(url.pathname); } catch { p = ""; }
  if (p === "/") p = "/index.html";
  const ok = !/\\|\0|\/\.|\.\./.test(p) && (/^\/[\w-]+\.html$/.test(p) || /^\/(css|js|images)\/.+/.test(p)), full = path.join(ROOT, p), type = TYPES[path.extname(p).toLowerCase()];
  const st = ok && type && fs.statSync(full, { throwIfNoEntry: false });
  if (!st || !st.isFile()) return send(req, res, 404, "text/html; charset=utf-8", Buffer.from('<!DOCTYPE html><html lang="en"><meta charset="utf-8"><title>Page not found | RestoApp</title><body style="font-family:Georgia,serif;text-align:center;padding:15vh 20px;background:#fbf7f0;color:#6e1f2b"><h1>Page not found</h1><p><a href="/" style="color:inherit">Back to RestoApp</a></p>'));
  const etag = '"' + st.size.toString(36) + "-" + Math.round(st.mtimeMs).toString(36) + '"', extra = { ETag: etag, "Cache-Control": type.startsWith("image/") ? "public, max-age=86400" : "no-cache" };
  if (req.headers["if-none-match"] === etag) { res.writeHead(304, { ...HEADERS, ...extra }); return res.end(); }
  send(req, res, 200, type, fs.readFileSync(full), extra);
}
const server = http.createServer((req, res) => {
  let url; try { url = new URL(req.url, "http://x"); } catch { res.writeHead(400); return res.end(); }
  if (url.pathname.startsWith("/api/")) return api(req, res, url);
  if (req.method !== "GET" && req.method !== "HEAD") { res.writeHead(405, HEADERS); return res.end(); }
  try { file(req, res, url); } catch (e) { console.error("[file]", e.message); if (!res.headersSent) res.writeHead(500, HEADERS); res.end(); }
});
server.on("error", (e) => { console.error(e.code === "EADDRINUSE" ? "\nPort " + PORT + " is already in use. Close the other RestoApp window, or set PORT=3001 in .env.\n" : e); process.exit(1); });
server.listen(PORT, () => {
  console.log("\n  RestoApp is running" + (PROD ? " (production)" : " (development)") + "\n  Website:         http://localhost:" + PORT + "\n  Staff dashboard: http://localhost:" + PORT + "/admin.html   (user: owner)");
  if (madePassword) console.log("\n  Owner password (shown only once, write it down): " + madePassword);
  for (const r of core.allRestaurants()) if (!core.addressIsReal(r)) console.log("  ! " + r.name + " still has a SAMPLE address. Enter the real one in the dashboard > Restaurant.");
  console.log("\n  Press Ctrl+C to stop.\n");
});
payments.watch();
for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => { server.close(); server.closeAllConnections(); db.close(); process.exit(0); });
