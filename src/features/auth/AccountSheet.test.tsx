import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { AccountSheet } from "./AccountSheet";
import { pendingSignIn } from "./signIn";

const auth = vi.hoisted(() => ({ signInWithOtp: vi.fn(), verifyOtp: vi.fn() }));
vi.mock("~/lib/supabase", () => ({ SUPABASE_URL: "https://example.supabase.co", supabase: { auth } }));
vi.mock("./AuthProvider", () => ({ useAuth: () => ({ email: null }) }));
vi.mock("~/ui/Toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("~/ui/Sheet", () => ({
  Sheet: ({ children }: { children: React.ReactNode }) => children,
  SheetHead: () => null,
}));

const email = "tester@example.invalid";
const button = (name: RegExp) => screen.getByRole<HTMLButtonElement>("button", { name });
const code = () => screen.getByLabelText("Sign-in code from the email");
const show = () => render(<AccountSheet onClose={vi.fn()} />);
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.resetAllMocks();
  pendingSignIn.clear();
});

it("remembers the resend cooldown across reopening and restarts it after sending", async () => {
  vi.useFakeTimers();
  auth.signInWithOtp.mockResolvedValue({ error: null });
  const view = show();
  fireEvent.change(screen.getByLabelText("Email to sign in"), { target: { value: email } });
  await act(() => {
    fireEvent.click(button(/Email me/));
    return Promise.resolve();
  });
  expect(auth.signInWithOtp).toHaveBeenCalledWith({
    email,
    options: { emailRedirectTo: location.origin + import.meta.env.BASE_URL },
  });
  expect(button(/Resend in/).disabled).toBe(true);
  view.unmount();
  act(() => {
    vi.advanceTimersByTime(30000);
  });
  show();
  expect(button(/Resend in 30s/).disabled).toBe(true);
  act(() => {
    vi.advanceTimersByTime(30000);
  });
  await act(() => {
    fireEvent.click(button(/Resend code/));
    return Promise.resolve();
  });
  expect(auth.signInWithOtp).toHaveBeenCalledTimes(2);
  expect(button(/Resend in/).disabled).toBe(true);
});

it("verifies pasted digits, handles expiration and permits a second attempt", async () => {
  pendingSignIn.set(email);
  auth.verifyOtp
    .mockResolvedValueOnce({ error: { code: "otp_expired", message: "Rejected" } })
    .mockResolvedValueOnce({ error: null });
  show();
  expect(code().getAttribute("autocomplete")).toBe("one-time-code");
  expect(code().getAttribute("inputmode")).toBe("numeric");
  const digits = "0".repeat(8);
  await act(() => {
    fireEvent.change(code(), { target: { value: digits } });
    return Promise.resolve();
  });
  expect(auth.verifyOtp).toHaveBeenCalledWith({ email, token: digits, type: "email" });
  expect(screen.getByRole("alert").textContent).toContain("Incorrect or expired");
  await act(() => {
    fireEvent.change(code(), { target: { value: digits } });
    return Promise.resolve();
  });
  expect(auth.verifyOtp).toHaveBeenCalledTimes(2);
  expect(screen.queryByRole("alert")).toBeNull();
  expect(localStorage.getItem("wl-signin-pending")).not.toContain(digits);
});
