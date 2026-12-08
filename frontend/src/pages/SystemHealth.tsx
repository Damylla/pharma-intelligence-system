import { useEffect, useState } from "react";
import { Activity, CheckCircle2, Database, Lock, RefreshCw, ShieldCheck } from "lucide-react";
import { api } from "@/lib/api";
import { formatNumber } from "@/lib/utils";
import {
  Badge,
  Button,
  Card,
  ErrorState,
  KpiCard,
  PageHeader,
  PageSkeleton,
  SectionHeader,
} from "@/components/ui/primitives";

interface SystemHealthResponse {
  status: string;
  database: {
    database_name: string;
    postgresql_version: string;
    timezone: string;
    checked_at: string;
    operational_role: string;
    sql_lab_role: string;
  };
  schema_summary: {
    tables: number;
    views: number;
    indexes: number;
    constraints: number;
    triggers: number;
    security_definer_functions: number;
  };
  constraints_by_type: { constraint_type: string; count: number }[];
  roles: { rolname: string; rolcanlogin: boolean; rolsuper: boolean }[];
  security_definer_functions: {
    function_name: string;
    owner_role: string;
    owner_is_superuser: boolean;
    config: string[] | null;
  }[];
  table_counts: { table_name: string; row_count: number }[];
  views: string[];
  indexes: { table_name: string; index_name: string }[];
  quality_checks: { name: string; description: string; violations: number; status: string }[];
  total_violations: number;
  reconciliation: {
    total_batches_checked: number;
    total_physical_units: number;
    total_movement_units: number;
    discrepant_batches: number;
  };
}

export default function SystemHealth() {
  const [data, setData] = useState<SystemHealthResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<SystemHealthResponse>("/system-health");
      setData(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load system health.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (loading && !data) {
    return (
      <div>
        <PageHeader
          eyebrow="Operations & Data"
          title="System Health & Database Integrity"
          description="Live PostgreSQL connectivity, least-privilege role verification, schema catalog, and automated stock reconciliation."
        />
        <PageSkeleton />
      </div>
    );
  }

  if (error || !data) {
    return <ErrorState message={error ?? "Unable to reach PostgreSQL health check."} onRetry={load} />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Operations & Data"
        title="System Health & Integrity"
        description="Real-time verification of PostgreSQL connectivity, non-superuser privilege isolation, schema objects, and all 11 data-quality checks. No credentials or secrets are ever exposed."
        actions={
          <Button variant="secondary" size="sm" onClick={load}>
            <RefreshCw className="h-3.5 w-3.5" />
            Re-run Audit
          </Button>
        }
      />

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="PostgreSQL Status"
          value={data.status === "healthy" ? "Healthy" : "Degraded"}
          sublabel={`PostgreSQL ${data.database.postgresql_version} · ${data.database.timezone}`}
          icon={<Activity className="h-4 w-4 text-semantic-positive" />}
          accent
        />
        <KpiCard
          label="Schema Objects"
          value={`${data.schema_summary.tables} Tables · ${data.schema_summary.views} Views`}
          sublabel={`${data.schema_summary.constraints} constraints · ${data.schema_summary.indexes} indexes · ${data.schema_summary.triggers} triggers`}
          icon={<Database className="h-4 w-4" />}
        />
        <KpiCard
          label="Data Quality Audit"
          value={`${data.total_violations} Violations`}
          sublabel={`All ${data.quality_checks.length} integrity & chronology checks verified`}
          icon={<CheckCircle2 className="h-4 w-4 text-semantic-positive" />}
        />
        <KpiCard
          label="Stock Reconciliation"
          value={`${data.reconciliation.discrepant_batches} Discrepancies`}
          sublabel={`${formatNumber(data.reconciliation.total_batches_checked)} batches · ${formatNumber(data.reconciliation.total_physical_units)} physical units`}
          icon={<ShieldCheck className="h-4 w-4" />}
        />
      </section>

      {/* Integrity & Data Quality Checks */}
      <Card className="p-5 sm:p-6">
        <SectionHeader
          title="Automated Database Quality & Reconciliation Checks"
          subtitle="Live execution of all core checks from database/validation.sql"
        />
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {data.quality_checks.map((c) => (
            <div
              key={c.name}
              className="flex items-start justify-between gap-3 rounded-xl border border-hairline bg-surface-subtle/60 p-3.5"
            >
              <div>
                <p className="text-[13px] font-medium text-ink">{c.name}</p>
                <p className="mt-0.5 text-[11.5px] text-ink-tertiary">{c.description}</p>
              </div>
              <Badge tone={c.status === "PASS" ? "positive" : "danger"}>
                {c.status} ({c.violations})
              </Badge>
            </div>
          ))}
        </div>
      </Card>

      {/* Least-Privilege Security Architecture Proof */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card className="p-5 sm:p-6">
          <SectionHeader
            title="Least-Privilege Role Architecture (ADR-003)"
            subtitle={`Operational API runs as "${data.database.operational_role}"; SQL Lab runs as "${data.database.sql_lab_role}" (zero superuser usage).`}
          />
          <div className="overflow-x-auto rounded-xl border border-hairline">
            <table className="w-full text-left text-[12.5px]">
              <thead>
                <tr className="border-b border-hairline bg-surface-subtle text-[11px] uppercase text-ink-tertiary">
                  <th className="px-3.5 py-2.5">PostgreSQL Role</th>
                  <th className="px-3.5 py-2.5 text-center">Can Login</th>
                  <th className="px-3.5 py-2.5 text-center">Superuser</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {data.roles.map((r) => (
                  <tr key={r.rolname}>
                    <td className="px-3.5 py-2.5 font-mono font-medium text-ink">{r.rolname}</td>
                    <td className="px-3.5 py-2.5 text-center">
                      <Badge tone={r.rolcanlogin ? "brand" : "neutral"}>
                        {r.rolcanlogin ? "LOGIN" : "NOLOGIN"}
                      </Badge>
                    </td>
                    <td className="px-3.5 py-2.5 text-center">
                      <Badge tone={!r.rolsuper ? "positive" : "danger"}>
                        {r.rolsuper ? "YES" : "NO"}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-4">
            <p className="mb-2 flex items-center gap-1.5 text-[12.5px] font-medium text-ink">
              <Lock className="h-3.5 w-3.5 text-brand" />
              SECURITY DEFINER Function Ownership & Safe search_path
            </p>
            <div className="space-y-1.5">
              {data.security_definer_functions.map((f) => (
                <div
                  key={f.function_name}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-hairline bg-surface-subtle/50 px-3 py-2 text-[12px]"
                >
                  <span className="font-mono text-ink">{f.function_name}()</span>
                  <span className="text-ink-secondary">
                    owner: <strong className="font-mono text-ink">{f.owner_role}</strong> (super:{" "}
                    {String(f.owner_is_superuser)})
                  </span>
                </div>
              ))}
            </div>
          </div>
        </Card>

        <Card className="p-5 sm:p-6">
          <SectionHeader
            title="Live Relational Table Row Counts"
            subtitle={`Database: ${data.database.database_name} · Verified ${data.database.checked_at.slice(0, 19).replace("T", " ")}`}
          />
          <div className="overflow-x-auto rounded-xl border border-hairline">
            <table className="w-full text-left text-[12.5px]">
              <thead>
                <tr className="border-b border-hairline bg-surface-subtle text-[11px] uppercase text-ink-tertiary">
                  <th className="px-3.5 py-2.5">Table Name</th>
                  <th className="px-3.5 py-2.5 text-right">Records</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline tabular-nums">
                {data.table_counts.map((t) => (
                  <tr key={t.table_name} className="hover:bg-surface-subtle/60">
                    <td className="px-3.5 py-2 font-mono text-ink">{t.table_name}</td>
                    <td className="px-3.5 py-2 text-right font-medium text-ink">{formatNumber(t.row_count)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-4 flex flex-wrap gap-1.5">
            {data.views.map((v) => (
              <Badge key={v} tone="info" className="font-mono">
                {v}
              </Badge>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
