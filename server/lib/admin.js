"use strict";
/* Dashboard edits: menu, beverages, restaurant details, slots and tax. Every change is validated and written to the audit log. */
const fs = require("node:fs");
const path = require("node:path");
const { fail, text, isInt, isDate, isTime, isEmail, has, now } = require("./util");
const J = JSON.stringify;
const SPICE = ["no_spice", "very_mild", "mild", "medium", "hot", "very_hot", "extra_hot", "not_applicable"];
const ALLERGENS = ["gluten", "milk", "eggs", "peanuts", "tree_nuts", "soy", "fish", "crustaceans", "molluscs", "mustard", "sesame", "celery", "sulphites", "lupin"];
const PREP = ["5–10 minutes", "10–15 minutes", "15–20 minutes", "20–30 minutes", "30–45 minutes", "45–60 minutes"];
const TEMPS = ["Hot", "Warm", "Cold", "Iced"], SIZES = [150, 200, 250, 300, 350, 500], SUGAR = ["No Sugar", "Less Sugar", "Regular Sugar", "Extra Sugar", "Not Customizable"], ICE = ["No Ice", "Less Ice", "Regular Ice", "Extra Ice"], MILK = ["Full Cream Milk", "Skimmed Milk", "Almond Milk", "Oat Milk", "Soy Milk"];
const strings = (v, max) => (Array.isArray(v) ? v.map((x) => text(x, 80)).filter(Boolean).slice(0, max || 40) : []);
const pick = (v, allowed, label) => { if (!Array.isArray(v) || v.some((x) => !allowed.includes(x))) fail(422, "Please check: " + label + "."); return allowed.filter((x) => v.includes(x)); };

module.exports = function admin(db, core, root) {
  const itemRow = (id) => db.get("SELECT * FROM food_items WHERE menu_id = ?", id) || fail(404, "Menu item not found.");
  function update(table, set, where, args) { const k = Object.keys(set); if (k.length) db.run("UPDATE " + table + " SET " + k.map((x) => x + " = ?").join(", ") + " WHERE " + where, ...k.map((x) => set[x]), ...args); }
  const required = (v, max, label) => text(v, max) || fail(422, label + " cannot be empty.");

  const menu = (rid) => ({ categories: core.categories(), addons: core.addons(), milk_allergens: core.milkAllergens(), items: core.items(rid, true) });

  function editItem(id, b, actor) {
    itemRow(id); const s = {}, g = b.ingredients || {};
    if (has(b, "dish_name")) s.dish_name = required(b.dish_name, 120, "The English name");
    if (has(b, "russian_name")) s.russian_name = required(b.russian_name, 120, "The Russian name");
    if (has(b, "description")) s.description = text(b.description, 1000);
    if (has(b, "food_type")) s.food_type = ["vegetarian", "non_vegetarian"].includes(b.food_type) ? b.food_type : fail(422, "Unknown food type.");
    if (has(b, "spice_level")) s.spice_level = SPICE.includes(b.spice_level) ? b.spice_level : fail(422, "Unknown spice level.");
    if (has(b, "ingredients")) s.ingredients = J({ primary: strings(g.primary), secondary: strings(g.secondary), spices: strings(g.spices), sauces: strings(g.sauces), garnish: strings(g.garnish) });
    if (has(b, "allergens")) s.allergens = J(pick(b.allergens, ALLERGENS, "allergens"));
    if (has(b, "dietary_information")) s.dietary_information = J(strings(b.dietary_information, 12));
    for (const k of ["featured", "active"]) if (has(b, k)) s[k] = b[k] ? 1 : 0;
    db.tx(() => { update("food_items", s, "menu_id = ?", [id]); db.audit(actor, "menu_item_updated", "menu", id, b); });
    return { ok: true };
  }
  function addItem(b, actor) {
    const cat = core.categories().find((c) => c.id === b.category), name = required(b.dish_name, 120, "The English name"), ru = required(b.russian_name, 120, "The Russian name");
    if (!cat || !cat.subcategories.some((s) => s.id === b.subcategory)) fail(422, "Please choose a category and subcategory.");
    if (!["vegetarian", "non_vegetarian"].includes(b.food_type)) fail(422, "Unknown food type.");
    const bev = cat.id === "beverages";
    const id = db.tx(() => {
      const last = db.get("SELECT max(menu_id) AS m FROM food_items WHERE menu_id LIKE ?", cat.prefix + "-%").m, mid = cat.prefix + "-" + String(Number((last || "-0").split("-")[1]) + 1).padStart(4, "0");
      db.insert("food_items", { menu_id: mid, dish_name: name, russian_name: ru, description: text(b.description, 1000), food_type: b.food_type, spice_level: bev || cat.id === "desserts" ? "not_applicable" : "no_spice", ingredients: J({ primary: [], secondary: [], spices: [], sauces: [], garnish: [] }), image_url: "images/placeholders/" + cat.id + ".svg", allergens: "[]", category: cat.id, subcategory: b.subcategory, dietary_information: "[]" });
      if (bev) db.insert("beverage_customization", { menu_id: mid, config: J({ customization_enabled: false, serving_temperature_options: ["Cold"], serving_size_options: [300], default_serving_size: 300, sugar_level_options: ["Not Customizable"], default_sugar: "Not Customizable", ice_level_options: [], milk_options: [], tags: [], available_addons: [], beverage_availability: "available" }) });
      for (const r of core.allRestaurants()) db.insert("regional_menu", { restaurant_id: r.restaurant_id, menu_id: mid, price_minor_units: 0, currency_code: r.currency_code, availability: "unavailable", preparation_time: PREP[3], pre_order_enabled: 1, ...(bev ? { size_price_adjustments: "{}", milk_price_adjustments: "{}", addon_prices: "{}" } : {}) });
      db.audit(actor, "menu_item_created", "menu", mid, { dish_name: name }); return mid;
    });
    return { menu_id: id, note: "Set its price, ingredients and allergens, then make it available." };
  }
  function image(id, b, actor) {
    itemRow(id); const buf = Buffer.from(String(b.data_base64 || ""), "base64");
    if (!buf.length || buf.length > 4 * 1024 * 1024) fail(422, "The photo must be smaller than 4 MB.");
    const ext = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff ? "jpg" : buf.subarray(0, 8).toString("hex") === "89504e470d0a1a0a" ? "png" : buf.subarray(0, 4).toString("latin1") === "RIFF" && buf.subarray(8, 12).toString("latin1") === "WEBP" ? "webp" : fail(422, "Please upload a JPG, PNG or WebP photo.");
    const url = "images/uploads/" + id + "-" + Date.now().toString(36) + "." + ext;
    fs.mkdirSync(path.join(root, "images/uploads"), { recursive: true }); fs.writeFileSync(path.join(root, url), buf);
    db.tx(() => { update("food_items", { image_url: url }, "menu_id = ?", [id]); db.audit(actor, "menu_photo_updated", "menu", id, url); });
    return { image_url: url };
  }
  const priceMap = (o, keys, label) => { const r = {}; if (!o || typeof o !== "object") fail(422, "Please check: " + label + "."); for (const k of Object.keys(o)) { if (!keys.includes(k) || !isInt(o[k], 0, 1e8)) fail(422, "Please check: " + label + "."); r[k] = o[k]; } return J(r); };
  function regional(rid, id, b, actor) {
    itemRow(id); const old = core.item(rid, id) || fail(404, "Menu item not found."), s = {};
    if (has(b, "price_minor_units")) { if (!isInt(b.price_minor_units, 0, 1e9)) fail(422, "Enter a valid price."); s.price_minor_units = b.price_minor_units; s.price_verified = 1; }
    if (has(b, "availability")) s.availability = ["available", "unavailable"].includes(b.availability) ? b.availability : fail(422, "Unknown availability.");
    if (has(b, "preparation_time")) s.preparation_time = PREP.includes(b.preparation_time) ? b.preparation_time : fail(422, "Unknown preparation time.");
    if (has(b, "pre_order_enabled")) s.pre_order_enabled = b.pre_order_enabled ? 1 : 0;
    if (has(b, "size_price_adjustments")) s.size_price_adjustments = priceMap(b.size_price_adjustments, SIZES.map(String), "size prices");
    if (has(b, "milk_price_adjustments")) s.milk_price_adjustments = priceMap(b.milk_price_adjustments, MILK, "milk prices");
    if (has(b, "addon_prices")) s.addon_prices = priceMap(b.addon_prices, core.addons().map((a) => a.addon_id), "add-on prices");
    if ((s.availability || old.availability) === "available" && (s.price_minor_units ?? old.price_minor_units) === 0) fail(422, "Set a price above 0 before making this dish available.");
    db.tx(() => { update("regional_menu", s, "restaurant_id = ? AND menu_id = ?", [rid, id]); db.audit(actor, "regional_menu_updated", "menu", rid + "/" + id, { before: { price_minor_units: old.price_minor_units, availability: old.availability }, after: b }); });
    return { ok: true };
  }
  function beverage(id, b, actor) {
    const cur = db.get("SELECT config FROM beverage_customization WHERE menu_id = ?", id) || fail(404, "Beverage not found.");
    const c = Object.assign(JSON.parse(cur.config), { customization_enabled: !!b.customization_enabled, serving_temperature_options: pick(b.serving_temperature_options, TEMPS, "temperatures"), serving_size_options: pick(b.serving_size_options, SIZES, "sizes"), default_serving_size: b.default_serving_size,
      sugar_level_options: pick(b.sugar_level_options, SUGAR, "sugar levels"), ice_level_options: pick(b.ice_level_options, ICE, "ice levels"), milk_options: pick(b.milk_options, MILK, "milk options"), available_addons: pick(b.available_addons, core.addons().map((a) => a.addon_id), "add-ons"), beverage_availability: b.beverage_availability === "unavailable" ? "unavailable" : "available" });
    if (!c.serving_temperature_options.length || !c.serving_size_options.length || !c.sugar_level_options.length) fail(422, "Choose at least one temperature, one size and one sugar level.");
    if (!c.serving_size_options.includes(c.default_serving_size)) fail(422, "The default size must be one of the ticked sizes.");
    if (c.sugar_level_options.length > 1 && c.sugar_level_options.includes("Not Customizable")) fail(422, "“Not Customizable” cannot be combined with other sugar levels.");
    if (!c.sugar_level_options.includes(c.default_sugar)) c.default_sugar = c.sugar_level_options.includes("Regular Sugar") ? "Regular Sugar" : c.sugar_level_options[0];
    if (c.available_addons.includes("ADD-ESPRESSO") && !(c.tags || []).includes("coffee")) fail(422, "Extra Espresso is for coffee drinks only.");
    db.tx(() => { db.run("UPDATE beverage_customization SET config = ? WHERE menu_id = ?", J(c), id); db.audit(actor, "beverage_updated", "menu", id, c); });
    return { ok: true };
  }
  function addon(id, b, actor) { if (!db.run("UPDATE addons SET available = ? WHERE addon_id = ?", b.available ? 1 : 0, id).changes) fail(404, "Add-on not found."); db.audit(actor, "addon_updated", "addon", id, { available: !!b.available }); return { ok: true }; }

  function editRestaurant(rid, b, actor, canPay) {
    const r = core.restaurant(rid), s = {};
    if (has(b, "name")) s.name = required(b.name, 100, "The restaurant name");
    for (const k of ["city", "address"]) if (has(b, k)) s[k] = text(b[k], 300);
    if (has(b, "phone")) { s.phone = text(b.phone, 30); if (s.phone && !/^\+?[\d\s()-]{7,25}$/.test(s.phone)) fail(422, "Please check the phone number."); }
    if (has(b, "email")) { s.email = text(b.email, 120); if (s.email && !isEmail(s.email)) fail(422, "Please check the email address."); }
    if (has(b, "map_embed_url")) { s.map_embed_url = text(b.map_embed_url, 2000); if (s.map_embed_url && !/^https:\/\/www\.google\.com\/maps\/embed/.test(s.map_embed_url)) fail(422, "The map link must start with https://www.google.com/maps/embed"); }
    if (has(b, "timezone")) { s.timezone = text(b.timezone, 60); try { new Intl.DateTimeFormat("en", { timeZone: s.timezone }); } catch { fail(422, "Unknown time zone. Example: " + r.timezone + "."); } if (!s.timezone) fail(422, "The time zone cannot be empty."); }
    if (has(b, "social")) { const o = {}; for (const k of Object.keys(r.social)) { o[k] = text((b.social || {})[k], 300); if (o[k] && !/^https:\/\//.test(o[k])) fail(422, "The " + k + " link must start with https://"); } s.social = J(o); }
    if (has(b, "operating_hours")) { const o = {}; for (let d = 0; d < 7; d++) { const h = (b.operating_hours || {})[d]; if (h && !(isTime(h.open) && isTime(h.close) && h.open < h.close)) fail(422, "Opening hours: closing time must be after opening time on the same day."); o[d] = h ? { open: h.open, close: h.close } : null; } s.operating_hours = J(o); }
    if (has(b, "holidays")) { if (!Array.isArray(b.holidays) || b.holidays.some((d) => !isDate(d))) fail(422, "Holidays must be dates such as 2026-12-31, one per line."); s.holidays = J([...new Set(b.holidays)].sort()); }
    if (has(b, "temporary_closure")) { const c = b.temporary_closure; if (c && (!isDate(c.from) || (c.to && (!isDate(c.to) || c.to < c.from)))) fail(422, "Please check the temporary closure dates."); s.temporary_closure = c ? J({ from: c.from, to: c.to || null, reason: text(c.reason, 200) }) : null; }
    if (has(b, "pickup")) {
      const lim = { slot_minutes: [5, 240], slot_capacity: [0, 500], buffer_minutes: [0, 240], min_advance_minutes: [0, 10080], last_slot_before_close_minutes: [0, 300], max_days_ahead: [1, 90] }, o = { ...r.pickup };
      for (const k of Object.keys(lim)) if (has(b.pickup, k)) { if (!isInt(b.pickup[k], ...lim[k])) fail(422, "Pickup settings: " + k.replaceAll("_", " ") + " must be between " + lim[k].join(" and ") + "."); o[k] = b.pickup[k]; }
      for (const k of ["immediate_enabled", "preorder_enabled"]) if (has(b.pickup, k)) o[k] = !!b.pickup[k]; s.pickup = J(o);
    }
    if (has(b, "active_status")) s.active_status = b.active_status ? 1 : 0;
    if (has(b, "payment_configuration")) {
      if (!canPay) fail(403, "Only an owner can change payment settings.");
      const c = r.payment_configuration, n = b.payment_configuration || {}, m = strings((n.pay_on_pickup || {}).methods, 10), on = !!(n.pay_on_pickup || {}).enabled;
      if (on && !m.length) fail(422, "List at least one method accepted at pickup.");
      s.payment_configuration = J({ pay_on_pickup: { enabled: on, methods: m }, online: { ...c.online, enabled: !!(n.online || {}).enabled } });
    }
    db.tx(() => { update("restaurants", s, "restaurant_id = ?", [rid]); db.audit(actor, "restaurant_updated", "restaurant", rid, b); });
    return { restaurant: core.publicRestaurant(core.restaurant(rid)) };
  }
  function slot(rid, b, actor) {
    core.restaurant(rid); if (!isDate(b.date) || !isTime(b.time) || !isInt(b.maximum_orders, 0, 500)) fail(422, "Enter a number from 0 to 500.");
    db.run("INSERT INTO pickup_slots (restaurant_id, pickup_date, start_time, maximum_orders) VALUES (?,?,?,?) ON CONFLICT DO UPDATE SET maximum_orders = excluded.maximum_orders", rid, b.date, b.time, b.maximum_orders);
    db.audit(actor, "slot_updated", "slot", rid + " " + b.date + " " + b.time, { maximum_orders: b.maximum_orders }); return { ok: true };
  }

  function tax(rid) {
    const rows = db.all("SELECT * FROM tax_configurations WHERE restaurant_id = ? ORDER BY configuration_version DESC", rid);
    return { active: core.activeTax(core.restaurant(rid)), versions: rows.map((v) => ({ ...v, config: JSON.parse(v.config) })) };
  }
  function proposeTax(rid, b, actor) {
    const r = core.restaurant(rid), c = b.config || {}, comps = Array.isArray(c.components) ? c.components : [];
    if (!isDate(c.effective_from)) fail(422, "Please choose the date the new version starts.");
    if (c.effective_from < core.localNow(r.timezone).date) fail(422, "The start date cannot be in the past.");
    if (comps.length > 6 || comps.some((x) => !text(x.tax_type, 30) || !isInt(x.rate_bp, 0, 5000))) fail(422, "Each tax component needs a type and a rate from 0 to 50%.");
    if (r.country_code === "IN" && c.supply === "inter_state" && !isInt(c.igst_rate_bp, 0, 5000)) fail(422, "Enter the IGST rate.");
    const reg = {}; for (const k of r.country_code === "IN" ? ["GSTIN"] : ["INN", "KPP"]) reg[k] = text((c.registration || {})[k], 30);
    if (reg.GSTIN && !/^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/.test(reg.GSTIN)) fail(422, "That GSTIN does not have the right format.");
    if (reg.INN && !/^(\d{10}|\d{12})$/.test(reg.INN)) fail(422, "An INN has 10 or 12 digits.");
    const cfg = { jurisdiction: r.country_code, regime: required(c.regime, 120, "The regime"), inclusive: !!c.inclusive, components: comps.map((x) => ({ tax_type: text(x.tax_type, 30), label: text(x.label, 40) || text(x.tax_type, 30), rate_bp: x.rate_bp })), registration: reg, receipt_note: text(c.receipt_note, 300), verified: !!c.verified };
    if (r.country_code === "IN") { cfg.supply = c.supply === "inter_state" ? "inter_state" : "intra_state"; cfg.igst_rate_bp = c.igst_rate_bp || 0; }
    return db.tx(() => {
      const v = db.get("SELECT max(configuration_version) AS v FROM tax_configurations WHERE restaurant_id = ?", rid).v + 1;
      db.insert("tax_configurations", { restaurant_id: rid, configuration_version: v, status: "draft", effective_from: c.effective_from, config: J(cfg), created_by: actor, created_at: now() });
      db.audit(actor, "tax_proposed", "tax", rid + " v" + v, cfg); return { configuration_version: v, note: "An owner must approve it before it takes effect." };
    });
  }
  function decideTax(rid, v, ok, actor) {
    return db.tx(() => {
      const t = db.get("SELECT * FROM tax_configurations WHERE restaurant_id = ? AND configuration_version = ?", rid, v); if (!t) fail(404, "Tax version not found."); if (t.status !== "draft") fail(409, "This version is already " + t.status + ".");
      const today = core.localNow(core.restaurant(rid).timezone).date;
      if (ok && t.effective_from < today) fail(409, "The start date of this version has passed. Please save a new version.");
      db.run("UPDATE tax_configurations SET status = ?, approved_by = ? WHERE restaurant_id = ? AND configuration_version = ?", ok ? "approved" : "rejected", actor, rid, v);
      if (ok) db.run("UPDATE tax_configurations SET effective_until = ? WHERE restaurant_id = ? AND status = 'approved' AND configuration_version <> ? AND effective_from <= ? AND (effective_until IS NULL OR effective_until > ?)", t.effective_from, rid, v, t.effective_from, t.effective_from);
      db.audit(actor, ok ? "tax_approved" : "tax_rejected", "tax", rid + " v" + v); return { ok: true };
    });
  }
  return { menu, editItem, addItem, image, regional, beverage, addon, editRestaurant, slot, tax, proposeTax, decideTax };
};
