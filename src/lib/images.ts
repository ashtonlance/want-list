/** TCGplayer's product image: 400px wide, or the 1000px version for full screen. */
export function tcgImage(productId: number | string, big = false): string {
  return `https://tcgplayer-cdn.tcgplayer.com/product/${productId}${big ? "_in_1000x1000.jpg" : "_400w.jpg"}`;
}

/** The large version of a small TCGplayer or TCGdex image, or the same URL when there isn't one. */
export function bigImage(src: string): string {
  if (/^https:\/\/tcgplayer-cdn\.tcgplayer\.com\/product\/\d+_(?:200|400)w\.jpg$/.test(src))
    return src.replace(/_(?:200|400)w\.jpg$/, "_in_1000x1000.jpg");
  if (/assets\.tcgdex\.net\/.+\/low\.webp$/.test(src)) return src.replace(/low\.webp$/, "high.webp");
  return src;
}

// Exact Japanese printings verified on TCGdex when all TCGplayer image sizes fail.
const EXACT_ALTERNATE_ART: Readonly<Partial<Record<string, string>>> = {
  567093: "https://assets.tcgdex.net/ja/SV/SV3/139/high.webp",
  614988: "https://assets.tcgdex.net/ja/SV/SV9/112/high.webp",
};

/** Try other assets for the exact same product, never a different printing. */
export function imageCandidates(src: string): string[] {
  const tcg =
    /^https:\/\/tcgplayer-cdn\.tcgplayer\.com\/product\/(\d+)(?:_400w|_200w|_in_1000x1000)?\.jpg$/.exec(src);
  const big = bigImage(src);
  const pid = tcg?.[1];
  const td = /^https:\/\/assets\.tcgdex\.net\/.+\/(?:low|high)\.webp$/.test(src);
  const variants = pid
    ? [
        tcgImage(pid),
        tcgImage(pid, true),
        src.replace(/\/product\/.+$/, "/product/" + pid + "_200w.jpg"),
        src.replace(/\/product\/.+$/, "/product/" + pid + ".jpg"),
      ]
    : td
      ? [src.replace(/high\.webp$/, "low.webp"), big]
      : [big];
  // A cross-origin 403 is opaque to the service worker and can get cached as if it
  // were a picture. Give supported CDN URLs one recovery path outside that cache.
  const cdn = pid || td;
  const exact = pid ? EXACT_ALTERNATE_ART[pid] : undefined;
  return Array.from(
    new Set([src, big, ...variants, ...(cdn ? [src + "?image-retry=1"] : []), ...(exact ? [exact] : [])]),
  );
}

declare const __PATTERN_BASE_ART__: Readonly<Partial<Record<string, number>>>;

// Vite inlines a large literal here. Share it across image retries and
// vector lookups. The Node metadata publisher uses only exact images,
// so it must be able to import this module without the Vite define.
let basePrints: typeof __PATTERN_BASE_ART__ | undefined;
export function patternBaseArt() {
  return (basePrints ??= __PATTERN_BASE_ART__);
}

// These originals have verified full-size images but no usable display-size file in the audit.
const LARGE_BASE_ART = new Set([283953, 283960, 284018, 284051, 488105, 497541, 497544, 497545, 654470]);

/** Original art for known alternate printings; callers label it as a substitute. */
export function baseArtwork(src: string): string | undefined {
  const pid =
    /^https:\/\/tcgplayer-cdn\.tcgplayer\.com\/product\/(\d+)(?:_400w|_200w|_in_1000x1000)?\.jpg$/.exec(
      src,
    )?.[1];
  const base = pid ? patternBaseArt()[pid] : undefined;
  return base ? tcgImage(base, LARGE_BASE_ART.has(base)) : undefined;
}

/** The bundle has no standalone photo. These are the four exact SWSH287–290 scans in artwork order. */
export function bundleArtwork(src: string): readonly string[] | undefined {
  return /^https:\/\/tcgplayer-cdn\.tcgplayer\.com\/product\/495215(?:_400w|_200w|_in_1000x1000)?\.jpg$/.test(src)
    ? [477065, 477066, 477067, 477068].map((id) => tcgImage(id))
    : undefined;
}
