// RestoApp – contact form validation (front-end only, no email is sent)
(function () {
  const form = document.querySelector("#contact-form");
  const success = document.querySelector("#form-success");
  if (!form || !success) return;

  const rules = {
    name: (v) => v.length < 2 ? "Please enter your full name." : "",
    email: (v) => !v ? "Please enter your email address." : !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) ? "Please enter a valid email address." : "",
    phone: (v) => v && !/^\+?[\d\s()-]{7,20}$/.test(v) ? "Please enter a valid phone number (digits, spaces, +, -)." : "",
    subject: (v) => v.length < 3 ? "Please enter a subject." : "",
    message: (v) => v.length < 10 ? "Please write a message of at least 10 characters." : "",
  };

  function check(field) {
    const msg = rules[field.name](field.value.trim());
    const err = document.getElementById(field.name + "-error");
    field.setAttribute("aria-invalid", msg ? "true" : "false");
    if (err) err.textContent = msg;
    return !msg;
  }

  Object.keys(rules).forEach((n) => {
    const f = form.elements[n];
    f.addEventListener("blur", () => { if (f.value) check(f); });
    f.addEventListener("input", () => { if (f.getAttribute("aria-invalid") === "true") check(f); });
  });

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    let firstBad = null;
    Object.keys(rules).forEach((n) => { const f = form.elements[n]; if (!check(f) && !firstBad) firstBad = f; });
    if (firstBad) { firstBad.focus(); return; }
    document.getElementById("success-name").textContent = form.elements.name.value.trim().split(" ")[0];
    form.hidden = true;
    success.hidden = false;
    success.focus();
    form.reset();
  });

  document.getElementById("form-reset").addEventListener("click", () => {
    success.hidden = true;
    form.hidden = false;
    form.querySelectorAll("[aria-invalid]").forEach((f) => f.removeAttribute("aria-invalid"));
    form.elements.name.focus();
  });
})();
