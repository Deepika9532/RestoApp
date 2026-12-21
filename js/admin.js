/* Restaurant management dashboard (server required). Role-based: tabs and actions follow the
   signed-in user's permissions, and the server enforces the same rules on every request. */
(function () {
  "use strict";
  var $ = RA.$, esc = RA.esc;
  var token = sessionStorage.getItem("ra_admin_token") || "", me = null, branches = [], rid = "", tab = "orders", orders = [], timer = null;
  var STATUS = RA.STATUS, PAY = RA.PAY_STATUS;
  var NEXT = { pending: ["confirmed", "rejected"], confirmed: ["preparing", "cancelled"], preparing: ["ready_for_pickup", "cancelled"], ready_for_pickup: ["completed", "cancelled"], completed: [], cancelled: [], rejected: [] };
  var ACTION = { confirmed: "Accept order", rejected: "Reject", preparing: "Start preparing", ready_for_pickup: "Mark ready for pickup", completed: "Mark completed", cancelled: "Cancel order" };
  var TABS = [["orders", "Orders", "orders"], ["menu", "Menu", "menu"], ["beverages", "Beverages", "beverages"], ["restaurant", "Restaurant", "restaurants"], ["tax", "Tax", "tax_draft"], ["reports", "Reports", "reports"], ["users", "Staff", "users"], ["audit", "Audit log", "audit"]];
  var PREP = ["5–10 minutes", "10–15 minutes", "15–20 minutes", "20–30 minutes", "30–45 minutes", "45–60 minutes"];
  var api = function (method, path, body) { return RA.http(method, path, body, token).catch(function (e) { if (e.status === 401) logout(); throw e; }); };
  var can = function (p) { return me && me.permissions.indexOf(p) >= 0; };
  var B = function () { return branches.filter(function (b) { return b.restaurant_id === rid; })[0]; };
  var money = function (v, cur) { return RA.money(v, cur || (B() || {}).currency_code); };
  var toMinor = function (s) { var n = Math.round(parseFloat(String(s).replace(",", ".")) * 100); return isNaN(n) ? null : n; };
  var today = function () { return new Intl.DateTimeFormat("en-CA", { timeZone: B().timezone }).format(new Date()); };
  function flash(msg, bad) { RA.toast((bad ? "⚠ " : "") + msg); }

  /* ---------- auth ---------- */
  $("#login").addEventListener("submit", function (e) {
    e.preventDefault(); $("#login-error").textContent = "";
    RA.http("POST", "/admin/login", { username: $("#un").value, password: $("#pw").value }).then(function (r) { token = r.token; sessionStorage.setItem("ra_admin_token", token); $("#pw").value = ""; start(); })
      .catch(function (err) { $("#login-error").textContent = err.status ? err.message : "The RestoApp server is not reachable. Start it to use the dashboard."; });
  });
  function logout() { api("POST", "/admin/logout").catch(function () {}); token = ""; sessionStorage.removeItem("ra_admin_token"); clearInterval(timer); $("#dash").hidden = true; $("#login").hidden = false; }
  $("#a-logout").onclick = logout;
  function start() {
    RA.http("GET", "/admin/me", null, token).then(function (r) {
      me = r.user; branches = r.restaurants; rid = rid || (branches[0] || {}).restaurant_id;
      $("#login").hidden = true; $("#dash").hidden = false;
      $("#whoami").innerHTML = "Signed in as <strong>" + esc(me.username) + "</strong> · " + me.role + (me.restaurant_scope ? " · " + me.restaurant_scope.join(", ") : " · all restaurants");
      $("#a-branch").innerHTML = branches.map(function (b) { return '<option value="' + b.restaurant_id + '">' + RA.FLAG[b.country_code] + " " + esc(b.name) + " (" + b.currency_code + ")</option>"; }).join("");
      $("#a-branch").value = rid;
      $("#tabs").innerHTML = TABS.filter(function (t) { return can(t[2]); }).map(function (t) { return '<button class="tab" role="tab" type="button" data-tab="' + t[0] + '" aria-selected="' + (t[0] === tab) + '">' + t[1] + "</button>"; }).join("");
      show(tab);
    }).catch(function () { token = ""; sessionStorage.removeItem("ra_admin_token"); });
  }
  $("#a-branch").onchange = function () { rid = this.value; show(tab); };
  $("#tabs").addEventListener("click", function (e) { var b = e.target.closest("[data-tab]"); if (b) show(b.dataset.tab); });
  function show(t) {
    tab = t; clearInterval(timer);
    RA.$$("#tabs .tab").forEach(function (b) { b.setAttribute("aria-selected", String(b.dataset.tab === t)); });
    $("#tab-body").innerHTML = '<p class="loading">Loading…</p>';
    ({ orders: tabOrders, menu: tabMenu, beverages: tabBeverages, restaurant: tabRestaurant, tax: tabTax, reports: tabReports, users: tabUsers, audit: tabAudit })[t]();
  }
  function modal(html) { var m = RA.modal("admin-modal"); m.body.innerHTML = html; return m; }

  /* ---------- ORDERS ---------- */
  function tabOrders() {
    $("#tab-body").innerHTML = '<div class="stats" id="stats"></div><div class="admin-bar"><label class="field"><span>Search</span><input type="search" id="o-q" placeholder="Order ID, name or mobile"></label>' +
      '<label class="field"><span>Show</span><select id="o-view"><option value="active">Active orders</option><option value="today">Pickup today</option><option value="immediate">Immediate orders</option><option value="preorder">Advance pre-orders</option><option value="unpaid">Awaiting payment</option><option value="closed">Completed / cancelled</option><option value="all">All</option></select></label>' +
      '<button class="button button--small button--ghost" type="button" id="o-refresh">Refresh</button></div><div class="table-wrap"><table class="orders-table"><thead><tr><th>Order</th><th>Type</th><th>Pickup (local)</th><th>Customer</th><th>Items</th><th>Total</th><th>Status</th><th>Payment</th><th></th></tr></thead><tbody id="o-rows"></tbody></table></div><p class="note" id="o-empty" hidden>No orders match.</p>';
    $("#o-q").oninput = renderOrders; $("#o-view").onchange = renderOrders; $("#o-refresh").onclick = loadOrders;
    $("#o-rows").onclick = function (e) { var b = e.target.closest("[data-view]"); if (b) openOrder(b.dataset.view); };
    loadOrders(); timer = setInterval(loadOrders, 30000);
  }
  function loadOrders() { return api("GET", "/admin/orders?restaurant=" + rid).then(function (r) { orders = r.orders; if (tab === "orders") renderOrders(); }).catch(function (e) { flash(e.message, 1); }); }
  function renderOrders() {
    var t = today(), act = ["pending", "confirmed", "preparing", "ready_for_pickup"], cur = B().currency_code;
    var todays = orders.filter(function (o) { return o.pickup_date === t && o.order_status !== "cancelled" && o.order_status !== "rejected"; });
    $("#stats").innerHTML = [["New (pending)", orders.filter(function (o) { return o.order_status === "pending"; }).length], ["Pickups today", todays.length],
      ["Today's orders value", money(todays.reduce(function (s, o) { return s + o.total_minor_units; }, 0), cur)], ["Upcoming pre-orders", orders.filter(function (o) { return o.order_type === "preorder" && o.pickup_date > t && act.indexOf(o.order_status) >= 0; }).length],
      ["Preparing", orders.filter(function (o) { return o.order_status === "preparing"; }).length], ["To collect payment", orders.filter(function (o) { return o.payment_status === "pending" && act.indexOf(o.order_status) >= 0; }).length]]
      .map(function (x) { return '<div class="stat"><b>' + x[1] + "</b><span>" + x[0] + "</span></div>"; }).join("");
    var q = $("#o-q").value.trim().toLowerCase(), qd = q.replace(/\D/g, ""), v = $("#o-view").value;
    var list = orders.filter(function (o) {
      if (v === "active" && act.indexOf(o.order_status) < 0) return false;
      if (v === "today" && o.pickup_date !== t) return false;
      if ((v === "immediate" || v === "preorder") && o.order_type !== v) return false;
      if (v === "unpaid" && !(o.payment_status === "pending" || o.payment_status === "processing" || o.payment_status === "failed")) return false;
      if (v === "closed" && act.indexOf(o.order_status) >= 0) return false;
      return !q || o.order_id.toLowerCase().indexOf(q) >= 0 || o.customer_name.toLowerCase().indexOf(q) >= 0 || (qd.length >= 3 && o.customer_phone.indexOf(qd) >= 0);
    }).sort(function (a, b) { return v === "closed" || v === "all" ? b.created_at.localeCompare(a.created_at) : (a.pickup_date + a.pickup_time).localeCompare(b.pickup_date + b.pickup_time); });
    $("#o-empty").hidden = !!list.length;
    $("#o-rows").innerHTML = list.map(function (o) {
      return "<tr><td><strong>" + o.order_id + "</strong><small>" + new Date(o.created_at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) + "</small></td><td>" + (o.order_type === "immediate" ? "Now" : "Pre-order") + "</td>" +
        "<td>" + (o.pickup_date === t ? "<strong>Today</strong>" : o.pickup_date) + "<small>" + o.pickup_time + "</small></td><td>" + esc(o.customer_name) + "<small>" + esc(o.customer_phone) + "</small></td>" +
        "<td>" + o.order_items_snapshot.reduce(function (s, l) { return s + l.quantity; }, 0) + "<small>" + esc(o.order_items_snapshot.slice(0, 2).map(function (l) { return l.dish_name; }).join(", ")) + "</small></td><td>" + money(o.total_minor_units, o.currency_code) + "</td>" +
        '<td><span class="status status--' + o.order_status + '">' + STATUS[o.order_status] + "</span><small>prep: " + o.preparation_status.replace("_", " ") + "</small></td>" +
        '<td><span class="status status--pay-' + o.payment_status + '">' + PAY[o.payment_status] + "</span><small>" + (o.payment_method === "online" ? "online" : "on pickup") + "</small></td>" +
        '<td><button class="button button--small button--ghost" type="button" data-view="' + o.order_id + '">Open</button></td></tr>';
    }).join("");
  }
  function openOrder(id) {
    var o = orders.filter(function (x) { return x.order_id === id; })[0]; if (!o) return;
    var cur = o.currency_code, pay = (B().payment || {}).pay_on_pickup || {};
    var popPending = o.payments.some(function (p) { return p.provider === "pay_on_pickup" && p.payment_status === "pending"; });
    var onlinePaid = o.payments.some(function (p) { return p.provider !== "pay_on_pickup" && (p.payment_status === "paid" || p.payment_status === "partially_refunded"); });
    var onlineOpen = o.payments.some(function (p) { return p.provider !== "pay_on_pickup" && (p.payment_status === "processing" || p.payment_status === "refund_pending"); });
    var m = modal('<p class="eyebrow">' + (o.order_type === "immediate" ? "Immediate order" : "Advance pre-order") + " · " + esc(o.restaurant_snapshot.name) + '</p><h2 class="detail__title" id="admin-modal-title">' + o.order_id + "</h2>" +
      '<p><span class="status status--' + o.order_status + '">' + STATUS[o.order_status] + '</span> <span class="status status--pay-' + o.payment_status + '">' + PAY[o.payment_status] + "</span>" + (o.status_reason ? " – " + esc(o.status_reason) : "") + "</p>" +
      '<dl class="kv"><dt>Customer</dt><dd>' + esc(o.customer_name) + '</dd><dt>Mobile</dt><dd><a href="tel:' + esc(o.customer_phone) + '">' + esc(o.customer_phone) + "</a></dd>" + (o.customer_email ? "<dt>Email</dt><dd>" + esc(o.customer_email) + "</dd>" : "") +
      "<dt>Pickup</dt><dd>" + o.pickup_date + " " + o.pickup_time + " (" + esc(o.restaurant_snapshot.timezone) + ") · prep ≈ " + o.estimated_prep_minutes + " min</dd>" + (o.special_instructions ? "<dt>Instructions</dt><dd>" + esc(o.special_instructions) + "</dd>" : "") + "</dl>" +
      '<div class="table-scroll"><table class="review-table"><thead><tr><th>ID</th><th>Item</th><th class="num">Qty</th><th class="num">Unit</th><th class="num">Total</th></tr></thead><tbody>' + o.order_items_snapshot.map(function (l) {
        return "<tr><td>" + l.menu_id + "</td><td>" + esc(l.dish_name) + (l.customization ? "<br><small>" + esc(RA.customSummary(Object.assign({}, l.customization, { addons: l.addons }))) + "</small>" : "") + (l.notes ? "<br><small>“" + esc(l.notes) + "”</small>" : "") +
          (l.allergens.length ? '<br><small class="cz__al">Allergens: ' + l.allergens.map(function (a) { return RA.ALLERGENS[a]; }).join(", ") + "</small>" : "") + '</td><td class="num">' + l.quantity + '</td><td class="num">' + money(l.unit_price_minor_units, cur) + '</td><td class="num">' + money(l.total_price_minor_units, cur) + "</td></tr>";
      }).join("") + '<tr><td></td><td>Subtotal</td><td></td><td></td><td class="num">' + money(o.subtotal_minor_units, cur) + "</td></tr>" + o.tax_records.map(function (t) {
        return "<tr><td></td><td>" + (t.inclusive ? "incl. " : "") + esc(t.tax_label) + " " + t.tax_rate_bp / 100 + "% <small>(tax config v" + t.configuration_version + ')</small></td><td></td><td></td><td class="num">' + money(t.tax_amount_minor_units, cur) + "</td></tr>"; }).join("") +
      '<tr><td></td><th>Total ' + cur + '</th><td></td><td></td><td class="num"><strong>' + money(o.total_minor_units, cur) + "</strong></td></tr></tbody></table></div>" +
      '<h3 class="detail__h">Order actions</h3><div class="admin-actions">' + (NEXT[o.order_status].length ? '<label class="field"><span>Reason (required to reject or cancel; shown to the customer)</span><input id="om-reason" maxlength="200"></label>' +
        NEXT[o.order_status].map(function (s) { return '<button class="button button--small' + (s === "rejected" || s === "cancelled" ? " button--danger" : "") + '" type="button" data-to="' + s + '">' + ACTION[s] + "</button>"; }).join("") : "<p>This order is closed.</p>") +
      (o.order_status === "confirmed" || o.order_status === "preparing" ? '<label class="field field--inline"><span>Preparation</span><select id="om-prep">' + ["not_started", "in_progress", "done"].map(function (p) { return '<option value="' + p + '"' + (o.preparation_status === p ? " selected" : "") + ">" + p.replace("_", " ") + "</option>"; }).join("") + "</select></label>" : "") + "</div>" +
      '<h3 class="detail__h">Payment</h3><ul class="pay-list">' + o.payments.map(function (p) { return "<li>" + esc(p.provider === "pay_on_pickup" ? "Pay on pickup" : p.provider) + " · " + money(p.amount_minor_units, cur) + ' · <span class="status status--pay-' + p.payment_status + '">' + PAY[p.payment_status] + "</span>" +
        (p.method_detail ? " · " + esc(p.method_detail) : "") + (p.reference ? " · ref " + esc(p.reference) : "") + (p.verified_by ? " · verified by " + esc(p.verified_by) : "") + (p.provider_transaction_id ? " · " + esc(p.provider_transaction_id) : "") + "</li>"; }).join("") + "</ul>" +
      (popPending && can("payments") && ["cancelled", "rejected"].indexOf(o.order_status) < 0 ? '<div class="admin-actions"><label class="field field--inline"><span>Paid with</span><select id="om-paym">' + (pay.methods || []).map(function (x) { return "<option>" + esc(x) + "</option>"; }).join("") + '</select></label><label class="field field--inline"><span>Reference (optional)</span><input id="om-ref" maxlength="80" placeholder="receipt / UTR no."></label><button class="button button--small button--forest" type="button" data-paid>Verify payment received</button></div>' : "") +
      (onlineOpen ? '<button class="button button--small button--ghost" type="button" data-reconcile>Check status with provider</button> ' : "") +
      (onlinePaid && can("payments") ? '<button class="button button--small button--danger" type="button" data-refund>Refund online payment</button>' : "") +
      '<p class="form__error" id="om-err" role="alert"></p><h3 class="detail__h">History</h3><ol class="timeline">' + o.history.slice().reverse().map(function (h) { return "<li><strong>" + STATUS[h.status] + "</strong>" + (h.payment_status ? " · " + PAY[h.payment_status] : "") + (h.note ? " – " + esc(h.note) : "") + (h.by ? " · " + esc(h.by) : "") + "<time>" + new Date(h.at).toLocaleString("en-GB") + "</time></li>"; }).join("") + "</ol>");
    function after(r) { orders = orders.map(function (x) { return x.order_id === r.order.order_id ? r.order : x; }); renderOrders(); m.close(); openOrder(o.order_id); flash("Order " + o.order_id + " updated."); }
    function err(e) { $("#om-err").textContent = e.message; }
    RA.$$("[data-to]", m.el).forEach(function (b) { b.onclick = function () {
      var to = b.dataset.to, reason = ($("#om-reason") || {}).value || "";
      if ((to === "rejected" || to === "cancelled") && !reason.trim()) { $("#om-err").textContent = "Please enter a reason first."; $("#om-reason").focus(); return; }
      if (to === "cancelled" && onlinePaid) flash("This order was paid online. Remember to refund it.", 1);
      api("PATCH", "/admin/orders/" + o.order_id, { order_status: to, reason: reason.trim() }).then(after, err);
    }; });
    var ps = $("#om-prep", m.el); if (ps) ps.onchange = function () { api("PATCH", "/admin/orders/" + o.order_id, { preparation_status: ps.value }).then(after, err); };
    var pd = $("[data-paid]", m.el); if (pd) pd.onclick = function () { api("POST", "/admin/orders/" + o.order_id + "/payment", { action: "mark_paid", method: $("#om-paym").value, reference: $("#om-ref").value }).then(after, err); };
    var rc = $("[data-reconcile]", m.el); if (rc) rc.onclick = function () { api("POST", "/admin/orders/" + o.order_id + "/payment", { action: "reconcile" }).then(after, err); };
    var rf = $("[data-refund]", m.el); if (rf) rf.onclick = function () { RA.confirm("Refund " + o.order_id + "?", "The full online payment of " + money(o.total_minor_units, cur) + " will be refunded through the payment provider.", "Refund").then(function (y) { if (y) api("POST", "/admin/orders/" + o.order_id + "/payment", { action: "refund" }).then(after, err); }); };
  }

  /* ---------- MENU ---------- */
  var menuData = null;
  function tabMenu() {
    api("GET", "/admin/menu?restaurant=" + rid).then(function (r) {
      menuData = r; var b = B();
      var unverified = r.items.filter(function (i) { return !i.price_verified; }).length;
      $("#tab-body").innerHTML = (unverified ? '<div class="alert alert--info"><strong>' + unverified + " of " + r.items.length + " prices at " + esc(b.name) + " are sample values</strong> that have not been confirmed. Saving a price marks it as confirmed.</div>" : "") +
        '<div class="admin-bar"><label class="field"><span>Search</span><input type="search" id="m-q" placeholder="Name, Russian name or ID"></label><label class="field"><span>Category</span><select id="m-cat"><option value="">All</option>' + r.categories.map(function (c) { return '<option value="' + c.id + '">' + esc(c.name) + "</option>"; }).join("") + "</select></label>" +
        '<label class="check"><input type="checkbox" id="m-unv"> Unconfirmed prices only</label><button class="button button--small" type="button" id="m-add">Add menu item</button></div>' +
        '<p class="note note--left">Prices are for <strong>' + esc(b.name) + "</strong> in " + b.currency_code + ". Other branches keep their own prices.</p>" +
        '<div class="table-wrap"><table class="orders-table menu-table"><thead><tr><th>ID</th><th>Dish</th><th>Price (' + b.currency_symbol + ')</th><th>Availability</th><th>Preparation</th><th>Pre-order</th><th></th></tr></thead><tbody id="m-rows"></tbody></table></div>';
      $("#m-q").oninput = renderMenu; $("#m-cat").onchange = renderMenu; $("#m-unv").onchange = renderMenu; $("#m-add").onclick = addItem;
      $("#m-rows").onclick = menuClick; renderMenu();
    }).catch(function (e) { $("#tab-body").innerHTML = '<div class="alert alert--error">' + esc(e.message) + "</div>"; });
  }
  function renderMenu() {
    var q = $("#m-q").value.toLowerCase(), c = $("#m-cat").value, u = $("#m-unv").checked;
    var list = menuData.items.filter(function (i) { return (!c || i.category === c) && (!u || !i.price_verified) && (!q || (i.menu_id + " " + i.dish_name + " " + i.russian_name).toLowerCase().indexOf(q) >= 0); }).slice(0, 150);
    $("#m-rows").innerHTML = list.map(function (i) {
      return '<tr data-id="' + i.menu_id + '"' + (i.active ? "" : ' class="is-inactive"') + "><td>" + i.menu_id + "</td><td><strong>" + esc(i.dish_name) + '</strong><small lang="ru">' + esc(i.russian_name) + "</small>" + (i.active ? "" : "<small><b>Deactivated</b></small>") + "</td>" +
        '<td><input class="mini" type="number" min="0" step="0.01" value="' + (i.price_minor_units / 100).toFixed(2) + '" data-f="price" aria-label="Price of ' + esc(i.dish_name) + '">' + (i.price_verified ? "" : '<small class="tag-demo">sample</small>') + "</td>" +
        '<td><select class="mini" data-f="availability"><option value="available"' + (i.availability === "available" ? " selected" : "") + '>Available</option><option value="unavailable"' + (i.availability !== "available" ? " selected" : "") + ">Unavailable</option></select></td>" +
        '<td><select class="mini" data-f="prep">' + PREP.map(function (p) { return "<option" + (p === i.preparation_time ? " selected" : "") + ">" + p + "</option>"; }).join("") + "</select></td>" +
        '<td><input type="checkbox" data-f="pre"' + (i.pre_order_enabled ? " checked" : "") + ' aria-label="Pre-order enabled"></td>' +
        '<td class="nowrap"><button class="button button--small" type="button" data-save>Save</button> <button class="button button--small button--ghost" type="button" data-edit>Details</button></td></tr>';
    }).join("") + (list.length === 150 ? '<tr><td colspan="7"><small>Showing the first 150 matches. Narrow the search to see more.</small></td></tr>' : "");
  }
  function menuClick(e) {
    var tr = e.target.closest("tr[data-id]"); if (!tr) return;
    var id = tr.dataset.id, item = menuData.items.filter(function (i) { return i.menu_id === id; })[0];
    if (e.target.closest("[data-save]")) {
      var price = toMinor($("[data-f=price]", tr).value); if (price == null || price < 0) return flash("Enter a valid price.", 1);
      api("PUT", "/admin/regional/" + rid + "/" + id, { price_minor_units: price, availability: $("[data-f=availability]", tr).value, preparation_time: $("[data-f=prep]", tr).value, pre_order_enabled: $("[data-f=pre]", tr).checked })
        .then(function () { item.price_minor_units = price; item.price_verified = true; item.availability = $("[data-f=availability]", tr).value; flash(id + " saved for " + B().name + "."); renderMenu(); }, function (er) { flash(er.message, 1); });
    }
    if (e.target.closest("[data-edit]")) editItem(item);
  }
  function editItem(i) {
    var ing = i.ingredients || {};
    var m = modal('<p class="eyebrow">' + i.menu_id + ' · global details (shared by all branches)</p><h2 class="detail__title" id="admin-modal-title">' + esc(i.dish_name) + "</h2>" +
      '<form id="ed" class="admin-form"><div class="grid-2"><label class="field"><span>English name</span><input name="dish_name" value="' + esc(i.dish_name) + '" required></label><label class="field"><span>Russian name</span><input name="russian_name" lang="ru" value="' + esc(i.russian_name) + '" required></label></div>' +
      '<label class="field"><span>Description</span><textarea name="description" rows="2">' + esc(i.description) + "</textarea></label>" +
      '<div class="grid-2"><label class="field"><span>Food type</span><select name="food_type"><option value="vegetarian"' + (i.food_type === "vegetarian" ? " selected" : "") + '>Vegetarian</option><option value="non_vegetarian"' + (i.food_type !== "vegetarian" ? " selected" : "") + ">Non-vegetarian</option></select></label>" +
      '<label class="field"><span>Spice level (actual heat of the dish)</span><select name="spice_level">' + RA.SPICE.map(function (s) { return '<option value="' + s.id + '"' + (s.id === i.spice_level ? " selected" : "") + ">" + s.label + (s.score != null ? " (" + s.score + ")" : "") + "</option>"; }).join("") + "</select></label></div>" +
      ["primary", "secondary", "spices", "sauces", "garnish"].map(function (k) { return '<label class="field"><span>Ingredients – ' + k + ' (comma separated)</span><input name="ing_' + k + '" value="' + esc((ing[k] || []).join(", ")) + '"></label>'; }).join("") +
      '<fieldset class="fgroup"><legend>Allergens</legend><div class="checks-3">' + Object.keys(RA.ALLERGENS).map(function (a) { return '<label class="check"><input type="checkbox" name="al" value="' + a + '"' + (i.allergens.indexOf(a) >= 0 ? " checked" : "") + "> " + RA.ALLERGENS[a] + "</label>"; }).join("") + "</div></fieldset>" +
      '<label class="field"><span>Dietary information (comma separated)</span><input name="dietary" value="' + esc((i.dietary_information || []).join(", ")) + '"></label>' +
      '<div class="grid-2"><label class="check"><input type="checkbox" name="featured"' + (i.featured ? " checked" : "") + '> Featured dish</label><label class="check"><input type="checkbox" name="active"' + (i.active ? " checked" : "") + "> Active on the menu (untick to deactivate; the Menu ID is never reused)</label></div>" +
      '<div class="img-edit"><img src="' + i.image_url + '" alt="" width="160"><label class="field"><span>Replace photograph (JPG/PNG/WebP, max 4 MB)</span><input type="file" name="photo" accept="image/jpeg,image/png,image/webp"></label></div>' +
      '<p class="form__error" id="ed-err"></p><div class="panel__actions"><span></span><button class="button" type="submit">Save details</button></div></form>');
    $("#ed", m.el).onsubmit = function (e) {
      e.preventDefault(); var f = e.target.elements, list = function (s) { return s.split(",").map(function (x) { return x.trim(); }).filter(Boolean); };
      var body = { dish_name: f.dish_name.value, russian_name: f.russian_name.value, description: f.description.value, food_type: f.food_type.value, spice_level: f.spice_level.value,
        ingredients: { primary: list(f.ing_primary.value), secondary: list(f.ing_secondary.value), spices: list(f.ing_spices.value), sauces: list(f.ing_sauces.value), garnish: list(f.ing_garnish.value) },
        allergens: RA.$$('input[name="al"]:checked', m.el).map(function (x) { return x.value; }), dietary_information: list(f.dietary.value), featured: f.featured.checked, active: f.active.checked };
      var file = f.photo.files[0];
      api("PUT", "/admin/menu/" + i.menu_id, body).then(function () {
        if (!file) return;
        return new Promise(function (res, rej) { var rd = new FileReader(); rd.onload = function () { api("POST", "/admin/menu/" + i.menu_id + "/image", { data_base64: String(rd.result).split(",")[1] }).then(res, rej); }; rd.readAsDataURL(file); });
      }).then(function () { m.close(); flash(i.menu_id + " updated."); tabMenu(); }, function (er) { $("#ed-err").textContent = er.message; });
    };
  }
  function addItem() {
    var cats = menuData.categories;
    var m = modal('<h2 class="detail__title" id="admin-modal-title">Add a menu item</h2><p class="section-lead">A permanent Menu ID is assigned automatically. The item starts as unavailable with price 0 in every branch until you set it up.</p><form id="ad" class="admin-form">' +
      '<div class="grid-2"><label class="field"><span>Category</span><select name="category">' + cats.map(function (c) { return '<option value="' + c.id + '">' + esc(c.name) + "</option>"; }).join("") + '</select></label><label class="field"><span>Subcategory</span><select name="subcategory"></select></label></div>' +
      '<div class="grid-2"><label class="field"><span>English name</span><input name="dish_name" required></label><label class="field"><span>Russian name</span><input name="russian_name" lang="ru" required></label></div>' +
      '<label class="field"><span>Description</span><textarea name="description" rows="2"></textarea></label><label class="field"><span>Food type</span><select name="food_type"><option value="vegetarian">Vegetarian</option><option value="non_vegetarian">Non-vegetarian</option></select></label>' +
      '<p class="form__error" id="ad-err"></p><div class="panel__actions"><span></span><button class="button" type="submit">Create item</button></div></form>');
    var f = $("#ad", m.el).elements;
    function subs() { var c = cats.filter(function (x) { return x.id === f.category.value; })[0]; f.subcategory.innerHTML = c.subcategories.map(function (s) { return '<option value="' + s.id + '">' + esc(s.name) + "</option>"; }).join(""); }
    f.category.onchange = subs; subs();
    $("#ad", m.el).onsubmit = function (e) { e.preventDefault(); api("POST", "/admin/menu", { category: f.category.value, subcategory: f.subcategory.value, dish_name: f.dish_name.value, russian_name: f.russian_name.value, description: f.description.value, food_type: f.food_type.value })
      .then(function (r) { m.close(); flash("Created " + r.menu_id + ". " + r.note); tabMenu(); }, function (er) { $("#ad-err").textContent = er.message; }); };
  }

  /* ---------- BEVERAGES ---------- */
  function tabBeverages() {
    api("GET", "/admin/menu?restaurant=" + rid).then(function (r) {
      menuData = r; var b = B();
      $("#tab-body").innerHTML = '<h2 class="contact__sub">Add-ons</h2><p class="note note--left">Add-on names and availability apply to all branches. Prices are set per beverage and branch below.</p><div class="table-wrap"><table class="orders-table"><thead><tr><th>ID</th><th>Name</th><th>Description</th><th>Allergens</th><th>Available</th></tr></thead><tbody>' +
        r.addons.map(function (a) { return "<tr><td>" + a.addon_id + "</td><td>" + esc(a.name) + "</td><td>" + esc(a.description) + "</td><td>" + (a.allergens.map(function (x) { return RA.ALLERGENS[x]; }).join(", ") || "–") + '</td><td><input type="checkbox" data-addon="' + a.addon_id + '"' + (a.available ? " checked" : "") + ' aria-label="' + esc(a.name) + ' available"></td></tr>'; }).join("") + "</tbody></table></div>" +
        '<h2 class="contact__sub">Beverage customization</h2><div class="admin-bar"><label class="field"><span>Search</span><input type="search" id="bv-q" placeholder="Beverage name or ID"></label></div><div class="table-wrap"><table class="orders-table"><thead><tr><th>ID</th><th>Beverage</th><th>Options</th><th>Add-ons</th><th></th></tr></thead><tbody id="bv-rows"></tbody></table></div>';
      RA.$$("[data-addon]").forEach(function (c) { c.onchange = function () { api("PUT", "/admin/addons/" + c.dataset.addon, { available: c.checked }).then(function () { flash("Add-on updated."); }, function (e) { flash(e.message, 1); }); }; });
      function rows() {
        var q = $("#bv-q").value.toLowerCase();
        $("#bv-rows").innerHTML = r.items.filter(function (i) { return i.beverage && (!q || (i.menu_id + i.dish_name).toLowerCase().indexOf(q) >= 0); }).map(function (i) {
          var bv = i.beverage;
          return "<tr><td>" + i.menu_id + "</td><td><strong>" + esc(i.dish_name) + "</strong>" + (bv.customization_enabled ? "" : "<small>Customization off</small>") + "</td><td><small>" + bv.serving_temperature_options.join(", ") + " · " + bv.serving_size_options.join("/") + " ml · " + (bv.milk_options.length ? "milk choice" : "no milk") + "</small></td><td><small>" +
            (bv.available_addons.map(function (a) { return (r.addons.filter(function (x) { return x.addon_id === a; })[0] || {}).name + " " + RA.moneyShort((i.addon_prices || {})[a] || 0, b.currency_code); }).join(", ") || "–") + '</small></td><td><button class="button button--small button--ghost" type="button" data-bv="' + i.menu_id + '">Edit</button></td></tr>';
        }).join("");
      }
      $("#bv-q").oninput = rows; rows();
      $("#bv-rows").onclick = function (e) { var bt = e.target.closest("[data-bv]"); if (bt) editBev(r.items.filter(function (i) { return i.menu_id === bt.dataset.bv; })[0], r.addons); };
    }).catch(function (e) { $("#tab-body").innerHTML = '<div class="alert alert--error">' + esc(e.message) + "</div>"; });
  }
  function editBev(i, addons) {
    var b = i.beverage, cur = B().currency_code, sym = B().currency_symbol;
    var box = function (name, all, sel, fmt) { return '<div class="checks-3">' + all.map(function (v) { return '<label class="check"><input type="checkbox" name="' + name + '" value="' + v + '"' + (sel.indexOf(v) >= 0 ? " checked" : "") + "> " + (fmt ? fmt(v) : v) + "</label>"; }).join("") + "</div>"; };
    var sizes = [150, 200, 250, 300, 350, 500], milks = ["Full Cream Milk", "Skimmed Milk", "Almond Milk", "Oat Milk", "Soy Milk"];
    var m = modal('<p class="eyebrow">' + i.menu_id + '</p><h2 class="detail__title" id="admin-modal-title">' + esc(i.dish_name) + '</h2><form id="bf" class="admin-form">' +
      '<label class="check"><input type="checkbox" name="enabled"' + (b.customization_enabled ? " checked" : "") + "> Customization enabled</label>" +
      '<fieldset class="fgroup"><legend>Serving temperatures (only compatible ones)</legend>' + box("t", ["Hot", "Warm", "Cold", "Iced"], b.serving_temperature_options) + "</fieldset>" +
      '<fieldset class="fgroup"><legend>Serving sizes and upgrade price at ' + esc(B().name) + " (" + sym + ")</legend><div class=\"checks-3\">" + sizes.map(function (s) { return '<label class="check"><input type="checkbox" name="s" value="' + s + '"' + (b.serving_size_options.indexOf(s) >= 0 ? " checked" : "") + "> " + s + ' ml <input class="mini" type="number" min="0" step="0.01" data-sz="' + s + '" value="' + (((i.size_price_adjustments || {})[s] || 0) / 100).toFixed(2) + '" aria-label="' + s + ' ml upgrade price"></label>'; }).join("") + "</div>" +
      '<label class="field field--inline"><span>Default size</span><select name="def">' + sizes.map(function (s) { return "<option" + (s === b.default_serving_size ? " selected" : "") + ">" + s + "</option>"; }).join("") + "</select></label></fieldset>" +
      '<fieldset class="fgroup"><legend>Sugar levels</legend>' + box("su", ["No Sugar", "Less Sugar", "Regular Sugar", "Extra Sugar", "Not Customizable"], b.sugar_level_options) + "</fieldset>" +
      '<fieldset class="fgroup"><legend>Ice levels (hidden automatically for hot and warm drinks)</legend>' + box("ic", ["No Ice", "Less Ice", "Regular Ice", "Extra Ice"], b.ice_level_options) + "</fieldset>" +
      '<fieldset class="fgroup"><legend>Milk options (leave empty for drinks without milk) and extra charge (' + sym + ")</legend><div class=\"checks-3\">" + milks.map(function (x) { return '<label class="check"><input type="checkbox" name="mk" value="' + x + '"' + (b.milk_options.indexOf(x) >= 0 ? " checked" : "") + "> " + x + ' <input class="mini" type="number" min="0" step="0.01" data-mk="' + x + '" value="' + (((i.milk_price_adjustments || {})[x] || 0) / 100).toFixed(2) + '" aria-label="' + x + ' charge"></label>'; }).join("") + "</div></fieldset>" +
      '<fieldset class="fgroup"><legend>Compatible add-ons and price at ' + esc(B().name) + " (" + sym + ")</legend><div class=\"checks-3\">" + addons.map(function (a) { return '<label class="check"><input type="checkbox" name="ad" value="' + a.addon_id + '"' + (b.available_addons.indexOf(a.addon_id) >= 0 ? " checked" : "") + "> " + esc(a.name) + ' <input class="mini" type="number" min="0" step="0.01" data-ad="' + a.addon_id + '" value="' + (((i.addon_prices || {})[a.addon_id] || 0) / 100).toFixed(2) + '" aria-label="' + esc(a.name) + ' price"></label>'; }).join("") + "</div></fieldset>" +
      '<p class="form__error" id="bf-err"></p><div class="panel__actions"><span></span><button class="button" type="submit">Save</button></div></form>');
    $("#bf", m.el).onsubmit = function (e) {
      e.preventDefault(); var f = e.target, vals = function (n) { return RA.$$('input[name="' + n + '"]:checked', f).map(function (x) { return x.value; }); };
      var mapOf = function (attr, keys) { var o = {}; keys.forEach(function (k) { var v = toMinor(RA.$("[" + attr + '="' + k + '"]', f).value); o[k] = v == null ? 0 : v; }); return o; };
      var sz = vals("s").map(Number), ad = vals("ad"), mk = vals("mk");
      api("PUT", "/admin/beverages/" + i.menu_id, { customization_enabled: f.elements.enabled.checked, serving_temperature_options: vals("t"), serving_size_options: sz, default_serving_size: Number(f.elements.def.value),
        sugar_level_options: vals("su"), ice_level_options: vals("ic"), milk_options: mk, available_addons: ad, beverage_availability: "available" })
        .then(function () { return api("PUT", "/admin/regional/" + rid + "/" + i.menu_id, { size_price_adjustments: mapOf("data-sz", sz.map(String)), milk_price_adjustments: mapOf("data-mk", mk), addon_prices: mapOf("data-ad", ad) }); })
        .then(function () { m.close(); flash(i.dish_name + " saved."); tabBeverages(); }, function (er) { $("#bf-err").textContent = er.message; });
    };
  }

  /* ---------- RESTAURANT ---------- */
  function tabRestaurant() {
    var b = B(), pk = b.pickup, pay = b.payment || {}, pop = pay.pay_on_pickup || { enabled: false, methods: [] };
    $("#tab-body").innerHTML = '<form id="rf" class="admin-form panel"><h2>' + RA.FLAG[b.country_code] + " " + esc(b.name) + " <small>" + b.restaurant_id + " · " + b.currency_code + "</small></h2>" +
      '<p class="note note--left">Enter only real, verified details. Customers see these on the Contact page and at checkout.</p>' +
      '<div class="grid-2"><label class="field"><span>Restaurant name</span><input name="name" value="' + esc(b.name) + '"></label><label class="field"><span>City</span><input name="city" value="' + esc(b.city) + '"></label></div>' +
      '<label class="field"><span>Address</span><input name="address" value="' + esc(b.address) + '"></label>' +
      (RA.sampleAddress(b.address) ? '<div class="alert alert--error"><strong>This is a sample address.</strong> Replace the whole line with the real one. Until then customers see a SAMPLE label, and the live (production) site does not take orders for this restaurant.</div>' : "") +
      '<div class="grid-2"><label class="field"><span>Phone</span><input name="phone" value="' + esc(b.phone) + '" placeholder="' + b.calling_code + ' …"></label><label class="field"><span>Email</span><input name="email" type="email" value="' + esc(b.email) + '"></label></div>' +
      '<div class="grid-2"><label class="field"><span>Google Maps embed URL</span><input name="map" value="' + esc(b.map_embed_url) + '" placeholder="https://www.google.com/maps/embed?pb=…"></label><label class="field"><span>Time zone (IANA)</span><input name="tz" value="' + esc(b.timezone) + '"></label></div>' +
      '<div class="grid-2">' + Object.keys(b.social || {}).map(function (k) { return '<label class="field"><span>' + k + ' link</span><input name="soc_' + k + '" value="' + esc(b.social[k]) + '"></label>'; }).join("") + "</div>" +
      '<h3 class="contact__sub">Opening hours</h3><div class="hours-edit">' + [1, 2, 3, 4, 5, 6, 0].map(function (d) { var h = b.operating_hours[String(d)]; return '<div><strong>' + RA.DAYS[d] + '</strong><input type="time" name="o' + d + '" value="' + (h ? h.open : "12:00") + '" aria-label="' + RA.DAYS[d] + ' opens"><input type="time" name="c' + d + '" value="' + (h ? h.close : "22:00") + '" aria-label="' + RA.DAYS[d] + ' closes"><label class="check"><input type="checkbox" name="x' + d + '"' + (h ? "" : " checked") + "> Closed</label></div>"; }).join("") + "</div>" +
      '<div class="grid-2"><label class="field"><span>Holidays (one date per line, YYYY-MM-DD)</span><textarea name="holidays" rows="3">' + (b.holidays || []).map(function (h) { return typeof h === "string" ? h : h.date; }).join("\n") + "</textarea></label>" +
      '<div><label class="field"><span>Temporary closure from</span><input type="date" name="tc_from" value="' + ((b.temporary_closure || {}).from || "") + '"></label><label class="field"><span>to</span><input type="date" name="tc_to" value="' + ((b.temporary_closure || {}).to || "") + '"></label><label class="field"><span>Reason</span><input name="tc_reason" value="' + esc((b.temporary_closure || {}).reason || "") + '"></label></div></div>' +
      '<h3 class="contact__sub">Pickup &amp; capacity</h3><div class="grid-3">' + [["slot_minutes", "Slot length (min)"], ["slot_capacity", "Orders per slot"], ["buffer_minutes", "Kitchen buffer (min)"], ["min_advance_minutes", "Minimum pre-order notice (min)"], ["last_slot_before_close_minutes", "Last slot before closing (min)"], ["max_days_ahead", "Pre-order up to (days)"]]
        .map(function (x) { return '<label class="field"><span>' + x[1] + '</span><input type="number" min="0" name="pk_' + x[0] + '" value="' + pk[x[0]] + '"></label>'; }).join("") + "</div>" +
      '<label class="check"><input type="checkbox" name="imm"' + (pk.immediate_enabled ? " checked" : "") + '> Immediate orders enabled</label><label class="check"><input type="checkbox" name="pre"' + (pk.preorder_enabled ? " checked" : "") + '> Advance pre-orders enabled</label><label class="check"><input type="checkbox" name="active"' + (b.active_status ? " checked" : "") + "> Restaurant accepting orders</label>" +
      (can("payment_config") ? '<h3 class="contact__sub">Payments</h3><label class="check"><input type="checkbox" name="pop"' + (pop.enabled ? " checked" : "") + '> Pay on Pickup</label><label class="field"><span>Methods accepted at pickup (comma separated)</span><input name="pop_m" value="' + esc(pop.methods.join(", ")) + '"></label>' +
        '<label class="check"><input type="checkbox" name="onl"' + ((pay.online || {}).provider ? "" : "") + (b.payment.online.enabled ? " checked" : "") + "> Online payment (" + (b.country_code === "IN" ? "Razorpay, INR" : "YooKassa, RUB") + ")</label><p class=\"note note--left\">Online payment also needs the provider's keys on the server (see README). Status now: " + (b.payment.online.available ? (b.payment.online.demo ? "DEMO provider active" : "active") : "not available") + ".</p>" : "") +
      '<p class="form__error" id="rf-err"></p><div class="panel__actions"><span></span><button class="button" type="submit">Save restaurant</button></div></form>' +
      '<div class="panel"><h2>Pickup slots</h2><p>Override capacity or close individual slots for a date.</p><label class="field field--inline"><span>Date</span><input type="date" id="sl-date" value="' + today() + '"></label><div id="sl-box"></div></div>';
    var f = $("#rf").elements;
    $("#rf").onsubmit = function (e) {
      e.preventDefault(); var hours = {}; [0, 1, 2, 3, 4, 5, 6].forEach(function (d) { hours[d] = f["x" + d].checked ? null : { open: f["o" + d].value, close: f["c" + d].value }; });
      var soc = {}; Object.keys(b.social || {}).forEach(function (k) { soc[k] = f["soc_" + k].value.trim(); });
      var pkn = {}; ["slot_minutes", "slot_capacity", "buffer_minutes", "min_advance_minutes", "last_slot_before_close_minutes", "max_days_ahead"].forEach(function (k) { pkn[k] = Number(f["pk_" + k].value); });
      pkn.immediate_enabled = f.imm.checked; pkn.preorder_enabled = f.pre.checked;
      var body = { name: f.name.value, city: f.city.value, address: f.address.value, phone: f.phone.value.trim(), email: f.email.value.trim(), map_embed_url: f.map.value.trim(), timezone: f.tz.value.trim(), social: soc, operating_hours: hours,
        holidays: f.holidays.value.split(/\s+/).filter(Boolean), temporary_closure: f.tc_from.value ? { from: f.tc_from.value, to: f.tc_to.value || null, reason: f.tc_reason.value } : null, pickup: pkn, active_status: f.active.checked };
      if (can("payment_config")) body.payment_configuration = { pay_on_pickup: { enabled: f.pop.checked, methods: f.pop_m.value.split(",").map(function (x) { return x.trim(); }).filter(Boolean) }, online: { enabled: f.onl.checked } };
      api("PUT", "/admin/restaurants/" + rid, body).then(function (r) { branches = branches.map(function (x) { return x.restaurant_id === rid ? r.restaurant : x; }); flash("Restaurant saved."); tabRestaurant(); }, function (er) { $("#rf-err").textContent = er.message; });
    };
    function slots() {
      api("GET", "/admin/slots?restaurant=" + rid + "&date=" + $("#sl-date").value).then(function (r) {
        $("#sl-box").innerHTML = r.closed ? '<p class="alert alert--info">' + esc(r.reason) + "</p>" : '<div class="slot-admin">' + r.slots.map(function (s) {
          return '<div class="slot-admin__row"><strong>' + s.time + "</strong><span>" + (B().pickup.slot_capacity - s.remaining >= 0 ? "" : "") + "free " + s.remaining + '</span><input class="mini" type="number" min="0" data-cap="' + s.time + '" value="' + (s.remaining + 0) + '" aria-label="Capacity ' + s.time + '" hidden><button class="linklike" type="button" data-slotset="' + s.time + '">Set capacity</button></div>';
        }).join("") + "</div>";
      });
    }
    $("#sl-date").onchange = slots; slots();
    $("#sl-box").onclick = function (e) {
      var bt = e.target.closest("[data-slotset]"); if (!bt) return;
      var m = modal('<h2 class="detail__title" id="admin-modal-title">Slot ' + bt.dataset.slotset + " on " + $("#sl-date").value + '</h2><label class="field"><span>Maximum orders (0 closes the slot)</span><input type="number" min="0" id="cap" value="' + B().pickup.slot_capacity + '"></label><div class="panel__actions"><span></span><button class="button" type="button" id="cap-save">Save</button></div>');
      $("#cap-save", m.el).onclick = function () { api("PUT", "/admin/slots/" + rid, { date: $("#sl-date").value, time: bt.dataset.slotset, maximum_orders: Number($("#cap", m.el).value) }).then(function () { m.close(); flash("Slot updated."); slots(); }, function (er) { flash(er.message, 1); }); };
    };
  }

  /* ---------- TAX ---------- */
  function tabTax() {
    var b = B();
    api("GET", "/admin/tax?restaurant=" + rid).then(function (r) {
      var a = r.active || {};
      $("#tab-body").innerHTML = '<div class="panel"><h2>Active tax configuration · ' + esc(b.name) + "</h2>" + (a.verified ? "" : '<div class="alert alert--error"><strong>Not verified.</strong> These are starting values only. Have an accountant confirm the regime, rates, registration numbers and receipt rules for this restaurant, then save a verified version and have an owner approve it.</div>') +
        '<dl class="kv"><dt>Jurisdiction</dt><dd>' + esc(a.jurisdiction) + "</dd><dt>Regime</dt><dd>" + esc(a.regime) + "</dd><dt>Prices</dt><dd>" + (a.inclusive ? "Tax-inclusive" : "Tax-exclusive") + "</dd><dt>Components</dt><dd>" + (a.components || []).map(function (c) { return esc(c.label) + " " + c.rate_bp / 100 + "%"; }).join(" + ") + "</dd>" +
        (a.jurisdiction === "IN" ? "<dt>Supply</dt><dd>" + esc(a.supply || "intra_state") + " (IGST " + (a.igst_rate_bp || 0) / 100 + "% if inter-state)</dd>" : "") + "<dt>Registration</dt><dd>" + Object.keys(a.registration || {}).map(function (k) { return k + ": " + (a.registration[k] || "<em>not set</em>"); }).join(" · ") + "</dd>" +
        "<dt>Version</dt><dd>v" + a.configuration_version + " · effective from " + a.effective_from + "</dd></dl></div>" +
        '<div class="panel"><h2>Versions</h2><div class="table-wrap"><table class="orders-table"><thead><tr><th>Version</th><th>Status</th><th>Effective</th><th>Components</th><th>By</th><th></th></tr></thead><tbody>' + r.versions.map(function (v) {
          return "<tr><td>v" + v.configuration_version + "</td><td>" + v.status + "</td><td>" + v.effective_from + (v.effective_until ? " → " + v.effective_until : "") + "</td><td>" + (v.config.inclusive ? "incl. " : "excl. ") + v.config.components.map(function (c) { return c.label + " " + c.rate_bp / 100 + "%"; }).join(" + ") + "</td><td><small>" + esc(v.created_by) + (v.approved_by ? " / " + esc(v.approved_by) : "") + "</small></td><td>" +
            (v.status === "draft" && can("tax_approve") ? '<button class="button button--small" type="button" data-appr="' + v.configuration_version + '">Approve</button> <button class="button button--small button--ghost" type="button" data-rej="' + v.configuration_version + '">Reject</button>' : "") + "</td></tr>";
        }).join("") + "</tbody></table></div></div>" +
        '<form class="panel admin-form" id="tf"><h2>Propose a new version</h2><p class="note note--left">A manager can propose; only an owner can approve. Past orders keep the tax snapshot they were placed with.</p>' +
        '<div class="grid-2"><label class="field"><span>Regime / description</span><input name="regime" value="' + esc(a.regime || "") + '"></label><label class="field"><span>Effective from</span><input type="date" name="eff" required></label></div>' +
        '<label class="check"><input type="checkbox" name="incl"' + (a.inclusive ? " checked" : "") + "> Menu prices include tax</label>" +
        '<div id="comps">' + (a.components || []).map(compRow).join("") + '</div><button class="linklike" type="button" id="add-comp">+ Add component</button>' +
        (b.country_code === "IN" ? '<div class="grid-2"><label class="field"><span>Supply</span><select name="supply"><option value="intra_state">Intra-state (CGST + SGST)</option><option value="inter_state"' + (a.supply === "inter_state" ? " selected" : "") + '>Inter-state (IGST)</option></select></label><label class="field"><span>IGST rate %</span><input name="igst" type="number" step="0.01" value="' + (a.igst_rate_bp || 0) / 100 + '"></label></div><label class="field"><span>GSTIN</span><input name="reg_GSTIN" value="' + esc((a.registration || {}).GSTIN || "") + '"></label>'
          : '<div class="grid-2"><label class="field"><span>INN</span><input name="reg_INN" value="' + esc((a.registration || {}).INN || "") + '"></label><label class="field"><span>KPP</span><input name="reg_KPP" value="' + esc((a.registration || {}).KPP || "") + '"></label></div>') +
        '<label class="field"><span>Receipt / invoice note shown to customers</span><input name="note" value="' + esc(a.receipt_note || "") + '"></label><label class="check"><input type="checkbox" name="verified"> Verified with an accountant</label>' +
        '<p class="form__error" id="tf-err"></p><div class="panel__actions"><span></span><button class="button" type="submit">Save as draft</button></div></form>';
      function compRow(c) { return '<div class="grid-3 comp"><label class="field"><span>Tax type</span><input data-c="type" value="' + esc(c ? c.tax_type : "") + '"></label><label class="field"><span>Label</span><input data-c="label" value="' + esc(c ? c.label : "") + '"></label><label class="field"><span>Rate %</span><input data-c="rate" type="number" step="0.01" min="0" max="50" value="' + (c ? c.rate_bp / 100 : "") + '"></label></div>'; }
      $("#add-comp").onclick = function () { $("#comps").insertAdjacentHTML("beforeend", compRow()); };
      RA.$$("[data-appr],[data-rej]").forEach(function (bt) { bt.onclick = function () { var v = bt.dataset.appr || bt.dataset.rej; api("POST", "/admin/tax/" + rid + "/" + v + "/" + (bt.dataset.appr ? "approve" : "reject")).then(function () { flash("Tax version v" + v + " " + (bt.dataset.appr ? "approved" : "rejected") + "."); tabTax(); }, function (e) { flash(e.message, 1); }); }; });
      $("#tf").onsubmit = function (e) {
        e.preventDefault(); var f = e.target.elements, reg = {};
        RA.$$('[name^="reg_"]', e.target).forEach(function (x) { reg[x.name.slice(4)] = x.value.trim(); });
        var comps = RA.$$(".comp", e.target).map(function (row) { return { tax_type: RA.$('[data-c="type"]', row).value.trim(), label: RA.$('[data-c="label"]', row).value.trim(), rate_bp: Math.round(Number(RA.$('[data-c="rate"]', row).value) * 100) }; }).filter(function (c) { return c.tax_type; });
        var cfg = { regime: f.regime.value, inclusive: f.incl.checked, components: comps, effective_from: f.eff.value, registration: reg, receipt_note: f.note.value, verified: f.verified.checked };
        if (f.supply) { cfg.supply = f.supply.value; cfg.igst_rate_bp = Math.round(Number(f.igst.value) * 100); }
        api("POST", "/admin/tax/" + rid, { config: cfg }).then(function (r2) { flash("Draft v" + r2.configuration_version + " saved. " + r2.note); tabTax(); }, function (er) { $("#tf-err").textContent = er.message; });
      };
    }).catch(function (e) { $("#tab-body").innerHTML = '<div class="alert alert--error">' + esc(e.message) + "</div>"; });
  }

  /* ---------- REPORTS ---------- */
  function tabReports() {
    var t = today(), from = new Date(Date.parse(t) - 29 * 864e5).toISOString().slice(0, 10);
    $("#tab-body").innerHTML = '<div class="admin-bar"><label class="field"><span>From (pickup date)</span><input type="date" id="r-from" value="' + from + '"></label><label class="field"><span>To</span><input type="date" id="r-to" value="' + t + '"></label><button class="button button--small" type="button" id="r-go">Show</button></div><div id="r-out"></div>';
    function run() {
      api("GET", "/admin/reports?from=" + $("#r-from").value + "&to=" + $("#r-to").value).then(function (r) {
        $("#r-out").innerHTML = '<p class="note note--left">Revenue is reported separately for each currency. RUB and INR are never added together.</p><div class="stats">' + r.by_currency.map(function (c) {
          return '<div class="stat"><b>' + money(c.paid_revenue_minor_units, c.currency_code) + "</b><span>Paid revenue, " + c.currency_code + " · " + c.orders + " orders · booked " + money(c.booked_value_minor_units, c.currency_code) + "</span></div>"; }).join("") + "</div>" +
          r.by_restaurant.map(function (x) {
            var mm = function (v) { return money(v, x.currency_code); };
            var top = function (list) { return list.length ? "<ol class=\"top\">" + list.map(function (d) { return "<li>" + esc(d.dish_name) + " <small>" + d.menu_id + " · " + d.quantity + " sold · " + mm(d.revenue_minor_units) + "</small></li>"; }).join("") + "</ol>" : "<p>No sales yet.</p>"; };
            return '<div class="panel"><h2>' + esc(x.name) + " <small>" + x.currency_code + '</small></h2><div class="stats">' + [["Orders", x.orders], ["Immediate", x.immediate], ["Pre-orders", x.preorders], ["Completed", x.completed], ["Cancelled/rejected", x.cancelled],
              ["Booked value", mm(x.booked_value_minor_units)], ["Paid revenue", mm(x.paid_revenue_minor_units)], ["Tax in paid orders", mm(x.tax_collected_minor_units)]].map(function (s) { return '<div class="stat"><b>' + s[1] + "</b><span>" + s[0] + "</span></div>"; }).join("") + "</div>" +
              '<div class="grid-3"><div><h3 class="contact__sub">By payment method</h3><ul>' + x.by_payment_method.map(function (p) { return "<li>" + (p.key === "online" ? "Online" : "Pay on pickup") + ": " + p.orders + " · " + mm(p.total_minor_units) + "</li>"; }).join("") + "</ul></div>" +
              '<div><h3 class="contact__sub">Best-selling dishes</h3>' + top(x.best_dishes) + '</div><div><h3 class="contact__sub">Best-selling beverages</h3>' + top(x.best_beverages) + "</div></div>" +
              '<h3 class="contact__sub">Daily orders</h3><div class="table-wrap"><table class="orders-table"><thead><tr><th>Date</th><th>Orders</th><th>Value</th></tr></thead><tbody>' + x.by_day.map(function (d) { return "<tr><td>" + d.key + "</td><td>" + d.orders + "</td><td>" + mm(d.total_minor_units) + "</td></tr>"; }).join("") + "</tbody></table></div></div>";
          }).join("");
      }).catch(function (e) { $("#r-out").innerHTML = '<div class="alert alert--error">' + esc(e.message) + "</div>"; });
    }
    $("#r-go").onclick = run; run();
  }

  /* ---------- USERS & AUDIT ---------- */
  function tabUsers() {
    api("GET", "/admin/users").then(function (r) {
      $("#tab-body").innerHTML = '<div class="table-wrap"><table class="orders-table"><thead><tr><th>Username</th><th>Role</th><th>Restaurants</th><th>Status</th><th></th></tr></thead><tbody>' + r.users.map(function (u) {
        return "<tr><td>" + esc(u.username) + "</td><td>" + u.role + "</td><td>" + (u.restaurant_scope ? esc(JSON.parse(u.restaurant_scope).join(", ")) : "All") + "</td><td>" + (u.active ? "Active" : "Deactivated") + "</td><td>" + (u.active && u.username !== me.username ? '<button class="button button--small button--danger" type="button" data-deact="' + esc(u.username) + '">Deactivate</button>' : "") + "</td></tr>"; }).join("") + "</tbody></table></div>" +
        '<form class="panel admin-form" id="uf"><h2>Add or update a staff account</h2><div class="grid-3"><label class="field"><span>Username</span><input name="u" required></label><label class="field"><span>Password (10+ characters)</span><input name="p" type="password" autocomplete="new-password" required></label><label class="field"><span>Role</span><select name="r"><option value="staff">Staff – orders &amp; payments</option><option value="manager">Manager – menu, branch, reports</option><option value="owner">Owner – everything</option></select></label></div>' +
        '<fieldset class="fgroup"><legend>Restaurants (none ticked = all)</legend>' + branches.map(function (b) { return '<label class="check"><input type="checkbox" name="sc" value="' + b.restaurant_id + '"> ' + esc(b.name) + "</label>"; }).join("") + '</fieldset><p class="form__error" id="uf-err"></p><div class="panel__actions"><span></span><button class="button" type="submit">Save account</button></div></form>';
      RA.$$("[data-deact]").forEach(function (b) { b.onclick = function () { api("DELETE", "/admin/users/" + encodeURIComponent(b.dataset.deact)).then(tabUsers, function (e) { flash(e.message, 1); }); }; });
      $("#uf").onsubmit = function (e) { e.preventDefault(); var f = e.target.elements; api("POST", "/admin/users", { username: f.u.value, password: f.p.value, role: f.r.value, restaurant_scope: RA.$$('input[name="sc"]:checked', e.target).map(function (x) { return x.value; }) }).then(function () { flash("Account saved."); tabUsers(); }, function (er) { $("#uf-err").textContent = er.message; }); };
    });
  }
  function tabAudit() {
    api("GET", "/admin/audit").then(function (r) {
      $("#tab-body").innerHTML = '<div class="table-wrap"><table class="orders-table"><thead><tr><th>When</th><th>Who</th><th>Action</th><th>Entity</th><th>Details</th></tr></thead><tbody>' + r.entries.map(function (a) {
        return "<tr><td><small>" + new Date(a.at).toLocaleString("en-GB") + "</small></td><td>" + esc(a.actor) + "</td><td>" + esc(a.action) + "</td><td>" + esc(a.entity || "") + "<small>" + esc(a.entity_id || "") + '</small></td><td><small class="audit-d">' + esc((a.details || "").slice(0, 160)) + "</small></td></tr>"; }).join("") + "</tbody></table></div>";
    });
  }

  if (token) start();
})();
