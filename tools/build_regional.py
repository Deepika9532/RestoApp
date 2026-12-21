"""Seeds branch configuration, regional menu records and beverage customization.
The server copies these into its database on first start; after that, administrators
manage everything in the dashboard. All prices are SAMPLE values (price_verified=false)."""
import json, os, sys
ROOT = sys.argv[1]
menu = json.load(open(os.path.join(ROOT, "data", "menu.json")))

# ---------------- branches (no invented addresses or phone numbers) ----------------
week = lambda wk, fri, sun: {"0": sun, "1": wk, "2": wk, "3": wk, "4": wk, "5": fri, "6": fri}
restaurants = [
 {"restaurant_id": "RESTO-RU-01", "country_code": "RU", "country_name": "Russia", "name": "RestoApp Russia – Branch 1",
  "city": "[City]", "currency_code": "RUB", "currency_symbol": "₽", "calling_code": "+7", "timezone": "Europe/Moscow",
  "address": "[Street address], [City], [Postcode]", "phone": "", "email": "", "map_embed_url": "",
  "social": {"vk": "", "telegram": "", "instagram": "", "facebook": ""},
  "operating_hours": week({"open": "12:00", "close": "22:00"}, {"open": "12:00", "close": "23:00"}, {"open": "12:00", "close": "21:00"}),
  "holidays": [], "temporary_closure": None,
  "pickup": {"slot_minutes": 15, "slot_capacity": 4, "buffer_minutes": 15, "min_advance_minutes": 120,
             "last_slot_before_close_minutes": 30, "max_days_ahead": 14, "immediate_enabled": True, "preorder_enabled": True},
  "payment": {"pay_on_pickup": {"enabled": True, "methods": ["Cash", "Bank card"]},
              "online": {"enabled": False, "provider": "yookassa", "methods": ["Bank card", "SBP (Faster Payments System)"]}},
  "tax": {"jurisdiction": "RU", "regime": "VAT (general regime)", "inclusive": True,
          "components": [{"tax_type": "VAT", "label": "VAT (НДС)", "rate_bp": 2200}],
          "registration": {"INN": "", "KPP": ""}, "receipt_note": "A fiscal receipt (54-FZ) is issued by the restaurant's online cash register.",
          "effective_from": "2026-01-01", "verified": False},
  "active_status": True},
 {"restaurant_id": "RESTO-IN-01", "country_code": "IN", "country_name": "India", "name": "RestoApp India – Branch 1",
  "city": "[City]", "currency_code": "INR", "currency_symbol": "₹", "calling_code": "+91", "timezone": "Asia/Kolkata",
  "address": "[Street address], [City], [State] [PIN code]", "phone": "", "email": "", "map_embed_url": "",
  "social": {"instagram": "", "facebook": ""},
  "operating_hours": week({"open": "12:00", "close": "23:00"}, {"open": "12:00", "close": "23:30"}, {"open": "12:00", "close": "23:00"}),
  "holidays": [], "temporary_closure": None,
  "pickup": {"slot_minutes": 15, "slot_capacity": 4, "buffer_minutes": 15, "min_advance_minutes": 120,
             "last_slot_before_close_minutes": 30, "max_days_ahead": 14, "immediate_enabled": True, "preorder_enabled": True},
  "payment": {"pay_on_pickup": {"enabled": True, "methods": ["Cash", "UPI", "Card"]},
              "online": {"enabled": False, "provider": "razorpay", "methods": ["UPI", "Debit card", "Credit card", "Net banking", "Wallets"]}},
  "tax": {"jurisdiction": "IN", "regime": "GST – restaurant service", "inclusive": False, "supply": "intra_state",
          "components": [{"tax_type": "CGST", "label": "CGST", "rate_bp": 250}, {"tax_type": "SGST", "label": "SGST", "rate_bp": 250}],
          "igst_rate_bp": 500, "registration": {"GSTIN": ""}, "receipt_note": "A GST tax invoice is issued by the restaurant.",
          "effective_from": "2026-01-01", "verified": False},
  "active_status": True},
]

# ---------------- beverage customization ----------------
ADDONS = [
 {"addon_id": "ADD-HONEY", "name": "Honey", "description": "A spoon of natural honey.", "allergens": [], "rules": {"tags": ["tea", "fruit", "dairy", "smoothie"]}},
 {"addon_id": "ADD-LEMON", "name": "Lemon", "description": "Fresh lemon slice.", "allergens": [], "rules": {"tags": ["tea", "fruit", "cold", "juice"]}},
 {"addon_id": "ADD-MINT", "name": "Mint", "description": "Fresh mint leaves.", "allergens": [], "rules": {"tags": ["tea", "fruit", "cold", "juice", "smoothie"]}},
 {"addon_id": "ADD-WHIP", "name": "Whipped Cream", "description": "Whipped dairy cream topping.", "allergens": ["milk"], "rules": {"tags": ["milkshake", "dairy-sweet"]}},
 {"addon_id": "ADD-ESPRESSO", "name": "Extra Espresso", "description": "An extra shot of espresso.", "allergens": [], "rules": {"tags": ["coffee"]}},
]
ADDON_PRICE = {"RUB": {"ADD-HONEY": 2000, "ADD-LEMON": 1500, "ADD-MINT": 1500, "ADD-WHIP": 4000, "ADD-ESPRESSO": 6000},
               "INR": {"ADD-HONEY": 2000, "ADD-LEMON": 1500, "ADD-MINT": 1500, "ADD-WHIP": 4000, "ADD-ESPRESSO": 6000}}
MILK_ALLERGENS = {"Full Cream Milk": ["milk"], "Skimmed Milk": ["milk"], "Almond Milk": ["tree_nuts"], "Oat Milk": ["gluten"], "Soy Milk": ["soy"]}
ALL_MILK = list(MILK_ALLERGENS)
SUGAR = ["No Sugar", "Less Sugar", "Regular Sugar", "Extra Sugar"]
ICE = ["No Ice", "Less Ice", "Regular Ice", "Extra Ice"]

def profile(item):
    n, sub = item["dish_name"], item["subcategory"]
    p = {"customization_enabled": True, "serving_temperature_options": ["Cold"], "serving_size_options": [250, 350, 500], "default_serving_size": 250,
         "sugar_level_options": SUGAR, "default_sugar": "Regular Sugar", "ice_level_options": ICE, "milk_options": [], "tags": []}
    if sub == "traditional-russian-teas":
        p.update(serving_temperature_options=["Hot", "Warm", "Cold"], serving_size_options=[200, 300, 500], default_serving_size=300, tags=["tea"])
        if "Milk" in n: p["milk_options"] = ALL_MILK; p["default_milk"] = "Full Cream Milk"
        if "Jam" in n: p["sugar_level_options"] = ["Not Customizable"]
    elif sub == "fruit-drinks":
        temps = ["Warm", "Cold"] if ("Kissel" in n or "Uzvar" in n) else ["Cold", "Warm"] if "Kompot" in n else ["Cold", "Iced"]
        p.update(serving_temperature_options=temps, tags=["fruit"])
    elif sub == "cold-beverages":
        p.update(serving_temperature_options=["Cold", "Iced"], tags=["cold"])
        if any(k in n for k in ("Soda", "Fizz", "Baikal", "Tarhun")): p["sugar_level_options"] = ["Not Customizable"]
        if "Tea" in n: p["tags"] = ["cold", "tea"]
    elif sub == "dairy-based-drinks":
        p.update(serving_temperature_options=["Cold"], serving_size_options=[200, 300], default_serving_size=200, ice_level_options=[], tags=["dairy"])
        if any(k in n for k in ("Kefir", "Ryazhenka", "Varenets")): p["sugar_level_options"] = ["Not Customizable"]; p["customization_enabled"] = True
        elif "Milk" in n and "shake" not in n: p["milk_options"] = ALL_MILK; p["default_milk"] = "Full Cream Milk"; p["tags"] = ["dairy", "dairy-sweet"]
        else: p["tags"] = ["dairy", "dairy-sweet", "milkshake"] if "Milkshake" in n else ["dairy"]
        if n == "Cold Milk": p["sugar_level_options"] = SUGAR; p["default_sugar"] = "No Sugar"
    elif sub == "smoothies-and-milkshakes":
        p.update(serving_temperature_options=["Cold", "Iced"], serving_size_options=[300, 500], default_serving_size=300, tags=["smoothie"])
        if "Milkshake" in n:
            p["milk_options"] = ALL_MILK; p["default_milk"] = "Full Cream Milk"; p["tags"] = ["smoothie", "milkshake"]
            if "Coffee" in n: p["tags"].append("coffee")
    elif sub == "fresh-juices":
        p.update(serving_temperature_options=["Cold"], serving_size_options=[200, 300, 500], default_serving_size=300, sugar_level_options=["Not Customizable"], tags=["juice"])
    if p["sugar_level_options"] == ["Not Customizable"]: p["default_sugar"] = "Not Customizable"
    sizes = p["serving_size_options"]
    p["available_addons"] = [a["addon_id"] for a in ADDONS if set(a["rules"]["tags"]) & set(p["tags"])]
    p["beverage_availability"] = "available"
    return p

def size_adjust(sizes, default, step_minor):
    """size upgrade price: 0 for default and smaller, + step per size above default"""
    out, d = {}, sizes.index(default)
    for i, s in enumerate(sizes): out[str(s)] = max(0, i - d) * step_minor
    return out

bev = {}
for it in menu["items"]:
    if it["category"] == "beverages": bev[it["menu_id"]] = profile(it)

# ---------------- regional menu records (SAMPLE prices) ----------------
regional = {}
for r in restaurants:
    rid, cur = r["restaurant_id"], r["currency_code"]
    recs = {}
    for it in menu["items"]:
        rec = {"price_minor_units": it["price"] * 100, "currency_code": cur, "availability": "available",
               "preparation_time": it["preparation_time"], "pre_order_enabled": True, "price_verified": False}
        if it["menu_id"] in bev:
            p = bev[it["menu_id"]]
            rec["size_price_adjustments"] = size_adjust(p["serving_size_options"], p["default_serving_size"], 3000)
            rec["milk_price_adjustments"] = {m: 0 for m in p["milk_options"]}
            rec["addon_prices"] = {a: ADDON_PRICE[cur][a] for a in p["available_addons"]}
        recs[it["menu_id"]] = rec
    regional[rid] = recs

seed = {"version": 1, "restaurants": restaurants, "addons": ADDONS, "addon_prices": ADDON_PRICE, "milk_allergens": MILK_ALLERGENS,
        "beverage_customization": bev, "regional_menu": regional}
json.dump(seed, open(os.path.join(ROOT, "data", "seed.json"), "w"), ensure_ascii=False, indent=1)
# offline browsing fallback (prices shown, ordering disabled)
public = {"restaurants": [{k: v for k, v in r.items() if k not in ("payment",)} for r in restaurants], "addons": ADDONS, "milk_allergens": MILK_ALLERGENS,
          "beverage_customization": bev, "regional_menu": regional}
open(os.path.join(ROOT, "js", "regional-seed.js"), "w").write("/* Offline fallback generated by tools/build_regional.py. The live site loads branch data from the server API. */\nwindow.RESTO_SEED = " + json.dumps(public, ensure_ascii=False, separators=(",", ":")) + ";\n")
print(len(bev), "beverages;", sum(len(v) for v in regional.values()), "regional records")
