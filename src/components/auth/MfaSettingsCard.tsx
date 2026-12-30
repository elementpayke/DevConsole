"use client";

import { useEffect, useState, type FormEvent } from "react";
import { GlassCard } from "@/components/ui/GlassCard";
import { Button } from "@/components/ui/Button";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { MfaCodeInput } from "@/components/auth/MfaCodeInput";
import { MfaQrCode } from "@/components/auth/MfaQrCode";
import { ApiError } from "@/lib/api/client";
import * as mfaApi from "@/lib/api/mfa";
import type { MfaEnrolment, MfaStatus } from "@/lib/api/mfa";

export function MfaSettingsCard() {
  const [status, setStatus] = useState<MfaStatus | null>(null);
  const [enrolment, setEnrolment] = useState<MfaEnrolment | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [disablePassword, setDisablePassword] = useState("");
  const [disableCode, setDisableCode] = useState("");
  const [disableRecovery, setDisableRecovery] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function refresh() {
    try {
      setStatus(await mfaApi.getMfaStatus());
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load two-step verification status.");
    }
  }

  useEffect(() => {
    let cancelled = false;
    mfaApi
      .getMfaStatus()
      .then((next) => {
        if (!cancelled) {
          setStatus(next);
          setError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof ApiError ? err.message : "Could not load two-step verification status.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleStart() {
    setLoading(true);
    setError(null);
    try {
      setEnrolment(await mfaApi.beginMfaEnrolment());
      setRecoveryCodes(null);
      setCode("");
      setPassword("");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not start authenticator setup.");
    } finally {
      setLoading(false);
    }
  }

  async function handleActivate(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const result = await mfaApi.activateMfa(code, password);
      setRecoveryCodes(result.recovery_codes);
      setEnrolment(null);
      setCode("");
      setPassword("");
      await refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not turn on two-step verification.");
    } finally {
      setLoading(false);
    }
  }

  async function handleDisable(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await mfaApi.disableMfa(
        disablePassword,
        disableCode,
        disableRecovery ? "recovery" : "totp",
      );
      setDisablePassword("");
      setDisableCode("");
      setDisableRecovery(false);
      await refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not turn off two-step verification.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <GlassCard className="mb-5 p-[22px]">
      <div className="mb-0.5 text-[14.5px] font-bold">Two-step verification</div>
      <div className="mb-[18px] text-[12.5px] text-subtle">
        Optional for now. Scan the QR or enter the setup key once in an authenticator app.
        After that, login and API key creation ask for the 6-digit code.
      </div>

      {status?.enabled ? (
        <div className="flex flex-col gap-3.5">
          <p className="text-[13px]">
            Authenticator app is on. {status.recovery_codes_remaining} recovery code
            {status.recovery_codes_remaining === 1 ? "" : "s"} remaining.
          </p>
          <form onSubmit={handleDisable} className="flex flex-col gap-3">
            <div>
              <div className="mb-1.5 text-xs font-bold">Password</div>
              <PasswordInput
                required
                value={disablePassword}
                onChange={(e) => setDisablePassword(e.target.value)}
              />
            </div>
            <div>
              <div className="mb-1.5 text-xs font-bold">
                {disableRecovery ? "Recovery code" : "Authenticator code"}
              </div>
              <MfaCodeInput
                required
                value={disableCode}
                onChange={(e) => setDisableCode(e.target.value)}
                placeholder={disableRecovery ? "XXXXX-XXXXX" : "123456"}
                inputMode={disableRecovery ? "text" : "numeric"}
              />
            </div>
            <button
              type="button"
              className="w-fit text-[12.5px] font-semibold text-primary hover:text-primary-hover"
              onClick={() => {
                setDisableRecovery((v) => !v);
                setDisableCode("");
              }}
            >
              {disableRecovery ? "Use authenticator code instead" : "Use a recovery code instead"}
            </button>
            <Button type="submit" variant="danger" disabled={loading} className="w-fit">
              {loading ? "Turning off…" : "Turn off"}
            </Button>
          </form>
        </div>
      ) : enrolment ? (
        <form onSubmit={handleActivate} className="flex flex-col gap-3.5">
          <p className="text-[13px] text-muted">
            Open Google Authenticator, Microsoft Authenticator, Authy, or 1Password.
            Scan this QR once. After that, login only asks for the 6-digit code.
          </p>
          <MfaQrCode
            value={enrolment.otpauth_uri}
            label="Authenticator setup QR code"
          />
          <p className="text-[12.5px] text-muted">
            If you cannot scan, choose <strong>Enter setup key</strong> and paste:
          </p>
          <code className="break-all rounded-lg border border-line-strong bg-white px-3 py-2 text-[12.5px]">
            {enrolment.secret}
          </code>
          <div>
            <div className="mb-1.5 text-xs font-bold">Account password</div>
            <PasswordInput
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <div>
            <div className="mb-1.5 text-xs font-bold">First authenticator code</div>
            <MfaCodeInput
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="123456"
            />
          </div>
          <div className="flex gap-2.5">
            <Button type="submit" disabled={loading}>
              {loading ? "Confirming…" : "Confirm and turn on"}
            </Button>
            <Button type="button" variant="secondary" onClick={() => setEnrolment(null)}>
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <Button type="button" onClick={handleStart} disabled={loading}>
          {loading ? "Starting…" : "Set up authenticator"}
        </Button>
      )}

      {recoveryCodes && (
        <div className="mt-4 rounded-lg border border-line-strong bg-white p-3">
          <div className="mb-2 text-[12.5px] font-bold">Save these recovery codes now</div>
          <p className="mb-2 text-[12px] text-muted">
            Each code works once if you lose the phone. They are not shown again.
          </p>
          <ul className="grid grid-cols-2 gap-1 font-mono text-[12.5px]">
            {recoveryCodes.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      )}

      {error && <p className="mt-3 text-[12.5px] font-medium text-[oklch(0.55_0.19_25)]">{error}</p>}
    </GlassCard>
  );
}
