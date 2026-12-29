import { useOverlayNav } from "~/app/overlayNav";
import { Sheet, SheetHead } from "~/ui/Sheet";
import { Button } from "~/components/ui/button";
import { CardImage } from "~/ui/CardImage";
import { formatDate } from "~/lib/format";
import { usePriceHistory } from "../cards/history";
import { useCards } from "../cards/api";
import { cardImageSrc } from "../cards/image";
import { changesToday } from "./changes";
import { ResumeComparison } from "./ResumeComparison";

export function TodaySheet({ day, close }: { day: string; close: () => void }) {
  const { open } = useOverlayNav();
  const { cards, loaded, failed } = useCards();
  const history = usePriceHistory();
  const rows = history.data ? changesToday(cards, history.data, day) : [];
  return (
    <Sheet label="Today’s changes" onClose={close}>
      <SheetHead title="What changed today?" />
      <p className="hint">{formatDate(day)} · Want list · TCGplayer market</p>
      {failed || history.isError || history.data === null ? (
        <p role="alert">Couldn’t check today’s prices.</p>
      ) : !loaded || history.isPending ? (
        <p role="status">Checking exact printings…</p>
      ) : rows.length ? (
        rows.map(({ card, reason }) => (
          <Button
            key={card.id}
            variant="ghost"
            className="h-auto w-full justify-start gap-3 px-0 py-3 text-left whitespace-normal"
            onClick={() => {
              close();
              open({ card: card.id });
            }}
          >
            <span className="relative w-14 shrink-0 aspect-[5/7] overflow-hidden rounded">
              <CardImage src={cardImageSrc(card)} name={card.name} />
            </span>
            <span className="grid gap-1">
              <b>
                {card.name} · {card.lang} #{card.number}
              </b>
              <small className="font-normal text-muted-foreground">
                {card.set} · {card.tcg?.sub}
              </small>
              <span>{reason}</span>
            </span>
          </Button>
        ))
      ) : (
        <p className="my-4">No confirmed updates for today.</p>
      )}
      <p className="hint">
        Up to six wants with release dates today, first observed prices or drops of 10% or more since the
        previous reading. Prices don’t confirm stock.
      </p>
      <ResumeComparison close={close} />
    </Sheet>
  );
}
