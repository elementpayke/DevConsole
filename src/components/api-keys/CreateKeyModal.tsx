"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { MfaCodeInput } from "@/components/auth/MfaCodeInput";
import { ApiError } from "@/lib/api/client";
import { getMfaStatus } from "@/lib/api/mfa";
import type { ApiKeyCreated } from "@/lib/types";

export function CreateKeyModal({
  onClose,
  onCreate,
}: {
  onClose: () => void;
  onCreate: (
    name: string,
    webhookUrl: string,
    webhookSecret: string,
    password: string,
    mfaCode?: string,
    mfaMethod?: "totp" | "recovery",
  ) => Promise<ApiKeyCreated>;
}) {
  const [name, setName] = useState("");
  const [webhookUrl, setWebhookUrl] = useState("");
  const [webhookSecret, setWebhookSecret] = useState("");
  const [password, setPassword] = useState("");
  const [mfaCode, setMfaCode] = useState("");
  const [useRecovery, setUseRecovery] = useState(false);
  const [mfaRequired, setMfaRequired] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    getMfaStatus()
      .then((status) => setMfaRequired(Boolean(status.enabled)))
      .catch(() => setMfaRequired(false));
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await onCreate(
        name,
        webhookUrl,
        webhookSecret,
        password,
        mfaRequired ? mfaCode : undefined,
        mfaRequired ? (useRecovery ? "recovery" : "totp") : undefined,
      );
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Failed to create API key.";
      if (/verification code|step-up|two-step/i.test(message)) setMfaRequired(true);
      setError(message);
      setLoading(false);
    }
  }

  return (
    <Modal onClose={onClose}>
      <div className="mb-1.5 text-base font-extrabold">Create API key</div>
      <p className="mb-5 text-[13.5px] text-muted">
        The full key is shown once, right after creation — store it securely.
      </p>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div>
          <div className="mb-1.5 text-[12.5px] font-bold">Name</div>
          <input
            required
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Production Server"
            className="w-full box-border rounded-lg border border-line-strong px-3.5 py-2.5 font-sans text-[13.5px]"
          />
        </div>
        <div>
          <div className="mb-1.5 text-[12.5px] font-bold">Webhook URL (optional)</div>
          <input
            type="url"
            value={webhookUrl}
            onChange={(e) => setWebhookUrl(e.target.value)}
            placeholder="https://yourapp.com/webhooks/elementpay"
            className="w-full box-border rounded-lg border border-line-strong px-3.5 py-2.5 font-sans text-[13.5px]"
          />
        </div>
        <div>
          <div className="mb-1.5 text-[12.5px] font-bold">Webhook secret (optional)</div>
          <PasswordInput
            minLength={8}
            maxLength={128}
            value={webhookSecret}
            onChange={(e) => setWebhookSecret(e.target.value)}
            placeholder="Used to sign webhook payloads (HMAC)"
          />
          <p className="mt-1.5 text-[11px] text-faint">8–128 characters. Only needed if a webhook URL is set.</p>
        </div>
        <div>
          <div className="mb-1.5 text-[12.5px] font-bold">Account password</div>
          <PasswordInput
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Confirm it is you"
          />
        </div>
        {mfaRequired && (
          <div>
            <div className="mb-1.5 text-[12.5px] font-bold">
              {useRecovery ? "Recovery code" : "Authenticator code"}
            </div>
            <MfaCodeInput
              required
              value={mfaCode}
              onChange={(e) => setMfaCode(e.target.value)}
              placeholder={useRecovery ? "XXXXX-XXXXX" : "123456"}
              inputMode={useRecovery ? "text" : "numeric"}
            />
            <button
              type="button"
              className="mt-2 text-[12.5px] font-semibold text-primary hover:text-primary-hover"
              onClick={() => {
                setUseRecovery((v) => !v);
                setMfaCode("");
              }}
            >
              {useRecovery ? "Use authenticator code instead" : "Use a recovery code instead"}
            </button>
          </div>
        )}

        {error && <p className="text-[12.5px] font-medium text-[oklch(0.55_0.19_25)]">{error}</p>}

        <div className="mt-1 flex gap-2.5">
          <Button type="button" variant="secondary" onClick={onClose} className="flex-1">
            Cancel
          </Button>
          <Button type="submit" disabled={loading} className="flex-1">
            {loading ? "Creating…" : "Create key"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
