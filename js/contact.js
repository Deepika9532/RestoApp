/* Contact: details of the selected branch (never invented), map, social links, enquiry form. */
RA.ready.then(function () {
  var $ = RA.$, esc = RA.esc, r = RA.branch;
  var names = { instagram: "Instagram", facebook: "Facebook", vk: "VK", telegram: "Telegram" };
  var soc = (r && r.social) || {}, links = Object.keys(names).filter(function (k) { return soc[k]; });
  $("#social").innerHTML = links.length ? links.map(function (k) { return '<li><a href="' + esc(soc[k]) + '" target="_blank" rel="noopener">' + names[k] + "</a></li>"; }).join("")
    : "<li><span>Social media links will be added by the restaurant.</span></li>";
  $("#map").innerHTML = r && r.map_embed_url && /^https:\/\/www\.google\.com\/maps\/embed/.test(r.map_embed_url)
    ? '<iframe src="' + esc(r.map_embed_url) + '" title="Map showing ' + esc(r.name) + '" loading="lazy" referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe>'
    : "<p><strong>Map coming soon.</strong><br>The restaurant adds its Google Maps embed link in the management dashboard.</p>";
  var form = $("#contact-form"), ok = $("#form-success"), el = form.elements;
  var rules = {
    name: function (v) { return v.trim().length >= 2 ? "" : "Please enter your name."; },
    email: function (v) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()) ? "" : "Please enter a valid email address."; },
    phone: function (v) { return !v.trim() || /^\+?[\d\s()-]{10,20}$/.test(v.trim()) ? "" : "Please enter a valid phone number or leave it empty."; },
    subject: function (v) { return v.trim().length >= 3 ? "" : "Please add a subject."; },
    message: function (v) { return v.trim().length >= 10 ? "" : "Please write a message of at least 10 characters."; }
  };
  function check(f) { var m = rules[f.name](f.value); $("#" + f.name + "-error").textContent = m; f.classList.toggle("is-invalid", !!m); f.setAttribute("aria-invalid", String(!!m)); return !m; }
  RA.$$(".form__input", form).forEach(function (f) { f.addEventListener("blur", function () { check(f); }); });
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    if (!RA.$$(".form__input", form).map(check).every(Boolean)) { RA.$(".is-invalid", form).focus(); return; }
    var mail = r && r.email;
    ok.innerHTML = "<h3>Thank you, " + esc(el["name"].value.trim()) + "</h3><p>This website does not send messages by itself yet." +
      (mail ? ' Press the button below to send your message from your email app, or call the restaurant.</p><p><a class="button" href="mailto:' + esc(mail) + "?subject=" + encodeURIComponent(el["subject"].value) + "&body=" + encodeURIComponent(el["message"].value + "\n\n" + el["name"].value + (el["phone"].value ? "\n" + el["phone"].value : "")) + '">Open in email</a></p>'
        : " The restaurant's contact details will be published here soon.</p>") + '<p><button class="button button--ghost" type="button" id="again">Write another message</button></p>';
    form.hidden = true; ok.hidden = false; ok.focus();
    $("#again").onclick = function () { form.reset(); form.hidden = false; ok.hidden = true; };
  });
});
