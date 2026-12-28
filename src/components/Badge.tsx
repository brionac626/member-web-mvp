import type { ReactNode } from "react";

type Variant = "ok" | "warn" | "danger" | "info" | "neutral";

const VARIANT_STYLES: Record<Variant, string> = {
  ok: "bg-[var(--ok-bg)] text-[var(--ok)]",
  warn: "bg-[var(--warn-bg)] text-[var(--warn)]",
  danger: "bg-[var(--danger-bg)] text-[var(--danger)]",
  info: "bg-[var(--accent-bg)] text-[var(--accent)]",
  neutral: "bg-[var(--neutral-bg)] text-[var(--text-muted)]",
};

export function Badge({ variant = "neutral", children }: { variant?: Variant; children: ReactNode }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${VARIANT_STYLES[variant]}`}
    >
      {children}
    </span>
  );
}

export function RoleBadge({ role }: { role: string }) {
  if (role === "admin") return <Badge variant="info">管理員</Badge>;
  return <Badge variant="neutral">一般使用者</Badge>;
}

export function StatusBadge({ status }: { status: string }) {
  switch (status) {
    case "active":
      return <Badge variant="ok">啟用中</Badge>;
    case "suspended":
      return <Badge variant="warn">已停權</Badge>;
    case "deleted":
      return <Badge variant="danger">已刪除</Badge>;
    default:
      return <Badge variant="neutral">{status}</Badge>;
  }
}

export function AuditActionBadge({ action }: { action: string }) {
  if (action.includes("deleted") || action.includes("reuse_detected") || action.includes("failed")) {
    return <Badge variant="danger">{action}</Badge>;
  }
  if (action.includes("role_changed") || action.includes("status_changed")) {
    return <Badge variant="warn">{action}</Badge>;
  }
  if (action.startsWith("auth.")) {
    return <Badge variant="info">{action}</Badge>;
  }
  return <Badge variant="ok">{action}</Badge>;
}
