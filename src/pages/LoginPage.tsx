import { useEffect, useState, type FormEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, KeyRound, Mail, ShieldCheck } from "lucide-react";
import { apiClient, buildGoogleOAuthStartUrl, toApiError } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { useToast } from "../components/Toast";

export function LoginPage() {
  const { applySession } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const fromPath = (location.state as { from?: string } | null)?.from || "/profile";

  const [step, setStep] = useState<"email" | "otp">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const requestOTP = async (targetEmail: string) => {
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const { data, error, response } = await apiClient.POST("/v1/auth/otp/request", {
        body: { email: targetEmail.trim() },
      });
      if (error || !data) {
        throw toApiError(response.status, error);
      }
      setStep("otp");
      setCooldown(data.resend_after || 60);
      notify("success", "已寄出 6 位數驗證碼，請查收信箱（有效 5 分鐘）。");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "寄送驗證碼失敗，請稍後再試。");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim()) {
      setErrorMsg("請輸入 Email 地址。");
      return;
    }
    await requestOTP(email);
  };

  const handleVerifySubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const cleaned = code.trim();
    if (!/^[0-9]{6}$/.test(cleaned)) {
      setErrorMsg("請輸入 6 位數數字驗證碼。");
      return;
    }

    setSubmitting(true);
    try {
      const { data, error, response } = await apiClient.POST("/v1/auth/otp/verify", {
        body: { email: email.trim(), code: cleaned },
      });
      if (error || !data) {
        throw toApiError(response.status, error);
      }
      applySession(data);
      notify("success", "登入成功！");
      navigate(fromPath, { replace: true });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "驗證失敗，請重新輸入。");
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleLogin = () => {
    window.location.assign(buildGoogleOAuthStartUrl());
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--bg)] px-4 py-12">
      <div className="w-full max-w-md rounded-xl border border-[var(--border)] bg-[var(--surface)] p-7 shadow-sm">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--accent-bg)] text-[var(--accent)]">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-bold text-[var(--text)]">會員管理系統 MVP</h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            無密碼 Email 驗證碼登入，或透過 Google 帳號快速驗證
          </p>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="mb-4 rounded-lg border border-[var(--danger)] bg-[var(--danger-bg)] px-3.5 py-2.5 text-sm text-[var(--danger)]"
          >
            {errorMsg}
          </div>
        )}

        {step === "email" ? (
          <form onSubmit={handleRequestSubmit} className="space-y-4">
            <div>
              <label htmlFor="login-email" className="mb-1.5 block text-sm font-medium text-[var(--text)]">
                電子郵件信箱
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                <input
                  id="login-email"
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] py-2.5 pr-3 pl-9 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-white hover:opacity-92 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? "寄送中..." : "寄送 6 位數驗證碼"}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifySubmit} className="space-y-4">
            <div className="flex items-center justify-between rounded-lg bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--text-muted)]">
              <span>已寄送至：{email}</span>
              <button
                type="button"
                onClick={() => {
                  setStep("email");
                  setCode("");
                  setErrorMsg(null);
                }}
                className="inline-flex items-center gap-1 font-semibold text-[var(--accent)] hover:underline"
              >
                <ArrowLeft className="h-3 w-3" />
                更換信箱
              </button>
            </div>

            <div>
              <label htmlFor="login-otp" className="mb-1.5 block text-sm font-medium text-[var(--text)]">
                6 位數驗證碼
              </label>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                <input
                  id="login-otp"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  required
                  placeholder="請輸入 6 位數字"
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/[^0-9]/g, ""))}
                  className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] py-2.5 pr-3 pl-9 font-mono text-base tracking-[0.35em] text-[var(--text)] outline-none focus:border-[var(--accent)]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-white hover:opacity-92 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? "驗證中..." : "驗證並登入"}
            </button>

            <div className="text-center">
              <button
                type="button"
                disabled={cooldown > 0 || submitting}
                onClick={() => requestOTP(email)}
                className="text-xs font-medium text-[var(--accent)] hover:underline disabled:cursor-not-allowed disabled:text-[var(--text-muted)] disabled:no-underline"
              >
                {cooldown > 0 ? `${cooldown} 秒後可重新寄送驗證碼` : "沒收到信？重新寄送驗證碼"}
              </button>
            </div>
          </form>
        )}

        <div className="my-5 flex items-center gap-3">
          <div className="h-px flex-1 bg-[var(--border)]" />
          <span className="text-xs text-[var(--text-muted)]">或</span>
          <div className="h-px flex-1 bg-[var(--border)]" />
        </div>

        <button
          type="button"
          onClick={handleGoogleLogin}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-sm font-semibold text-[var(--text)] hover:bg-[var(--surface-subtle)]"
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47a5.54 5.54 0 0 1-2.4 3.63v3h3.88c2.27-2.09 3.54-5.17 3.54-8.87z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.09A12 12 0 0 0 12 24z"
            />
            <path
              fill="#FBBC05"
              d="M5.28 14.29a7.2 7.2 0 0 1 0-4.58V6.62H1.29a12 12 0 0 0 0 10.76l3.99-3.09z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.62l3.99 3.09c.95-2.85 3.6-4.96 6.72-4.96z"
            />
          </svg>
          使用 Google 帳號登入
        </button>

        <p className="mt-5 text-center text-xs text-[var(--text-muted)]">
          首次登入將自動建立會員帳號；所有登入與寫入操作皆會留下稽核紀錄。
        </p>
      </div>
    </div>
  );
}
