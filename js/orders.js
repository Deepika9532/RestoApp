/* View My Orders & Customer Account.
   Account: sign in with an SMS code → all orders for that mobile number (both countries).
   Tracking: order number + last 4 digits of the mobile number. */
RA.ready.then(function () {
  var $ = RA.$, esc = RA.esc;
  var token = sessionStorage.getItem("ra_phone_token") || "";
  var FLOW = ["pending", "confirmed", "preparing", "ready_for_pickup", "completed"];
  function fmtDate(key) { return new Date(key + "T12:00:00Z").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }); }
  if (!RA.online) {
    $("#account").innerHTML = '<div class="alert alert--error">Order tracking needs the RestoApp server, which isn\'t running. <br><small>Start it with <code>node server/server.js</code> in the project folder and open <a href="http://localhost:3000/orders.html">localhost:3000</a>. A static preview server such as Live Server cannot track orders.</small></div>';
    $("#track-form").hidden = true; return;
  }

  function orderCard(o) {
    var m = function (v) { return RA.money(v, o.currency_code); };
    var idx = FLOW.indexOf(o.order_status), ended = o.order_status === "cancelled" || o.order_status === "rejected";
    var canPay = o.payment_method === "online" && (o.payment_status === "failed" || o.payment_status === "processing") && !ended && o.order_status !== "completed";
    return '<article class="panel order-card"><div class="order-card__head"><div><p class="eyebrow">' + RA.FLAG[o.restaurant_snapshot.country_code] + " " + esc(o.restaurant_snapshot.name) + "</p><h2>" + esc(o.order_id) + "</h2></div>" +
      '<div><span class="status status--' + o.order_status + '">' + RA.STATUS[o.order_status] + '</span> <span class="status status--pay-' + o.payment_status + '">' + RA.PAY_STATUS[o.payment_status] + "</span></div></div>" +
      (ended ? '<div class="alert alert--error">This order was ' + o.order_status + (o.status_reason ? ": " + esc(o.status_reason) : ".") + "</div>" : '<div class="track-steps" aria-hidden="true">' + FLOW.map(function (s, n) { return '<span class="' + (n <= idx ? "is-on" : "") + '"></span>'; }).join("") + "</div>") +
      '<dl class="kv"><dt>Pickup</dt><dd>' + fmtDate(o.pickup_date) + " at " + o.pickup_time + " <small>(" + esc(o.restaurant_snapshot.timezone) + ")</small></dd><dt>Address</dt><dd>" + RA.addr(o.restaurant_snapshot.address) + "</dd>" +
      "<dt>Order type</dt><dd>" + (o.order_type === "immediate" ? "Order Now" : "Advance Pre-Order") + "</dd><dt>Payment</dt><dd>" + (o.payment_method === "online" ? "Online" : "Pay on Pickup") + " · " + RA.PAY_STATUS[o.payment_status] + "</dd></dl>" +
      '<div class="table-scroll"><table class="review-table"><thead><tr><th>ID</th><th>Item</th><th class="num">Qty</th><th class="num">Total</th></tr></thead><tbody>' + o.order_items_snapshot.map(function (l) {
        return "<tr><td>" + l.menu_id + "</td><td>" + esc(l.dish_name) + (l.customization ? "<br><small>" + esc(RA.customSummary(Object.assign({}, l.customization, { addons: l.addons }))) + "</small>" : "") + '</td><td class="num">' + l.quantity + '</td><td class="num">' + m(l.total_price_minor_units) + "</td></tr>";
      }).join("") + '<tr><td></td><td>Subtotal</td><td></td><td class="num">' + m(o.subtotal_minor_units) + "</td></tr>" + o.tax_records.map(function (t) {
        return "<tr><td></td><td>" + (t.inclusive ? "incl. " : "") + esc(t.tax_label) + " " + t.tax_rate_bp / 100 + '%</td><td></td><td class="num">' + m(t.tax_amount_minor_units) + "</td></tr>"; }).join("") +
      '<tr><td></td><th>Total ' + o.currency_code + '</th><td></td><td class="num"><strong>' + m(o.total_minor_units) + "</strong></td></tr></tbody></table></div>" +
      (canPay ? '<div class="panel__actions"><span>' + (o.payment_status === "failed" ? "The payment was not completed." : "Waiting for payment confirmation.") + '</span><span><button class="button button--small button--ghost" type="button" data-refresh="' + o.order_id + '">Refresh</button> <button class="button button--small" type="button" data-pay="' + o.order_id + '">Pay now</button></span></div>' : "") +
      '<details class="history"><summary>Order history</summary><ol class="timeline">' + o.history.slice().reverse().map(function (h) {
        return "<li><strong>" + RA.STATUS[h.status] + "</strong>" + (h.payment_status ? " · " + RA.PAY_STATUS[h.payment_status] : "") + (h.note ? " – " + esc(h.note) : "") + "<time>" + new Date(h.at).toLocaleString("en-GB") + "</time></li>"; }).join("") + "</ol></details></article>";
  }

  /* ---------- account ---------- */
  function accountSignedOut() {
    var def = RA.branch ? RA.branch.country_code : "RU";
    $("#account").innerHTML = '<h2 class="section-title section-title--left" id="account-h">Customer account</h2><p>Sign in with your mobile number to see all your orders.</p>' +
      '<div class="form__field"><label class="form__label" for="a-country">Country</label><select class="form__input" id="a-country"><option value="RU"' + (def === "RU" ? " selected" : "") + '>🇷🇺 Russia (+7)</option><option value="IN"' + (def === "IN" ? " selected" : "") + ">🇮🇳 India (+91)</option></select></div>" +
      '<div class="form__field"><label class="form__label" for="a-phone">Mobile number</label><div class="phone-row"><input class="form__input" id="a-phone" type="tel" autocomplete="tel" inputmode="tel"><button class="button button--small" type="button" id="a-send">Send code</button></div></div>' +
      '<div id="a-otp"></div><p class="form__error" id="a-err" role="alert"></p>';
    $("#a-send").onclick = function () {
      var btn = this; $("#a-err").textContent = ""; btn.disabled = true;
      RA.http("POST", "/otp/send", { country_code: $("#a-country").value, phone: $("#a-phone").value }).then(function (r) {
        $("#a-otp").innerHTML = '<label class="form__label" for="a-code">6-digit code sent to ' + esc(r.phone_e164) + '</label><div class="phone-row"><input class="form__input" id="a-code" inputmode="numeric" autocomplete="one-time-code" maxlength="6"><button class="button button--small" type="button" id="a-verify">Sign in</button></div>' +
          (r.demo_code ? '<p class="demo-note">DEMO SMS (development mode, no real SMS was sent): code <strong>' + r.demo_code + "</strong></p>" : "");
        $("#a-code").focus();
        $("#a-verify").onclick = function () {
          RA.http("POST", "/otp/verify", { country_code: $("#a-country").value, phone: $("#a-phone").value, code: $("#a-code").value }).then(function (v) {
            token = v.token; sessionStorage.setItem("ra_phone_token", token); sessionStorage.setItem("ra_phone_token_for", v.phone_e164); loadAccount();
          }).catch(function (e) { $("#a-err").textContent = e.message; });
        };
        setTimeout(function () { btn.disabled = false; btn.textContent = "Resend code"; }, (r.resend_after || 60) * 1000);
      }).catch(function (e) { $("#a-err").textContent = e.message; btn.disabled = false; });
    };
  }
  function loadAccount() {
    if (!token) return accountSignedOut();
    RA.http("GET", "/account/orders", null, token).then(function (r) {
      $("#account").innerHTML = '<h2 class="section-title section-title--left" id="account-h">Customer account</h2><p>Signed in as <strong>' + esc(r.customer.phone_e164) + "</strong>" + (r.customer.customer_name ? " (" + esc(r.customer.customer_name) + ")" : "") + " · verified " + new Date(r.customer.verified_at).toLocaleDateString("en-GB") +
        '</p><p>' + r.orders.length + (r.orders.length === 1 ? " order" : " orders") + ' found.</p><button class="linklike" type="button" id="a-out">Sign out</button>';
      $("#a-out").onclick = function () { token = ""; sessionStorage.removeItem("ra_phone_token"); sessionStorage.removeItem("ra_phone_token_for"); $("#track-result").innerHTML = ""; accountSignedOut(); };
      $("#track-result").innerHTML = r.orders.length ? '<h2 class="section-title section-title--left">Your orders</h2>' + r.orders.map(orderCard).join("") : '<p class="empty-state">No orders yet. <a href="menu.html">Explore the menu</a>.</p>';
    }).catch(function () { token = ""; sessionStorage.removeItem("ra_phone_token"); accountSignedOut(); });
  }

  /* ---------- single order lookup ---------- */
  function lookup(id, last4, refresh) {
    $("#t-error").textContent = "";
    return RA.http("GET", "/orders/" + encodeURIComponent(id) + "?phone=" + encodeURIComponent(last4) + (refresh ? "&refresh=1" : ""), null, token).then(function (r) {
      $("#track-result").innerHTML = orderCard(r.order); $("#track-result").scrollIntoView({ behavior: "smooth", block: "start" });
    }).catch(function (e) { $("#t-error").textContent = e.message; });
  }
  $("#track-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var id = $("#t-id").value.trim().toUpperCase(), ph = $("#t-phone").value.replace(/\D/g, "");
    if (!/^RO-(RU|IN)-\d{4}-\d{6}$/.test(id)) { $("#t-error").textContent = "Order numbers look like RO-RU-2026-000001 or RO-IN-2026-000001."; return; }
    if (ph.length !== 4) { $("#t-error").textContent = "Enter the last 4 digits of your mobile number."; return; }
    lookup(id, ph);
  });
  $("#track-result").addEventListener("click", function (e) {
    var p = e.target.closest("[data-pay]"), r = e.target.closest("[data-refresh]");
    if (r) { var mine = RA.storage.get("ra_my_orders_v2", []).filter(function (x) { return x.id === r.dataset.refresh; })[0]; token ? loadAccount() : lookup(r.dataset.refresh, mine ? mine.last4 : $("#t-phone").value, true); }
    if (p) {
      if (!token) { RA.toast("Please sign in with your mobile number first."); $("#a-phone") && $("#a-phone").focus(); return; }
      RA.http("POST", "/orders/" + p.dataset.pay + "/pay", {}, token).then(function (res) {
        var pay = res.payment;
        if (pay.type === "redirect") location.href = pay.confirmation_url;
        else if (pay.type === "mock") RA.confirm("Demo payment", '<span class="tag-demo">DEMO</span> Simulated provider: no real payment is taken. Simulate a successful payment?', "Simulate success").then(function (y) {
          return RA.http("POST", "/payments/mock/complete", { payment_id: pay.payment_id, outcome: y ? "success" : "fail" }).then(loadAccount); });
        else if (pay.type === "razorpay") {
          var s = document.createElement("script"); s.src = "https://checkout.razorpay.com/v1/checkout.js";
          s.onload = function () { new window.Razorpay({ key: pay.key_id, order_id: pay.razorpay_order_id, amount: pay.amount, currency: pay.currency, name: "RestoApp",
            handler: function (resp) { RA.http("POST", "/payments/razorpay/verify", resp).then(loadAccount, loadAccount); }, modal: { ondismiss: loadAccount } }).open(); };
          document.head.appendChild(s);
        }
      }).catch(function (err) { RA.toast(err.message); });
    }
  });

  var params = new URLSearchParams(location.search), id = params.get("id");
  loadAccount();
  if (id) {
    $("#t-id").value = id;
    var mine = RA.storage.get("ra_my_orders_v2", []).filter(function (x) { return x.id === id; })[0];
    if (mine) { $("#t-phone").value = mine.last4; lookup(id, mine.last4, params.get("return") === "1"); }
  }
  if (location.hash === "#account") setTimeout(function () { var h = $("#account-h"); if (h) h.scrollIntoView(); var f = $("#a-phone"); if (f) f.focus(); }, 300);
});
