import { Button } from "~/components/ui/button";
import { useOverlayNav } from "~/app/overlayNav";
import { lastComparison, resume } from "./hunt";

export function ResumeComparison({ close }: { close: () => void }) {
  const item = lastComparison();
  const { open } = useOverlayNav();
  if (!item) return null;
  return (
    <Button
      className="w-full"
      onClick={() => {
        close();
        resume(item);
        open({ live: item.seed });
      }}
    >
      Resume comparison · {item.name}
    </Button>
  );
}
