"""Offline candidate groups for For You. Requires Pillow and the already
downloaded Gem checklist images (pass directory). No camera data or network.
Only groups the display. Never replaces images, IDs or prices.
"""
import json
import re
import runpy
import sys
from collections import defaultdict
from pathlib import Path

fingerprint = runpy.run_path('tools/scan-index.py')['fingerprint']
features = Path('src/features/scan/engine/faces.bin').read_bytes()
assert features.startswith(b'SCN1')
vectors = {int.from_bytes(features[i:i+4], 'little'): features[i+4:i+76]
           for i in range(4, len(features), 76)}
catalog = json.loads(Path('catalog.json').read_text())
base = Path('src/features/explore')
groups = defaultdict(list)

def add(key, name, artist, vector):
    if not vector or not artist or artist in ('—', 'Unknown'):
        return
    # Compare the interior illustration, away from rules, borders and foil.
    values = [v for b in vector for v in (b >> 4, b & 15)]
    crop = [values[y * 8 + x] for y in range(1, 6) for x in range(1, 7)]
    if max(crop) - min(crop) < 5:
        return
    colour = values[104:120]
    label = re.sub(r'\s+\(.*', '', name).lower(), artist.lower()
    # Complete linkage prevents drifting through a chain of lookalikes.
    for group in groups[label]:
        if all(sum((a-b)**2 for a,b in zip(crop,c)) <= 32 and
               sum((a-b)**2 for a,b in zip(colour,t)) <= 14 for _,c,t in group):
            group.append((key,crop,colour))
            return
    groups[label].append([(key,crop,colour)])

for row in catalog['cards']:
    if len(row)<7: continue
    pid,name,_,_,_,_,a,*_=row
    if a >= 0:
        add(pid,name,catalog['artists'][a],vectors.get(pid))
for v,num,name,_,artist,_,_,filename in json.loads((base/'gems/printings.json').read_text()):
    f=Path(sys.argv[1])/filename.split('?')[0]
    if f.exists():
        add(f"gem:CBB{v}C-{num[:5].replace(' ', '')}",name,artist,fingerprint(f))
rows = [[key for key,_,_ in g] for batches in groups.values() for g in batches if len(g)>1]
if len(rows)<1000 or not any(isinstance(i,str) for row in rows for i in row):
    raise SystemExit('Incomplete input')
(base/'recs/illustrations.json').write_text('[\n'+',\n'.join('  '+json.dumps(row) for row in rows)+'\n]\n')
print(len(rows),sum(map(len,rows)),sum(any(isinstance(i,str) for i in r) and any(isinstance(i,int) for i in r) for r in rows))
