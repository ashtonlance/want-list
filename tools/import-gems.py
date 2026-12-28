"""Offline import of the Simplified Chinese Gem Pack checklists (2026-12-28).

Run from repo root with python3 tools/import-gems.py INPUT_DIR
Save TCGGuy's checklist JSON for each volume N as dataN in INPUT_DIR.
https://tcgguy.com/blogs/card-lists/pokemon-gem-pack-vol-{N}-card-list
https://cdn.shopify.com/s/files/1/0778/0515/8538/files/cbb{N}c-cards-v5.json
(Vol. 3 uses v6.) For announced cards, save the preliminary list as vol8:
https://pikapanda.nl/en/pages/gem-pack-vol-8-kaartlijst
See packs.ts for Pokémon China product notices. No artwork is redistributed.
"""
from html import unescape
import json
from pathlib import Path
import re
import sys

inputs = Path(sys.argv[1])
cdn = 'https://cdn.shopify.com/s/files/1/0778/0515/8538/files/'
rows = []

# Short visual descriptions of the patterns in the numbered images, not
# official finish names. The first three releases have different sequences.
def pattern(vol, number):
    group, i = int(number[:2]), int(number[3:5])
    if vol <= 3 and group >= (17, 10, 19)[vol - 1]:
        if number.endswith('/04'):
            return 'Logo stamp' if i < 4 else 'Full art'
        return 'Energy foil' if i <= 3 else 'Logo stamp'
    if vol == 1 and group >= 8:
        return ['Type', 'Poké Ball', 'Sparkle', 'Master Ball', 'Logo stamp'][i-1]
    if vol == 2:
        if i >= 13:
            return ['V', 'VMAX', 'Full art'][i-13]
        i = (i+1)//2
    finishes = ['Type', 'Poké Ball', 'Sparkle', 'Prism', 'Master Ball', 'Logo stamp']
    if vol == 1:
        finishes.insert(5, 'Shiny')
    return finishes[i-1] if i <= len(finishes) else 'Full art'


for vol, count in enumerate([115, 140, 136, 196, 196, 196, 196], 1):
    cards = json.loads((inputs / f'data{vol}').read_text())
    assert len(cards) == count
    for card in cards:
        h = unescape(card['h'])
        name, num, rarity = re.search(r'<figcaption><b>(.*?)</b><span>(.*?) · (.*?)</span>', h).groups()
        info = re.search(r'<small>(.*?)</small>', h)[1].split(' · ')
        artist = info.pop(0)[7:] if info[0].startswith('Illus. ') else ''
        url = re.search(r'<img src="([^"]+)"', h)[1]
        assert url.startswith(cdn)
        file = url[len(cdn):]
        digits = num[:5].replace(' ', '')
        assert re.fullmatch(rf'(cn[12]-)?cbb{vol}c-{digits}\.png\?width=360', file)
        finish = 'ex' if name.endswith(' ex') else pattern(vol, num)
        rows.append([str(vol), num, name, info[0], artist, rarity, finish, file])

previews = (inputs / 'vol8').read_text().split('data-pp-number="')[1:]
assert len(previews) == 11
for preview in previews:
    tile = unescape(preview.split('</li>')[0])
    num = tile[:2] + ' ' + tile[2:7]
    rarity = re.search('data-pp-rarity="([^"]+)"', tile)[1]
    name = re.search('data-pp-name>(.*?)</p>', tile)[1]
    zh = re.search('data-pp-chinese>(.*?)</span>', tile)[1]
    artist = tile.split('·</span> ')[-1].split('</p>')[0].strip()
    file = re.search('<img src="//pikapanda.nl/cdn/shop/files/([^"]+)"', tile)[1]
    assert re.fullmatch(rf'pp-cbb8c-[a-z]+-{tile[:4]}-07.png\?v=\d+&width=480', file)
    rows.append(['8', num, name, zh, artist, rarity, pattern(8, num), file])

# One compact row per printing so reviewed updates have a small diff.
out = Path('src/features/explore/gems/printings.json')
out.write_text('[\n' + ',\n'.join('  ' + json.dumps(r, ensure_ascii=False) for r in rows) + '\n]\n')
