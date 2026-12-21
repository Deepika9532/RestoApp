/* Cart & unified checkout for both countries.
   Steps: restaurant → cart → order type → pickup → details (SMS verification) → review & payment → confirmation.
   Every amount shown at review comes from the server quote; the server re-checks everything when the order is placed. */
RA.ready.then(function () {
  var $ = RA.$, esc = RA.esc, KEY = "ra_checkout_v2";
  var STEPS = ["restaurant", "cart", "type", "pickup", "details", "review", "done"];
  var st = Object.assign({ step: "restaurant", type: "", date: "", time: "", name: "", phone: "", email: "", instructions: "", pm: "", idem: "", order_id: "" }, RA.storage.get(KEY, {}));
  var token = sessionStorage.getItem("ra_phone_token") || "", tokenPhone = sessionStorage.getItem("ra_phone_token_for") || "";
  var quote = null, busy = false, lastOrder = null, payment = null;
  var params = new URLSearchParams(location.search);
  if (params.get("type") === "immediate" || params.get("type") === "preorder") st.type = params.get("type");
  var B = RA.branch;
  function save() { RA.storage.set(KEY, st); }
  function cur() { return B ? B.currency_code : "RUB"; }
  function m(v) { return RA.money(v, cur()); }
  function go(step) { st.step = step; save(); render(); var p = $("#progress"); window.scrollTo({ top: p.getBoundingClientRect().top + scrollY - 130, behavior: "smooth" }); }
  function fmtDate(key) { return new Date(key + "T12:00:00Z").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }); }
  function todayKey() { return new Intl.DateTimeFormat("en-CA", { timeZone: B.timezone }).format(new Date()); }
  function addDays(key, n) { var d = new Date(key + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function linesForApi() { return RA.cart.lines().map(function (l) { return { menu_id: l.menu_id, quantity: l.quantity, notes: l.notes, custom: l.custom }; }); }
  function getQuote() {
    if (!RA.online) return Promise.resolve(null);
    return RA.http("POST", "/quote", { restaurant_id: B.restaurant_id, items: linesForApi(), order_type: st.type || undefined }).then(function (q) { quote = q; renderSummary(); return q; })
      .catch(function (e) { quote = e.body && e.body.items ? e.body : null; renderSummary(); return quote; });
  }

  /* ---------- summary ---------- */
  function totalsHTML(q) {
    var t = '<div class="totals"><div><span>Subtotal</span><span>' + m(q.subtotal_minor_units) + "</span></div>";
    if (q.size_upgrades_minor_units) t += '<div class="sub"><span>incl. size upgrades</span><span>' + m(q.size_upgrades_minor_units) + "</span></div>";
    if (q.addons_minor_units) t += '<div class="sub"><span>incl. beverage add-ons</span><span>' + m(q.addons_minor_units) + "</span></div>";
    if (q.milk_minor_units) t += '<div class="sub"><span>incl. milk options</span><span>' + m(q.milk_minor_units) + "</span></div>";
    (q.tax_lines || []).forEach(function (l) { t += "<div" + (q.tax_inclusive ? ' class="sub"' : "") + "><span>" + (q.tax_inclusive ? "incl. " : "") + esc(l.label) + " " + (l.rate_bp / 100) + "%</span><span>" + m(l.amount) + "</span></div>"; });
    (q.charges || []).forEach(function (c) { t += "<div><span>" + esc(c.label) + "</span><span>" + m(c.amount_minor_units) + "</span></div>"; });
    if (q.discount_minor_units) t += "<div><span>Discount</span><span>−" + m(q.discount_minor_units) + "</span></div>";
    t += '<div class="grand"><span>Total <small>' + cur() + "</small></span><span>" + m(q.total_minor_units) + "</span></div>";
    t += "<div><small>" + (q.tax_inclusive ? "Menu prices include tax." : "Tax is added to menu prices.") + "</small></div>";
    return t + "</div>";
  }
  function renderSummary() {
    var box = $("#summary"), lines = RA.cart.lines();
    if (!B || !lines.length || st.step === "done") { box.hidden = true; return; }
    box.hidden = false;
    var est = lines.reduce(function (s, l) { return s + RA.linePrice(RA.index[l.menu_id], l.custom).unit * l.quantity; }, 0);
    box.innerHTML = "<h2>Order summary</h2><p class=\"summary__branch\">" + RA.FLAG[B.country_code] + " " + esc(B.name) + "</p><div class=\"summary__lines\">" + lines.map(function (l) {
      var i = RA.index[l.menu_id]; return '<div class="summary__line"><span>' + l.quantity + " × " + esc(i.dish_name) + (l.custom ? "<small>" + esc(RA.customSummary(l.custom)) + "</small>" : "") + "</span><span>" + m(RA.linePrice(i, l.custom).unit * l.quantity) + "</span></div>";
    }).join("") + "</div>" + (quote && quote.items && quote.items.length ? totalsHTML(quote) : '<div class="totals"><div class="grand"><span>Estimated subtotal</span><span>' + m(est) + "</span></div></div>") +
      '<div class="summary__meta">' + (st.type ? "<span><strong>" + (st.type === "immediate" ? "Order Now" : "Advance Pre-Order") + "</strong></span>" : "") +
      (st.date && st.time ? "<span><strong>Pickup:</strong> " + fmtDate(st.date) + " at " + st.time + " (" + esc(B.timezone) + ")</span>" : "") + "</div>";
  }

  /* ---------- steps ---------- */
  var V = {};
  V.restaurant = function () {
    if (!B) return '<div class="panel"><h2>Choose a restaurant</h2><p>Select your country and restaurant to see prices and pickup times.</p><button class="button" type="button" data-branch-picker>Choose restaurant</button></div>';
    var pay = B.payment || {};
    return '<div class="panel"><h2>Your restaurant</h2><p>Please confirm where you will collect your order. Prices, taxes and pickup times belong to this restaurant.</p>' +
      '<dl class="kv"><dt>Country</dt><dd>' + RA.FLAG[B.country_code] + " " + esc(B.country_name) + "</dd><dt>Restaurant</dt><dd>" + esc(B.name) + "</dd><dt>Pickup address</dt><dd>" + RA.addr(B.address) + "</dd>" +
      "<dt>Opening hours</dt><dd>" + RA.todayHours(B) + "</dd><dt>Time zone</dt><dd>" + esc(B.timezone) + " · local time " + RA.localTime(B) + "</dd><dt>Currency</dt><dd>" + B.currency_code + " (" + B.currency_symbol + ")</dd>" +
      (B.tax ? "<dt>Tax</dt><dd>" + esc(B.tax.regime) + " – " + (B.tax.inclusive ? "included in prices" : "added at checkout") + "</dd>" : "") +
      (RA.online ? "<dt>Payment</dt><dd>" + [pay.online && pay.online.available ? "Online payment" + (pay.online.demo ? " (demo)" : "") : null, pay.pay_on_pickup && pay.pay_on_pickup.enabled ? "Pay on pickup (" + esc(pay.pay_on_pickup.methods.join(", ")) + ")" : null].filter(Boolean).join(" · ") + "</dd>" : "") + "</dl>" +
      (RA.online ? "" : '<div class="alert alert--error">Ordering needs the RestoApp server, which isn\'t running. You can still browse the menu.' +
        ' <br><small>To place orders, start it with <code>node server/server.js</code> in the project folder and open <a href="http://localhost:3000/preorder.html">localhost:3000</a>. A static preview server (such as VS Code Live Server on port 5500) can show the pages but cannot take orders.</small></div>') +
      '<div class="panel__actions"><button class="button button--ghost" type="button" data-branch-picker>Change restaurant</button><button class="button" type="button" data-next="cart">Continue to cart</button></div></div>';
  };
  V.cart = function () {
    var lines = RA.cart.lines();
    if (!lines.length) return '<div class="panel"><h2>Your cart is empty</h2><p>Browse the menu and add dishes or drinks to start an order.</p><div class="panel__actions"><button class="button button--ghost" type="button" data-next="restaurant">Back</button><a class="button" href="menu.html">Explore Menu</a></div></div>';
    var bad = lines.filter(function (l) { return RA.index[l.menu_id].availability !== "available"; });
    var qErr = quote && quote.errors && quote.errors.length ? quote.errors : [];
    return '<div class="panel"><h2>Your cart</h2><p>Change quantities, edit drink options or remove items.</p>' +
      (bad.length || qErr.length ? '<div class="alert alert--error">' + esc(qErr[0] || "Some items are not available. Please remove them to continue.") + "</div>" : "") +
      '<ul class="cart-lines">' + lines.map(function (l, n) {
        var i = RA.index[l.menu_id], lp = RA.linePrice(i, l.custom), un = i.availability !== "available";
        return '<li class="cart-line"><img src="' + i.image_url + '" data-fallback="images/placeholders/' + i.category + '.svg" alt="" loading="lazy"><div><h3><button type="button" data-open-dish="' + i.menu_id + '">' + esc(i.dish_name) + '</button></h3><small lang="ru">' + esc(i.russian_name) + "</small>" +
          "<small>" + i.menu_id + " · " + m(lp.base) + (lp.unit !== lp.base ? " + options " + m(lp.unit - lp.base) + " = " + m(lp.unit) : "") + " each" + (un ? ' · <strong class="is-bad">Unavailable</strong>' : "") + "</small>" +
          (l.custom ? '<small class="cart-line__custom">' + esc(RA.customSummary(l.custom)) + ' <button class="linklike" type="button" data-edit="' + n + '">Edit drink</button></small>' : "") +
          (l.notes ? '<small class="cart-line__note">“' + esc(l.notes) + "”</small>" : "") + "</div>" +
          '<div class="cart-line__right"><div class="qty__ctl"><button type="button" data-dq="' + n + '" data-d="-1" aria-label="Decrease quantity of ' + esc(i.dish_name) + '">−</button><input type="number" min="1" max="50" value="' + l.quantity + '" data-qi="' + n + '" aria-label="Quantity of ' + esc(i.dish_name) + '"><button type="button" data-dq="' + n + '" data-d="1" aria-label="Increase quantity of ' + esc(i.dish_name) + '">+</button></div>' +
          '<span class="cart-line__total">' + m(lp.unit * l.quantity) + '</span><button class="remove" type="button" data-rm="' + n + '">Remove</button></div></li>';
      }).join("") + "</ul>" +
      '<div class="panel__actions"><span><a class="button button--ghost" href="menu.html">Add more</a> <button class="linklike" type="button" data-clear>Empty cart</button></span><button class="button" type="button" data-next="type"' + (bad.length || !RA.online ? " disabled" : "") + ">Checkout</button></div></div>";
  };
  V.type = function () {
    var p = B.pickup || {};
    var opt = function (id, name, text, on) { return '<label class="method' + (on ? "" : " is-disabled") + '"><input type="radio" name="otype" value="' + id + '"' + (st.type === id ? " checked" : "") + (on ? "" : " disabled") + "><div><strong>" + name + "</strong><span>" + text + "</span></div></label>"; };
    return '<div class="panel"><h2>When would you like your food?</h2><p>All orders are for pickup at ' + esc(B.name) + ".</p><div class=\"methods\">" +
      opt("immediate", "Order Now", "For today, at the earliest time the kitchen can prepare your order. We never promise instant preparation." + (p.immediate_enabled ? "" : " (Not offered at this restaurant.)"), p.immediate_enabled) +
      opt("preorder", "Advance Pre-Order", "Choose a date and time up to " + p.max_days_ahead + " days ahead. Pre-orders need at least " + Math.round(p.min_advance_minutes / 60 * 10) / 10 + " hours' notice." + (p.preorder_enabled ? "" : " (Not offered at this restaurant.)"), p.preorder_enabled) +
      '</div><div class="panel__actions"><button class="button button--ghost" type="button" data-next="cart">Back</button><button class="button" type="button" data-next="pickup">Choose pickup time</button></div></div>';
  };
  V.pickup = function () {
    var t = todayKey(), max = addDays(t, B.pickup.max_days_ahead);
    if (st.type === "immediate") st.date = t; else if (!st.date || st.date < t || st.date > max) st.date = t;
    var prep = quote ? quote.max_prep_minutes : Math.max.apply(null, RA.cart.lines().map(function (l) { return RA.prepMinutes(RA.index[l.menu_id].preparation_time); }));
    return '<div class="panel"><h2>Pickup date &amp; time</h2><p>Pickup at <strong>' + RA.addr(B.address) + "</strong>. Times are in the restaurant's local time (" + esc(B.timezone) + ", now " + RA.localTime(B) + "). Your order needs about " + prep + " minutes to prepare (an estimate).</p>" +
      '<div class="date-row">' + (st.type === "immediate" ? '<p class="section-lead"><strong>Today, ' + fmtDate(t) + "</strong></p>" : '<label class="field"><span>Date</span><input type="date" id="pdate" min="' + t + '" max="' + max + '" value="' + st.date + '"></label>') + '<p id="day-hours" class="section-lead"></p></div>' +
      '<div id="slot-box" aria-live="polite"><p class="loading">Checking available times…</p></div>' +
      '<p class="legend">Crossed-out times are past, too soon to prepare your order' + (st.type === "preorder" ? ", inside the minimum advance notice" : "") + ", or fully booked.</p>" +
      '<div class="panel__actions"><button class="button button--ghost" type="button" data-next="type">Back</button><button class="button" type="button" data-next="details" id="to-details"' + (st.time ? "" : " disabled") + ">Continue</button></div></div>";
  };
  function loadSlots() {
    var prep = quote ? quote.max_prep_minutes : 30, box = $("#slot-box");
    RA.http("GET", "/slots?restaurant=" + B.restaurant_id + "&date=" + st.date + "&prep=" + prep + "&type=" + st.type).then(function (r) {
      if (r.closed) { box.innerHTML = '<div class="alert alert--info">' + esc(r.reason) + "</div>"; st.time = ""; $("#to-details").disabled = true; $("#day-hours").textContent = ""; save(); return; }
      $("#day-hours").textContent = "Open " + r.open + " – " + r.close;
      if (st.time && !r.slots.some(function (s) { return s.time === st.time && s.available; })) st.time = "";
      var any = r.slots.some(function (s) { return s.available; });
      if (!st.time && st.type === "immediate" && any) st.time = r.slots.filter(function (s) { return s.available; })[0].time;
      box.innerHTML = (any ? (st.type === "immediate" ? '<p class="note note--left">The earliest available time is selected. You can choose a later one.</p>' : "") : '<div class="alert alert--info">No pickup times are left on this date. ' + (st.type === "immediate" ? "Try an Advance Pre-Order for another day." : "Please choose another day.") + "</div>") +
        '<div class="slots">' + r.slots.map(function (s) {
          var why = { past: "Past", prep: "Too soon", advance: "Too soon", full: "Fully booked", closed: "Closed" }[s.reason] || (s.remaining <= 1 ? "Last place" : "Available");
          return '<button class="slot" type="button" data-slot="' + s.time + '"' + (s.available ? "" : " disabled") + ' aria-pressed="' + (st.time === s.time) + '">' + s.time + "<small>" + why + "</small></button>";
        }).join("") + "</div>";
      $("#to-details").disabled = !st.time; save(); renderSummary();
    }).catch(function (e) { box.innerHTML = '<div class="alert alert--error">' + esc(e.message) + "</div>"; });
  }
  V.details = function () {
    var pv = B.phone_verification || {}, verified = token && tokenPhone && st.phone && normalizeLocal(st.phone) === tokenPhone;
    return '<form class="panel" id="details-form" novalidate><h2>Your details</h2><p>We use these only for your order. Your mobile number is verified with a one-time SMS code.</p>' +
      '<div class="grid-2"><div class="form__field"><label class="form__label" for="c-name">Name *</label><input class="form__input" id="c-name" autocomplete="name" value="' + esc(st.name) + '" required><p class="form__error" data-err="name"></p></div>' +
      '<div class="form__field"><label class="form__label" for="c-country">Country *</label><select class="form__input" id="c-country"><option value="RU"' + (B.country_code === "RU" ? " selected" : "") + '>🇷🇺 Russia (+7)</option><option value="IN"' + (B.country_code === "IN" ? " selected" : "") + '>🇮🇳 India (+91)</option></select><p class="form__error" data-err="country_code"></p></div></div>' +
      '<div class="form__field"><label class="form__label" for="c-phone">Mobile number *</label><div class="phone-row"><span class="phone-row__cc" id="cc">' + B.calling_code + '</span><input class="form__input" id="c-phone" type="tel" inputmode="tel" autocomplete="tel-national" placeholder="' + (B.country_code === "RU" ? "912 345-67-89" : "98765 43210") + '" value="' + esc(st.phone) + '" required>' +
      '<button class="button button--small button--ghost" type="button" id="send-otp"' + (verified ? " hidden" : "") + ">Send code</button></div><p class=\"form__error\" data-err=\"phone\"></p>" +
      '<div id="otp-box" class="otp"' + (verified ? " hidden" : "") + "></div>" + (verified ? '<p class="verified">✓ Mobile number verified</p>' : "") +
      (pv.available === false ? '<p class="alert alert--error">SMS verification is not available for this country yet, so orders can\'t be placed online. Please call the restaurant.</p>' : "") + "</div>" +
      '<div class="form__field"><label class="form__label" for="c-email">Email <small>(optional)</small></label><input class="form__input" id="c-email" type="email" autocomplete="email" value="' + esc(st.email) + '"><p class="form__error" data-err="email"></p></div>' +
      '<div class="form__field"><label class="form__label" for="c-notes">Special instructions <small>(optional)</small></label><textarea class="form__input" id="c-notes" rows="3" maxlength="500" placeholder="e.g. please pack sauces separately">' + esc(st.instructions) + "</textarea></div>" +
      '<p class="disclaimer">' + RA.allergenNote + "</p>" +
      '<div class="panel__actions"><button class="button button--ghost" type="button" data-next="pickup">Back</button><button class="button" type="submit">Review order</button></div></form>';
  };
  function normalizeLocal(v) {
    var d = String(v || "").replace(/\D/g, ""), cc = B.calling_code.replace("+", "");
    if (d.indexOf(cc) === 0 && d.length === cc.length + 10) d = d.slice(cc.length);
    if (d.length === 11 && (d[0] === "8" || d[0] === "0")) d = d.slice(1);
    return "+" + cc + d;
  }
  function sendOtp() {
    var btn = $("#send-otp"), err = RA.$('[data-err="phone"]'), box = $("#otp-box");
    if ($("#c-country").value !== B.country_code) { RA.$('[data-err="country_code"]').textContent = "This restaurant is in " + B.country_name + ". Please use a " + B.calling_code + " mobile number, or change the restaurant."; return; }
    st.phone = $("#c-phone").value; save(); err.textContent = ""; btn.disabled = true; btn.textContent = "Sending…";
    RA.http("POST", "/otp/send", { country_code: B.country_code, phone: st.phone }).then(function (r) {
      box.hidden = false;
      box.innerHTML = '<label class="form__label" for="otp">Enter the 6-digit code sent to ' + esc(r.phone_e164) + '</label><div class="phone-row"><input class="form__input" id="otp" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="\\d{6}"><button class="button button--small" type="button" id="verify-otp">Verify</button></div>' +
        (r.demo_code ? '<p class="demo-note">DEMO SMS (development mode, no real SMS was sent): your code is <strong>' + r.demo_code + "</strong></p>" : "") + '<p class="form__error" id="otp-err" role="alert"></p>';
      $("#otp").focus(); cooldown(btn, r.resend_after || 60);
      $("#verify-otp").onclick = verifyOtp;
      $("#otp").addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); verifyOtp(); } });
    }).catch(function (e) { err.textContent = e.message; btn.disabled = false; btn.textContent = "Send code"; if (e.body && e.body.retry_after) cooldown(btn, e.body.retry_after); });
  }
  function cooldown(btn, s) { btn.disabled = true; var t = setInterval(function () { s--; btn.textContent = "Resend in " + s + "s"; if (s <= 0) { clearInterval(t); btn.disabled = false; btn.textContent = "Resend code"; } }, 1000); }
  function verifyOtp() {
    RA.http("POST", "/otp/verify", { country_code: B.country_code, phone: st.phone, code: $("#otp").value }).then(function (r) {
      token = r.token; tokenPhone = r.phone_e164; sessionStorage.setItem("ra_phone_token", token); sessionStorage.setItem("ra_phone_token_for", tokenPhone);
      collect(); render();
    }).catch(function (e) { $("#otp-err").textContent = e.message; });
  }
  function collect() { if (!$("#c-name")) return; st.name = $("#c-name").value; st.phone = $("#c-phone").value; st.email = $("#c-email").value; st.instructions = $("#c-notes").value; save(); }
  V.review = function () {
    if (!quote || !quote.items || !quote.items.length) return '<div class="panel"><p class="loading">Calculating your total…</p></div>';
    var q = quote, pay = B.payment || {}, online = pay.online && pay.online.available, pop = pay.pay_on_pickup && pay.pay_on_pickup.enabled;
    if (!st.pm || (st.pm === "online" && !online) || (st.pm === "pay_on_pickup" && !pop)) st.pm = pop ? "pay_on_pickup" : online ? "online" : "";
    return '<div class="panel"><h2>Review &amp; payment</h2><p>Prices are calculated by the restaurant in ' + q.currency_code + ". Please check everything before confirming.</p><div id=\"review-error\"></div>" +
      '<div class="table-scroll"><table class="review-table"><thead><tr><th></th><th>Item</th><th class="num">Qty</th><th class="num">Price</th><th class="num">Total</th></tr></thead><tbody>' + q.items.map(function (l) {
        return '<tr><td><img class="rt-img" src="' + l.image_url + '" data-fallback="images/placeholders/' + l.category + '.svg" alt=""></td><td><strong>' + esc(l.dish_name) + "</strong> <small>" + l.menu_id + '</small><br><small lang="ru">' + esc(l.russian_name) + "</small>" +
          (l.customization ? "<br><small>" + esc(RA.customSummary(Object.assign({}, l.customization, { addons: l.addons }))) + "</small>" : "") + (l.notes ? "<br><small>“" + esc(l.notes) + "”</small>" : "") +
          '</td><td class="num">' + l.quantity + '</td><td class="num">' + m(l.unit_price_minor_units) + (l.additional_charges_minor_units ? "<br><small>base " + m(l.base_price_minor_units) + " + " + m(l.additional_charges_minor_units) + "</small>" : "") + '</td><td class="num">' + m(l.total_price_minor_units) + "</td></tr>";
      }).join("") + "</tbody></table></div>" + totalsHTML(q) +
      '<dl class="kv"><dt>Restaurant</dt><dd>' + esc(B.name) + "<br><small>" + RA.addr(B.address) + "</small></dd><dt>Order type</dt><dd>" + (st.type === "immediate" ? "Order Now (today)" : "Advance Pre-Order") + "</dd>" +
      "<dt>Pickup</dt><dd>" + fmtDate(st.date) + " at " + st.time + " <small>(" + esc(B.timezone) + ")</small></dd><dt>Estimated preparation</dt><dd>about " + q.max_prep_minutes + " minutes</dd>" +
      "<dt>Name</dt><dd>" + esc(st.name) + "</dd><dt>Mobile</dt><dd>" + esc(tokenPhone) + " ✓ verified</dd>" + (st.email ? "<dt>Email</dt><dd>" + esc(st.email) + "</dd>" : "") + (st.instructions ? "<dt>Instructions</dt><dd>" + esc(st.instructions) + "</dd>" : "") + "</dl>" +
      '<h3 class="detail__h">Payment method</h3><div class="methods">' +
      (online ? '<label class="method"><input type="radio" name="pm" value="online"' + (st.pm === "online" ? " checked" : "") + "><div><strong>Online payment" + (pay.online.demo ? ' <span class="tag-demo">DEMO</span>' : "") + "</strong><span>" + esc(pay.online.methods.join(" · ")) + ". You will be taken to the secure payment page; the order is marked paid only after the payment provider confirms it." + (pay.online.demo ? " Demo mode: no real money is taken." : "") + "</span></div></label>" : "") +
      (pop ? '<label class="method"><input type="radio" name="pm" value="pay_on_pickup"' + (st.pm === "pay_on_pickup" ? " checked" : "") + "><div><strong>Pay on Pickup</strong><span>Pay at the restaurant with " + esc(pay.pay_on_pickup.methods.join(", ")) + ". Staff confirm your payment when you collect.</span></div></label>" : "") +
      (!online && !pop ? '<div class="alert alert--error">This restaurant has no payment method available right now.</div>' : "") +
      "</div>" + (B.tax && B.tax.receipt_note ? '<p class="note note--left">' + esc(B.tax.receipt_note) + "</p>" : "") +
      '<div class="panel__actions"><button class="button button--ghost" type="button" data-next="details">Back</button><button class="button button--forest" type="button" id="place"' + (st.pm ? "" : " disabled") + ">Confirm order · " + m(q.total_minor_units) + "</button></div></div>";
  };
  V.done = function () {
    var o = lastOrder;
    if (!o) return '<div class="panel"><p class="loading">Loading your order…</p></div>';
    var paid = ["paid", "partially_refunded", "refunded"].indexOf(o.payment_status) >= 0;
    var headline = o.payment_method === "online" ? (paid ? "Payment confirmed" : o.payment_status === "failed" ? "Payment not completed" : "Waiting for payment confirmation") : "Order received";
    return '<div class="panel confirm"><div class="confirm__mark' + (o.payment_status === "failed" ? " is-warn" : "") + '" aria-hidden="true">' + (o.payment_status === "failed" ? "!" : "✓") + '</div><p class="eyebrow">' + headline + "</p><h2>Thank you, " + esc(o.customer_name) + "</h2>" +
      '<p>Your order number is</p><p class="confirm__id">' + esc(o.order_id) + "</p>" +
      '<p><span class="status status--' + o.order_status + '">' + RA.STATUS[o.order_status] + '</span> <span class="status status--pay-' + o.payment_status + '">' + RA.PAY_STATUS[o.payment_status] + "</span></p>" +
      '<div id="pay-box"></div>' +
      '<div class="table-scroll"><table class="review-table"><tbody>' + o.order_items_snapshot.map(function (l) { return "<tr><td>" + l.menu_id + "</td><td>" + l.quantity + " × " + esc(l.dish_name) + (l.customization ? "<br><small>" + esc(RA.customSummary(Object.assign({}, l.customization, { addons: l.addons }))) + "</small>" : "") + '</td><td class="num">' + m(l.total_price_minor_units) + "</td></tr>"; }).join("") +
      '<tr><td></td><td>Subtotal</td><td class="num">' + m(o.subtotal_minor_units) + "</td></tr>" + o.tax_records.map(function (t) { return "<tr><td></td><td>" + (t.inclusive ? "incl. " : "") + esc(t.tax_label) + " " + t.tax_rate_bp / 100 + '%</td><td class="num">' + m(t.tax_amount_minor_units) + "</td></tr>"; }).join("") +
      '<tr><td></td><th>Total (' + o.currency_code + ')</th><td class="num"><strong>' + m(o.total_minor_units) + "</strong></td></tr></tbody></table></div>" +
      '<dl class="kv"><dt>Restaurant</dt><dd>' + esc(o.restaurant_snapshot.name) + "<br><small>" + RA.addr(o.restaurant_snapshot.address) + "</small></dd><dt>Pickup</dt><dd>" + fmtDate(o.pickup_date) + " at " + o.pickup_time + " <small>(" + esc(o.restaurant_snapshot.timezone) + ")</small></dd>" +
      "<dt>Order type</dt><dd>" + (o.order_type === "immediate" ? "Order Now" : "Advance Pre-Order") + "</dd><dt>Payment method</dt><dd>" + (o.payment_method === "online" ? "Online payment" : "Pay on Pickup") + "</dd><dt>Customer</dt><dd>" + esc(o.customer_name) + " · " + esc(o.customer_phone) + "</dd></dl>" +
      '<div class="panel__actions" style="justify-content:center"><a class="button" href="orders.html?id=' + encodeURIComponent(o.order_id) + '">Track this order</a><button class="button button--ghost" type="button" data-new>Start a new order</button></div></div>';
  };

  /* ---------- payments ---------- */
  function showPayment() {
    var box = $("#pay-box"), o = lastOrder; if (!box || !o) return;
    if (o.payment_method !== "online" || ["paid", "refunded", "partially_refunded", "refund_pending"].indexOf(o.payment_status) >= 0) { box.innerHTML = o.payment_method === "pay_on_pickup" ? '<p>Please pay at the restaurant when you collect your order. Staff will mark it as paid.</p>' : ""; return; }
    if (payment && payment.type === "mock" && o.payment_status === "processing") {
      box.innerHTML = '<div class="demo-pay"><p><span class="tag-demo">DEMO</span> <strong>Simulated payment provider.</strong> No real payment is taken. Use these buttons to test what happens when the provider confirms or declines.</p>' +
        '<button class="button button--forest button--small" type="button" data-mock="success">Simulate successful payment</button> <button class="button button--danger button--small" type="button" data-mock="fail">Simulate failed payment</button></div>';
      return;
    }
    if (payment && payment.type === "razorpay" && o.payment_status === "processing") { box.innerHTML = '<p>Complete the payment in the Razorpay window.</p><button class="button" type="button" data-pay-open>Open payment window</button>'; return; }
    if (payment && payment.type === "redirect" && o.payment_status === "processing") { box.innerHTML = '<p>Redirecting to the secure payment page…</p><a class="button" href="' + esc(payment.confirmation_url) + '">Go to payment</a>'; return; }
    box.innerHTML = (o.payment_status === "failed" ? '<div class="alert alert--error">The payment was not completed. Your order is saved and its pickup time is reserved.</div>' : '<p>We are waiting for the payment provider to confirm your payment.</p>') +
      '<button class="button button--small" type="button" data-pay-retry>' + (o.payment_status === "failed" ? "Try paying again" : "Restart payment") + '</button> <button class="button button--small button--ghost" type="button" data-pay-refresh>Refresh status</button>';
  }
  function openRazorpay() {
    function launch() {
      var rz = new window.Razorpay({ key: payment.key_id, order_id: payment.razorpay_order_id, amount: payment.amount, currency: payment.currency, name: "RestoApp", description: lastOrder.order_id,
        prefill: { contact: tokenPhone, name: lastOrder.customer_name },
        handler: function (resp) { RA.http("POST", "/payments/razorpay/verify", resp).then(refreshOrder, refreshOrder); },
        modal: { ondismiss: refreshOrder } });
      rz.open();
    }
    if (window.Razorpay) return launch();
    var s = document.createElement("script"); s.src = "https://checkout.razorpay.com/v1/checkout.js"; s.onload = launch; s.onerror = function () { RA.toast("Could not load the payment window. Please try again."); }; document.head.appendChild(s);
  }
  function refreshOrder() {
    return RA.http("GET", "/orders/" + lastOrder.order_id + "?refresh=1", null, token).then(function (r) { lastOrder = r.order; render(); });
  }
  function startPayment(p) {
    payment = p;
    if (!p) return;
    if (p.type === "redirect" && p.confirmation_url) location.href = p.confirmation_url;
    if (p.type === "razorpay") openRazorpay();
  }

  function place(btn) {
    if (busy) return; busy = true; btn.disabled = true; btn.textContent = "Placing your order…";
    if (!st.idem) { st.idem = "o" + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); save(); }
    RA.http("POST", "/orders", { restaurant_id: B.restaurant_id, order_type: st.type, pickup_date: st.date, pickup_time: st.time, items: linesForApi(),
      customer: { name: st.name, country_code: B.country_code, phone: st.phone, email: st.email }, special_instructions: st.instructions, payment_method: st.pm,
      verification_token: token, idempotency_key: st.idem, expected_total_minor_units: quote.total_minor_units })
      .then(function (r) {
        lastOrder = r.order; st.order_id = r.order.order_id; st.idem = ""; st.time = ""; st.step = "done"; save(); RA.cart.clear(); busy = false;
        var mine = RA.storage.get("ra_my_orders_v2", []); mine.unshift({ id: r.order.order_id, last4: tokenPhone.slice(-4) }); RA.storage.set("ra_my_orders_v2", mine.slice(0, 30));
        payment = r.payment; render(); startPayment(r.payment); if (r.payment_error) RA.toast(r.payment_error);
      })
      .catch(function (e) {
        busy = false; btn.disabled = false; btn.textContent = "Confirm order";
        if (e.status === 401) { token = ""; sessionStorage.removeItem("ra_phone_token"); }
        if (e.status === 409 && e.details && e.details.quote) { quote = e.details.quote; }
        $("#review-error").innerHTML = '<div class="alert alert--error" role="alert">' + esc(e.message) + (e.details && !e.details.quote ? " " + esc(Object.keys(e.details).map(function (k) { return [].concat(e.details[k]).join(" "); }).join(" ")) : "") + "</div>";
        if (/time|slot|booked/i.test(e.message)) { st.time = ""; save(); }
        renderSummary();
      });
  }

  /* ---------- render & events ---------- */
  function render() {
    if (!B && st.step !== "done") st.step = "restaurant";
    var lines = RA.cart.lines();
    if (["type", "pickup", "details", "review"].indexOf(st.step) >= 0 && !lines.length) st.step = "cart";
    if (["pickup", "details", "review"].indexOf(st.step) >= 0 && !st.type) st.step = "type";
    if (["details", "review"].indexOf(st.step) >= 0 && !(st.date && st.time)) st.step = "pickup";
    if (st.step === "review" && !(token && st.name)) st.step = "details";
    if (st.step === "done" && !lastOrder) st.step = lines.length ? "cart" : "restaurant";
    var idx = STEPS.indexOf(st.step);
    RA.$$("#progress li").forEach(function (li, n) { li.classList.toggle("is-done", n < idx); li.classList.toggle("is-current", n === idx); if (n === idx) li.setAttribute("aria-current", "step"); else li.removeAttribute("aria-current"); });
    $("#checkout").innerHTML = V[st.step]();
    renderSummary();
    if (st.step === "pickup") loadSlots();
    if (st.step === "done") showPayment();
    if (st.step === "details") { var c = $("#c-country"); if (c) c.onchange = function () { RA.$('[data-err="country_code"]').textContent = c.value !== B.country_code ? "This restaurant is in " + B.country_name + ". Orders here need a " + B.calling_code + " mobile number. Change the restaurant to order in " + (c.value === "IN" ? "India" : "Russia") + "." : ""; }; }
  }
  var root = $("#checkout");
  root.addEventListener("click", function (e) {
    var t = e.target.closest("button"); if (!t) return;
    if (t.dataset.next) {
      if (st.step === "type") { var r = RA.$('input[name="otype"]:checked'); if (!r) { RA.toast("Please choose Order Now or Advance Pre-Order."); return; } if (r.value !== st.type) { st.time = ""; st.date = ""; } st.type = r.value; }
      if (st.step === "details") collect();
      if (t.dataset.next === "type" || t.dataset.next === "pickup" || t.dataset.next === "review") getQuote().then(function () { go(t.dataset.next); }); else go(t.dataset.next);
    } else if (t.dataset.dq) { var l = RA.cart.lines()[+t.dataset.dq]; RA.cart.setQty(+t.dataset.dq, l.quantity + +t.dataset.d); }
    else if (t.dataset.rm) RA.cart.remove(+t.dataset.rm);
    else if (t.dataset.edit) { var ln = RA.cart.lines()[+t.dataset.edit]; RA.openDish(ln.menu_id, { line: ln, index: +t.dataset.edit }); }
    else if (t.hasAttribute("data-clear")) RA.confirm("Empty your cart?", "All items will be removed.", "Empty cart").then(function (y) { if (y) RA.cart.clear(); });
    else if (t.dataset.slot) { st.time = t.dataset.slot; save(); RA.$$(".slot").forEach(function (s) { s.setAttribute("aria-pressed", String(s === t)); }); $("#to-details").disabled = false; renderSummary(); }
    else if (t.id === "send-otp") sendOtp();
    else if (t.id === "place") place(t);
    else if (t.dataset.mock) RA.http("POST", "/payments/mock/complete", { payment_id: payment.payment_id, outcome: t.dataset.mock }).then(refreshOrder);
    else if (t.hasAttribute("data-pay-open")) openRazorpay();
    else if (t.hasAttribute("data-pay-refresh")) refreshOrder();
    else if (t.hasAttribute("data-pay-retry")) RA.http("POST", "/orders/" + lastOrder.order_id + "/pay", {}, token).then(function (r) { startPayment(r.payment); return refreshOrder(); }).catch(function (e) { RA.toast(e.status === 401 ? "Please verify your phone again on the My Orders page to pay." : e.message); });
    else if (t.hasAttribute("data-new")) { lastOrder = null; payment = null; st.step = "cart"; st.type = ""; st.order_id = ""; save(); render(); }
  });
  root.addEventListener("change", function (e) {
    if (e.target.dataset.qi) RA.cart.setQty(+e.target.dataset.qi, Math.max(1, Math.min(50, +e.target.value || 1)));
    if (e.target.id === "pdate") { st.date = e.target.value; st.time = ""; save(); loadSlots(); }
    if (e.target.name === "pm") { st.pm = e.target.value; save(); $("#place").disabled = false; }
  });
  root.addEventListener("input", function (e) { if (e.target.id === "c-phone" && token && normalizeLocal(e.target.value) !== tokenPhone) { var b = $("#send-otp"); if (b) b.hidden = false; var v = RA.$(".verified"); if (v) v.remove(); } });
  root.addEventListener("submit", function (e) {
    if (e.target.id !== "details-form") return;
    e.preventDefault(); collect();
    var errs = {};
    if (st.name.trim().length < 2) errs.name = "Please enter your name.";
    if ($("#c-country").value !== B.country_code) errs.country_code = "This restaurant is in " + B.country_name + ". Please use a " + B.calling_code + " number or change the restaurant.";
    if (!token || normalizeLocal(st.phone) !== tokenPhone) errs.phone = "Please verify your mobile number with the SMS code.";
    if (st.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(st.email)) errs.email = "Please enter a valid email or leave it empty.";
    RA.$$("[data-err]").forEach(function (p) { p.textContent = errs[p.dataset.err] || ""; });
    if (Object.keys(errs).length) { var f = RA.$(".form__error:not(:empty)"); if (f) f.previousElementSibling && f.previousElementSibling.focus && f.previousElementSibling.focus(); return; }
    quote = null; go("review"); getQuote().then(function () { if (st.step === "review") render(); });
  });
  document.addEventListener("cart:change", function () { quote = null; if (st.step === "cart") { getQuote().then(render); render(); } else if (st.step !== "done") renderSummary(); });

  /* a new checkout (Order Now / Pre-Order buttons) replaces a finished one */
  var fresh = (location.hash === "#checkout" || params.get("type")) && B && RA.cart.lines().length;
  if (fresh) {
    if (st.step === "done") { st.order_id = ""; lastOrder = null; }
    st.step = params.get("type") ? "pickup" : "type"; if (params.get("type")) { st.date = ""; st.time = ""; } save();
    getQuote().then(function () { render(); }); render();
  }
  /* returning from a redirect payment, or reload on the confirmation step */
  else if (st.step === "done" && st.order_id && token) RA.http("GET", "/orders/" + st.order_id + "?refresh=1", null, token).then(function (r) { lastOrder = r.order; render(); }).catch(function () { st.step = "cart"; render(); });
  else {
    if (st.step === "done") st.step = "restaurant";
    if (RA.online && B && RA.cart.lines().length) getQuote().then(function () { if (st.step === "review" || st.step === "cart") render(); });
    render();
  }
});
