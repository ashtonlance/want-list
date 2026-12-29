import { PrintingSummary } from "./PrintingSummary";
import { PrintingNotice } from "~/features/cards/PrintingNotice";
import { PriceHelp } from "~/features/cards/PriceHelp";
import { Pokedex } from "~/features/dex/Pokedex";
import { printings } from "./recs/illustrations";
import { printKey } from "./recs/identity";
import { Related } from "./Related";
import { ArtistCredit } from "~/features/explore/ArtistCredit";
import { useState } from "react";
import { Button } from "~/components/ui/button";
import { useAuth } from "~/features/auth/AuthProvider";
import { SignInHint } from "~/features/auth/SignInHint";
import { useCards } from "~/features/cards/api";
import { useAddCards, type WantOrGot } from "~/features/cards/create";
import { formatDate, formatMoney } from "~/lib/format";
import { HeroImage } from "~/ui/CardImage";
import { useLightbox } from "~/ui/Lightbox";
import { CardScroll, Sheet, SheetHead } from "~/ui/Sheet";
import { useCloseWhen } from "~/ui/useCloseWhen";
import { exploreLightbox } from "./display";
import { useLiveCard } from "./live";
import { pickImage, pickMark, reasonWithoutRarity, WILDCARDS, withLive, type PickCard } from "./picks";
import { ShopLinks } from "./ShopLinks";
import { PickFeedback } from "./PickFeedback";
import { GemPrices } from "./gems/GemPrices";
import { usePicks } from "./usePicks";
import { CollectionDestination } from "./CollectionDestination";

/** A card Claude picked: why, today's price, and adding or passing on it. */
export function PickSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const { picks, loaded } = usePicks();
  const pick = picks.find((p) => p.id === id);
  useCloseWhen(loaded && !pick, onClose);
  if (!pick) return null;
  return (
    <Sheet label="Card details" onClose={onClose} contentKey={id} dock>
      <PickDetail key={id} pick={pick} />
    </Sheet>
  );
}

function PickDetail({ pick }: { pick: PickCard }) {
  const { card: live } = useLiveCard(pick.tcgdexId);
  const p = withLive(pick, live ?? undefined);
  const { cards } = useCards();
  const { canWrite } = useAuth();
  const showPhoto = useLightbox();
  const src = pickImage(p, live ?? undefined);
  const why = reasonWithoutRarity(p.reason, p.rarity);
  const mark = pickMark(cards, p);

  return (
    <>
      <SheetHead title={`${p.name} · ${p.lang} #${p.number}`} />
      <CardScroll>
        <div className="detail-hero">
          {src ? (
            <button
              className="detail-img"
              type="button"
              aria-label={`Show ${p.name} full screen`}
              onClick={() => showPhoto(exploreLightbox(p, src, mark))}
            >
              <HeroImage key={src} src={src} name={p.name} />
            </button>
          ) : (
            <div className="detail-img empty">No photo</div>
          )}
          <div className="detail-info">
            <div className="name">{p.name}</div>
            <div className="meta">
              <span>
                {p.lang} · {p.set}
                {p.preview ? " · Preview" : ""}
              </span>
              <span className="num">#{p.number}</span>
            </div>
            <div className="meta">
              {p.rarity ? (
                <span>
                  {p.rarity} {p.gemCard?.gem.finish}
                </span>
              ) : null}
              <ArtistCredit name={p.illustrator} pid={p.tcgProduct} />
            </div>
            {p.gemCard ? (
              <GemPrices card={p.gemCard} />
            ) : p.market != null ? (
              <div className="price">
                <div className="ask">~{formatMoney(p.market)}</div>
                <div className="ask-label">
                  {p.live ? "Live TCGplayer market" : "TCGplayer market"}, before shipping
                  {p.priceAsOf ? ` · ${formatDate(p.priceAsOf)}` : ""}
                </div>
              </div>
            ) : (
              <div className="none">No market price yet</div>
            )}
          </div>
        </div>
        {why ? (
          <p className="detail-why" style={{ marginTop: 14 }}>
            {why}
          </p>
        ) : null}
        {mark ? (
          <div className="detail-note" style={{ marginTop: 16 }}>
            ✓ {mark}
          </div>
        ) : canWrite ? (
          <PickFeedback pick={p} />
        ) : (
          <SignInHint line action="add cards" />
        )}
        {p.gemCard || p.market ? <PriceHelp /> : null}
        <Pokedex name={p.name} />
        <Related seed={p.gemCard ?? p} count={printings(printKey(p)).length} />
        {!p.gemCard ? (
          <ShopLinks jp={p.lang === "JP"} name={p.name} set={p.set} number={p.number} pid={p.tcgProduct} />
        ) : null}
      </CardScroll>
      {canWrite && !mark ? <PickActions pick={p} /> : null}
    </>
  );
}

/** Add to a collection as wanted or owned, or pass on it (and bring it back). */
function PickActions({ pick: p }: { pick: PickCard }) {
  const { cards } = useCards();
  const { fromPick } = useAddCards();
  const initial = p.coll === WILDCARDS ? "" : p.coll;
  const [busy, setBusy] = useState(false);

  const add = async (want: WantOrGot, coll: string) => {
    setBusy(true);
    // On success the pick shows as added and these buttons go away.
    if (!(await fromPick(p, want, coll))) setBusy(false);
  };

  return (
    <div className="save-strip">
      <PrintingSummary
        set={p.set}
        number={p.number}
        lang={p.lang}
        variant={p.gemCard?.gem.finish ?? p.rarity}
      />
      <CollectionDestination compact cardName={p.name} initial={initial} disabled={busy}>
        {(coll, editing) => (
          <>
            <PrintingNotice cards={cards} candidate={p} collection={coll} />
            <div className="detail-acts" style={{ marginTop: 4 }}>
              <Button
                variant="default"
                className="w-full"
                data-act="want"
                disabled={busy || editing}
                onClick={() => void add("want", coll)}
              >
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
