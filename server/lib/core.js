"use strict";
/* Business rules: restaurants, catalog, pricing, tax, pickup slots, phone numbers. All money is in integer minor units. */
const { fail, text, isInt, isDate, has } = require("./util");
const P = JSON.parse;

module.exports = function core(db, payments, otp) {
  /* ---------- time in the restaurant's own zone ---------- */
  function localNow(tz) {
    const p = {}; for (const x of new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date())) p[x.type] = x.value;
    return { date: p.year + "-" + p.month + "-" + p.day, minutes: Number(p.hour) * 60 + Number(p.minute) };
  }
  const dayNo = (d) => Math.round(Date.parse(d + "T00:00:00Z") / 864e5);
  const toMin = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  const toTime = (m) => String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
  const prepMinutes = (t) => { const n = String(t || "").match(/\d+/g); return n ? Math.max(...n.map(Number)) : 30; };

  /* ---------- restaurants ---------- */
  function restaurant(rid) {
    const r = typeof rid === "string" && db.get("SELECT * FROM restaurants WHERE restaurant_id = ?", rid);
    if (!r) fail(404, "Restaurant not found.");
    for (const k of ["social", "operating_hours", "holidays", "pickup", "payment_configuration"]) r[k] = P(r[k]);
    r.temporary_closure = r.temporary_closure ? P(r.temporary_closure) : null;
    r.active_status = !!r.active_status;
    return r;
  }
  const allRestaurants = () => db.all("SELECT restaurant_id FROM restaurants ORDER BY country_code DESC, restaurant_id").map((x) => restaurant(x.restaurant_id));
  /* what the website may see */
  function publicRestaurant(r) {
    const { payment_configuration: pc, ...o } = r, tax = activeTax(r), ad = payments.available(r);
    return Object.assign(o, {
      tax: { regime: tax.regime, inclusive: tax.inclusive, receipt_note: tax.receipt_note, configuration_version: tax.configuration_version },
      payment: { pay_on_pickup: pc.pay_on_pickup, online: { enabled: pc.online.enabled, available: !!ad, demo: !!(ad && ad.demo), provider: pc.online.provider, methods: pc.online.methods } },
      phone_verification: otp.status(r.country_code)
    });
  }
  /* Sample or empty addresses must never receive real customers. */
  const addressIsReal = (r) => !!r.address && !/^sample address/i.test(r.address) && !/^\[/.test(r.address);

  /* ---------- tax ---------- */
  function activeTax(r) {
    const row = db.get("SELECT * FROM tax_configurations WHERE restaurant_id = ? AND status = 'approved' AND effective_from <= ? ORDER BY effective_from DESC, configuration_version DESC LIMIT 1", r.restaurant_id, localNow(r.timezone).date);
    if (!row) fail(503, "This restaurant has no active tax configuration.");
    return Object.assign(P(row.config), { configuration_version: row.configuration_version, effective_from: row.effective_from });
  }
  function computeTax(cfg, subtotal) {
    const comps = cfg.jurisdiction === "IN" && cfg.supply === "inter_state" ? [{ tax_type: "IGST", label: "IGST", rate_bp: cfg.igst_rate_bp }] : cfg.components;
    const rate = comps.reduce((s, c) => s + c.rate_bp, 0);
    let lines;
    if (cfg.inclusive) {
      const total = Math.round(subtotal * rate / (10000 + rate)); let left = total;
      lines = comps.map((c, i) => { const amount = i === comps.length - 1 ? left : Math.round(total * c.rate_bp / rate); left -= amount; return { tax_type: c.tax_type, label: c.label, rate_bp: c.rate_bp, amount }; });
    } else lines = comps.map((c) => ({ tax_type: c.tax_type, label: c.label, rate_bp: c.rate_bp, amount: Math.round(subtotal * c.rate_bp / 10000) }));
    const tax = lines.reduce((s, l) => s + l.amount, 0);
    return { lines, tax, taxable: cfg.inclusive ? subtotal - tax : subtotal, total: cfg.inclusive ? subtotal : subtotal + tax };
  }

  /* ---------- catalog ---------- */
  const categories = () => {
    const c = P(db.get("SELECT value FROM meta WHERE key = 'categories'").value), n = {};
    for (const x of db.all("SELECT category, subcategory, count(*) AS n FROM food_items WHERE active = 1 GROUP BY 1, 2")) n[x.category + "/" + x.subcategory] = x.n;
    for (const k of c) for (const s of k.subcategories) s.count = n[k.id + "/" + s.id] || 0;
    return c;
  };
  const milkAllergens = () => P(db.get("SELECT value FROM meta WHERE key = 'milk_allergens'").value);
  const addons = () => db.all("SELECT * FROM addons ORDER BY rowid").map((a) => ({ ...a, allergens: P(a.allergens), rules: P(a.rules), available: !!a.available }));
  const ITEM_SQL = `SELECT f.*, g.price_minor_units, g.currency_code, g.availability, g.preparation_time, g.pre_order_enabled, g.price_verified, g.size_price_adjustments, g.milk_price_adjustments, g.addon_prices, b.config AS beverage
    FROM food_items f JOIN regional_menu g ON g.menu_id = f.menu_id AND g.restaurant_id = ? LEFT JOIN beverage_customization b ON b.menu_id = f.menu_id`;
  function shape(i) {
    for (const k of ["ingredients", "allergens", "dietary_information"]) i[k] = P(i[k]);
    for (const k of ["size_price_adjustments", "milk_price_adjustments", "addon_prices", "beverage"]) i[k] = i[k] ? P(i[k]) : null;
    for (const k of ["featured", "active", "pre_order_enabled", "price_verified"]) i[k] = !!i[k];
    if (i.beverage && i.beverage.beverage_availability !== "available") i.availability = "unavailable";
    return i;
  }
  const items = (rid, all) => db.all(ITEM_SQL + (all ? "" : " WHERE f.active = 1") + " ORDER BY f.rowid", rid).map(shape);
  const item = (rid, id) => { const i = db.get(ITEM_SQL + " WHERE f.menu_id = ?", rid, String(id)); return i ? shape(i) : null; };

  /* ---------- pricing ---------- */
  function customize(i, c, addonIndex) {
    const b = i.beverage, bad = (m) => fail(422, i.dish_name + ": " + m);
    if (!b || !b.customization_enabled) { if (c) bad("this item cannot be customized."); return { custom: null, addons: [], size: 0, milk: 0, add: 0, allergens: [] }; }
    if (!c || typeof c !== "object") bad("please choose the drink options.");
    if (!b.serving_temperature_options.includes(c.temperature)) bad("that serving temperature is not offered.");
    if (!b.serving_size_options.includes(c.size)) bad("that serving size is not offered.");
    if (!b.sugar_level_options.includes(c.sugar)) bad("that sugar level is not offered.");
    const cold = (c.temperature === "Cold" || c.temperature === "Iced") && b.ice_level_options.length > 0;
    if (cold ? !b.ice_level_options.includes(c.ice) : c.ice !== "Not Applicable") bad(cold ? "please choose an ice level." : "ice cannot be added to this drink.");
    if (b.milk_options.length ? !b.milk_options.includes(c.milk) : c.milk !== "No Milk") bad("that milk option is not offered.");
    if (!Array.isArray(c.addons) || new Set(c.addons).size !== c.addons.length) bad("the add-ons are not valid.");
    const prices = i.addon_prices || {}, al = [...((milkAllergens())[c.milk] || [])];
    const chosen = c.addons.map((id) => {
      const a = addonIndex[id];
      if (!a || !a.available || !b.available_addons.includes(id) || !has(prices, id)) bad("the add-on " + (a ? a.name : "") + " cannot be combined with this drink.");
      al.push(...a.allergens); return { addon_id: id, name: a.name, price_minor_units: prices[id] };
    });
    return { custom: { temperature: c.temperature, size: c.size, sugar: c.sugar, ice: c.ice, milk: c.milk }, addons: chosen, size: (i.size_price_adjustments || {})[c.size] || 0,
      milk: (i.milk_price_adjustments || {})[c.milk] || 0, add: chosen.reduce((s, a) => s + a.price_minor_units, 0), allergens: al };
  }
  /* Prices a cart. Problems are collected in errors, so the cart page can show them. */
  function quote(r, list, orderType) {
    if (!Array.isArray(list) || !list.length) fail(422, "Your cart is empty.");
    if (list.length > 60) fail(422, "An order can have at most 60 different lines.");
    const ax = Object.fromEntries(addons().map((a) => [a.addon_id, a])), lines = [], errors = [];
    for (const l of list) {
      const i = l && item(r.restaurant_id, l.menu_id);
      if (!i || !i.active) { errors.push("An item in your cart is no longer on the menu. Please remove it."); continue; }
      if (i.availability !== "available") { errors.push(i.dish_name + " is not available right now."); continue; }
      if (!isInt(l.quantity, 1, 50)) { errors.push(i.dish_name + ": the quantity must be between 1 and 50."); continue; }
      if (orderType === "preorder" && !i.pre_order_enabled) errors.push(i.dish_name + " cannot be pre-ordered. Choose Order Now or remove it.");
      let c; try { c = customize(i, l.custom, ax); } catch (e) { if (e.status !== 422) throw e; errors.push(e.message); continue; }
      const extra = c.size + c.milk + c.add, unit = i.price_minor_units + extra;
      lines.push({ menu_id: i.menu_id, dish_name: i.dish_name, russian_name: i.russian_name, category: i.category, image_url: i.image_url, food_type: i.food_type, allergens: [...new Set([...i.allergens, ...c.allergens])],
        preparation_time: i.preparation_time, quantity: l.quantity, notes: text(l.notes, 300), customization: c.custom, addons: c.addons, base_price_minor_units: i.price_minor_units, size_upgrade_minor_units: c.size,
        milk_charge_minor_units: c.milk, addons_minor_units: c.add, additional_charges_minor_units: extra, unit_price_minor_units: unit, total_price_minor_units: unit * l.quantity });
    }
    const sum = (k) => lines.reduce((s, l) => s + l[k] * l.quantity, 0), subtotal = sum("unit_price_minor_units"), cfg = activeTax(r), t = computeTax(cfg, subtotal);
    return { restaurant_id: r.restaurant_id, currency_code: r.currency_code, items: lines, errors, subtotal_minor_units: subtotal, size_upgrades_minor_units: sum("size_upgrade_minor_units"), milk_minor_units: sum("milk_charge_minor_units"),
      addons_minor_units: sum("addons_minor_units"), tax_lines: t.lines, tax_minor_units: t.tax, taxable_minor_units: t.taxable, tax_inclusive: !!cfg.inclusive, tax_configuration: cfg, charges: [], discount_minor_units: 0,
      total_minor_units: t.total, max_prep_minutes: lines.length ? Math.max(...lines.map((l) => prepMinutes(l.preparation_time))) : 0 };
  }

  /* ---------- pickup slots ---------- */
  function closedReason(r, date) {
    const c = r.temporary_closure, h = r.operating_hours[String(new Date(date + "T12:00:00Z").getUTCDay())];
    if (!r.active_status) return "This restaurant is not accepting orders at the moment.";
    if (c && date >= c.from && (!c.to || date <= c.to)) return "The restaurant is temporarily closed" + (c.reason ? ": " + c.reason : "") + ".";
    if (r.holidays.some((x) => (typeof x === "string" ? x : x.date) === date)) return "The restaurant is closed for a holiday on this date.";
    return h ? "" : "The restaurant is closed on this day of the week.";
  }
  function slots(r, date, prep, type) {
    if (!isDate(date)) fail(422, "Please choose a valid pickup date.");
    const n = localNow(r.timezone), ahead = dayNo(date) - dayNo(n.date), pk = r.pickup;
    const why = ahead < 0 ? "That date has passed." : type === "immediate" && ahead !== 0 ? "Order Now is for today only. Choose Advance Pre-Order for another date." : ahead > pk.max_days_ahead ? "Orders can be placed up to " + pk.max_days_ahead + " days ahead." : closedReason(r, date);
    if (why) return { closed: true, reason: why, slots: [] };
    const h = r.operating_hours[String(new Date(date + "T12:00:00Z").getUTCDay())], rows = {};
    for (const s of db.all("SELECT * FROM pickup_slots WHERE restaurant_id = ? AND pickup_date = ?", r.restaurant_id, date)) rows[s.start_time] = s;
    const out = [];
    for (let m = toMin(h.open); m <= toMin(h.close) - pk.last_slot_before_close_minutes; m += pk.slot_minutes) {
      const time = toTime(m), s = rows[time], max = s && s.maximum_orders != null ? s.maximum_orders : pk.slot_capacity, reserved = s ? s.reserved_orders : 0, remaining = Math.max(0, max - reserved), lead = ahead * 1440 + m - n.minutes;
      const reason = lead <= 0 ? "past" : lead < prep + pk.buffer_minutes ? "prep" : type === "preorder" && lead < pk.min_advance_minutes ? "advance" : max === 0 ? "closed" : remaining <= 0 ? "full" : null;
      out.push({ time, available: !reason, reason, remaining, maximum_orders: max, reserved_orders: reserved });
    }
    return { closed: false, open: h.open, close: h.close, timezone: r.timezone, slots: out };
  }
  /* Call inside db.tx: checks and reserves in one step. */
  function reserve(r, date, time, prep, type) {
    const day = slots(r, date, prep, type); if (day.closed) fail(409, "That pickup time is not possible. " + day.reason);
    const s = day.slots.find((x) => x.time === time); if (!s) fail(409, "That pickup time is outside opening hours. Please choose another time.");
    if (!s.available) fail(409, { full: "That pickup time is now fully booked.", closed: "That pickup time is closed.", past: "That pickup time has passed.", prep: "That pickup time is too soon to prepare your order.", advance: "That pickup time is inside the minimum advance notice." }[s.reason] + " Please choose another time.");
    db.run("INSERT INTO pickup_slots (restaurant_id, pickup_date, start_time, reserved_orders) VALUES (?,?,?,1) ON CONFLICT DO UPDATE SET reserved_orders = reserved_orders + 1", r.restaurant_id, date, time);
  }
  const release = (o) => db.run("UPDATE pickup_slots SET reserved_orders = max(0, reserved_orders - 1) WHERE restaurant_id = ? AND pickup_date = ? AND start_time = ?", o.restaurant_id, o.pickup_date, o.pickup_time);

  /* ---------- phone numbers (mobile numbers only, stored as E.164) ---------- */
  function phone(country, raw) {
    const cc = { RU: "7", IN: "91" }[country]; if (!cc) fail(422, "Please choose Russia or India.");
    let d = String(raw || "").replace(/\D/g, "");
    if (d.length === cc.length + 10 && d.startsWith(cc)) d = d.slice(cc.length); else if (d.length === 11 && /^[80]/.test(d)) d = d.slice(1);
    if (!(country === "RU" ? /^9\d{9}$/ : /^[6-9]\d{9}$/).test(d)) fail(422, country === "RU" ? "Please enter a valid Russian mobile number, for example +7 912 345-67-89." : "Please enter a valid Indian mobile number, for example +91 98765 43210.");
    return "+" + cc + d;
  }

  return { localNow, restaurant, allRestaurants, publicRestaurant, addressIsReal, activeTax, computeTax, categories, milkAllergens, addons, items, item, quote, slots, reserve, release, phone, prepMinutes };
};
