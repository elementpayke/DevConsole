import { apiFetch } from "./client";

export type MfaStatus = {
  enabled: boolean;
  status: string | null;
  methods: string[];
  recovery_codes_remaining: number;
};

export type MfaEnrolment = {
  secret: string;
  otpauth_uri: string;
  issuer: string;
};

export type MfaActivateResult = {
  recovery_codes: string[];
  recovery_codes_remaining: number;
};

export type MfaStepUp = {
  step_up_token: string;
  expires_in: number;
  purpose: string;
};

export function getMfaStatus() {
  return apiFetch<MfaStatus>("/auth/mfa/status");
}

export function beginMfaEnrolment() {
  return apiFetch<MfaEnrolment>("/auth/mfa/totp/enrol", { method: "POST" });
}

export function activateMfa(code: string, password: string) {
  return apiFetch<MfaActivateResult>("/auth/mfa/totp/activate", {
    method: "POST",
    body: { code, password },
  });
}

export function disableMfa(password: string, code: string, method: "totp" | "recovery" = "totp") {
  return apiFetch<{ enabled: boolean }>("/auth/mfa/disable", {
    method: "POST",
    body: { password, code, method },
  });
}

export function stepUpMfa(
  code: string,
  purpose: "live_api_key" = "live_api_key",
  method: "totp" | "recovery" = "totp",
) {
  return apiFetch<MfaStepUp>("/auth/mfa/step-up", {
    method: "POST",
    body: { code, method, purpose },
  });
}
