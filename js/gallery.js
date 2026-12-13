// RestoApp – gallery filters and lightbox
(function () {
  const items = Array.from(document.querySelectorAll(".gallery__item"));
  const filters = document.querySelectorAll(".filter");
  const count = document.querySelector("#gallery-count");
  const box = document.querySelector("#lightbox");
  if (!items.length || !box) return;

  const img = box.querySelector(".lightbox__img");
  const cap = box.querySelector(".lightbox__caption");
  let visible = items.slice();
  let index = 0;
  let lastFocus = null;

  // Filters
  filters.forEach((btn) => btn.addEventListener("click", () => {
    const f = btn.dataset.filter;
    filters.forEach((b) => { const on = b === btn; b.classList.toggle("is-active", on); b.setAttribute("aria-pressed", String(on)); });
    visible = items.filter((it) => f === "all" || it.dataset.cat === f);
    items.forEach((it) => { it.hidden = !visible.includes(it); });
    visible.forEach((it) => { it.style.animation = "none"; void it.offsetWidth; it.style.animation = ""; });
    if (count) count.textContent = visible.length;
  }));

  // Lightbox
  function show(i) {
    index = (i + visible.length) % visible.length;
    const it = visible[index];
    const thumb = it.querySelector("img");
    img.src = thumb.getAttribute("src");
    img.alt = thumb.alt;
    img.style.animation = "none"; void img.offsetWidth; img.style.animation = "";
    const name = it.querySelector(".gallery__caption strong").textContent;
    const meta = it.querySelector(".gallery__caption span").textContent;
    cap.innerHTML = "";
    cap.append(name);
    const small = document.createElement("small");
    small.textContent = meta + " · " + (index + 1) + " / " + visible.length;
    cap.append(small);
  }
  function open(i) {
    lastFocus = document.activeElement;
    box.hidden = false;
    document.body.style.overflow = "hidden";
    show(i);
    box.querySelector(".lightbox__close").focus();
  }
  function close() {
    box.hidden = true;
    document.body.style.overflow = "";
    if (lastFocus) lastFocus.focus();
  }

  items.forEach((it) => it.querySelector(".gallery__btn").addEventListener("click", () => open(visible.indexOf(it))));
  box.querySelector(".lightbox__close").addEventListener("click", close);
  box.querySelector(".lightbox__nav--prev").addEventListener("click", () => show(index - 1));
  box.querySelector(".lightbox__nav--next").addEventListener("click", () => show(index + 1));
  box.addEventListener("click", (e) => { if (e.target === box) close(); });
  document.addEventListener("keydown", (e) => {
    if (box.hidden) return;
    if (e.key === "Escape") close();
    if (e.key === "ArrowLeft") show(index - 1);
    if (e.key === "ArrowRight") show(index + 1);
    if (e.key === "Tab") { // keep focus inside the dialog
      const f = box.querySelectorAll("button");
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    }
  });
  // Swipe on touch screens
  let x0 = null;
  box.addEventListener("touchstart", (e) => { x0 = e.touches[0].clientX; }, { passive: true });
  box.addEventListener("touchend", (e) => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0;
    if (Math.abs(dx) > 50) show(index + (dx < 0 ? 1 : -1));
    x0 = null;
  });
})();
