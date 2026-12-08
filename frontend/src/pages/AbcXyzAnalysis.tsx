import { useEffect, useState } from "react";
import { Grid2x2, Info, SlidersHorizontal } from "lucide-react";
import { useApp } from "@/context/AppContext";
import {
  formatCurrency,
  formatNum,
  formatPercent,
  translateAbcPolicy,
  translateCategory,
} from "@/i18n/formatters";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import {
  Badge,
  Button,
  Card,
  ErrorState,
  InfoTooltip,
  KpiCard,
  PageHeader,
  PageSkeleton,
  SectionHeader,
} from "@/components/ui/primitives";
import { ColumnDef, DataTable } from "@/components/ui/DataTable";

interface AbcXyzResponse {
  meta: {
    start_date: string;
    end_date: string;
    months_evaluated: number;
    metric: string;
    thresholds: {
      a_cumulative_pct: number;
      b_cumulative_pct: number;
      x_cv_max: number;
      y_cv_max: number;
    };
    total_value: number;
    total_skus: number;
    methodology: string;
  };
  abc_summary: { abc_class: string; sku_count: number; sku_share_pct: number; total_value: number; value_share_pct: number }[];
  xyz_summary: { xyz_class: string; sku_count: number; sku_share_pct: number; total_value: number; value_share_pct: number }[];
  matrix: {
    abc: string;
    xyz: string;
    segment: string;
    sku_count: number;
    sku_share_pct: number;
    total_value: number;
    value_share_pct: number;
    policy_hint: string;
  }[];
  products: {
    product_id: number;
    barcode: string;
    product_name: string;
    category_name: string;
    is_active: boolean;
    total_units: number;
    metric_value: number;
    value_share_pct: number;
    cumulative_share_pct: number;
    avg_monthly_units: number;
    demand_cv: number | null;
    abc_class: string;
    xyz_class: string;
    segment: string;
    policy_hint: string;
  }[];
}

export default function AbcXyzAnalysis() {
  const { language, t, startDate, endDate, referenceDate } = useApp();
  const [metric, setMetric] = useState<"revenue" | "expenditure">("revenue");
  const [aThresh, setAThresh] = useState(80);
  const [bThresh, setBThresh] = useState(95);
  const [xCv, setXCv] = useState(0.5);
  const [yCv, setYCv] = useState(1.0);
  const [selectedSegment, setSelectedSegment] = useState<string | null>(null);
  const [data, setData] = useState<AbcXyzResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<AbcXyzResponse>("/analytics/abc-xyz", {
        start_date: startDate,
        end_date: endDate,
        reference_date: referenceDate,
        metric,
        a_threshold: aThresh,
        b_threshold: bThresh,
        x_cv_max: xCv,
        y_cv_max: yCv,
      });
      setData(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : t.common.loadErrorTitle);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [startDate, endDate, referenceDate, metric, aThresh, bThresh, xCv, yCv]);

  if (loading && !data) {
    return (
      <div>
        <PageHeader title={t.abcXyz.title} description={t.abcXyz.subtitle} />
        <PageSkeleton />
      </div>
    );
  }

  if (error || !data) {
    return <ErrorState message={error ?? t.common.loadErrorTitle} onRetry={load} />;
  }

  const filteredProducts = selectedSegment
    ? data.products.filter((p) => p.segment === selectedSegment)
    : data.products;

  const cellMap = Object.fromEntries(data.matrix.map((m) => [m.segment, m]));
  const activeCell = selectedSegment ? cellMap[selectedSegment] : null;

  const cols: ColumnDef<AbcXyzResponse["products"][number]>[] = [
    {
      key: "product_name",
      header: t.common.product,
      sortable: true,
      render: (r) => (
        <div>
          <p className="font-medium text-ink">{r.product_name}</p>
          <p className="text-[11px] font-mono text-ink-tertiary">
            {r.barcode} · {translateCategory(r.category_name, language)}
          </p>
        </div>
      ),
    },
    {
      key: "segment",
      header: t.abcXyz.cols.segment,
      align: "center",
      sortable: true,
      render: (r) => (
        <Badge tone={r.abc_class === "A" ? "brand" : r.abc_class === "B" ? "info" : "neutral"}>
          {r.segment}
        </Badge>
      ),
    },
    {
      key: "metric_value",
      header: metric === "revenue" ? t.common.revenue : t.suppliers.kpiSpend,
      align: "right",
      sortable: true,
      render: (r) => <span className="font-medium">{formatCurrency(r.metric_value, language)}</span>,
    },
    {
      key: "cumulative_share_pct",
      header: t.abcXyz.cols.cumPct,
      align: "right",
      sortable: true,
      render: (r) => formatPercent(r.cumulative_share_pct, language, 1),
    },
    {
      key: "avg_monthly_units",
      header: t.abcXyz.cols.avgMonth,
      align: "right",
      sortable: true,
      render: (r) => formatNum(r.avg_monthly_units, language, 1),
    },
    {
      key: "demand_cv",
      header: t.abcXyz.cols.cv,
      align: "right",
      sortable: true,
      render: (r) =>
        r.demand_cv === null ? (
          <span className="text-ink-tertiary">{t.abcXyz.zeroSalesCv}</span>
        ) : (
          formatNum(r.demand_cv, language, 2)
        ),
    },
    {
      key: "policy_hint",
      header: t.abcXyz.cols.guidance,
      render: (r) => (
        <span className="text-[12px] text-ink-secondary">
          {translateAbcPolicy(r.segment, r.policy_hint, language)}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.abcXyz.title}
        description={t.abcXyz.subtitle}
        actions={
          <div className="inline-flex rounded-xl border border-hairline bg-surface-subtle p-0.5 text-[12px]">
            {(
              [
                { id: "revenue", label: t.abcXyz.byRevenue },
                { id: "expenditure", label: t.abcXyz.bySpend },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setMetric(opt.id)}
                className={cn(
                  "rounded-lg px-3 py-1.5 font-medium transition-all",
                  metric === opt.id ? "bg-titanium text-ink shadow-sm" : "text-ink-secondary hover:text-ink"
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        }
      />

      {/* Compact Threshold Controls */}
      <Card className="px-5 py-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-[12.5px] text-ink-secondary">
            <SlidersHorizontal className="h-4 w-4 text-brand shrink-0" />
            <span>
              {language === "tr"
                ? `${formatNum(data.meta.months_evaluated, language)} aylık dönem eşikleri`
                : `Thresholds (${formatNum(data.meta.months_evaluated, language)} months)`}
            </span>
            <InfoTooltip label={t.abcXyz.title} content={t.abcXyz.thresholdsTip} />
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[12px]">
            <label className="flex items-center gap-1.5 text-ink-secondary">
              A ≤
              <select
                value={aThresh}
                onChange={(e) => setAThresh(Number(e.target.value))}
                className="rounded-lg border border-hairline-strong bg-surface-subtle px-2 py-1 text-ink tabular-nums"
              >
                {[70, 75, 80, 85].map((v) => (
                  <option key={v} value={v}>
                    {formatPercent(v, language, 0)}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-1.5 text-ink-secondary">
              B ≤
              <select
                value={bThresh}
                onChange={(e) => setBThresh(Number(e.target.value))}
                className="rounded-lg border border-hairline-strong bg-surface-subtle px-2 py-1 text-ink tabular-nums"
              >
                {[90, 95, 97].map((v) => (
                  <option key={v} value={v}>
                    {formatPercent(v, language, 0)}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-1.5 text-ink-secondary">
              X CV &lt;
              <select
                value={xCv}
                onChange={(e) => setXCv(Number(e.target.value))}
                className="rounded-lg border border-hairline-strong bg-surface-subtle px-2 py-1 text-ink tabular-nums"
              >
                {[0.35, 0.5, 0.65].map((v) => (
                  <option key={v} value={v}>
                    {formatNum(v, language, 2)}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-1.5 text-ink-secondary">
              Y CV ≤
              <select
                value={yCv}
                onChange={(e) => setYCv(Number(e.target.value))}
                className="rounded-lg border border-hairline-strong bg-surface-subtle px-2 py-1 text-ink tabular-nums"
              >
                {[0.85, 1.0, 1.25].map((v) => (
                  <option key={v} value={v}>
                    {formatNum(v, language, 2)}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
      </Card>

      {/* ABC Summary KPIs */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {data.abc_summary.map((a) => (
          <KpiCard
            key={a.abc_class}
            label={t.abcXyz.classLabel(a.abc_class)}
            value={`${formatNum(a.sku_count, language)} ${t.common.skus}`}
            sublabel={`${formatPercent(a.sku_share_pct, language, 1)} · ${formatPercent(a.value_share_pct, language, 1)} ${t.abcXyz.valueShare} (${formatCurrency(a.total_value, language, true)})`}
            accent={a.abc_class === "A"}
            icon={<Grid2x2 className="h-4 w-4" />}
          />
        ))}
      </section>

      {/* Interactive 3x3 Matrix */}
      <Card className="p-5 sm:p-6">
        <SectionHeader
          title={t.abcXyz.matrixTitle}
          subtitle={t.abcXyz.matrixSub}
          action={
            selectedSegment && (
              <Button variant="secondary" size="sm" onClick={() => setSelectedSegment(null)}>
                {t.abcXyz.clearFilter(selectedSegment)}
              </Button>
            )
          }
        />

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {data.matrix.map((cell) => {
            const isSelected = selectedSegment === cell.segment;
            const intensity =
              cell.abc === "A" && cell.xyz === "X"
                ? "border-brand/40 bg-brand-mist/70"
                : cell.abc === "A"
                  ? "border-glacier/35 bg-glacier-mist/50"
                  : "border-hairline bg-surface-subtle/70";
            return (
              <button
                key={cell.segment}
                type="button"
                onClick={() => setSelectedSegment(isSelected ? null : cell.segment)}
                className={cn(
                  "rounded-2xl border p-4 text-left transition-all duration-150 hover:border-brand/50",
                  intensity,
                  isSelected && "ring-2 ring-brand border-brand"
                )}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[16px] font-semibold tracking-tight text-ink">
                    {cell.segment}
                  </span>
                  <Badge tone={cell.abc === "A" ? "brand" : cell.abc === "B" ? "info" : "neutral"}>
                    {formatPercent(cell.value_share_pct, language, 1)} {t.abcXyz.valueShare}
                  </Badge>
                </div>
                <p className="mt-2 text-[20px] font-semibold text-ink tabular-nums">
                  {formatNum(cell.sku_count, language)}{" "}
                  <span className="text-[12px] font-normal text-ink-secondary">
                    {t.common.skus} ({formatPercent(cell.sku_share_pct, language, 1)})
                  </span>
                </p>
                <p className="mt-1 text-[12px] text-ink-tertiary tabular-nums">
                  {formatCurrency(cell.total_value, language, true)}
                </p>
                <p className="mt-2.5 text-[11.5px] leading-relaxed text-ink-secondary line-clamp-2">
                  {translateAbcPolicy(cell.segment, cell.policy_hint, language)}
                </p>
              </button>
            );
          })}
        </div>

        {activeCell && (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-brand/30 bg-brand-mist/50 px-4 py-3 text-[12.5px] text-ink">
            <Info className="mt-0.5 h-4 w-4 text-brand shrink-0" />
            <p>
              <strong className="font-semibold">{t.abcXyz.policyLabel(activeCell.segment)}:</strong>{" "}
              {translateAbcPolicy(activeCell.segment, activeCell.policy_hint, language)}
            </p>
          </div>
        )}
      </Card>

      <Card className="p-5 sm:p-6">
        <SectionHeader
          title={selectedSegment ? t.abcXyz.tableSeg(selectedSegment) : t.abcXyz.tableAll}
          subtitle={`${formatNum(filteredProducts.length, language)} ${t.common.skus}`}
        />
        <DataTable
          compact
          data={filteredProducts}
          columns={cols}
          searchFilter={(r, q) =>
            r.product_name.toLowerCase().includes(q) ||
            r.barcode.toLowerCase().includes(q) ||
            translateCategory(r.category_name, language).toLowerCase().includes(q) ||
            r.segment.toLowerCase().includes(q)
          }
          exportFilename={`abc-xyz-${metric}-${selectedSegment ?? "all"}.csv`}
          pageSize={15}
        />
      </Card>
    </div>
  );
}
