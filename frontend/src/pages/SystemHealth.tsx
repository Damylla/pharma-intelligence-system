import { useEffect, useState } from "react";
import { Activity, CheckCircle2, Database, Lock, RefreshCw, ShieldCheck } from "lucide-react";
import { useApp } from "@/context/AppContext";
import {
  formatNum,
  translateQualityCheck,
  translateStatus,
} from "@/i18n/formatters";
import { api } from "@/lib/api";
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
  const { language, t } = useApp();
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
      setError(e instanceof Error ? e.message : t.common.loadErrorTitle);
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
        <PageHeader title={t.health.title} description={t.health.subtitle} />
        <PageSkeleton />
      </div>
    );
  }

  if (error || !data) {
    return <ErrorState message={error ?? t.common.loadErrorTitle} onRetry={load} />;
  }

  const tr = language === "tr";

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.health.title}
        description={t.health.subtitle}
        actions={
          <Button variant="secondary" size="sm" onClick={load}>
            <RefreshCw className="h-3.5 w-3.5" />
            {t.health.rerun}
          </Button>
        }
      />

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label={t.health.kpiStatus}
          value={translateStatus(data.status === "healthy" ? "Healthy" : "Degraded", language)}
          sublabel={`PostgreSQL ${data.database.postgresql_version} · ${data.database.timezone}`}
          icon={<Activity className="h-4 w-4 text-semantic-positive" />}
          accent
        />
        <KpiCard
          label={t.health.kpiSchema}
          value={
            tr
              ? `${data.schema_summary.tables} Tablo · ${data.schema_summary.views} Görünüm`
              : `${data.schema_summary.tables} Tables · ${data.schema_summary.views} Views`
          }
          sublabel={
            tr
              ? `${data.schema_summary.constraints} kısıt · ${data.schema_summary.indexes} indeks · ${data.schema_summary.triggers} tetikleyici`
              : `${data.schema_summary.constraints} constraints · ${data.schema_summary.indexes} indexes · ${data.schema_summary.triggers} triggers`
          }
          icon={<Database className="h-4 w-4" />}
        />
        <KpiCard
          label={t.health.kpiQuality}
          value={`${formatNum(data.total_violations, language)} ${t.health.violationsLabel}`}
          sublabel={
            tr
              ? `${data.quality_checks.length} bütünlük kontrolü doğrulandı`
              : `All ${data.quality_checks.length} integrity checks verified`
          }
          icon={<CheckCircle2 className="h-4 w-4 text-semantic-positive" />}
        />
        <KpiCard
          label={t.health.kpiReconcile}
          value={`${formatNum(data.reconciliation.discrepant_batches, language)} ${t.health.discrepanciesLabel}`}
          sublabel={`${formatNum(data.reconciliation.total_batches_checked, language)} ${t.common.batches} · ${formatNum(data.reconciliation.total_physical_units, language)} ${t.common.units}`}
          icon={<ShieldCheck className="h-4 w-4" />}
        />
      </section>

      <Card className="p-5 sm:p-6">
        <SectionHeader title={t.health.checksTitle} subtitle={t.health.checksSub} />
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {data.quality_checks.map((c) => {
            const loc = translateQualityCheck(c.name, c.description, language);
            return (
              <div
                key={c.name}
                className="flex items-start justify-between gap-3 rounded-xl border border-hairline bg-surface-subtle/60 p-3.5"
              >
                <div>
                  <p className="text-[13px] font-medium text-ink">{loc.name}</p>
                  <p className="mt-0.5 text-[11.5px] text-ink-tertiary">{loc.desc}</p>
                </div>
                <Badge tone={c.status === "PASS" ? "positive" : "danger"}>
                  {translateStatus(c.status, language)} ({formatNum(c.violations, language)})
                </Badge>
              </div>
            );
          })}
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card className="p-5 sm:p-6">
          <SectionHeader
            title={t.health.securityTitle}
            subtitle={t.health.securitySub(
              data.database.operational_role,
              data.database.sql_lab_role
            )}
          />
          <div className="overflow-x-auto rounded-xl border border-hairline">
            <table className="w-full text-left text-[12.5px]">
              <thead>
                <tr className="border-b border-hairline bg-surface-subtle text-[11px] uppercase text-ink-tertiary">
                  <th className="px-3.5 py-2.5">{t.health.cols.role}</th>
                  <th className="px-3.5 py-2.5 text-center">{t.health.cols.canLogin}</th>
                  <th className="px-3.5 py-2.5 text-center">{t.health.cols.superuser}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {data.roles.map((r) => (
                  <tr key={r.rolname}>
                    <td className="px-3.5 py-2.5 font-mono font-medium text-ink">{r.rolname}</td>
                    <td className="px-3.5 py-2.5 text-center">
                      <Badge tone={r.rolcanlogin ? "brand" : "neutral"}>
                        {translateStatus(r.rolcanlogin ? "LOGIN" : "NOLOGIN", language)}
                      </Badge>
                    </td>
                    <td className="px-3.5 py-2.5 text-center">
                      <Badge tone={!r.rolsuper ? "positive" : "danger"}>
                        {translateStatus(r.rolsuper ? "YES" : "NO", language)}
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
              {t.health.secdefTitle}
            </p>
            <div className="space-y-1.5">
              {data.security_definer_functions.map((f) => (
                <div
                  key={f.function_name}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-hairline bg-surface-subtle/50 px-3 py-2 text-[12px]"
                >
                  <span className="font-mono text-ink">{f.function_name}()</span>
                  <span className="text-ink-secondary">
                    {tr ? "sahip" : "owner"}:{" "}
                    <strong className="font-mono text-ink">{f.owner_role}</strong>
                  </span>
                </div>
              ))}
            </div>
          </div>
        </Card>

        <Card className="p-5 sm:p-6">
          <SectionHeader
            title={t.health.tablesTitle}
            subtitle={`${data.database.database_name} · ${data.database.checked_at.slice(0, 19).replace("T", " ")}`}
          />
          <div className="overflow-x-auto rounded-xl border border-hairline">
            <table className="w-full text-left text-[12.5px]">
              <thead>
                <tr className="border-b border-hairline bg-surface-subtle text-[11px] uppercase text-ink-tertiary">
                  <th className="px-3.5 py-2.5">{t.health.cols.table}</th>
                  <th className="px-3.5 py-2.5 text-right">{t.health.cols.records}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline tabular-nums">
                {data.table_counts.map((tc) => (
                  <tr key={tc.table_name} className="hover:bg-surface-subtle/60">
                    <td className="px-3.5 py-2 font-mono text-ink">{tc.table_name}</td>
                    <td className="px-3.5 py-2 text-right font-medium text-ink">
                      {formatNum(tc.row_count, language)}
                    </td>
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
