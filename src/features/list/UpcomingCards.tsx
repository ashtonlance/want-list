import { useState, type SubmitEvent } from "react";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";

const KEY = "poke-cards.upcoming.v1";

interface UpcomingCard {
  name: string;
  set: string;
  number: string;
  source: string;
}

function normalizeUpcoming(card: UpcomingCard): UpcomingCard | null {
  const name = card.name.trim().slice(0, 100);
  const set = card.set.trim().slice(0, 100);
  const number = card.number.trim().replace(/^#\s*/, "").slice(0, 40);
  const source = card.source.trim();
  if (!name || !set || source.length > 2048) return null;
  if (source) {
    try {
      const url = new URL(source);
      if (url.protocol !== "https:" || url.username || url.password) return null;
    } catch {
      return null;
    }
  }
  return { name, set, number, source };
}

function readCards(): UpcomingCard[] | null {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    if (!Array.isArray(data)) return null;
    return data.flatMap((card: unknown) => {
      if (!card || typeof card !== "object") return [];
      const value = card as Record<string, unknown>;
      const { name, set, number, source } = value;
      if (
        typeof name !== "string" ||
        typeof set !== "string" ||
        typeof number !== "string" ||
        typeof source !== "string"
      )
        return [];
      return normalizeUpcoming({ name, set, number, source }) ?? [];
    });
  } catch {
    return null;
  }
}

const identity = ({ name, set, number }: UpcomingCard) =>
  JSON.stringify([name, set, number].map((s) => s.toLocaleLowerCase()));

export function UpcomingCards({ onBack }: { onBack: () => void }) {
  const [cards, setCards] = useState(readCards);
  const [error, setError] = useState("");
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);

  function write(next: UpcomingCard[]) {
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
      setCards(next);
      setError("");
      return true;
    } catch {
      setError("Couldn't save on this device. Your list is unchanged.");
      return false;
    }
  }

  function add(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fields = new FormData(form);
    const readField = (key: string) => {
      const value = fields.get(key);
      return typeof value === "string" ? value : "";
    };
    const card = normalizeUpcoming({
      name: readField("name"),
      set: readField("set"),
      number: readField("number"),
      source: readField("source"),
    });
    if (!card) {
      setError("Enter a card and set name, and use an HTTPS link if you include a source.");
      return;
    }
    const latest = readCards();
    if (!latest) {
      setError("Couldn't read the saved list on this device.");
      return;
    }
    if (latest.some((item) => identity(item) === identity(card))) {
      setError("That card is already on your upcoming list.");
      return;
    }
    if (write([...latest, card])) form.reset();
  }

  return (
    <section aria-label="Upcoming card want list">
      <Button variant="link" onClick={onBack}>
        Back to card search
      </Button>
      <p className="hint">
        Keep a want list for cards not yet in the catalog. Entries are unofficial and saved only on this
        device and browser. They won’t sync, appear in shared lists or binders, or show prices.
      </p>
      {cards ? (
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
          <Label className="full">
            Source or image link (optional)
            <Input name="source" type="url" maxLength={2048} placeholder="https://" />
          </Label>
          <div className="actions">
            <Button type="submit">Save upcoming card</Button>
          </div>
        </form>
      ) : (
        <p role="alert">Couldn't read the upcoming list on this device.</p>
      )}
      {error ? <p role="alert">{error}</p> : null}
      {cards?.length ? (
        <ul aria-label="Saved upcoming cards" className="space-y-3">
          {cards.map((card) => {
            const key = identity(card);
            return (
              <li key={key}>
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
                {confirmRemove === key ? (
                  <>
                    <Button
                      variant="link"
                      onClick={() => {
                        const latest = readCards();
                        if (latest && write(latest.filter((item) => identity(item) !== key)))
                          setConfirmRemove(null);
                        else if (!latest) setError("Couldn't read the saved list on this device.");
                      }}
                    >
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
                    onClick={() => setConfirmRemove(key)}
                  >
                    Remove
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}
