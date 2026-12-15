import { tcgImage } from "~/lib/images";
import { upcomingId, type UpcomingRow } from "./model";
import flowingFists from "./flowing-fists.json";

// Show the released Aura Seeker printings with matching illustrations, not
// copies of the leaked English photos. Keep both languages' numbers separate.
export const publishedPreviews = flowingFists.map((entry): UpcomingRow => {
  const card = {
    name: entry.name,
    number: entry.number,
    set: "Flowing Fists",
    lang: "EN" as const,
    image: tcgImage(entry.jpImagePid),
    source: entry.source ?? "https://pixel-binder.com/en/blog/pokemon-tcg-flowing-fists-leaks/",
  };
  return {
    ...card,
    id: upcomingId(card),
    published: "2026-12-14",
    artworkPrint: { set: "Aura Seeker", lang: "JP", number: entry.jpNumber },
  };
});
