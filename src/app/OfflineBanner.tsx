import { Alert } from "~/components/ui/alert";
import { useOnline } from "~/lib/online";

/** Says so while there's no connection, so a change that can't save never looks like it did. */
export function OfflineBanner() {
  const online = useOnline();
  if (online) return null;
  return (
    <Alert variant="muted" role="status">
      You&apos;re offline. List edits need a connection. Try again when online. Device-only pins and binders
      still work.
    </Alert>
  );
}
