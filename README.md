# RestoApp – Authentic Russian Cuisine

**Tagline:** Good Food. Good Mood.

A multi-page website for a Russian restaurant, built with HTML5, CSS3 and plain JavaScript (no frameworks).
This project merges the original website (logo, six category images, theme) with the full food and
beverage photo collection.

## Pages
| File | Page | Contents |
|---|---|---|
| `index.html` | Home | Hero, intro, two buttons, featured dishes, six categories, special dishes, highlights |
| `about.html` | About Us | Banner, Our Story, philosophy, mission, vision, Why Choose RestoApp?, photo strip |
| `menu.html` | Our Menu | The original six category cards plus every dish and drink, grouped by category and subcategory |
| `gallery.html` | Gallery | All 140 photos, category filters, lightbox with previous/next, captions, keyboard and swipe support |
| `contact.html` | Contact | Contact details, opening hours, social links, map placeholder, validated contact form |

## Folder structure
```
RestoApp/
├── index.html  about.html  menu.html  gallery.html  contact.html
├── css/style.css          shared styles (header, footer, all pages, responsive rules)
├── js/script.js           mobile menu, scroll reveal, footer year (all pages)
├── js/gallery.js          gallery filters and lightbox
├── js/contact.js          contact form validation
├── images/
│   ├── logo.png, category-1.jpg … category-6.jpg   (from the original site)
│   ├── hero-borscht.jpg, banner-pelmeni.jpg         (banners made from the food photos)
│   └── food_items/<category>/<subcategory>/<dish>.jpg
└── fonts/                 (empty; fonts load from Google Fonts)
```

## Images
- The food photos came as ~1.8 MB PNGs (about 250 MB in total). They were converted to JPG at a
  maximum of 900 px so the site loads quickly (about 15 MB in total). Names and folders were turned
  into web-safe lowercase names, for example
  `Traditional Fruit Drinks/Cranberry Mors.png` → `food_items/beverages/traditional-fruit-drinks/cranberry-mors.jpg`.
- Every dish name and category comes from the original file name and folder. No image was reassigned.
- These subfolders in the photo collection were empty, so they do not appear on the site:
  Traditional Dishes (Traditional Meat Dishes, Traditional Salads, Traditional Pastries, Homemade
  Specialties, Dumplings & Stuffed Dishes) and Desserts (Traditional Sweet Breads, Traditional Sweets).
  The eight Traditional Dishes photos sat directly in the category folder.
- Two photos are filed in folders that may not match the dish: "Sweet Rice Pudding" is in
  *Cottage Cheese Desserts*, and "Sweet Blini Rolls" is in *Puddings & Other Desserts*. They were kept where they were filed.

## Things to fill in (placeholders)
- **Prices:** every menu item shows `RUB —`. Edit the `dish__price` line in `menu.html`.
- **Address, phone, email, hours:** in `contact.html` and the footer of every page.
- **Story, mission, vision:** text marked `[Editable]` / in gold italics in `about.html`. No history,
  awards or achievements were invented.
- **Social links:** the `href="#"` links in `contact.html`.
- **Google Map:** in `contact.html`, replace the contents of `<div class="map">` with the `<iframe>`
  from Google Maps → Share → Embed a map.
- **Contact form:** it validates the fields and shows a confirmation, but **does not send email**.
  Connect it to a backend or a form service (e.g. Formspree) to receive messages.

## Fixes from the original
- Removed `body { min-width: 1440px }`, which caused horizontal scrolling on phones. The layout now
  works on desktop, tablet and mobile, with a hamburger menu below 900 px.
- The menu now shows real dish photos instead of the missing `images/dishes/*.jpg` files.
- Accessibility: skip link, alt text on every image, labelled buttons, keyboard-friendly lightbox,
  visible focus styles, reduced-motion support.

## Run
Open `index.html` in a browser, or use the VS Code Live Server extension.
