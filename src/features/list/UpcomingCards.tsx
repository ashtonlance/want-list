import { useState, type SubmitEvent } from "react";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { useDocWrite } from "~/data/useDocs";
import { useAuth } from "~/features/auth/AuthProvider";
import {
  LOCAL_KEY,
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
  const [error, setError] = useState("");
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);
  const busy = isPending || loading || failed;
  const published = new Set(cards.map((c) => c.id));

  async function publish(card: UpcomingCard) {
    if (!canWrite || busy) return false;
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
    const card = normalizeUpcoming(Object.fromEntries(new FormData(form)));
    if (!card) {
      setError("Enter a card and set name, and use HTTPS for source and image links.");
      return;
    }
    void publish(card).then((ok) => {
      if (ok) form.reset();
    });
  }

  async function publishDraft(card: UpcomingCard) {
    if (!(await publish(card))) return;
    // Never publish previously device-only entries until their explicit Publish button is tapped.
    const left = readLocalDrafts().filter((c) => upcomingId(c) !== upcomingId(card));
    try {
      localStorage.setItem(LOCAL_KEY, JSON.stringify(left));
    } catch {
      /* The shared copy is already saved. */
    }
    setDrafts(left);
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
      <Button variant="link" onClick={onBack}>
        Back to card search
      </Button>
      <p className="hint">
        Published cards are visible to anyone in Explore and marked Unofficial. Don’t include private links.
      </p>
      {canWrite ? (
        <form className="confirm" onSubmit={add}>
          <Label className="wide">
            Card name
            <Input name="name" required maxLength={100} />
          </Label>
          <Label className="wide">
            Set name
            <Input name="set" required maxLength={100} />
          </Label>
          <Label>
            Number (optional)
            <Input name="number" maxLength={40} />
          </Label>
          <Label>
            Language
            <select name="lang" className="rounded border p-2">
              <option value="EN">English</option>
              <option value="JP">Japanese</option>
            </select>
          </Label>
          <Label className="full">
            Public source link (optional)
            <Input name="source" type="url" maxLength={2048} placeholder="https://" />
          </Label>
          <Label className="full">
            Public image URL (optional)
            <Input name="image" type="url" maxLength={2048} placeholder="https://" />
          </Label>
          <div className="actions">
            <Button type="submit" disabled={busy}>
              Publish to Explore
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
                <Button variant="link" disabled={busy} onClick={() => void publishDraft(d)}>
                  Publish draft
                </Button>
              </li>
            ))}
        </ul>
      ) : null}
      {cards.length ? (
        <ul aria-label="Published upcoming cards" className="space-y-3">
          {cards.map((card) => (
            <li key={card.id}>
              <strong>{card.name}</strong> <span className="hint">Unofficial</span>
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
                    <Button variant="link" disabled={busy} onClick={() => void remove(card.id)}>
                      Confirm remove
                    </Button>
                    <Button variant="link" onClick={() => setConfirmRemove(null)}>
                      Cancel
                    </Button>
                  </>
                ) : (
                  <Button
                    variant="link"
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
