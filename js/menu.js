/* Menu page: categories, subcategory filtering, search, filters and sorting */
RA.ready.then(function () {
  var M = RA.menu || RA.globalMenu, PAGE = 36;
  var cur = RA.branch ? RA.branch.currency_code : null;
  RA.$$("[data-cur-sym]").forEach(function (el) { el.textContent = RA.branch ? RA.branch.currency_symbol : "—"; });
  $ = RA.$;
  $("#b-addons").innerHTML = (M.addons || window.RESTO_SEED.addons).map(function (a) { return '<label class="check"><input type="checkbox" name="b-addon" value="' + a.addon_id + '"> ' + RA.esc(a.name) + "</label>"; }).join("");
  var state = { cat: "", sub: "", shown: PAGE }, $;

  // ---- build controls ----
  $("#cat-tabs").innerHTML = '<button class="cat-tab cat-tab--all" role="tab" data-cat="">All dishes</button>' + M.categories.map(function (c) {
    return '<button class="cat-tab" role="tab" data-cat="' + c.id + '"><img src="' + c.image + '" alt="">' + RA.esc(c.name) + "</button>";
  }).join("");
  $("#f-spice").innerHTML = RA.SPICE.map(function (s) { return '<label class="check"><input type="checkbox" name="spice" value="' + s.id + '"> ' + s.label + "</label>"; }).join("");
  $("#f-allergens").innerHTML = Object.keys(RA.ALLERGENS).map(function (a) { return '<label class="check"><input type="checkbox" name="allergen" value="' + a + '"> ' + RA.ALLERGENS[a] + "</label>"; }).join("");
  $("#menu-allergen-note").textContent = RA.allergenNote;

  function values(name) { return RA.$$('input[name="' + name + '"]:checked').map(function (x) { return x.value; }); }
  function norm(s) { return String(s || "").toLowerCase(); }

  function bevActive() { return state.cat === "beverages" && (values("b-temp").length || $("#b-size").value || $("#b-sugar").value || $("#b-milk").value || $("#b-ice").checked || values("b-addon").length); }
  function filtered() {
    var q = norm($("#f-q").value).trim(), ft = (RA.$('input[name="ftype"]:checked') || {}).value || "", sp = values("spice"), al = values("allergen");
    var pmin = parseFloat($("#f-pmin").value), pmax = parseFloat($("#f-pmax").value), prep = +$("#f-prep").value || 0, avail = $("#f-avail").checked;
    var words = q ? q.split(/\s+/) : [];
    return M.items.filter(function (i) {
      if (state.cat && i.category !== state.cat) return false;
      if (state.sub && i.subcategory !== state.sub) return false;
      if (ft && i.food_type !== ft) return false;
      if (sp.length && sp.indexOf(i.spice_level) < 0) return false;
      if (!isNaN(pmin) && i.price_minor_units != null && i.price_minor_units < pmin * 100) return false;
      if (!isNaN(pmax) && i.price_minor_units != null && i.price_minor_units > pmax * 100) return false;
      if (bevActive()) {
        var b = i.beverage;
        if (!b) return false;
        var bt = values("b-temp"), bs = $("#b-size").value, bsu = $("#b-sugar").value, bm = $("#b-milk").value, bi = $("#b-ice").checked, ba = values("b-addon");
        if (bt.length && !bt.some(function (t) { return b.serving_temperature_options.indexOf(t) >= 0; })) return false;
        if (bs && b.serving_size_options.indexOf(Number(bs)) < 0) return false;
        if (bsu === "custom" && b.sugar_level_options.length < 2) return false;
        if (bsu === "No Sugar" && b.sugar_level_options.indexOf("No Sugar") < 0) return false;
        if (bm === "any" && !b.milk_options.length) return false;
        if (bm === "none" && b.milk_options.length) return false;
        if (bm && bm !== "any" && bm !== "none" && b.milk_options.indexOf(bm) < 0) return false;
        if (bi && !(b.ice_level_options.length && b.serving_temperature_options.some(function (t) { return t === "Cold" || t === "Iced"; }))) return false;
        if (ba.length && !ba.every(function (a) { return b.available_addons.indexOf(a) >= 0; })) return false;
      }
      if (al.length && i.allergens.some(function (a) { return al.indexOf(a) >= 0; })) return false;
      if (prep && RA.prepMinutes(i.preparation_time) > prep) return false;
      if (avail && i.availability !== "available") return false;
      if (words.length) {
        var hay = norm([i.dish_name, i.subtitle, i.russian_name, i.menu_id, RA.category(i.category).name, RA.subName(i.category, i.subcategory),
          [].concat(i.ingredients.primary, i.ingredients.secondary, i.ingredients.spices, i.ingredients.sauces, i.ingredients.garnish).join(" ")].join(" "));
        if (!words.every(function (w) { return hay.indexOf(w) >= 0; })) return false;
      }
      return true;
    });
  }
  function sorted(list) {
    var s = $("#f-sort").value, c = list.slice();
    var order = {}; M.items.forEach(function (i, n) { order[i.menu_id] = n; });
    if (s === "price-asc") c.sort(function (a, b) { return (a.price_minor_units || 0) - (b.price_minor_units || 0) || order[a.menu_id] - order[b.menu_id]; });
    else if (s === "price-desc") c.sort(function (a, b) { return (b.price_minor_units || 0) - (a.price_minor_units || 0) || order[a.menu_id] - order[b.menu_id]; });
    else if (s === "alpha") c.sort(function (a, b) { return a.dish_name.localeCompare(b.dish_name); });
    else if (s === "prep") c.sort(function (a, b) { return RA.prepMinutes(a.preparation_time) - RA.prepMinutes(b.preparation_time) || order[a.menu_id] - order[b.menu_id]; });
    else c.sort(function (a, b) { return (b.featured - a.featured) || order[a.menu_id] - order[b.menu_id]; });
    return c;
  }

  function renderSubcats() {
    var box = $("#subcats");
    if (!state.cat) { box.innerHTML = ""; return; }
    var c = RA.category(state.cat);
    box.innerHTML = '<button class="chip" type="button" data-sub="" aria-pressed="' + !state.sub + '">All ' + RA.esc(c.name) + "</button>" + c.subcategories.map(function (s) {
      var n = M.items.filter(function (i) { return i.category === c.id && i.subcategory === s.id; }).length;
      return '<button class="chip" type="button" data-sub="' + s.id + '" aria-pressed="' + (state.sub === s.id) + '">' + RA.esc(s.name) + " <small>" + n + "</small></button>";
    }).join("");
  }

  function render() {
    $("#bev-filters").hidden = state.cat !== "beverages";
    RA.$$(".cat-tab").forEach(function (t) { t.setAttribute("aria-selected", String(t.dataset.cat === state.cat)); });
    renderSubcats();
    var list = sorted(filtered()), out = "", shownList = list.slice(0, state.shown);
    $("#r-count").textContent = list.length + (list.length === 1 ? " dish" : " dishes") + (state.cat ? " in " + RA.category(state.cat).name : "") + (state.sub ? " · " + RA.subName(state.cat, state.sub) : "");
    var grouped = $("#f-sort").value === "featured" && !$("#f-q").value.trim();
    if (!list.length) {
      var emptySub = state.sub && !M.items.some(function (i) { return i.subcategory === state.sub; }) && RA.category(state.cat).subcategories.filter(function (s) { return s.id === state.sub; })[0];
      out = '<div class="no-results"><p><strong>' + (emptySub ? "This section is being prepared." : "No dishes match these filters.") + "</strong></p><p>" +
        (emptySub ? "Dishes for " + RA.esc(emptySub.name) + " will appear here once they are added to the menu." : "Try removing a filter or searching for something else.") + "</p></div>";
    } else if (grouped) {
      M.categories.forEach(function (c) {
        var inCat = shownList.filter(function (i) { return i.category === c.id; });
        if (!inCat.length) return;
        out += '<section class="menu-section" id="sec-' + c.id + '" aria-labelledby="h-' + c.id + '"><div class="menu-section__head" style="background-image:linear-gradient(90deg,rgba(36,24,20,.88),rgba(36,24,20,.35)),url(' + c.image + ')"><h2 id="h-' + c.id + '">' + RA.esc(c.name) + "</h2><p>" +
          list.filter(function (i) { return i.category === c.id; }).length + " dishes</p></div>";
        c.subcategories.forEach(function (s) {
          var inSub = inCat.filter(function (i) { return i.subcategory === s.id; });
          if (!inSub.length) return;
          out += '<h3 class="subhead">' + RA.esc(s.name) + '</h3><ul class="dish-grid">' + inSub.map(RA.cardHTML).join("") + "</ul>";
        });
        out += "</section>";
      });
    } else out = '<ul class="dish-grid">' + shownList.map(RA.cardHTML).join("") + "</ul>";
    $("#menu-sections").innerHTML = out;
    var more = $("#more"); more.hidden = list.length <= state.shown;
    more.textContent = "Show more dishes (" + (list.length - state.shown) + " more)";
  }

  function fromHash() {
    var h = decodeURIComponent(location.hash.slice(1)).split("/");
    state.cat = RA.category(h[0]) ? h[0] : "";
    state.sub = state.cat && h[1] ? h[1] : "";
    state.shown = PAGE;
  }
  function setHash() { history.replaceState(null, "", state.cat ? "#" + state.cat + (state.sub ? "/" + state.sub : "") : location.pathname); }

  $("#cat-tabs").addEventListener("click", function (e) { var b = e.target.closest(".cat-tab"); if (!b) return; state.cat = b.dataset.cat; state.sub = ""; state.shown = PAGE; setHash(); render(); });
  $("#subcats").addEventListener("click", function (e) { var b = e.target.closest(".chip"); if (!b) return; state.sub = b.dataset.sub; state.shown = PAGE; setHash(); render(); });
  $("#more").addEventListener("click", function () { state.shown += PAGE * 2; render(); });
  var timer;
  $("#filters").addEventListener("input", function () { clearTimeout(timer); timer = setTimeout(function () { state.shown = PAGE; render(); }, 160); });
  $("#f-sort").addEventListener("change", function () { state.shown = PAGE; render(); });
  $("#f-reset").addEventListener("click", function () {
    RA.$$("#filters input").forEach(function (i) { if (i.type === "checkbox") i.checked = false; else if (i.type === "radio") i.checked = !i.value; else i.value = ""; });
    $("#f-prep").value = ""; ["#b-size", "#b-sugar", "#b-milk"].forEach(function (x) { $(x).value = ""; }); state.shown = PAGE; render();
  });
  var ft = $("#f-toggle"), fp = $("#filters");
  ft.addEventListener("click", function () { var o = !fp.classList.contains("is-open"); fp.classList.toggle("is-open", o); ft.setAttribute("aria-expanded", String(o)); if (o) $("#f-q").focus(); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && fp.classList.contains("is-open")) { fp.classList.remove("is-open"); ft.setAttribute("aria-expanded", "false"); ft.focus(); } });
  document.addEventListener("click", function (e) { if (fp.classList.contains("is-open") && !fp.contains(e.target) && e.target !== ft) { fp.classList.remove("is-open"); ft.setAttribute("aria-expanded", "false"); } });
  window.addEventListener("hashchange", function () { fromHash(); render(); });
  var params = new URLSearchParams(location.search); if (params.get("q")) $("#f-q").value = params.get("q");
  fromHash(); render();
  var d = params.get("dish"); if (d && RA.index && RA.index[d]) RA.openDish(d);
});
