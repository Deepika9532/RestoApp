"use strict";
/* API tests. Starts its own server with a temporary database, so real orders are never touched. Run: node server/test.js */
const { spawn } = require("node:child_process");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "restoapp-")), PORT = 3999, BASE = "http://127.0.0.1:" + PORT;
const env = { ...process.env, PORT, DB_FILE: path.join(dir, "t.db"), ADMIN_PASSWORD: "test-password-1", PAYMENT_MOCK: "1", NODE_ENV: "development", SMS_PROVIDER_IN: "", SMS_PROVIDER_RU: "" };
const srv = spawn(process.execPath, [path.join(__dirname, "server.js")], { env }); let log = ""; srv.stdout.on("data", (d) => (log += d)); srv.stderr.on("data", (d) => (log += d));
let pass = 0, bad = 0;
const t = (name, ok, info) => { ok ? pass++ : bad++; console.log((ok ? "  ok   " : "  FAIL ") + name + (ok ? "" : "  " + JSON.stringify(info))); };
const req = async (m, p, b, tk) => { const r = await fetch(BASE + "/api" + p, { method: m, headers: { "Content-Type": "application/json", ...(tk ? { Authorization: "Bearer " + tk } : {}) }, body: b ? JSON.stringify(b) : undefined }); return { s: r.status, b: await r.json() }; };
const day = (tz, n) => new Date(Date.parse(new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date()) + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const IN = "RESTO-IN-01", RU = "RESTO-RU-01", inD = day("Asia/Kolkata", 2), ruD = day("Europe/Moscow", 2);
const sign = async (cc, phone) => { const a = await req("POST", "/otp/send", { country_code: cc, phone }); return (await req("POST", "/otp/verify", { country_code: cc, phone, code: a.b.demo_code })).b.token; };
let n = 0;
const make = async (rid, tk, phone, items, x) => {
  const cc = rid === IN ? "IN" : "RU", q = await req("POST", "/quote", { restaurant_id: rid, items });
  return { restaurant_id: rid, order_type: "preorder", pickup_date: cc === "IN" ? inD : ruD, pickup_time: "14:00", items, customer: { name: "Test Guest", country_code: cc, phone, email: "" }, payment_method: "pay_on_pickup", verification_token: tk, idempotency_key: "testkey-" + ++n, expected_total_minor_units: q.b.total_minor_units, ...x };
};
const FOOD = [{ menu_id: "TD-0010", quantity: 2 }];

(async () => {
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + "/api/health"); break; } catch { await new Promise((r) => setTimeout(r, 200)); } }
  let r, o;
  r = await req("GET", "/restaurants"); const rs = r.b.restaurants;
  t("two restaurants, separate currencies", rs.length === 2 && rs.find((x) => x.restaurant_id === IN).currency_code === "INR" && rs.find((x) => x.restaurant_id === RU).currency_code === "RUB", r.b);
  t("sample addresses are labelled", rs.every((x) => /^Sample address:/.test(x.address)), rs.map((x) => x.address));
  r = await req("GET", "/menu?restaurant=" + IN); t("650 dishes with INR prices", r.b.items.length === 650 && r.b.items.every((i) => i.currency_code === "INR"));
  for (const p of ["/.env", "/server/server.js", "/data/seed.json", "/server/storage/restoapp.db", "/README.md", "/js/%2e%2e/.env", "/js/..%2f.env"]) t("not public: " + p, (await fetch(BASE + p)).status === 404);
  t("home page is served", (await fetch(BASE + "/")).status === 200);
  t("photo with spaces in its path is served", (await fetch(BASE + "/images/Soups/Traditional%20Soups/borscht.jpg")).status === 200);

  r = await req("POST", "/quote", { restaurant_id: IN, items: FOOD }); let q = r.b;
  t("India: CGST + SGST added to the price", q.tax_lines.length === 2 && q.total_minor_units === q.subtotal_minor_units + Math.round(q.subtotal_minor_units * 0.025) * 2, q);
  r = await req("POST", "/quote", { restaurant_id: RU, items: FOOD }); q = r.b;
  t("Russia: VAT is inside the price", q.total_minor_units === q.subtotal_minor_units && q.tax_minor_units === Math.round(q.subtotal_minor_units * 2200 / 12200), q);
  const tea = (c) => [{ menu_id: "BV-0001", quantity: 1, custom: { temperature: "Hot", size: 500, sugar: "Less Sugar", ice: "Not Applicable", milk: "No Milk", addons: ["ADD-HONEY", "ADD-LEMON"], ...c } }];
  r = await req("POST", "/quote", { restaurant_id: IN, items: tea({}) }); t("drink price = base + size + add-ons", r.b.subtotal_minor_units === 29000 + 3000 + 2000 + 1500, r.b);
  t("ice in a hot drink is refused", (await req("POST", "/quote", { restaurant_id: IN, items: tea({ ice: "Regular Ice" }) })).s === 422);
  t("espresso in tea is refused", (await req("POST", "/quote", { restaurant_id: IN, items: tea({ addons: ["ADD-ESPRESSO"] }) })).s === 422);
  t("quantity 0, 51 and 1.5 are refused", (await Promise.all([0, 51, 1.5].map((x) => req("POST", "/quote", { restaurant_id: IN, items: [{ menu_id: "TD-0010", quantity: x }] })))).every((x) => x.s === 422));

  t("wrong phone formats are refused", (await req("POST", "/otp/send", { country_code: "IN", phone: "12345" })).s === 422 && (await req("POST", "/otp/send", { country_code: "RU", phone: "9876543210x1" })).s === 422);
  const ip = "98765 43210", rp = "912 345-67-89";
  r = await req("POST", "/otp/send", { country_code: "IN", phone: ip }); t("code sent, number stored as E.164", r.b.phone_e164 === "+919876543210" && /^\d{6}$/.test(r.b.demo_code), r.b); const code = r.b.demo_code;
  t("resend cooldown", (await req("POST", "/otp/send", { country_code: "IN", phone: ip })).s === 429);
  t("wrong code is refused", (await req("POST", "/otp/verify", { country_code: "IN", phone: ip, code: code === "111111" ? "222222" : "111111" })).s === 422);
  const it = (await req("POST", "/otp/verify", { country_code: "IN", phone: ip, code })).b.token; t("right code signs in", !!it);
  t("a code works only once", (await req("POST", "/otp/verify", { country_code: "IN", phone: ip, code })).s === 422);
  await req("POST", "/otp/send", { country_code: "IN", phone: "9876500000" }); for (let i = 0; i < 5; i++) r = await req("POST", "/otp/verify", { country_code: "IN", phone: "9876500000", code: "x" });
  t("locked after 5 wrong codes", (await req("POST", "/otp/verify", { country_code: "IN", phone: "9876500000", code: "x" })).s === 429);
  const rt = await sign("RU", rp);

  const body = await make(IN, it, ip, FOOD); r = await req("POST", "/orders", body); o = r.b.order;
  t("India order placed", r.s === 200 && /^RO-IN-\d{4}-000001$/.test(o.order_id) && o.payment_status === "pending" && o.order_status === "pending", r.b);
  t("same request again gives the same order", (await req("POST", "/orders", body)).b.order.order_id === o.order_id);
  t("no phone verification, no order", (await req("POST", "/orders", { ...body, verification_token: "x", idempotency_key: "testkey-zz" })).s === 401);
  t("Russian number cannot order in India", (await req("POST", "/orders", await make(IN, rt, rp, FOOD))).s === 422);
  t("changed price is reported", (await req("POST", "/orders", await make(IN, it, ip, FOOD, { expected_total_minor_units: 1 }))).s === 409);
  t("past date is refused", (await req("POST", "/orders", await make(IN, it, ip, FOOD, { pickup_date: day("Asia/Kolkata", -1) }))).s === 409);
  t("time outside opening hours is refused", (await req("POST", "/orders", await make(IN, it, ip, FOOD, { pickup_time: "03:00" }))).s === 409);
  t("Order Now for tomorrow is refused", (await req("POST", "/orders", await make(IN, it, ip, FOOD, { order_type: "immediate", pickup_date: day("Asia/Kolkata", 1) }))).s === 409);

  r = await req("POST", "/admin/login", { username: "owner", password: "wrong" }); t("wrong staff password is refused", r.s === 422);
  const ad = (await req("POST", "/admin/login", { username: "owner", password: "test-password-1" })).b.token; t("owner signs in", !!ad);
  t("dashboard needs sign-in", (await req("GET", "/admin/orders?restaurant=" + IN)).s === 401);
  const rl = []; for (const p of ["9876511111", "9876511112", "9876511113", "9876511114", "9876511115", "9876511116", "9876511117"]) rl.push([p, await sign("IN", p)]);
  const many = await Promise.all(rl.map(async ([p, k]) => make(IN, k, p, FOOD, { pickup_time: "15:00" }))), res = await Promise.all(many.map((b) => req("POST", "/orders", b)));
  t("7 simultaneous orders for 4 places: 4 accepted", res.filter((x) => x.s === 200).length === 4 && res.filter((x) => x.s === 409).length === 3, res.map((x) => x.s));

  r = await req("POST", "/orders", await make(RU, rt, rp, FOOD, { payment_method: "online" })); const ro = r.b.order;
  t("Russia online order starts as processing", /^RO-RU-/.test(ro.order_id) && ro.payment_status === "processing" && r.b.payment.type === "mock", r.b);
  await req("POST", "/payments/mock/complete", { payment_id: r.b.payment.payment_id, outcome: "fail" }); t("failed payment is shown", (await req("GET", "/orders/" + ro.order_id, null, rt)).b.order.payment_status === "failed");
  r = await req("POST", "/orders/" + ro.order_id + "/pay", {}, rt); const p2 = r.b.payment.payment_id; t("a second pay click reuses the open payment", (await req("POST", "/orders/" + ro.order_id + "/pay", {}, rt)).b.payment.payment_id === p2);
  await req("POST", "/payments/mock/complete", { payment_id: p2, outcome: "success" }); t("payment confirmed after retry", (await req("GET", "/orders/" + ro.order_id, null, rt)).b.order.payment_status === "paid");
  t("a paid order cannot be paid twice", (await req("POST", "/orders/" + ro.order_id + "/pay", {}, rt)).s === 409);
  t("another customer cannot pay it", (await req("POST", "/orders/" + ro.order_id + "/pay", {}, it)).s === 404);
  t("tracking needs the right digits", (await req("GET", "/orders/" + ro.order_id + "?phone=0000")).s === 404);
  r = await req("GET", "/orders/" + ro.order_id + "?phone=6789"); t("tracking hides personal details", r.s === 200 && !("customer_name" in r.b.order) && !("payments" in r.b.order), r.b);
  r = await req("GET", "/account/orders", null, rt); t("account shows only own orders", r.b.orders.length === 1 && r.b.orders[0].order_id === ro.order_id);
  r = await req("POST", "/admin/orders/" + ro.order_id + "/payment", { action: "refund" }, ad); t("refund", r.b.order && r.b.order.payment_status === "refunded", r.b);

  t("status steps cannot be skipped", (await req("PATCH", "/admin/orders/" + o.order_id, { order_status: "completed" }, ad)).s === 409);
  t("rejecting needs a reason", (await req("PATCH", "/admin/orders/" + o.order_id, { order_status: "rejected" }, ad)).s === 422);
  await req("PATCH", "/admin/orders/" + o.order_id, { order_status: "confirmed" }, ad);
  t("unknown pickup payment method is refused", (await req("POST", "/admin/orders/" + o.order_id + "/payment", { action: "mark_paid", method: "Shells" }, ad)).s === 422);
  r = await req("POST", "/admin/orders/" + o.order_id + "/payment", { action: "mark_paid", method: "UPI", reference: "123" }, ad); t("staff verify a pickup payment", r.b.order.payment_status === "paid" && r.b.order.payments[0].verified_by === "owner", r.b);
  const free = async () => (await req("GET", "/slots?restaurant=" + IN + "&date=" + inD + "&prep=30&type=preorder")).b.slots.find((s) => s.time === "15:00").remaining;
  const taken = res.find((x) => x.s === 200).b.order.order_id; await req("PATCH", "/admin/orders/" + taken, { order_status: "rejected", reason: "test" }, ad); t("a rejected order frees its place", (await free()) === 1);

  r = await req("PUT", "/admin/regional/" + IN + "/TD-0010", { price_minor_units: 12300 }, ad); const pi = (await req("GET", "/menu?restaurant=" + IN)).b.items.find((i) => i.menu_id === "TD-0010"), pr = (await req("GET", "/menu?restaurant=" + RU)).b.items.find((i) => i.menu_id === "TD-0010");
  t("a price change in India leaves Russia alone", pi.price_minor_units === 12300 && pi.price_verified && pr.price_minor_units !== 12300);
  t("past orders keep their price", (await req("GET", "/orders/" + o.order_id, null, it)).b.order.total_minor_units === o.total_minor_units);
  r = await req("PUT", "/admin/restaurants/" + IN, { address: "Plot 5, Real Road, Hyderabad 500034", phone: "+91 40 1234 5678" }, ad); t("address can be changed in the dashboard", r.s === 200 && (await req("GET", "/restaurants")).b.restaurants.find((x) => x.restaurant_id === IN).address.startsWith("Plot 5"), r.b);
  t("past orders keep their address", /^Sample/.test((await req("GET", "/orders/" + o.order_id, null, it)).b.order.restaurant_snapshot.address));
  t("holiday closes the day", (await req("PUT", "/admin/restaurants/" + IN, { holidays: [day("Asia/Kolkata", 5)] }, ad)).s === 200 && (await req("GET", "/slots?restaurant=" + IN + "&date=" + day("Asia/Kolkata", 5) + "&prep=20&type=preorder")).b.closed === true);
  await req("PUT", "/admin/slots/" + IN, { date: inD, time: "16:00", maximum_orders: 0 }, ad); t("a slot can be closed", (await req("POST", "/orders", await make(IN, it, ip, FOOD, { pickup_time: "16:00" }))).s === 409);

  const cfg = { regime: "Test", inclusive: false, supply: "intra_state", igst_rate_bp: 1800, components: [{ tax_type: "CGST", label: "CGST", rate_bp: 900 }, { tax_type: "SGST", label: "SGST", rate_bp: 900 }], registration: { GSTIN: "" }, receipt_note: "", verified: true };
  const v = (await req("POST", "/admin/tax/" + IN, { config: { ...cfg, effective_from: day("Asia/Kolkata", 3) } }, ad)).b.configuration_version; await req("POST", "/admin/tax/" + IN + "/" + v + "/approve", null, ad);
  t("a future tax version waits for its date", (await req("GET", "/admin/tax?restaurant=" + IN, null, ad)).b.active.configuration_version === 1);
  const v2 = (await req("POST", "/admin/tax/" + IN, { config: { ...cfg, effective_from: day("Asia/Kolkata", 0) } }, ad)).b.configuration_version;
  t("a draft is not used", (await req("GET", "/admin/tax?restaurant=" + IN, null, ad)).b.active.configuration_version === 1); await req("POST", "/admin/tax/" + IN + "/" + v2 + "/approve", null, ad);
  t("an approved version is used", (await req("GET", "/admin/tax?restaurant=" + IN, null, ad)).b.active.configuration_version === v2);

  r = await req("POST", "/admin/users", { username: "asha", password: "long-password-2", role: "staff", restaurant_scope: [IN] }, ad); const st = (await req("POST", "/admin/login", { username: "asha", password: "long-password-2" })).b.token;
  t("staff see only their restaurant", (await req("GET", "/admin/orders?restaurant=" + IN, null, st)).s === 200 && (await req("GET", "/admin/orders?restaurant=" + RU, null, st)).s === 403 && (await req("PATCH", "/admin/orders/" + ro.order_id, { order_status: "confirmed" }, st)).s === 403);
  t("staff cannot change prices, tax or accounts", (await Promise.all([req("PUT", "/admin/regional/" + IN + "/TD-0010", { price_minor_units: 1 }, st), req("GET", "/admin/tax?restaurant=" + IN, null, st), req("GET", "/admin/users", null, st)])).every((x) => x.s === 403));
  await req("DELETE", "/admin/users/asha", null, ad); t("deactivated staff are signed out", (await req("GET", "/admin/me", null, st)).s === 401);
  r = await req("GET", "/admin/reports?from=" + day("UTC", -1) + "&to=" + day("UTC", 9), null, ad); t("reports keep RUB and INR apart", r.b.by_currency.length === 2 && r.b.by_currency.find((x) => x.currency_code === "INR").paid_revenue_minor_units === o.total_minor_units, r.b.by_currency);
  t("audit log records changes", (await req("GET", "/admin/audit", null, ad)).b.entries.some((e) => e.action === "restaurant_updated"));
  r = await req("POST", "/admin/menu", { category: "beverages", subcategory: (await req("GET", "/menu?restaurant=" + IN)).b.categories.find((c) => c.id === "beverages").subcategories[0].id, dish_name: "Test Tea", russian_name: "Чай", food_type: "vegetarian" }, ad); t("new item gets the next permanent ID", r.b.menu_id === "BV-0094", r.b);
  t("unsigned webhook is refused", (await req("POST", "/webhooks/razorpay", { event: "payment.captured" })).s === 400);
  t("no server errors in the log", !/\[error\]/.test(log), log.slice(-600));
})().catch((e) => { bad++; console.error(e, log.slice(-800)); }).finally(() => { console.log("\n" + pass + " passed, " + bad + " failed"); srv.on("exit", () => { fs.rmSync(dir, { recursive: true, force: true }); process.exit(bad ? 1 : 0); }); srv.kill(); });
