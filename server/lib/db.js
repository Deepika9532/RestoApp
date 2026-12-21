"use strict";
/* SQLite storage (Node's built-in node:sqlite). Creates the schema and seeds it on first run.
   Afterwards the database is the source of truth: editing data/*.json no longer changes the live site. */
const fs = require("node:fs");
const path = require("node:path");
let DatabaseSync;
try { ({ DatabaseSync } = require("node:sqlite")); }
catch (e) { console.error("\nRestoApp needs Node.js 22.13 or newer (this is " + process.version + "). Download it from https://nodejs.org\n"); process.exit(1); }

const SCHEMA_VERSION = 1;
const SCHEMA = `
CREATE TABLE restaurants (
  restaurant_id TEXT PRIMARY KEY, country_code TEXT NOT NULL, country_name TEXT NOT NULL, name TEXT NOT NULL, city TEXT NOT NULL DEFAULT '',
  currency_code TEXT NOT NULL, currency_symbol TEXT NOT NULL, calling_code TEXT NOT NULL, timezone TEXT NOT NULL,
  address TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '', email TEXT NOT NULL DEFAULT '', map_embed_url TEXT NOT NULL DEFAULT '',
  social TEXT NOT NULL, operating_hours TEXT NOT NULL, holidays TEXT NOT NULL, temporary_closure TEXT, pickup TEXT NOT NULL,
  payment_configuration TEXT NOT NULL, active_status INTEGER NOT NULL DEFAULT 1);
CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE food_items (
  menu_id TEXT PRIMARY KEY, dish_name TEXT NOT NULL, subtitle TEXT NOT NULL DEFAULT '', russian_name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '',
  food_type TEXT NOT NULL, spice_level TEXT NOT NULL, ingredients TEXT NOT NULL, image_url TEXT NOT NULL, allergens TEXT NOT NULL,
  category TEXT NOT NULL, subcategory TEXT NOT NULL, dietary_information TEXT NOT NULL, featured INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE regional_menu (
  restaurant_id TEXT NOT NULL REFERENCES restaurants, menu_id TEXT NOT NULL REFERENCES food_items, price_minor_units INTEGER NOT NULL CHECK (price_minor_units >= 0),
  currency_code TEXT NOT NULL, availability TEXT NOT NULL, preparation_time TEXT NOT NULL, pre_order_enabled INTEGER NOT NULL, price_verified INTEGER NOT NULL DEFAULT 0,
  size_price_adjustments TEXT, milk_price_adjustments TEXT, addon_prices TEXT, PRIMARY KEY (restaurant_id, menu_id));
CREATE TABLE beverage_customization (menu_id TEXT PRIMARY KEY REFERENCES food_items, config TEXT NOT NULL);
CREATE TABLE addons (addon_id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL, allergens TEXT NOT NULL, rules TEXT NOT NULL, available INTEGER NOT NULL DEFAULT 1);
CREATE TABLE tax_configurations (
  restaurant_id TEXT NOT NULL REFERENCES restaurants, configuration_version INTEGER NOT NULL, status TEXT NOT NULL, effective_from TEXT NOT NULL, effective_until TEXT,
  config TEXT NOT NULL, created_by TEXT NOT NULL, approved_by TEXT, created_at TEXT NOT NULL, PRIMARY KEY (restaurant_id, configuration_version));
CREATE TABLE customers (customer_id INTEGER PRIMARY KEY, phone_e164 TEXT NOT NULL UNIQUE, country_code TEXT NOT NULL, customer_name TEXT NOT NULL DEFAULT '', email TEXT NOT NULL DEFAULT '', phone_verified INTEGER NOT NULL DEFAULT 0, verified_at TEXT, created_at TEXT NOT NULL);
CREATE TABLE customer_sessions (token_hash TEXT PRIMARY KEY, customer_id INTEGER NOT NULL REFERENCES customers, expires_at INTEGER NOT NULL);
CREATE TABLE otp_codes (phone_e164 TEXT PRIMARY KEY, code_hash TEXT NOT NULL, sent_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, attempts INTEGER NOT NULL DEFAULT 0);
CREATE TABLE order_counters (country_code TEXT NOT NULL, year TEXT NOT NULL, last INTEGER NOT NULL, PRIMARY KEY (country_code, year));
CREATE TABLE orders (
  order_id TEXT PRIMARY KEY, restaurant_id TEXT NOT NULL REFERENCES restaurants, customer_id INTEGER NOT NULL REFERENCES customers,
  customer_name TEXT NOT NULL, customer_phone TEXT NOT NULL, customer_email TEXT NOT NULL DEFAULT '', special_instructions TEXT NOT NULL DEFAULT '',
  order_type TEXT NOT NULL, ordering_method TEXT NOT NULL DEFAULT 'pickup', order_items_snapshot TEXT NOT NULL, restaurant_snapshot TEXT NOT NULL, currency_code TEXT NOT NULL,
  subtotal_minor_units INTEGER NOT NULL, tax_minor_units INTEGER NOT NULL, additional_charges_minor_units INTEGER NOT NULL DEFAULT 0, discount_minor_units INTEGER NOT NULL DEFAULT 0, total_minor_units INTEGER NOT NULL,
  pickup_date TEXT NOT NULL, pickup_time TEXT NOT NULL, estimated_prep_minutes INTEGER NOT NULL, order_status TEXT NOT NULL, preparation_status TEXT NOT NULL DEFAULT 'not_started', status_reason TEXT NOT NULL DEFAULT '',
  payment_method TEXT NOT NULL, payment_status TEXT NOT NULL, idempotency_key TEXT NOT NULL, created_at TEXT NOT NULL, UNIQUE (customer_id, idempotency_key));
CREATE INDEX orders_by_pickup ON orders (restaurant_id, pickup_date);
CREATE TABLE order_history (id INTEGER PRIMARY KEY, order_id TEXT NOT NULL REFERENCES orders, status TEXT NOT NULL, payment_status TEXT, note TEXT NOT NULL DEFAULT '', actor TEXT NOT NULL DEFAULT '', at TEXT NOT NULL);
CREATE INDEX history_by_order ON order_history (order_id);
CREATE TABLE payments (
  payment_id TEXT PRIMARY KEY, order_id TEXT NOT NULL REFERENCES orders, provider TEXT NOT NULL, provider_reference TEXT, provider_transaction_id TEXT, currency_code TEXT NOT NULL, amount_minor_units INTEGER NOT NULL,
  payment_status TEXT NOT NULL, method_detail TEXT NOT NULL DEFAULT '', reference TEXT NOT NULL DEFAULT '', client_data TEXT, refund_id TEXT, verified_by TEXT, verified_at TEXT, created_at TEXT NOT NULL);
CREATE INDEX payments_by_order ON payments (order_id);
CREATE INDEX payments_by_ref ON payments (provider_reference);
/* at most one open online payment per order */
CREATE UNIQUE INDEX one_open_payment ON payments (order_id) WHERE payment_status IN ('pending','processing');
CREATE TABLE tax_records (
  tax_record_id INTEGER PRIMARY KEY, order_id TEXT NOT NULL REFERENCES orders, restaurant_id TEXT NOT NULL, jurisdiction TEXT NOT NULL, tax_type TEXT NOT NULL, tax_label TEXT NOT NULL, tax_rate_bp INTEGER NOT NULL,
  taxable_amount_minor_units INTEGER NOT NULL, tax_amount_minor_units INTEGER NOT NULL, inclusive INTEGER NOT NULL, configuration_version INTEGER NOT NULL, effective_from TEXT NOT NULL);
CREATE INDEX tax_by_order ON tax_records (order_id);
CREATE TABLE pickup_slots (restaurant_id TEXT NOT NULL REFERENCES restaurants, pickup_date TEXT NOT NULL, start_time TEXT NOT NULL, maximum_orders INTEGER, reserved_orders INTEGER NOT NULL DEFAULT 0 CHECK (reserved_orders >= 0), PRIMARY KEY (restaurant_id, pickup_date, start_time));
CREATE TABLE staff (username TEXT PRIMARY KEY, password_hash TEXT NOT NULL, role TEXT NOT NULL, restaurant_scope TEXT, active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL);
CREATE TABLE staff_sessions (token_hash TEXT PRIMARY KEY, username TEXT NOT NULL REFERENCES staff, expires_at INTEGER NOT NULL);
CREATE TABLE audit_log (id INTEGER PRIMARY KEY, at TEXT NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, entity TEXT NOT NULL DEFAULT '', entity_id TEXT NOT NULL DEFAULT '', details TEXT NOT NULL DEFAULT '');
`;

const J = JSON.stringify;

function open(root, file) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const raw = new DatabaseSync(file);
  const version = raw.prepare("PRAGMA user_version").get().user_version;
  const tables = raw.prepare("SELECT count(*) AS n FROM sqlite_master WHERE type = 'table'").get().n;
  if (tables && version !== SCHEMA_VERSION) {
    console.error("\nThe database at " + file + " was made by a different RestoApp version.\nMove it somewhere safe (it holds your orders), then start the server again to create a new one.\n");
    process.exit(1);
  }
  raw.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");

  const cache = new Map();
  const st = (sql) => { let s = cache.get(sql); if (!s) cache.set(sql, (s = raw.prepare(sql))); return s; };
  let depth = 0;
  const db = {
    get: (sql, ...a) => st(sql).get(...a),
    all: (sql, ...a) => st(sql).all(...a),
    run: (sql, ...a) => st(sql).run(...a),
    insert: (table, row) => { const k = Object.keys(row); return st("INSERT INTO " + table + " (" + k.join(",") + ") VALUES (" + k.map(() => "?").join(",") + ")").run(...k.map((x) => row[x])); },
    /* The callback must be synchronous. BEGIN IMMEDIATE takes the write lock up front, so slot reservation is atomic. */
    tx: (fn) => {
      if (depth) return fn();
      raw.exec("BEGIN IMMEDIATE"); depth++;
      try { const r = fn(); raw.exec("COMMIT"); return r; } catch (e) { raw.exec("ROLLBACK"); throw e; } finally { depth--; }
    },
    audit: (actor, action, entity, id, details) => db.insert("audit_log", { at: new Date().toISOString(), actor, action, entity: entity || "", entity_id: id || "", details: details === undefined ? "" : typeof details === "string" ? details : J(details) }),
    close: () => raw.close()
  };
  if (!tables) db.tx(() => { raw.exec(SCHEMA); seed(db, root); raw.exec("PRAGMA user_version = " + SCHEMA_VERSION); });
  syncPhotos(db, root);
  return db;
}

/* data/menu.json decides which photo belongs to which Menu ID. Photos uploaded in the dashboard always win. */
function syncPhotos(db, root) {
  const url = new Map(JSON.parse(fs.readFileSync(path.join(root, "data/menu.json"), "utf8")).items.map((i) => [i.menu_id, i.image_url]));
  db.tx(() => {
    for (const r of db.all("SELECT menu_id, category, image_url FROM food_items")) {
      const u = url.get(r.menu_id) || "images/placeholders/" + r.category + ".svg";
      if (!r.image_url.startsWith("images/uploads/") && r.image_url !== u) db.run("UPDATE food_items SET image_url = ? WHERE menu_id = ?", u, r.menu_id);
    }
  });
}

function seed(db, root) {
  const read = (f) => JSON.parse(fs.readFileSync(path.join(root, "data", f), "utf8"));
  const menu = read("menu.json"), S = read("seed.json"), t = new Date().toISOString();
  db.insert("meta", { key: "categories", value: J(menu.categories) });
  db.insert("meta", { key: "milk_allergens", value: J(S.milk_allergens) });
  for (const r of S.restaurants) {
    db.insert("restaurants", { restaurant_id: r.restaurant_id, country_code: r.country_code, country_name: r.country_name, name: r.name, city: r.city, currency_code: r.currency_code, currency_symbol: r.currency_symbol,
      calling_code: r.calling_code, timezone: r.timezone, address: r.address, phone: r.phone, email: r.email, map_embed_url: r.map_embed_url, social: J(r.social), operating_hours: J(r.operating_hours),
      holidays: J(r.holidays), temporary_closure: r.temporary_closure ? J(r.temporary_closure) : null, pickup: J(r.pickup), payment_configuration: J(r.payment), active_status: r.active_status ? 1 : 0 });
    const { effective_from, ...cfg } = r.tax;
    db.insert("tax_configurations", { restaurant_id: r.restaurant_id, configuration_version: 1, status: "approved", effective_from, config: J(cfg), created_by: "seed", approved_by: "seed", created_at: t });
  }
  for (const i of menu.items) db.insert("food_items", { menu_id: i.menu_id, dish_name: i.dish_name, subtitle: i.subtitle || "", russian_name: i.russian_name, description: i.description, food_type: i.food_type,
    spice_level: i.spice_level, ingredients: J(i.ingredients), image_url: i.image_url, allergens: J(i.allergens), category: i.category, subcategory: i.subcategory, dietary_information: J(i.dietary_information || []), featured: i.featured ? 1 : 0 });
  for (const a of S.addons) db.insert("addons", { addon_id: a.addon_id, name: a.name, description: a.description, allergens: J(a.allergens), rules: J(a.rules) });
  for (const [id, c] of Object.entries(S.beverage_customization)) db.insert("beverage_customization", { menu_id: id, config: J(c) });
  const m = (v) => (v ? J(v) : null);
  for (const [rid, items] of Object.entries(S.regional_menu)) for (const [id, x] of Object.entries(items)) db.insert("regional_menu", { restaurant_id: rid, menu_id: id, price_minor_units: x.price_minor_units,
    currency_code: x.currency_code, availability: x.availability, preparation_time: x.preparation_time, pre_order_enabled: x.pre_order_enabled ? 1 : 0, price_verified: x.price_verified ? 1 : 0,
    size_price_adjustments: m(x.size_price_adjustments), milk_price_adjustments: m(x.milk_price_adjustments), addon_prices: m(x.addon_prices) });
}

module.exports = { open };
