import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Eye } from "lucide-react";
import { apiClient, toApiError, type AuditLogEntry } from "../api/client";
import { AuditActionBadge } from "../components/Badge";
import { ModalDialog } from "../components/ModalDialog";
import { Pagination } from "../components/Pagination";
import { formatDateTime } from "../utils/format";

const COMMON_ACTIONS = [
  "",
  "auth.otp.requested",
  "auth.otp.verified",
  "auth.otp.failed",
  "auth.oauth.login",
  "auth.oauth.linked",
  "auth.token.refreshed",
  "auth.token.reuse_detected",
  "auth.logout",
  "user.created",
  "user.self_updated",
  "user.self_deleted",
  "admin.user.created",
  "admin.user.updated",
  "admin.user.role_changed",
  "admin.user.status_changed",
  "admin.user.deleted",
];

export function AdminAuditLogsPage() {
  const [page, setPage] = useState(1);
  const [action, setAction] = useState("");
  const [actorId, setActorId] = useState("");
  const [targetUserId, setTargetUserId] = useState("");
  const [selectedEntry, setSelectedEntry] = useState<AuditLogEntry | null>(null);

  const logsQuery = useQuery({
    queryKey: ["admin", "audit-logs", page, action, actorId.trim(), targetUserId.trim()],
    queryFn: async () => {
      const { data, error, response } = await apiClient.GET("/v1/admin/audit-logs", {
        params: {
          query: {
            page,
            page_size: 20,
            ...(action ? { action } : {}),
            ...(actorId.trim() ? { actor_id: actorId.trim() } : {}),
            ...(targetUserId.trim() ? { target_user_id: targetUserId.trim() } : {}),
          },
        },
      });
      if (error || !data) throw toApiError(response.status, error);
      return data;
    },
  });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-[var(--text)]">操作稽核紀錄</h1>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          所有認證與資料寫入操作皆於同一個資料庫 Transaction 同步寫入且不可竄改（不包含單純讀取操作）。
        </p>
      </div>

      {/* Filter Bar */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:grid-cols-3">
        <select
          aria-label="事件類型篩選"
          value={action}
          onChange={(e) => {
            setAction(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
        >
          <option value="">全部事件類型</option>
          {COMMON_ACTIONS.filter(Boolean).map((act) => (
            <option key={act} value={act}>
              {act}
            </option>
          ))}
        </select>

        <input
          type="text"
          aria-label="操作者 UUID"
          placeholder="操作者 UUID (actor_id)"
          value={actorId}
          onChange={(e) => {
            setActorId(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 font-mono text-xs outline-none focus:border-[var(--accent)]"
        />

        <input
          type="text"
          aria-label="目標會員 UUID"
          placeholder="目標會員 UUID (target_user_id)"
          value={targetUserId}
          onChange={(e) => {
            setTargetUserId(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 font-mono text-xs outline-none focus:border-[var(--accent)]"
        />
      </div>

      {logsQuery.isError && (
        <div
          role="alert"
          className="rounded-xl border border-[var(--danger)] bg-[var(--danger-bg)] p-4 text-sm text-[var(--danger)]"
        >
          載入稽核紀錄失敗：{logsQuery.error instanceof Error ? logsQuery.error.message : "未知錯誤"}
        </div>
      )}

      <div tabIndex={0} role="region" aria-labelledby="audit-table-caption" className="mvp-table-wrap">
        <table className="mvp-table">
          <caption id="audit-table-caption" className="sr-only">
            系統認證與寫入操作稽核紀錄表
          </caption>
          <thead>
            <tr>
              <th scope="col">時間</th>
              <th scope="col">事件類型</th>
              <th scope="col">操作者</th>
              <th scope="col">來源服務</th>
              <th scope="col">來源 IP</th>
              <th scope="col">詳情</th>
            </tr>
          </thead>
          <tbody>
            {logsQuery.isLoading ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-sm text-[var(--text-muted)]">
                  載入中...
                </td>
              </tr>
            ) : logsQuery.data?.items.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-sm text-[var(--text-muted)]">
                  查無符合條件的稽核紀錄。
                </td>
              </tr>
            ) : (
              logsQuery.data?.items.map((entry) => (
                <tr key={entry.id}>
                  <th scope="row" className="text-xs font-medium text-[var(--text-muted)] whitespace-nowrap">
                    {formatDateTime(entry.created_at)}
                  </th>
                  <td data-label="事件類型">
                    <AuditActionBadge action={entry.action} />
                  </td>
                  <td data-label="操作者" className="text-xs">
                    <span className="font-semibold">{entry.actor_type}</span>
                    {entry.actor_id && (
                      <span className="ml-1 font-mono text-[var(--text-muted)]">
                        ({entry.actor_id.slice(0, 8)}…)
                      </span>
                    )}
                  </td>
                  <td data-label="來源服務" className="text-xs">
                    <code>{entry.source_service}</code>
                  </td>
                  <td data-label="來源 IP" className="font-mono text-xs text-[var(--text-muted)]">
                    {entry.ip_address || "—"}
                  </td>
                  <td data-label="詳情">
                    <button
                      type="button"
                      onClick={() => setSelectedEntry(entry)}
                      className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] px-2.5 py-1 text-xs font-semibold hover:bg-[var(--surface-subtle)]"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      檢視 Diff
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <Pagination meta={logsQuery.data?.pagination} onPageChange={setPage} />

      <ModalDialog
        open={selectedEntry !== null}
        onClose={() => setSelectedEntry(null)}
        title={selectedEntry ? `稽核詳情：${selectedEntry.action}` : "稽核詳情"}
        description={selectedEntry ? `Request ID: ${selectedEntry.request_id || "—"}` : undefined}
      >
        {selectedEntry && (
          <div className="space-y-3 text-xs">
            <dl className="grid grid-cols-2 gap-2 rounded-lg bg-[var(--surface-subtle)] p-3">
              <div>
                <dt className="text-[var(--text-muted)]">時間</dt>
                <dd className="font-medium">{formatDateTime(selectedEntry.created_at)}</dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">來源服務</dt>
                <dd className="font-mono">{selectedEntry.source_service}</dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">操作者</dt>
                <dd className="font-mono break-all">
                  {selectedEntry.actor_type} {selectedEntry.actor_id ?? ""}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">目標會員 ID</dt>
                <dd className="font-mono break-all">{selectedEntry.target_user_id ?? "—"}</dd>
              </div>
            </dl>

            <div>
              <p className="mb-1 font-semibold text-[var(--text)]">變更內容（脫敏 JSON Diff）</p>
              <pre className="max-h-64 overflow-auto rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3 font-mono text-xs text-[var(--text)]">
                {JSON.stringify(selectedEntry.changes, null, 2)}
              </pre>
            </div>
          </div>
        )}
      </ModalDialog>
    </div>
  );
}
