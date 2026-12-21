# RestoApp – Russian Cuisine

**RestoApp – Experience the Taste of Russia.** This is a premium European-style Russian restaurant website for two independent operations:

| Operation | Restaurant ID | Currency | Phone | Time zone | Tax | Online payment adapter |
|---|---|---|---|---|---|---|
| Russia | `RESTO-RU-01` | RUB ₽ | +7 | Europe/Moscow (configurable) | VAT, prices tax-inclusive | YooKassa (RUB) |
| India | `RESTO-IN-01` | INR ₹ | +91 | Asia/Kolkata | GST (CGST + SGST / IGST), tax-exclusive | Razorpay (INR) |

More branches can be added per country. Each branch has its own prices, availability, hours, holidays, pickup capacity, taxes and payment settings. Orders, money and capacity are never shared between branches.

---

## 1. Quick start

Requirements: **Node.js 22.13 or newer** (https://nodejs.org, LTS version). The server uses Node's built-in SQLite, so there is no `npm install`.

**Windows:** double-click `start-server.bat`. It opens http://localhost:3000. On the very first start the window shows the password of the `owner` account once: write it down.

**Any system:**
```bash
cp .env.example .env      # then set ADMIN_PASSWORD (10+ characters) in .env
node server/server.js
```
The staff dashboard is at `/admin.html` (user `owner`). It is linked as "Staff login" in the footer. All settings are explained in `.env.example`. Always open the site through http://localhost:3000. Live Server or a double-clicked HTML file only shows the offline preview.

### Entering the real addresses
Both restaurants currently have a **sample address** (Hyderabad and Moscow), shown with a yellow SAMPLE ADDRESS label. For each restaurant: dashboard > choose the restaurant at the top > **Restaurant** tab > replace the whole Address line, add phone, email and the Google Maps embed link > **Save restaurant**. The label disappears everywhere at once and an "Open in Google Maps" button appears. With `NODE_ENV=production`, a restaurant that still has a sample address does not accept orders. Orders already placed keep the address they were placed with.

On first start the server creates `server/storage/restoapp.db` from `data/menu.json` and `data/seed.json`. After that the **database is the source of truth**, and administrators change everything in the dashboard. To start over, delete `server/storage/` (this also deletes all orders).

Opening `index.html` without the server gives an **offline preview**. Browsing works with sample prices, and a banner says that ordering, payments and tracking are unavailable.

## 2. What is implemented and how complete it is

### A. Fully implemented (works now with the server)
- **Our Restaurants** section on Home and Contact Us with the address, phone, hours and local time of every restaurant.
- 9 pages: Home, About Us, Menu, Pre-Orders (cart and checkout), Our Specialties, Gallery, Contact Us, My Orders & Account, and the management dashboard. The navigation is responsive with a mobile hamburger menu.
- **Country & restaurant selector.** It appears on the first visit and can be changed from the header at any time. Switching branches with items in the cart asks first and then empties the cart, because the cart never mixes branches or currencies.
- **Menu database:** 650 dishes in 6 categories and 34 subcategories, with permanent Menu IDs (`TD/SP/PN/GF/DS/BV-0001…`), English and Russian names, ingredients (primary, secondary, spices, sauces, garnish), 14 allergens, 7 spice levels plus Not Applicable, food type, prep time, dietary info and a photo or "Photo coming soon" card per dish.
- **Regional menu records:** price in integer minor units, currency, availability, prep time and pre-order flag per branch, plus beverage size, milk and add-on prices per branch.
- **Search, filters and sorting.** Search covers English and Russian names, ID, ingredient, category and subcategory. Filters cover veg/non-veg, spice, price (in the branch currency), excluded allergens, prep time and availability. There are also beverage filters for temperature, size, sugar, milk, ice and add-ons.
- **Beverage customization:** temperature, size, sugar, ice (hidden for hot and warm drinks), milk (with allergen notes for almond, oat and soy) and add-ons (Honey, Lemon, Mint, Whipped Cream, Extra Espresso) with compatibility rules. Price = base + size upgrade + milk charge + add-ons. Different customizations become separate cart lines, and you can edit a drink from the cart. **The server rejects incompatible combinations**, for example ice in a hot drink or espresso in tea.
- **Cart:** quantities, remove, edit drinks, per-line prices and extras. It is kept in the browser per branch.
- **Immediate ordering** (today, earliest feasible slot) and **advance pre-ordering** (future date, minimum notice, up to N days ahead).
- **Pickup scheduling in the branch's time zone.** The server checks opening hours, holidays, temporary closures, preparation time plus buffer, minimum advance time, past times and slot capacity. **Slot reservation is atomic**: in testing, 10 simultaneous orders for a 4-place slot gave 4 accepted and 6 rejected.
- **Tax engine** for inclusive and exclusive prices, multiple components (VAT; CGST + SGST; IGST for inter-state) in basis points. It keeps versioned configurations with effective dates: a manager proposes a draft and an **owner must approve** it. Each order stores a **tax snapshot**.
- **Money:** integer minor units everywhere, never converted between currencies, and historical prices preserved in order snapshots.
- **Order IDs** like `RO-RU-2026-000001` and `RO-IN-2026-000001`, generated on the server inside a transaction.
- **Idempotency:** a resubmitted order returns the same order instead of a duplicate. Each order has at most one active online payment.
- **Separate order and payment statuses** (7 + 8 statuses). Pay on Pickup starts as Pending and becomes **Paid only when staff verify it**, recording the method and reference. Online payment starts as Processing and becomes **Paid only after provider verification**. A delayed webhook never cancels an order.
- **OTP phone verification:** E.164 storage, +7 / +91 validation, 6-digit codes stored as hashes, 5-minute expiry, 60-second resend cooldown, 5 attempts, rate limits per phone and per IP. An order needs a verified phone.
- **Customer account:** sign in with an SMS code to see all your orders. You can also track one order with its number plus the last 4 digits of your phone, and pay again if an online payment failed.
- **Management dashboard with roles.** Owner, manager and staff roles, optionally limited to certain branches. It covers orders (accept, reject, prepare, ready, complete, cancel with reason, verify pickup payments, refund, reconcile), menu (prices, availability, prep time, pre-order flag, details, allergens, spice level, photos, add item, deactivate), beverages (options, sizes, prices, add-ons, compatibility), restaurant (hours, holidays, closures, slots, capacity, minimum notice, contact details, payment methods), tax (drafts and approval), reports (per branch and **per currency**, never summed across RUB and INR; best-selling dishes and drinks; payment methods; daily), staff accounts and an **audit log**.
- **Security:** scrypt password hashes, hashed session tokens, rate limits, server-side validation and pricing, a Content-Security-Policy with no inline scripts, HSTS in production, and only public files served. Secrets are never sent to the browser.

### B. Working with demonstration data, to be replaced by the restaurant
- **Every price is a sample** (`price_verified = false`). The dashboard counts unconfirmed prices, and saving a price marks it as confirmed. India currently uses the same numbers in ₹ as Russia does in ₽, purely as placeholders.
- **Ingredients, allergens, spice levels, veg status and prep times** are drafts based on dish names and standard recipes. A chef must check every dish, because allergen data affects safety.
- **Russian names** need proofreading by a native speaker.
- **Tax rates are starting values marked "Not verified"**: Russia VAT 22% inclusive; India GST 5% (2.5% CGST + 2.5% SGST), exclusive. An accountant must confirm the regime, rates, GSTIN/INN, and invoice and receipt rules for each restaurant. Then save a verified version and have an owner approve it.
- **Branch details:** the addresses are labelled samples, and phone, email, map and social links are empty. Enter the real ones in the dashboard (see section 1).
- **Dish photos:** 154 of 650 dishes show a correct photo (136 have their own; 18 are the same dish listed under a second Menu ID and share one). The other 496 show a neutral "Photo coming soon" card, never another dish's photo. See section 6.
- **Testimonials:** none are included. Add only genuine reviews to `js/config.js`.
- **Demo SMS** (development only): the code is printed in the server console and shown on the page with a DEMO label.
- **Demo payments** (`PAYMENT_MOCK=1`, development only): a simulated provider with "Simulate success / failure" buttons, labelled DEMO.

### C. Needs backend configuration before going live
- Real addresses for both restaurants (see section 1).
- `NODE_ENV=production`, which **switches off demo SMS and demo payments** automatically.
- HTTPS (for example nginx or Caddy in front of Node), `PUBLIC_URL=https://your-domain`, and `TRUST_PROXY=1` if behind a proxy.
- `OTP_SECRET` (a long random string) and a strong `ADMIN_PASSWORD`. Then create individual staff accounts in the dashboard.
- Backups of `server/storage/restoapp.db`. For heavy traffic, move to PostgreSQL; the SQL is standard and isolated in `server/lib/`.
- Contact form delivery: it validates but doesn't send yet, and opens the visitor's email app if the branch email is set.

### D. Needs third-party accounts or provider approval
| Feature | Russia | India | Environment variables |
|---|---|---|---|
| SMS OTP | SMS.ru (registered sender name) | MSG91 (DLT-registered template) | `SMS_PROVIDER_RU=smsru`, `SMSRU_API_ID`, `SMSRU_FROM` · `SMS_PROVIDER_IN=msg91`, `MSG91_AUTH_KEY`, `MSG91_TEMPLATE_ID` |
| Online payment | YooKassa (Russian legal entity, RUB settlement) | Razorpay (Indian merchant, INR; UPI, cards, net banking, wallets) | `YOOKASSA_SHOP_ID`, `YOOKASSA_SECRET_KEY` · `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` |
| Webhooks | `https://your-domain/api/webhooks/yookassa` | `https://your-domain/api/webhooks/razorpay` | set these in the provider dashboards |
| Fiscal receipts | 54-FZ online cash register / OFD (YooKassa "Чеки" or your register) | GST tax invoice generation | not built in |

The adapters are written against the providers' public APIs but **have not been tested against live or sandbox accounts**. Test them in each provider's test mode before launch. Then switch on "Online payment" for the branch in the dashboard (owner role). An adapter is only used when its country and currency match the branch, so a Russian order can never be routed through Razorpay or an Indian one through YooKassa. Razorpay payments are checked by signature and then by API; YooKassa notifications are confirmed by fetching the payment from the API. Before launch, check the payment, tax, consumer-protection and personal-data rules that apply in each country (for example 152-FZ in Russia and the DPDP Act in India).

### Notes on this version
- The **original RestoApp logo** (`images/logo.png`) is used again: the icon is cropped into `images/logo-mark.png` for the header and `images/favicon.png`.
- This README replaces the old one, which had an unresolved Git merge conflict (`<<<<<<< HEAD … >>>>>>>`) between the earlier site README and GitLab's template. When you commit, keep this file.

## 3. Project structure
```
index.html about.html menu.html preorder.html specialties.html gallery.html contact.html orders.html admin.html
css/style.css              design system and components (ivory, burgundy, forest green, gold)
js/config.js               frontend settings and genuine testimonials
js/menu-data.js            global menu (generated from data/menu.json; used before a branch is chosen and offline)
js/regional-seed.js        offline-preview prices (generated)
js/core.js                 API, branch selector, money, cart, dish detail and beverage customizer
js/menu.js home.js specialties.js gallery.js contact.js preorder.js orders.js admin.js   page scripts
data/menu.json             menu database (global dish identity)
data/seed.json             first-run seed: branches, regional prices, beverage options, add-ons, taxes
server/server.js           HTTP server and API routes
server/lib/db.js           SQLite schema and seeding
server/lib/core.js         time zones, catalog, pricing, tax engine, slots, phone numbers, order numbers
server/lib/otp.js          SMS OTP and SMS adapters
server/lib/orders.js       order creation, tracking, staff actions, reports
server/lib/admin.js        dashboard edits (menu, beverages, restaurant, slots, tax)
server/lib/util.js         validation, rate limits, .env loading
server/test.js             API tests (temporary database)
start-server.bat           starts the server on Windows
.env.example               all settings; copy to .env
server/lib/payments.js     payment service with Razorpay, YooKassa and demo adapters
server/lib/auth.js         staff accounts, roles, sessions
server/storage/            database (created at runtime; never served; excluded from git)
images/menu/<category>/    dish photos named MENU-ID_dish_name.webp
images/placeholders/       "Photo coming soon" cards
images/                    logo, banners, category images, uploads/ and the original photos (kept as backup)
data/image-map.json        dishes that share the photo of the same dish
scripts/images.js          links and checks the dish photos
docs/image-audit.csv       photo audit of all 650 dishes
```

## 4. Menu IDs and data rules
- IDs are permanent: renaming a dish never changes its ID. New items get the next number in their category. Deactivate items instead of deleting them; IDs are never reused.
- The global dish identity (names, ingredients, allergens, photo) is shared. Price, availability, prep time and pre-order status are per branch.
- Photos are matched by Menu ID (section 6). A broken image falls back to the "Photo coming soon" card. **`Soups/Cold Russian Soups` in the photo set contained 20 chocolate-pancake photos**, so they were left out and that subcategory shows "being prepared" until real photos are added through the dashboard. Okroshka, Botvinya, Kholodnik and Svekolnik are listed under Traditional Russian Soups, where they were filed. Interior and kitchen photos are listed in `js/gallery.js`.
- Menu IDs come from the photo folder order, so `BV-0001` is Apple Cinnamon Tea, not the Russian Black Tea used as an example in the brief.

## 5. Tests that were run
- **API: 69 checks passed.** Run them again any time with `node server/test.js`; they use a temporary database and never touch real orders. They cover private files staying private, tax for both countries, drink rules and prices, phone validation, OTP limits, duplicate orders, closed and past times, simultaneous orders for one slot, failed and repeated payments, refunds, tracking privacy, order steps, regional prices, address changes, holidays, tax versions, staff roles and reports.
- **Browser (Chrome):** choosing a restaurant, customizing a drink, pre-order with SMS code and demo online payment, order tracking, every dashboard tab, changing an address, and 6 pages at 390 px width without sideways scrolling.
- **Not tested:** real SMS delivery, live or sandbox Razorpay and YooKassa, fiscal receipts and GST invoices. These need the accounts listed above.

## 6. Dish photos
`docs/image-audit.csv` lists every dish with its old photo, the problem found, the new photo and a status. For missing photos it also gives the file to add and a photo prompt.

To add photos: save each one under the name in the "File to add" column (`.webp`, `.jpg` or `.png`, 4:3, ideally 900 × 675 or larger), then run `node scripts/images.js link` and restart the server. You can also upload a photo in the dashboard under Menu > Details; an uploaded photo always wins.

`node scripts/images.js check` reports missing files, wrong names or folders, the same photo saved for two dishes, and broken image links in the pages. It cannot see what a photo shows, so look at each new photo before adding it.

The original photos are still in their old folders under `images/`. Orders placed before this change use them, so keep them if you have real orders.
