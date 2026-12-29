import { useDesktop } from "~/lib/useMediaQuery";
import { PlusIcon } from "lucide-react";
import type { CollectionSummary } from "~/features/cards/collections";
import { useOverlayNav } from "~/app/overlayNav";
import { Rail, RailAction, RailItem } from "~/ui/Rail";
import { patchListUi, showCollection } from "./state";

interface Props {
  colls: readonly CollectionSummary[];
  current: string | null;
  cardCount: number;
  canWrite: boolean;
}

export function CollectionTabs({ colls, current, cardCount, canWrite }: Props) {
  const { open } = useOverlayNav();
  const desktop = useDesktop();
  if (!desktop) return null;
  return (
    <Rail label="Collections">
      <RailItem
        label="All cards"
        sub={`${cardCount} cards`}
        pressed={!current}
        onPick={() => showCollection(null)}
      />
      {colls.map((c) => (
        <RailItem
          key={c.name}
          label={c.name}
          sub={`${c.got}/${c.total}`}
          progress={c.total ? c.got / c.total : 0}
          pressed={current === c.name}
          onPick={() => showCollection(c.name)}
        />
      ))}
      {canWrite ? (
        <RailAction
          onClick={() => {
            showCollection(null);
            patchListUi({ collForm: "new" });
          }}
        >
          <PlusIcon />
          New collection
        </RailAction>
      ) : null}
      <RailAction onClick={() => open({ panel: "collections" })}>
        {canWrite ? "Edit collections" : "All collections"}
      </RailAction>
    </Rail>
  );
}
