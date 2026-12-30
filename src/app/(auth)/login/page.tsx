"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth, ApiError } from "@/lib/auth/AuthContext";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { MfaCodeInput } from "@/components/auth/MfaCodeInput";
import { TurnstileWidget } from "@/components/auth/TurnstileWidget";
import { Button } from "@/components/ui/Button";
import {
  canSubmitWithTurnstile,
  isTurnstileConfigured,
} from "@/lib/turnstile";

function MailIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 7l9 6 9-6" />
    </svg>
  );
}

function LockIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
      <rect x="4" y="10.5" width="16" height="10" rx="2" />
      <path strokeLinecap="round" d="M7.5 10.5V7a4.5 4.5 0 019 0v3.5" />
    </svg>
  );
}

function isUnverifiedAccountError(message: unknown) {
  const msg = String(message ?? "").toLowerCase();
  return (
    msg.includes("not activated") ||
    msg.includes("verify your email") ||
    msg.includes("not verified") ||
    msg.includes("account is inactive")
  );
}

export default function LoginPage() {
  const { login, completeMfaLogin } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileKey, setTurnstileKey] = useState(0);
  const turnstileRequired = isTurnstileConfigured();

  const [mfaToken, setMfaToken] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState("");
  const [useRecovery, setUseRecovery] = useState(false);
  const [rememberDevice, setRememberDevice] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!canSubmitWithTurnstile(turnstileRequired, turnstileToken)) {
      setError("Please complete the captcha check");
      return;
    }
    setLoading(true);
    try {
      const result = await login(email, password, remember, turnstileToken);
      if ("mfa_required" in result && result.mfa_required) {
        setMfaToken(result.mfa_token);
        setMfaCode("");
        return;
      }
      router.push("/dashboard");
    } catch (err) {
      setTurnstileToken(null);
      setTurnstileKey((k) => k + 1);
      const message =
        err instanceof ApiError ? err.message : "Something went wrong. Please try again.";
      if (isUnverifiedAccountError(message)) {
        const trimmed = email.trim();
        router.push(
          `/verify-email?email=${encodeURIComponent(trimmed)}&reason=unverified`,
        );
        return;
      }
      setError(message);
    } finally {
      setLoading(false);
    }
  }

  async function handleMfaSubmit(e: FormEvent) {
    e.preventDefault();
    if (!mfaToken) return;
    setError(null);
    setLoading(true);
    try {
      await completeMfaLogin(mfaToken, mfaCode, {
        method: useRecovery ? "recovery" : "totp",
        remember,
        rememberDevice,
      });
      router.push("/dashboard");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "That code didn't match. Try again.");
    } finally {
      setLoading(false);
    }
  }

  const canSubmit =
    !loading && canSubmitWithTurnstile(turnstileRequired, turnstileToken);

  if (mfaToken) {
    return (
      <div>
        <h1 className="mb-1.5 text-2xl font-extrabold tracking-tight">Verification code</h1>
        <p className="mb-7 text-[13.5px] text-muted">
          Enter the 6-digit code from your authenticator app. The QR scan was only needed once, at setup.
        </p>
        <form onSubmit={handleMfaSubmit} className="flex flex-col gap-4">
          <div>
            <div className="mb-1.5 text-[12.5px] font-bold">
              {useRecovery ? "Recovery code" : "Authenticator code"}
            </div>
            <MfaCodeInput
              required
              autoFocus
              value={mfaCode}
              onChange={(e) => setMfaCode(e.target.value)}
              placeholder={useRecovery ? "XXXXX-XXXXX" : "123456"}
              inputMode={useRecovery ? "text" : "numeric"}
            />
          </div>
          <label className="flex items-center gap-2 text-[12.5px] font-medium text-muted select-none">
            <input
              type="checkbox"
              checked={rememberDevice}
              onChange={(e) => setRememberDevice(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-line-strong accent-primary"
            />
            Remember this browser for 30 days
          </label>
          {error && <p className="text-[12.5px] font-medium text-[oklch(0.55_0.19_25)]">{error}</p>}
          <Button type="submit" disabled={loading || !mfaCode.trim()} className="w-full py-3.5 text-[14.5px]">
            {loading ? "Verifying…" : "Continue →"}
          </Button>
          <button
            type="button"
            className="text-[12.5px] font-semibold text-primary hover:text-primary-hover"
            onClick={() => {
              setUseRecovery((v) => !v);
              setMfaCode("");
              setError(null);
            }}
          >
            {useRecovery ? "Use authenticator code instead" : "Use a recovery code instead"}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div>
      <h1 className="mb-1.5 text-2xl font-extrabold tracking-tight">Log in</h1>
      <p className="mb-7 text-[13.5px] text-muted">
        Welcome back. Access your ElementPay Console and payout operations.
      </p>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div>
          <div className="mb-1.5 text-[12.5px] font-bold">Work email</div>
          <div className="relative">
            <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-faint">
              <MailIcon />
            </span>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@company.com"
              className="w-full box-border rounded-lg border border-line-strong py-2.5 pr-3.5 pl-10 font-sans text-[13.5px]"
            />
          </div>
        </div>
        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2.5">
            <span className="text-[12.5px] font-bold whitespace-nowrap">Password</span>
            <Link
              href="/forgot-password"
              className="text-[12.5px] font-semibold whitespace-nowrap text-primary hover:text-primary-hover"
            >
              Forgot password?
            </Link>
          </div>
          <div className="relative">
            <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 z-10 text-faint">
              <LockIcon />
            </span>
            <PasswordInput
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="pl-10"
            />
          </div>
        </div>

        <label className="flex items-center gap-2 text-[12.5px] font-medium text-muted select-none">
          <input
            type="checkbox"
            checked={remember}
            onChange={(e) => setRemember(e.target.checked)}
            className="h-3.5 w-3.5 rounded border-line-strong accent-primary"
          />
          Remember me
        </label>

        <TurnstileWidget
          key={turnstileKey}
          onToken={setTurnstileToken}
          className="w-full"
        />

        {error && <p className="text-[12.5px] font-medium text-[oklch(0.55_0.19_25)]">{error}</p>}

        <Button type="submit" disabled={!canSubmit} className="w-full py-3.5 text-[14.5px]">
          {loading ? "Logging in…" : "Log in →"}
        </Button>
      </form>

      <div className="my-5 flex items-center gap-3">
        <div className="h-px flex-1 bg-line" />
        <span className="text-[12px] font-medium text-faint">or</span>
        <div className="h-px flex-1 bg-line" />
      </div>

      <p className="text-center text-[13px] text-muted">
        No account yet?{" "}
        <Link href="/register" className="font-bold text-primary hover:text-primary-hover">
          Create one
        </Link>
      </p>
    </div>
  );
}
