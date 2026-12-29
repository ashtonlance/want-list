import { lazy, Suspense, useState } from "react";
import type { Card } from "../cards/types";
import type { LiveCard } from "./tcgdex";
import type { PickCard } from "./picks";
import { Button } from "~/components/ui/button";
import { forget, restore } from "./hunt";
import { Images } from "lucide-react";
export type Seed = Card | LiveCard | PickCard;
const Results = lazy(() => import("./RelatedResults"));
export function Related({
  seed,
  menuClose,
  count = 1,
}: {
  seed: Seed;
  menuClose?: () => void;
  count?: number;
}) {
  const [expanded, show] = useState(() => !!menuClose || !!restore(seed.id));
  return (
    <section className={menuClose ? "" : "mt-3"}>
      {!menuClose ? (
        <Button
          className="w-full"
          aria-expanded={expanded}
          onClick={() => {
            forget(seed.id);
            show(!expanded);
          }}
        >
          <Images />
          {expanded
            ? "Hide similar cards"
            : count > 1
              ? "Compare " + String(count) + " prints · Find similar"
              : "Find similar"}
        </Button>
      ) : null}
      {expanded ? (
        <Suspense fallback={<p className="hint">Finding cards…</p>}>
          <Results seed={seed} menuClose={menuClose} />
        </Suspense>
      ) : null}
    </section>
  );
}
