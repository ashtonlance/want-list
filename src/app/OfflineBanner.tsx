import { useState } from "react";
import { Button } from "~/components/ui/button";
import { Alert } from "~/components/ui/alert";
import { useOnline } from "~/lib/online";

/** Says so while there's no connection, so a change that can't save never looks like it did. */
export function OfflineBanner() {
  const online = useOnline();
  if (online) return null;
  return <Offline />;
}
function Offline() {
  const [small, shrink] = useState(false);
  if (small)
    return (
      <Button size="sm" className="self-center" onClick={() => shrink(false)}>
        Offline · View limits
      </Button>
    );
  return (
    <Alert variant="muted" role="status">
      You&apos;re offline. List edits need a connection. Try again when online. Device-only pins and binders
      still work.{" "}
      <Button variant="ghost" size="sm" onClick={() => shrink(true)}>
        Got it
      </Button>
    </Alert>
  );
}
