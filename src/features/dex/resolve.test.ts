import { expect, it } from "vitest";
import aliases from "../explore/recs/species.json";
import { entries, summary } from "./notes";

it("resolves all English, Japanese and Simplified Chinese species aliases against the National Dex", () => {
  let checked = 0;
  for (const [i, row] of aliases.entries())
    for (const name of row) {
      if (!name) continue;
      const [e] = entries(name);
      if (e?.id !== i + 1 || !e.type || !summary(e) || !e.slug) throw Error(name);
      checked++;
    }
  expect(checked).toBe(3075);
});
it.each([
  ["Team Rocket’s Mewtwo ex - 231/182", 150, "Psychic"],
  ["Lillie's Clefairy ex (Special Illustration Rare)", 35, "Fairy"],
  ["M Charizard EX", 6, "Fire/Flying"],
  ["Mega Charizard X ex", 6, "Fire/Dragon"],
  ["Mega Gengar ex", 94, "Ghost/Poison"],
  ["Alolan Vulpix VSTAR", 37, "Ice"],
  ["ガラルニャース", 52, "Steel"],
  ["阿罗拉雷丘GX", 26, "Electric/Psychic"],
  ["Galarian Darmanitan V", 555, "Ice"],
  ["Shadow Rider Calyrex VMAX", 898, "Psychic/Ghost"],
  ["Cornerstone Mask Ogerpon ex", 1017, "Grass/Rock"],
  ["Hisuian Zoroark V", 571, "Normal/Ghost"],
  ["Paldean Wooper", 194, "Poison/Ground"],
  ["Captain Pikachu", 25, "Electric"],
  ["Mr. Mime", 122, "Psychic/Fairy"],
  ["Nidoran♀", 29, "Poison"],
  ["Nidoran♂", 32, "Poison"],
  ["Type: Null", 772, "Normal"],
  ["Toxapex", 748, "Poison/Water"],
])("keeps the species and game typing of %s", (name, id, type) => {
  expect(entries(name)[0]).toMatchObject({ id, type });
});
it("marks an unspecified form and keeps every member of a team", () => {
  expect(entries("M Charizard EX")[0]?.baseOnly).toBe(true);
  expect(entries("Paldean Tauros")[0]?.baseOnly).toBe(true);
  expect(entries("Arceus & Dialga & Palkia GX").map((e) => e.id)).toEqual([493, 483, 484]);
  expect(entries("Raichu & Alolan Raichu GX").map((e) => e.type)).toEqual(["Electric", "Electric/Psychic"]);
});
it.each([
  "Mewtwo Spirit Link",
  "Pikachu & Friends",
  "Lillie's Poké Doll",
  "Snorlax Doll",
  "Rotom Phone",
  "Double Colorless Energy",
  "Fire Energy",
  "Boss’s Orders (Gengar)",
  "Armor Fossil Shieldon",
  "Poké Ball",
  "Gengar & Unknown",
  "Eevee Bag",
  "Pikachu V Box",
])("declines non-Pokémon and ambiguous subjects like %s", (name) => {
  expect(entries(name)).toEqual([]);
});
