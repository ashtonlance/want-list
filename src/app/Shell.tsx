import { useQueryClient } from "@tanstack/react-query";
import { Outlet, useLocation, useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useRealtimeSync } from "~/data/realtime";
import { AuthProvider } from "~/features/auth/AuthProvider";
import { useSetNameCleanup } from "~/features/cards/useSetNameCleanup";
import { usePriceBackfill } from "~/features/cards/usePriceBackfill";
import { Datalists } from "~/features/list/Datalists";
import { catalogQuery, warmCatalog } from "~/features/catalog/catalog";
import { whenIdle } from "~/lib/idle";
import { useDesktop } from "~/lib/useMediaQuery";
import { LightboxProvider } from "~/ui/Lightbox";
import { ToastProvider } from "~/ui/Toast";
import { OfflineBanner } from "./OfflineBanner";
import { OverlayHost } from "./OverlayHost";
import { SideNav } from "./SideNav";
import { SideSlot } from "~/ui/sideSlot";
import { TabBar } from "./TabBar";
import { UpdatePrompt } from "./UpdatePrompt";
import { Topbar } from "./Topbar";
import { useSectionMemory } from "./useSectionMemory";
import { useShortcuts } from "./useShortcuts";
import { useTileKeys } from "./useTileKeys";
import { prefs } from "./prefs";
import { explorePath, isSharePath, sectionOf } from "./sections";

/** The frame around every screen: top bar, tab bar (side bar on a desktop), sheets, and the app-wide providers. */
export function Shell() {
  return (
    <AuthProvider>
      <ToastProvider>
        <LightboxProvider>
          <Frame />
        </LightboxProvider>
      </ToastProvider>
    </AuthProvider>
  );
}

function Frame() {
  // The shared want list is a read-only page for family and friends: no tabs, sheets, live sync or edits.
  const shared = isSharePath(useLocation({ select: (l) => l.pathname }));
  return shared ? (
    <main className="wrap share-wrap">
      <Outlet />
    </main>
  ) : (
    <AppFrame />
  );
}

/** Warm the remembered tab once, after the initial screen has rendered. The shared page skips this. */
function useWarmExplore() {
  const client = useQueryClient();
  const router = useRouter();
  useEffect(() => {
    const connection = (
      navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }
    ).connection;
    if (connection?.saveData || connection?.effectiveType?.includes("2g") || !navigator.onLine) return;
    return whenIdle(() => {
      if (sectionOf(router.state.location.pathname) === "explore") return;
      void router.preloadRoute({ to: explorePath(prefs.exploreTab.get()) }).catch(() => undefined);
      // Share the request with an early tap or an editor already loading the catalog.
      if (
        !client.getQueryData(catalogQuery.queryKey) &&
        !client.isFetching({ queryKey: catalogQuery.queryKey })
      )
        warmCatalog();
    }, 1500);
  }, [client, router]);
}

function AppFrame() {
  useWarmExplore();
  useRealtimeSync();
  useSectionMemory();
  useSetNameCleanup();
  usePriceBackfill();
  const desktop = useDesktop();
  useTileKeys(desktop);
  useShortcuts(desktop);
  const [slot, setSlot] = useState<HTMLDivElement | null>(null);
  return (
    <SideSlot value={desktop ? slot : null}>
      {desktop ? <SideNav slotRef={setSlot} /> : null}
      <Topbar />
      <main className="wrap">
        <OfflineBanner />
        <Outlet />
      </main>
      {desktop ? null : <TabBar />}
      <OverlayHost />
      <Datalists />
      <UpdatePrompt />
    </SideSlot>
  );
}
