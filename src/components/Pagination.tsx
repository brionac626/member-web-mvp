import type { PaginationMeta } from "../api/client";

interface PaginationProps {
  meta?: PaginationMeta;
  onPageChange: (nextPage: number) => void;
}

export function Pagination({ meta, onPageChange }: PaginationProps) {
  if (!meta || meta.total_pages <= 1) {
    return meta ? (
      <p className="text-xs text-[var(--text-muted)]">共 {meta.total_items} 筆資料</p>
    ) : null;
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--text-muted)]">
      <span>
        第 {meta.page} / {meta.total_pages} 頁（共 {meta.total_items} 筆）
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={meta.page <= 1}
          onClick={() => onPageChange(meta.page - 1)}
          className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 font-medium text-[var(--text)] hover:bg-[var(--surface-subtle)] disabled:cursor-not-allowed disabled:opacity-45"
        >
          上一頁
        </button>
        <button
          type="button"
          disabled={meta.page >= meta.total_pages}
          onClick={() => onPageChange(meta.page + 1)}
          className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 font-medium text-[var(--text)] hover:bg-[var(--surface-subtle)] disabled:cursor-not-allowed disabled:opacity-45"
        >
          下一頁
        </button>
      </div>
    </div>
  );
}
