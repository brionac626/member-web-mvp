import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { apiClient, toApiError } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { useToast } from "../components/Toast";

// Module-level deduplication prevents React 19 StrictMode double-effect from
// replaying the single-use OAuth exchange_code and failing on the second call.
const consumedCodes = new Set<string>();

export function resetConsumedOAuthCodesForTests(): void {
  consumedCodes.clear();
}

export function OAuthCallbackPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { applySession } = useAuth();
  const { notify } = useToast();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const code = searchParams.get("code")?.trim();
    if (!code) {
      setErrorMsg("回調網址缺少授權交換碼（code），請重新嘗試登入。");
      return;
    }

    if (consumedCodes.has(code)) {
      return;
    }
    consumedCodes.add(code);

    let active = true;
    (async () => {
      try {
        const { data, error, response } = await apiClient.POST("/v1/auth/oauth/exchange", {
          body: { code },
        });
        if (error || !data) {
          throw toApiError(response.status, error);
        }
        if (active) {
          applySession(data);
          notify("success", "Google 登入成功！");
          navigate("/profile", { replace: true });
        }
      } catch (err) {
        if (active) {
          setErrorMsg(err instanceof Error ? err.message : "Google 登入交換憑證失敗。");
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [applySession, navigate, notify, searchParams]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--bg)] px-4">
      <div className="w-full max-w-md rounded-xl border border-[var(--border)] bg-[var(--surface)] p-7 text-center shadow-sm">
        {errorMsg ? (
          <>
            <h1 className="text-lg font-bold text-[var(--danger)]">Google 登入未完成</h1>
            <p className="mt-2 text-sm text-[var(--text-muted)]">{errorMsg}</p>
            <Link
              to="/login"
              className="mt-5 inline-flex items-center justify-center rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-white hover:opacity-92"
            >
              返回登入頁面
            </Link>
          </>
        ) : (
          <div className="flex flex-col items-center gap-3 py-4">
            <span className="h-6 w-6 animate-spin rounded-full border-2 border-[var(--accent)] border-t-transparent" />
            <p className="text-sm font-medium text-[var(--text)]">正在完成 Google 身份驗證...</p>
          </div>
        )}
      </div>
    </div>
  );
}
