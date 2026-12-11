import { render } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { ExploreLayout } from "./ExploreLayout";
import { tabSearch } from "./state";

const location = vi.hoisted(() => vi.fn());
vi.mock("@tanstack/react-router", () => ({ useLocation: location, Outlet: () => null }));

it("keeps the Browse search when the next section's URL arrives before unmount", () => {
  location.mockReturnValue({ pathname: "/explore", search: { q: "gengar" } });
  const view = render(<ExploreLayout />);
  expect(tabSearch.get().live.q).toBe("gengar");

  location.mockReturnValue({ pathname: "/binders", search: {} });
  view.rerender(<ExploreLayout />);
  expect(tabSearch.get().live.q).toBe("gengar");
  view.unmount();
});
