import { Alert } from "~/components/ui/alert";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { useEffect, useRef, useState } from "react";
import { Sheet, SheetHead } from "~/ui/Sheet";
import { useToast } from "~/ui/Toast";
import { useAuth } from "./AuthProvider";
import {
  CODE_MIN,
  codeDigits,
  findLink,
  RESEND_SECONDS,
  isWholeCode,
  pendingSignIn,
  sendSignInEmail,
  signInWithCode,
  signInWithPastedLink,
} from "./signIn";

/** The code field while it holds digits: big, spaced and centred, like the code in the email. */
const CODE_INPUT =
  "pl-[0.4em] text-center text-[clamp(18px,5vw,26px)] font-semibold tracking-[0.25em] tabular-nums placeholder:text-muted-foreground placeholder:opacity-35";
/** A note above the field: smaller corners and padding than a banner, to sit inside the sheet. */
const MSG = "rounded-[10px] p-3";

const onlyCodeChars = (v: string) => /^[\d\s-]*$/.test(v);

interface CodeFormProps {
  email: string;
  /** Emails a new code. Resolves to an error message, or null. */
  onResend: () => Promise<string | null>;
  onBack: () => void;
}

/**
 * The code from the email. A whole code pasted or filled in from Mail signs in straight away; a typed one
 * signs in on Sign in, since the code's length is a project setting. The email's link pasted here works too.
 * Sending a new code stays on this screen, so a refused resend never loses the code already sent.
 */
function CodeForm({ email, onResend, onBack }: CodeFormProps) {
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);
  const [until, setUntil] = useState(() => Date.now() + pendingSignIn.remaining(email) * 1000);
  const [seconds, setSeconds] = useState(() => pendingSignIn.remaining(email));
  useEffect(() => {
    const tick = () => {
      const left = Math.max(0, Math.ceil((until - Date.now()) / 1000));
      setSeconds(left);
      if (!left) clearInterval(timer);
    };
    const timer = setInterval(tick, 1000);
    tick();
    return () => clearInterval(timer);
  }, [until]);
  const [error, setError] = useState("");
  const tried = useRef("");
  const { toast } = useToast();
  const ready = isWholeCode(value);

  const attempt = async (v: string, force = false) => {
    const url = findLink(v);
    if (busy || resending || (!url && !isWholeCode(v)) || (!force && tried.current === v)) return;
    tried.current = url ? "" : v;
    setBusy(true);
    setError("");
    const err = url ? await signInWithPastedLink(url) : await signInWithCode(email, v);
    setBusy(false);
    if (err) {
      setError(err);
      setValue("");
      tried.current = "";
    }
  };

  const resend = async () => {
    if (busy || resending || seconds > 0) return;
    setResending(true);
    setError("");
    const err = await onResend();
    setResending(false);
    if (err) {
      setError(`Couldn't send a new code: ${err}`);
      return;
    }
    setUntil(Date.now() + RESEND_SECONDS * 1000);
    setValue("");
    tried.current = "";
    toast(`Sent a new code to ${email}`);
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) void attempt(value, true);
        else setError("Enter the code from your email.");
      }}
    >
      <Alert variant="muted" className={MSG}>
        Enter the one-time code sent to <b className="break-all">{email}</b>.
      </Alert>
      <Input
        className={CODE_INPUT}
        readOnly={busy || resending}
        value={value}
        onChange={(e) => {
          const raw = e.target.value;
          if (error) setError("");
          const url = findLink(raw);
          if (url) {
            // Accept older links without leaving their credentials visible in the input.
            setValue("");
            void attempt(url, true);
          } else if (onlyCodeChars(raw)) {
            const digits = codeDigits(raw);
            const prev = codeDigits(value);
            // A whole code arriving at once, new or over the old one, is a paste or Mail's suggestion:
            // sign in without a tap.
            const arrivedWhole =
              digits.length - prev.length > 1 || (digits.length >= prev.length && !digits.startsWith(prev));
            setValue(digits);
            if (arrivedWhole && isWholeCode(digits)) void attempt(digits);
          } else {
            setError("Enter only the digits from the email.");
          }
        }}
        inputMode="numeric"
        autoComplete="one-time-code"
        autoCapitalize="off"
        spellCheck={false}
        placeholder={"0".repeat(CODE_MIN)}
        aria-label="Sign-in code from the email"
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? "code-error" : undefined}
        enterKeyHint="done"
        autoFocus
      />
      {error ? (
        <p className="code-error" id="code-error" role="alert">
          {error}
        </p>
      ) : null}
      <Button variant="default" type="submit" disabled={busy || resending || !ready}>
        {busy ? "Signing in…" : "Sign in"}
      </Button>
      <div className="code-links">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => void resend()}
          disabled={busy || resending || seconds > 0}
        >
          {resending ? "Sending…" : seconds > 0 ? `Resend in ${seconds}s` : "Resend code"}
        </Button>
        <Button variant="ghost" size="sm" onClick={onBack} disabled={busy || resending}>
          Change email
        </Button>
      </div>
      <details className="hint">
        <summary>Only received a link?</summary>
        Copy the sign-in link from your email and paste it into the field above.
      </details>
    </form>
  );
}

type SignInState = "idle" | "sending" | { code: string } | { error: string };

function SignInForm() {
  // A code sent in the last hour reopens on the code screen, even after the phone closed the app.
  const [email, setEmail] = useState(() => pendingSignIn.get() ?? "");
  const [state, setState] = useState<SignInState>(() => {
    const pending = pendingSignIn.get();
    return pending ? { code: pending } : "idle";
  });
  const emailInput = useRef<HTMLInputElement>(null);

  const send = async (to: string) => {
    if (pendingSignIn.remaining(to)) {
      setState({ code: to });
      return;
    }
    setState("sending");
    const error = await sendSignInEmail(to);
    setState(error ? { error } : { code: to });
  };

  if (typeof state === "object" && "code" in state)
    return (
      <CodeForm
        key={state.code}
        email={state.code}
        onResend={() => sendSignInEmail(state.code)}
        onBack={() => {
          setEmail(state.code);
          setState("idle");
        }}
      />
    );

  return (
    <form
      autoComplete="on"
      onSubmit={(e) => {
        e.preventDefault();
        void send(email.trim());
      }}
    >
      <p className="hint">
        Anyone can view the list. Editors sign in with a code from their email, no password.
      </p>
      {typeof state === "object" ? (
        <Alert variant="muted" className={MSG}>
          Couldn&apos;t send the code: {state.error}
        </Alert>
      ) : null}
      <Input
        ref={emailInput}
        type="email"
        readOnly={state === "sending"}
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder="Your email"
        aria-label="Email to sign in"
        autoComplete="email"
        inputMode="email"
        enterKeyHint="send"
      />
      <Button variant="default" type="submit" disabled={state === "sending"}>
        {state === "sending" ? "Sending…" : "Email me a sign-in code"}
      </Button>
      <div className="code-links">
        <Button
          variant="ghost"
          size="sm"
          disabled={state === "sending"}
          onClick={() => {
            if (!emailInput.current?.reportValidity()) return;
            setState({ code: email.trim() });
          }}
        >
          Already have a code?
        </Button>
      </div>
    </form>
  );
}

function SignOutButton({ signOut }: { signOut: () => Promise<boolean> }) {
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      disabled={busy}
      onClick={() => {
        setBusy(true);
        void signOut().then((ok) => {
          setBusy(false);
          if (!ok)
            toast(
              navigator.onLine
                ? "Couldn't sign out. Try again."
                : "You're offline, so you're still signed in. Try again once you're back.",
            );
        });
      }}
    >
      {busy ? "Signing out…" : "Sign out"}
    </Button>
  );
}

export function AccountSheet({ onClose }: { onClose: () => void }) {
  const { email, canWrite, signOut } = useAuth();
  return (
    <Sheet label="Account" onClose={onClose}>
      <SheetHead title={email ? "Account" : "Sign in to edit"} />
      <div className="acct">
        {email ? (
          <div className="acct">
            <div className="acct-who">
              <span className="avatar" aria-hidden="true">
                {email.charAt(0).toUpperCase()}
              </span>
              <div>
                <b>{email}</b>
                <span className="hint">
                  {canWrite ? "You can edit the list." : "This account can view the list but not change it."}
                </span>
              </div>
            </div>
            <SignOutButton signOut={signOut} />
          </div>
        ) : (
          <SignInForm />
        )}
        <details className="mt-4">
          <summary className="cursor-pointer py-3 font-semibold">How prices work</summary>
          <footer className="about">
            <p>
              Check price looks up the card now. Market is the dated TCGplayer price before shipping. A
              listing is an asking price. Only shipped deals include shipping. DoubleHolo opens the set unless
              the card has a saved link.
            </p>
            <p>
              Gem Packs use Cardmarket’s 30-day average and lowest ask in euros. USD estimates use the dated
              ECB rate shown, sometimes the last saved rate. They stay outside USD totals.
            </p>
            <p>
              A manual value on your copy overrides its market value. Gains include only copies with both cost
              and value.
            </p>
          </footer>
        </details>
      </div>
    </Sheet>
  );
}
