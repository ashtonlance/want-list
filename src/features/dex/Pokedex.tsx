import { useQuery } from "@tanstack/react-query";
import { ArrowUpRightIcon } from "lucide-react";

// One optional local chunk for every detail surface. A missing chunk must
// never block prices, closing the sheet, or editing the exact printing.
export function Pokedex({ name }: { name: string }) {
  const { data } = useQuery({
    queryKey: ["pokedex-notes"],
    queryFn: () => import("./notes"),
    staleTime: Infinity,
    gcTime: Infinity,
    retry: 1,
  });
  if (!data) return null;
  const list = data.entries(name);
  if (!list.length) return null;
  return (
    <section className="sec" aria-label="Pokédex">
      <h4 className="sec-title">Pokédex</h4>
      <div className="detail-note divide-y divide-border">
        {list.map((e) => (
          <article key={e.name} className="py-3 first:pt-0 last:pb-0">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <span className="text-xs font-medium tabular-nums text-muted-foreground">
                #{String(e.id).padStart(4, "0")}
              </span>
              <h5 className="m-0 text-[15px] font-semibold text-foreground">{e.name}</h5>
              <span className="ms-auto text-xs font-medium text-muted-foreground">
                {e.type.replace("/", " · ")}
              </span>
            </div>
            <p className="mb-0 mt-1 leading-[1.45]">{data.summary(e)}</p>
            <div className="-mb-2 flex flex-wrap items-center justify-between gap-x-2 text-xs">
              <span className="text-muted-foreground">
                {e.baseOnly ? "Base species" : "Summary"} · PokéAPI data
              </span>
              <a
                className="inline-flex min-h-11 items-center gap-0.5 font-medium text-foreground underline underline-offset-2"
                href={`https://pokemondb.net/pokedex/${e.slug}#dex-flavor`}
                aria-label={`Game entries for ${e.name} on Pokémon Database`}
                target="_blank"
                rel="noopener noreferrer"
              >
                Game entries
                <ArrowUpRightIcon aria-hidden className="size-3.5" />
              </a>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
