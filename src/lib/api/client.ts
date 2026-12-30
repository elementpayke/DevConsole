import type { ApiEnvelope } from "@/lib/types";

/** Same-origin BFF — never point the browser at the aggregator directly. */
const BFF_PREFIX = "/api/proxy";

export class ApiError extends Error {
  status: number;
  data: unknown;

  constructor(message: string, status: number, data?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.data = data;
  }
}

type RequestOptions = {
  method?: "GET" | "POST" | "PATCH" | "DELETE" | "PUT";
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined | null>;
  headers?: Record<string, string>;
  /** Absolute same-origin path (e.g. /api/auth/login). Defaults to BFF proxy. */
  absolutePath?: string;
};

function readErrorMessage(json: unknown, fallback: string): string {
  if (!json || typeof json !== "object") return fallback;
  const body = json as {
    message?: unknown;
    detail?: unknown;
    data?: { message?: unknown } | null;
  };
  if (body.data && typeof body.data === "object" && typeof body.data.message === "string") {
    return body.data.message;
  }
  if (typeof body.message === "string" && body.message && body.message !== "Request error") {
    return body.message;
  }
  if (typeof body.detail === "string") return body.detail;
  if (body.detail && typeof body.detail === "object" && typeof (body.detail as { message?: unknown }).message === "string") {
    return String((body.detail as { message: string }).message);
  }
  if (typeof body.message === "string" && body.message) return body.message;
  return fallback;
}

function buildUrl(path: string, query?: RequestOptions["query"], absolutePath?: string) {
  const href = absolutePath
    ? absolutePath
    : `${BFF_PREFIX}/${path.replace(/^\//, "")}`;
  const url = new URL(
    href,
    typeof window !== "undefined" ? window.location.origin : "http://localhost:3000",
  );
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== "") {
        url.searchParams.set(key, String(value));
      }
    }
  }
  return `${url.pathname}${url.search}`;
}

/**
 * Thin fetch wrapper around the Next.js BFF. Auth cookies are httpOnly and
 * sent automatically via credentials: "include". Tokens never live in JS.
 */
export async function apiFetch<T>(
  path: string,
  options: RequestOptions & { unwrap?: boolean } = {},
): Promise<T> {
  const { method = "GET", body, query, unwrap = true, absolutePath, headers: extraHeaders } = options;

  const headers: Record<string, string> = { ...(extraHeaders ?? {}) };
  if (body !== undefined) headers["Content-Type"] = "application/json";

  let res: Response;
  try {
    res = await fetch(buildUrl(path, query, absolutePath), {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      credentials: "include",
    });
  } catch {
    throw new ApiError(
      `Request to ${absolutePath ?? BFF_PREFIX} failed — the Next.js server may be down or unreachable.`,
      0,
    );
  }

  const text = await res.text();
  let json: unknown = null;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      json = { message: text };
    }
  }

  if (!res.ok) {
    throw new ApiError(
      readErrorMessage(json, `Request failed with status ${res.status}`),
      res.status,
      json,
    );
  }

  if (!unwrap) return json as T;

  const envelope = json as ApiEnvelope<T>;
  return envelope.data;
}
