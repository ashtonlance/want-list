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
