"use strict";
/* Dish photos, mapped by Menu ID. No dependencies.
   node scripts/images.js link    after adding files such as images/menu/soups/SP-0002_botvinya.webp: updates the menu data
   node scripts/images.js check   checks every reference; exits with code 1 if something is wrong */
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
const root = path.join(__dirname, ".."), at = (p) => path.join(root, p), read = (p) => JSON.parse(fs.readFileSync(at(p), "utf8"));
const menu = read("data/menu.json"), shared = read("data/image-map.json").shared, ids = new Map(menu.items.map((i) => [i.menu_id, i]));
const errors = [], files = new Map(), HEAD = "/* Generated from data/menu.json by scripts/images.js. */\nwindow.RESTO_MENU = ";

for (const c of menu.categories) {
  const dir = "images/menu/" + c.id;
  for (const f of fs.existsSync(at(dir)) ? fs.readdirSync(at(dir)).sort() : []) {
    const m = /^([A-Z]{2}-\d{4})_[a-z0-9_]+\.(webp|jpg|jpeg|png)$/.exec(f), item = m && ids.get(m[1]);
    if (!m) errors.push("Bad file name (use MENU-ID_dish_name.webp): " + dir + "/" + f);
    else if (!item) errors.push("No dish with this Menu ID: " + dir + "/" + f);
    else if (item.category !== c.id) errors.push("Wrong category folder: " + dir + "/" + f + " belongs in " + item.category);
    else if (files.has(m[1])) errors.push("Two photos for " + m[1] + ": " + files.get(m[1]) + " and " + f);
    else files.set(m[1], dir + "/" + f);
  }
}
const expected = (i) => files.get(i.menu_id) || files.get(shared[i.menu_id]) || "images/placeholders/" + i.category + ".svg";

if (process.argv[2] === "link") {
  let n = 0;
  for (const i of menu.items) if (i.image_url !== expected(i)) { i.image_url = expected(i); n++; }
  fs.writeFileSync(at("data/menu.json"), JSON.stringify(menu, null, 1));
  fs.writeFileSync(at("js/menu-data.js"), HEAD + JSON.stringify(menu) + ";\n");
  console.log(n + " dishes updated. Restart the server to show them.");
}

if (ids.size !== menu.items.length) errors.push("Duplicate Menu IDs");
for (const [a, b] of Object.entries(shared)) if (!ids.has(a) || !files.has(b)) errors.push("Sharing rule " + a + " -> " + b + " points to nothing");
const hashes = new Map();
for (const [id, f] of files) { const h = crypto.createHash("sha256").update(fs.readFileSync(at(f))).digest("hex"); if (hashes.has(h)) errors.push("Same photo saved for " + hashes.get(h) + " and " + id); hashes.set(h, id); }
for (const i of menu.items) {
  if (!fs.existsSync(at(i.image_url))) errors.push(i.menu_id + ": file not found: " + i.image_url);
  if (i.image_url !== expected(i)) errors.push(i.menu_id + ": not linked to " + expected(i) + " (run: node scripts/images.js link)");
}
const js = fs.readFileSync(at("js/menu-data.js"), "utf8");
if (js !== HEAD + JSON.stringify(menu) + ";\n") errors.push("js/menu-data.js differs from data/menu.json (run: node scripts/images.js link)");
const sources = fs.readdirSync(root).filter((f) => f.endsWith(".html")).concat("css/style.css", fs.readdirSync(at("js")).filter((f) => f.endsWith(".js") && !/^(menu-data|regional-seed)/.test(f)).map((f) => "js/" + f));
for (const f of sources) for (const m of fs.readFileSync(at(f), "utf8").matchAll(/images\/[^"')\s]+\.(?:webp|jpe?g|png|svg)/g)) if (!fs.existsSync(at(decodeURIComponent(m[0])))) errors.push(f + ": file not found: " + m[0]);

const missing = menu.items.filter((i) => i.image_url.startsWith("images/placeholders/")).length, sharing = menu.items.filter((i) => !files.has(i.menu_id) && files.has(shared[i.menu_id])).length;
console.log(files.size + " dishes with their own photo, " + sharing + " sharing the photo of the same dish, " + missing + " waiting for a photo.");
if (errors.length) { console.error(errors.join("\n") + "\n" + errors.length + " problem(s)"); process.exit(1); }
console.log("All image references are valid.");
