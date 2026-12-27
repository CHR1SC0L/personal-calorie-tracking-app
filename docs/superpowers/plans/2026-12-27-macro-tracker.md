# Macro Tracker Implementation Plan

**Goal:** An installable phone web app that logs food by barcode or search and shows calories and macros against targets.
**Architecture:** Pure logic in `src/lib` (tested with vitest), IndexedDB behind `src/lib/db.ts`, Preact screens in `src/ui`, a small service worker for offline use.
**Tech Stack:** Vite, TypeScript, Preact, idb, zxing-wasm.
**Spec:** `docs/superpowers/specs/2026-12-27-macro-tracker-design.md`

## Global Constraints
- Nutrients are stored per 100 g or 100 ml. Unknown is `null`, never 0.
- Online search only on submit (limit 10/min); product lookups 15/min.
- Entries snapshot their food. Days are local dates, `YYYY-MM-DD`.
- No nutrition numbers from memory: bundled basics come from a published dataset.

## Review Focus
1. Product with missing macros: user is asked to fill the gap; it is not logged as 0.
2. kJ-only product: converted, not shown as kcal.
3. App left open past midnight: "Today" moves to the new day.
4. Double tap on save: one entry.
5. Damaged or unrelated backup file: refused whole, existing log untouched.

## Tasks
- [x] 1. `nutrition.ts`, `dates.ts`, `barcode.ts`: scaling, totals, label sanity check, day keys, check digits.
- [x] 2. `off.ts`: `lookup(code)`, `search(text)`, `toDraft(product)`.
- [x] 3. `db.ts`, `backup.ts`: entries, foods, targets; validated atomic import.
- [x] 4. `basics.ts` and the bundled dataset.
- [x] 5. Screens: Today, Add, Food, FoodForm, Settings.
- [x] 6. Scanner with camera, torch and typed-barcode fallback.
- [x] 7. Offline worker, manifest, icons, Pages workflow, README.
- [x] 8. Browser test of the full flow, independent review, fixes.
