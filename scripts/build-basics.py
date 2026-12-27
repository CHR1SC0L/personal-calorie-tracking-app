"""Builds src/data/basics.json from the UK Composition of Foods Integrated Dataset 2021.

Usage: python3 scripts/build-basics.py cofid.xlsx src/data/basics.json
Source: https://www.gov.uk/government/publications/composition-of-foods-integrated-dataset-cofid
"""
import json
import sys

import openpyxl

COLUMNS = {"Protein (g)": None, "Fat (g)": None, "Carbohydrate (g)": None, "Energy (kcal) (kcal)": None}


def value(v):
    """Tr is a trace, so 0. N (present, amount unknown) and blanks are unknown."""
    if v == "Tr":
        return 0
    try:
        n = float(v)
    except (TypeError, ValueError):
        return None
    n = round(n, 1)
    return int(n) if n == int(n) else n


rows = list(openpyxl.load_workbook(sys.argv[1], read_only=True)["1.3 Proximates"].iter_rows(values_only=True))
for name in COLUMNS:
    COLUMNS[name] = rows[0].index(name)
out, skipped, used = [], 0, set()
for r in rows[3:]:
    if not r[0] or not r[1]:
        continue
    protein, fat, carbs, kcal = (value(r[i]) for i in COLUMNS.values())
    if None in (protein, fat, carbs, kcal) or min(protein, fat, carbs, kcal) < 0:
        skipped += 1
        continue
    code = str(r[0])
    if code in used:  # the 2021 file gives aubergine and watercress the same code
        code += "-b"
    used.add(code)
    row = [code, " ".join(str(r[1]).split()), kcal, protein, carbs, fat]
    if str(r[3]).startswith("Q"):  # alcoholic drinks are published per 100 ml
        row.append("ml")
    out.append(row)
assert len({r[0] for r in out}) == len(out), "duplicate food codes"
with open(sys.argv[2], "w", encoding="utf-8") as f:
    f.write("[\n" + ",\n".join(json.dumps(r, ensure_ascii=False, separators=(",", ":")) for r in out) + "\n]\n")
print(len(out), "foods,", skipped, "skipped for unknown values")
