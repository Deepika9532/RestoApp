"""Builds data/menu.json and js/menu-data.js from the food photo folders.
Every record is a DRAFT generated from the dish name and folder: the restaurant must
review Russian names, ingredients, allergens, spice levels, prep times and prices."""
import os, re, json, sys

SRC = sys.argv[1] if len(sys.argv) > 2 else ""
OUT = sys.argv[2] if len(sys.argv) > 2 else ""

def slug(s): return re.sub(r'-+', '-', re.sub(r'[^a-z0-9]+', '-', s.lower().replace('&', 'and'))).strip('-')

CATS = [  # folder, display name, prefix, id
 ("Traditional Dishes", "Traditional Dishes", "TD", "traditional-dishes"),
 ("Soups", "Soups", "SP", "soups"),
 ("Pancakes", "Pancakes", "PN", "pancakes"),
 ("Grilled Food", "Grilled Food", "GF", "grilled-food"),
 ("Desserts", "Desserts", "DS", "desserts"),
 ("Beverages", "Beverages", "BV", "beverages"),
]
# subcategory folder -> display name requested in the brief
SUBNAME = {
 "Traditional Russian Soups": "Traditional Russian Soups", "Cold Russian Soups": "Cold Russian Soups",
 "Traditional Cheese Pancakes": "Cheese Pancakes", "Traditional Russian Shashlik": "Traditional Shashlik",
 "Grilled Lamb Specialties": "Lamb Specialties", "Grilled Seafood": "Seafood Grills",
 "Grilled Chicken Specialties": "Chicken Specialties", "Traditional Cakes": "Traditional Russian Cakes",
 "Pastries & Sweet Buns": "Russian Pastries & Sweet Buns", "Traditional Sweets": "Traditional Russian Sweets",
 "Traditional & Herbal Teas": "Traditional Russian Teas", "Traditional Fruit Drinks": "Fruit Drinks",
 "Cold Refreshments": "Cold Beverages", "Dairy Beverages": "Dairy-Based Drinks",
 "Milkshakes & Smoothies": "Smoothies & Milkshakes",
}
SUB_ORDER = {
 "traditional-dishes": ["Dumplings & Stuffed Dishes", "Homemade Specialties", "Traditional Meat Dishes", "Traditional Pastries", "Traditional Salads"],
 "soups": ["Traditional Russian Soups", "Meat-Based Soups", "Fish & Seafood Soups", "Cold Russian Soups", "Vegetarian & Mushroom Soups"],
 "pancakes": ["Traditional Blini", "Fruit & Berry Pancakes", "Chocolate & Sweet Pancakes", "Savory Pancakes", "Traditional Cheese Pancakes"],
 "grilled-food": ["Traditional Russian Shashlik", "Grilled Lamb Specialties", "Grilled Seafood", "Grilled Vegetables", "Grilled Chicken Specialties"],
 "desserts": ["Traditional Cakes", "Pastries & Sweet Buns", "Chocolate & Cream Desserts", "Traditional Sweets", "Cottage Cheese Desserts", "Fruit & Berry Desserts", "Traditional Sweet Breads", "Puddings & Other Desserts"],
 "beverages": ["Traditional & Herbal Teas", "Traditional Fruit Drinks", "Cold Refreshments", "Dairy Beverages", "Milkshakes & Smoothies", "Fresh Juices"],
}
# Folders whose photos do not show the dishes the folder is named for (see README)
SKIP_FOLDERS = {("Soups", "Cold Russian Soups")}

FIX = {"Korzinki RussianCream Tartlets": "Korzinki Russian Cream Tartlets", "Traditional PotatoSoup": "Traditional Potato Soup",
       "Sorrel Shchi -Green Cabbage Soup": "Sorrel Shchi - Green Cabbage Soup"}

# ---------------- Russian names ----------------
RU_EXACT = {
 "Pelmeni": "Пельмени", "Russian Pelmeni": "Пельмени", "Siberian Pelmeni": "Сибирские пельмени", "Manti": "Манты",
 "Golubtsy": "Голубцы", "Lazy Golubtsy": "Ленивые голубцы", "Kartofelnye Zrazy": "Картофельные зразы", "Kolduny": "Колдуны",
 "Beef Stroganoff": "Бефстроганов", "Classic Beef Stroganoff": "Бефстроганов классический", "Buckwheat Kasha": "Гречневая каша",
 "Homemade Draniki": "Драники", "Pozharsky Cutlets": "Пожарские котлеты", "Pozharsky Chicken Cutlets": "Пожарские котлеты из курицы",
 "Pozharsky Dumplings": "Пожарские котлеты", "Chicken Kiev": "Котлета по-киевски", "Chicken Tabaka": "Цыплёнок табака",
 "Chicken Kotleti": "Куриные котлеты", "Beef Kotleti": "Говяжьи котлеты", "Beef Goulash": "Гуляш из говядины",
 "Belyashi": "Беляши", "Chebureki": "Чебуреки", "Coulibiac with Salmon": "Кулебяка с лососем", "Kalitki": "Калитки",
 "Kulebyaka": "Кулебяка", "Kurnik": "Курник", "Rasstegai": "Расстегаи", "Shangi": "Шаньги", "Sochnik": "Сочник",
 "Vatrushka": "Ватрушка", "Herring Under a Fur Coat": "Селёдка под шубой", "Mimosa Salad": "Салат «Мимоза»",
 "Olivier Salad": "Салат «Оливье»", "Stolichny Salad": "Салат «Столичный»", "Vinaigrette": "Винегрет",
 "Borscht": "Борщ", "Beef Borscht": "Борщ с говядиной", "Vegetarian Borscht": "Вегетарианский борщ", "Botvinya": "Ботвинья",
 "Gorokhovy Soup": "Гороховый суп", "Kapustnyak Sauerkraut Soup": "Капустняк", "Kholodnik": "Холодник", "Kulesh": "Кулеш",
 "Lapsha Soup": "Суп-лапша", "Okroshka": "Окрошка", "Rassolnik": "Рассольник", "Shchi": "Щи", "Pork Shchi": "Щи со свининой",
 "Vegetarian Shchi": "Вегетарианские щи", "Sorrel Shchi": "Щавелевые щи", "Svekolnik": "Свекольник", "Solyanka": "Солянка",
 "Beef Solyanka": "Солянка с говядиной", "Smoked Meat Solyanka": "Солянка мясная сборная", "Seafood Solyanka": "Солянка с морепродуктами",
 "Ukha": "Уха", "Ukha (Fish Soup)": "Уха", "Salmon Ukha": "Уха из лосося", "Uha with Vegetables": "Уха с овощами",
 "Chicken Lapsha Soup": "Куриная лапша", "Syrniki": "Сырники", "Syrniki (Cheese Pancakes)": "Сырники", "Classic Syrniki": "Сырники классические",
 "Traditional Russian Tvorozhniki": "Творожники", "Classic Russian Blini": "Блины классические", "Russian Lula Kebab": "Люля-кебаб",
 "Bird's Milk Cake": "Торт «Птичье молоко»", "Medovik (Honey Cake)": "Медовик", "Chocolate Medovik": "Шоколадный медовик",
 "Napoleon Cake (Russian Layered Pastry Cake)": "Торт «Наполеон»", "Prague Cake (Chocolate Buttercream Cake)": "Торт «Прага»",
 "Kiev Cake (Hazelnut Meringue Cake)": "Киевский торт", "Esterhazy Cake": "Торт «Эстерхази»", "Moscow Cake": "Торт «Московский»",
 "Ryzhik (Russian Honey Cake)": "Торт «Рыжик»", "Smetannik (Sour Cream Cake)": "Сметанник", "Spartak Cake (Chocolate Honey Layer Cake)": "Торт «Спартак»",
 "Paskha": "Пасха творожная", "Tvorozhnaya Zapekanka": "Творожная запеканка", "Apple Sharlotka": "Шарлотка", "Sharlotka": "Шарлотка",
 "Apricot Kolach": "Калач с абрикосом", "Pryaniki": "Пряники", "Bulochki Sweet Russian Buns": "Булочки сдобные",
 "Korzinki Russian Cream Tartlets": "Корзиночки с кремом", "Plyushki Sugar Buns": "Плюшки", "Rogaliki Crescent Rolls": "Рогалики",
 "Sochnik Cottage Cheese Pastry": "Сочник с творогом", "Vatrushka Cottage Cheese Pastry": "Ватрушка с творогом",
 "Guriev Porridge": "Гурьевская каша", "Mannik": "Манник", "Krendel": "Крендель", "Kulich": "Кулич", "Baranki": "Баранки",
 "Belevskaya Pastila": "Белёвская пастила", "Bird's Milk Candies": "Конфеты «Птичье молоко»", "Chak-Chak Honey-Coated Pastry": "Чак-чак",
 "Churchkhela Nut and Grape Sweet": "Чурчхела", "Grilyazh": "Грильяж", "Halva": "Халва подсолнечная", "Korovka": "Конфеты «Коровка»",
 "Kovrizhka": "Коврижка", "Kozinaki": "Козинаки", "Pastila": "Пастила", "Sushki": "Сушки", "Tula Pryanik": "Тульский пряник",
 "Varenye": "Варенье", "Zefir": "Зефир", "Sugar Glazed Pryaniki": "Пряники глазированные", "Ivan Chai": "Иван-чай",
 "Baikal Soft Drink": "Напиток «Байкал»", "Tarhun Soda": "Тархун", "Kefir": "Кефир", "Ryazhenka": "Ряженка", "Varenets": "Варенец",
 "Cherry Kissel": "Вишнёвый кисель", "Berry Kissel": "Ягодный кисель", "Russian Berry Compote": "Ягодный компот",
 "Traditional Russian Tea": "Русский чай", "Russian Black Tea with Jam": "Чёрный чай с вареньем", "Oreo Milkshake": "Молочный коктейль «Орео»",
 "Nutella Pancakes": "Блины с «Нутеллой»", "Black Caviar Blini": "Блины с чёрной икрой", "Red Caviar Blini": "Блины с красной икрой",
 "Roast Duck with Apples": "Утка с яблоками", "Russian Beef Tongue with Sauce": "Говяжий язык под соусом",
}
# noun phrases (matched at end of name, longest first)
RU_BASE = [
 ("Shashlik Platter", "Ассорти шашлыков"), ("Dumpling Platter", "Ассорти пельменей и вареников"), ("Pastry Platter", "Ассорти выпечки"),
 ("Salad Platter", "Ассорти салатов"), ("Soup Platter", "Ассорти супов"), ("Blini Platter", "Ассорти блинов"), ("Pancake Platter", "Ассорти блинов"),
 ("Syrniki Platter", "Ассорти сырников"), ("Grill Platter", "Ассорти на гриле"), ("Feast Platter", "Праздничное ассорти"), ("Fish Platter", "Рыбное ассорти"),
 ("Lamb Platter", "Ассорти из баранины"), ("Vegetable Platter", "Овощное ассорти"), ("Platter", "Ассорти"),
 ("Fish Soup", "Уха"), ("Soup", "Суп"), ("Chowder", "Суп-чаудер"), ("Shchi", "Щи"), ("Solyanka", "Солянка"), ("Borscht", "Борщ"), ("Ukha", "Уха"),
 ("Shashlik", "Шашлык"), ("Kebab", "Кебаб"), ("Kofta", "Кофта"), ("Skewers", "Шашлычки"), ("Ribs", "Рёбрышки"), ("Lamb Chops", "Каре ягнёнка"),
 ("Chops", "Отбивные"), ("Wings", "Крылышки"), ("Drumsticks", "Голени"), ("Legs", "Окорочка"), ("Thighs", "Бёдрышки"), ("Breast", "Грудка"),
 ("Tenderloin", "Вырезка"), ("Shoulder", "Лопатка"), ("Leg", "Нога"), ("Chicken", "Курица"), ("Lamb", "Баранина"),
 ("Salmon Fillet", "Филе лосося"), ("Fish Fillet", "Рыбное филе"), ("Salmon", "Лосось"), ("Trout", "Форель"), ("Sea Bass", "Сибас"), ("Mackerel", "Скумбрия"),
 ("Prawns", "Креветки"), ("Scallops", "Гребешки"), ("Squid Rings", "Кольца кальмара"), ("Seafood Mix", "Ассорти морепродуктов"), ("Fish", "Рыба"),
 ("Asparagus", "Спаржа"), ("Mushrooms", "Грибы"), ("Bell Peppers", "Перцы"), ("Cabbage Steaks", "Стейки из капусты"), ("Carrot Sticks", "Морковь"),
 ("Cauliflower", "Цветная капуста"), ("Corn on the Cob", "Кукуруза в початках"), ("Eggplant", "Баклажаны"), ("Pumpkin Slices", "Тыква"),
 ("Red Onion", "Красный лук"), ("Tomatoes", "Помидоры"), ("Vegetables", "Овощи"), ("Zucchini", "Кабачки"), ("Carrots", "Морковь"),
 ("Potatoes", "Картофель"), ("Broccoli", "Брокколи"), ("Vegetable Grill", "Овощи на гриле"), ("Vegetable Skewers", "Овощные шашлычки"),
 ("Syrniki", "Сырники"), ("Tvorozhniki", "Творожники"), ("Cottage Cheese Pancakes", "Творожные оладьи"), ("Blini Rolls", "Блинчики"),
 ("Blini", "Блины"), ("Pancakes", "Блины"), ("Pirozhki", "Пирожки"), ("Dumplings", "Пельмени"), ("Vareniki", "Вареники"), ("Patties", "Котлеты"),
 ("Cutlets", "Котлеты"), ("Kotleti", "Котлеты"), ("Meatballs", "Тефтели"), ("Meatloaf", "Мясной рулет"), ("Stew", "Рагу"), ("Goulash", "Гуляш"),
 ("Casserole", "Запеканка"), ("Bake", "Запеканка"), ("Pilaf", "Плов"), ("Fry", "Жарёха"), ("Stuffed Bell Peppers", "Фаршированные перцы"),
 ("Cabbage Rolls", "Голубцы"), ("Roast Pork", "Запечённая свинина"), ("Pie", "Пирог"), ("Pastries", "Пирожки"), ("Turnovers", "Чебуреки"),
 ("Salad", "Салат"),
 ("Cake", "Торт"), ("Cheesecake", "Чизкейк"), ("Mousse", "Мусс"), ("Pudding", "Пудинг"), ("Custard", "Заварной крем"), ("Parfait", "Парфе"),
 ("Cups", "Десерт в стаканчике"), ("Cream", "Крем"), ("Dessert", "Десерт"), ("Truffles", "Трюфели"), ("Brownies", "Брауни"), ("Eclairs", "Эклеры"),
 ("Souffle", "Суфле"), ("Tart", "Тарт"), ("Roll", "Рулет"), ("Jelly", "Желе"), ("Panna Cotta", "Панна-котта"), ("Compote", "Компот"),
 ("Puff Pastries", "Слойки"), ("Sweet Pastries", "Сладкая выпечка"), ("Buns", "Булочки"), ("Rolls", "Рулетики"), ("Tartlets", "Тарталетки"),
 ("Sweet Bread", "Сладкий хлеб"), ("Swirl Bread", "Сдобный рулет"), ("Bread", "Хлеб"), ("Brioche Loaf", "Бриошь"), ("Loaf", "Кекс"),
 ("Candies", "Конфеты"), ("Brittle", "Козинак"), ("Sweets", "Сладости"), ("Kissel", "Кисель"), ("Kompot", "Компот"), ("Mors", "Морс"), ("Uzvar", "Узвар"),
 ("Iced Tea", "Холодный чай"), ("Herbal Tea", "Травяной чай"), ("Tea", "Чай"), ("Juice", "Сок"), ("Milkshake", "Молочный коктейль"),
 ("Yogurt Smoothie", "Йогуртовый смузи"), ("Smoothie", "Смузи"), ("Yogurt Drink", "Йогуртовый напиток"), ("Yogurt Dessert", "Йогуртовый десерт"),
 ("Milk", "Молоко"), ("Lemonade", "Лимонад"), ("Cooler", "Освежающий напиток"), ("Soda", "Газированный напиток"), ("Fizz", "Газированный напиток"),
 ("Kasha", "Каша"), ("Porridge", "Каша"),
]
# modifiers -> instrumental "с ..." phrase or adjective prefix
RU_MOD = {
 "Beef": "с говядиной", "Pork": "со свининой", "Chicken": "с курицей", "Lamb": "из баранины", "Duck": "с уткой", "Meat": "с мясом",
 "Minced Meat": "с фаршем", "Ham and Cheese": "с ветчиной и сыром", "Smoked Chicken": "с копчёной курицей", "Smoked Salmon": "с копчёным лососем",
 "Salmon": "с лососем", "Trout": "из форели", "Pike": "из щуки", "Sturgeon": "из осетрины", "Cod and Potato": "с треской и картофелем",
 "Crab and Vegetable": "с крабом и овощами", "Prawn Coconut Cream": "с креветками и кокосовыми сливками", "Shrimp and Vegetable": "с креветками и овощами",
 "Mussel": "с мидиями", "Mixed Seafood": "с морепродуктами", "Seafood": "с морепродуктами", "Fish Meatball": "с рыбными фрикадельками",
 "Fish and Barley": "рыбный с перловкой", "Fish and Rice": "рыбный с рисом", "Smoked Fish": "с копчёной рыбой", "Salmon and Dill": "с лососем и укропом",
 "Creamy Salmon": "сливочный с лососем", "Creamy Seafood": "сливочный с морепродуктами",
 "Mushroom": "с грибами", "Mushrooms": "с грибами", "Wild Mushroom": "из лесных грибов", "Creamy Mushroom": "сливочный грибной",
 "Mushroom and Onion": "с грибами и луком", "Mushroom and Barley": "с грибами и перловкой", "Mushroom Noodle": "с грибами и лапшой",
 "Mushroom Cream": "с грибами в сливках", "Potato and Mushroom": "с картофелем и грибами", "Potato": "с картофелем", "Cabbage": "с капустой",
 "Cheese": "с сыром", "Cottage Cheese": "с творогом", "Sweet Cheese": "со сладким творогом", "Spinach Cheese": "со шпинатом и сыром",
 "Spinach Garlic": "со шпинатом и чесноком", "Spinach and Potato": "со шпинатом и картофелем", "Tomato and Cheese": "с помидорами и сыром",
 "Dill Sour Cream": "со сметаной и укропом", "Garlic Herb": "с чесноком и зеленью", "Dill and Herb": "с укропом и зеленью", "Garlic Butter": "с чесночным маслом",
 "Butter": "на сливочном масле", "Buttermilk": "на пахте", "Sour Cream": "со сметаной", "Russian Cream": "со сливками", "Cream": "со сливками",
 "Buckwheat": "гречневые", "Whole Wheat": "из цельнозерновой муки", "Yeast-Raised Russian": "дрожжевые", "Traditional Milk": "на молоке",
 "Vegetable": "с овощами", "Russian Vegetable": "с овощами",
 "Chocolate": "с шоколадом", "Dark Chocolate": "с тёмным шоколадом", "White Chocolate": "с белым шоколадом", "Cocoa": "с какао",
 "Chocolate-Filled": "с шоколадной начинкой", "Chocolate Banana": "с шоколадом и бананом", "Chocolate Caramel": "с шоколадом и карамелью",
 "Chocolate Cheesecake": "с шоколадно-творожным кремом", "Chocolate Hazelnut": "с шоколадом и фундуком", "Chocolate Marshmallow": "с шоколадом и маршмеллоу",
 "Chocolate Raspberry": "с шоколадом и малиной", "Chocolate Sauce": "с шоколадным соусом", "Chocolate Strawberry": "с шоколадом и клубникой",
 "Chocolate Chip": "с шоколадной крошкой", "Cookies and Cream": "с печеньем и кремом", "Caramelized Sugar": "с карамелизированным сахаром",
 "Cinnamon Sugar": "с корицей и сахаром", "Honey Butter": "с мёдом и маслом", "Sweet Condensed Milk": "со сгущёнкой", "Vanilla Cream": "с ванильным кремом",
 "Honey": "с мёдом", "Vanilla": "ванильные", "Caramel": "карамельный", "Coffee": "кофейный", "Coconut": "с кокосом",
 "Apple Cinnamon": "с яблоком и корицей", "Apricot Jam": "с абрикосовым джемом", "Banana": "с бананом", "Blackberry": "с ежевикой",
 "Blackcurrant": "со смородиной", "Blueberry": "с черникой", "Cherry-Filled": "с вишней", "Cherry": "с вишней", "Cranberry": "с клюквой",
 "Lingonberry": "с брусникой", "Mango Cream": "с манговым кремом", "Mixed Berry": "с ягодами", "Orange Zest": "с апельсиновой цедрой",
 "Peach Cream": "с персиковым кремом", "Pear Honey": "с грушей и мёдом", "Raspberry Cheesecake": "с малиной и творожным кремом",
 "Raspberry Honey": "с малиной и мёдом", "Redcurrant": "с красной смородиной", "Strawberry": "с клубникой", "Strawberry Cream": "с клубникой и сливками",
 "Strawberry Jam": "с клубничным джемом", "Raspberry": "с малиной", "Lemon Zest": "с лимонной цедрой", "Raisin": "с изюмом", "Semolina": "с манкой",
 "Poppy Seed": "с маком", "Apple": "с яблоком", "Apricot": "с абрикосом", "Peach": "с персиком", "Lemon": "с лимоном", "Walnut": "с грецким орехом",
 "Almond": "с миндалём", "Cardamom": "с кардамоном", "Cinnamon": "с корицей", "Hazelnut": "с фундуком", "Pumpkin": "с тыквой", "Pear": "с грушей",
 "Mint": "с мятой", "Ginger": "с имбирём", "Garlic": "с чесноком", "Herb": "с травами", "Rosemary": "с розмарином", "Pepper": "с перцем",
 "Spicy": "острый", "Honey Garlic": "в медово-чесночном маринаде", "Lemon Herb": "с лимоном и травами", "Mustard-Marinated": "в горчичном маринаде",
 "Herb-Marinated": "в маринаде из трав", "Garlic-Marinated": "в чесночном маринаде", "Onion-Marinated": "в луковом маринаде",
 "Tomato-Marinated": "в томатном маринаде", "Vinegar-Marinated": "в уксусном маринаде", "Creamy Marinade": "в сливочном маринаде",
 "Smoky Barbecue": "барбекю", "Smoked": "копчёный", "Paprika": "с паприкой", "Dill Butter": "с укропным маслом", "Lemon Butter": "с лимонным маслом",
 "Caucasian-Style": "по-кавказски", "Caucasian": "по-кавказски", "Georgian-Style": "по-грузински", "Russian Country-Style": "по-деревенски",
 "Country-Style": "по-деревенски", "Russian-Style": "по-русски", "Tandoor-Style": "в тандыре", "Traditional": "традиционный", "Classic": "классический",
 "Russian": "", "Homemade": "домашний", "Mixed": "ассорти", "Fried Golden": "золотистые", "Baked Russian": "запечённые", "Baked": "запечённый",
 "Green Apple": "с зелёным яблоком", "Kiwi": "с киви", "Mango": "с манго", "Pineapple Coconut": "с ананасом и кокосом", "Avocado": "с авокадо",
 "Honey Oat": "с мёдом и овсянкой", "Banana Berry": "с бананом и ягодами", "Mango Yogurt": "с манго и йогуртом", "Strawberry Yogurt": "с клубникой и йогуртом",
 "Berry": "ягодный", "Sea Buckthorn": "с облепихой", "Rosehip": "из шиповника", "Chamomile": "ромашковый", "Linden Flower": "липовый",
 "Thyme": "с чабрецом", "Raspberry Leaf": "из листьев малины", "Mixed Fruit": "с фруктами", "Dried Fruit": "из сухофруктов", "Plum": "сливовый",
 "Sparkling Berry": "ягодный", "Iced Black": "чёрный", "Cucumber Mint": "с огурцом и мятой", "Lemon Ginger": "с лимоном и имбирём",
}
JUICE = {"Beetroot": "Свекольный", "Blueberry": "Черничный", "Carrot": "Морковный", "Cranberry": "Клюквенный", "Cucumber": "Огуречный",
 "Fresh Apple": "Яблочный фреш", "Fresh Orange": "Апельсиновый фреш", "Fresh Pomegranate": "Гранатовый фреш", "Grape": "Виноградный",
 "Guava": "Сок гуавы", "Kiwi": "Сок киви", "Lemon": "Лимонный", "Mango": "Манговый", "Mixed Berry": "Ягодный", "Mixed Fruit": "Фруктовый",
 "Pineapple": "Ананасовый", "Raspberry": "Малиновый", "Strawberry": "Клубничный", "Sweet Lime": "Сок сладкого лайма", "Watermelon": "Арбузный"}

def russian(name, short):
    from ru_extra import RU2
    if name in RU2: return RU2[name]
    if short in RU2: return RU2[short]
    for k in (name, short):
        if k in RU_EXACT: return RU_EXACT[k]
    if short.endswith(" Juice"):
        m = short[:-6]; r = JUICE.get(m)
        if r: return r if (" " in r and not r.endswith("фреш") and r.startswith("Сок")) or r.endswith("фреш") else r + " сок"
    for en, ru in sorted(RU_BASE, key=lambda x: -len(x[0])):
        if short == en: return ru
        if short.endswith(" " + en):
            mod = short[: -len(en) - 1].strip()
            mod = re.sub(r"^(Traditional|Russian|Classic|Homemade|Russian-Style|Russian Country-Style)\s+", lambda m: m.group(0) if mod in RU_MOD else "", mod)
            for pre in ("Traditional ", "Russian ", "Homemade ", "Classic "):
                if mod.startswith(pre) and mod not in RU_MOD: mod = mod[len(pre):]
            if mod in RU_EXACT: return f"{ru} «{RU_EXACT[mod]}»"
            if mod in RU_MOD:
                r = RU_MOD[mod]
                return (f"{ru} {r}").strip() if r else ru
            # "X and Y"
            parts = re.split(r"\s+and\s+|\s+with\s+", mod)
            if all(p in RU_MOD for p in parts):
                return (ru + " " + " и ".join(RU_MOD[p].replace("с ", "", 1) if i else RU_MOD[p] for i, p in enumerate(parts))).strip()
            words = mod.split()
            if all(w in RU_MOD for w in words):
                return (ru + " " + " ".join(RU_MOD[w] for w in words)).strip()
            return None
    m = re.match(r"(.+?) with (.+)$", short)
    if m and m.group(2) in RU_MOD:
        b = russian(m.group(1), m.group(1))
        if b: return f"{b} {RU_MOD[m.group(2)]}"
    m = re.match(r"(.+?) with (Apple|Cabbage|Meat|Mushroom|Potato|Cherry Filling|Cottage Cheese|Mushroom Filling|Strawberry Filling|Apple Filling|Sweet Cheese|Honey|Sour Cream|Apples|Herbs|Gravy|Sauce)$", short)
    return None

# ---------------- ingredients / allergens / attributes ----------------
MEAT = ["Chicken Kiev", "Beef", "Pork", "Chicken", "Lamb", "Duck", "Meat", "Ham", "Kotleti", "Cutlets", "Meatball", "Meatloaf", "Shashlik", "Kebab", "Kofta",
        "Pelmeni", "Manti", "Stroganoff", "Goulash", "Belyashi", "Chebureki", "Kurnik", "Kulebyaka", "Tongue", "Tabaka", "Pozharsky", "Ribs", "Drumsticks", "Wings"]
FISH = ["Fish", "Salmon", "Trout", "Sea Bass", "Mackerel", "Cod", "Pike", "Sturgeon", "Ukha", "Uha", "Herring", "Mimosa", "Caviar", "Coulibiac"]
SHELL = ["Prawn", "Shrimp", "Crab", "Seafood", "Scallops"]
MOLL = ["Mussel", "Squid", "Scallops", "Seafood"]
VEG_EXCEPT = ["Vegetarian", "Vegetable Grill", "Grilled Vegetables", "Mushroom"]

KW_ING = [  # keyword -> (primary/secondary additions)
 ("Beef", "beef"), ("Pork", "pork"), ("Chicken", "chicken"), ("Lamb", "lamb"), ("Duck", "duck"), ("Ham", "ham"), ("Salmon", "salmon"),
 ("Trout", "trout"), ("Sea Bass", "sea bass"), ("Mackerel", "mackerel"), ("Cod", "cod"), ("Pike", "pike"), ("Sturgeon", "sturgeon"),
 ("Herring", "salted herring"), ("Prawn", "prawns"), ("Shrimp", "shrimp"), ("Crab", "crab sticks"), ("Mussel", "mussels"), ("Squid", "squid"),
 ("Scallops", "scallops"), ("Red Caviar", "salmon roe"), ("Black Caviar", "sturgeon caviar"), ("Mushroom", "mushrooms"), ("Potato", "potatoes"),
 ("Cabbage", "white cabbage"), ("Sauerkraut", "sauerkraut"), ("Beetroot", "beetroot"), ("Borscht", "beetroot"), ("Svekolnik", "beetroot"),
 ("Kholodnik", "beetroot"), ("Botvinya", "beet greens"), ("Sorrel", "sorrel"), ("Pea", "split peas"), ("Gorokhovy", "split peas"),
 ("Bean", "beans"), ("Lentil", "lentils"), ("Barley", "pearl barley"), ("Rassolnik", "pickled cucumbers"), ("Pickle", "pickled cucumbers"),
 ("Millet", "millet"), ("Kulesh", "millet"), ("Buckwheat", "buckwheat"), ("Rice", "rice"), ("Noodle", "egg noodles"), ("Lapsha", "egg noodles"),
 ("Tomato", "tomatoes"), ("Pepper", "bell peppers"), ("Carrot", "carrots"), ("Pumpkin", "pumpkin"), ("Cauliflower", "cauliflower"),
 ("Spinach", "spinach"), ("Leek", "leek"), ("Onion", "onion"), ("Eggplant", "eggplant"), ("Zucchini", "zucchini"), ("Corn", "sweet corn"),
 ("Asparagus", "asparagus"), ("Broccoli", "broccoli"), ("Radish", "radish"), ("Cucumber", "cucumber"), ("Egg", "eggs"),
 ("Cottage Cheese", "tvorog (cottage cheese)"), ("Syrniki", "tvorog (cottage cheese)"), ("Tvorozh", "tvorog (cottage cheese)"),
 ("Vatrushka", "tvorog (cottage cheese)"), ("Sochnik", "tvorog (cottage cheese)"), ("Paskha", "tvorog (cottage cheese)"),
 ("Cheese", "cheese"), ("Sour Cream", "smetana (sour cream)"), ("Smetannik", "smetana (sour cream)"), ("Cream", "cream"),
 ("Chocolate", "chocolate"), ("Cocoa", "cocoa"), ("Nutella", "chocolate-hazelnut spread"), ("Caramel", "caramel"), ("Honey", "honey"),
 ("Medovik", "honey"), ("Ryzhik", "honey"), ("Vanilla", "vanilla"), ("Cinnamon", "cinnamon"), ("Cardamom", "cardamom"), ("Condensed Milk", "condensed milk"),
 ("Korovka", "condensed milk"), ("Marshmallow", "marshmallow"), ("Cookies", "chocolate cookies"), ("Oreo", "chocolate sandwich cookies"),
 ("Coconut", "coconut"), ("Coffee", "coffee"), ("Oat", "oats"), ("Semolina", "semolina"), ("Mannik", "semolina"), ("Guriev", "semolina"),
 ("Raisin", "raisins"), ("Poppy", "poppy seeds"), ("Walnut", "walnuts"), ("Hazelnut", "hazelnuts"), ("Kiev Cake", "hazelnuts"), ("Almond", "almonds"),
 ("Prune", "prunes"), ("Sesame", "sesame seeds"), ("Halva", "sunflower seeds"), ("Kozinaki", "walnuts"), ("Grilyazh", "nuts"), ("Churchkhela", "walnuts"),
 ("Apple", "apples"), ("Sharlotka", "apples"), ("Apricot", "apricots"), ("Peach", "peaches"), ("Pear", "pears"), ("Plum", "plums"),
 ("Cherry", "cherries"), ("Cranberry", "cranberries"), ("Lingonberry", "lingonberries"), ("Blueberry", "blueberries"), ("Blackberry", "blackberries"),
 ("Blackcurrant", "blackcurrants"), ("Redcurrant", "redcurrants"), ("Raspberry", "raspberries"), ("Strawberry", "strawberries"),
 ("Mixed Berry", "mixed berries"), ("Berry", "seasonal berries"), ("Sea Buckthorn", "sea buckthorn"), ("Rosehip", "rosehip"), ("Banana", "banana"),
 ("Mango", "mango"), ("Kiwi", "kiwi"), ("Orange", "orange"), ("Lemon", "lemon"), ("Sweet Lime", "sweet lime"), ("Lime", "lime"), ("Pineapple", "pineapple"),
 ("Guava", "guava"), ("Grape", "grapes"), ("Pomegranate", "pomegranate"), ("Watermelon", "watermelon"), ("Avocado", "avocado"), ("Mint", "fresh mint"),
 ("Ginger", "ginger"), ("Chamomile", "chamomile flowers"), ("Linden", "linden blossom"), ("Thyme", "thyme"), ("Raspberry Leaf", "raspberry leaves"),
 ("Ivan Chai", "fireweed leaves"), ("Dried Fruit", "dried fruit"), ("Tarhun", "tarragon"), ("Baikal", "herbal extracts (eleuthero, St John's wort)"),
 ("Garlic", "garlic"), ("Rosemary", "rosemary"), ("Dill", "dill"), ("Herb", "fresh herbs"), ("Mustard", "mustard"), ("Paprika", "paprika"),
 ("Kefir", "kefir"), ("Ryazhenka", "baked fermented milk"), ("Varenets", "baked milk"), ("Yogurt", "yogurt"),
]
SUBBASE = {  # (ingredients base, allergens, spice default, prep, price range, food_type default)
 "Dumplings & Stuffed Dishes": (["wheat flour dough", "onion"], ["gluten", "eggs"], "very_mild", "20–30 minutes", (520, 760)),
 "Homemade Specialties": (["onion", "vegetable oil"], [], "very_mild", "20–30 minutes", (540, 820)),
 "Traditional Meat Dishes": (["onion", "vegetable oil"], [], "very_mild", "30–45 minutes", (690, 1150)),
 "Traditional Pastries": (["yeast dough (wheat flour, milk, eggs, butter)"], ["gluten", "milk", "eggs"], "no_spice", "15–20 minutes", (180, 690)),
 "Traditional Salads": (["sunflower oil or mayonnaise dressing"], [], "no_spice", "10–15 minutes", (360, 590)),
 "Traditional Russian Soups": (["vegetable or meat broth", "onion", "carrot"], ["celery"], "very_mild", "15–20 minutes", (390, 620)),
 "Meat-Based Soups": (["meat broth", "onion", "carrot"], ["celery"], "very_mild", "15–20 minutes", (420, 640)),
 "Fish & Seafood Soups": (["fish broth", "onion", "carrot", "potatoes"], ["fish", "celery"], "very_mild", "15–20 minutes", (480, 760)),
 "Vegetarian & Mushroom Soups": (["vegetable broth", "onion", "carrot"], ["celery"], "no_spice", "15–20 minutes", (340, 520)),
 "Traditional Blini": (["blini batter (wheat flour, milk, eggs)", "butter"], ["gluten", "milk", "eggs"], "no_spice", "10–15 minutes", (290, 520)),
 "Fruit & Berry Pancakes": (["blini batter (wheat flour, milk, eggs)", "butter", "sugar"], ["gluten", "milk", "eggs"], "not_applicable", "10–15 minutes", (320, 480)),
 "Chocolate & Sweet Pancakes": (["blini batter (wheat flour, milk, eggs)", "butter", "sugar"], ["gluten", "milk", "eggs"], "not_applicable", "10–15 minutes", (320, 490)),
 "Savory Pancakes": (["blini batter (wheat flour, milk, eggs)", "butter"], ["gluten", "milk", "eggs"], "no_spice", "15–20 minutes", (360, 560)),
 "Traditional Cheese Pancakes": (["tvorog (cottage cheese)", "eggs", "wheat flour", "sugar", "smetana (sour cream)"], ["gluten", "milk", "eggs"], "not_applicable", "15–20 minutes", (330, 460)),
 "Traditional Russian Shashlik": (["onion", "marinade (vinegar, salt, black pepper)"], [], "mild", "30–45 minutes", (790, 1290)),
 "Grilled Lamb Specialties": (["onion", "salt", "black pepper"], [], "mild", "30–45 minutes", (890, 1490)),
 "Grilled Seafood": (["lemon", "olive oil", "salt"], [], "no_spice", "20–30 minutes", (790, 1590)),
 "Grilled Vegetables": (["olive oil", "salt", "black pepper"], [], "no_spice", "15–20 minutes", (390, 640)),
 "Grilled Chicken Specialties": (["salt", "black pepper", "vegetable oil"], [], "mild", "20–30 minutes", (590, 990)),
 "Traditional Cakes": (["wheat flour", "eggs", "sugar", "butter"], ["gluten", "milk", "eggs"], "not_applicable", "5–10 minutes", (390, 590)),
 "Pastries & Sweet Buns": (["sweet yeast dough (wheat flour, milk, eggs, butter, sugar)"], ["gluten", "milk", "eggs"], "not_applicable", "5–10 minutes", (160, 340)),
 "Chocolate & Cream Desserts": (["sugar", "cream"], ["milk"], "not_applicable", "5–10 minutes", (340, 560)),
 "Traditional Sweets": (["sugar"], [], "not_applicable", "5–10 minutes", (190, 420)),
 "Cottage Cheese Desserts": (["tvorog (cottage cheese)", "sugar"], ["milk"], "not_applicable", "5–10 minutes", (290, 460)),
 "Fruit & Berry Desserts": (["sugar"], [], "not_applicable", "5–10 minutes", (290, 480)),
 "Traditional Sweet Breads": (["sweet yeast dough (wheat flour, milk, eggs, butter, sugar)"], ["gluten", "milk", "eggs"], "not_applicable", "5–10 minutes", (220, 420)),
 "Puddings & Other Desserts": (["milk", "sugar"], ["milk"], "not_applicable", "5–10 minutes", (280, 440)),
 "Traditional & Herbal Teas": (["hot water"], [], "not_applicable", "5–10 minutes", (190, 340)),
 "Traditional Fruit Drinks": (["water", "sugar"], [], "not_applicable", "5–10 minutes", (190, 290)),
 "Cold Refreshments": (["chilled water", "ice"], [], "not_applicable", "5–10 minutes", (220, 340)),
 "Dairy Beverages": (["milk"], ["milk"], "not_applicable", "5–10 minutes", (190, 340)),
 "Milkshakes & Smoothies": ([], [], "not_applicable", "5–10 minutes", (320, 450)),
 "Fresh Juices": ([], [], "not_applicable", "5–10 minutes", (260, 420)),
}
ALLERGEN_KW = {
 "gluten": ["flour", "dough", "noodle", "Lapsha", "Barley", "Semolina", "Mannik", "Guriev", "Bread", "Pie", "Pirozhki", "Blini", "Pancake", "Dumpling",
            "Vareniki", "Pelmeni", "Manti", "Cutlets", "Kotleti", "Meatball", "Meatloaf", "Kiev", "Pozharsky", "Cake", "Cheesecake", "Cookies", "Oreo", "Eclairs",
            "Brownies", "Tart", "Roll", "Buns", "Baranki", "Sushki", "Pryanik", "Kovrizhka", "Chak-Chak", "Oat", "Kvass", "Tartlets", "Belyashi",
            "Chebureki", "Coulibiac", "Kulebyaka", "Kurnik", "Rasstegai", "Shangi", "Kalitki", "Krendel", "Kulich", "Loaf", "Bread Pudding", "Kolduny", "Zrazy", "Draniki"],
 "milk": ["Cream", "Sour Cream", "Cheese", "Milk", "Butter", "Yogurt", "Kefir", "Ryazhenka", "Varenets", "Stroganoff", "Kotleti", "Cutlets", "Pudding", "Custard",
          "Milkshake", "Chocolate", "Syrniki", "Tvorozh", "Paskha", "Smetannik", "Korovka", "Eclairs", "Mousse", "Parfait", "Panna Cotta", "Souffle", "Kiev"],
 "eggs": ["Egg", "Cheesecake", "Blini", "Pancake", "Olivier", "Mimosa", "Stolichny", "Herring Under", "Cutlets", "Kotleti", "Meatball", "Cake", "Eclairs", "Souffle", "Custard", "Pozharsky", "Kiev", "Draniki", "Zrazy", "Meatloaf", "Zefir", "Pastila", "Pryanik", "Mannik", "Sharlotka"],
 "tree_nuts": ["Walnut", "Hazelnut", "Almond", "Nutella", "Kiev Cake", "Kozinaki", "Grilyazh", "Churchkhela", "Praline", "Esterhazy", "Nut", "Guriev"],
 "peanuts": [],
 "soy": ["Oreo", "Chocolate Candies", "Truffles"],
 "fish": FISH, "crustaceans": ["Prawn", "Shrimp", "Crab", "Seafood"], "molluscs": ["Mussel", "Squid", "Scallops", "Seafood"],
 "mustard": ["Mustard", "Olivier", "Stolichny", "Herring Under", "Mimosa", "Vinaigrette", "Potato Salad", "Crab Stick", "Smoked Salmon Russian Salad"],
 "sesame": ["Sesame"], "celery": ["Soup", "Shchi", "Borscht", "Solyanka", "Ukha", "Uha", "Rassolnik", "Stew", "Goulash"],
 "sulphites": ["Dried Fruit", "Uzvar", "Raisin", "Prune", "Pickle", "Rassolnik", "Solyanka", "Sauerkraut", "Kapustnyak", "Vinegar", "Pickled", "Vinaigrette", "Grape"],
 "lupin": [],
}
ALL_ALLERGENS = ["gluten", "milk", "eggs", "peanuts", "tree_nuts", "soy", "fish", "crustaceans", "molluscs", "mustard", "sesame", "celery", "sulphites", "lupin"]

def has(name, kws): return any(re.search(r"\b" + re.escape(k), name, re.I) for k in kws)

def describe(short, tagline, sub, cat, ings):
    main = ", ".join(i for i in ings["primary"][:3])
    if main.lower() in (short.lower(), "chef's selection from this section"): main = ", ".join((ings["primary"] + ings["secondary"])[1:4]) or main
    if tagline: lead = tagline[0].upper() + tagline[1:]
    else: lead = short
    tmpl = {
     "soups": f"{lead}, simmered and served hot with fresh herbs. Made with {main}.",
     "pancakes": f"{lead}, cooked to order on a hot pan. Made with {main}.",
     "grilled-food": f"{lead}, cooked over the grill and served with seasonal garnish. Made with {main}.",
     "desserts": f"{lead}, a sweet finish to a Russian meal. Made with {main}.",
     "beverages": f"{lead}, prepared fresh at the bar. Made with {main}.",
     "traditional-dishes": f"{lead}, prepared in the traditional Russian way. Made with {main}.",
    }[cat]
    if "Platter" in short: tmpl = f"{lead}: an assortment for sharing, chosen by the kitchen from this section of the menu."
    if cat == "soups" and has(short, ["Okroshka", "Botvinya", "Kholodnik", "Svekolnik"]): tmpl = tmpl.replace("served hot", "served chilled")
    return tmpl

def build():
    items, seen_names = [], set()
    counters = {}
    for folder, cname, prefix, cid in CATS:
        counters[prefix] = 0
        for subf in SUB_ORDER[cid]:
            p = os.path.join(SRC, folder, subf)
            if (folder, subf) in SKIP_FOLDERS or not os.path.isdir(p): continue
            for f in sorted(os.listdir(p), key=str.lower):
                raw = os.path.splitext(f)[0]
                name = FIX.get(raw, raw)
                key = (cid, name.lower())
                if key in seen_names: continue  # same dish filed twice in one category
                seen_names.add(key)
                parts = [x.strip() for x in re.split(r"\s+-\s*", name, maxsplit=1)]
                short = parts[0]; tagline = parts[1] if len(parts) > 1 else ""
                m = re.match(r"(.+?) \((.+)\)$", short)
                if m and short not in RU_EXACT: pass
                counters[prefix] += 1
                mid = f"{prefix}-{counters[prefix]:04d}"
                base_ing, base_all, spice, prep, (pmin, pmax) = SUBBASE[subf]
                prim = []
                for k, v in KW_ING:
                    if has(name, [k]) and v not in prim:
                        if k == "Berry" and "mixed berries" in prim: continue
                        if k == "Cream" and has(name, ["Sour Cream", "Ice Cream"]): continue
                        if k == "Cheese" and has(name, ["Cottage Cheese", "Cheesecake"]) and not has(name, ["Ham and Cheese", "Cheese Blini", "Cheese-Filled", "Tomato and Cheese"]): continue
                        prim.append(v)
                if not prim:
                    if cid == "beverages" and "Juice" in name: prim = [short.replace(" Juice", "").lower()]
                    elif "Platter" in name: prim = ["chef's selection from this section"]
                    else: prim = [short.lower()]
                if cid == "beverages" and subf == "Milkshakes & Smoothies":
                    base_ing = ["milk", "ice cream"] if "Milkshake" in name else ["yogurt", "ice"]
                if cid == "beverages" and subf == "Fresh Juices": base_ing = []
                seasonings = []
                if cid in ("traditional-dishes", "soups", "grilled-food") or subf in ("Savory Pancakes",):
                    seasonings = ["salt", "black pepper"] + (["bay leaf"] if cid == "soups" else []) + (["sweet paprika"] if has(name, ["Paprika", "Caucasian", "Georgian", "Tandoor"]) else []) \
                                 + (["red chilli"] if has(name, ["Spicy", "Hot"]) else [])
                sauces, garnish = [], []
                if cid == "soups" and not has(name, ["Okroshka"]): garnish = ["smetana (sour cream)", "fresh dill"] if not has(name, ["Ukha", "Uha", "Fish", "Seafood", "Salmon", "Trout", "Pike", "Sturgeon", "Cod", "Mussel", "Prawn", "Crab", "Shrimp"]) else ["fresh dill", "lemon"]
                if has(name, ["Okroshka"]): sauces = ["kvass or kefir"]; garnish = ["fresh dill", "spring onion"]
                if cid == "grilled-food" and subf != "Grilled Vegetables": sauces = ["tkemali or tomato sauce"] if has(name, ["Shashlik", "Kebab", "Lamb"]) else ["garlic-herb sauce"]; garnish = ["pickled onion", "fresh herbs"]
                if subf in ("Dumplings & Stuffed Dishes", "Savory Pancakes", "Traditional Blini") and "smetana (sour cream)" not in prim: sauces = ["smetana (sour cream)"]
                if subf in ("Fruit & Berry Pancakes", "Chocolate & Sweet Pancakes"): garnish = ["powdered sugar"]
                if cid == "desserts": garnish = ["mint leaf"] if subf not in ("Traditional Sweets", "Traditional Sweet Breads") else []
                if cid == "traditional-dishes" and subf in ("Homemade Specialties", "Traditional Meat Dishes"): garnish = ["fresh herbs"]
                ings = {"primary": prim, "secondary": [b for b in base_ing if b not in prim], "spices": seasonings, "sauces": sauces, "garnish": garnish}
                text = name + " " + " ".join(sum(ings.values(), []))
                allergens = set(base_all)
                for a, kws in ALLERGEN_KW.items():
                    if kws and has(text, kws): allergens.add(a)
                if cid == "beverages" and subf in ("Fresh Juices", "Traditional & Herbal Teas", "Traditional Fruit Drinks", "Cold Refreshments"): allergens -= {"milk", "gluten", "eggs", "celery"}
                if "Milk Tea" in name or "Milk" in name and cid == "beverages": allergens.add("milk")
                if subf == "Grilled Vegetables" or subf in ("Fresh Juices",): allergens -= {"milk", "celery"}
                if "Butter" in name: allergens.add("milk")
                if cid != "soups" and not has(name, ["Stew", "Goulash"]): allergens.discard("celery")
                if "Platter" in name: allergens |= set(base_all)
                # food type
                nonveg = has(name, MEAT + FISH + SHELL + MOLL) or (subf in ("Meat-Based Soups", "Fish & Seafood Soups", "Traditional Meat Dishes", "Traditional Russian Shashlik", "Grilled Lamb Specialties", "Grilled Seafood", "Grilled Chicken Specialties"))
                if subf in ("Traditional Russian Soups",) and has(name, ["Borscht", "Shchi", "Solyanka", "Rassolnik", "Kulesh", "Gorokhovy", "Kapustnyak", "Platter", "Okroshka", "Lapsha", "Barley", "Ukha", "Uha", "Botvinya"]): nonveg = True
                if subf == "Grilled Vegetables": nonveg = False
                if has(name, ["Vegetarian"]): nonveg = False
                if "Shchi" in name and "Sorrel" in name: nonveg = True
                if subf == "Homemade Specialties" and not has(name, MEAT) and has(name, ["Buckwheat Kasha", "Draniki", "Cheese and Potato", "Mushroom", "Potato and Dill"]): nonveg = has(name, ["Chicken", "Pilaf"])
                if "Stuffed Bell Peppers" in name or "Cabbage Rolls" in name or "Family Feast" in name: nonveg = True
                if subf == "Traditional Salads" and not has(name, MEAT + FISH + SHELL + ["Olivier", "Stolichny", "Crab", "Platter"]): nonveg = False
                elif subf == "Traditional Salads": nonveg = True
                if has(name, ["Gelatin"]) : nonveg = True
                food_type = "non_vegetarian" if nonveg else "vegetarian"
                if food_type == "non_vegetarian" and "fish" not in allergens and has(name, FISH): allergens.add("fish")
                # spice
                sp = spice
                if cid in ("desserts", "beverages") or subf in ("Fruit & Berry Pancakes", "Chocolate & Sweet Pancakes", "Traditional Cheese Pancakes"): sp = "not_applicable"
                else:
                    if has(name, ["Extra Hot"]): sp = "extra_hot"
                    elif has(name, ["Spicy"]): sp = "hot"
                    elif has(name, ["Pepper Grilled", "Pepper-Crusted", "Paprika", "Tandoor", "Caucasian", "Georgian", "Seekh", "Lula", "Spicy Pepper"]): sp = "medium"
                    elif has(name, ["Solyanka", "Garlic", "Mustard"]): sp = "mild"
                    elif subf in ("Traditional Salads", "Traditional Pastries") or has(name, ["Kasha", "Vegetarian", "Cream", "Potato Leek"]): sp = "no_spice" if sp in ("no_spice", "very_mild") else sp
                if has(name, ["Vareniki with Cherry", "Vareniki with Strawberry", "Vareniki with Cottage"]): sp = "no_spice"
                # prep
                pr = prep
                if "Platter" in name: pr = "30–45 minutes" if cid != "grilled-food" else "45–60 minutes"
                if has(name, ["Whole", "Roast Duck", "Leg", "Shoulder", "Roast Pork", "Stuffed Meatloaf"]): pr = "45–60 minutes"
                if has(name, ["Pelmeni", "Vareniki", "Manti"]): pr = "15–20 minutes"
                # price (sample)
                h = sum(ord(c) for c in name) % 7
                price = pmin + round((pmax - pmin) * h / 6 / 10) * 10
                if "Platter" in name: price = round(pmax * 2.2 / 10) * 10
                if "Black Caviar" in name: price = 3900
                if "Red Caviar" in name: price = 990
                if has(name, ["Sturgeon"]): price = max(price, 890)
                diet = []
                if food_type == "vegetarian": diet.append("Vegetarian")
                if not ({"gluten"} & allergens): diet.append("No gluten ingredients")
                if not ({"milk"} & allergens): diet.append("Dairy-free")
                if food_type == "vegetarian" and not ({"milk", "eggs"} & allergens) and not has(text, ["honey", "Honey", "Medovik"]): diet.append("Vegan")
                ru = russian(name, short)
                img = f"images/food_items/{slug(folder)}/{slug(subf)}/{slug(raw)}.jpg"
                items.append({
                 "menu_id": mid, "dish_name": short, "subtitle": tagline, "russian_name": ru or "", "description": describe(short, tagline, subf, cid, ings),
                 "price": price, "currency": "RUB", "food_type": food_type, "spice_level": sp,
                 "ingredients": ings, "image_url": img, "allergens": [a for a in ALL_ALLERGENS if a in allergens],
                 "category": cid, "subcategory": slug(SUBNAME.get(subf, subf)), "preparation_time": pr,
                 "availability": "available", "pre_order_enabled": True, "dietary_information": diet,
                 "featured": False,
                })
    FEATURED = ["Pelmeni", "Borscht", "Beef Stroganoff", "Classic Russian Blini", "Beef Shashlik", "Medovik (Honey Cake)", "Cranberry Mors",
                "Olivier Salad", "Syrniki (Cheese Pancakes)", "Ukha", "Napoleon Cake (Russian Layered Pastry Cake)", "Golubtsy", "Chicken Kiev", "Red Caviar Blini"]
    for f in FEATURED:
        for it in items:
            if it["dish_name"] == f: it["featured"] = True; break
    cats = []
    for folder, cname, prefix, cid in CATS:
        subs = []
        for s in SUB_ORDER[cid]:
            sid = slug(SUBNAME.get(s, s))
            subs.append({"id": sid, "name": SUBNAME.get(s, s), "count": sum(1 for i in items if i["subcategory"] == sid and i["category"] == cid)})
        cats.append({"id": cid, "name": cname, "prefix": prefix, "image": f"images/category-{cid}.jpg", "subcategories": subs})
    return {"version": 1, "currency": "RUB", "categories": cats, "items": items}

if __name__ == "__main__":
    data = build()
    os.makedirs(os.path.join(OUT, "data"), exist_ok=True)
    js = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    open(os.path.join(OUT, "data", "menu.json"), "w").write(json.dumps(data, ensure_ascii=False, indent=1))
    open(os.path.join(OUT, "js", "menu-data.js"), "w").write("/* Generated by tools/build_menu.py from data/menu.json. Edit data/menu.json, then rebuild. */\nwindow.RESTO_MENU = " + js + ";\n")
    miss = [i["dish_name"] for i in data["items"] if not i["russian_name"]]
    print(len(data["items"]), "items;", len(miss), "without Russian name")
    print(miss)
