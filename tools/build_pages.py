"""Builds the HTML pages from one shared header/footer so navigation stays identical.
Run: python3 tools/build_pages.py <site-root>"""
import sys, os
ROOT = sys.argv[1]

NAV = [("index.html", "Home"), ("about.html", "About Us"), ("menu.html", "Menu"), ("preorder.html", "Pre-Orders"),
       ("specialties.html", "Our Specialties"), ("gallery.html", "Gallery"), ("contact.html", "Contact Us")]
SCRIPTS_BASE = ["js/config.js", "js/menu-data.js", "js/regional-seed.js", "js/core.js"]

def head(title, desc, image="images/hero.jpg"):
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>{title}</title>
  <meta name="description" content="{desc}">
  <meta property="og:title" content="{title}">
  <meta property="og:description" content="{desc}">
  <meta property="og:image" content="{image}">
  <meta name="theme-color" content="#6E1F2B">
  <link rel="icon" href="images/favicon.png" type="image/png">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;0,700;1,500&family=Montserrat:wght@400;500;600&display=swap">
  <link rel="stylesheet" href="css/style.css">
</head>"""

def header(active, demo_banner=True):
    cur = ' aria-current="page"'
    links = "".join('<li><a class="nav__link' + (" is-active" if h == active else "") + '" href="' + h + '"' + (cur if h == active else "") + '>' + t + '</a></li>' for h, t in NAV)
    banner = ('<div class="demo-banner" data-offline-banner hidden><strong>Offline preview.</strong> The RestoApp server is not running: prices are sample data and ordering, '
              'payments and order tracking are unavailable. See README to start the server.</div>')
    return f"""<body>
  <a class="skip-link" href="#main">Skip to content</a>
  {banner}
  <div class="utility">
    <div class="utility__inner">
      <button class="branch-btn" type="button" data-branch-picker aria-label="Change country and restaurant"><span data-branch-label>Choose restaurant</span> <i aria-hidden="true">▾</i></button>
      <div class="utility__actions">
        <a class="ulink" href="menu.html">Explore Menu</a>
        <a class="ulink" href="preorder.html?type=immediate#checkout">Order Now</a>
        <a class="ulink" href="preorder.html?type=preorder#checkout">Order in Advance</a>
        <a class="ulink" href="orders.html">View My Orders</a>
        <a class="ulink" href="orders.html#account">Account</a>
        <a class="cart-link" href="preorder.html" aria-label="Shopping cart"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6h15l-1.5 9h-12z M6 6 5 3H2 M9 20a1 1 0 1 0 0 .01 M18 20a1 1 0 1 0 0 .01" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg><span>Cart</span><b class="cart-count" data-cart-count hidden>0</b></a>
      </div>
    </div>
  </div>
  <header class="header">
    <div class="header__inner">
      <a class="logo" href="index.html" aria-label="RestoApp – Russian Cuisine, home">
        <img class="logo__image" src="images/logo-mark.png" alt="" width="52" height="52">
        <span class="logo__text"><span class="logo__name">RestoApp</span><span class="logo__tagline">Authentic Russian Cuisine</span></span>
      </a>
      <a class="cart-link cart-link--mobile" href="preorder.html" aria-label="Shopping cart"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6h15l-1.5 9h-12z M6 6 5 3H2 M9 20a1 1 0 1 0 0 .01 M18 20a1 1 0 1 0 0 .01" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg><b class="cart-count" data-cart-count hidden>0</b></a>
      <button class="nav-toggle" type="button" aria-expanded="false" aria-controls="site-nav" aria-label="Menu"><span></span><span></span><span></span></button>
      <nav class="nav" id="site-nav" aria-label="Main navigation">
        <ul class="nav__list">{links}</ul>
        <div class="nav__actions"><button class="branch-btn branch-btn--light" type="button" data-branch-picker><span data-branch-label>Choose restaurant</span> ▾</button><a class="button button--small" href="menu.html">Explore Menu</a><a class="button button--small button--forest" href="preorder.html?type=immediate#checkout">Order Now</a><a class="button button--small button--ghost" href="preorder.html?type=preorder#checkout">Order in Advance</a><a class="nav__sub" href="orders.html">View My Orders</a><a class="nav__sub" href="orders.html#account">Customer Account</a></div>
      </nav>
    </div>
  </header>"""

FOOTER = """  <footer class="footer">
    <div class="footer__inner">
      <div class="footer__col">
        <p class="footer__brand">RestoApp</p>
        <p class="footer__tagline">Experience the Taste of Russia</p>
        <p class="footer__text">Traditional Russian dishes, prepared fresh and ready for pickup at the time you choose.</p>
      </div>
      <div class="footer__col"><h2 class="footer__title">Explore</h2><ul class="footer__links"><li><a href="menu.html">Menu</a></li><li><a href="specialties.html">Our Specialties</a></li><li><a href="preorder.html">Pre-Orders</a></li><li><a href="orders.html">Track an order</a></li><li><a href="gallery.html">Gallery</a></li></ul></div>
      <div class="footer__col"><h2 class="footer__title">Visit us</h2>
        <p class="footer__text"><strong data-b="name" data-empty="Choose a restaurant"></strong></p><address class="footer__text"><span data-b="address"></span><br><a data-b="phone" data-empty="Phone: to be announced"></a><br><a data-b="email" data-empty="Email: to be announced"></a></address><button class="linklike linklike--light" type="button" data-branch-picker>Change restaurant</button>
      </div>
      <div class="footer__col"><h2 class="footer__title">Opening hours</h2><table class="hours hours--footer"><tbody data-hours></tbody></table></div>
    </div>
    <p class="footer__bottom">© <span data-year>2026</span> RestoApp – Experience the Taste of Russia · <a href="admin.html">Staff login</a></p>
  </footer>"""

def page(fname, active, title, desc, body, scripts=(), demo_banner=True, no_picker=False):
    s = "\n".join(f'  <script src="{x}"></script>' for x in SCRIPTS_BASE + list(scripts))
    html = head(title, desc) + "\n" + header(active, demo_banner).replace("<body>", "<body data-no-picker>" if no_picker else "<body>", 1) + "\n  <main id=\"main\">\n" + body + "\n  </main>\n" + FOOTER + "\n" + s + "\n</body>\n</html>\n"
    open(os.path.join(ROOT, fname), "w").write(html)

def banner(img, eyebrow, title, text, short=True):
    return f"""    <section class="page-banner{' page-banner--short' if short else ''}" style="background-image:linear-gradient(90deg,rgba(32,20,16,.86),rgba(32,20,16,.55)),url({img})">
      <div class="page-banner__inner"><p class="eyebrow eyebrow--light">{eyebrow}</p><h1 class="page-banner__title">{title}</h1><p class="page-banner__text">{text}</p></div>
    </section>"""

# ---------------- HOME ----------------
page("index.html", "index.html", "RestoApp – Russian Cuisine | Experience the Taste of Russia",
 "RestoApp: authentic Russian cuisine in Russia and India. Browse the menu, customize your drinks, order now or pre-order for pickup.", """
    <section class="hero" style="background-image:linear-gradient(90deg,rgba(32,20,16,.9) 0%,rgba(32,20,16,.62) 55%,rgba(32,20,16,.2) 100%),url(images/hero.jpg)">
      <div class="hero__inner">
        <p class="eyebrow eyebrow--light">RestoApp · Russian Cuisine</p>
        <h1 class="hero__title">Experience the Taste of Russia</h1>
        <p class="hero__text">Beetroot borscht, hand-folded pelmeni, golden blini and layered medovik, prepared in the traditions of Moscow and Saint Petersburg kitchens, at our restaurants in Russia and India. Order for today, or schedule your pickup in advance.</p>
        <div class="hero__actions"><a class="button" href="menu.html">Explore Menu</a><a class="button button--forest" href="preorder.html?type=immediate#checkout">Order Now</a><a class="button button--light" href="preorder.html?type=preorder#checkout">Pre-Order</a></div>
        <p class="hero__branch"><button class="branch-btn branch-btn--hero" type="button" data-branch-picker><span data-branch-label>Choose restaurant</span> ▾</button></p>
      </div>
    </section>
    <section class="section">
      <div class="split reveal">
        <img class="split__image" src="images/food_items/traditional-dishes/traditional-pastries/kulebyaka-traditional-russian-layered-pie.jpg" alt="Kulebyaka, a traditional Russian layered pie" loading="lazy" width="900" height="675">
        <div class="split__text">
          <p class="eyebrow">Our Cuisine</p>
          <h2 class="section-title section-title--left">Generous, comforting, unhurried</h2>
          <p>Russian cooking grew out of long winters and full tables: soups simmered for hours, dough folded by hand, berries and mushrooms gathered in summer and kept for the cold months. Sour cream, dill, beetroot, buckwheat and honey run through it all.</p>
          <p>Our menu follows those traditions across six chapters, from zakuski salads and pelmeni to shashlik from the grill, tea with jam and a slice of honey cake.</p>
          <a class="link-arrow" href="about.html">Read about our kitchen →</a>
        </div>
      </div>
    </section>
    <section class="section section--alt">
      <div class="section-head"><p class="eyebrow">From the kitchen</p><h2 class="section-title">Featured Dishes</h2><p class="section-lead">Specialties of your selected restaurant.</p></div>
      <ul class="dish-grid" id="featured"></ul>
      <div class="section__action"><a class="button button--ghost" href="specialties.html">See all our specialties</a></div>
    </section>
    <section class="section">
      <div class="section-head"><p class="eyebrow">The menu</p><h2 class="section-title">Explore Categories</h2></div>
      <ul class="cats" id="cats"></ul>
    </section>
    <section class="section section--alt">
      <div class="split split--reverse reveal">
        <img class="split__image" src="images/food_items/beverages/traditional-and-herbal-teas/russian-black-tea-with-jam.jpg" alt="Russian black tea served with jam" loading="lazy" width="900" height="675">
        <div class="split__text">
          <p class="eyebrow">Beverages, your way</p>
          <h2 class="section-title section-title--left">Make every drink your own</h2>
          <p>Choose how each drink is served: hot, warm, cold or iced; from 150 ml to 500 ml; with no, less, regular or extra sugar; with your preferred milk, including almond, oat and soy; and finish with honey, lemon, fresh mint or whipped cream.</p>
          <ul class="bev-points"><li><b>Temperature</b> Hot · Warm · Cold · Iced</li><li><b>Size</b> 150–500 ml</li><li><b>Sweetness</b> No sugar to extra</li><li><b>Add-ons</b> Honey · Lemon · Mint · Whipped cream</li></ul>
          <a class="button" href="menu.html#beverages">Customize a drink</a>
        </div>
      </div>
    </section>
    <section class="section section--deep">
      <div class="section-head"><p class="eyebrow eyebrow--light">Ordering</p><h2 class="section-title section-title--light">How Ordering Works</h2></div>
      <div class="ways">
        <div class="way"><h3>Order Now</h3><p>For today. We prepare your order for the earliest pickup time the kitchen can manage, based on preparation times and how busy we are. We never promise instant preparation.</p><a class="button button--light button--small" href="preorder.html?type=immediate#checkout">Order now</a></div>
        <div class="way"><h3>Order in Advance</h3><p>Choose a future date and pickup time, up to two weeks ahead. Ideal for family dinners, celebrations and busy days.</p><a class="button button--light button--small" href="preorder.html?type=preorder#checkout">Pre-order</a></div>
      </div>
      <ol class="steps">
        <li class="step"><span class="step__n">1</span><h3>Choose your restaurant</h3><p>Pick your country and branch. Prices are shown in that restaurant's currency.</p></li>
        <li class="step"><span class="step__n">2</span><h3>Build your order</h3><p>Open any dish for ingredients and allergens, and customize your drinks.</p></li>
        <li class="step"><span class="step__n">3</span><h3>Pick a time &amp; verify</h3><p>Choose an available pickup slot and confirm your mobile number with an SMS code.</p></li>
        <li class="step"><span class="step__n">4</span><h3>Pay &amp; collect</h3><p>Pay online where available, or pay when you collect. Track your order at any time.</p></li>
      </ol>
    </section>
    <section class="section">
      <div class="section-head"><p class="eyebrow">Why RestoApp</p><h2 class="section-title">Restaurant Highlights</h2></div>
      <ul class="features features--5">
        <li class="feature reveal"><span class="feature__icon" aria-hidden="true">❖</span><h3>Authentic Russian Recipes</h3><p>Borscht, pelmeni, golubtsy and medovik, prepared the traditional way.</p></li>
        <li class="feature reveal"><span class="feature__icon" aria-hidden="true">✦</span><h3>Freshly Prepared Food</h3><p>Every order is cooked for your pickup time.</p></li>
        <li class="feature reveal"><span class="feature__icon" aria-hidden="true">❦</span><h3>Quality Ingredients</h3><p>Beetroot, buckwheat, dill, smetana, mushrooms and berries.</p></li>
        <li class="feature reveal"><span class="feature__icon" aria-hidden="true">☕</span><h3>Customizable Beverages</h3><p>Temperature, size, sweetness, milk and add-ons, your way.</p></li>
        <li class="feature reveal"><span class="feature__icon" aria-hidden="true">◷</span><h3>Convenient Advance Ordering</h3><p>Pre-order up to two weeks ahead and collect on time.</p></li>
      </ul>
    </section>
    <section class="section section--alt" id="testimonials">
      <div class="section-head"><p class="eyebrow">Guests</p><h2 class="section-title">What Our Guests Say</h2></div>
      <div id="reviews"></div>
    </section>
    <section class="section">
      <div class="visit">
        <div><p class="eyebrow">Restaurant Location</p><h2 class="section-title section-title--left" data-b="name" data-empty="Visit us"></h2>
          <dl class="info"><div class="info__item"><dt>Address</dt><dd data-b="address" data-empty="Choose a restaurant"></dd></div><div class="info__item"><dt>Phone</dt><dd><a data-b="phone" data-empty="To be announced"></a></dd></div><div class="info__item"><dt>Email</dt><dd><a data-b="email" data-empty="To be announced"></a></dd></div></dl>
          <a class="button button--ghost" href="contact.html">Contact &amp; map</a> <button class="button button--ghost" type="button" data-branch-picker>Change restaurant</button></div>
        <div><h3 class="contact__sub">Opening hours</h3><table class="hours"><tbody data-hours></tbody></table></div>
      </div>
    </section>""", ["js/home.js"])

# ---------------- ABOUT ----------------
page("about.html", "about.html", "About Us – Our Kitchen | RestoApp – Russian Cuisine",
 "About RestoApp: Russian culinary traditions, our food philosophy, ingredients and how we prepare every order.",
 banner("images/banner-about.jpg", "About RestoApp", "A Russian Kitchen, European Table", "Traditional recipes, served with the care of a fine dining room.", False) + """
    <section class="section">
      <div class="split reveal">
        <img class="split__image" src="images/food_items/soups/traditional-russian-soups/borscht-traditional-russian-beetroot-soup.jpg" alt="Borscht with sour cream" loading="lazy" width="900" height="675">
        <div class="split__text"><p class="eyebrow">Introduction</p><h2 class="section-title section-title--left">Welcome to RestoApp</h2>
          <p>RestoApp is a restaurant dedicated to Russian cuisine: the soups, dumplings, blini, grills, cakes and drinks that fill tables from Moscow to Siberia. Our menu brings more than six hundred dishes together in six chapters, each with its own photograph and full ingredient details.</p>
          <p class="placeholder">[Add the restaurant's real story here: when and where you opened, who founded it, and what inspired it.]</p></div>
      </div>
    </section>
    <section class="section section--alt">
      <div class="split split--reverse reveal">
        <img class="split__image" src="images/food_items/pancakes/traditional-blini/red-caviar-blini.jpg" alt="Blini with red caviar" loading="lazy" width="900" height="675">
        <div class="split__text"><p class="eyebrow">Russian culinary traditions</p><h2 class="section-title section-title--left">From the village stove to the city table</h2>
          <p>The Russian kitchen grew around the great masonry stove: slow-cooked shchi and kasha, pies baked in its heat, and preserves made each summer to last the winter. In the nineteenth century, Moscow and Saint Petersburg restaurants added a European polish, giving the world dishes like beef Stroganoff, Olivier salad and Pozharsky cutlets.</p>
          <p>Blini mark Maslenitsa, kulich and paskha mark Easter, and no celebration passes without zakuski on the table and tea poured long after the meal ends.</p></div>
      </div>
    </section>
    <section class="section">
      <ul class="pillars">
        <li class="pillar reveal"><h3>Our food philosophy</h3><p>Honest, generous food made from familiar recipes, given the time it needs. <span class="placeholder">[Edit in your own words.]</span></p></li>
        <li class="pillar reveal"><h3>Ingredient quality</h3><p>Beetroot, cabbage, buckwheat, dill, smetana, tvorog, forest mushrooms and berries are the base of our cooking. <span class="placeholder">[Add your suppliers or sourcing, if you wish to share them.]</span></p></li>
        <li class="pillar reveal"><h3>Preparation approach</h3><p>Pre-orders are cooked for the pickup time you choose. Every dish shows an estimated preparation time, and we only offer slots that leave the kitchen enough of it.</p></li>
        <li class="pillar reveal"><h3>Restaurant atmosphere</h3><p>A calm room in warm cream and burgundy, set for long dinners, family meals and celebrations. <span class="placeholder">[Describe your dining room and add interior photos.]</span></p></li>
      </ul>
    </section>
    <section class="section section--alt">
      <div class="section-head"><p class="eyebrow">From our kitchen</p><h2 class="section-title">A glimpse of the table</h2></div>
      <ul class="strip">
        <li><img src="images/food_items/grilled-food/traditional-russian-shashlik/beef-shashlik.jpg" alt="Beef shashlik" loading="lazy" width="900" height="675"></li>
        <li><img src="images/food_items/traditional-dishes/dumplings-and-stuffed-dishes/golubtsy-russian-stuffed-cabbage-rolls.jpg" alt="Golubtsy cabbage rolls" loading="lazy" width="900" height="675"></li>
        <li><img src="images/food_items/desserts/traditional-cakes/napoleon-cake-russian-layered-pastry-cake.jpg" alt="Napoleon cake" loading="lazy" width="900" height="675"></li>
        <li><img src="images/food_items/beverages/traditional-and-herbal-teas/russian-black-tea-with-jam.jpg" alt="Russian black tea with jam" loading="lazy" width="900" height="675"></li>
      </ul>
      <div class="section__action"><a class="button" href="menu.html">Explore the menu</a></div>
    </section>""")

# ---------------- MENU ----------------
page("menu.html", "menu.html", "Menu – Russian Dishes & Drinks | RestoApp – Russian Cuisine",
 "The full RestoApp menu: traditional dishes, soups, blini, grilled food, desserts and customizable beverages, with ingredients, allergens and regional prices.",
 banner("images/banner-menu.jpg", "Our Menu", "Explore Authentic Russian Cuisine", "Six chapters of Russian cooking. Open any dish for ingredients, allergens and preparation time.") + """
    <section class="section section--menu">
      <div class="cat-tabs" role="tablist" aria-label="Menu categories" id="cat-tabs"></div>
      <div class="menu-layout">
        <aside class="filters" id="filters" aria-label="Filter the menu">
          <div class="filters__head"><h2>Filter</h2><button class="linklike" type="button" id="f-reset">Reset all</button></div>
          <label class="field"><span>Search</span><input type="search" id="f-q" placeholder="Name, Russian name, ID or ingredient" autocomplete="off"></label>
          <fieldset class="fgroup"><legend>Food type</legend>
            <label class="check"><input type="radio" name="ftype" value="" checked> All</label>
            <label class="check"><input type="radio" name="ftype" value="vegetarian"> Vegetarian</label>
            <label class="check"><input type="radio" name="ftype" value="non_vegetarian"> Non-Vegetarian</label></fieldset>
          <fieldset class="fgroup"><legend>Spice level</legend><div id="f-spice"></div></fieldset>
          <fieldset class="fgroup"><legend>Price (<span data-cur-sym>₽</span>)</legend><div class="range2"><label><span class="sr-only">Minimum price</span><input type="number" id="f-pmin" min="0" step="50" placeholder="Min"></label><span>–</span><label><span class="sr-only">Maximum price</span><input type="number" id="f-pmax" min="0" step="50" placeholder="Max"></label></div></fieldset>
          <fieldset class="fgroup"><legend>Exclude allergens</legend><div id="f-allergens" class="checks-2"></div></fieldset>
          <label class="field"><span>Preparation time</span><select id="f-prep"><option value="">Any</option><option value="10">Up to 10 min</option><option value="15">Up to 15 min</option><option value="20">Up to 20 min</option><option value="30">Up to 30 min</option><option value="45">Up to 45 min</option></select></label>
          <label class="check"><input type="checkbox" id="f-avail"> Available items only</label>
          <div id="bev-filters" class="bev-filters" hidden>
            <h3 class="filters__sub">Beverage options</h3>
            <fieldset class="fgroup"><legend>Serving temperature</legend><div class="checks-2"><label class="check"><input type="checkbox" name="b-temp" value="Hot"> Hot</label><label class="check"><input type="checkbox" name="b-temp" value="Warm"> Warm</label><label class="check"><input type="checkbox" name="b-temp" value="Cold"> Cold</label><label class="check"><input type="checkbox" name="b-temp" value="Iced"> Iced</label></div></fieldset>
            <label class="field"><span>Serving size</span><select id="b-size"><option value="">Any size</option><option>150</option><option>200</option><option>250</option><option>300</option><option>350</option><option>500</option></select></label>
            <label class="field"><span>Sugar</span><select id="b-sugar"><option value="">Any</option><option value="custom">Sugar level can be adjusted</option><option value="No Sugar">No-sugar option</option></select></label>
            <label class="field"><span>Milk option</span><select id="b-milk"><option value="">Any</option><option value="any">Has milk choices</option><option>Almond Milk</option><option>Oat Milk</option><option>Soy Milk</option><option value="none">No milk</option></select></label>
            <label class="check"><input type="checkbox" id="b-ice"> Ice can be added</label>
            <fieldset class="fgroup"><legend>Add-ons available</legend><div class="checks-2" id="b-addons"></div></fieldset>
          </div>
        </aside>
        <div class="menu-results">
          <div class="subcats" id="subcats" aria-label="Subcategories"></div>
          <div class="results-bar"><p id="r-count" aria-live="polite"></p>
            <button class="button button--small button--ghost filters-toggle" type="button" id="f-toggle" aria-controls="filters" aria-expanded="false">Filters</button>
            <label class="sort"><span>Sort</span><select id="f-sort"><option value="featured">Featured dishes</option><option value="price-asc">Price: Low to High</option><option value="price-desc">Price: High to Low</option><option value="alpha">Alphabetical</option><option value="prep">Preparation time</option></select></label></div>
          <div id="menu-sections"></div>
          <div class="section__action"><button class="button button--ghost" type="button" id="more" hidden>Show more dishes</button></div>
          <p class="disclaimer" id="menu-allergen-note"></p>
        </div>
      </div>
    </section>""", ["js/menu.js"])

# ---------------- SPECIALTIES ----------------
page("specialties.html", "specialties.html", "Our Specialties | RestoApp – Russian Cuisine",
 "The signature dishes of RestoApp: pelmeni, borscht, beef Stroganoff, blini with caviar, shashlik and medovik.",
 banner("images/banner-specialties.jpg", "Our Specialties", "Signature Dishes of the House", "The classics we are proudest of, and a chef's pick from every chapter of the menu.") + """
    <section class="section">
      <div class="section-head"><p class="eyebrow">Signature</p><h2 class="section-title">The House Classics</h2></div>
      <div class="specials" id="signature"></div>
    </section>
    <section class="section section--alt">
      <div class="section-head"><p class="eyebrow">For sharing</p><h2 class="section-title">Platters for the Table</h2><p class="section-lead">An assortment chosen by the kitchen, ideal for groups and celebrations.</p></div>
      <ul class="dish-grid" id="platters"></ul>
    </section>""", ["js/specialties.js"])

# ---------------- PREORDER ----------------
page("preorder.html", "preorder.html", "Cart, Order Now & Pre-Orders | RestoApp – Russian Cuisine",
 "Your cart and checkout: order now for today or pre-order for a future pickup, pay online or on pickup.", """
    <section class="section section--tight">
      <div class="section-head section-head--left"><p class="eyebrow">Ordering</p><h1 class="section-title section-title--left">Cart &amp; Checkout</h1>
        <p class="section-lead">Order now for today, or schedule a pickup up to two weeks ahead.</p></div>
      <ol class="progress" id="progress" aria-label="Checkout steps"><li data-step="restaurant">Restaurant</li><li data-step="cart">Cart</li><li data-step="type">Order type</li><li data-step="pickup">Pickup</li><li data-step="details">Your details</li><li data-step="review">Review &amp; pay</li><li data-step="done">Confirmed</li></ol>
      <div class="checkout">
        <div class="checkout__main" id="checkout" aria-live="polite"><p class="loading">Loading…</p></div>
        <aside class="summary" id="summary" aria-label="Order summary" hidden></aside>
      </div>
    </section>""", ["js/preorder.js"])

# ---------------- ORDERS ----------------
page("orders.html", "orders.html", "My Orders & Account | RestoApp – Russian Cuisine",
 "Track your RestoApp order, see all your orders and pay for an order.", """
    <section class="section section--tight">
      <div class="section-head section-head--left"><p class="eyebrow">My Orders</p><h1 class="section-title section-title--left">Orders &amp; Account</h1>
        <p class="section-lead">Sign in with your mobile number to see all your orders, or look up one order with its number.</p></div>
      <div class="track">
        <div class="panel" id="account"></div>
        <form class="form" id="track-form" novalidate>
          <h2 class="section-title section-title--left">Track one order</h2>
          <div class="form__field"><label class="form__label" for="t-id">Order number</label><input class="form__input" id="t-id" placeholder="RO-RU-2026-000001" autocomplete="off" required></div>
          <div class="form__field"><label class="form__label" for="t-phone">Last 4 digits of your mobile number</label><input class="form__input" id="t-phone" type="tel" inputmode="numeric" maxlength="4" autocomplete="off" required></div>
          <p class="form__error" id="t-error" role="alert"></p>
          <button class="button" type="submit">Check status</button>
        </form>
      </div>
      <div id="track-result" class="track-result" aria-live="polite"></div>
    </section>""", ["js/orders.js"], no_picker=True)

# ---------------- GALLERY ----------------
page("gallery.html", "gallery.html", "Gallery – Russian Food Photography | RestoApp – Russian Cuisine",
 "Photographs of every dish and drink on the RestoApp menu.",
 banner("images/banner-gallery.jpg", "Gallery", "The Russian Table in Pictures", "A photograph for every dish on our menu.") + """
    <section class="section">
      <div class="filters-row" role="group" aria-label="Filter gallery" id="g-filters"></div>
      <p class="gallery__count" aria-live="polite"><span id="g-count">0</span> photos</p>
      <ul class="gallery" id="gallery"></ul>
      <div class="section__action"><button class="button button--ghost" type="button" id="g-more" hidden>Load more photos</button></div>
      <p class="note">Restaurant Interior and Food Preparation galleries appear here once the restaurant adds its own photographs. <span class="placeholder">[Add them to images/gallery/ and list them in js/gallery.js.]</span></p>
    </section>
    <div class="lightbox" id="lightbox" role="dialog" aria-modal="true" aria-label="Image viewer" hidden>
      <button class="lightbox__close" type="button" aria-label="Close">×</button>
      <button class="lightbox__nav lightbox__nav--prev" type="button" aria-label="Previous image">‹</button>
      <figure class="lightbox__figure"><img class="lightbox__img" src="" alt=""><figcaption class="lightbox__caption"></figcaption></figure>
      <button class="lightbox__nav lightbox__nav--next" type="button" aria-label="Next image">›</button>
    </div>""", ["js/gallery.js"], no_picker=True)

# ---------------- CONTACT ----------------
page("contact.html", "contact.html", "Contact Us | RestoApp – Russian Cuisine",
 "RestoApp address, phone, email, opening hours, map and contact form.",
 banner("images/banner-contact.jpg", "Contact Us", "Get in Touch", "Questions about the menu, allergies, larger orders or celebrations: we are happy to help.") + """
    <section class="section">
      <div class="contact">
        <div>
          <h2 class="section-title section-title--left">Contact information</h2>
          <dl class="info">
            <div class="info__item"><dt>Restaurant</dt><dd><span data-b="name" data-empty="Choose a restaurant"></span> <button class="linklike" type="button" data-branch-picker>Change</button></dd></div>
            <div class="info__item"><dt>Address</dt><dd data-b="address"></dd></div>
            <div class="info__item"><dt>Phone</dt><dd><a data-b="phone" data-empty="To be announced"></a></dd></div>
            <div class="info__item"><dt>Email</dt><dd><a data-b="email" data-empty="To be announced"></a></dd></div>
          </dl>
          <h3 class="contact__sub">Opening hours</h3>
          <table class="hours"><tbody data-hours></tbody></table>
          <h3 class="contact__sub">Follow us</h3>
          <ul class="social" id="social"></ul>
        </div>
        <div>
          <form class="form" id="contact-form" novalidate>
            <h2 class="section-title section-title--left">Send us a message</h2>
            <div class="form__field"><label class="form__label" for="name">Full name <span aria-hidden="true">*</span></label><input class="form__input" id="name" name="name" autocomplete="name" required aria-describedby="name-error"><p class="form__error" id="name-error"></p></div>
            <div class="form__field"><label class="form__label" for="email">Email <span aria-hidden="true">*</span></label><input class="form__input" id="email" name="email" type="email" autocomplete="email" required aria-describedby="email-error"><p class="form__error" id="email-error"></p></div>
            <div class="form__field"><label class="form__label" for="phone">Phone <small>(optional)</small></label><input class="form__input" id="phone" name="phone" type="tel" autocomplete="tel" aria-describedby="phone-error"><p class="form__error" id="phone-error"></p></div>
            <div class="form__field"><label class="form__label" for="subject">Subject <span aria-hidden="true">*</span></label><input class="form__input" id="subject" name="subject" required aria-describedby="subject-error"><p class="form__error" id="subject-error"></p></div>
            <div class="form__field"><label class="form__label" for="message">Message <span aria-hidden="true">*</span></label><textarea class="form__input" id="message" name="message" rows="6" required aria-describedby="message-error"></textarea><p class="form__error" id="message-error"></p></div>
            <button class="button" type="submit">Send message</button>
          </form>
          <div class="form__success" id="form-success" role="status" tabindex="-1" hidden></div>
        </div>
      </div>
    </section>
    <section class="section section--alt">
      <div class="section-head"><p class="eyebrow">Find us</p><h2 class="section-title">Location</h2></div>
      <div class="map" id="map"></div>
    </section>""", ["js/contact.js"])

# ---------------- ADMIN ----------------
page("admin.html", "", "Restaurant Management | RestoApp",
 "RestoApp staff dashboard.", """
    <section class="section section--tight admin">
      <div class="section-head section-head--left"><p class="eyebrow">Staff only</p><h1 class="section-title section-title--left">Restaurant Management</h1></div>
      <form class="form admin-login" id="login" novalidate>
        <div class="form__field"><label class="form__label" for="un">Username</label><input class="form__input" id="un" autocomplete="username" required></div>
        <div class="form__field"><label class="form__label" for="pw">Password</label><input class="form__input" id="pw" type="password" autocomplete="current-password" required></div>
        <p class="form__error" id="login-error" role="alert"></p>
        <button class="button" type="submit">Sign in</button>
        <p class="note">Staff accounts are created by the owner. The first owner account comes from ADMIN_PASSWORD on the server (see README).</p>
      </form>
      <div id="dash" hidden>
        <div class="admin-top"><p id="whoami"></p><label class="field field--inline"><span>Restaurant</span><select id="a-branch"></select></label><button class="button button--small button--ghost" type="button" id="a-logout">Sign out</button></div>
        <div class="tabs" role="tablist" id="tabs"></div>
        <div id="tab-body"></div>
      </div>
    </section>""", ["js/admin.js"], no_picker=True)
print("pages built")
