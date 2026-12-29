import { existsSync, readFileSync } from "node:fs";
import { copyFile, mkdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import type { Plugin } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import { defineConfig } from "vitest/config";

const root = import.meta.dirname;

/** The Supabase project URL and public anon key live in config.js (the daily sync reads it too). */
function readSupabaseConfig(): { url: string; anonKey: string } {
  const src = readFileSync(resolve(root, "config.js"), "utf8");
  const url = /url:\s*"([^"]+)"/.exec(src)?.[1];
  const anonKey = /anonKey:\s*"([^"]+)"/.exec(src)?.[1];
  if (!url || !anonKey) throw new Error("config.js needs a Supabase url and anonKey");
  return { url, anonKey };
}

/**
 * catalog.json, prices.json, prices-history.json and art.bin sit at the repo root because the daily jobs
 * rewrite them there.
 * Serve them in dev and ship them next to the app in the build. art.bin is optional: picks work without it,
 * and it doesn't exist until the art workflow's first run.
 */
const DATA_FILES = ["catalog.json", "prices.json", "prices-history.json", "art.bin"];
const OPTIONAL_DATA = new Set(["art.bin"]);
const contentType = (name: string) =>
  name.endsWith(".json") ? "application/json" : "application/octet-stream";
function siteData(): Plugin {
  return {
    name: "want-list:site-data",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const name = DATA_FILES.find((f) => req.url?.split("?")[0]?.endsWith("/" + f));
        if (!name) {
          next();
          return;
        }
        readFile(resolve(root, name)).then(
          (body) => {
            res.setHeader("content-type", contentType(name));
            res.end(body);
          },
          (err: unknown) => {
            if (OPTIONAL_DATA.has(name)) {
              res.statusCode = 404;
              res.end();
            } else next(err);
          },
        );
      });
    },
    async generateBundle() {
      for (const fileName of DATA_FILES) {
        const path = resolve(root, fileName);
        if (OPTIONAL_DATA.has(fileName) && !existsSync(path)) continue;
        this.emitFile({ type: "asset", fileName, source: await readFile(path) });
      }
    },
  };
}

/**
 * GitHub Pages serves 404.html for unknown paths, so deep links still boot the app. The shared want list
 * also gets a real page at share/, so link previews in Messages and the like get a 200 rather than a 404.
 */
function spaFallback(): Plugin {
  let outDir = "dist";
  return {
    name: "want-list:spa-fallback",
    apply: "build",
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    async closeBundle() {
      await copyFile(resolve(outDir, "index.html"), resolve(outDir, "404.html"));
      await mkdir(resolve(outDir, "share"), { recursive: true });
      await copyFile(resolve(outDir, "index.html"), resolve(outDir, "share", "index.html"));
    },
  };
}

/** Base artwork for known alternate printings; exact images are still tried first. */
function baseArtworkMap(): Record<number, number> {
  type ArtRow = [number, string, number, string];
  type ArtSet = [name: string, language: number];
  const { cards, sets } = JSON.parse(readFileSync(resolve(root, "catalog.json"), "utf8")) as {
    cards: ArtRow[];
    sets: ArtSet[];
  };
  const exact = new Map<string, number[]>();
  for (const [pid, name, set, number] of cards) {
    const key = JSON.stringify([set, number, name]);
    const values = exact.get(key) ?? [];
    values.push(pid);
    exact.set(key, values);
  }
  const result: Record<number, number> = {};
  for (const [pid, name, set, number] of cards) {
    const [setName, language] = sets[set];
    const isAscendedHeroes = setName === "Ascended Heroes" && language === 0;
    const ballPattern = / \((?:master ball|pok[eé] ball)(?: pattern)?\)$/i;
    const ascendedPattern = / \((?:pok[eé] ball|friend ball|quick ball|dusk ball|love ball|team rocket|energy symbol pattern)\)$/i;
    const withoutFinish = name.replace(isAscendedHeroes ? ascendedPattern : ballPattern, "");
    if (withoutFinish === name) continue;

    // Some variants repeat their collector number in the title. Remove it only
    // if it matches this row, so a misleading title cannot choose another card.
    const embeddedNumber = / - (\d+)\/\d+$/.exec(withoutFinish);
    const base =
      embeddedNumber && /^\d+$/.test(number) && Number(embeddedNumber[1]) === Number(number)
        ? withoutFinish.slice(0, embeddedNumber.index)
        : withoutFinish;
    const linked = exact.get(JSON.stringify([set, number, base]));
    if (linked?.length === 1) result[pid] = linked[0];
  }
  // Verified replicas from Worlds decks, with original-set artwork only.
  Object.assign(result, {
    485083: 263857, // Choice Belt, Brilliant Stars 135/172
    637454: 263859, // Collapsed Stadium, Brilliant Stars 137/172
    637532: 272388, // Canceling Cologne, Astral Radiance 136/189
    // Same promo number and year, without the placement stamp.
    179435: 179429, // Champions Festival SM78, 2017
    198364: 198360, // Champions Festival SM231, 2019
    96484: 96390, // Champions Festival XY27, 2014
    199321: 199330, // Champions Festival XY176, 2016
    607999: 475428, // SVE Basic Lightning Energy 004, without the Pikachu #7 deck stamp
    152839: 126938, // Makuhita, same illustration and attacks as Sun & Moon 67/149
    98170: 84881, // Doublade, same illustration and attack as XY 84/146
    272298: 274359, // Astral Radiance Absol 097/189, non-holo deck reprint
    680245: 285254, // Lost Origin Finneon SWSH240, without the staff stamp
    607368: 285257, // Lost Origin Gengar SWSH241, without the staff stamp
    637299: 636622, // Japanese White Flare Druddigon 069/086, without Master Ball foil
    630284: 588800, // Japanese Potion SVM 130/175, same Ayaka Yoshida art in SVD 115/139
    630157: 567350, // Japanese Vileplume SVM 003/175, same Sekio art in SV4a 003/190
    692383: 566918, // Japanese Rika 128/SV-P, same GIDORA art in SV3a 060/062 without Gym stamp
    477605: 84424, // Worlds 2006 Hiroki Yano Copycat, original Team Rocket Returns 83/109 art
    479771: 84425, // Worlds 2008 Dylan Lefavour Copycat, original Dragon Frontiers 73/101 art
    479965: 90013, // Worlds 2009 Tsubasa Nakamura Toxicroak G, original DP41 Promo (not Platinum 40)
    480013: 83991, // Worlds 2010 Yuka Furusawa Broken Time-Space, original Platinum 104/127 art
    480704: 86436, // Worlds 2013 Jason Klaczynski Keldeo EX, original Boundaries Crossed 49/149 art
    480930: 87658, // Worlds 2014 Andrew Estrada Muscle Band, original XY 121/146 art
    // 2022 Worlds replicas retain their original English set/collector number. Never substitute another signature.
    484974: 234268, // Rapid Strike Urshifu VMAX, Battle Styles 88
    484975: 234267, // Rapid Strike Urshifu V, Battle Styles 87
    484976: 208355, // Inteleon (058), Sword & Shield Base Set 58
    484977: 241696, // Inteleon (043), Chilling Reign 43
    484978: 208353, // Drizzile, Sword & Shield Base Set 56
    484979: 241694, // Sobble, Chilling Reign 41
    484980: 234172, // Octillery, Battle Styles 37
    484981: 234168, // Remoraid, Battle Styles 36
    484982: 263741, // Manaphy, Brilliant Stars 41
    484983: 246705, // Medicham V, Evolving Skies 83
    484984: 234147, // Rapid Strike Energy, Battle Styles 140
    484989: 263855, // Boss's Orders [Cyrus], Brilliant Stars 132
    484992: 234145, // Tower of Waters, Battle Styles 138
    484993: 213272, // Scoop Up Net, Rebel Clash 165
    484994: 208489, // Evolution Incense, Sword & Shield Base Set 163
    485001: 272398, // Hisuian Heavy Ball, Astral Radiance 146
    485002: 208500, // Ordinary Rod, Sword & Shield Base Set 171
    485005: 234143, // Tool Jammer, Battle Styles 136
    485008: 272240, // Origin Forme Palkia VSTAR, Astral Radiance 40
    485010: 272239, // Origin Forme Palkia V, Astral Radiance 39
    485012: 208355, // Inteleon (058), Sword & Shield Base Set 58
    485013: 208353, // Drizzile, Sword & Shield Base Set 56
    485014: 241694, // Sobble, Chilling Reign 41
    485015: 241701, // Ice Rider Calyrex VMAX, Chilling Reign 46
    485016: 241698, // Ice Rider Calyrex V, Chilling Reign 45
    485018: 263741, // Manaphy, Brilliant Stars 41
    485023: 263855, // Boss's Orders (Cyrus), Brilliant Stars 132
    485029: 241851, // Path to the Peak, Chilling Reign 148
    485030: 213280, // Training Court, Rebel Clash 169
    485031: 208489, // Evolution Incense, Sword & Shield Base Set 163
    485035: 213259, // Capacious Bucket, Rebel Clash 156
    485036: 263857, // Choice Belt, Brilliant Stars 135
    485037: 213272, // Scoop Up Net, Rebel Clash 165
    485039: 253091, // Battle VIP Pass, Fusion Strike 225
    485044: 257279, // Arceus VSTAR, Brilliant Stars 123
    485045: 257275, // Arceus V, Brilliant Stars 122
    485046: 250305, // Flying Pikachu VMAX, Celebrations 7
    485047: 250304, // Flying Pikachu V, Celebrations 6
    485048: 272285, // Hisuian Decidueye VSTAR, Astral Radiance 84
    485049: 263846, // Bibarel, Brilliant Stars 121
    485050: 263845, // Bidoof, Brilliant Stars 120
    485051: 219406, // Crobat V, Darkness Ablaze 104
    485052: 263740, // Lumineon V, Brilliant Stars 40
    485053: 246857, // Pumpkaboo, Evolving Skies 76
    485054: 257307, // Double Turbo Energy, Brilliant Stars 151
    485057: 213282, // Capture Energy, Rebel Clash 171
    485058: 263855, // Boss's Orders (Cyrus), Brilliant Stars 132
    485062: 241851, // Path to the Peak, Chilling Reign 148
    485065: 208489, // Evolution Incense, Sword & Shield Base Set 163
    485066: 208516, // Switch, Sword & Shield Base Set 183
    485067: 253275, // Mew VMAX, Fusion Strike 114
    485068: 253274, // Mew V, Fusion Strike 113
    485069: 253333, // Genesect V, Fusion Strike 185
    485070: 253308, // Meloetta, Fusion Strike 124
    485071: 246857, // Pumpkaboo, Evolving Skies 76
    485072: 253127, // Fusion Strike Energy, Fusion Strike 244
    485073: 257307, // Double Turbo Energy, Brilliant Stars 151
    485074: 263855, // Boss's Orders (Cyrus), Brilliant Stars 132
    485076: 219285, // Rose Tower, Darkness Ablaze 169
    485077: 253091, // Battle VIP Pass, Fusion Strike 225
    485078: 253100, // Cram-o-matic, Fusion Strike 229
    485079: 253111, // Power Tablet, Fusion Strike 236
    485081: 223064, // Rotom Phone, Champion's Path 64
    485085: 208516, // Switch, Sword & Shield Base Set 183
    485086: 241828, // Echoing Horn, Chilling Reign 136
    // 2023 Worlds replicas: same illustration on the original English printing.
    541766: 451396, // Lugia VSTAR, Silver Tempest 139
    541767: 450289, // Lugia V, Silver Tempest 138
    541768: 450294, // Archeops, Silver Tempest 147
    541769: 263740, // Lumineon V, Brilliant Stars 40
    541770: 284068, // Snorlax, Lost Origin 143/196
    541772: 246857, // Pumpkaboo, Evolving Skies 76
    541773: 451645, // Radiant Tsareena, Silver Tempest 16
    541774: 276980, // Slaking V, Pokemon GO 58
    541775: 272377, // Wyrdeer V, Astral Radiance 134
    541783: 497557, // Iono, Paldea Evolved 185
    541791: 263859, // Collapsed Stadium, Brilliant Stars 137
    541792: 241851, // Path to the Peak, Chilling Reign 148
    541793: 451801, // Capturing Aroma, Silver Tempest 153
    541795: 263870, // Ultra Ball, Brilliant Stars 150
    541797: 534446, // Nest Ball, Paldean Fates 084/091
    541799: 257307, // Double Turbo Energy, Brilliant Stars 151
    541801: 497563, // Jet Energy, Paldea Evolved 190
    541802: 284108, // Gift Energy, Lost Origin 171
    541803: 497567, // Therapeutic Energy, Paldea Evolved 193
    541804: 451817, // V Guard Energy, Silver Tempest 169
    541809: 253275, // Mew VMAX, Fusion Strike 114
    541810: 253274, // Mew V, Fusion Strike 113
    541811: 253333, // Genesect V, Fusion Strike 185
    541812: 253308, // Meloetta, Fusion Strike 124
    541813: 253158, // Oricorio, Fusion Strike 42
    541814: 253127, // Fusion Strike Energy, Fusion Strike 244
    541815: 257307, // Double Turbo Energy, Brilliant Stars 151
    541818: 497557, // Iono, Paldea Evolved 185
    541819: 253110, // Judge, Fusion Strike 235
    541820: 284093, // Lost City, Lost Origin 161
    541821: 246769, // Crystal Cave, Evolving Skies 144
    541822: 241851, // Path to the Peak, Chilling Reign 148
    541823: 253091, // Battle VIP Pass, Fusion Strike 225
    541824: 253100, // Cram-o-matic, Fusion Strike 229
    541825: 253111, // Power Tablet, Fusion Strike 236
    541826: 263870, // Ultra Ball, Brilliant Stars 150
    542035: 451804, // Forest Seal Stone, Silver Tempest 156
    542036: 263857, // Choice Belt, Brilliant Stars 135
    542037: 284094, // Lost Vacuum, Lost Origin 162
    542038: 534446, // Nest Ball, Paldean Fates 084/091
    542039: 272406, // Switch Cart, Astral Radiance 154
    542040: 284084, // Box of Disaster, Lost Origin 154
    542041: 234117, // Escape Rope, Battle Styles 125
    542042: 488088, // Pal Pad, Scarlet & Violet Base Set 182
    542043: 487951, // Gardevoir ex, Scarlet & Violet Base Set 86
    542044: 241722, // Gardevoir, Chilling Reign 61
    542045: 451722, // Kirlia, Silver Tempest 68
    542046: 241721, // Kirlia (060/198), Chilling Reign 060/198
    542047: 272261, // Ralts (060/189/), Astral Radiance 060/189
    542048: 451721, // Ralts (067/195/), Silver Tempest 067/195
    542050: 263741, // Manaphy, Brilliant Stars 41
    542051: 250309, // Mew, Celebrations 11
    542052: 272246, // Radiant Greninja, Astral Radiance 46
    542055: 497565, // Reversal Energy, Paldea Evolved 192
    542056: 497557, // Iono, Paldea Evolved 185
    542060: 263859, // Collapsed Stadium, Brilliant Stars 137
    542061: 253091, // Battle VIP Pass, Fusion Strike 225
    542064: 263870, // Ultra Ball, Brilliant Stars 150
    542065: 241835, // Fog Crystal, Chilling Reign 140
    542066: 107267, // Super Rod, XY - BREAKthrough 149
    542067: 451804, // Forest Seal Stone, Silver Tempest 156
    542068: 284094, // Lost Vacuum, Lost Origin 162
    542069: 488088, // Pal Pad, Scarlet & Violet Base Set 182
    542071: 283946, // Sableye, Lost Origin 70
    542072: 283924, // Cramorant, Lost Origin 50
    542073: 247298, // Dragonite V, Sword & Shield Promo Cards SWSH154
    542074: 250298, // Kyogre, Celebrations 3
    542075: 263741, // Manaphy, Brilliant Stars 41
    542076: 272246, // Radiant Greninja, Astral Radiance 46
    542077: 263754, // Raikou V, Brilliant Stars 48
    542081: 284085, // Colress's Experiment, Lost Origin 155
    542082: 241844, // Klara, Chilling Reign 145
    542083: 276996, // PokeStop, Pokemon GO 68
    542084: 253091, // Battle VIP Pass, Fusion Strike 225
    542085: 234117, // Escape Rope, Battle Styles 125
    542086: 282257, // Mirage Gate, Lost Origin 163
    542087: 272406, // Switch Cart, Astral Radiance 154
    542088: 488087, // Nest Ball, Scarlet & Violet Base Set 181
    542090: 451804, // Forest Seal Stone, Silver Tempest 156
    542091: 284094, // Lost Vacuum, Lost Origin 162
    542092: 241828, // Echoing Horn, Chilling Reign 136
    542093: 272398, // Hisuian Heavy Ball, Astral Radiance 146
    542094: 488088, // Pal Pad, Scarlet & Violet Base Set 182
    557125: 107267, // Super Rod, XY - BREAKthrough 149
    637455: 451801, // Capturing Aroma, Silver Tempest 153
    637465: 497563, // Jet Energy, Paldea Evolved 190
    682917: 263740, // Lumineon V, Brilliant Stars 40
    696117: 497548, // Choice Belt, Paldea Evolved 176
    // 2024 Worlds replicas: same illustration on the original English printing.
    637513: 542853, // Roaring Moon, Temporal Forces 109
    637514: 542822, // Flutter Mane, Temporal Forces 78
    637515: 542841, // Great Tusk, Temporal Forces 97
    637516: 542662, // Explorer's Guidance, Temporal Forces 147
    637517: 542651, // Ancient Booster Energy Capsule, Temporal Forces 140
    637518: 542674, // Prime Catcher, Temporal Forces 157
    637519: 542674, // Prime Catcher, Temporal Forces 157
    637520: 542677, // Rescue Board, Temporal Forces 159
    637521: 542674, // Prime Catcher, Temporal Forces 157
    637522: 542664, // Future Booster Energy Capsule, Temporal Forces 149
    637523: 560348, // Fezandipiti ex, Shrouded Fable 38
    637524: 560372, // Night Stretcher, Shrouded Fable 61
    637525: 560348, // Fezandipiti ex, Shrouded Fable 38
    637526: 560358, // Kyurem, Shrouded Fable 047/064
    637527: 560348, // Fezandipiti ex, Shrouded Fable 38
    637528: 560368, // Colress's Tenacity, Shrouded Fable 57
    637529: 272246, // Radiant Greninja, Astral Radiance 46
    637530: 272391, // Dark Patch, Astral Radiance 139
    637531: 272398, // Hisuian Heavy Ball, Astral Radiance 146
    637533: 272407, // Temple of Sinnoh, Astral Radiance 155
    637534: 272246, // Radiant Greninja, Astral Radiance 46
    637535: 272406, // Switch Cart, Astral Radiance 154
    637536: 272388, // Canceling Cologne, Astral Radiance 136
    637537: 272392, // Energy Loto, Astral Radiance 140
    637538: 523851, // Professor Sada's Vitality, Paradox Rift 170
    637540: 523841, // Counter Catcher, Paradox Rift 160
    637541: 523844, // Earthen Vessel, Paradox Rift 163
    637542: 523706, // Iron Hands ex, Paradox Rift 70
    637543: 523666, // Iron Bundle, Paradox Rift 56
    637544: 523861, // Techno Radar, Paradox Rift 180
    637545: 523844, // Earthen Vessel, Paradox Rift 163
    637546: 523860, // Technical Machine: Turbo Energize, Paradox Rift 179
    637548: 497562, // Superior Energy Retrieval, Paldea Evolved 189
    637549: 497560, // Super Rod, Paldea Evolved 188
    637550: 497590, // Squawkabilly ex, Paldea Evolved 169
    637551: 497557, // Iono, Paldea Evolved 185
    637553: 497562, // Superior Energy Retrieval, Paldea Evolved 189
    637554: 497560, // Super Rod, Paldea Evolved 188
    637555: 497590, // Squawkabilly ex, Paldea Evolved 169
    637559: 497557, // Iono, Paldea Evolved 185
    637560: 488087, // Nest Ball, Scarlet & Violet Base Set 181
    637561: 488092, // Pokegear 3.0, Scarlet & Violet Base Set 186
    637563: 488074, // Defiance Band, Scarlet & Violet Base Set 169
    637564: 488007, // Hawlucha, Scarlet & Violet Base Set 118
    637565: 475423, // Professor's Research, Scarlet & Violet Base Set 189/198
    637567: 488087, // Nest Ball, Scarlet & Violet Base Set 181
    637568: 488078, // Energy Switch, Scarlet & Violet Base Set 173
    637569: 488102, // Switch, Scarlet & Violet Base Set 194
    637570: 475420, // Miraidon ex, Scarlet & Violet Base Set 81
    637571: 475423, // Professor's Research, Scarlet & Violet Base Set 189/198
    637572: 488075, // Electric Generator, Scarlet & Violet Base Set 170
    637573: 488087, // Nest Ball, Scarlet & Violet Base Set 181
    637575: 488081, // Judge, Scarlet & Violet Base Set 176
    637576: 488089, // Penny, Scarlet & Violet Base Set 183
    637577: 488092, // Pokegear 3.0, Scarlet & Violet Base Set 186
    637578: 488073, // Crushing Hammer, Scarlet & Violet Base Set 168
    637579: 488093, // Pokemon Catcher, Scarlet & Violet Base Set 187
    637580: 550207, // Secret Box, Twilight Masquerade 163
    637581: 550069, // Teal Mask Ogerpon ex, Twilight Masquerade 25
    637582: 550174, // Dragapult ex, Twilight Masquerade 130
    637583: 550185, // Bloodmoon Ursaluna ex, Twilight Masquerade 141
    637584: 550121, // Iron Thorns ex, Twilight Masquerade 77
    637585: 451788, // Regidrago V, Silver Tempest 135
    637586: 451395, // Regidrago VSTAR, Silver Tempest 136
    637587: 451804, // Forest Seal Stone, Silver Tempest 156
    637588: 284059, // Hisuian Goodra VSTAR, Lost Origin 136
    637590: 284094, // Lost Vacuum, Lost Origin 162
    637591: 284093, // Lost City, Lost Origin 161
    637592: 516566, // Mew ex, Scarlet & Violet 151 151
    637593: 516566, // Mew ex, Scarlet & Violet 151 151
    637594: 516723, // Giovanni's Charisma, Scarlet & Violet 151 161
    637595: 509788, // Town Store, Obsidian Flames 196
    637596: 509778, // Arven, Obsidian Flames 186
    637597: 509778, // Arven, Obsidian Flames 186
    637598: 263740, // Lumineon V, Brilliant Stars 40
    637599: 263754, // Raikou V, Brilliant Stars 48
    637600: 257307, // Double Turbo Energy, Brilliant Stars 151
    637601: 257307, // Double Turbo Energy, Brilliant Stars 151
    637602: 276996, // PokeStop, Pokemon GO 68
    637603: 276954, // Zapdos, Pokemon GO 029/078
    641172: 475423, // Professor's Research, Scarlet & Violet Base Set 189/198
    641173: 542674, // Prime Catcher, Temporal Forces 157
    642092: 451395, // Regidrago VSTAR, Silver Tempest 136
    642093: 550121, // Iron Thorns ex, Twilight Masquerade 77
    642094: 542853, // Roaring Moon, Temporal Forces 109
    642095: 475420, // Miraidon ex, Scarlet & Violet Base Set 81
    647063: 523844, // Earthen Vessel, Paradox Rift 163
    647064: 488088, // Pal Pad, Scarlet & Violet Base Set 182
    // Additional verified originals for Worlds prints missing their signed scans.
    534467: 90260, // 2010 Worlds Uxie, Legends Awakened 43
    534491: 87751, // 2010 Worlds Night Maintenance, Secret Wonders 120
    690647: 83763, // 2010 Worlds Bebe's Search, Rising Rivals 89
    514538: 89721, // 2012 Worlds Switch, Black and White 104
    492140: 91234, // 2016 Worlds Startling Megaphone, XY - Flashfire 97
    497147: 117886, // 2016 Worlds Ultra Ball, XY - Fates Collide 113
    541771: 284018, // 2023 Worlds Drapion V, Lost Origin 118
    541782: 497544, // 2023 Worlds Boss's Orders, Paldea Evolved 172
    542049: 283953, // 2023 Worlds Cresselia, Lost Origin 74
    542059: 497541, // 2023 Worlds Artazon, Paldea Evolved 171
    542070: 283960, // 2023 Worlds Comfey, Lost Origin 79
    637547: 497544, // 2024 Worlds Boss's Orders, Paldea Evolved 172
    637552: 497544, // 2024 Worlds Boss's Orders, Paldea Evolved 172
    637556: 497544, // 2024 Worlds Boss's Orders, Paldea Evolved 172
    637557: 497545, // 2024 Worlds Bravery Charm, Paldea Evolved 173
    637558: 497544, // 2024 Worlds Boss's Orders, Paldea Evolved 172
    637562: 488105, // 2024 Worlds Ultra Ball, Scarlet & Violet Base Set 196
    637566: 488105, // 2024 Worlds Ultra Ball, Scarlet & Violet Base Set 196
    637574: 488105, // 2024 Worlds Ultra Ball, Scarlet & Violet Base Set 196
    637589: 284051, // 2024 Worlds Giratina VSTAR, Lost Origin 131
    // Sun & Moon Trainer Kit: verified original English art, not necessarily the same finish or deck number.
    152816: 126872, // Caterpie, SM Base Set 1
    152830: 126979, // Trumbeak, SM Base Set 107
    152831: 131027, // Fletchling, SM - Guardians Rising 109
    152832: 126981, // Yungoos, SM Base Set 109
    152833: 131028, // Fletchinder, SM - Guardians Rising 110
    152836: 126978, // Pikipek, SM Base Set 106
    152837: 152838, // Lycanroc (#30 Holofoil), SM Trainer Kit: Lycanroc & Alolan Raichu 30
    152840: 126992, // Hau, SM Base Set 120
    152841: 126992, // Hau, SM Base Set 120
    152842: 126992, // Hau, SM Base Set 120
    152843: 126992, // Hau, SM Base Set 120
    152846: 126991, // Great Ball, SM Base Set 119
    152847: 126991, // Great Ball, SM Base Set 119
    152848: 126980, // Toucannon, SM Base Set 108
    152849: 126986, // Big Malasada, SM Base Set 114
    152862: 126983, // Stufful, SM Base Set 111
    152863: 126926, // Golbat, SM Base Set 55
    152864: 126925, // Zubat, SM Base Set 54
    152865: 126969, // Spearow, SM Base Set 97
    152869: 152608, // Pikachu - SM86, SM Promos SM86
    152870: 126999, // Potion, SM Base Set 127
    152871: 126884, // Grubbin, SM Base Set 13
    152872: 152873, // Alolan Raichu (#30 Holofoil), SM Trainer Kit: Lycanroc & Alolan Raichu 30
    152874: 126984, // Bewear, SM Base Set 112
    152877: 126924, // Togedemaru, SM Base Set 53
    // Matched original artwork for promos and replicas, without their staff, placement or signature mark.
    151706: 151702, // Salazzle - SM73 (Prerelease), SM Promos SM73
    151707: 151703, // Regirock - SM74 (Prerelease), SM Promos SM74
    151708: 151701, // Alolan Raichu - SM72 (Prerelease), SM Promos SM72
    179432: 179429, // Champions Festival - SM78 (World Championships 2017), SM Promos SM78
    198361: 198360, // Champions Festival - SM231 (World Championships 2019), SM Promos SM231
    198362: 198360, // Champions Festival - SM231 (World Championships 2019), SM Promos SM231
    198363: 198360, // Champions Festival - SM231 (World Championships 2019), SM Promos SM231
    198365: 198360, // Champions Festival - SM231 (World Championships 2019), SM Promos SM231
    198366: 198360, // Champions Festival - SM231 (World Championships 2019), SM Promos SM231
    198367: 198360, // Champions Festival - SM231 (World Championships 2019), SM Promos SM231
    199331: 175064, // Champions Festival - SM148 (World Championships 2018), SM Promos SM148
    199332: 175064, // Champions Festival - SM148 (World Championships 2018), SM Promos SM148
    199333: 175064, // Champions Festival - SM148 (World Championships 2018), SM Promos SM148
    199334: 175064, // Champions Festival - SM148 (World Championships 2018), SM Promos SM148
    199335: 175064, // Champions Festival - SM148 (World Championships 2018), SM Promos SM148
    199336: 175064, // Champions Festival - SM148 (World Championships 2018), SM Promos SM148
    542053: 250313, // Zacian V, Celebrations 16
    // Same artwork as these deck, foil, and placement variants on their original English prints.
    // Matching XY promo art without staff or placement overprints.
    96479: 96390, // Champions Festival - XY27 (2014), XY Promos XY27
    96480: 96390, // Champions Festival - XY27 (2014), XY Promos XY27
    96482: 96390, // Champions Festival - XY27 (2014), XY Promos XY27
    96481: 96390, // Champions Festival - XY27 (2014), XY Promos XY27
    96485: 96390, // Champions Festival - XY27 (2014), XY Promos XY27
    96483: 96390, // Champions Festival - XY27 (2014), XY Promos XY27
    129375: 129374, // Yanmega (XY Steam Siege Prerelease), XY Promos XY144
    129379: 129378, // Clawitzer (XY Steam Siege Prerelease), XY Promos XY146
    129381: 129380, // Hoopa (XY Steam Siege Prerelease), XY Promos XY147
    129377: 129376, // Volcanion (XY Steam Siege Prerelease), XY Promos XY145
    199315: 199311, // Champions Festival (2015), XY Promos XY91
    199312: 199311, // Champions Festival (2015), XY Promos XY91
    199314: 199311, // Champions Festival (2015), XY Promos XY91
    199322: 199330, // Champions Festival (2016), XY Promos XY176
    199319: 199311, // Champions Festival (2015), XY Promos XY91
    199320: 199311, // Champions Festival (2015), XY Promos XY91
    199318: 199311, // Champions Festival (2015), XY Promos XY91
    199317: 199311, // Champions Festival (2015), XY Promos XY91
    199324: 199330, // Champions Festival (2016), XY Promos XY176
    199328: 199330, // Champions Festival (2016), XY Promos XY176
    199325: 199330, // Champions Festival (2016), XY Promos XY176
    199327: 199330, // Champions Festival (2016), XY Promos XY176
    199329: 199330, // Champions Festival (2016), XY Promos XY176
    // Original art for Latias and Latios kit prints, plus Great Ball kit variants.
    98329: 94657, // Fletchling, XY - Phantom Forces 89
    98333: 95889, // Tangrowth, XY - Primal Clash 5
    98334: 95888, // Tangela, XY - Primal Clash 4
    98336: 95897, // Surskit, XY - Primal Clash 13
    98337: 95891, // Grovyle, XY - Primal Clash 7
    98331: 95890, // Treecko, XY - Primal Clash 6
    98339: 95895, // Lombre, XY - Primal Clash 11
    98330: 95895, // Lombre, XY - Primal Clash 11
    98332: 95894, // Lotad, XY - Primal Clash 10
    98342: 95889, // Tangrowth, XY - Primal Clash 5
    98341: 95890, // Treecko, XY - Primal Clash 6
    98340: 95894, // Lotad, XY - Primal Clash 10
    98344: 95891, // Grovyle, XY - Primal Clash 7
    98349: 95973, // Rhydon, XY - Primal Clash 75
    98348: 96011, // Skitty, XY - Primal Clash 113
    98347: 96011, // Skitty, XY - Primal Clash 113
    98343: 95888, // Tangela, XY - Primal Clash 4
    98350: 95973, // Rhydon, XY - Primal Clash 75
    98363: 92221, // Machop, XY - Furious Fists 44
    98365: 95981, // Solrock, XY - Primal Clash 83
    98366: 95981, // Solrock, XY - Primal Clash 83
    98364: 92221, // Machop, XY - Furious Fists 44
    98369: 92222, // Machoke, XY - Furious Fists 45
    98372: 95972, // Rhyhorn, XY - Primal Clash 74
    98376: 88349, // Potion, Kalos Starter Set 37
    98374: 96012, // Delcatty, XY - Primal Clash 114
    98371: 95972, // Rhyhorn, XY - Primal Clash 74
    98370: 92222, // Machoke, XY - Furious Fists 45
    98373: 96012, // Delcatty, XY - Primal Clash 114
    98400: 88349, // Potion, Kalos Starter Set 37
    98335: 98346, // Latias (#30 Holo), XY Trainer Kit: Latias & Latios 30
    98367: 98368, // Latios (#30 Holo), XY Trainer Kit: Latias & Latios 30
    152844: 126991, // Great Ball, SM Base Set 119
    152845: 126991, // Great Ball, SM Base Set 119
    // Original art for Bisharp and Wigglytuff kit reprints.
    98147: 85507, // Fletchling, XY Base Set 113
    98159: 92262, // Vigoroth, XY - Furious Fists 82
    98175: 92262, // Vigoroth, XY - Furious Fists 82
    98160: 86166, // Honedge, XY Base Set 83
    98174: 86166, // Honedge, XY Base Set 83
    98161: 83830, // Bidoof, XY Base Set 106
    98162: 87973, // Pawniard, Kalos Starter Set 19
    98169: 87973, // Pawniard, Kalos Starter Set 19
    98163: 84881, // Doublade, XY Base Set 84
    98164: 92261, // Slakoth, XY - Furious Fists 81
    98173: 92261, // Slakoth, XY - Furious Fists 81
    98165: 83847, // Bisharp, Kalos Starter Set 20
    98176: 83847, // Bisharp, Kalos Starter Set 20
    98166: 92264, // Patrat, XY - Furious Fists 84
    98167: 89911, // Tierno, Kalos Starter Set 39
    98171: 88349, // Potion, Kalos Starter Set 37
    98172: 88349, // Potion, Kalos Starter Set 37
    98177: 89708, // Swirlix, Kalos Starter Set 24
    98198: 89708, // Swirlix, Kalos Starter Set 24
    98178: 91213, // Pidgeotto, XY - Flashfire 76
    98200: 91213, // Pidgeotto, XY - Flashfire 76
    98190: 91218, // Sentret, XY - Flashfire 81
    98191: 91212, // Pidgey, XY - Flashfire 75
    98205: 91212, // Pidgey, XY - Flashfire 75
    98192: 86322, // Jigglypuff, XY Base Set 87
    98202: 86322, // Jigglypuff, XY Base Set 87
    98193: 92247, // Clefairy, XY - Furious Fists 69
    98199: 92247, // Clefairy, XY - Furious Fists 69
    98194: 90602, // Wigglytuff, XY Base Set 90
    98206: 90602, // Wigglytuff, XY Base Set 90
    98196: 88349, // Potion, Kalos Starter Set 37
    98197: 88349, // Potion, Kalos Starter Set 37
    98195: 92249, // Clefable, XY - Furious Fists 71
    98204: 92249, // Clefable, XY - Furious Fists 71
    98203: 89911, // Tierno, Kalos Starter Set 39
    // Verified same illustrations for oversized variants.
    191353: 180531, // White Kyurem GX - SM141, SM Promos SM141
    537976: 537975, // Skeledirge ex - 081, Scarlet & Violet Promo Cards 81
    537592: 272279, // Lucario V, Astral Radiance 78
    537977: 537973, // Quaquaval ex - 084, Scarlet & Violet Promo Cards 84
    537979: 537978, // Meowscarada ex - 078, Scarlet & Violet Promo Cards 78
    664137: 660436, // Reshiram ex (Journey Together Stamped), Miscellaneous Cards & Products 30
    664146: 567331, // Melmetal ex, Stellar Crown 105
    664148: 589867, // Archaludon ex, Surging Sparks 130
    663406: 610431, // Snorlax ex, Prismatic Evolutions 76
    664142: 589874, // Black Kyurem ex, Surging Sparks 48
    668961: 642480, // Kyurem ex, Black Bolt 28
    // Verified corresponding Black & White promo year and illustration.
    96571: 84162, // Champions Festival - BW95 (Worlds 13), Black and White Promos BW95
    97089: 84162, // Champions Festival - BW95 (Worlds 13), Black and White Promos BW95
    96877: 90049, // Tropical Beach - BW50 (Worlds 12), Black and White Promos BW50
    96879: 90049, // Tropical Beach - BW50 (Worlds 12), Black and White Promos BW50
    96873: 90048, // Tropical Beach - BW28 (Worlds 11), Black and White Promos BW28
    // Verified Trainer Kit Pokémon Communication illustration.
    88221: 88220, // Pokemon Communication, HeartGold SoulSilver 98
    88222: 88220, // Pokemon Communication, HeartGold SoulSilver 98
    // Verified XY Trainer Kit energy illustrations and Worlds 2010 finalist base art.
    98322: 85883, // Grass Energy, XY Base Set 132
    98320: 85883, // Grass Energy, XY Base Set 132
    98318: 85883, // Grass Energy, XY Base Set 132
    98321: 85883, // Grass Energy, XY Base Set 132
    98325: 88428, // Psychic Energy, XY Base Set 136
    98323: 88428, // Psychic Energy, XY Base Set 136
    98326: 88428, // Psychic Energy, XY Base Set 136
    98327: 88428, // Psychic Energy, XY Base Set 136
    98319: 85883, // Grass Energy, XY Base Set 132
    98324: 88428, // Psychic Energy, XY Base Set 136
    98328: 88428, // Psychic Energy, XY Base Set 136
    98351: 85448, // Fighting Energy, XY Base Set 137
    98353: 85448, // Fighting Energy, XY Base Set 137
    98354: 85448, // Fighting Energy, XY Base Set 137
    98355: 85448, // Fighting Energy, XY Base Set 137
    98356: 85448, // Fighting Energy, XY Base Set 137
    98352: 85448, // Fighting Energy, XY Base Set 137
    98361: 88428, // Psychic Energy, XY Base Set 136
    98359: 85448, // Fighting Energy, XY Base Set 137
    98358: 85448, // Fighting Energy, XY Base Set 137
    98357: 85448, // Fighting Energy, XY Base Set 137
    98360: 88428, // Psychic Energy, XY Base Set 136
    98362: 88428, // Psychic Energy, XY Base Set 136
    98148: 87354, // Metal Energy (Basic), XY Base Set 139
    98151: 87354, // Metal Energy (Basic), XY Base Set 139
    98156: 87354, // Metal Energy (Basic), XY Base Set 139
    98154: 87354, // Metal Energy (Basic), XY Base Set 139
    98149: 87354, // Metal Energy (Basic), XY Base Set 139
    98150: 87354, // Metal Energy (Basic), XY Base Set 139
    98157: 87354, // Metal Energy (Basic), XY Base Set 139
    98158: 87354, // Metal Energy (Basic), XY Base Set 139
    98155: 87354, // Metal Energy (Basic), XY Base Set 139
    98153: 87354, // Metal Energy (Basic), XY Base Set 139
    98152: 87354, // Metal Energy (Basic), XY Base Set 139
    98183: 97967, // Fairy Energy (#2), XY Trainer Kit: Sylveon & Noivern 2
    98181: 97967, // Fairy Energy (#2), XY Trainer Kit: Sylveon & Noivern 2
    98180: 97967, // Fairy Energy (#2), XY Trainer Kit: Sylveon & Noivern 2
    98182: 97967, // Fairy Energy (#2), XY Trainer Kit: Sylveon & Noivern 2
    98179: 97967, // Fairy Energy (#2), XY Trainer Kit: Sylveon & Noivern 2
    98184: 97967, // Fairy Energy (#2), XY Trainer Kit: Sylveon & Noivern 2
    98185: 97967, // Fairy Energy (#2), XY Trainer Kit: Sylveon & Noivern 2
    98186: 97967, // Fairy Energy (#2), XY Trainer Kit: Sylveon & Noivern 2
    98188: 97967, // Fairy Energy (#2), XY Trainer Kit: Sylveon & Noivern 2
    98187: 97967, // Fairy Energy (#2), XY Trainer Kit: Sylveon & Noivern 2
    98189: 97967, // Fairy Energy (#2), XY Trainer Kit: Sylveon & Noivern 2
    97704: 90052, // Tropical Tidal Wave - HGSS18 (Worlds 10) [Participation], HGSS Promos HGSS18
    // Verified same no-e-Reader design with a different copyright year.
    685918: 125150, // Psychic Energy, EX Battle Stadium 107
    // Verified 2024 Worlds Lightning Energy art without signatures.
    637607: 578866, // Basic Lightning Energy - 012, Scarlet & Violet Energies 12
    637608: 578866, // Basic Lightning Energy - 012, Scarlet & Violet Energies 12
    // Verified Diamond and Pearl prerelease illustrations.
    532629: 87582, // Mothim, Majestic Dawn 42
    232881: 87582, // Mothim, Majestic Dawn 42
    232870: 88326, // Porygon2, Great Encounters 49
    233308: 86466, // Kirlia, Secret Wonders 53
    // Verified Nintendo promo and Professor Program illustrations.
    224551: 90050, // Tropical Tidal Wave - 027 (2005 World Championships) [Participation], Nintendo Promos 27
    224553: 90051, // Tropical Tidal Wave - 036 (2006 World Championships) [Participation], Nintendo Promos 36
    224554: 90051, // Tropical Tidal Wave - 036 (2006 World Championships) [Participation], Nintendo Promos 36
    224547: 90050, // Tropical Tidal Wave - 027 (2005 World Championships) [Participation], Nintendo Promos 27
    224548: 90050, // Tropical Tidal Wave - 027 (2005 World Championships) [Participation], Nintendo Promos 27
    224549: 90050, // Tropical Tidal Wave - 027 (2005 World Championships) [Participation], Nintendo Promos 27
    224552: 90050, // Tropical Tidal Wave - 027 (2005 World Championships) [Participation], Nintendo Promos 27
    224555: 90051, // Tropical Tidal Wave - 036 (2006 World Championships) [Participation], Nintendo Promos 36
    224550: 90050, // Tropical Tidal Wave - 027 (2005 World Championships) [Participation], Nintendo Promos 27
    224556: 90051, // Tropical Tidal Wave - 036 (2006 World Championships) [Participation], Nintendo Promos 36
    224558: 90051, // Tropical Tidal Wave - 036 (2006 World Championships) [Participation], Nintendo Promos 36
    224557: 90051, // Tropical Tidal Wave - 036 (2006 World Championships) [Participation], Nintendo Promos 36
    232876: 83746, // Bayleef, EX Unseen Forces 35
    233307: 89172, // Shinx, Diamond and Pearl 98
    232882: 87384, // Metang (Delta Species), EX Delta Species 49
    718145: 550190, // Community Center, Twilight Masquerade 146
    // Verified Worlds energy illustrations without signatures.
    542078: 475427, // Basic Water Energy - 003, Scarlet & Violet Energies 3
    542079: 475428, // Basic Lightning Energy - 004, Scarlet & Violet Energies 4
    542080: 475429, // Basic Psychic Energy - 005, Scarlet & Violet Energies 5
    637605: 578864, // Basic Grass Energy - 009, Scarlet & Violet Energies 9
    637606: 578863, // Basic Fire Energy - 010, Scarlet & Violet Energies 10
    637604: 578868, // Basic Darkness Energy - 015, Scarlet & Violet Energies 15
    // Matching Expedition illustration for the Pikachu e-Reader Sample and base art for the two Cosmos blisters.
    662103: 88076,
    216741: 194974,
    216742: 195214,
    // Verified same-illustration artwork for Cosmos blister, Knock Out, and Costco printings.
    243855: 189063,
    732000: 693473,
    732419: 693563,
    731999: 693445,
    732001: 693503,
    268048: 226585,
    268051: 213135,
    268050: 208374,
    268049: 234259,
    268044: 219419,
    268052: 213183,
    654638: 610414,
    654775: 610368,
    654776: 610377,
    654646: 610384,
    // Matching illustrations for retail stamps, Journey Together foil variants, and deck reprints.
    277677: 226587,
    635500: 630818,
    635501: 630818,
    657212: 623522,
    657213: 623445,
    657214: 623468,
    657216: 623512,
    669489: 579422,
    285695: 90486,
    // MEGA Dream Japanese Poké Ball variants.
    665927: 665678,
    665939: 665691,
    665947: 665701,
    665962: 665719,
    665983: 665747,
    665997: 665762,
    666021: 665795,
    666035: 665811,
    // MEGA Dream Japanese Energy Symbol variants.
    666096: 665681,
    666119: 665709,
    666127: 665718,
    666145: 665741,
    666147: 665744,
    666140: 665736,
    666154: 665752,
    666165: 665766,
    666164: 665764,
    666177: 665779,
    666171: 665773,
    666179: 665782,
    666183: 665788,
    666193: 665802,
    666201: 665811,
    // Japanese CoroCiao deck catalog entries.
    678529: 677306,
    678536: 677301,
    678538: 677303,
    678539: 677294,
    678541: 677313,
    678548: 677296,
    // Japanese Battle Partners deck box and Generations reprints.
    676144: 588585,
    676151: 602638,
    676146: 588592,
    676142: 588583,
    676148: 602647,
    676143: 588584,
    676150: 588602,
    676149: 602616,
    676145: 588587,
    676147: 588595,
    676141: 588582,
    676140: 588569,
    630155: 566388,
    630156: 566389,
    // Japanese Generations starter deck cards with verified same-art reprints.
    630158: 669729,
    630159: 669730,
    630165: 669770,
    630166: 669772,
    630172: 669837,
    630175: 669857,
    630313: 579444,
    630314: 588587,
    630315: 593423,
    630325: 566024,
    630326: 588569,
    630327: 566509,
    630328: 669703,
    630329: 567589,
    630306: 669680,
    630307: 669681,
    630309: 567192,
    630310: 565820,
    630311: 593422,
    630312: 566918,
    630294: 588814,
    630295: 588811,
    630296: 588588,
    630280: 566497,
    630281: 588804,
    630282: 588803,
    630283: 565928,
    630285: 588810,
    630286: 588806,
    630287: 588565,
    630288: 732916,
    630289: 669621,
    630290: 677295,
    630291: 677297,
    630292: 670383,
    630293: 566504,
    // Retail stamped promos and matching Cosmos illustrations.
    655977: 654403,
    628290: 623563,
    624648: 214239,
    659592: 654427,
    663405: 610431,
    550633: 542863,
    647537: 83492,
    664145: 567331,
    664147: 589867,
    664141: 589874,
    664140: 523700,
    664138: 632844,
    636308: 589953,
    636305: 590053,
    636307: 590033,
    636306: 590078,
    // Japanese Generations deck reprints.
    630274: 568289,
    630277: 669586,
    630279: 588802,
    630308: 588808,
    // Premium Trainer Box Professor Turo.
    654633: 588568,
    // Verified Japanese Start Deck 100 mirror printings, with labeled original art.
    595528: 595527,
    595530: 595529,
    595532: 595531,
    595538: 569416,
    595551: 595550,
    595573: 595572,
    595575: 595574,
    595582: 595581,
    595584: 595583,
    595601: 595600,
    595609: 595608,
    595611: 595610,
    595620: 595619,
    595627: 595626,
    595632: 595631,
    595639: 595638,
    595641: 595640,
    595648: 595647,
    595650: 595649,
    595656: 595655,
    595663: 595662,
    595665: 595664,
    595668: 595667,
    595673: 595672,
    595675: 595674,
    595686: 595685,
    595688: 595687,
    595693: 595692,
    595695: 595694,
    595699: 595698,
    595701: 595700,
    595707: 595706,
    595713: 595712,
    595715: 595714,
    595721: 595720,
    595725: 595724,
    595729: 595728,
    595745: 595744,
    595760: 595759,
    595762: 595761,
    595764: 595763,
    595772: 595771,
    595774: 595773,
    595784: 595783,
    595799: 595798,
    595808: 595807,
    595821: 595820,
    595830: 595829,
    595838: 595837,
    595842: 595841,
    595844: 595843,
    595846: 595845,
    595849: 595848,
    595851: 595850,
    595853: 595852,
    595855: 595854,
    595857: 595856,
    595865: 595864,
    595867: 595866,
    595869: 595868,
    // Verified Japanese Start Deck 100 and VMAX Climax mirror variants.
    578355: 571255,
    578372: 571286,
    578375: 571290,
    578415: 571387,
    578427: 571399,
    578435: 571408,
    578436: 571409,
    578443: 571417,
    595589: 595588,
    595871: 595870,
    595889: 595888,
    595891: 595890,
    595900: 595899,
    595904: 595903,
    595906: 595905,
    595908: 595907,
    595918: 595917,
    595920: 595919,
    595925: 595924,
    595936: 595935,
    595938: 595937,
    595940: 595939,
    595942: 595941,
    595945: 595944,
    595955: 595954,
    595963: 595962,
    595967: 595966,
    595971: 595970,
    595974: 595973,
    595976: 595975,
    595979: 595978,
    595981: 595980,
    595983: 595982,
    595985: 595984,
    595987: 595986,
    595989: 595988,
    595996: 595995,
    595999: 595998,
    596004: 596003,
    596006: 596005,
    596009: 596008,
    596013: 596012,
    596015: 596014,
    596018: 596017,
    596021: 596020,
    596027: 596026,
    596034: 596033,
    714044: 595622,
    714045: 595730,
    // Verified Japanese Starter Set V, Shiny Star V and 25th Anniversary mirror variants.
    577891: 571796,
    578007: 571075,
    578024: 571095,
    646940: 595449,
    646941: 595450,
    646942: 595451,
    646943: 595452,
    646944: 595453,
    646945: 595454,
    646946: 595455,
    646947: 595456,
    646948: 595457,
    646949: 595458,
    646950: 595459,
    646951: 595460,
    646952: 595461,
    646955: 595465,
    646960: 595471,
    646961: 595472,
    646986: 595500,
    646988: 595502,
    646989: 595503,
    646994: 595508,
    646997: 595512,
    646998: 595513,
    646999: 595514,
    647000: 595515,
    647001: 595516,
    647002: 595517,
    647003: 595518,
    647004: 595519,
    // Verified Starter Set V Fighting, Grass and Fire mirror variants.
    646953: 595462,
    646954: 595463,
    646956: 595466,
    646957: 595467,
    646958: 595468,
    646959: 595469,
    646963: 595477,
    646964: 595478,
    646965: 595479,
    646966: 595480,
    646967: 595481,
    646968: 595482,
    646969: 595483,
    646970: 595484,
    646971: 595485,
    646972: 595486,
    646973: 595488,
    646974: 595489,
    646975: 595490,
    646976: 595491,
    646977: 595492,
    646978: 595493,
    646979: 595494,
    646980: 595495,
    646981: 595496,
    646982: 595497,
    646983: 595498,
    646984: 595499,
    646987: 595501,
    646990: 595504,
    646991: 595505,
    646992: 595506,
    646993: 595507,
    646995: 595509,
    646996: 595510,
    647005: 595520,
    647006: 595521,
    647007: 595522,
    // Japanese Water and Lightning Starter Set V and Tag All Stars mirror variants.
    578483: 572656,
    578484: 572657,
    578488: 572662,
    578502: 572686,
    578503: 572687,
    578504: 572692,
    578529: 572758,
    578532: 572761,
    647009: 596043,
    647010: 596044,
    647011: 596045,
    647012: 596046,
    647013: 596047,
    647014: 596048,
    647015: 596050,
    647016: 596051,
    647017: 596052,
    647018: 596053,
    647020: 596055,
    647022: 596057,
    647026: 596062,
    647027: 596063,
    647028: 596064,
    647029: 596065,
    647030: 596066,
    647032: 596067,
    647033: 596068,
    647034: 596069,
    647035: 596070,
    647036: 596071,
    647037: 596072,
    647038: 596073,
    647039: 596074,
    647040: 596075,
    647041: 596076,
    647042: 596077,
    647046: 596081,
    647047: 596083,
    647048: 596084,
    647049: 596085,
    647050: 596086,
    647051: 596087,
    647052: 596088,
    647053: 596089,
    // Matched Tag All Stars and Best of XY mirror Trainer illustrations.
    578544: 572775,
    578547: 572778,
    578549: 572780,
    578554: 572785,
    578555: 572786,
    578556: 572787,
    578558: 572789,
    578559: 572790,
    578560: 572791,
    578562: 572793,
    578563: 572794,
    578564: 572795,
    578565: 572796,
    578566: 572797,
    598715: 598714,
    598770: 598769,
    598874: 598873,
    598919: 598918,
    598989: 598988,
    599007: 599006,
    // More verified Japanese Best of XY mirror illustrations.
    598705: 598704,
    598732: 598731,
    598739: 598738,
    598774: 598773,
    598780: 598779,
    598794: 598793,
    598810: 598809,
    598814: 598813,
    598844: 598843,
    598854: 598853,
    598872: 598871,
    598880: 598879,
    598887: 598886,
    598893: 598892,
    598913: 598912,
    598936: 598935,
    598943: 598942,
    598953: 598952,
    // More visually verified Japanese mirror or original illustrations.
    598713: 598712,
    598721: 598720,
    598730: 598729,
    598752: 598751,
    598759: 598758,
    598763: 598762,
    598772: 598771,
    598778: 598777,
    598782: 598781,
    598816: 598815,
    598860: 598859,
    598895: 598894,
    598905: 598904,
    598911: 598910,
    598915: 598914,
    598928: 598927,
    598934: 598933,
    598938: 598937,
    598945: 598944,
    598961: 598960,
    598963: 598962,
    598965: 598964,
    598967: 598966,
    598973: 598972,
    598978: 598977,
    598987: 598986,
    599013: 599012,
    599020: 599019,
    // More visually verified Japanese mirror or original illustrations.
    703908: 603050,
    703909: 603046,
    703910: 603045,
    703960: 603051,
    703961: 602989,
    703965: 603012,
    703966: 602995,
    703967: 603053,
    703969: 603010,
    703971: 603052,
    703972: 603074,
    703973: 603073,
    703974: 602983,
    703975: 602973,
    703976: 603037,
    703979: 602997,
    703982: 603003,
    703984: 603054,
    703986: 602982,
    703990: 602977,
    // More visually verified Japanese mirror or original illustrations.
    703911: 603047,
    703913: 603011,
    703915: 602980,
    703916: 602981,
    703917: 602979,
    703918: 603066,
    703920: 603020,
    703921: 603063,
    703923: 603026,
    703924: 602990,
    703926: 603014,
    703927: 603002,
    703928: 602974,
    703931: 602992,
    703936: 603062,
    703937: 603024,
    703938: 603044,
    703942: 603019,
    703950: 603036,
    703951: 603007,
    703952: 602984,
    703957: 602999,
    703987: 602988,
    // More visually verified Japanese mirror or original illustrations.
    703907: 603048,
    703912: 603055,
    703914: 603065,
    703919: 603022,
    703922: 603056,
    703925: 603038,
    703929: 603027,
    703930: 603035,
    703932: 603025,
    703933: 603023,
    703934: 602987,
    703935: 603043,
    703939: 603008,
    703940: 603069,
    703941: 603028,
    703943: 602991,
    703944: 603058,
    703945: 603070,
    703948: 603021,
    703949: 603068,
    703953: 603060,
    703954: 603049,
    703955: 603061,
    703963: 603015,
    703970: 603016,
    // More visually verified Japanese mirror or original illustrations.
    703956: 602996,
    703958: 603001,
    703959: 603000,
    703962: 603041,
    703964: 603042,
    703968: 603057,
    703977: 602998,
    703978: 602994,
    703980: 602986,
    703981: 603075,
    703985: 603018,
    703988: 602976,
    703989: 603059,
    // More visually verified Japanese mirror or original illustrations.
    608458: 608377,
    608459: 608378,
    608460: 608379,
    608461: 608380,
    608465: 608384,
    608466: 608385,
    608467: 608386,
    608468: 608387,
    608469: 608388,
    608470: 608389,
    608471: 608390,
    608472: 608391,
    608473: 608392,
    608474: 608393,
    608475: 608394,
    608462: 608381,
    608463: 608382,
    608464: 608383,
    608476: 608395,
    608477: 608396,
    608479: 608398,
    608480: 608399,
    608481: 608400,
    608482: 608401,
    608483: 608402,
    608484: 608403,
    608485: 608404,
    608486: 608405,
    608487: 608406,
    608488: 608407,
    608489: 608408,
    608490: 608409,
    608491: 608410,
    608492: 608411,
    608493: 608412,
    608494: 608413,
    608495: 608414,
    608496: 608415,
    608497: 608416,
    608498: 608417,
    608499: 608418,
    608500: 608419,
    608501: 608420,
    608502: 608421,
    608503: 608422,
    // Original illustrations for verified league and championship variants.
    180461: 170988, // Copycat, SM - Celestial Storm 127
    209911: 208511, // Quick Ball, Sword & Shield Base Set 179
    209912: 208511, // Quick Ball, Sword & Shield Base Set 179
    211978: 86347, // Jolteon, Dark Explorers 37
    230533: 92186, // Blaziken, XY - Furious Fists 14
    232886: 85091, // Eevee, Dark Explorers 84
    233306: 111573, // Reverse Valley, XY - BREAKpoint 110
    233829: 117521, // Chaos Tower, XY - Fates Collide 94
    232885: 86347, // Jolteon, Dark Explorers 37
    240132: 85522, // Flygon, EX Dragon 15
    251201: 89130, // Shelgon, Dragon Vault 7
    487432: 284085, // Colress's Experiment, Lost Origin 155
    478939: 451812, // Serena, Silver Tempest 164
    282413: 83459, // Accelgor, Noble Victories 12
    282263: 272402, // Roxanne, Astral Radiance 150
    489693: 90248, // Upper Energy, Rising Rivals 102
    539120: 124103, // Double Colorless Energy, XY - Evolutions 90
    539119: 124103, // Double Colorless Energy, XY - Evolutions 90
    532633: 85121, // Electivire, Diamond and Pearl 3
    617802: 590066, // Surfer, Surging Sparks 187
    615010: 550189, // Carmine, Twilight Masquerade 145
    617803: 590066, // Surfer, Surging Sparks 187
    658744: 542659, // Buddy-Buddy Poffin, Temporal Forces 144
    638138: 542659, // Buddy-Buddy Poffin, Temporal Forces 144
    638139: 542659, // Buddy-Buddy Poffin, Temporal Forces 144
    710547: 654470, // Ultra Ball, Mega Evolution 131
    233830: 117521, // Chaos Tower, XY - Fates Collide 94
    130327: 126891, // Tsareena, SM Base Set 20
    131361: 88243, // Pokenav, EX Ruby and Sapphire 88
    131362: 89709, // Switch, EX Ruby and Sapphire 92
    173065: 170818, // Sceptile, SM - Celestial Storm 10
    196720: 195041, // Necrozma, SM - Unified Minds 101
    196722: 195214, // Silvally, SM - Unified Minds 184
    282144: 131001, // Solgaleo, SM - Guardians Rising 87
    527882: 451804, // Forest Seal Stone, Silver Tempest 156
    546428: 487860, // Arboliva, Scarlet & Violet Base Set 23
    551683: 550155, // Okidogi, Twilight Masquerade 111
    551685: 550097, // Froslass, Twilight Masquerade 53
    551686: 550139, // Munkidori, Twilight Masquerade 95
    552442: 550140, // Fezandipiti, Twilight Masquerade 96
    594318: 130971, // Lunala, SM - Guardians Rising 61
    657454: 654349, // Meganium, Mega Evolution 10
    657455: 654403, // Xerneas, Mega Evolution 64
    664005: 662244, // Zacian, Phantasmal Flames 45
    664006: 662159, // Flygon, Phantasmal Flames 53
  });
  return result;
}

const supabase = readSupabaseConfig();

const DAY = 24 * 60 * 60;
const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Offline support: the app shell is precached, so a repeat visit (or the home screen app) opens with no
 * network at all. Data and pictures are cached as they're used, each cache capped so it can't fill the phone.
 * A new deploy waits until the person taps Refresh (see UpdatePrompt), so a page never runs half old, half new.
 */
const offline = VitePWA({
  registerType: "prompt",
  injectRegister: false,
  // public/manifest.webmanifest is the app's manifest; the plugin only makes the service worker.
  manifest: false,
  workbox: {
    globPatterns: ["**/*.{js,css,html,png,svg,webmanifest}"],
    globIgnores: ["404.html", "share/**", "icons/holo-v1/**"],
    navigateFallback: "index.html",
    // Opening a file directly (catalog.json, an icon) gets the file, not the app.
    navigateFallbackDenylist: [/\/[^/?]+\.[a-z0-9]+$/i],
    cleanupOutdatedCaches: true,
    clientsClaim: true,
    runtimeCaching: [
      {
        // Every card ever made (2.4 MB): open from the cache at once, refresh it in the background.
        urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.endsWith("/catalog.json"),
        handler: "StaleWhileRevalidate",
        options: { cacheName: "catalog", expiration: { maxEntries: 1 } },
      },
      {
        // The hashed scanner index is fetched only when the camera opens.
        urlPattern: ({ url, sameOrigin }) => sameOrigin && /\/assets\/faces-[\w-]+\.bin$/.test(url.pathname),
        handler: "CacheFirst",
        options: {
          cacheName: "scanner-faces",
          expiration: { maxEntries: 2 },
          cacheableResponse: { statuses: [200] },
        },
      },
      {
        // Art fingerprints for picks (about 1 MB): from the cache at once, refreshed in the background.
        urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.endsWith("/art.bin"),
        handler: "StaleWhileRevalidate",
        options: { cacheName: "art", expiration: { maxEntries: 1 }, cacheableResponse: { statuses: [200] } },
      },
      {
        // Today's prices are small, so fetch them fresh, falling back to the last copy when offline or slow.
        urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.endsWith("/prices.json"),
        handler: "NetworkFirst",
        options: { cacheName: "prices", networkTimeoutSeconds: 3, expiration: { maxEntries: 1 } },
      },
      {
        // 90 days of prices for the list's cards: from the cache at once, refreshed in the background.
        urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.endsWith("/prices-history.json"),
        handler: "StaleWhileRevalidate",
        options: { cacheName: "price-history", expiration: { maxEntries: 1 } },
      },
      {
        urlPattern: ({ url }) => url.origin === "https://api.tcgdex.net",
        handler: "StaleWhileRevalidate",
        options: {
          cacheName: "tcgdex",
          expiration: { maxEntries: 200, maxAgeSeconds: 7 * DAY, purgeOnQuotaError: true },
          cacheableResponse: { statuses: [200] },
        },
      },
      {
        // An image retry must bypass caches that may hold a failed opaque CDN reply.
        urlPattern: ({ url }) =>
          (url.origin === "https://tcgplayer-cdn.tcgplayer.com" ||
            url.origin === "https://assets.tcgdex.net") &&
          url.search === "?image-retry=1",
        handler: "NetworkOnly",
      },
      {
        // Full-size pictures for the photo view: fewer kept, since each is larger.
        urlPattern: ({ url }) =>
          (url.origin === "https://tcgplayer-cdn.tcgplayer.com" && url.pathname.includes("_in_1000x1000")) ||
          (url.origin === "https://assets.tcgdex.net" && url.pathname.endsWith("/high.webp")),
        handler: "CacheFirst",
        options: {
          cacheName: "card-images-big",
          expiration: { maxEntries: 80, maxAgeSeconds: 60 * DAY, purgeOnQuotaError: true },
          cacheableResponse: { statuses: [0, 200] },
        },
      },
      {
        // A RegExp, not a function: workbox copies match functions into the worker as text, without this file's variables.
        urlPattern: new RegExp(
          `^(https://tcgplayer-cdn\\.tcgplayer\\.com/|https://assets\\.tcgdex\\.net/|${escapeRegExp(supabase.url)}/storage/v1/object/public/)`,
        ),
        handler: "CacheFirst",
        options: {
          cacheName: "card-images",
          expiration: { maxEntries: 600, maxAgeSeconds: 60 * DAY, purgeOnQuotaError: true },
          cacheableResponse: { statuses: [0, 200] },
        },
      },
    ],
  },
});

export default defineConfig({
  base: process.env.BASE_PATH ?? "/want-list/",
  resolve: { alias: { "~": resolve(root, "src") } },
  define: {
    __PATTERN_BASE_ART__: JSON.stringify(baseArtworkMap()),
    "import.meta.env.VITE_SUPABASE_URL": JSON.stringify(supabase.url),
    "import.meta.env.VITE_SUPABASE_ANON_KEY": JSON.stringify(supabase.anonKey),
  },
  plugins: [
    tanstackRouter({ target: "react", autoCodeSplitting: true }),
    react(),
    tailwindcss(),
    siteData(),
    spaFallback(),
    offline,
  ],
  build: { target: "es2022" },
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.{ts,tsx}"],
  },
});
