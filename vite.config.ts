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
    globIgnores: ["404.html", "share/**"],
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
