import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { BrowseHeader } from "./BrowseHeader";

const { open, navigate } = vi.hoisted(() => ({ open: vi.fn(), navigate: vi.fn() }));
vi.mock("~/app/overlayNav", () => ({ useOverlayNav: () => ({ open }) }));
vi.mock("~/features/auth/AuthProvider", () => ({ useAuth: () => ({ email: null }) }));
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => navigate }));
vi.mock("./state", () => ({ tabSearch: { get: () => ({ picks: { coll: "Night" } }) } }));

afterEach(cleanup);

it("keeps scope, account and saved recommendations accessible alongside language selection", () => {
  const onLanguage = vi.fn(),
    onScope = vi.fn(),
    onGems = vi.fn();
  render(
    <BrowseHeader lang="both" scope="All sets" onLanguage={onLanguage} onScope={onScope} onGems={onGems}>
      <input type="search" />
    </BrowseHeader>,
  );
  const button = (name: string) => screen.getByRole("button", { name });
  expect(button("English").getAttribute("aria-pressed")).toBe("true");
  expect(button("Japanese").getAttribute("aria-pressed")).toBe("true");
  fireEvent.click(button("Japanese"));
  expect(onLanguage).toHaveBeenCalledWith("jp");
  fireEvent.click(button("Choose set, All sets"));
  expect(onScope).toHaveBeenCalledOnce();
  fireEvent.click(button("Chinese Gem Packs"));
  expect(onGems).toHaveBeenCalledOnce();
  fireEvent.click(button("Account and sign in"));
  expect(open).toHaveBeenCalledWith({ panel: "account" });
  fireEvent.click(button("For you"));
  expect(navigate).toHaveBeenCalledWith({ to: "/explore/picks", search: { coll: "Night" } });
});

it("names the current Gem Pack volume and leaves a direct way back to English", () => {
  const onLanguage = vi.fn(),
    onScope = vi.fn();
  render(
    <BrowseHeader lang="gems" scope="Vol. 2" onLanguage={onLanguage} onScope={onScope} onGems={vi.fn()}>
      <input type="search" />
    </BrowseHeader>,
  );
  expect(screen.getByRole("button", { name: "Chinese Gem Packs", pressed: true })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Gem Pack volumes, Vol. 2" }));
  expect(onScope).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole("button", { name: "English" }));
  expect(onLanguage).toHaveBeenCalledWith("en");
});
