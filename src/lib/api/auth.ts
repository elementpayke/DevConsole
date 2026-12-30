import { apiFetch } from "./client";
import { withTurnstileToken } from "@/lib/turnstile";
import type { User } from "@/lib/types";

export type LoginResult =
  | { user: User | null; mfa_required?: false }
  | {
      mfa_required: true;
      mfa_token: string;
      methods: string[];
      expires_in: number;
    };

export function login(
  email: string,
  password: string,
  remember = true,
  turnstileToken?: string | null,
) {
  return apiFetch<LoginResult>("/auth/login", {
    method: "POST",
    body: withTurnstileToken({ email, password, remember }, turnstileToken),
    unwrap: false,
    absolutePath: "/api/auth/login",
  });
}

export function verifyMfaLogin(
  mfaToken: string,
  code: string,
  options: {
    method?: "totp" | "recovery";
    remember?: boolean;
    rememberDevice?: boolean;
  } = {},
) {
  return apiFetch<{ user: User | null }>("/auth/mfa/verify", {
    method: "POST",
    body: {
      mfa_token: mfaToken,
      code,
      method: options.method ?? "totp",
      remember: options.remember !== false,
      remember_device: Boolean(options.rememberDevice),
    },
    unwrap: false,
    absolutePath: "/api/auth/mfa/verify",
  });
}

export function register(
  email: string,
  password: string,
  turnstileToken?: string | null,
  role?: "developer" | "merchant" | "user",
) {
  return apiFetch<User>("/auth/register", {
    method: "POST",
    body: withTurnstileToken(
      { email, password, ...(role ? { role } : {}) },
      turnstileToken,
    ),
    unwrap: false,
    absolutePath: "/api/auth/register",
  });
}

export function logout() {
  return apiFetch<{ ok: boolean }>("/auth/logout", {
    method: "POST",
    unwrap: false,
    absolutePath: "/api/auth/logout",
  });
}

export function getSession() {
  return apiFetch<{ user: User | null }>("/auth/session", {
    unwrap: false,
    absolutePath: "/api/auth/session",
  });
}

export function requestPasswordReset(
  email: string,
  turnstileToken?: string | null,
) {
  return apiFetch<{ message: string }>("/auth/password/reset/request", {
    method: "POST",
    body: withTurnstileToken({ email }, turnstileToken),
    unwrap: false,
    absolutePath: "/api/auth/password/reset/request",
  });
}

export function confirmPasswordReset(email: string, reset_code: string, new_password: string) {
  return apiFetch<{ message: string }>("/auth/password/reset/confirm", {
    method: "POST",
    body: { email, reset_code, new_password },
    unwrap: false,
    absolutePath: "/api/auth/password/reset/confirm",
  });
}

export function changePassword(current_password: string, new_password: string) {
  return apiFetch<{ message: string }>("/auth/password/change", {
    method: "POST",
    body: { current_password, new_password },
    unwrap: false,
    absolutePath: "/api/auth/password/change",
  });
}

export function verifyEmail(email: string, verification_code: string) {
  return apiFetch<{ message: string }>("/auth/verify-email", {
    method: "POST",
    body: { email, verification_code },
    unwrap: false,
    absolutePath: "/api/auth/verify-email",
  });
}

export function resendVerification(email: string) {
  // Aggregator reuses EmailVerificationSchema for this route (email + code required
  // by the schema) but only uses email. Send a placeholder code.
  return apiFetch<{ message: string }>("/auth/resend-verification", {
    method: "POST",
    body: { email, verification_code: "000000" },
    unwrap: false,
    absolutePath: "/api/auth/resend-verification",
  });
}
