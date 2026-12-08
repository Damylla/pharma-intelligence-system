import { useEffect, useState } from "react";
import { Download, Play, ShieldCheck, Terminal } from "lucide-react";
import { api } from "@/lib/api";
import { cn, exportToCsv } from "@/lib/utils";
import {
  Badge,
  Button,
  Card,
  ErrorState,
  PageHeader,
  PageSkeleton,
  SectionHeader,
} from "@/components/ui/primitives";

interface CuratedQuery {
  id: string;
  code: string;
  title: string;
  category: string;
  concepts: string[];
  plain_english: string;
  academic_note: string;
  sql: string;
}

interface QueryListResponse {
  execution_role: string;
  arbitrary_sql_allowed: boolean;
  queries: CuratedQuery[];
}

interface QueryResult {
  query_id: string;
  code: string;
  title: string;
  executed_as_role: string;
  execution_time_ms: number;
  row_count: number;
  columns: string[];
  rows: Record<string, unknown>[];
  explain_analyze: string[] | null;
}

const SQL_KEYWORDS = new Set([
  "SELECT", "FROM", "WHERE", "JOIN", "INNER", "LEFT", "RIGHT", "ON", "AS", "AND", "OR",
  "GROUP", "BY", "HAVING", "ORDER", "ASC", "DESC", "LIMIT", "WITH", "UNION", "ALL",
  "CASE", "WHEN", "THEN", "ELSE", "END", "OVER", "PARTITION", "DISTINCT", "FILTER",
  "DATE", "NUMERIC", "BIGINT", "IS", "NULL", "NOT", "IN", "EXISTS",
]);

function SqlCodeViewer({ code }: { code: string }) {
  const lines = code.split("\n");
  return (
    <pre className="overflow-x-auto rounded-xl border border-hairline bg-rail p-4 font-mono text-[12px] leading-relaxed text-ink">
      {lines.map((line, li) => {
        const tokens = line.split(/(\s+|[(),;])/g);
        return (
          <div key={li} className="flex">
            <span className="w-7 shrink-0 select-none text-right pr-3 text-ink-tertiary/60 tabular-nums">
              {li + 1}
            </span>
            <span className="whitespace-pre">
              {tokens.map((tok, ti) => {
                if (SQL_KEYWORDS.has(tok.toUpperCase())) {
                  return (
                    <span key={ti} className="text-brand font-medium">
                      {tok}
                    </span>
                  );
                }
                if (/^'[^']*'$/.test(tok)) {
                  return (
                    <span key={ti} className="text-semantic-positive">
                      {tok}
                    </span>
                  );
                }
                if (/^\d+(\.\d+)?$/.test(tok)) {
                  return (
                    <span key={ti} className="text-glacier">
                      {tok}
                    </span>
                  );
                }
                return <span key={ti}>{tok}</span>;
              })}
            </span>
          </div>
        );
      })}
    </pre>
  );
}

export default function SqlAnalyticsLab() {
  const [catalog, setCatalog] = useState<QueryListResponse | null>(null);
  const [selectedId, setSelectedId] = useState<string>("");
  const [includeExplain, setIncludeExplain] = useState(false);
  const [result, setResult] = useState<QueryResult | null>(null);
  const [running, setRunning] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const res = await api.get<QueryListResponse>("/sql-lab/queries");
        setCatalog(res);
        if (res.queries.length > 0) {
          setSelectedId(res.queries[0].id);
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to load SQL catalog.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const executeQuery = async (qid: string, explain: boolean) => {
    setRunning(true);
    try {
      const res = await api.get<QueryResult>(`/sql-lab/execute/${qid}`, {
        include_explain: explain,
      });
      setResult(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Query execution failed.");
    } finally {
      setRunning(false);
    }
  };

  useEffect(() => {
    if (!selectedId) return;
    let cancelled = false;
    (async () => {
      setRunning(true);
      try {
        const res = await api.get<QueryResult>(`/sql-lab/execute/${selectedId}`, {
          include_explain: includeExplain,
        });
        if (!cancelled) {
          setResult(res);
        }
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "Query execution failed.");
        }
      } finally {
        if (!cancelled) {
          setRunning(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedId, includeExplain]);

  if (loading) {
    return (
      <div>
        <PageHeader
          eyebrow="Operations & Data"
          title="SQL Analytics Lab"
          description="Curated, read-only PostgreSQL demonstrations covering all BMB 309 database concepts."
        />
        <PageSkeleton />
      </div>
    );
  }

  if (error || !catalog) {
    return <ErrorState message={error ?? "Unable to load SQL Lab."} />;
  }

  const activeQuery = catalog.queries.find((q) => q.id === selectedId) ?? catalog.queries[0];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="BMB 309 Academic Showcase"
        title="SQL Analytics Lab"
        description="Inspect and execute predefined, audited PostgreSQL analytical queries covering joins, CTEs, subqueries, window functions, views, triggers, and EXPLAIN ANALYZE."
        actions={
          <Badge tone="positive" className="px-3 py-1">
            <ShieldCheck className="h-3.5 w-3.5" />
            Role: {catalog.execution_role} · Arbitrary SQL Disabled
          </Badge>
        }
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Query Picker Sidebar */}
        <Card className="p-4 lg:col-span-4 h-fit">
          <SectionHeader
            title="Curated Query Catalog"
            subtitle={`${catalog.queries.length} audited read-only queries`}
          />
          <div className="space-y-1.5">
            {catalog.queries.map((q) => {
              const active = q.id === activeQuery.id;
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setSelectedId(q.id)}
                  className={cn(
                    "w-full rounded-xl border p-3 text-left transition-all",
                    active
                      ? "border-brand/35 bg-brand-mist/60 text-ink"
                      : "border-transparent hover:bg-surface-subtle text-ink-secondary hover:text-ink"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11.5px] font-semibold text-brand">
                      {q.code}
                    </span>
                    <span className="text-[11px] text-ink-tertiary">{q.category}</span>
                  </div>
                  <p className="mt-1 text-[12.8px] font-medium text-ink leading-snug">
                    {q.title}
                  </p>
                </button>
              );
            })}
          </div>
        </Card>

        {/* SQL Statement, Explanation & Live Result */}
        <div className="space-y-5 lg:col-span-8">
          <Card className="p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Badge tone="brand">{activeQuery.code}</Badge>
                  <h2 className="text-[16px] font-semibold text-ink">{activeQuery.title}</h2>
                </div>
                <p className="mt-2 text-[13px] text-ink-secondary leading-relaxed">
                  <strong className="font-medium text-ink">Business meaning:</strong>{" "}
                  {activeQuery.plain_english}
                </p>
                <p className="mt-1 text-[12.5px] text-ink-tertiary leading-relaxed">
                  <strong className="font-medium text-ink-secondary">BMB 309 focus:</strong>{" "}
                  {activeQuery.academic_note}
                </p>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {activeQuery.concepts.map((c) => (
                <Badge key={c} tone="neutral">
                  {c}
                </Badge>
              ))}
            </div>

            <div className="mt-4">
              <SqlCodeViewer code={activeQuery.sql} />
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-[12.5px] text-ink-secondary cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeExplain}
                  onChange={(e) => setIncludeExplain(e.target.checked)}
                  className="h-4 w-4 rounded accent-brand"
                />
                Include PostgreSQL <code className="font-mono text-ink">EXPLAIN (ANALYZE, BUFFERS)</code> plan
              </label>

              <div className="flex items-center gap-2">
                {result && result.rows.length > 0 && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => exportToCsv(`${result.code.toLowerCase()}-results.csv`, result.rows)}
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export CSV
                  </Button>
                )}
                <Button
                  variant="primary"
                  size="sm"
                  disabled={running}
                  onClick={() => executeQuery(activeQuery.id, includeExplain)}
                >
                  <Play className="h-3.5 w-3.5" />
                  {running ? "Executing..." : "Run Query"}
                </Button>
              </div>
            </div>
          </Card>

          {result && (
            <Card className="p-5 sm:p-6">
              <SectionHeader
                title={`Execution Output (${result.row_count} rows)`}
                subtitle={`Executed as PostgreSQL role "${result.executed_as_role}" inside SET TRANSACTION READ ONLY in ${result.execution_time_ms.toFixed(2)} ms`}
              />

              <div className="overflow-x-auto rounded-xl border border-hairline">
                <table className="w-full text-left text-[12.5px]">
                  <thead>
                    <tr className="border-b border-hairline bg-surface-subtle text-[11px] uppercase tracking-wider text-ink-tertiary">
                      {result.columns.map((col) => (
                        <th key={col} className="px-3.5 py-2.5 whitespace-nowrap font-mono">
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-hairline tabular-nums">
                    {result.rows.map((row, rIdx) => (
                      <tr key={rIdx} className="hover:bg-surface-subtle/60">
                        {result.columns.map((col) => {
                          const v = row[col];
                          return (
                            <td key={col} className="px-3.5 py-2 whitespace-nowrap text-ink">
                              {v === null || v === undefined ? (
                                <span className="text-ink-tertiary italic">NULL</span>
                              ) : typeof v === "number" ? (
                                v.toLocaleString("en-US", { maximumFractionDigits: 2 })
                              ) : (
                                String(v)
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {result.explain_analyze && (
                <div className="mt-5">
                  <div className="mb-2 flex items-center gap-1.5 text-[12.5px] font-semibold text-ink">
                    <Terminal className="h-4 w-4 text-glacier" />
                    EXPLAIN (ANALYZE, BUFFERS) Plan
                  </div>
                  <pre className="overflow-x-auto whitespace-pre-wrap break-words rounded-xl border border-hairline bg-rail p-4 font-mono text-[11.5px] leading-relaxed text-ink-secondary">
                    {result.explain_analyze.join("\n")}
                  </pre>
                </div>
              )}
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
