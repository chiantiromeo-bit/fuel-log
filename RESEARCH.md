# Food & Nutrition Tracker: Research Report

Researched on 2026-12-07. Everything here comes from official pages, data files or papers opened during this research, and each claim has a link. Anything that could not be confirmed is marked **UNVERIFIED**.

**Your setup:**
- **Device:** mostly an Android phone, installed as an app from Chrome. Windows computer for setup.
- **Tracking:** macros plus vitamins and minerals.
- **Kitchen scale:** none (yet).
- **Targets:** the app helps you set them.

---

## 0. Summary

1. **There's a 2026 edition of Health Canada's food database, the Canadian Nutrient File (CNF).**
   - It covers 5,993 foods and up to 173 nutrients, with French names.
   - It reflects Canadian fortification, such as vitamin D in milk.
   - This should be your #1 source.
2. **USDA FoodData Central** fills the gaps. It's public domain, and SR Legacy has 7,793 lab-based foods.
   - Its *branded* product data covers only the US and New Zealand, **not Canada**. So it won't help with barcodes from Canadian grocery stores.
3. **Canadian barcodes come from Open Food Facts.** It has about 131,700 products tagged Canada, entered by volunteers. Each one is quality-checked automatically before it's shown and gets a "Community" badge.
4. **Your Android phone can scan barcodes natively in Chrome.** No paid scanner is needed.
5. **AI photo calorie estimates are about 30–36% off on average** and consistently **under**-count big meals by 250–345 kcal. For an athlete, that's the dangerous direction. AI will only *suggest* food matches; numbers always come from the database.
6. **Without a scale, portion error is your biggest accuracy problem, bigger than any database difference.**
   - Cups and spoons can be off by 10–26%.
   - People eyeballing portions land within 10% of the real amount only 13–31% of the time.
   - A basic kitchen scale (about $15–25) is the single best upgrade.
7. **No API keys or paid services are needed.** Everything can be downloaded in bulk and used offline.

---

## 1. Comparison of data sources

| Source | What it covers | How accurate | License | How often updated | Role in the app |
|---|---|---|---|---|---|
| **Canadian Nutrient File 2026** (Health Canada) | 5,993 generic foods, up to 173 nutrients, English and French names, brand names in alternate names | **Lab-analyzed** (Canadian sampling) plus USDA data adjusted for Canadian fortification | Open Government Licence – Canada 2.0. You must not change nutrient values (rescaling to a serving is allowed). | About every few years. 2026 is the 14th edition (previous was 2015). | **Priority 1. "Verified" badge.** |
| **USDA Foundation Foods** (Oct 2026) | 424 foods with per-sample lab data, min/max/median | **Lab-analyzed**, the highest detail | Public domain (CC0) | Twice a year (April and October) | Priority 2. Verified. |
| **USDA SR Legacy** (2018, final) | 7,793 foods, about 644k nutrient values, 14.4k household portions, inedible-part (refuse) % | **Lab-analyzed or calculated**, with a derivation code on each value | CC0 | Frozen; final release April 2018 | Priority 2. Verified. |
| **USDA FNDDS 2021–2023** | Mixed dishes as eaten (for example "spaghetti with meat sauce") | **Calculated from recipes** using SR data | CC0 | Every 2 years | Priority 2b. Verified, with a "calculated" note. |
| **USDA Branded Foods** | Very large, but **US and New Zealand products only** | Manufacturer label data, rounded, legally ±20% | CC0 | Download twice a year; API monthly | **Not used**: no Canadian products. |
| **USDA Cooking Yields for Meat & Poultry** (2014) | Raw→cooked weight % by cut and cooking method | Measured | CC0 | Frozen | Raw/cooked toggle for meats. |
| **USDA Nutrient Retention Factors R6** (2007) | Vitamin and mineral losses during cooking, about 270 factors | Measured | CC0 | Frozen | Recipe math (optional). |
| **Open Food Facts** | About 131,700 products tagged Canada; full dump updated nightly | **Community-entered**, frequent mistakes (per-serving vs per-100 g, kJ vs kcal) | Database under ODbL, images under CC-BY-SA | Nightly | **Priority 4. "Community" badge**, auto-checked. |
| **Your own label entries** (camera/OCR + your confirmation) | Products not found anywhere else | As good as the label: rounded, legally ±20% | Yours | When you add them | Priority 3. "Label" badge. |
| **Restaurant data** (Subway Canada PDF; McDonald's/Tim Hortons web calculators) | Restaurant menu items | Company-published, mostly label-grade | Terms UNVERIFIED; fine for personal hand entry, not for scraping or redistribution | Varies | You add items by hand. "Label" badge with source link. |
| **Ciqual 2025** (France, ANSES) | 3,484 foods, 74 components, French and English names | Lab-based, but **French** products and fortification rules | Etalab 2.0 (open; credit required) | About yearly | **Optional**, off by default. CNF already has French names. |
| **Your custom foods** | Anything you type in | Unknown | Yours | — | Priority 5. "Custom" badge. |

Source pages:
- CNF 2026: https://open.canada.ca/data/en/dataset/1b6139bd-ed7e-4043-bc28-ff00e10f3109 and https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/nutrient-data/canadian-nutrient-file-about-us.html
- FDC downloads: https://fdc.nal.usda.gov/download-datasets/
- FDC update schedule: https://fdc.nal.usda.gov/data-documentation/
- FDC branded foods: https://fdc.nal.usda.gov/GBFPD_Documentation/
- Open Food Facts data: https://world.openfoodfacts.org/data
- Ciqual: https://doi.org/10.57745/RDMHWY

---

## 2. Health Canada Canadian Nutrient File (CNF) 2026

**Edition and format**
- **Edition:** 14th, "Canadian Nutrient File, 2026". Published 2026-05-14, last modified 2026-10-04.
- **Files:** CSV, with one zip of everything (`cnf_fcen_all-files-data_2026.zip`). The tables are food_name, food_source, cnf_food_group, nutrient_amount, nutrient_name, nutrient_source, measure_weight_conversion, measure_type and measure_name.

**New in 2026 compared with 2015**
- Food codes are the primary key.
- Alternate descriptions in English and French hold keywords and brand names (for example "Canada Dry").
- **Refuse, yield and conversion factors are merged into one file, `measure_weight_conversion`**, which gives grams per measure directly.
- No change or update files, so you download the whole database each time.

**What the values mean**
- Values are **per 100 g of edible portion**.
- **Missing values mean "unavailable", not zero.** This matches your "no data, not 0" rule.
- **Refuse** is the inedible part: seeds, bones, skin.
- **Yield** is raw→cooked edible weight. Health Canada warns that yields alone shouldn't be used to "cook by calculation", because nutrients are also lost in cooking.

**How it differs from USDA**
- Lab data comes from Canadian sampling (SNAP-CAN). New in 2026: cheese, chicken strips, cookies, crackers, flatbreads, frozen entrées, frozen pizza and plant-based drinks.
- Foods not sold in Canada are removed, and **fortification is adjusted to Canadian rules**.
- Each food links back to the USDA record through `USDA_NDB_Code`.
- So when the same food is in both, **CNF wins**, and the app hides the duplicate USDA entry.

**Online lookup service**
- Address: `https://food-nutrition.canada.ca/api/canadian-nutrient-file/`
- It still has the separate 2015-style refuse and yield endpoints, so it probably serves **2015 data (UNVERIFIED)**. → The app uses the 2026 CSVs, not this service.

**License**
- Open Government Licence – Canada 2.0.
- Required citation: "(Canadian Nutrient File, Health Canada, 2026)".
- Nutrient values may be rescaled but **not modified**.

**Sources**
- Users' Guide and Database Structure PDFs (2026), linked from the dataset page above.
- https://open.canada.ca/en/open-government-licence-canada
- API documentation: https://produits-sante.canada.ca/api/documentation/cnf-documentation-en.html

---

## 3. USDA FoodData Central (FDC)

**Downloads**

All paths below are relative to `https://fdc.nal.usda.gov`.

| Dataset | Version | File | Size (zip / unzipped) |
|---|---|---|---|
| Foundation (JSON) | Oct 2026 | `/fdc-datasets/FoodData_Central_foundation_food_json_2026-10-29.zip` | 681 KB / 9 MB |
| SR Legacy (CSV) | Apr 2018 | `/fdc-datasets/FoodData_Central_sr_legacy_food_csv_2018-04.zip` | 6.7 MB / 54 MB |
| FNDDS (JSON) | Oct 2024 | `/fdc-datasets/FoodData_Central_survey_food_json_2024-10-31.zip` | 3.7 MB listed (size figures look inconsistent; **UNVERIFIED**) |
| Branded (CSV) | Oct 2026 | `/fdc-datasets/FoodData_Central_branded_food_csv_2026-10-29.zip` | 452 MB / 3 GB (**skipping**) |

**⚠ The October 2026 Foundation *CSV* is broken.** When opened, the zip had no food.csv, food_nutrient.csv or food_portion.csv. The **JSON** version of the same release is complete (424 foods), so the build script uses the JSON.

**Nutrient IDs the app uses** (`nutrient.id`)

| Group | Nutrient | ID | Unit |
|---|---|---|---|
| Energy | Energy | 1008 | kcal |
| Energy | Energy, Atwater General | 2047 | kcal |
| Energy | Energy, Atwater Specific | 2048 | kcal |
| Macros | Protein | 1003 | g |
| Macros | Fat | 1004 | g |
| Macros | Carbohydrate by difference | 1005 | g |
| Macros | Total sugars | 2000 | g |
| Macros | Fiber | 1079 | g |
| Macros | Saturated fat | 1258 | g |
| Macros | Cholesterol | 1253 | mg |
| Minerals | Sodium | 1093 | mg |
| Minerals | Potassium | 1092 | mg |
| Minerals | Calcium | 1087 | mg |
| Minerals | Iron | 1089 | mg |
| Minerals | Magnesium | 1090 | mg |
| Minerals | Zinc | 1095 | mg |
| Vitamins | Vitamin D | 1114 | µg |
| Vitamins | Vitamin D | 1110 | IU |
| Vitamins | Vitamin C | 1162 | mg |
| Vitamins | Vitamin B12 | 1178 | µg |
| Vitamins | Folate DFE | 1190 | µg |
| Vitamins | Vitamin A RAE | 1106 | µg |

**Energy caveat for Foundation foods**
- USDA no longer shows nutrient 1008 (Energy) for Foundation foods.
- Of the 424 foods, 200 have only 2047 and 2048, 79 have only 2047, and **50 have no energy value at all**.
- The app uses 2048, then 2047, then 1008. If none exist, it shows "no data" rather than calculating its own number.

**Portions**
- `food_portion.gram_weight` gives grams per household measure.
- Example: 1 cup of raw rice = 185 g, while 1 cup of cooked rice = 158 g.

**Cooked versions are already in the data**
- Example: SR Legacy 171477 is "Chicken, broilers or fryers, breast, meat only, cooked, roasted".
- So the app links raw and cooked entries directly when both exist.

**License and API**
- License: public domain (CC0).
- Suggested citation: "U.S. Department of Agriculture, Agricultural Research Service. FoodData Central."
- The API needs a free data.gov key. The limit is 1,000 requests per hour, or 30 per hour with DEMO_KEY.
- **The app doesn't need the API**, because the bulk files contain everything.

**Sources**
- https://fdc.nal.usda.gov/download-datasets/
- https://fdc.nal.usda.gov/Foundation_Foods_Documentation/
- https://fdc.nal.usda.gov/api-guide/
- https://fdc.nal.usda.gov/GBFPD_Documentation/

---

## 4. Open Food Facts (OFF)

**API**
- Lookup address: `https://world.openfoodfacts.org/api/v3/product/{barcode}.json`
- v3 is current (v3.6, 2026-05). v3.5 changed the nutrition structure in a breaking way (it added a `nutrition.aggregated_set` with `per` and `source`).
- The app will request a fixed API version and handle both structures.

**Limits**
- **15 product lookups per minute** and 10 searches per minute. That's fine for one person.
- Search is not allowed for search-as-you-type.
- A `User-Agent` header of the form `AppName/Version (contact email)` is required.

**Bulk download**
- CSV: `https://static.openfoodfacts.org/data/en.openfoodfacts.org.products.csv.gz`, about 0.9 GB compressed and 9 GB uncompressed, updated nightly.
- Filter: `countries_tags` contains `en:canada`, which is about **131,744 products** (live count).
- The build script streams the file and keeps only the Canadian rows and the fields the app needs.

**Quality problems and how the app handles them**

Canadian Nutrition Facts tables are **per serving**, so mixing up per-serving and per-100 g values is the #1 risk. The build applies OFF's own checks:
- Calories must be within 0.7–1.3× of the calories calculated from protein, carbs and fat. A softer warning applies at ±15%.
- kJ must be 3.7–4.7× kcal, and kcal can't be larger than kJ.
- No nutrient can be over 105 g per 100 g, and energy can't exceed 3,911 kJ per 100 g.
- Serving sizes must be plausible.

Products that fail are hidden or flagged. Products whose nutrition facts are incomplete show "no data" for the missing nutrients.

OFF's own terms say the data "can contain errors".

**License (ODbL)**
- Credit wording: "Contains data from Open Food Facts, available under the Open Database License", with a link.
- Share-alike applies if a derived database is used publicly. → The derived Canadian subset is offered under ODbL with credit. That's free and simple.

**Sources**
- https://openfoodfacts.github.io/openfoodfacts-server/api/
- https://world.openfoodfacts.org/data
- https://world.openfoodfacts.org/terms-of-use
- OFF quality checks: https://github.com/openfoodfacts/openfoodfacts-server/blob/main/lib/ProductOpener/DataQualityFood.pm

---

## 5. How accurate apps handle the tricky parts

### Verified vs. user-submitted entries
- **Cronometer**
  - Shows the source of every entry. Its lab sources include NCCDB, USDA SR28 and CNF; label sources include UPC, Nutritionix and CRDB.
  - Its rule of thumb: an entry with 50 or fewer nutrients probably came from a label.
  - It fills in missing nutrients on branded items from a matching lab entry.
  - https://cronometer.com/blog/accurate-data-tips/
- **MacroFactor**: its "Common Foods" come only from research-grade databases, and users can't submit them. https://macrofactor.com/version-2-7-0/
- **MyFitnessPal**: a green check means reviewed; everything else was submitted by members.

**Studies**
- **Griffiths 2018:** five popular apps against a research database. Apps **under**-estimated by 7–41% on various nutrients, and only 78–83% of foods were close matches. The gap was partly due to user entries with missing nutrients. https://www.cambridge.org/core/journals/public-health-nutrition/article/assessment-of-the-accuracy-of-nutrient-calculations-of-five-popular-nutrition-tracking-applications/456D6CB0961D86CBEA2E868C52DF7ABF
- **Evenepoel 2020:** MyFitnessPal needed 2.8% of its entries removed as obvious errors before analysis. Sodium (ρ=0.53) and cholesterol (ρ=0.51) correlated only weakly with reference data. https://www.jmir.org/2020/10/e18237/

→ **Design:** show the source badge **and the nutrient count** on every food, so a 12-nutrient label entry is clearly different from a 150-nutrient CNF entry. Treat missing as "no data", never zero.

### Raw vs. cooked weights
Official cooking yields from the USDA Cooking Yields table (cooked weight as % of raw), https://ndownloader.figshare.com/files/43365402:

| Food | Cooking method | Yield |
|---|---|---|
| Chicken breast, meat and skin | Roasted | 72% |
| Chicken breast, meat and skin | Poached | 77% |
| Chicken thigh | Roasted | 69% |
| Ground beef, under 12% fat | Pan-broiled patty | 77% |
| Ground beef, under 12% fat | Crumbles | 69% |
| Ground beef, over 22% fat | Crumbles | 62% |

**Rice and pasta**
- The USDA tables have no official grain yield.
- The SR Legacy raw and cooked entries imply about 2.8× for white rice and about 2.35× for pasta. This is a ratio worked out from water content, so the app labels it "derived".
- Better: the app uses the **separate cooked entry** (for example "rice, white, long-grain, cooked") when you log cooked food.

**How the app works:** you say whether you weighed it raw or cooked, and the app picks the matching entry. If only one state exists, it converts using an official yield (CNF 2026 yield rows, then the USDA Cooking Yields table) and shows which yield it used. If no official yield exists, **no conversion is offered**, rather than a guess.

### Inedible parts (peels, bones)
- Nutrient values in CNF and SR are per 100 g of **edible portion**. Refuse % is stored separately.
- Example: a medium banana is 118 g edible. If you weigh it with the peel and log those grams, you over-count.
- → The app offers "weighed with peel/bone" where official refuse data exists, and subtracts it.

### Volume and serving conversions
- CNF and FDC store grams for each household measure, such as cup, tbsp, piece or "medium".
- Volume depends on the food's state. For example, 1 cup of sliced banana is 150 g, but 1 cup mashed is 225 g.
- **Measuring error with cups and spoons**
  - Measuring cups: a test by America's Test Kitchen (18 people, not peer-reviewed) found 1 cup of flour varied by up to 13%, or 26% when measured in a liquid cup. https://www.americastestkitchen.com/cooksillustrated/how-tos/5450-dry-versus-liquid-measuring-cups
  - Eyeballing portions: only 13–31% of estimates were within 10% of the true amount. https://pubmed.ncbi.nlm.nih.gov/33761165/
- → Since you have no scale, the app shows a small "≈ volume measure, ±15–25%" note on cup and spoon entries. Grams stay the stored unit.

### Recipes
- The FAO/INFOODS recommended "mixed method" works like this:
  1. Add up the raw ingredients.
  2. Optionally apply vitamin and mineral retention factors.
  3. Divide by the **measured cooked weight**.
- Source: https://www.fao.org/fileadmin/templates/food_composition/documents/Presentations/Food_Composition_-_Recipes_and_other_calculations.pdf
- Cronometer ("Set Cooked Recipe Weight") and MacroFactor ("Total Weight") do the same thing without retention factors.
- → The app uses that method, and retention factors (USDA R6) are an optional setting.
- Without a scale, you'd need the total cooked weight some other way, for example the empty pot's weight minus the full pot's weight. That's one more reason a scale helps.

### Label rounding and legal tolerance
- **Canadian rounding rules** (CFIA): https://inspection.canada.ca/en/food-labels/labelling/industry/nutrition-labelling/nutrition-facts-table#s13c4
  - Calories: nearest 5 kcal between 5 and 50, nearest 10 above 50.
  - Fat: 0.5 g steps below 5 g, 1 g steps above.
  - Sodium: nearest 5 mg between 5 and 140 mg, nearest 10 mg above.
  - Carbs, fibre and sugars: shown as 0 below 0.5 g.
  - Protein: never shown as 0.
  - A "0" for fat, calories or sodium is only allowed when the product meets the "free of" claim conditions.
- **Legal tolerance:**
  - Canada (CFIA compliance test) and the US (21 CFR 101.9(g)) both allow calories, fat, sodium and sugars to average up to **120%** of the label. There's no lower limit.
  - Protein, fibre and naturally occurring minerals must be at least **80%** of the label.
  - Source: https://inspection.canada.ca/en/food-labels/labelling/industry/nutrition-labelling/additional-information/compliance-test
- **Measured:** 24 snack foods averaged +4.3% calories over their labels. https://pubmed.ncbi.nlm.nih.gov/23505182/
- → "Label" entries store the label exactly as printed, and the app explains that labels are rounded and legally ±20%.

---

## 6. Barcode scanning on your phone

**Built-in scanner (BarcodeDetector)**
- **Supported in Chrome on Android** (version 158 and later) and Samsung Internet.
- Disabled by default on iPhone Safari, and not available in Firefox.
- Needs HTTPS.
- https://caniuse.com/mdn-api_barcodedetector and https://developer.mozilla.org/en-US/docs/Web/API/Barcode_Detection_API

**Libraries**

| Library | Status | Use? |
|---|---|---|
| **barcode-detector** (Sec-ant), built on ZXing-C++ | MIT, actively released (Nov) | ✅ **Chosen.** Same API as the native scanner, with a WebAssembly fallback. |
| @zxing/library | Maintenance mode only | No |
| html5-qrcode | Looking for new owners | No |
| Quagga2 | Maintained, but warns of false reads and mixing up EAN-13 and UPC-A | No |
| STRICH / Scandit | Paid, ~€99/mo or ~$1,000/yr | Only if the free option fails |

No independent benchmark compares these libraries on phones. We'll test with your own groceries.

**Reliability rules**
- Read EAN-13, EAN-8, UPC-A and UPC-E only.
- Require the same code in 2–3 frames in a row before accepting it.
- Validate the check digit.
- On a failed lookup, try both the 12-digit and 13-digit forms.
- Always offer typing the code by hand.

**Errors the app handles**
- Camera permission denied (shows how to re-enable it in Chrome).
- No camera found, or the camera is busy.
- Offline: barcode lookup falls back to the Canadian product data stored on your phone.

---

## 7. Reading labels from a photo (OCR)

- **Tesseract.js v7** runs on the phone and is free (Apache-2.0). It can read English and French together. https://github.com/naptha/tesseract.js
- **Its accuracy on nutrition labels is poor without help.** One thesis measured 55% after pre- and post-processing, and a 2022 paper called raw output "unacceptable". Canada's bilingual tables (for example "Lipides / Fat" on one row) make it harder.
  - https://repositorio-aberto.up.pt/bitstream/10216/83493/2/35406.pdf
  - https://www.scitepress.org/Papers/2022/108276/108276.pdf
- Open Food Facts' own label reader reaches 96% accuracy, but it needs Google Cloud's paid OCR service and a non-commercial-licensed model. https://huggingface.co/openfoodfacts/nutrition-extractor
- → **The app's plan:** Tesseract **pre-fills** a form shaped like the Canadian Nutrition Facts table. You check every number against the label, and the same calorie-vs-macro check runs before saving. It's saved with the "Label" badge.

---

## 8. AI photo and voice logging: how accurate is it?

| Study | What was tested | Result |
|---|---|---|
| Fridolfsson 2025, *Curr Dev Nutr* | GPT-4o, Claude 3.5 Sonnet and Gemini 1.5 Pro on 52 photos | Energy error ~**36%** (GPT and Claude). Gemini 64–110% off. Portions **underestimated**, more so as portions got larger. "Not suitable… in clinical or athletic settings." https://doi.org/10.1016/j.cdnut.2025.107556 |
| O'Hara 2025, *Nutrients* | ChatGPT-4 on 114 photos | Weight error 27.8%; underestimated 76% of the time. Large portions −34%. Vitamin D −100%. https://www.mdpi.com/2072-6643/17/4/607/htm |
| Rodríguez-Jiménez 2025, *Nutrients* | ChatGPT-5, 195 dishes | Photo only: 30.5% energy error and 52.9% fat error. **With an ingredient list: 13.9%.** https://www.mdpi.com/2072-6643/17/22/3613/htm |
| Charles 2026 (conference abstract, not peer-reviewed) | Cal AI, MyFitnessPal, Lose It!, Appediet; 102 controlled meals | **Under**-counted by 252–345 kcal per meal, about −33%. https://www.healio.com/news/primary-care/20260804/ai-photobased-calorietracking-tools-underestimate-them-by-33 |
| Isobe 2026, *Nutrients* | 10 dietitians vs. AI tools, 15 hospital meals | Dietitians beat every AI model. GPT-4o overestimated fat by +52%. https://www.mdpi.com/2072-6643/18/6/966/htm |

**Conclusion:**
- From photos, AI is wrong by about a third, and it is biased toward **under-counting large meals**.
- For a teen athlete, that's the riskiest direction: it hides under-fuelling.
- → AI may only *suggest* which foods are in the photo. Numbers come from database entries you confirm, and portions are guesses you adjust. Entries get an "Estimate" label.

**Voice**
- Chrome on Android supports speech-to-text (Web Speech API), but **the audio is usually processed on Google's servers** and doesn't work offline. https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API/Using_the_Web_Speech_API
- The app parses text like "200 g chicken breast and a cup of rice" with plain rules: number, unit, food. It searches the database and always shows the matches for you to confirm. No AI is needed for this.

---

## 9. Daily targets for an active teen athlete

These are **starting points to review with a sports dietitian or your doctor**, not medical advice. The app shows the source and the math for each number, and you can edit any of them.

### Energy (calories)
- Formula: Health Canada's 2023 equations for estimated energy needs, ages 14–18. They use age, height, weight, sex and activity level.
  - Male, "Active": −388.19 + 3.68·age + 12.66·height(cm) + 20.46·weight(kg) + 20
  - Female, "Active": −189.55 − 22.25·age + 11.74·height(cm) + 18.34·weight(kg) + 20
  - The other activity levels use the same structure with different numbers.
  - https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/dietary-reference-intakes/tables/equations-estimate-energy-requirement.html
- These equations aren't well validated for teen athletes. In one study, equations were 140–300 kcal off for teen soccer players. https://doi.org/10.1371/journal.pone.0244970
- → The app shows a **range** and suggests adjusting based on your weight trend and energy levels. It does **not** offer weight-loss or calorie-deficit targets.
- **Energy availability:** about 45 kcal per kg of lean mass per day is linked to normal health and growth. Below 30 is linked to health problems.
  - The 2023 IOC consensus on Relative Energy Deficiency in Sport (REDs), a health condition from not eating enough for your training, warns against strict cutoffs. It recommends body-composition testing under age 18 only for medical reasons. https://doi.org/10.1136/bjsports-2023-106994

### Macros (sports-nutrition guidelines from the AND, Dietitians of Canada and ACSM, 2016)
- **Protein:** 1.2–2.0 g per kg of body weight per day, spread through the day (about 0.3 g/kg after training and every 3–5 h).
- **Carbs, by training load:**

  | Training load | Carbs per day |
  |---|---|
  | Light | 3–5 g/kg |
  | Moderate (about 1 h/day) | 5–7 g/kg |
  | High (1–3 h/day) | 6–10 g/kg |

  → Targets change with the day type you set: **rest, training or meet day**.
- **Fat:** 25–35% of energy (Health Canada's healthy range).
- Source: https://cdn.shopify.com/s/files/1/0025/9365/2780/files/NutrAthleticPerf_AND_position_paper_2016.pdf

### Vitamins and minerals (Health Canada intake values, ages 14–18)

| Nutrient | Male | Female | Note |
|---|---|---|---|
| Fibre | 38 g | 26 g | |
| Calcium | 1300 mg | 1300 mg | Bone growth plus impact sports |
| **Iron** | 11 mg | **15 mg** | Watch closely for endurance runners |
| Vitamin D | 15 µg (600 IU) | 15 µg (600 IU) | Upper limit 100 µg |
| Magnesium | 410 mg | 360 mg | |
| Zinc | 11 mg | 9 mg | |
| Potassium | 3000 mg | 2300 mg | Adequate intake |
| Sodium | 1500 mg | 1500 mg | Chronic disease risk limit 2300 mg; athletes lose sodium in sweat |

- Macronutrients: https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/dietary-reference-intakes/tables/reference-values-macronutrients-dietary-reference-intakes-tables-2005.html
- Minerals: https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/dietary-reference-intakes/tables/reference-values-elements.html
- Vitamins: https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/dietary-reference-intakes/tables/reference-values-vitamins.html

To calculate your targets, the app will ask your age, sex, height and weight. These stay on your phone.

---

## 10. Recommended setup and data plan

### Architecture
```
Windows PC (one-time + whenever you update data)
  build script (Node.js) ──downloads──► CNF 2026 CSVs, USDA Foundation JSON, SR Legacy CSV,
                                        FNDDS JSON, USDA Cooking Yields CSV, Open Food Facts CSV (Canada only)
        │  checks + merges, keeps source + source ID on every value
        ▼
  foods.sqlite  (estimated 30–60 MB, compressed for download; UNVERIFIED until built)
        │
        ▼  published with the app as static files (free hosting, HTTPS)
Android phone (Chrome, "Add to Home screen")
  App on your phone: food database runs inside the app (SQLite) → search works offline
  YOUR log, recipes, targets, notes → stored only on the phone (browser storage)
  Export: CSV (and full backup file) whenever you want
```

**Stack**
- **Build script:** Node.js and TypeScript. One language for everything, so you only install Node.
- **App:**
  - Vite + TypeScript + Preact. Small and fast on a phone.
  - vite-plugin-pwa makes it installable and work offline.
  - SQLite in the browser (wa-sqlite or sql.js) holds the food database.
  - IndexedDB holds your personal log.
- **Search:**
  - SQLite full-text search with accent folding, so "pomme" and "pommé" match.
  - Trigram matching handles typos ("chiken brest").
  - English and French names and the CNF alternate names are all searchable.
- **Barcode:** barcode-detector, with its scanning code stored inside the app so it works offline.
- **OCR:** Tesseract.js, English and French, stored inside the app.
- **Charts:** a light charting library (uPlot or Chart.js).
- **Tests:** Vitest. 30+ foods are checked against official values. Each test records the source file and ID or the official web page.

### Where the app lives
Camera access requires HTTPS. **Recommended option:** free static hosting on **GitHub Pages** (or Cloudflare Pages).
- The website only contains the app code and the public food data.
- **Your food log never leaves your phone.**
- The alternative, running it from your PC on home Wi-Fi, needs HTTPS security certificates installed on your phone and only works at home. Not recommended.

### Which source wins when a food is in several databases
1. CNF 2026 → 2. USDA Foundation / SR Legacy (FNDDS for mixed dishes) → 3. Label (your confirmed label entries, restaurant data) → 4. Open Food Facts → 5. Custom.

- Duplicates are linked by `USDA_NDB_Code`.
- For a barcode, OFF is usually the only match, so its numbers are shown with the Community badge. The app suggests a Verified generic match next to it when one exists (for example, plain milk).

### Badges
| Badge | Meaning |
|---|---|
| **Verified** | Lab or official government database |
| **Label** | Printed label, or company-published restaurant data |
| **Community** | Open Food Facts, auto-checked |
| **Custom** | Something you typed in |
| **Estimate** | AI photo suggestion, adjusted by you |

### Updating the data
Re-run `npm run build-data`. It downloads the latest files, re-checks them and rebuilds the database. Updates suggested:
- Open Food Facts: monthly.
- USDA: April and October.
- CNF: when a new edition comes out.

---

## 11. Decisions needed from you before building

1. **Hosting:** GitHub Pages (free, needs a GitHub account; your log stays on your phone), OK?
2. **Photo logging:** the photo suggestions need an AI vision service. That means an API key and a small cost per photo. Since it's optional and only gives suggestions, I recommend **leaving it out for now** and adding it later if you want it. OK?
3. **Voice input:** Chrome's speech-to-text sends your audio to Google for processing. Use it, or keep typing only? Typed quick-logging works offline either way.
4. **Open Food Facts asks apps to include a contact email** in their requests. Use your email, or a generic app name only?
5. **Ciqual (French database):** leave it off? I recommend yes, because CNF already has French names and Canadian fortification.

**Not needed:** no USDA API key, no Health Canada key, no paid services.

## 12. Things that couldn't be confirmed (will be checked during the build)
- Exact size of the Canadian Open Food Facts subset, and how many products have complete nutrition facts.
- Whether Health Canada's online lookup service still serves 2015 data (not relied on).
- Exact sizes of the FNDDS download.
- The banana-peel refuse % (it will come from the CNF/SR files, not from memory).
- Restaurant terms of use (hand entry for personal use only; no scraping).
