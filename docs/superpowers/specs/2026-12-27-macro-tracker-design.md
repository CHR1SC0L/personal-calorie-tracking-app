# Macro tracker: design

**Intent.** A personal calorie and macro tracker for one person on one phone. Quick to log, easy to read, none of the bloat or paywalls of the big apps.

**Goals**
- Today: calories left up top, bars for protein, carbs and fat, food grouped by meal (Breakfast, Lunch, Dinner, Snacks). Flick back to previous days.
- Add food by barcode scan, search or recents. Enter grams or servings; macros show before saving.
- Missing or wrong food: type it in from the label once; it is saved with its barcode and wins over online data next time.
- Editable calorie and macro targets.
- Export and import everything as a file.

**Non-goals.** Accounts, sync, health integrations, streaks, social, exercise logging beyond PRs.

**Anti-goals.** Showing invented or silently wrong numbers. Losing the log.

**Constraints**
- iPhone and Android, installable to the home screen, opens offline. Camera needs https.
- Barcode data: Open Food Facts, called from the phone. Search is rate-limited, so it runs after a short pause in typing (at most 8 a minute), or at once from the keyboard's search key. Typed words are also tried as the brand, and the last word can be half typed.
- Basics (banana, chicken breast): a bundled list from a published dataset, never numbers from memory.
- The log never leaves the phone.

**Approaches**
1. *Installable web app, data on the phone.* No store, no server, free hosting. Backup is manual. **Chosen.**
2. Web app plus login and database: works on several devices, more to build and run. Dropped: phone only.
3. Native app: best camera, but app store or cable installs. Dropped as overkill for personal use.

**Builder's calls**
- Vite, TypeScript, Preact; IndexedDB for storage; ZXing (WebAssembly, bundled) for scanning, because Safari has no built-in barcode reader.
- A log entry keeps its own copy of the food, so fixing a food later does not rewrite history.
- Energy is kcal. If only kJ is given, convert (kJ / 4.184). If energy or a macro is missing, the user is asked to fill it in.

## Added: target calculator

- Resting energy from Mifflin-St Jeor, times a conventional activity factor (1.2, 1.375, 1.55, 1.725). Adults only.
- Goal: lose fat (-500 kcal), maintain, build muscle (+250 kcal). A cut never goes under 1,500 kcal (men) or 1,200 kcal (women), and isn't offered below a BMI of 18.5.
- Protein for someone who lifts: 1.8 g per kg, or 2 g per kg when losing fat, within the ISSN's 1.4-2.0 range. Weight past a BMI of 30 isn't counted.
- Fat is 25% of calories; carbs are the rest. Every target can still be edited by hand.
- The details are saved on the phone and included in backups.

## Added: weight and PRs

- Tabs along the bottom: Food, Weight, PRs.
- Weight: one weigh-in a day, in kg or stone and pounds, with a line over time and the change over about a month. When it moves 2 kg from the weight the targets used, it offers to work them out again.
- PRs: sets of weight and reps for any named exercise, in kg. Heaviest wins, then more reps, then more sets. An empty weight means bodyweight. Whether a set was a record is worked out by date, so old sets can be added late.
- Both are kept on the phone and included in backups. Older backups still open.

## Added: quick add

- Logs a whole meal from its name and calories, for eating out. Macros are optional.
- A macro left empty counts as 0, and the day says its totals are too low because of it.
- The meal is saved as one portion, so it can be logged again or as half. Reusing the name updates it.

## Added: created meals

- Several foods and amounts, saved as one item and logged by the portion. Foods are picked with the same search and scanner.
- The meal keeps copies of its foods, so correcting a food later doesn't change it. Editing a meal doesn't change days already logged.
- A half-made meal is kept on the phone until it's saved or cleared.

## Added: last 7 days, and copying a meal

- Last 7 days: average calories and macros against the targets, a bar for each day, and the weight change over the same days. Only logged days count towards the average, and today is left out until it's over. Earlier weeks are one tap back.
- Copying: the add screen offers the last three different versions of that meal from the past 30 days. One tap copies all of it, with undo.

## Added: a second look

- Settings has two looks. "Barbell" is the default. "Price sticker" was the first. Barbell has its own layout, type, colours and navigation. The choice is remembered on the phone.
- Barbell shows the day's calories as plates on a bar, sized by the calories from each macro, with a marker at the target. A grey plate is calories the macros don't explain.
- Days are picked from a strip. A barbell lift's PR shows the plates for each side of a 20 kg bar.
- `src/barbell.css` holds its styles, all scoped to `data-look`. Both looks share every screen's logic.

## Added: photo estimates

- For a rough idea when eating out. The photo goes to the Claude app by hand; its reply is copied and pasted here. This app never sees the photo, needs no key and costs nothing extra.
- Off by default, with one switch at the bottom of settings. While it's off, nothing else mentions it.
- When on, settings has the message to send Claude, and the add screen has "Paste from Claude". That opens quick add filled in, so the numbers are always checked before they're saved.
- A reply without calories is refused. A macro Claude didn't give is left empty, never zero.
- Dropped: calling Claude from the app (needs a paid key kept on the phone), and MCP (needs a server holding the log).

## Added: basics you count

- Common basics such as eggs, bread, fruit and bacon are shown and logged by the piece: "2 eggs", not 100 g. Grams are one tap away.
- The weights are published ones: USDA household portions, and the usual weight printed on UK packs. They're listed with their sources in `src/data/pieces.ts`.
- Foods whose size varies a lot, such as a chicken breast, stay in grams.
- An amount that isn't a sensible count, such as 130 g of egg, is shown in grams.

## Added: photo scanner

- A second, separate switch at the bottom of Settings, off by default and not mentioned anywhere else until it's on. The Claude one stays.
- It runs NutriLens on the phone. Photos are never sent anywhere, and it works offline once downloaded.
- Switching it on downloads 11 MB from the NutriLens repo, pinned to one commit and checked file by file. Switching it off deletes it. The model isn't copied here because of its licence.
- A scan opens quick add filled in, with the foods and amounts it went by, and its next likeliest dishes to pick from. Nothing is saved until you add it.
- Carbs leave out fibre, as on UK labels.
- To move to a newer NutriLens: `python3 -I scripts/build-scan-foods.py <its folder>`, then copy the code again as `src/vendor/nutrilens/README.md` describes.

## Changed: a tidier add screen

- The photo options are icons at the top right of the add screen, each shown only when its switch is on.
- Creating meals moved to a "Your meals" page, opened from the Food screen. Saved meals can still be picked when adding food.
- With the photo scanner on, there's a camera button beside the barcode one on the main screen. It adds to the meal for the time of day, which can be changed before saving.
- Every camera button opens a camera screen with a shutter and a Library button. Back from the guess returns to the camera for another go.

## Added: targets for people who don't lift

- The calculator asks "Do you lift weights?". Details saved before this count as lifting, so nobody's targets change by themselves.
- No: protein is 1 g per kg at any age and goal. The UK minimum is 0.75, and 1.0-1.2 is advised past 65 (British Heart Foundation, ESPEN). Weight past a BMI of 30 still isn't counted. Fat is 30% of calories; carbs are the rest.
- The activity choices and goals are worded without the gym. How active you are has to be picked, not left on a default.

## Added: macros beside each meal

- Under a meal's calories on the main screen: P, C and F in whole grams. A plus after one means some of it wasn't entered; a question mark means none was.

## Changed: pale and crumpled barcodes

- Thin bars blur into each other when a pack is small on screen, soft or creased. Every other look is enlarged and lightly sharpened, using the red in the picture as shop scanners do. The looks between are plain, as before, so nothing that already scanned stops.
- It asks for up to 4K, and zooms to 2x on phones that allow it, because phones can't focus right up close.
- A number has to be read three times more than any other before it's trusted, so a misread bar doesn't become the wrong food.
