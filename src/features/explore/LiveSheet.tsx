import { PrintingSummary } from "./PrintingSummary";
import { PrintingNotice } from "~/features/cards/PrintingNotice";
import { PriceHelp } from "~/features/cards/PriceHelp";
import { Pokedex } from "~/features/dex/Pokedex";
import { Related } from "./Related";
import { GemPrices } from "./gems/GemPrices";
import { checklist } from "./gems/packs";
import { ArtistCredit } from "~/features/explore/ArtistCredit";
import { useState } from "react";
import { Button } from "~/components/ui/button";
import { Skeleton } from "~/components/ui/skeleton";
import { useAuth } from "~/features/auth/AuthProvider";
import { SignInHint } from "~/features/auth/SignInHint";
import { useCards } from "~/features/cards/api";
import { findOnList, useAddCards, type WantOrGot } from "~/features/cards/create";
import { isGot } from "~/features/cards/pricing";
import { formatDate, formatMoney } from "~/lib/format";
import { CardImage, HeroImage } from "~/ui/CardImage";
import { useLightbox } from "~/ui/Lightbox";
import { LoadError } from "~/ui/LoadError";
import { CardScroll, Sheet, SheetHead } from "~/ui/Sheet";
import { useCloseWhen } from "~/ui/useCloseWhen";
import { exploreLightbox, listMark } from "./display";
import { useLiveCard } from "./live";
import { ShopLinks } from "./ShopLinks";
import { useQuickAddTo } from "./quickAdd";
import type { LiveCard } from "./tcgdex";
import { CollectionDestination } from "./CollectionDestination";
import { UPCOMING_PREFIX } from "~/features/upcoming/model";
import { useUpcoming } from "~/features/upcoming/useUpcoming";

/** A card from Explore's live data or the daily catalog: picture, today's price, and adding it. */
export function LiveSheet({ id, onClose }: { id: string; onClose: () => void }) {
  return id.startsWith(UPCOMING_PREFIX) ? (
    <UpcomingDetailSheet id={id} onClose={onClose} />
  ) : (
    <CatalogDetailSheet id={id} onClose={onClose} />
  );
}

function UpcomingDetailSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const { feed, loading } = useUpcoming();
  const card = feed.find((c) => c.id === id);
  const showPhoto = useLightbox();
  return (
    <Sheet label="Card details" onClose={onClose} contentKey={id} dock>
      <SheetHead title="Card" />
      {card ? (
        <>
          <div className="detail-hero">
            <button
              className="detail-img"
              type="button"
              aria-label={`Show ${card.name} full screen`}
              onClick={() =>
                showPhoto({
                  ...exploreLightbox({ ...card, market: null }, card.image, "Unofficial"),
                  referrerPolicy: "no-referrer",
                })
              }
            >
              <CardImage
                src={card.image}
                name={card.name}
                alt={`${card.name} card`}
                referrerPolicy="no-referrer"
              />
            </button>
            <div className="detail-info">
              <div className="name">{card.name}</div>
              <div className="meta">
                <span>{card.set}</span>
                {card.number ? <span className="num">#{card.number}</span> : null}
                <span>{card.lang === "JP" ? "Japanese" : "English"}</span>
              </div>
              <div className="none">Unofficial preview · No TCGplayer price yet</div>
            </div>
          </div>
          <Pokedex name={card.name} />
          {card.source ? (
            <p className="detail-note">
              <a href={card.source} target="_blank" rel="noopener noreferrer">
                View source
              </a>
            </p>
          ) : null}
        </>
      ) : (
        <p className="hint">
          {loading ? "Loading card…" : "No verified image of this printing is available."}
        </p>
      )}
    </Sheet>
  );
}

function CatalogDetailSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const { card, failed, missing, retry } = useLiveCard(id);
  useCloseWhen(missing, onClose);
  return (
    <Sheet label="Card details" onClose={onClose} contentKey={id} dock>
      <SheetHead
        title={card ? `${card.name} · ${card.gem ? "CN" : card.jp ? "JP" : "EN"} #${card.number}` : "Card"}
      />
      {card ? (
        <LiveDetail key={id} card={card} />
      ) : (
        <CardScroll>
          <div className="detail-hero">
            <Skeleton className="detail-img rounded-[14px]" />
            <div className="detail-info">
              <Skeleton className="h-[11px] w-3/5" />
              <Skeleton className="h-[11px] w-2/5" />
            </div>
          </div>
          {failed ? <LoadError text="Couldn't load this card." onRetry={retry} /> : null}
        </CardScroll>
      )}
    </Sheet>
  );
}

function LiveDetail({ card: d }: { card: LiveCard }) {
  const { cards } = useCards();
  const { canWrite } = useAuth();
  const showPhoto = useLightbox();
  const have = findOnList(cards, d);
  const img = d.img;

  return (
    <>
      <CardScroll>
        <div className="detail-hero">
          {img ? (
            <button
              className="detail-img"
              type="button"
              aria-label={`Show ${d.name} full screen`}
              onClick={() => showPhoto(exploreLightbox(d, img, listMark(have)))}
            >
              <HeroImage key={img} src={img} name={d.name} />
            </button>
          ) : (
            <div className="detail-img empty">No photo</div>
          )}
          <div className="detail-info">
            <div className="name">
              {d.name}
              {d.gem ? (
                <span className="ml-2 text-sm font-normal text-muted-foreground" lang="zh-Hans">
                  {d.gem.chinese}
                </span>
              ) : null}
            </div>
            <div className="meta">
              <span>
                {d.gem ? "CN" : d.jp ? "JP" : "EN"} · {d.set}
                {d.gem ? " · " + d.setId : ""}
              </span>
              <span className="num">#{d.number}</span>
            </div>
            <div className="meta">
              {d.rarity ? (
                <span>
                  {d.rarity} {d.gem?.finish}
                </span>
              ) : null}
              <ArtistCredit name={d.illustrator} pid={d.pid} />
            </div>
            {d.gem ? (
              <>
                <div className="none">
                  Simplified Chinese · {d.gem.preview ? "Preview · " : ""}
                  {formatDate(d.gem.date)}
                </div>
                <GemPrices card={d} />
              </>
            ) : d.market != null ? (
              <div className="price">
                <div className="ask">{formatMoney(d.market)}</div>
                <div className="ask-label">
                  TCGplayer market
                  {d.low != null ? `, listings from ${formatMoney(d.low)}` : ""}
                  {d.upd ? ` · ${formatDate(d.upd)}` : ""}
                </div>
              </div>
            ) : (
              <div className="none">No TCGplayer price yet</div>
            )}
          </div>
        </div>
        {have ? (
          <div className="detail-note" style={{ marginTop: 16 }}>
            {isGot(have) ? "✓ Got it" : "✓ On your list"}
          </div>
        ) : canWrite ? null : (
          <SignInHint line action="add cards" />
        )}
        {d.gem || d.market ? <PriceHelp /> : null}
        <Pokedex name={d.name} />
        <Related seed={d} />
        {d.gem ? (
          <p className="detail-note">
            <a
              className="font-semibold text-foreground underline underline-offset-2"
              target="_blank"
              rel="noopener noreferrer"
              href={checklist(d.setId)}
            >
              View {d.gem.preview ? "PikaPanda previews" : "TCGGuy checklist"}
            </a>
          </p>
        ) : (
          <ShopLinks jp={d.jp} name={d.name} set={d.set} number={d.number} pid={d.pid} />
        )}
      </CardScroll>
      {canWrite && !have ? <LiveActions card={d} /> : null}
    </>
  );
}

/** Add to a collection as wanted or owned. */
function LiveActions({ card: d }: { card: LiveCard }) {
  const { cards } = useCards();
  const { fromLive } = useAddCards();
  const quickAddTo = useQuickAddTo();
  const [busy, setBusy] = useState(false);

  const add = async (want: WantOrGot, coll: string) => {
    setBusy(true);
    // On success the card shows as on the list and these buttons go away.
    if (!(await fromLive(d, want, coll))) setBusy(false);
  };

  return (
    <div className="save-strip">
      <PrintingSummary
        set={d.set}
        number={d.number}
        lang={d.gem ? "CN" : d.jp ? "JP" : "EN"}
        variant={d.gem?.finish ?? d.rarity}
      />
      <CollectionDestination compact cardName={d.name} initial={quickAddTo} disabled={busy}>
        {(coll, editing) => (
          <>
            <PrintingNotice cards={cards} candidate={d} collection={coll} />
            <div className="detail-acts" style={{ marginTop: 4 }}>
              <Button variant="default" disabled={busy || editing} onClick={() => void add("want", coll)}>
                Want it
              </Button>
              <Button disabled={busy || editing} onClick={() => void add("got", coll)}>
                Got it
              </Button>
            </div>
          </>
        )}
      </CollectionDestination>
    </div>
  );
}
