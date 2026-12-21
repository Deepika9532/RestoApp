/* Our Specialties: signature dishes and sharing platters for the selected restaurant */
RA.ready.then(function () {
  var items = RA.menu ? RA.menu.items : RA.globalMenu.items;
  RA.$("#signature").innerHTML = items.filter(function (i) { return i.featured; }).map(function (i) {
    return '<article class="special"><button type="button" data-open-dish="' + i.menu_id + '" aria-label="View ' + RA.esc(i.dish_name) + '"><img src="' + i.image_url + '" data-fallback="images/placeholders/' + i.category + '.svg" alt="' + RA.esc(i.dish_name) + '" loading="lazy" width="900" height="675"></button>' +
      '<div class="special__body"><p class="eyebrow">' + RA.esc(RA.category(i.category).name) + " · " + i.menu_id + "</p><h3>" + RA.esc(i.dish_name) + '</h3><p class="dish-card__ru" lang="ru">' + RA.esc(i.russian_name) + "</p><p>" + RA.esc(i.description) + "</p>" +
      '<div class="dish-card__meta">' + RA.foodTypeHTML(i.food_type) + RA.spiceHTML(i.spice_level) + '<span class="prep">◷ ' + RA.esc(i.preparation_time) + "</span></div>" +
      '<div class="special__foot">' + (i.price_minor_units != null ? '<span class="price">' + RA.moneyShort(i.price_minor_units, i.currency_code) + "</span>" : "<span></span>") +
      '<span><button class="button button--small button--ghost" type="button" data-open-dish="' + i.menu_id + '">Details</button> <button class="button button--small" type="button" data-add="' + i.menu_id + '"' + (i.availability === "available" ? "" : " disabled") + ">Add</button></span></div></div></article>";
  }).join("");
  RA.$("#platters").innerHTML = items.filter(function (i) { return /Platter/.test(i.dish_name); }).map(RA.cardHTML).join("");
});
