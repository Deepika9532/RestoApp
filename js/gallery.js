/* Gallery: every dish photo from the menu, category filters and a keyboard/swipe lightbox. */
RA.ready.then(function () {
  var M = RA.globalMenu, $ = RA.$, esc = RA.esc, STEP = 48;
  var extra = [ /* interior and kitchen photographs: groups "interior" and "preparation" get their own filters */
    { src: "images/gallery/dining-room.jpg", title: "Our dining room", sub: "Restaurant Interior", group: "interior", w: 1344, h: 756 },
    { src: "images/gallery/kitchen-pelmeni.jpg", title: "Folding pelmeni by hand", ru: "Лепка пельменей", sub: "Food Preparation", group: "preparation", w: 1152, h: 864 }
  ];
  var all = M.items.map(function (i) { return { src: i.image_url, title: i.dish_name, ru: i.russian_name, sub: RA.category(i.category).name + " · " + RA.subName(i.category, i.subcategory), group: i.category, id: i.menu_id }; });
  var seen = {}; /* only real photos, each shown once; dishes still waiting for a photo are left out */
  all = extra.concat(all.filter(function (p) { if (p.src.indexOf("images/placeholders/") === 0 || seen[p.src]) return false; return (seen[p.src] = true); }));
  var groups = [{ id: "all", name: "All" }].concat(M.categories.map(function (c) { return { id: c.id, name: c.name }; }));
  [["interior", "Restaurant Interior"], ["preparation", "Food Preparation"]].forEach(function (g) { if (extra.some(function (p) { return p.group === g[0]; })) groups.push({ id: g[0], name: g[1] }); });
  var cur = "all", shown = STEP, list = all, idx = 0, last = null;
  $("#g-filters").innerHTML = groups.map(function (g) { return '<button class="chip" type="button" data-g="' + g.id + '" aria-pressed="' + (g.id === cur) + '">' + esc(g.name) + "</button>"; }).join("");
  function render() {
    list = cur === "all" ? all : all.filter(function (p) { return p.group === cur; });
    $("#g-count").textContent = list.length;
    $("#gallery").innerHTML = list.slice(0, shown).map(function (p, n) {
      return '<li class="gallery__item"><button class="gallery__btn" type="button" data-i="' + n + '" aria-label="Open photo: ' + esc(p.title) + '"><img src="' + p.src + '" data-fallback="images/placeholders/' + (/^(interior|preparation)$/.test(p.group) ? "traditional-dishes" : p.group) + '.svg" alt="' + esc(p.title) + '" loading="lazy" width="900" height="675"></button><p class="gallery__caption"><strong>' + esc(p.title) + "</strong>" + esc(p.sub) + "</p></li>";
    }).join("");
    $("#g-more").hidden = list.length <= shown;
  }
  $("#g-filters").addEventListener("click", function (e) { var b = e.target.closest(".chip"); if (!b) return; cur = b.dataset.g; shown = STEP; RA.$$("#g-filters .chip").forEach(function (c) { c.setAttribute("aria-pressed", String(c === b)); }); render(); });
  $("#g-more").addEventListener("click", function () { shown += STEP; render(); });
  var lb = $("#lightbox"), img = $(".lightbox__img"), cap = $(".lightbox__caption");
  function open(n) { idx = (n + list.length) % list.length; var p = list[idx]; img.src = p.src; img.alt = p.title; cap.innerHTML = "<strong>" + esc(p.title) + "</strong>" + (p.ru ? '<span lang="ru">' + esc(p.ru) + "</span> · " : "") + esc(p.sub) + " · " + (idx + 1) + " / " + list.length; }
  $("#gallery").addEventListener("click", function (e) { var b = e.target.closest(".gallery__btn"); if (!b) return; last = b; open(+b.dataset.i); lb.hidden = false; document.body.classList.add("no-scroll"); $(".lightbox__close").focus(); });
  function close() { lb.hidden = true; document.body.classList.remove("no-scroll"); if (last) last.focus(); }
  $(".lightbox__close").onclick = close; $(".lightbox__nav--prev").onclick = function () { open(idx - 1); }; $(".lightbox__nav--next").onclick = function () { open(idx + 1); };
  lb.addEventListener("click", function (e) { if (e.target === lb || e.target.classList.contains("lightbox__figure")) close(); });
  document.addEventListener("keydown", function (e) { if (lb.hidden) return; if (e.key === "Escape") close(); if (e.key === "ArrowLeft") open(idx - 1); if (e.key === "ArrowRight") open(idx + 1);
    if (e.key === "Tab") { var f = RA.$$("button", lb); var i = f.indexOf(document.activeElement); e.preventDefault(); f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus(); } });
  var sx = null; lb.addEventListener("touchstart", function (e) { sx = e.touches[0].clientX; }, { passive: true });
  lb.addEventListener("touchend", function (e) { if (sx === null) return; var dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 40) open(idx + (dx < 0 ? 1 : -1)); sx = null; });
  render();
});
