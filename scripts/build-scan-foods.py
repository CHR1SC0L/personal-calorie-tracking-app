"""Builds src/data/scan-foods.json and src/data/scan-files.json for the photo scanner.

    python3 -I scripts/build-scan-foods.py <folder with NutriLens checked out>

The foods come from NutriLens' tables (MIT), which are mostly USDA FNDDS 2021-2023. Only the ones its camera can name
are kept. The model itself isn't copied: its licence isn't ours to pass on, so the app downloads it when asked.
"""
import hashlib, json, re, subprocess, sys
from pathlib import Path

repo = Path(sys.argv[1])
data = repo / 'app/public/data'
read = lambda name: json.loads((data / name).read_text())
core, library, usda = read('nutrition-db.json')['foods'], read('nutrition-library.json')['foods'], read('usda-foods.json')
table = {f'usda:{row[1]}': row for row in usda['foods']}
plate = {f['id']: f for f in read('plate-foods.json')}

# Portions nobody eats as one serving: a cubic inch, or a whole pie.
ODD = re.compile(r'inch|oz yields|any size|pie \(|bite size|bag')

def values(id):
    if id in table:
        name, _, _, amounts, portions = table[id]
        serving = next((g for label, g in portions if not ODD.search(label)), 100)
        return dict(zip(usda['nutrients'], amounts)), {'name': re.sub(r',? NFS\b', '', name), 'prior': {'servingG': serving}}
    f = library.get(id[4:]) if id.startswith('lib:') else core.get(id)
    return (f['per100g'], f) if f else (None, None)

ids = [*read('dishes.json')['foods'], *(v['id'] for v in read('vocabulary.json') if not v.get('nonFood')),
       *(f['id'] for f in read('plate.json')['foods']), *(f['id'] for f in read('close.json')['foods'])]
rows, missing = [], []
for id in dict.fromkeys(ids):
    p = plate.get(id)
    per, record = values(p['of'] if p else id)
    if not per or any(per.get(k) is None for k in ('kcal', 'protein', 'carbs', 'fat')):
        missing.append(id); continue
    serving = p['grams'] if p else (record.get('prior') or {}).get('servingG')
    rows.append([id, p['name'] if p else record['name'], serving, *(round(per.get(k) or 0, 2) for k in ('kcal', 'protein', 'carbs', 'fat', 'fiber'))])

out = Path(__file__).parent.parent / 'src/data'
(out / 'scan-foods.json').write_text('[\n' + ',\n'.join(json.dumps(r, ensure_ascii=False, separators=(',', ':')) for r in rows) + '\n]\n')

commit = subprocess.check_output(['git', '-C', str(repo), 'rev-parse', 'HEAD'], text=True).strip()
heads = [f'app/public/data/{n}.{e}' for n in ('dishes', 'plate', 'close', 'probe', 'label-embeddings') for e in ('json', 'bin')]
files = {}
for path in ['app/public/models/camera/model.bin', 'tools/engine/ort-wasm-simd-threaded.wasm', 'app/public/data/vocabulary.json', *heads]:
    b = (repo / path).read_bytes()
    files[path.split('/')[-1]] = [path, len(b), hashlib.sha256(b).hexdigest()]
(out / 'scan-files.json').write_text(json.dumps({'commit': commit, 'files': files}, indent=1) + '\n')
print(len(rows), 'foods, missing', missing, '; no serving', sum(r[2] is None for r in rows), ';', sum(f[1] for f in files.values()), 'bytes to download')
