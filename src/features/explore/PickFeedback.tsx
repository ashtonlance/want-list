import { useState } from "react";
import { Button } from "~/components/ui/button";
import { ThumbsUp, CircleMinus } from "lucide-react";
import type { PickCard, Feedback } from "./picks";
import { usePickStatus } from "./usePickStatus";
export function PickFeedback({ pick: p, done }: { pick: PickCard; done?: () => void }) {
  const [asking, set] = useState(false);
  const save = usePickStatus();
  function send(signal?: Feedback) {
    done?.();
    set(false);
    void save(p, signal && signal !== "more" ? "passed" : "new", true, signal);
  }
  if (p.status === "passed")
    return (
      <Button className="w-full" onClick={() => send()}>
        Bring back
      </Button>
    );
  const style = done ? "w-full justify-start gap-3 px-3" : "flex-1 px-2 text-sm";
  return asking ? (
    <div className="grid gap-1">
      <span className="px-2 pt-2 text-xs text-muted-foreground">Pass on {p.name}</span>
      <Button variant="ghost" onClick={() => send("price")}>
        Too expensive
      </Button>
      <Button variant="ghost" onClick={() => send("style")}>
        Not my style
      </Button>
      <Button variant="ghost" onClick={() => send("skip")}>
        Not interested
      </Button>
      <Button variant="ghost" onClick={() => set(false)}>
        Cancel
      </Button>
    </div>
  ) : (
    <div className={done ? "" : "mt-2 flex flex-wrap gap-1"}>
      <Button
        variant="ghost"
        className={style}
        aria-pressed={p.feedback === "more"}
        onClick={() => send(p.feedback === "more" ? undefined : "more")}
      >
        <ThumbsUp />
        {p.feedback === "more" ? "Liked · Undo" : "More like this"}
      </Button>
      <Button variant="ghost" className={style} data-act="pass" onClick={() => set(true)}>
        <CircleMinus />
        Pass
      </Button>
    </div>
  );
}
