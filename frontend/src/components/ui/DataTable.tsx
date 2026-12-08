import React, { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, Download, Search } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { formatNum, getLocale } from "@/i18n/formatters";
import { cn, exportToCsv } from "@/lib/utils";
import { Button } from "./primitives";

export interface ColumnDef<T> {
  key: string;
  header: string;
  align?: "left" | "right" | "center";
  sortable?: boolean;
  sortValue?: (row: T) => string | number;
  render: (row: T) => React.ReactNode;
  className?: string;
}

export function DataTable<T extends object>({
  data,
  columns,
  searchPlaceholder,
  searchFilter,
  exportFilename,
  pageSize = 12,
  emptyMessage,
  onRowClick,
  toolbarRight,
  compact = false,
}: {
  data: T[];
  columns: ColumnDef<T>[];
  searchPlaceholder?: string;
  searchFilter?: (row: T, query: string) => boolean;
  exportFilename?: string;
  pageSize?: number;
  emptyMessage?: string;
  onRowClick?: (row: T) => void;
  toolbarRight?: React.ReactNode;
  compact?: boolean;
}) {
  const { language, t } = useApp();
  const [query, setQuery] = useState("");
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);

  const resolvedSearchPlaceholder = searchPlaceholder ?? t.common.search;
  const resolvedEmptyMessage = emptyMessage ?? t.common.noResults;
  const cellPad = compact ? "px-2.5 py-2.5" : "px-4 py-3";

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return data;
    if (searchFilter) return data.filter((r) => searchFilter(r, q));
    return data.filter((r) =>
      Object.values(r as Record<string, unknown>).some((v) =>
        String(v ?? "").toLowerCase().includes(q)
      )
    );
  }, [data, query, searchFilter]);

  const sorted = useMemo(() => {
    if (!sortKey) return filtered;
    const col = columns.find((c) => c.key === sortKey);
    if (!col) return filtered;
    const copy = [...filtered];
    copy.sort((a, b) => {
      const av = col.sortValue
        ? col.sortValue(a)
        : ((a as Record<string, unknown>)[col.key] as string | number);
      const bv = col.sortValue
        ? col.sortValue(b)
        : ((b as Record<string, unknown>)[col.key] as string | number);
      if (av === bv) return 0;
      if (av === null || av === undefined) return 1;
      if (bv === null || bv === undefined) return -1;
      const cmp =
        typeof av === "number" && typeof bv === "number"
          ? av - bv
          : String(av).localeCompare(String(bv), getLocale(language));
      return sortDir === "asc" ? cmp : -cmp;
    });
    return copy;
  }, [filtered, sortKey, sortDir, columns, language]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageRows = sorted.slice((safePage - 1) * pageSize, safePage * pageSize);

  const toggleSort = (key: string) => {
    if (sortKey !== key) {
      setSortKey(key);
      setSortDir("desc");
    } else if (sortDir === "desc") {
      setSortDir("asc");
    } else {
      setSortKey(null);
    }
    setPage(1);
  };

  return (
    <div className="space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-tertiary" />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder={resolvedSearchPlaceholder}
            className="h-9 w-full rounded-xl border border-hairline-strong bg-surface pl-9 pr-3 text-[13px] text-ink placeholder:text-ink-tertiary focus:border-brand focus:outline-none"
          />
        </div>
        <div className="flex items-center gap-2">
          {toolbarRight}
          {exportFilename && sorted.length > 0 && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => exportToCsv(exportFilename, sorted)}
            >
              <Download className="h-3.5 w-3.5" />
              {t.common.exportCsv}
            </Button>
          )}
        </div>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-hairline bg-surface">
        <table className={cn("w-full border-collapse text-left", compact ? "text-[12.5px]" : "text-[13px]")}>
          <thead>
            <tr className="border-b border-hairline bg-surface-subtle/75 text-[11px] font-medium uppercase tracking-[0.04em] text-ink-tertiary">
              {columns.map((col) => (
                <th
                  key={col.key}
                  className={cn(
                    cellPad,
                    "select-none whitespace-nowrap",
                    col.align === "right" && "text-right",
                    col.align === "center" && "text-center",
                    col.sortable && "cursor-pointer hover:text-ink transition-colors"
                  )}
                  onClick={() => col.sortable && toggleSort(col.key)}
                >
                  <span
                    className={cn(
                      "inline-flex items-center gap-1",
                      col.align === "right" && "flex-row-reverse"
                    )}
                  >
                    {col.header}
                    {col.sortable &&
                      (sortKey === col.key ? (
                        sortDir === "asc" ? (
                          <ArrowUp className="h-3 w-3 text-brand" />
                        ) : (
                          <ArrowDown className="h-3 w-3 text-brand" />
                        )
                      ) : (
                        <ArrowUpDown className="h-3 w-3 opacity-40" />
                      ))}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-hairline">
            {pageRows.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length}
                  className="px-4 py-10 text-center text-[13.5px] text-ink-secondary"
                >
                  {resolvedEmptyMessage}
                </td>
              </tr>
            ) : (
              pageRows.map((row, idx) => (
                <tr
                  key={idx}
                  onClick={() => onRowClick?.(row)}
                  className={cn(
                    "transition-colors hover:bg-surface-subtle/80",
                    onRowClick && "cursor-pointer"
                  )}
                >
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={cn(
                        cellPad,
                        "text-ink",
                        col.align === "right" && "text-right tabular-nums",
                        col.align === "center" && "text-center",
                        col.className
                      )}
                    >
                      {col.render(row)}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {sorted.length > pageSize && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-[12.5px] text-ink-secondary">
          <span className="tabular-nums">
            {t.common.showing} {formatNum((safePage - 1) * pageSize + 1, language)}–
            {formatNum(Math.min(safePage * pageSize, sorted.length), language)} {t.common.of}{" "}
            {formatNum(sorted.length, language)}
          </span>
          <div className="flex items-center gap-1.5">
            <Button
              variant="secondary"
              size="sm"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              {t.common.previous}
            </Button>
            <span className="px-2 tabular-nums">
              {safePage} / {totalPages}
            </span>
            <Button
              variant="secondary"
              size="sm"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              {t.common.next}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
