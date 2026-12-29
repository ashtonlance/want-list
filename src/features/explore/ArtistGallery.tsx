import { useNavigate, useRouter } from "@tanstack/react-router";
import { ArrowLeftIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "~/components/ui/button";
import { Empty } from "~/components/ui/empty";
import { useCards } from "~/features/cards/api";
import { useCatalog } from "~/features/catalog/catalog";
import { LoadError } from "~/ui/LoadError";
import { Seg } from "~/ui/Seg";
import { SkeletonGrid } from "~/ui/Skeleton";
import { artistRows, galleryCards } from "./artists";
import { EveryCardFeed } from "./EveryCardFeed";

export function ArtistGallery({ artist }: { artist: string }) {
  const router = useRouter();
  const navigate = useNavigate();
  const { data: cat, isError, refetch } = useCatalog();
  const { cards, loaded, failed, retry } = useCards();
  const [filter, setFilter] = useState<"all" | "owned" | "wanted">("all");
  const rows = useMemo(() => cat && artistRows(cat, artist), [cat, artist]);
  const gallery = useMemo(() => cat && rows && galleryCards(cat, rows, cards), [cat, rows, cards]);
  const back = () => {
    if (router.state.location.state.fromArtistCredit && router.history.canGoBack()) router.history.back();
    else void navigate({ to: "/explore", search: {}, replace: true });
  };

  return (
    <>
      <div className="flex items-center gap-3">
        <Button size="icon" aria-label="Back" onClick={back}>
          <ArrowLeftIcon />
        </Button>
        <div className="min-w-0">
          <div className="ex-meta">Art by · EN / JP catalog</div>
          <h1 className="text-xl leading-tight font-bold [overflow-wrap:anywhere]">{artist}</h1>
        </div>
      </div>
      {failed ? <LoadError text="Couldn't load list status." onRetry={retry} /> : null}
      {cat && gallery ? (
        gallery.all.length ? (
          <>
            {loaded ? (
              <Seg
                label="Cards by list status"
                value={filter}
                onChange={setFilter}
                options={[
                  { value: "all", label: `All ${gallery.all.length}` },
                  { value: "owned", label: `Owned ${gallery.owned.length}` },
                  { value: "wanted", label: `Wanted ${gallery.wanted.length}` },
                ]}
              />
            ) : null}
            {gallery[filter].length ? (
              <EveryCardFeed
                key={filter}
                cat={cat}
                rows={gallery[filter]}
                lang="both"
                artistMarks={gallery.marks}
                scrollKey={`artist:${artist}:${filter}`}
              />
            ) : (
              <Empty>
                {filter === "owned"
                  ? "No cards by this artist in your collection yet."
                  : "No cards by this artist on your want list yet."}
              </Empty>
            )}
            {filter !== "all" ? (
              <Button
                onClick={() => {
                  setFilter("all");
                  window.scrollTo({ top: 0 });
                }}
              >
                See all {gallery.all.length} · EN + JP
              </Button>
            ) : null}
          </>
        ) : (
          <Empty>No cards credited to this artist in the catalog yet.</Empty>
        )
      ) : isError ? (
        <LoadError text="Couldn't load this artist's cards." onRetry={() => void refetch()} />
      ) : (
        <SkeletonGrid className="ex-grid" count={6} />
      )}
    </>
  );
}
