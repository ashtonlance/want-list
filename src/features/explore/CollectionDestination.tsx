import { useState, type ReactNode } from "react";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Select } from "~/ui/Select";
import { cleanName } from "~/lib/format";
import { useCollections, useCollectionWrites } from "~/features/cards/useCollections";

interface Props {
  cardName: string;
  initial: string;
  disabled: boolean;
  children: (collection: string, editing: boolean) => ReactNode;
}

interface Edit {
  from: string | null;
  text: string;
}

/** Create or rename in place; only the separate Want it/Got it buttons add the card. */
export function CollectionDestination({ cardName, initial, disabled, children }: Props) {
  const { collections, loaded } = useCollections();
  const { create, rename } = useCollectionWrites();
  const [picked, setPicked] = useState<string | null>(null);
  const [editor, setEditor] = useState<Edit | null>(null);
  const [saving, setSaving] = useState(false);
  const wanted = picked ?? initial;
  const exists = collections.some((c) => c.name === wanted);
  const collection = loaded && !exists ? "" : wanted;
  const options = [
    { value: "", label: "No collection" },
    ...collections.map((c) => ({ value: c.name, label: c.name })),
  ];
  const name = cleanName(editor?.text);

  async function save() {
    if (!editor || !name || saving) return;
    setSaving(true);
    try {
      const ok = editor.from ? await rename(editor.from, name) : await create(name);
      if (!ok) return;
      setPicked(name);
      setEditor(null);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Label className="mb-2.5">
        <span>Add to</span>
        <Select
          aria-label={`Collection for ${cardName}`}
          value={collection}
          options={options}
          disabled={disabled || saving || editor !== null}
          onChange={setPicked}
        />
      </Label>
      {editor ? (
        <form
          className="inline-form mb-3"
          autoComplete="off"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <Input
            autoFocus
            className="w-auto flex-[1_1_180px]"
            value={editor.text}
            disabled={saving}
            aria-label={editor.from ? "New name for collection" : "New collection name"}
            placeholder={editor.from ? "Collection name" : "Name the collection"}
            onChange={(e) => setEditor({ ...editor, text: e.target.value })}
          />
          <Button size="sm" variant="default" type="submit" disabled={saving || !name}>
            {editor.from ? "Save name" : "Create collection"}
          </Button>
          <Button size="sm" type="button" disabled={saving} onClick={() => setEditor(null)}>
            Cancel
          </Button>
        </form>
      ) : (
        <div className="mb-3 flex flex-wrap gap-2">
          <Button
            size="sm"
            type="button"
            disabled={!loaded || disabled}
            onClick={() => setEditor({ from: null, text: "" })}
          >
            New collection
          </Button>
          <Button
            size="sm"
            type="button"
            disabled={!loaded || !exists || disabled}
            onClick={() => setEditor({ from: collection, text: collection })}
          >
            Rename collection
          </Button>
        </div>
      )}
      {children(collection, editor !== null)}
    </>
  );
}
