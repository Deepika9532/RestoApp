/* Home: featured dishes for the selected restaurant, categories, genuine testimonials */
RA.ready.then(function () {
  var items = RA.menu ? RA.menu.items : RA.globalMenu.items;
  RA.$("#featured").innerHTML = items.filter(function (i) { return i.featured; }).slice(0, 8).map(RA.cardHTML).join("");
  RA.$("#cats").innerHTML = RA.globalMenu.categories.map(function (c) {
    var n = items.filter(function (i) { return i.category === c.id; }).length;
    return '<li><a class="cat" href="menu.html#' + c.id + '"><img src="' + c.image + '" alt="" loading="lazy" width="800" height="600"><span class="cat__body"><span class="cat__count">' + n + ' dishes</span><span class="cat__name">' + RA.esc(c.name) + "</span></span></a></li>";
  }).join("");
  var t = (RESTO_CONFIG.testimonials || []).filter(function (r) { return !r.restaurant_id || !RA.branch || r.restaurant_id === RA.branch.restaurant_id; });
  RA.$("#reviews").innerHTML = t.length
    ? '<div class="reviews">' + t.map(function (r) { return '<figure class="review"><blockquote>“' + RA.esc(r.text) + '”</blockquote><figcaption>' + RA.esc(r.name) + (r.source ? " · " + RA.esc(r.source) : "") + "</figcaption></figure>"; }).join("") + "</div>"
    : '<p class="empty-state">We publish genuine reviews from our guests only, and none have been added yet. Dined with us or collected an order? <a href="contact.html">Tell us about your experience</a>.</p>';
});
