"""Refresh local game facts with python3 tools/dex-facts.py. No game flavor text is imported."""
import csv
import io
import json
from pathlib import Path
import sys
from urllib.request import urlopen

# Source and license: https://github.com/PokeAPI/pokeapi/tree/acf7a9d3a061c6865648e8dc6ce970ae664962fc
REV = "acf7a9d3a061c6865648e8dc6ce970ae664962fc"
BASE = f"https://raw.githubusercontent.com/PokeAPI/pokeapi/{REV}/data/v2/csv/"
FEATURES = Path(__file__).resolve().parents[1] / "src/features"


def read(table):
    file = table + ".csv"
    if len(sys.argv) > 1:
        return list(csv.DictReader((Path(sys.argv[1]) / file).open(encoding="utf8")))
    with urlopen(BASE + file, timeout=30) as res:
        return list(csv.DictReader(io.StringIO(res.read().decode())))


names = {r["pokemon_species_id"]: r for r in read("pokemon_species_names") if r["local_language_id"] == "9"}
types = {r["id"]: r["identifier"].title() for r in read("types")}
abilities = {r["ability_id"]: r["name"] for r in read("ability_names") if r["local_language_id"] == "9"}
primary = {r["pokemon_id"]: abilities[r["ability_id"]] for r in read("pokemon_abilities") if r["slot"] == "1"}
typing = {}
for r in sorted(read("pokemon_types"), key=lambda t: int(t["slot"])):
    typing.setdefault(r["pokemon_id"], []).append(types[r["type_id"]])
aliases = json.loads((FEATURES / "explore/recs/species.json").read_text())
species = {s["id"]: s for s in read("pokemon_species")}
rows = {}
for p in read("pokemon"):
    sid, pid = p["species_id"], p["id"]
    slug = species[sid]["identifier"]
    default = p["is_default"] == "1"
    variant = p["identifier"].removeprefix(slug).strip("-")
    if not default and ("totem" in variant or "cap" in variant or "gmax" in variant):
        continue
    if names[sid]["name"] != aliases[int(sid) - 1][0]:
        raise ValueError("Update species aliases before regenerating " + slug)
    # Species id, URL slug, classification and game forms. Height in dm and weight in hg.
    facts = ["/".join(typing[pid]), int(p["height"]), int(p["weight"]), primary.get(pid, "")]
    row = rows.setdefault(int(sid), [int(sid), slug, names[sid]["genus"], {}])
    row[3]["base" if default else variant] = facts

assert len(rows) == len(aliases) and all("base" in r[3] for r in rows.values())
out = [json.dumps(rows[i], ensure_ascii=False, separators=(",", ":")) for i in sorted(rows)]
(FEATURES / "dex/facts.json").write_text("[\n" + ",\n".join(out) + "\n]\n")
