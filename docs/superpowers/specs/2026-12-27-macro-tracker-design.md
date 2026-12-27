# Macro tracker: design

**Intent.** A personal calorie and macro tracker for one person on one phone. Quick to log, easy to read, none of the bloat or paywalls of the big apps.

**Goals**
- Today: calories left up top, bars for protein, carbs and fat, food grouped by meal (Breakfast, Lunch, Dinner, Snacks). Flick back to previous days.
- Add food by barcode scan, search or recents. Enter grams or servings; macros show before saving.
- Missing or wrong food: type it in from the label once; it is saved with its barcode and wins over online data next time.
- Editable calorie and macro targets.
- Export and import everything as a file.

**Non-goals.** Accounts, sync, health integrations, streaks, social, exercise, weight tracking, recipes.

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
