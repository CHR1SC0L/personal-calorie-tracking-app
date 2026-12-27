# Macros

A personal calorie and macro tracker for your phone. Scan a barcode or search, enter an amount, see what's left for the day.

**Work out my targets** turns your size, training and goal into daily calories and macros, with protein set for lifting.

The **Weight** and **PRs** tabs track weigh-ins and best lifts.

Everything you log stays on your phone. There's no account and no server. Use **Targets and backup** to save a copy.

## Put it on your phone

1. GitHub Pages needs this repository to be public, or a paid GitHub plan. In **Settings > Pages**, set **Source** to **GitHub Actions**. Then run the **Deploy** workflow from the **Actions** tab.
2. Open the site address on your phone.
3. iPhone: in Safari, tap Share, then **Add to Home Screen**. Android: in Chrome, open the menu, then **Add to Home screen**.

Log food from the home screen icon. On iPhone, the icon and the Safari tab keep separate logs.

An update shows up after you fully close and reopen the app.

## Work on it

```
npm install
npm run dev
npm test
npm run build
```

`scripts/build-basics.py` rebuilds the built-in food list (needs `openpyxl`).

## Food data

- What one egg, slice or apple weighs: [USDA FoodData Central](https://fdc.nal.usda.gov) (public domain) and UK packs on Open Food Facts. The sources are noted in `src/data/pieces.ts`.
- Packaged foods: [Open Food Facts](https://world.openfoodfacts.org), Open Database Licence. People add it by hand, so check anything that looks off.
- Basics: [UK Composition of Foods Integrated Dataset 2021](https://www.gov.uk/government/publications/composition-of-foods-integrated-dataset-cofid), © Crown copyright, Open Government Licence v3.0.
