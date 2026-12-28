// Release dates and Pokémon China product announcements, newest first.
// Upcoming volumes contain only published previews, never inferred slots.
export const packs = [
  { code: "CBB8C", date: "2027-01-15", notice: 25063, preview: true },
  { code: "CBB7C", date: "2026-11-06", notice: 24281 },
  { code: "CBB6C", date: "2026-08-07", notice: 23048 },
  { code: "CBB5C", date: "2026-04-24", notice: 21078 },
  { code: "CBB4C", date: "2026-02-06", notice: 20382 },
  { code: "CBB3C", date: "2025-09-26", notice: 15431 },
  { code: "CBB2C", date: "2025-05-16", notice: 15518 },
  { code: "CBB1C", date: "2025-01-17", notice: 15582 },
];

export const volume = (code: string) => code.slice(3, -1);
export const checklist = (code: string) =>
  code === "CBB8C"
    ? "https://pikapanda.nl/en/pages/gem-pack-vol-8-kaartlijst"
    : `https://tcgguy.com/blogs/card-lists/pokemon-gem-pack-vol-${volume(code)}-card-list`;
