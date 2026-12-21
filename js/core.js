/* RestoApp core (every page): API access, country & branch selection, regional menu, money,
   cart (per branch, one currency), dish detail with beverage customization, navigation.
   Load order: config.js, menu-data.js, regional-seed.js, core.js, then the page script. */
(function () {
  "use strict";
  var CFG = window.RESTO_CONFIG;
  var RA = window.RA = {};
  RA.$ = function (s, el) { return (el || document).querySelector(s); };
  RA.$$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };
  RA.esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  RA.storage = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } }
  };
  var esc = RA.esc;
  /* A sample address is always shown with a visible label. The label goes away when staff enter the real address. */
  RA.sampleAddress = function (a) { return /^sample address:?\s*/i.test(a || ""); };
  RA.addr = function (a) { return RA.sampleAddress(a) ? '<span class="tag-demo">SAMPLE ADDRESS</span> ' + esc(a.replace(/^sample address:?\s*/i, "")) : esc(a); };

  /* ---------- money: integer minor units, never converted ---------- */
  RA.money = function (minor, cur) {
    cur = cur || (RA.branch && RA.branch.currency_code) || "RUB";
    var sym = cur === "INR" ? "₹" : cur === "RUB" ? "₽" : cur + " ";
    var v = (Math.round(minor) / 100).toLocaleString(cur === "INR" ? "en-IN" : "en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return (minor < 0 ? "−" : "") + sym + v.replace("-", "");
  };
  RA.moneyShort = function (minor, cur) { return minor % 100 ? RA.money(minor, cur) : RA.money(minor, cur).replace(/\.00$/, ""); };

  /* ---------- API ---------- */
  RA.online = false;
  RA.http = function (method, path, body, token) {
    var h = { "Content-Type": "application/json" };
    if (token) h.Authorization = "Bearer " + token;
    return fetch(CFG.apiBase + path, { method: method, headers: h, body: body ? JSON.stringify(body) : undefined, cache: "no-store" }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) { var e = new Error(j.error || "Request failed (" + r.status + ")"); e.status = r.status; e.details = j.details; e.body = j; throw e; }
        return j;
      });
    });
  };

  /* ---------- labels ---------- */
  RA.SPICE = [
    { id: "no_spice", label: "No Spice", score: 0, text: "No chilli heat." }, { id: "very_mild", label: "Very Mild", score: 1, text: "Very little pepper or seasoning." },
    { id: "mild", label: "Mild", score: 2, text: "Gentle warmth." }, { id: "medium", label: "Medium", score: 3, text: "Noticeable balanced heat." },
    { id: "hot", label: "Hot", score: 4, text: "Strong chilli heat." }, { id: "very_hot", label: "Very Hot", score: 5, text: "Intense chilli heat." },
    { id: "extra_hot", label: "Extra Hot", score: 6, text: "Extremely intense chilli heat." }, { id: "not_applicable", label: "Not Applicable", score: null, text: "Spice rating does not apply." }
  ];
  RA.spice = function (id) { return RA.SPICE.filter(function (s) { return s.id === id; })[0] || RA.SPICE[7]; };
  RA.spiceHTML = function (id, withText) {
    var s = RA.spice(id);
    if (s.score === null) return withText ? '<span class="spice spice--na">Not applicable</span>' : "";
    var pips = ""; for (var i = 1; i <= 6; i++) pips += '<i class="chilli' + (i <= s.score ? " is-on" : "") + '" aria-hidden="true"></i>';
    return '<span class="spice spice--' + s.id + '" title="' + s.label + ": " + s.text + '"><span class="spice__pips">' + pips + '</span><span class="spice__label">' + s.label + (withText ? " – " + s.text : "") + "</span></span>";
  };
  RA.ALLERGENS = { gluten: "Gluten", milk: "Milk / Dairy", eggs: "Eggs", peanuts: "Peanuts", tree_nuts: "Tree Nuts", soy: "Soy", fish: "Fish", crustaceans: "Crustaceans",
    molluscs: "Molluscs", mustard: "Mustard", sesame: "Sesame", celery: "Celery", sulphites: "Sulphites", lupin: "Lupin" };
  RA.foodTypeHTML = function (t) { return t === "vegetarian" ? '<span class="ftype ftype--veg"><i></i>Vegetarian</span>' : '<span class="ftype ftype--nonveg"><i></i>Non-Veg</span>'; };
  RA.allergenNote = "Allergen information is a guide only and we cannot guarantee that any dish is free from allergens. If you have a serious allergy, please contact our staff about ingredients, preparation and cross-contact risks before ordering.";
  RA.STATUS = { pending: "Pending", confirmed: "Confirmed", preparing: "Preparing", ready_for_pickup: "Ready for Pickup", completed: "Completed", cancelled: "Cancelled", rejected: "Rejected" };
  RA.PAY_STATUS = { pending: "Payment pending", processing: "Payment processing", paid: "Paid", failed: "Payment failed", cancelled: "Payment cancelled", refund_pending: "Refund pending", partially_refunded: "Partially refunded", refunded: "Refunded" };
  RA.FLAG = { RU: "🇷🇺", IN: "🇮🇳" };
  RA.DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  RA.prepMinutes = function (t) { var n = String(t || "").match(/\d+/g); return n ? Math.max.apply(null, n.map(Number)) : 30; };

  /* ---------- data loading ---------- */
  var BRANCH_KEY = "ra_branch_v2";
  function seedRestaurants() { return window.RESTO_SEED.restaurants.map(function (r) { return Object.assign({}, r, { payment: null, phone_verification: null, offline: true }); }); }
  function seedMenu(rid) {
    var S = window.RESTO_SEED, M = window.RESTO_MENU, reg = S.regional_menu[rid] || {};
    return { categories: M.categories, addons: S.addons.map(function (a) { return Object.assign({ available: true }, a); }), milk_allergens: S.milk_allergens,
      items: M.items.filter(function (i) { return reg[i.menu_id]; }).map(function (i) {
        var b = S.beverage_customization[i.menu_id];
        return Object.assign({}, i, reg[i.menu_id], { beverage: b ? Object.assign({}, b) : null });
      }) };
  }
  RA.ready = fetch(CFG.apiBase + "/restaurants", { cache: "no-store" }).then(function (r) { if (!r.ok) throw 0; return r.json(); })
    .then(function (j) { RA.online = true; return j.restaurants; })
    .catch(function () { RA.online = false; return seedRestaurants(); })
    .then(function (list) {
      RA.restaurants = list;
      var saved = RA.storage.get(BRANCH_KEY, null);
      RA.branch = list.filter(function (r) { return saved && r.restaurant_id === saved; })[0] || null;
      return RA.branch ? loadMenu(RA.branch.restaurant_id) : null;
    })
    .then(function () { document.documentElement.classList.toggle("is-offline", !RA.online); return RA; });

  function loadMenu(rid) {
    var p = RA.online ? RA.http("GET", "/menu?restaurant=" + encodeURIComponent(rid)) : Promise.resolve(seedMenu(rid));
    return p.then(function (m) {
      RA.menu = m; RA.index = {}; RA.addonIndex = {};
      m.items.forEach(function (i) { RA.index[i.menu_id] = i; });
      m.addons.forEach(function (a) { RA.addonIndex[a.addon_id] = a; });
      RA.milkAllergens = m.milk_allergens || {};
      return m;
    });
  }
  /* Catalog without a branch (for pages that show dishes before a branch is chosen) */
  RA.globalMenu = window.RESTO_MENU;
  RA.category = function (id) { return (RA.menu || RA.globalMenu).categories.filter(function (c) { return c.id === id; })[0]; };
  RA.subName = function (catId, subId) { var c = RA.category(catId), s = c && c.subcategories.filter(function (x) { return x.id === subId; })[0]; return s ? s.name : subId; };

  /* ---------- branch selection ---------- */
  RA.todayHours = function (r) {
    var parts = new Intl.DateTimeFormat("en-GB", { timeZone: r.timezone, weekday: "short" }).format(new Date());
    var dow = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }[parts], h = r.operating_hours[String(dow)];
    return h ? "Today " + h.open + "–" + h.close : "Closed today";
  };
  RA.localTime = function (r) { return new Intl.DateTimeFormat("en-GB", { timeZone: r.timezone, hour: "2-digit", minute: "2-digit" }).format(new Date()); };
  RA.setBranch = function (rid) {
    var r = RA.restaurants.filter(function (x) { return x.restaurant_id === rid; })[0]; if (!r) return Promise.resolve();
    var cart = RA.cart.raw();
    if (cart.lines.length && cart.restaurant_id !== rid) {
      return RA.confirm("Change restaurant?", "Your cart has " + RA.cart.count() + " item(s) from " + esc(branchName(cart.restaurant_id)) + ". Prices and currency are different at each branch, so the cart will be emptied.", "Change and empty cart")
        .then(function (yes) { if (!yes) return false; RA.cart.clear(); return apply(); });
    }
    return Promise.resolve(apply());
    function apply() { RA.storage.set(BRANCH_KEY, rid); location.reload(); return true; }
  };
  function branchName(rid) { var r = RA.restaurants.filter(function (x) { return x.restaurant_id === rid; })[0]; return r ? r.name : rid; }
  RA.openBranchPicker = function (force) {
    var m = modalShell("branch-modal", force);
    var groups = {};
    RA.restaurants.forEach(function (r) { (groups[r.country_code] = groups[r.country_code] || []).push(r); });
    m.body.innerHTML = '<p class="eyebrow">Welcome to RestoApp</p><h2 class="detail__title" id="branch-modal-title">Choose your country and restaurant</h2>' +
      '<p class="section-lead">Menus, prices, currency, taxes and pickup times are set by each restaurant. You can change this before you place an order.</p>' +
      Object.keys(groups).map(function (cc) {
        return '<h3 class="detail__h">' + RA.FLAG[cc] + " " + esc(groups[cc][0].country_name) + ' <small>· ' + groups[cc][0].currency_code + " " + groups[cc][0].currency_symbol + "</small></h3>" +
          '<div class="branch-list">' + groups[cc].map(function (r) {
            var cur = RA.branch && RA.branch.restaurant_id === r.restaurant_id;
            return '<button class="branch-card' + (cur ? " is-current" : "") + '" type="button" data-branch="' + r.restaurant_id + '"><strong>' + esc(r.name) + "</strong>" +
              "<span>" + RA.addr(r.address) + "</span><span>" + RA.todayHours(r) + " · local time " + RA.localTime(r) + " (" + esc(r.timezone) + ")</span>" +
              (cur ? '<em>Current restaurant</em>' : '<em>Select →</em>') + "</button>";
          }).join("") + "</div>";
      }).join("") + (RA.online ? "" : '<p class="disclaimer">Offline preview: prices shown are sample data and ordering needs the RestoApp server.</p>');
    m.el.addEventListener("click", function (e) { var b = e.target.closest("[data-branch]"); if (b) RA.setBranch(b.dataset.branch).then(function (ok) { if (ok === false) m.close(); }); });
  };

  /* ---------- generic modal + confirm ---------- */
  var lastFocus = null;
  function modalShell(id, locked) {
    var el = RA.$("#" + id);
    if (!el) { el = document.createElement("div"); el.id = id; el.className = "modal"; document.body.appendChild(el); }
    el.innerHTML = '<div class="modal__backdrop"' + (locked ? "" : " data-close") + '></div><div class="modal__dialog modal__dialog--narrow" role="dialog" aria-modal="true" aria-labelledby="' + id + '-title">' +
      (locked ? "" : '<button class="modal__close" type="button" data-close aria-label="Close">×</button>') + '<div class="modal__body"></div></div>';
    lastFocus = document.activeElement; el.hidden = false; document.body.classList.add("no-scroll");
    var api = { el: el, body: RA.$(".modal__body", el), close: function () { el.hidden = true; document.body.classList.remove("no-scroll"); if (lastFocus && lastFocus.focus) lastFocus.focus(); } };
    RA.$$("[data-close]", el).forEach(function (b) { b.onclick = api.close; });
    el.onkeydown = function (e) { if (e.key === "Escape" && !locked) api.close(); trap(e, el); };
    setTimeout(function () { var f = RA.$("button, input, select, textarea", RA.$(".modal__dialog", el)); if (f) f.focus(); }, 30);
    return api;
  }
  RA.modal = modalShell;
  function trap(e, el) {
    if (e.key !== "Tab") return;
    var f = RA.$$("button:not([disabled]), input:not([disabled]), select, textarea, a[href]", el).filter(function (x) { return x.offsetParent !== null; }); if (!f.length) return;
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
  }
  RA.confirm = function (title, html, yes) {
    return new Promise(function (resolve) {
      var m = modalShell("confirm-modal");
      m.body.innerHTML = '<h2 class="detail__title" id="confirm-modal-title">' + esc(title) + "</h2><p class=\"section-lead\">" + html + '</p><div class="panel__actions"><button class="button button--ghost" type="button" data-no>Keep as it is</button><button class="button" type="button" data-yes>' + esc(yes) + "</button></div>";
      RA.$("[data-no]", m.el).onclick = function () { m.close(); resolve(false); };
      RA.$("[data-yes]", m.el).onclick = function () { m.close(); resolve(true); };
    });
  };

  /* ---------- cart: one branch, one currency ---------- */
  var CART_KEY = "ra_cart_v2";
  RA.cart = {
    raw: function () { var c = RA.storage.get(CART_KEY, null); return c && Array.isArray(c.lines) ? c : { restaurant_id: null, currency_code: null, lines: [] }; },
    lines: function () { var c = RA.cart.raw(); return RA.branch && c.restaurant_id === RA.branch.restaurant_id ? c.lines.filter(function (l) { return RA.index && RA.index[l.menu_id]; }) : []; },
    save: function (lines) { RA.storage.set(CART_KEY, { restaurant_id: RA.branch.restaurant_id, currency_code: RA.branch.currency_code, lines: lines }); RA.cart.emit(); },
    keyOf: function (l) { return l.menu_id + "|" + JSON.stringify(l.custom || null) + "|" + (l.notes || ""); },
    add: function (id, qty, notes, custom, replaceIndex) {
      if (!RA.branch) { RA.openBranchPicker(); return false; }
      var item = RA.index[id]; if (!item) return false;
      if (item.availability !== "available") { RA.toast(item.dish_name + " is not available at this restaurant right now."); return false; }
      var lines = RA.cart.lines(), nl = { menu_id: id, quantity: Math.max(1, Math.min(50, qty || 1)), notes: (notes || "").trim(), custom: custom || null };
      if (replaceIndex != null) lines.splice(replaceIndex, 1);
      var ex = lines.filter(function (l) { return RA.cart.keyOf(l) === RA.cart.keyOf(nl); })[0];
      if (ex) ex.quantity = Math.min(50, ex.quantity + nl.quantity); else if (replaceIndex != null) lines.splice(replaceIndex, 0, nl); else lines.push(nl);
      RA.cart.save(lines);
      RA.toast(replaceIndex != null ? "Updated " + item.dish_name + "." : nl.quantity + " × " + item.dish_name + " added to your cart.", { href: "preorder.html", label: "View cart" });
      return true;
    },
    setQty: function (i, q) { var l = RA.cart.lines(); if (!l[i]) return; if (q < 1) l.splice(i, 1); else l[i].quantity = Math.min(50, q); RA.cart.save(l); },
    remove: function (i) { var l = RA.cart.lines(); l.splice(i, 1); RA.cart.save(l); },
    clear: function () { RA.storage.del(CART_KEY); RA.cart.emit(); },
    count: function () { return RA.cart.raw().lines.reduce(function (s, l) { return s + l.quantity; }, 0); },
    emit: function () {
      var n = RA.cart.count();
      RA.$$("[data-cart-count]").forEach(function (el) { el.textContent = n; el.hidden = !n; });
      document.dispatchEvent(new CustomEvent("cart:change"));
    }
  };
  window.addEventListener("storage", function (e) { if (e.key === CART_KEY) RA.cart.emit(); });

  /* ---------- beverage customization (display estimate; the server recalculates) ---------- */
  RA.bevDefaults = function (item) {
    var b = item.beverage; if (!b || !b.customization_enabled) return null;
    var t = b.serving_temperature_options[0];
    return { temperature: t, size: b.default_serving_size, sugar: b.default_sugar || b.sugar_level_options[0],
      ice: (t === "Cold" || t === "Iced") && b.ice_level_options.length ? "Regular Ice" : "Not Applicable", milk: b.milk_options.length ? (b.default_milk || b.milk_options[0]) : "No Milk", addons: [] };
  };
  RA.addonsFor = function (item) {
    var b = item.beverage; if (!b) return [];
    return b.available_addons.map(function (id) { return RA.addonIndex[id]; }).filter(function (a) { return a && a.available && item.addon_prices && item.addon_prices[a.addon_id] != null; });
  };
  RA.linePrice = function (item, custom) {
    var size = 0, milk = 0, adds = [];
    if (custom && item.beverage) {
      size = (item.size_price_adjustments && item.size_price_adjustments[String(custom.size)]) || 0;
      milk = (item.milk_price_adjustments && item.milk_price_adjustments[custom.milk]) || 0;
      adds = (custom.addons || []).map(function (id) { return { id: id, name: (RA.addonIndex[id] || {}).name || id, price: (item.addon_prices || {})[id] || 0 }; });
    }
    var addSum = adds.reduce(function (s, a) { return s + a.price; }, 0);
    return { base: item.price_minor_units, size: size, milk: milk, addons: adds, unit: item.price_minor_units + size + milk + addSum };
  };
  RA.customSummary = function (c) {
    if (!c) return "";
    var parts = [c.temperature, (c.size || c.size_ml) + " ml", c.sugar !== "Not Customizable" ? c.sugar : null, c.ice && c.ice !== "Not Applicable" ? c.ice : null, c.milk && c.milk !== "No Milk" ? c.milk : null];
    var adds = (c.addons || []).map(function (a) { return typeof a === "string" ? ((RA.addonIndex && RA.addonIndex[a]) || {}).name || a : a.name; });
    return parts.filter(Boolean).join(" · ") + (adds.length ? " · + " + adds.join(", ") : "");
  };

  /* ---------- toast ---------- */
  RA.toast = function (msg, link) {
    var box = RA.$("#toasts");
    if (!box) { box = document.createElement("div"); box.id = "toasts"; box.className = "toasts"; box.setAttribute("role", "status"); box.setAttribute("aria-live", "polite"); document.body.appendChild(box); }
    var t = document.createElement("div"); t.className = "toast";
    t.innerHTML = "<span>" + esc(msg) + "</span>" + (link ? ' <a href="' + link.href + '">' + esc(link.label) + "</a>" : "");
    box.appendChild(t);
    setTimeout(function () { t.classList.add("is-out"); setTimeout(function () { t.remove(); }, 400); }, 3800);
  };

  /* ---------- dish card ---------- */
  RA.cardHTML = function (i) {
    var un = i.availability !== "available", bev = i.beverage && i.beverage.customization_enabled;
    return '<li class="dish-card' + (un ? " is-unavailable" : "") + '">' +
      '<button class="dish-card__media" type="button" data-open-dish="' + i.menu_id + '" aria-label="View details: ' + esc(i.dish_name) + '">' +
      '<img src="' + i.image_url + '" data-fallback="images/placeholders/' + i.category + '.svg" alt="' + esc(i.dish_name) + '" loading="lazy" width="900" height="675">' +
      (i.featured ? '<span class="badge badge--gold">Featured</span>' : "") + (i.spice_level === "extra_hot" ? '<span class="badge badge--hot">Extra Hot</span>' : "") +
      (un ? '<span class="badge badge--muted">Unavailable</span>' : "") + (bev ? '<span class="badge badge--custom">Customizable</span>' : "") + "</button>" +
      '<div class="dish-card__body"><p class="dish-card__id">' + i.menu_id + " · " + esc(RA.subName(i.category, i.subcategory)) + "</p>" +
      '<h3 class="dish-card__name"><button type="button" data-open-dish="' + i.menu_id + '">' + esc(i.dish_name) + "</button></h3>" +
      '<p class="dish-card__ru" lang="ru">' + esc(i.russian_name) + "</p>" +
      '<div class="dish-card__meta">' + RA.foodTypeHTML(i.food_type) + RA.spiceHTML(i.spice_level) + '<span class="prep" title="Estimated preparation time">◷ ' + String(i.preparation_time).replace(" minutes", " min") + "</span></div>" +
      '<div class="dish-card__foot">' + (i.price_minor_units != null ? '<span class="price">' + (bev ? "<small>from </small>" : "") + RA.moneyShort(i.price_minor_units, i.currency_code) + "</span>" : '<span class="price price--na">Choose a restaurant for prices</span>') +
      '<button class="button button--small" type="button" ' + (bev ? 'data-open-dish="' + i.menu_id + '"' : 'data-add="' + i.menu_id + '"') + (un ? " disabled" : "") + ">" + (bev ? "Customize" : "Add") + "</button></div></div></li>";
  };
  /* broken image → category placeholder (no inline handlers: CSP) */
  document.addEventListener("error", function (e) { var t = e.target; if (t.tagName === "IMG" && t.dataset.fallback && t.src.indexOf(t.dataset.fallback) < 0) t.src = t.dataset.fallback; }, true);
  RA.$$("img[data-fallback]").forEach(function (t) { if (t.complete && !t.naturalWidth && t.src) t.src = t.dataset.fallback; }); /* failed before this script ran */

  /* ---------- dish detail + beverage customizer ---------- */
  function chips(name, opts, cur, labelFn) {
    return '<div class="opt-chips" role="radiogroup">' + opts.map(function (o) {
      return '<label class="opt-chip"><input type="radio" name="' + name + '" value="' + esc(o) + '"' + (String(o) === String(cur) ? " checked" : "") + "><span>" + (labelFn ? labelFn(o) : esc(o)) + "</span></label>";
    }).join("") + "</div>";
  }
  function ing(label, arr) { return arr && arr.length ? "<div><dt>" + label + "</dt><dd>" + esc(arr.join(", ")) + "</dd></div>" : ""; }

  RA.openDish = function (id, edit) {
    if (!RA.branch) { RA.openBranchPicker(); return; }
    var i = RA.index[id]; if (!i) return;
    var cur = i.currency_code, un = i.availability !== "available", b = i.beverage && i.beverage.customization_enabled ? i.beverage : null;
    var custom = edit && edit.line.custom ? JSON.parse(JSON.stringify(edit.line.custom)) : RA.bevDefaults(i);
    var m = RA.$("#dish-modal");
    if (!m) { m = document.createElement("div"); m.id = "dish-modal"; m.className = "modal"; document.body.appendChild(m); }
    var al = i.allergens.length ? i.allergens.map(function (a) { return '<li class="allergen">' + RA.ALLERGENS[a] + "</li>"; }).join("") : '<li class="allergen allergen--none">None of the 14 listed allergens declared</li>';
    m.innerHTML = '<div class="modal__backdrop" data-close></div><div class="modal__dialog" role="dialog" aria-modal="true" aria-labelledby="dish-title"><button class="modal__close" type="button" data-close aria-label="Close">×</button>' +
      '<div class="detail"><div class="detail__media"><img src="' + i.image_url + '" data-fallback="images/placeholders/' + i.category + '.svg" alt="' + esc(i.dish_name) + '"></div>' +
      '<div class="detail__body"><p class="eyebrow">' + esc(RA.category(i.category).name) + " · " + esc(RA.subName(i.category, i.subcategory)) + "</p>" +
      '<h2 class="detail__title" id="dish-title">' + esc(i.dish_name) + '</h2><p class="detail__ru" lang="ru">' + esc(i.russian_name) + '</p><p class="detail__desc">' + esc(i.description) + "</p>" +
      '<dl class="facts"><div><dt>Menu ID</dt><dd>' + i.menu_id + '</dd></div><div><dt>Price</dt><dd class="price">' + RA.money(i.price_minor_units, cur) + ' <small class="cur">' + cur + "</small></dd></div>" +
      "<div><dt>Food type</dt><dd>" + RA.foodTypeHTML(i.food_type) + "</dd></div><div><dt>Spice level</dt><dd>" + RA.spiceHTML(i.spice_level, true) + "</dd></div>" +
      "<div><dt>Category</dt><dd>" + esc(RA.category(i.category).name) + " / " + esc(RA.subName(i.category, i.subcategory)) + "</dd></div>" +
      "<div><dt>Preparation</dt><dd>" + esc(i.preparation_time) + ' <small>(estimate)</small></dd></div><div><dt>Availability</dt><dd class="' + (un ? "is-bad" : "is-good") + '">' + (un ? "Unavailable" : "Available") +
      (i.pre_order_enabled ? " · Pre-order enabled" : " · Not available for pre-order") + "</dd></div>" + (i.dietary_information && i.dietary_information.length ? "<div><dt>Dietary</dt><dd>" + esc(i.dietary_information.join(" · ")) + "</dd></div>" : "") + "</dl>" +
      '<h3 class="detail__h">Ingredients</h3><dl class="ingredients">' + ing("Main", i.ingredients.primary) + ing("Also", i.ingredients.secondary) + ing("Spices &amp; seasonings", i.ingredients.spices) + ing("Sauces", i.ingredients.sauces) + ing("Garnish", i.ingredients.garnish) + "</dl>" +
      '<h3 class="detail__h">Allergens</h3><ul class="allergens">' + al + '</ul><p class="disclaimer">' + RA.allergenNote + "</p>" +
      '<form class="detail__order" data-dish-form>' + (b ? '<div class="customizer" id="customizer"></div>' : "") +
      '<div class="qty"><label for="dq">Quantity</label><div class="qty__ctl"><button type="button" data-q="-1" aria-label="Decrease quantity">−</button><input id="dq" type="number" min="1" max="50" value="' + (edit ? edit.line.quantity : 1) + '" inputmode="numeric"><button type="button" data-q="1" aria-label="Increase quantity">+</button></div></div>' +
      '<label class="field"><span>Special instructions <small>(optional)</small></span><textarea id="dn" rows="2" maxlength="300" placeholder="e.g. sauce on the side">' + esc(edit ? edit.line.notes : "") + "</textarea></label>" +
      '<div class="line-total" id="line-total" aria-live="polite"></div>' +
      '<div class="detail__actions">' + (edit ? '<button class="button" type="submit" data-act="save">Save changes</button>' :
        '<button class="button" type="submit" data-act="cart"' + (un ? " disabled" : "") + ">Add to Cart</button>" +
        '<button class="button button--forest" type="button" data-act="now"' + (un || !(RA.branch.pickup || {}).immediate_enabled ? " disabled" : "") + ">Order Now</button>" +
        '<button class="button button--ghost" type="button" data-act="preorder"' + (un || !i.pre_order_enabled ? " disabled" : "") + ">Pre-Order</button>") + "</div></form></div></div></div>";
    lastFocus = document.activeElement; m.hidden = false; document.body.classList.add("no-scroll");
    var q = RA.$("#dq", m);

    function renderCustomizer() {
      if (!b) return;
      var adds = RA.addonsFor(i), lp = RA.linePrice(i, custom);
      var iceOk = (custom.temperature === "Cold" || custom.temperature === "Iced") && b.ice_level_options.length;
      if (!iceOk) custom.ice = "Not Applicable"; else if (custom.ice === "Not Applicable") custom.ice = b.ice_level_options.indexOf("Regular Ice") >= 0 ? "Regular Ice" : b.ice_level_options[0];
      var milkAl = [].concat(RA.milkAllergens[custom.milk] || [], [].concat.apply([], custom.addons.map(function (a) { return (RA.addonIndex[a] || {}).allergens || []; })));
      RA.$("#customizer", m).innerHTML = '<h3 class="detail__h">Customize your drink</h3>' +
        '<fieldset class="cz"><legend>Serving temperature</legend>' + chips("cz-temp", b.serving_temperature_options, custom.temperature) + "</fieldset>" +
        '<fieldset class="cz"><legend>Serving size</legend>' + chips("cz-size", b.serving_size_options, custom.size, function (s) { var a = (i.size_price_adjustments || {})[String(s)] || 0; return s + " ml" + (a ? " <small>+" + RA.moneyShort(a, cur) + "</small>" : ""); }) + "</fieldset>" +
        '<fieldset class="cz"><legend>Sugar level</legend>' + (b.sugar_level_options.length === 1 && b.sugar_level_options[0] === "Not Customizable" ? '<p class="cz__na">Not customizable for this drink</p>' : chips("cz-sugar", b.sugar_level_options, custom.sugar)) + "</fieldset>" +
        '<fieldset class="cz"><legend>Ice level</legend>' + (iceOk ? chips("cz-ice", b.ice_level_options, custom.ice) : '<p class="cz__na">Not applicable' + (b.ice_level_options.length ? " for " + custom.temperature.toLowerCase() + " drinks" : "") + "</p>") + "</fieldset>" +
        '<fieldset class="cz"><legend>Milk</legend>' + (b.milk_options.length ? chips("cz-milk", b.milk_options, custom.milk, function (o) { var a = (i.milk_price_adjustments || {})[o] || 0, al = RA.milkAllergens[o] || []; return esc(o) + (a ? " <small>+" + RA.moneyShort(a, cur) + "</small>" : "") + (al.length ? ' <small class="cz__al">' + al.map(function (x) { return RA.ALLERGENS[x]; }).join(", ") + "</small>" : ""); }) : '<p class="cz__na">No milk</p>') + "</fieldset>" +
        (adds.length ? '<fieldset class="cz"><legend>Add-ons</legend><div class="opt-chips">' + adds.map(function (a) {
          return '<label class="opt-chip"><input type="checkbox" name="cz-addon" value="' + a.addon_id + '"' + (custom.addons.indexOf(a.addon_id) >= 0 ? " checked" : "") + "><span>" + esc(a.name) + " <small>+" + RA.moneyShort(i.addon_prices[a.addon_id], cur) + "</small></span></label>";
        }).join("") + "</div></fieldset>" : "") +
        '<div class="cz-summary"><p><strong>Your selection:</strong> ' + esc(RA.customSummary(custom)) + "</p>" +
        '<table class="cz-price"><tr><td>' + esc(i.dish_name) + " (base)</td><td>" + RA.money(lp.base, cur) + "</td></tr>" + (lp.size ? "<tr><td>" + custom.size + " ml size upgrade</td><td>" + RA.money(lp.size, cur) + "</td></tr>" : "") +
        (lp.milk ? "<tr><td>" + esc(custom.milk) + "</td><td>" + RA.money(lp.milk, cur) + "</td></tr>" : "") + lp.addons.map(function (a) { return "<tr><td>" + esc(a.name) + "</td><td>" + RA.money(a.price, cur) + "</td></tr>"; }).join("") +
        '<tr class="cz-price__total"><td>Price per drink</td><td>' + RA.money(lp.unit, cur) + "</td></tr></table>" +
        (milkAl.length ? '<p class="cz__al">Your choices add allergens: ' + Array.from(new Set(milkAl)).map(function (x) { return RA.ALLERGENS[x]; }).join(", ") + ".</p>" : "") + "</div>";
    }
    function renderTotal() {
      var lp = RA.linePrice(i, custom), n = Math.max(1, Math.min(50, +q.value || 1));
      RA.$("#line-total", m).innerHTML = "<span>" + n + " × " + RA.money(lp.unit, cur) + "</span><strong>" + RA.money(lp.unit * n, cur) + "</strong>";
    }
    renderCustomizer(); renderTotal();
    m.addEventListener("change", function (e) {
      var t = e.target; if (!b || !custom) { renderTotal(); return; }
      if (t.name === "cz-temp") custom.temperature = t.value;
      if (t.name === "cz-size") custom.size = Number(t.value);
      if (t.name === "cz-sugar") custom.sugar = t.value;
      if (t.name === "cz-ice") custom.ice = t.value;
      if (t.name === "cz-milk") custom.milk = t.value;
      if (t.name === "cz-addon") custom.addons = RA.$$('input[name="cz-addon"]:checked', m).map(function (x) { return x.value; });
      if (t.name && t.name.indexOf("cz-") === 0) { renderCustomizer(); var again = RA.$('input[name="' + t.name + '"][value="' + t.value + '"]', m); if (again) again.focus(); }
      renderTotal();
    });
    q.addEventListener("input", renderTotal);
    RA.$$("[data-q]", m).forEach(function (bt) { bt.onclick = function () { q.value = Math.max(1, Math.min(50, (+q.value || 1) + +bt.dataset.q)); renderTotal(); }; });
    function addIt() { return RA.cart.add(i.menu_id, Math.max(1, Math.min(50, +q.value || 1)), RA.$("#dn", m).value, custom ? Object.assign({}, custom) : null, edit ? edit.index : null); }
    RA.$("[data-dish-form]", m).onsubmit = function (e) { e.preventDefault(); if (addIt()) RA.closeDish(); };
    var now = RA.$('[data-act="now"]', m), pre = RA.$('[data-act="preorder"]', m);
    if (now) now.onclick = function () { if (addIt()) location.href = "preorder.html?type=immediate#checkout"; };
    if (pre) pre.onclick = function () { if (addIt()) location.href = "preorder.html?type=preorder#checkout"; };
    RA.$$("[data-close]", m).forEach(function (bt) { bt.onclick = RA.closeDish; });
    m.onkeydown = function (e) { if (e.key === "Escape") RA.closeDish(); trap(e, m); };
    RA.$(".modal__close", m).focus();
  };
  RA.closeDish = function () { var m = RA.$("#dish-modal"); if (!m || m.hidden) return; m.hidden = true; document.body.classList.remove("no-scroll"); if (lastFocus && lastFocus.focus) lastFocus.focus(); };
  document.addEventListener("click", function (e) {
    var o = e.target.closest("[data-open-dish]"); if (o) { e.preventDefault(); RA.ready.then(function () { RA.openDish(o.dataset.openDish); }); return; }
    var a = e.target.closest("[data-add]"); if (a) { RA.ready.then(function () { RA.cart.add(a.dataset.add, 1, "", null); }); return; }
    if (e.target.closest("[data-branch-picker]")) RA.ready.then(function () { RA.openBranchPicker(); });
  });

  /* ---------- page chrome ---------- */
  function fillBranchInfo() {
    var r = RA.branch;
    RA.$$("[data-branch-label]").forEach(function (el) { el.innerHTML = r ? RA.FLAG[r.country_code] + " <span>" + esc(r.name.replace("RestoApp ", "")) + "</span> <b>" + r.currency_symbol + "</b>" : "Choose restaurant"; });
    RA.$$("[data-b]").forEach(function (el) {
      var k = el.dataset.b, v = r ? r[k] : "";
      if (k === "phone" || k === "email") { if (v) { el.href = (k === "phone" ? "tel:" + v.replace(/[^\d+]/g, "") : "mailto:" + v); el.textContent = v; } else { el.removeAttribute("href"); el.textContent = el.dataset.empty || "To be announced"; } }
      else if (k === "address" && v) el.innerHTML = RA.addr(v);
      else el.textContent = v || el.dataset.empty || "";
    });
    RA.$$("[data-hours]").forEach(function (el) {
      if (!r) { el.innerHTML = '<tr><td colspan="2">Choose a restaurant to see its hours.</td></tr>'; return; }
      el.innerHTML = [1, 2, 3, 4, 5, 6, 0].map(function (d) { var h = r.operating_hours[String(d)]; return '<tr><th scope="row">' + RA.DAYS[d] + "</th><td>" + (h ? h.open + " – " + h.close : "Closed") + "</td></tr>"; }).join("") +
        '<tr><th scope="row" colspan="2"><small>Local time zone: ' + esc(r.timezone) + "</small></th></tr>";
    });
  }
  /* Every restaurant with its address (Home and Contact pages) */
  function fillLocations() {
    RA.$$("[data-locations]").forEach(function (el) {
      el.innerHTML = RA.restaurants.map(function (r) {
        var cur = RA.branch && RA.branch.restaurant_id === r.restaurant_id, real = r.address && !RA.sampleAddress(r.address) && r.address[0] !== "[";
        return '<li class="location' + (cur ? " is-current" : "") + '"><p class="eyebrow">' + RA.FLAG[r.country_code] + " " + esc(r.country_name) + "</p><h3>" + esc(r.name) + "</h3><address>" + RA.addr(r.address) + "</address>" +
          "<p>" + (r.phone ? '<a href="tel:' + esc(r.phone.replace(/[^\d+]/g, "")) + '">' + esc(r.phone) + "</a>" : "Phone: to be announced") + "<br>" + (r.email ? '<a href="mailto:' + esc(r.email) + '">' + esc(r.email) + "</a>" : "Email: to be announced") + "</p>" +
          "<p>" + RA.todayHours(r) + " · local time " + RA.localTime(r) + " · prices in " + r.currency_symbol + " " + r.currency_code + '</p><div class="location__actions">' +
          (real ? '<a class="button button--small button--ghost" href="https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(r.address) + '" target="_blank" rel="noopener">Open in Google Maps</a>' : "") +
          (cur ? '<span class="location__cur">Your restaurant</span>' : '<button class="button button--small" type="button" data-set-branch="' + r.restaurant_id + '">Choose this restaurant</button>') + "</div></li>";
      }).join("");
      el.onclick = function (e) { var b = e.target.closest("[data-set-branch]"); if (b) RA.setBranch(b.dataset.setBranch); };
    });
  }
  document.addEventListener("DOMContentLoaded", function () {
    var t = RA.$(".nav-toggle"), nav = RA.$("#site-nav");
    if (t && nav) t.addEventListener("click", function () { var open = t.getAttribute("aria-expanded") === "true"; t.setAttribute("aria-expanded", String(!open)); nav.classList.toggle("is-open", !open); document.body.classList.toggle("nav-open", !open); });
    RA.$$("[data-year]").forEach(function (el) { el.textContent = new Date().getFullYear(); });
    if ("IntersectionObserver" in window && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      var io = new IntersectionObserver(function (es) { es.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add("is-visible"); io.unobserve(en.target); } }); }, { rootMargin: "0px 0px -8% 0px" });
      RA.$$(".reveal").forEach(function (el) { io.observe(el); });
    } else RA.$$(".reveal").forEach(function (el) { el.classList.add("is-visible"); });
    RA.ready.then(function () {
      fillBranchInfo(); fillLocations(); RA.cart.emit();
      RA.$$("[data-offline-banner]").forEach(function (el) { el.hidden = RA.online; });
      if (!RA.branch && !document.body.hasAttribute("data-no-picker")) RA.openBranchPicker(true);
    });
  });
})();
