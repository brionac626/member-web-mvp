import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Link2, Save, Trash2, User as UserIcon } from "lucide-react";
import { apiClient, toApiError } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { Badge, RoleBadge, StatusBadge } from "../components/Badge";
import { ModalDialog } from "../components/ModalDialog";
import { useToast } from "../components/Toast";
import { formatDateTime } from "../utils/format";

export function ProfilePage() {
  const { updateUserLocal, clearSession } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [displayName, setDisplayName] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [confirmEmail, setConfirmEmail] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const meQuery = useQuery({
    queryKey: ["users", "me"],
    queryFn: async () => {
      const { data, error, response } = await apiClient.GET("/v1/users/me");
      if (error || !data) throw toApiError(response.status, error);
      return data;
    },
  });

  useEffect(() => {
    if (meQuery.data) {
      setDisplayName(meQuery.data.display_name);
      setAvatarUrl(meQuery.data.avatar_url);
    }
  }, [meQuery.data]);

  const updateMutation = useMutation({
    mutationFn: async (payload: { display_name: string; avatar_url: string }) => {
      const { data, error, response } = await apiClient.PATCH("/v1/users/me", {
        body: payload,
      });
      if (error || !data) throw toApiError(response.status, error);
      return data;
    },
    onSuccess: (updated) => {
      setFormError(null);
      updateUserLocal(updated);
      queryClient.invalidateQueries({ queryKey: ["users", "me"] });
      notify("success", "個人資料已更新並寫入稽核紀錄。");
    },
    onError: (err) => {
      setFormError(err instanceof Error ? err.message : "更新失敗");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async () => {
      const { error, response } = await apiClient.DELETE("/v1/users/me");
      if (!response.ok) throw toApiError(response.status, error);
    },
    onSuccess: () => {
      setDeleteOpen(false);
      clearSession();
      notify("success", "帳號已軟刪除並匿名化，已登出所有裝置。");
      navigate("/login", { replace: true });
    },
    onError: (err) => {
      setDeleteError(err instanceof Error ? err.message : "刪除帳號失敗");
    },
  });

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const trimmedName = displayName.trim();
    if (!trimmedName) {
      setFormError("顯示名稱不可為空白。");
      return;
    }
    updateMutation.mutate({
      display_name: trimmedName,
      avatar_url: avatarUrl.trim(),
    });
  };

  if (meQuery.isLoading) {
    return <p className="py-10 text-center text-sm text-[var(--text-muted)]">載入個人資料中...</p>;
  }

  if (meQuery.isError || !meQuery.data) {
    return (
      <div className="rounded-xl border border-[var(--danger)] bg-[var(--danger-bg)] p-4 text-sm text-[var(--danger)]">
        無法載入個人資料：{meQuery.error instanceof Error ? meQuery.error.message : "未知錯誤"}
      </div>
    );
  }

  const profile = meQuery.data;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-xl font-bold text-[var(--text)]">個人中心</h1>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          檢視與管理您自己的會員資訊（僅可修改白名單欄位，無法變更角色或系統狀態）。
        </p>
      </div>

      {/* Account Overview Card */}
      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <div className="flex flex-wrap items-center gap-4">
          {avatarUrl ? (
            <img
              src={avatarUrl}
              alt={profile.display_name || profile.email}
              className="h-14 w-14 rounded-full border border-[var(--border)] object-cover"
            />
          ) : (
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[var(--surface-subtle)] text-[var(--text-muted)]">
              <UserIcon className="h-7 w-7" />
            </div>
          )}

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-base font-bold text-[var(--text)]">
                {profile.display_name || "尚未設定名稱"}
              </h2>
              <RoleBadge role={profile.role} />
              <StatusBadge status={profile.status} />
            </div>
            <p className="mt-0.5 flex items-center gap-1.5 text-sm text-[var(--text-muted)]">
              <span>{profile.email}</span>
              {profile.email_verified && (
                <span className="inline-flex items-center gap-1 text-xs text-[var(--ok)]">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  已驗證
                </span>
              )}
            </p>
          </div>
        </div>

        <dl className="mt-5 grid grid-cols-1 gap-3 border-t border-[var(--border)] pt-4 text-xs sm:grid-cols-3">
          <div>
            <dt className="text-[var(--text-muted)]">會員 ID (UUIDv7)</dt>
            <dd className="mt-0.5 truncate font-mono text-[var(--text)]" title={profile.id}>
              {profile.id}
            </dd>
          </div>
          <div>
            <dt className="text-[var(--text-muted)]">建立時間</dt>
            <dd className="mt-0.5 text-[var(--text)]">{formatDateTime(profile.created_at)}</dd>
          </div>
          <div>
            <dt className="text-[var(--text-muted)]">最後更新</dt>
            <dd className="mt-0.5 text-[var(--text)]">{formatDateTime(profile.updated_at)}</dd>
          </div>
        </dl>
      </section>

      {/* Edit Self Form */}
      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <h2 className="text-base font-bold text-[var(--text)]">編輯個人資料</h2>
        <p className="mt-1 text-xs text-[var(--text-muted)]">
          對應 <code>PATCH /v1/users/me</code>，僅接受 <code>display_name</code> 與 <code>avatar_url</code>。
        </p>

        {formError && (
          <div
            role="alert"
            className="mt-3 rounded-lg border border-[var(--danger)] bg-[var(--danger-bg)] px-3 py-2 text-xs text-[var(--danger)]"
          >
            {formError}
          </div>
        )}

        <form onSubmit={handleSave} className="mt-4 space-y-4">
          <div>
            <label htmlFor="profile-display-name" className="mb-1 block text-sm font-medium">
              顯示名稱
            </label>
            <input
              id="profile-display-name"
              type="text"
              maxLength={100}
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="例如：王小明"
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
            />
          </div>

          <div>
            <label htmlFor="profile-avatar-url" className="mb-1 block text-sm font-medium">
              頭像網址（選填）
            </label>
            <input
              id="profile-avatar-url"
              type="url"
              maxLength={500}
              value={avatarUrl}
              onChange={(e) => setAvatarUrl(e.target.value)}
              placeholder="https://example.com/avatar.png"
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={updateMutation.isPending}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-white hover:opacity-92 disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {updateMutation.isPending ? "儲存中..." : "儲存變更"}
            </button>
          </div>
        </form>
      </section>

      {/* Linked Identities */}
      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <div className="flex items-center gap-2">
          <Link2 className="h-4 w-4 text-[var(--accent)]" />
          <h2 className="text-base font-bold text-[var(--text)]">已綁定的登入方式</h2>
        </div>

        <ul className="mt-3 divide-y divide-[var(--border)] text-sm">
          <li className="flex items-center justify-between py-2.5">
            <div>
              <p className="font-medium">Email OTP 無密碼登入</p>
              <p className="text-xs text-[var(--text-muted)]">{profile.email}</p>
            </div>
            <Badge variant="ok">已啟用</Badge>
          </li>
          {profile.identities.length === 0 ? (
            <li className="py-2.5 text-xs text-[var(--text-muted)]">
              尚未綁定 Google OAuth 帳號（使用同一個已驗證信箱透過 Google 登入時將自動關聯）。
            </li>
          ) : (
            profile.identities.map((id) => (
              <li key={id.id} className="flex items-center justify-between py-2.5">
                <div>
                  <p className="font-medium uppercase">{id.provider} OAuth</p>
                  <p className="text-xs text-[var(--text-muted)]">
                    {id.provider_email} • 綁定於 {formatDateTime(id.created_at)}
                  </p>
                </div>
                <Badge variant="info">已關聯</Badge>
              </li>
            ))
          )}
        </ul>
      </section>

      {/* Danger Zone */}
      <section className="rounded-xl border border-[var(--danger)] bg-[var(--surface)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="flex items-center gap-1.5 text-base font-bold text-[var(--danger)]">
              <AlertTriangle className="h-4 w-4" />
              刪除我的帳號
            </h2>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              執行軟刪除並匿名化個資、撤銷所有裝置 Session，同時保留稽核紀錄完整性。
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setConfirmEmail("");
              setDeleteError(null);
              setDeleteOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--danger)] bg-[var(--danger-bg)] px-3.5 py-2 text-xs font-semibold text-[var(--danger)] hover:opacity-90"
          >
            <Trash2 className="h-3.5 w-3.5" />
            軟刪除帳號
          </button>
        </div>
      </section>

      <ModalDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="確認軟刪除您的帳號？"
        description="此操作將匿名化您的 Email 與顯示名稱並立即登出，且無法自行復原。"
      >
        <div className="space-y-4">
          {deleteError && (
            <div
              role="alert"
              className="rounded-lg border border-[var(--danger)] bg-[var(--danger-bg)] px-3 py-2 text-xs text-[var(--danger)]"
            >
              {deleteError}
            </div>
          )}

          <div>
            <label htmlFor="confirm-delete-email" className="mb-1 block text-xs text-[var(--text-muted)]">
              請輸入您的 Email（<strong className="text-[var(--text)]">{profile.email}</strong>）以確認刪除：
            </label>
            <input
              id="confirm-delete-email"
              type="email"
              value={confirmEmail}
              onChange={(e) => setConfirmEmail(e.target.value)}
              placeholder={profile.email}
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm outline-none focus:border-[var(--danger)]"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDeleteOpen(false)}
              className="rounded-lg border border-[var(--border)] px-3.5 py-2 text-xs font-semibold text-[var(--text)] hover:bg-[var(--surface-subtle)]"
            >
              取消
            </button>
            <button
              type="button"
              disabled={confirmEmail.trim().toLowerCase() !== profile.email.toLowerCase() || deleteMutation.isPending}
              onClick={() => deleteMutation.mutate()}
              className="rounded-lg bg-[var(--danger)] px-3.5 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
            >
              {deleteMutation.isPending ? "刪除中..." : "確認軟刪除"}
            </button>
          </div>
        </div>
      </ModalDialog>
    </div>
  );
}
