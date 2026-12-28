import { useEffect, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Search, Trash2 } from "lucide-react";
import { apiClient, toApiError, type User, type UserRole, type UserStatus } from "../api/client";
import { RoleBadge, StatusBadge } from "../components/Badge";
import { ModalDialog } from "../components/ModalDialog";
import { Pagination } from "../components/Pagination";
import { useToast } from "../components/Toast";
import { formatDateTime } from "../utils/format";

export function AdminUsersPage() {
  const queryClient = useQueryClient();
  const { notify } = useToast();

  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [roleFilter, setRoleFilter] = useState<"" | UserRole>("");
  const [statusFilter, setStatusFilter] = useState<"" | UserStatus>("");

  // Create modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [newName, setNewName] = useState("");
  const [newAvatar, setNewAvatar] = useState("");
  const [newRole, setNewRole] = useState<UserRole>("user");
  const [createError, setCreateError] = useState<string | null>(null);

  // Edit modal state
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editAvatar, setEditAvatar] = useState("");
  const [editRole, setEditRole] = useState<UserRole>("user");
  const [editStatus, setEditStatus] = useState<"active" | "suspended">("active");
  const [editError, setEditError] = useState<string | null>(null);

  // Delete modal state
  const [deletingUser, setDeletingUser] = useState<User | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQ(searchInput.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const usersQuery = useQuery({
    queryKey: ["admin", "users", page, debouncedQ, roleFilter, statusFilter],
    queryFn: async () => {
      const { data, error, response } = await apiClient.GET("/v1/admin/users", {
        params: {
          query: {
            page,
            page_size: 15,
            ...(debouncedQ ? { q: debouncedQ } : {}),
            ...(roleFilter ? { role: roleFilter } : {}),
            ...(statusFilter ? { status: statusFilter } : {}),
          },
        },
      });
      if (error || !data) throw toApiError(response.status, error);
      return data;
    },
  });

  const detailQuery = useQuery({
    queryKey: ["admin", "user-detail", editingUserId],
    enabled: editingUserId !== null,
    queryFn: async () => {
      const { data, error, response } = await apiClient.GET("/v1/admin/users/{id}", {
        params: { path: { id: editingUserId! } },
      });
      if (error || !data) throw toApiError(response.status, error);
      return data;
    },
  });

  useEffect(() => {
    if (detailQuery.data) {
      setEditName(detailQuery.data.display_name);
      setEditAvatar(detailQuery.data.avatar_url);
      setEditRole(detailQuery.data.role);
      setEditStatus(detailQuery.data.status === "suspended" ? "suspended" : "active");
    }
  }, [detailQuery.data]);

  const createMutation = useMutation({
    mutationFn: async () => {
      const { data, error, response } = await apiClient.POST("/v1/admin/users", {
        body: {
          email: newEmail.trim(),
          display_name: newName.trim(),
          avatar_url: newAvatar.trim(),
          role: newRole,
        },
      });
      if (error || !data) throw toApiError(response.status, error);
      return data;
    },
    onSuccess: () => {
      setCreateOpen(false);
      setNewEmail("");
      setNewName("");
      setNewAvatar("");
      setNewRole("user");
      setCreateError(null);
      queryClient.invalidateQueries({ queryKey: ["admin", "users"] });
      notify("success", "已新增會員並寫入稽核紀錄。");
    },
    onError: (err) => {
      setCreateError(err instanceof Error ? err.message : "新增會員失敗");
    },
  });

  const updateMutation = useMutation({
    mutationFn: async () => {
      if (!editingUserId) throw new Error("No user selected");
      const { data, error, response } = await apiClient.PATCH("/v1/admin/users/{id}", {
        params: { path: { id: editingUserId } },
        body: {
          display_name: editName.trim() || undefined,
          avatar_url: editAvatar.trim(),
          role: editRole,
          status: editStatus,
        },
      });
      if (error || !data) throw toApiError(response.status, error);
      return data;
    },
    onSuccess: () => {
      setEditingUserId(null);
      setEditError(null);
      queryClient.invalidateQueries({ queryKey: ["admin", "users"] });
      notify("success", "會員資料已更新並記錄稽核軌跡。");
    },
    onError: (err) => {
      setEditError(err instanceof Error ? err.message : "更新會員失敗");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (userId: string) => {
      const { error, response } = await apiClient.DELETE("/v1/admin/users/{id}", {
        params: { path: { id: userId } },
      });
      if (!response.ok) throw toApiError(response.status, error);
    },
    onSuccess: () => {
      setDeletingUser(null);
      setDeleteError(null);
      queryClient.invalidateQueries({ queryKey: ["admin", "users"] });
      notify("success", "會員已軟刪除並撤銷其所有 Session。");
    },
    onError: (err) => {
      setDeleteError(err instanceof Error ? err.message : "軟刪除失敗");
    },
  });

  const handleCreateSubmit = (e: FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    createMutation.mutate();
  };

  const handleEditSubmit = (e: FormEvent) => {
    e.preventDefault();
    setEditError(null);
    updateMutation.mutate();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[var(--text)]">會員管理</h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            管理員可檢視全體會員、新增帳號、調整角色或停權狀態，並執行安全軟刪除。
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setCreateError(null);
            setCreateOpen(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-2 text-sm font-semibold text-white hover:opacity-92"
        >
          <Plus className="h-4 w-4" />
          新增會員
        </button>
      </div>

      {/* Filter Bar */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:grid-cols-4">
        <div className="relative sm:col-span-2">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="search"
            aria-label="搜尋會員"
            placeholder="搜尋 Email 或顯示名稱..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] py-2 pr-3 pl-9 text-sm outline-none focus:border-[var(--accent)]"
          />
        </div>

        <select
          aria-label="角色篩選"
          value={roleFilter}
          onChange={(e) => {
            setRoleFilter(e.target.value as "" | UserRole);
            setPage(1);
          }}
          className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
        >
          <option value="">全部角色</option>
          <option value="admin">管理員</option>
          <option value="user">一般使用者</option>
        </select>

        <select
          aria-label="狀態篩選"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as "" | UserStatus);
            setPage(1);
          }}
          className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
        >
          <option value="">全部狀態</option>
          <option value="active">啟用中</option>
          <option value="suspended">已停權</option>
          <option value="deleted">已刪除</option>
        </select>
      </div>

      {usersQuery.isError && (
        <div
          role="alert"
          className="rounded-xl border border-[var(--danger)] bg-[var(--danger-bg)] p-4 text-sm text-[var(--danger)]"
        >
          載入會員列表失敗：{usersQuery.error instanceof Error ? usersQuery.error.message : "未知錯誤"}
        </div>
      )}

      {/* Responsive Table */}
      <div tabIndex={0} role="region" aria-labelledby="users-table-caption" className="mvp-table-wrap">
        <table className="mvp-table">
          <caption id="users-table-caption" className="sr-only">
            全體會員管理列表
          </caption>
          <thead>
            <tr>
              <th scope="col">會員</th>
              <th scope="col">角色</th>
              <th scope="col">狀態</th>
              <th scope="col">建立時間</th>
              <th scope="col">操作</th>
            </tr>
          </thead>
          <tbody>
            {usersQuery.isLoading ? (
              <tr>
                <td colSpan={5} className="py-8 text-center text-sm text-[var(--text-muted)]">
                  載入中...
                </td>
              </tr>
            ) : usersQuery.data?.items.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-8 text-center text-sm text-[var(--text-muted)]">
                  查無符合條件的會員。
                </td>
              </tr>
            ) : (
              usersQuery.data?.items.map((u) => (
                <tr key={u.id}>
                  <th scope="row">
                    <div className="font-semibold text-[var(--text)]">{u.display_name || "（未設定名稱）"}</div>
                    <div className="text-xs font-normal text-[var(--text-muted)]">{u.email}</div>
                  </th>
                  <td data-label="角色">
                    <RoleBadge role={u.role} />
                  </td>
                  <td data-label="狀態">
                    <StatusBadge status={u.status} />
                  </td>
                  <td data-label="建立時間" className="text-xs text-[var(--text-muted)]">
                    {formatDateTime(u.created_at)}
                  </td>
                  <td data-label="操作">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={u.status === "deleted"}
                        onClick={() => {
                          setEditError(null);
                          setEditingUserId(u.id);
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] px-2.5 py-1 text-xs font-semibold hover:bg-[var(--surface-subtle)] disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        編輯
                      </button>
                      <button
                        type="button"
                        disabled={u.status === "deleted"}
                        onClick={() => {
                          setDeleteError(null);
                          setDeletingUser(u);
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-[var(--danger)] px-2.5 py-1 text-xs font-semibold text-[var(--danger)] hover:bg-[var(--danger-bg)] disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        刪除
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <Pagination meta={usersQuery.data?.pagination} onPageChange={setPage} />

      {/* Create User Modal */}
      <ModalDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="新增會員"
        description="預先建立會員帳號，建立後該使用者可透過 Email OTP 或 Google 登入。"
      >
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          {createError && (
            <div role="alert" className="rounded-lg border border-[var(--danger)] bg-[var(--danger-bg)] px-3 py-2 text-xs text-[var(--danger)]">
              {createError}
            </div>
          )}
          <div>
            <label htmlFor="create-email" className="mb-1 block text-xs font-semibold">
              電子郵件（必填）
            </label>
            <input
              id="create-email"
              type="email"
              required
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="member@example.com"
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
            />
          </div>
          <div>
            <label htmlFor="create-name" className="mb-1 block text-xs font-semibold">
              顯示名稱
            </label>
            <input
              id="create-name"
              type="text"
              maxLength={100}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
            />
          </div>
          <div>
            <label htmlFor="create-avatar" className="mb-1 block text-xs font-semibold">
              頭像網址
            </label>
            <input
              id="create-avatar"
              type="url"
              maxLength={500}
              value={newAvatar}
              onChange={(e) => setNewAvatar(e.target.value)}
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
            />
          </div>
          <div>
            <label htmlFor="create-role" className="mb-1 block text-xs font-semibold">
              角色
            </label>
            <select
              id="create-role"
              value={newRole}
              onChange={(e) => setNewRole(e.target.value as UserRole)}
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
            >
              <option value="user">一般使用者 (user)</option>
              <option value="admin">管理員 (admin)</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-lg border border-[var(--border)] px-3.5 py-2 text-xs font-semibold hover:bg-[var(--surface-subtle)]"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={createMutation.isPending}
              className="rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white hover:opacity-92 disabled:opacity-50"
            >
              {createMutation.isPending ? "建立中..." : "確認建立"}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Edit User Modal */}
      <ModalDialog
        open={editingUserId !== null}
        onClose={() => setEditingUserId(null)}
        title="編輯會員資料"
        description={detailQuery.data ? `${detailQuery.data.email}（ID: ${detailQuery.data.id}）` : "載入會員詳情中..."}
      >
        {detailQuery.isLoading ? (
          <p className="py-4 text-center text-xs text-[var(--text-muted)]">載入中...</p>
        ) : (
          <form onSubmit={handleEditSubmit} className="space-y-4">
            {editError && (
              <div role="alert" className="rounded-lg border border-[var(--danger)] bg-[var(--danger-bg)] px-3 py-2 text-xs text-[var(--danger)]">
                {editError}
              </div>
            )}
            <div>
              <label htmlFor="edit-name" className="mb-1 block text-xs font-semibold">
                顯示名稱
              </label>
              <input
                id="edit-name"
                type="text"
                maxLength={100}
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
              />
            </div>
            <div>
              <label htmlFor="edit-avatar" className="mb-1 block text-xs font-semibold">
                頭像網址
              </label>
              <input
                id="edit-avatar"
                type="url"
                maxLength={500}
                value={editAvatar}
                onChange={(e) => setEditAvatar(e.target.value)}
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="edit-role" className="mb-1 block text-xs font-semibold">
                  角色
                </label>
                <select
                  id="edit-role"
                  value={editRole}
                  onChange={(e) => setEditRole(e.target.value as UserRole)}
                  className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
                >
                  <option value="user">一般使用者 (user)</option>
                  <option value="admin">管理員 (admin)</option>
                </select>
              </div>
              <div>
                <label htmlFor="edit-status" className="mb-1 block text-xs font-semibold">
                  帳號狀態
                </label>
                <select
                  id="edit-status"
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as "active" | "suspended")}
                  className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
                >
                  <option value="active">啟用中 (active)</option>
                  <option value="suspended">已停權 (suspended)</option>
                </select>
              </div>
            </div>

            {detailQuery.data && (
              <div className="rounded-lg bg-[var(--surface-subtle)] p-3 text-xs text-[var(--text-muted)]">
                已綁定 OAuth：
                {detailQuery.data.identities.length === 0
                  ? " 無"
                  : " " + detailQuery.data.identities.map((i) => `${i.provider} (${i.provider_email})`).join(", ")}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingUserId(null)}
                className="rounded-lg border border-[var(--border)] px-3.5 py-2 text-xs font-semibold hover:bg-[var(--surface-subtle)]"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={updateMutation.isPending}
                className="rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white hover:opacity-92 disabled:opacity-50"
              >
                {updateMutation.isPending ? "儲存中..." : "儲存變更"}
              </button>
            </div>
          </form>
        )}
      </ModalDialog>

      {/* Delete User Modal */}
      <ModalDialog
        open={deletingUser !== null}
        onClose={() => setDeletingUser(null)}
        title="確認軟刪除會員？"
        description="軟刪除將匿名化該會員個資、解除 OAuth 綁定並撤銷所有登入工作階段。"
      >
        <div className="space-y-4">
          {deleteError && (
            <div role="alert" className="rounded-lg border border-[var(--danger)] bg-[var(--danger-bg)] px-3 py-2 text-xs text-[var(--danger)]">
              {deleteError}
            </div>
          )}
          <p className="text-sm">
            確定要刪除會員 <strong>{deletingUser?.display_name || deletingUser?.email}</strong>（
            <code>{deletingUser?.email}</code>）嗎？
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDeletingUser(null)}
              className="rounded-lg border border-[var(--border)] px-3.5 py-2 text-xs font-semibold hover:bg-[var(--surface-subtle)]"
            >
              取消
            </button>
            <button
              type="button"
              disabled={deleteMutation.isPending}
              onClick={() => deletingUser && deleteMutation.mutate(deletingUser.id)}
              className="rounded-lg bg-[var(--danger)] px-4 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
            >
              {deleteMutation.isPending ? "刪除中..." : "確認軟刪除"}
            </button>
          </div>
        </div>
      </ModalDialog>
    </div>
  );
}
