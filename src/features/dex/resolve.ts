import aliases from "../explore/recs/species.json";
import facts from "./facts.json";

type Facts = [type: string, dm: number, hg: number, ability: string];
type Species = [id: number, slug: string, genus: string, forms: Record<string, Facts>];
export interface Entry {
  id: number;
  slug: string;
  name: string;
  genus: string;
  type: string;
  dm: number;
  hg: number;
  ability: string;
  form: string;
  baseOnly: boolean;
}
function key(s: string) {
  return s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/é/gu, "e")
    .replace(/♀/gu, "female")
    .replace(/♂/gu, "male")
    .replace(/[^\p{L}\p{N}]/gu, "");
}
const byName = new Map<string, Species>();
for (const row of facts as unknown as Species[]) {
  for (const alias of aliases[row[0] - 1] ?? []) if (alias) byName.set(key(alias), row);
}

const prefixes: Record<string, string> = {
  rain: "rainy",
  sunny: "sunny",
  "snow-cloud": "snowy",
  alolan: "alola",
  galarian: "galar",
  hisuian: "hisui",
  paldean: "paldea",
  "ice rider": "ice",
  "shadow rider": "shadow",
  "origin forme": "origin",
  "origin form": "origin",
  "crowned sword": "crowned",
  "crowned shield": "crowned",
  "white striped": "white-striped",
  "single strike": "single-strike",
  "rapid strike": "rapid-strike",
  bloodmoon: "bloodmoon",
  "dusk mane": "dusk",
  "dawn wings": "dawn",
  ultra: "ultra",
  black: "black",
  white: "white",
  primal: "primal",
  "wellspring mask": "wellspring-mask",
  "cornerstone mask": "cornerstone-mask",
  "hearthflame mask": "hearthflame-mask",
  "teal mask": "base",
  heat: "heat",
  wash: "wash",
  frost: "frost",
  mow: "mow",
  fan: "fan",
  "sky forme": "sky",
  "land forme": "base",
  mega: "mega",
  m: "mega",
  アローラ: "alola",
  ガラル: "galar",
  ヒスイ: "hisui",
  パルデア: "paldea",
  メガ: "mega",
  阿罗拉: "alola",
  伽勒尔: "galar",
  洗翠: "hisui",
  帕底亚: "paldea",
  超级: "mega",
};
const suffixes: Record<string, string> = {
  "snow-cloud": "snowy",
  sunny: "sunny",
  rain: "rainy",
  rainy: "rainy",
  snowy: "snowy",
  attack: "attack",
  defense: "defense",
  speed: "speed",
  normal: "base",
  therian: "therian",
  incarnate: "base",
  origin: "origin",
  altered: "base",
  sky: "sky",
  land: "base",
  hero: "hero",
  unbound: "unbound",
  resolute: "resolute",
  pirouette: "pirouette",
  blade: "blade",
  sandy: "sandy",
  trash: "trash",
  plant: "base",
  sensu: "sensu",
  "pa'u": "pau",
  "pom-pom": "pom-pom",
  baile: "base",
  midnight: "midnight",
  dusk: "dusk",
  midday: "base",
  combat: "paldea-combat-breed",
  blaze: "paldea-blaze-breed",
  aqua: "paldea-aqua-breed",
};
// Match whole names. Never treat a Pokémon mentioned in a Trainer name
// (Gengar Spirit Link, Eevee Bag, etc.) as the subject of the card.
function one(part: string): Entry | null {
  let name = part
    .trim()
    .replace(
      /\s+(?:\[.*?\]|\d+\/\d+|lv\.?\s*\d+|oversized|on the ball|east sea|west sea|with grey felt hat|-(?:BW)?\d+)$/iu,
      "",
    )
    .trim()
    .replace(/^unown\s+[a-z!?]$/iu, "Unown")
    .replace(
      /^(?:captain|cosplay|poncho-wearing|mischievous|swallowed up|hakama|firefighter|pretend (?:team skull|grunt|boss)|cool|mario|luigi) (pikachu|eevee|pichu|porygon)$/iu,
      "$1",
    )
    .replace(/^Pikachu Libre$/iu, "Pikachu")
    .replace(
      /^(?:.+?['’]s\s+|(?:shining|radiant|dark|light|armored|flying|surfing|detective|special delivery|birthday|ancient)\s+)+/iu,
      "",
    )
    .replace(
      /(?:[\s-]+|(?<=[^a-z]))(?:gx|ex|vmax|vstar|v-union|v|break|lv\.?\s*x|prime|legends?|δ|☆|★|star|◇|prism star)\s*$/iu,
      "",
    )
    .trim();
  let row = byName.get(key(name));
  if (!row) {
    name = name.replace(/\s+(?:g|gl|fb|c|e4|m|legend)$/iu, "").trim();
    row = byName.get(key(name));
  }
  let form = "base",
    label = "";
  if (!row) {
    for (const [prefix, f] of Object.entries(prefixes)) {
      const start = /^[a-z]/u.test(prefix) ? prefix + " " : prefix;
      if (!name.toLowerCase().startsWith(start)) continue;
      label = name.slice(0, prefix.length);
      form = f;
      name = name.slice(start.length).trim();
      if (f === "mega") {
        label = "Mega";
        const letter = /\s+([XYZ])$/iu.exec(name)?.[1];
        if (letter) {
          form += "-" + letter.toLowerCase();
          name = name.slice(0, -2);
          label += " " + letter.toUpperCase();
        }
      }
      break;
    }
    row = byName.get(key(name));
    if (!row) {
      const m = /^(.+?)\s+([\w'-]+)(?:\s+(?:forme?|style|cloak|breed))?$/iu.exec(name);
      if (m?.[1] && m[2] && suffixes[m[2].toLowerCase()]) {
        row = byName.get(key(m[1]));
        form = suffixes[m[2].toLowerCase()] ?? "base";
        label = name.slice(m[1].length + 1);
      }
    }
  }
  if (!row) return null;
  const [id, slug, genus, forms] = row;
  // A card saying only "Paldean Tauros" or "M Charizard" doesn't identify
  // the breed or Mega evolution. Clearly identify a species-level fallback.
  if (form === "single-strike" && slug === "urshifu") form = "base";
  if (form === "galar" && slug === "darmanitan") form = "galar-standard";
  if (form === "hisui" && slug === "basculin") form = "white-striped";
  if (form === "mega" && slug === "zygarde" && forms["complete-mega"]) form = "complete-mega";
  if (
    (form === "galar" && [862, 863, 864, 865, 866, 867].includes(id)) ||
    (form === "hisui" && [902, 903, 904].includes(id)) ||
    (form === "paldea" && id === 980) ||
    slug === "burmy"
  )
    form = "base";
  const variant = forms[form];
  const fields = variant ?? forms.base;
  const english = aliases[id - 1]?.[0];
  if (!fields || !english) return null;
  const [type, dm, hg, ability] = fields;
  const region: Record<string, string> = {
    alola: "Alolan",
    galar: "Galarian",
    hisui: "Hisuian",
    paldea: "Paldean",
    "galar-standard": "Galarian",
    "white-striped": "White-Striped",
  };
  const display = region[form] ?? label;
  return {
    id,
    slug,
    genus,
    type,
    dm,
    hg,
    ability,
    form,
    baseOnly: !variant,
    name:
      !variant || !display
        ? english
        : display.startsWith("Mega ")
          ? "Mega " + english + " " + display.slice(-1)
          : display + " " + english,
  };
}
export function entries(name: string): Entry[] {
  const title =
    name
      .normalize("NFKC")
      .split(/\s+[-–—]\s+/u)[0]
      ?.replace(/\s*\([^()]*\)/gu, "")
      .trim() ?? "";
  if (
    !title ||
    /\b(?:energy|trainer|spirit link|booster|pack|tin|box|sleeves|coin|pin|playmat|deck|jumbo lot)\b/iu.test(
      title,
    )
  )
    return [];
  const parts = title.split(/\s*[&＆]\s*/u).map(one);
  if (parts.some((p) => !p)) return [];
  return [...new Map(parts.flatMap((p) => (p ? [[p.name, p] as const] : []))).values()];
}
