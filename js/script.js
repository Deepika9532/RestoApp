// Highlight the active navigation link on click
const navLinks = document.querySelectorAll(".nav__link");

navLinks.forEach((link) => {
  link.addEventListener("click", () => {
    navLinks.forEach((item) => item.classList.remove("nav__link_active"));
    link.classList.add("nav__link_active");
  });
});
