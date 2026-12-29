# Simplified Chinese Gem Pack price checks

The initial 2026-12-28 snapshot in `public/gem-prices.json` pins the exact card key to
`[Cardmarket product ID, guide column, 30-day average EUR, lowest listing EUR]`.
Only the last two values and the guide timestamp refresh on the existing Pages builds.
Run `npm run build && node tools/gem-prices.mjs --refresh` to test a new guide locally.
The dated snapshot stays available when the guide is unavailable or malformed.
Never use these EUR amounts as USD prices, TCGplayer IDs, or individual sales.

- [Cardmarket Pokémon singles catalog](https://downloads.s3.cardmarket.com/productCatalog/productList/products_singles_6.json)
  and [daily price guide](https://downloads.s3.cardmarket.com/productCatalog/priceGuide/price_guide_6.json)
  supply the IDs and values. Use the guide's createdAt, converted to UTC.
- Expansions for CBB1C through CBB7C are 6001, 6111, 6292, 6447, 6544, 6669, 6925.
  Match the Chinese checklist by volume, two-part number, name, rarity and finish.
  The source catalog omits collector numbers. The initial mapping used the product runs
  within each expansion and name, checked against the numbered Chinese checklists and
  independent numbered Cardmarket price references on [Sparkl](https://sparkl.gg/pokemon/chinese/).
  No Sparkl prices are shipped. IDs are neither contiguous nor globally in card order.
  Vol. 2 groups the two illustrations separately (01/03/05/07/09/11, then 02/04/06/08/10/12).
  In Vol. 6 Applin precedes the other groups. Vol. 7 has an unrelated extra row.
- Use the holo column for the patterned and stamped cards and Energy foils.
  Use the standard column for full art, shiny, V, VMAX and ex products.
  A missing field stays empty, even when the other column has a value.
- New printings need independent review and explicit new keys. Never infer new IDs
  from adjacent numbers. Vol. 8 previews have marketplace searches only.

## USD estimates

The [ECB daily reference file](https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml)
quotes USD per EUR. The Pages build refreshes this independently of Cardmarket.
Keep the newest valid date from the ECB observation, the previously published rate,
or the pinned fallback in the snapshot (2026-12-28, 1 EUR = 1.0677 USD). If no valid
rate remains, display EUR alone. A fallback is marked and dated in details.
Conversion is for display only. Raw EUR, manual USD prices and totals stay separate.
