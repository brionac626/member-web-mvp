import createClient from "openapi-fetch";
import type { components, paths } from "./schema";

export type User = components["schemas"]["User"];
export type UserDetail = components["schemas"]["UserDetail"];
export type UserIdentity = components["schemas"]["UserIdentity"];
export type UserRole = components["schemas"]["UserRole"];
export type UserStatus = components["schemas"]["UserStatus"];
export type AuthTokenResponse = components["schemas"]["AuthTokenResponse"];
export type AuditLogEntry = components["schemas"]["AuditLogEntry"];
export type PaginationMeta = components["schemas"]["PaginationMeta"];
export type ErrorResponse = components["schemas"]["ErrorResponse"];

const rawApiBase = (import.meta.env.VITE_API_BASE_URL || "/api").replace(/\/+$/, "");

export const API_BASE_URL =
  rawApiBase.startsWith("http://") || rawApiBase.startsWith("https://")
    ? rawApiBase
    : typeof window !== "undefined" && window.location?.origin
      ? `${window.location.origin}${rawApiBase.startsWith("/") ? "" : "/"}${rawApiBase}`
      : rawApiBase;

const SOURCE_SERVICE = "member-web-mvp";

const ERROR_MESSAGES_ZH: Record<string, string> = {
  INVALID_EMAIL: "請輸入有效的 Email 地址。",
  INVALID_OTP_FORMAT: "驗證碼必須為 6 位數數字。",
  OTP_INVALID: "驗證碼錯誤或已過期，請重新輸入或重新寄送。",
  RATE_LIMITED: "請求過於頻繁，請稍候再試。",
  ACCOUNT_SUSPENDED: "此帳號目前已停權，請聯絡管理員。",
  OAUTH_EMAIL_UNVERIFIED: "Google 帳號信箱尚未通過驗證，無法自動登入。",
  OAUTH_EXCHANGE_FAILED: "Google 授權驗證失敗，請重新嘗試登入。",
  OAUTH_NOT_CONFIGURED: "後端尚未設定 Google OAuth 憑證。",
  INVALID_EXCHANGE_CODE: "登入授權碼無效或已過期，請重新登入。",
  REFRESH_TOKEN_REUSED: "偵測到登入憑證異常重用，為保障安全已登出所有裝置，請重新登入。",
  REFRESH_TOKEN_EXPIRED: "登入工作階段已過期，請重新登入。",
  LAST_ADMIN_PROTECTED: "系統必須保留至少一位啟用中的管理員，無法降權、停權或刪除。",
  EMAIL_ALREADY_EXISTS: "此 Email 已被註冊使用。",
  USER_DELETED: "此會員已被刪除，無法修改。",
  USER_ALREADY_DELETED: "此帳號已處於刪除狀態。",
  USER_NOT_FOUND: "查無此會員資料。",
  ADMIN_REQUIRED: "需要管理員權限才能存取此功能。",
  NO_FIELDS_TO_UPDATE: "請至少修改一個欄位後再儲存。",
  INVALID_JSON: "送出的資料格式不正確或包含不允許修改的欄位。",
  PROXY_NOT_CONFIGURED: "尚未設定後端 API 位址（MEMBER_API_ORIGIN）。",
};

export class ApiError extends Error {
  status: number;
  code: string;
  requestId: string;
  details?: Record<string, unknown>;

  constructor(status: number, code: string, message: string, requestId = "", details?: Record<string, unknown>) {
    super(ERROR_MESSAGES_ZH[code] ?? message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.requestId = requestId;
    this.details = details;
  }
}

export function toApiError(status: number, errBody: unknown): ApiError {
  if (errBody && typeof errBody === "object" && "error" in errBody) {
    const body = (errBody as ErrorResponse).error;
    if (body && typeof body.code === "string") {
      return new ApiError(status, body.code, body.message, body.request_id, body.details);
    }
  }
  return new ApiError(status, "UNKNOWN_ERROR", `請求失敗（HTTP ${status}）`);
}

// Access token lives strictly in JS memory — NEVER persisted to localStorage.
let inMemoryAccessToken: string | null = null;
let inflightRefresh: Promise<AuthTokenResponse | null> | null = null;
let onSessionUpdated: ((data: AuthTokenResponse) => void) | null = null;
let onSessionExpired: (() => void) | null = null;

export function getAccessToken(): string | null {
  return inMemoryAccessToken;
}

export function setAccessToken(token: string | null): void {
  inMemoryAccessToken = token;
}

export function registerSessionCallbacks(callbacks: {
  onUpdated: (data: AuthTokenResponse) => void;
  onExpired: () => void;
}): void {
  onSessionUpdated = callbacks.onUpdated;
  onSessionExpired = callbacks.onExpired;
}

/**
 * Single-Flight refresh lock: deduplicates concurrent 401 refresh calls so
 * Refresh Token Rotation never triggers false reuse-detection revocations.
 */
export async function refreshSessionSingleFlight(): Promise<AuthTokenResponse | null> {
  if (inflightRefresh) {
    return inflightRefresh;
  }

  inflightRefresh = (async () => {
    try {
      const resp = await globalThis.fetch(`${API_BASE_URL}/v1/auth/refresh`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "X-Source-Service": SOURCE_SERVICE,
        },
        body: "{}",
      });
      if (!resp.ok) {
        inMemoryAccessToken = null;
        return null;
      }
      const data = (await resp.json()) as AuthTokenResponse;
      inMemoryAccessToken = data.access_token;
      onSessionUpdated?.(data);
      return data;
    } catch {
      inMemoryAccessToken = null;
      return null;
    } finally {
      inflightRefresh = null;
    }
  })();

  return inflightRefresh;
}

function isPublicAuthPath(urlStr: string): boolean {
  return (
    urlStr.includes("/v1/auth/otp/") ||
    urlStr.includes("/v1/auth/oauth/") ||
    urlStr.includes("/v1/auth/refresh")
  );
}

async function authAwareFetch(input: Request): Promise<Response> {
  const headers = new Headers(input.headers);
  headers.set("X-Source-Service", SOURCE_SERVICE);

  const publicAuth = isPublicAuthPath(input.url);
  if (!publicAuth && inMemoryAccessToken && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${inMemoryAccessToken}`);
  }

  const req = new Request(input, { headers, credentials: "include" });
  const retryTemplate = !publicAuth ? req.clone() : null;

  const firstResp = await globalThis.fetch(req);
  if (firstResp.status !== 401 || publicAuth || !retryTemplate) {
    return firstResp;
  }

  const refreshed = await refreshSessionSingleFlight();
  if (!refreshed) {
    onSessionExpired?.();
    return firstResp;
  }

  const retryHeaders = new Headers(retryTemplate.headers);
  retryHeaders.set("Authorization", `Bearer ${refreshed.access_token}`);
  retryHeaders.set("X-Source-Service", SOURCE_SERVICE);
  const retryReq = new Request(retryTemplate, { headers: retryHeaders, credentials: "include" });
  return globalThis.fetch(retryReq);
}

export const apiClient = createClient<paths>({
  baseUrl: API_BASE_URL,
  credentials: "include",
  fetch: authAwareFetch,
});

export function buildGoogleOAuthStartUrl(): string {
  const redirectUri = `${window.location.origin}/auth/callback`;
  const params = new URLSearchParams({ redirect_uri: redirectUri });
  return `${API_BASE_URL}/v1/auth/oauth/google/start?${params.toString()}`;
}
