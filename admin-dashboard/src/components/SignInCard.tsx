import { useRef, useState, type FormEvent } from "react";
import {
  getMultiFactorResolver,
  PhoneAuthProvider,
  PhoneMultiFactorGenerator,
  RecaptchaVerifier,
  signInWithEmailAndPassword,
  TotpMultiFactorGenerator,
  type Auth,
  type MultiFactorError,
  type MultiFactorInfo,
  type MultiFactorResolver,
  type PhoneMultiFactorInfo,
} from "@firebase/auth";
import { ArrowRight, KeyRound, LockKeyhole, Mail, ShieldCheck } from "lucide-react";

interface SignInCardProps {
  auth: Auth;
  notice?: string;
  onAttempt: () => void;
}

function factorLabel(hint: MultiFactorInfo): string {
  if (hint.factorId === "phone") {
    const phone = (hint as PhoneMultiFactorInfo).phoneNumber || "enrolled phone";
    return `Text message · ${phone.replace(/\d(?=\d{2})/g, "•")}`;
  }
  if (hint.factorId === "totp") return "Authenticator app · one-time code";
  return "Enrolled second factor";
}

function safeAuthError(error: unknown): string {
  const code = typeof error === "object" && error !== null && "code" in error
    ? String((error as { code?: unknown }).code ?? "")
    : "";
  if (code.includes("invalid-credential") || code.includes("user-not-found") || code.includes("wrong-password")) {
    return "Sign-in could not be verified. Check your account details or contact the access owner.";
  }
  if (code.includes("too-many-requests")) return "Too many attempts. Wait and try again later.";
  if (code.includes("network-request-failed")) return "The sign-in service is unreachable. Check your connection.";
  return "Authentication did not complete. No operator account was created.";
}

export function SignInCard({ auth, notice, onAttempt }: SignInCardProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [resolver, setResolver] = useState<MultiFactorResolver | null>(null);
  const [factor, setFactor] = useState<MultiFactorInfo | null>(null);
  const [verificationId, setVerificationId] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const recaptchaHost = useRef<HTMLDivElement>(null);
  const recaptcha = useRef<RecaptchaVerifier | null>(null);

  const submitPassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setInfo("");
    setBusy(true);
    onAttempt();
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
      setPassword("");
    } catch (caught) {
      const code = typeof caught === "object" && caught !== null && "code" in caught
        ? String((caught as { code?: unknown }).code ?? "")
        : "";
      if (code === "auth/multi-factor-auth-required") {
        try {
          const nextResolver = getMultiFactorResolver(auth, caught as MultiFactorError);
          const nextFactor = nextResolver.hints.find((hint) => hint.factorId === "totp" || hint.factorId === "phone") ?? null;
          setResolver(nextResolver);
          setFactor(nextFactor);
          setInfo(nextFactor ? "Complete your enrolled second factor to continue." : "No supported MFA factor is enrolled for this account.");
          setPassword("");
        } catch {
          setError("The MFA challenge could not be initialized. Contact the access owner.");
        }
      } else {
        setError(safeAuthError(caught));
      }
    } finally {
      setBusy(false);
    }
  };

  const sendPhoneCode = async () => {
    if (!resolver || !factor || factor.factorId !== "phone" || !recaptchaHost.current) return;
    setBusy(true);
    setError("");
    setInfo("");
    try {
      recaptcha.current?.clear();
      recaptcha.current = new RecaptchaVerifier(auth, recaptchaHost.current, { size: "invisible" });
      const provider = new PhoneAuthProvider(auth);
      const id = await provider.verifyPhoneNumber({
        multiFactorHint: factor as PhoneMultiFactorInfo,
        session: resolver.session,
      }, recaptcha.current);
      setVerificationId(id);
      setInfo("A verification code was sent to the enrolled factor.");
    } catch {
      setError("The second-factor challenge could not be sent. Try again or contact the access owner.");
    } finally {
      setBusy(false);
    }
  };

  const submitSecondFactor = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!resolver || !factor || code.trim().length < 6) return;
    setBusy(true);
    setError("");
    setInfo("");
    try {
      if (factor.factorId === "totp") {
        await resolver.resolveSignIn(TotpMultiFactorGenerator.assertionForSignIn(factor.uid, code.trim()));
      } else if (factor.factorId === "phone" && verificationId) {
        const credential = PhoneAuthProvider.credential(verificationId, code.trim());
        await resolver.resolveSignIn(PhoneMultiFactorGenerator.assertion(credential));
      } else {
        setError("Choose an enrolled phone or authenticator factor.");
        return;
      }
      setResolver(null);
      setFactor(null);
      setCode("");
      setVerificationId("");
      setInfo("Second factor verified. Checking server authorization…");
    } catch {
      setError("That second-factor code could not be verified.");
    } finally {
      recaptcha.current?.clear();
      recaptcha.current = null;
      setBusy(false);
    }
  };

  const cancelMfa = () => {
    setResolver(null);
    setFactor(null);
    setVerificationId("");
    setCode("");
    setInfo("");
    setError("");
  };

  const hasSupportedFactor = resolver?.hints.some((hint) => hint.factorId === "totp" || hint.factorId === "phone") ?? false;

  return (
    <section className="signin-card" aria-labelledby="signin-title">
      <div className="signin-brand-mark"><LockKeyhole size={19} strokeWidth={2.2} /></div>
      <div className="eyebrow">RESTRICTED OPERATOR ACCESS</div>
      <h1 id="signin-title">Sign in to Operations</h1>
      <p className="signin-intro">Use an owner-provisioned account. This portal does not create operator accounts.</p>
      {notice && <div className="signin-notice" role="status"><ShieldCheck size={16} />{notice}</div>}
      {error && <div className="signin-error" role="alert">{error}</div>}
      {info && <div className="signin-info" role="status">{info}</div>}

      {resolver ? (
        <form className="signin-form" onSubmit={submitSecondFactor}>
          {!hasSupportedFactor ? (
            <div className="mfa-blocked">
              <ShieldCheck size={19} />
              <span>No supported second factor is enrolled. Ask the account owner to configure MFA; access remains blocked.</span>
            </div>
          ) : (
            <>
              <label className="field-label" htmlFor="mfa-factor">Enrolled factor</label>
              <select
                id="mfa-factor"
                className="input-control"
                value={factor?.uid ?? ""}
                onChange={(event) => {
                  setFactor(resolver.hints.find((hint) => hint.uid === event.target.value) ?? null);
                  setVerificationId("");
                  setCode("");
                  setInfo("");
                  setError("");
                }}
              >
                {resolver.hints
                  .filter((hint) => hint.factorId === "totp" || hint.factorId === "phone")
                  .map((hint) => <option key={hint.uid} value={hint.uid}>{factorLabel(hint)}</option>)}
              </select>
              {factor?.factorId === "phone" && !verificationId ? (
                <button className="button button-primary button-full" type="button" onClick={sendPhoneCode} disabled={busy}>
                  {busy ? "Sending…" : "Send verification code"}<ArrowRight size={16} />
                </button>
              ) : (
                <>
                  <label className="field-label" htmlFor="mfa-code">{factor?.factorId === "totp" ? "Authenticator code" : "Verification code"}</label>
                  <div className="input-wrap"><KeyRound size={16} /><input id="mfa-code" className="input-control" inputMode="numeric" autoComplete="one-time-code" maxLength={8} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))} placeholder="000000" /></div>
                  <button className="button button-primary button-full" type="submit" disabled={busy || code.trim().length < 6}>
                    {busy ? "Verifying…" : "Verify and continue"}<ArrowRight size={16} />
                  </button>
                </>
              )}
            </>
          )}
          <button className="button button-quiet button-full" type="button" onClick={cancelMfa} disabled={busy}>Cancel sign-in</button>
          <div ref={recaptchaHost} aria-hidden="true" className="recaptcha-host" />
        </form>
      ) : (
        <form className="signin-form" onSubmit={submitPassword}>
          <label className="field-label" htmlFor="email">Operator email</label>
          <div className="input-wrap"><Mail size={16} /><input id="email" className="input-control" type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="operator@example.invalid" required /></div>
          <label className="field-label" htmlFor="password">Password</label>
          <div className="input-wrap"><KeyRound size={16} /><input id="password" className="input-control" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required /></div>
          <button className="button button-primary button-full" type="submit" disabled={busy || !email.trim() || !password}>
            {busy ? "Verifying…" : "Continue securely"}<ArrowRight size={16} />
          </button>
        </form>
      )}
      <div className="signin-footer"><ShieldCheck size={15} /><span>MFA is required and checked again by server callables.</span></div>
    </section>
  );
}
