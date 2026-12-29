import { NativeSelect, NativeSelectOption } from "~/components/ui/native-select";
import { useState, type SubmitEvent } from "react";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { useDocWrite } from "~/data/useDocs";
import { useAuth } from "~/features/auth/AuthProvider";
import {
  LOCAL_KEY,
  hasMatchingPreviewImage,
  normalizeUpcoming,
  readLocalDrafts,
  upcomingId,
  type UpcomingCard,
} from "~/features/upcoming/model";
import { useUpcoming } from "~/features/upcoming/useUpcoming";

export function UpcomingCards({ onBack }: { onBack: () => void }) {
  const { canWrite } = useAuth();
  const { cards, loading, failed } = useUpcoming();
  const { mutateAsync, isPending } = useDocWrite("layouts");
  const [drafts, setDrafts] = useState(readLocalDrafts);
  const [review, setReview] = useState<UpcomingCard | null>(null);
  const [preview, setPreview] = useState<UpcomingCard | null>(null);
  const [error, setError] = useState("");
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);
  const busy = isPending || loading || failed;
  const published = new Set(cards.filter((c) => hasMatchingPreviewImage(c)).map((c) => c.id));

  async function publish(card: UpcomingCard) {
    if (!canWrite || busy) return false;
    if (!card.image || card.imageLang !== card.lang) {
      setError("Add an image of this exact printing in the selected language.");
      return false;
    }
    const id = upcomingId(card);
    if (published.has(id)) {
      setError("That card is already in Explore.");
      return false;
    }
    try {
      await mutateAsync({
        kind: "set",
        id,
        data: { ...card, kind: "upcoming-card", published: new Date().toISOString() },
      });
      setError("");
      return true;
    } catch {
      setError("Couldn't publish the card. Check your connection or sign in as an editor.");
      return false;
    }
  }

  function add(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const values = new FormData(form);
    const card = normalizeUpcoming(Object.fromEntries(values));
    if (!card) {
      setError("Enter a card and set name, and use HTTPS for source and image links.");
      return;
    }
    if (!preview) {
      setError("");
      setPreview(card);
      return;
    }
    if (JSON.stringify(card) !== JSON.stringify(preview)) {
      setPreview(card);
      return;
    }
    void publish({ ...card, imageLang: values.get("exact") === "on" ? card.lang : undefined }).then((ok) => {
      if (!ok) return;
      setPreview(null);
      form.reset();
      if (review) {
        const left = readLocalDrafts().filter((c) => upcomingId(c) !== upcomingId(review));
        try {
          localStorage.setItem(LOCAL_KEY, JSON.stringify(left));
        } catch {
          // The shared copy is already saved.
        }
        setDrafts(left);
        setReview(null);
      }
    });
  }

  async function remove(id: string) {
    if (!canWrite || busy) return;
    try {
      await mutateAsync({ kind: "delete", id });
      setConfirmRemove(null);
      setError("");
    } catch {
      setError("Couldn't remove the card. Try again.");
    }
  }

  return (
    <section aria-label="Upcoming cards in Explore">
      <Button variant="ghost" size="sm" onClick={onBack}>
        Back to card search
      </Button>
      <p className="hint">
        Only publish with a public image of the exact printing, in the card’s language. Published cards are
        visible to anyone in Explore.
      </p>
      {canWrite ? (
        <form
          key={review ? upcomingId(review) : "new"}
          className="confirm"
          onChange={() => setPreview(null)}
          onSubmit={add}
        >
          <Label className="wide">
            Card name
            <Input name="name" required maxLength={100} defaultValue={review?.name} />
          </Label>
          <Label className="wide">
            Set name
            <Input name="set" required maxLength={100} defaultValue={review?.set} />
          </Label>
          <Label>
            Number (optional)
            <Input name="number" maxLength={40} defaultValue={review?.number} />
          </Label>
          <Label>
            Language
            <NativeSelect name="lang" defaultValue={review?.lang ?? "EN"} className="rounded border p-2">
              <NativeSelectOption value="EN">English</NativeSelectOption>
              <NativeSelectOption value="JP">Japanese</NativeSelectOption>
            </NativeSelect>
          </Label>
          <h4 className="full">Source and printing proof</h4>
          <Label className="full">
            Public source link (optional)
            <Input
              name="source"
              type="url"
              maxLength={2048}
              placeholder="https://"
              defaultValue={review?.source}
            />
          </Label>
          <Label className="full">
            Public image URL
            <Input
              name="image"
              type="url"
              required
              maxLength={2048}
              placeholder="https://"
              defaultValue={review?.image}
            />
          </Label>
          <Label className="full flex! flex-row! items-center gap-2">
            <input className="w-5! h-5! shrink-0" name="exact" type="checkbox" required />
            This image shows the exact printing in the selected language
          </Label>
          {preview ? (
            <div className="full flex items-center gap-3 text-sm">
              <img
                referrerPolicy="no-referrer"
                src={preview.image}
                alt={preview.name}
                className="w-20 rounded"
              />
              <p>
                <b>
                  {preview.name} · {preview.lang} {preview.number}
                </b>
                <br />
                {preview.set}
                <br />
                Unofficial preview · Visible to everyone in Explore
              </p>
            </div>
          ) : null}
          <div className="actions">
            <Button type="submit" variant="default" disabled={busy}>
              {preview ? "Publish to Explore" : "Preview public card"}
            </Button>
          </div>
        </form>
      ) : (
        <p className="hint">Sign in as an editor to publish.</p>
      )}
      {failed ? <p role="alert">Couldn’t load the published cards.</p> : null}
      {error ? <p role="alert">{error}</p> : null}
      {canWrite && drafts.some((d) => !published.has(upcomingId(d))) ? (
        <ul aria-label="Device-only drafts">
          {drafts
            .filter((d) => !published.has(upcomingId(d)))
            .map((d) => (
              <li key={upcomingId(d)}>
                {d.name} · {d.set}{" "}
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={busy}
                  onClick={() => {
                    setPreview(null);
                    setReview(d);
                  }}
                >
                  Review draft
                </Button>
              </li>
            ))}
        </ul>
      ) : null}
      {cards.length ? (
        <ul aria-label="Published upcoming cards" className="space-y-3">
          {cards.map((card) => (
            <li key={card.id}>
              <strong>{card.name}</strong>{" "}
              <span className="hint">
                {hasMatchingPreviewImage(card) ? "Unofficial" : "Hidden · exact image needed"}
              </span>
              <div>
                {card.set}
                {card.number ? " · #" + card.number : ""}
              </div>
              {card.source ? (
                <a href={card.source} target="_blank" rel="noopener noreferrer">
                  Open source
                </a>
              ) : null}
              {canWrite &&
                (confirmRemove === card.id ? (
                  <>
                    <Button
                      size="sm"
                      variant="destructive"
                      disabled={busy}
                      onClick={() => void remove(card.id)}
                    >
                      Confirm remove
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setConfirmRemove(null)}>
                      Cancel
                    </Button>
                  </>
                ) : (
                  <Button
                    size="sm"
                    variant="destructive"
                    aria-label={`Remove ${card.name}`}
                    onClick={() => setConfirmRemove(card.id)}
                  >
                    Remove
                  </Button>
                ))}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
