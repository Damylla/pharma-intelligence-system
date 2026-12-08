import { useEffect, useState } from "react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AlertCircle, Award, CalendarRange, TrendingUp } from "lucide-react";
import { api } from "@/lib/api";
import { cn, formatNumber, formatPct, formatTRY } from "@/lib/utils";
import {
  Badge,
  Card,
  ErrorState,
  KpiCard,
  PageHeader,
  PageSkeleton,
  SectionHeader,
} from "@/components/ui/primitives";
import { ChartCard, chartTooltipStyle } from "@/components/ui/overlays";

interface ForecastResponse {
  meta: {
    scope: string;
    category_id: number | null;
    target: "units" | "revenue";
    horizon_days: number;
    splits: {
      train: { start: string; end: string; days: number };
      validation: { start: string; end: string; days: number };
      test: { start: string; end: string; days: number };
    };
    selected_model: string;
    selected_model_id: string;
    selection_criterion: string;
    wape_improvement_vs_seasonal_naive_pts: number;
    interval_method: string;
    limitations_disclaimer: string;
  };
  leaderboard: {
    model_id: string;
    model_name: string;
    family: string;
    description: string;
    val_mae: number;
    val_rmse: number;
    val_wape_pct: number;
    test_mae: number;
    test_rmse: number;
    test_wape_pct: number;
    test_bias: number;
  }[];
  backtest_test_window: {
    date: string;
    actual: number;
    predicted: number;
    seasonal_naive: number;
    lower_80: number;
    upper_80: number;
  }[];
  future_forecast: {
    date: string;
    forecast: number;
    lower_80: number;
    upper_80: number;
  }[];
  forecast_totals: {
    projected_total: number;
    projected_daily_avg: number;
    last_30d_actual_total: number;
  };
  categories_lookup: { category_id: number; category_name: string }[];
}

export default function DemandForecasting() {
  const [categoryId, setCategoryId] = useState<string>("");
  const [target, setTarget] = useState<"units" | "revenue">("units");
  const [horizon, setHorizon] = useState<number>(30);
  const [data, setData] = useState<ForecastResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<ForecastResponse>("/analytics/forecast", {
        category_id: categoryId ? Number(categoryId) : undefined,
        target,
        horizon_days: horizon,
      });
      setData(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to run demand forecasting.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [categoryId, target, horizon]);

  if (loading && !data) {
    return (
      <div>
        <PageHeader
          eyebrow="Commercial Intelligence"
          title="Demand Forecasting"
          description="Chronological, leakage-free time-series benchmarking with baselines, statistical/ML models, and empirical uncertainty intervals."
        />
        <PageSkeleton />
      </div>
    );
  }

  if (error || !data) {
    return <ErrorState message={error ?? "Unable to load forecasting module."} onRetry={load} />;
  }

  const best = data.leaderboard[0];
  const fmtVal = (v: number) => (target === "revenue" ? formatTRY(v, true) : `${formatNumber(v, 0)} units`);
  const fmtExact = (v: number) => (target === "revenue" ? formatTRY(v) : `${formatNumber(v, 1)} units`);

  // Merge last 45 days of Test backtest + forward forecast into one seamless chart
  const combinedSeries = [
    ...data.backtest_test_window.slice(-45).map((r) => ({
      date: r.date,
      actual: r.actual,
      backtest_pred: r.predicted,
      forecast: null as number | null,
      band: [r.lower_80, r.upper_80] as [number, number],
    })),
    ...data.future_forecast.map((r) => ({
      date: r.date,
      actual: null as number | null,
      backtest_pred: null as number | null,
      forecast: r.forecast,
      band: [r.lower_80, r.upper_80] as [number, number],
    })),
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Commercial Intelligence"
        title="Demand Forecasting"
        description={`Out-of-sample chronological evaluation and ${horizon}-day projection for ${data.meta.scope}.`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Forecast category scope"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="h-9 rounded-xl border border-hairline-strong bg-surface-subtle px-3 text-[12.5px] text-ink"
            >
              <option value="">All Categories (Storewide)</option>
              {data.categories_lookup.map((c) => (
                <option key={c.category_id} value={c.category_id}>
                  {c.category_name}
                </option>
              ))}
            </select>

            <div className="inline-flex rounded-xl border border-hairline bg-surface-subtle p-0.5 text-[12px]">
              {(["units", "revenue"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTarget(t)}
                  className={cn(
                    "rounded-lg px-2.5 py-1 capitalize font-medium",
                    target === t ? "bg-titanium text-ink shadow-sm" : "text-ink-secondary hover:text-ink"
                  )}
                >
                  {t}
                </button>
              ))}
            </div>

            <div className="inline-flex rounded-xl border border-hairline bg-surface-subtle p-0.5 text-[12px]">
              {[14, 30, 60].map((h) => (
                <button
                  key={h}
                  type="button"
                  onClick={() => setHorizon(h)}
                  className={cn(
                    "rounded-lg px-2.5 py-1 font-medium",
                    horizon === h ? "bg-titanium text-ink shadow-sm" : "text-ink-secondary hover:text-ink"
                  )}
                >
                  +{h}d
                </button>
              ))}
            </div>
          </div>
        }
      />

      {/* Explicit Academic / Synthetic Limitations Disclosure */}
      <div className="flex items-start gap-3 rounded-2xl border border-semantic-warning/30 bg-semantic-warning-bg px-4 py-3 text-[12.5px] text-ink">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-semantic-warning" />
        <p className="leading-relaxed">
          <strong className="font-semibold">Synthetic Data Modeling Disclosure:</strong>{" "}
          {data.meta.limitations_disclaimer}
        </p>
      </div>

      {/* KPIs */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Selected Model"
          value={best.model_name.split(" (")[0]}
          sublabel={best.family}
          tooltip={data.meta.selection_criterion}
          icon={<Award className="h-4 w-4" />}
          accent
        />
        <KpiCard
          label="Out-of-Sample WAPE"
          value={formatPct(best.test_wape_pct, 2)}
          sublabel={
            data.meta.wape_improvement_vs_seasonal_naive_pts >= 0
              ? `${data.meta.wape_improvement_vs_seasonal_naive_pts.toFixed(2)} pts better than 7d Seasonal Naive`
              : `${Math.abs(data.meta.wape_improvement_vs_seasonal_naive_pts).toFixed(2)} pts vs 7d Seasonal Naive`
          }
          tooltip="Weighted Absolute Percentage Error on the untouched Sep–Nov 2026 test set. Preferred over MAPE because it stays well-defined even when daily category volumes are small."
          icon={<TrendingUp className="h-4 w-4" />}
        />
        <KpiCard
          label="Test MAE / RMSE"
          value={target === "revenue" ? formatTRY(best.test_mae, true) : `${best.test_mae.toFixed(1)} u`}
          sublabel={`RMSE: ${target === "revenue" ? formatTRY(best.test_rmse, true) : `${best.test_rmse.toFixed(1)} units`}`}
        />
        <KpiCard
          label={`Next ${horizon}-Day Projection`}
          value={fmtVal(data.forecast_totals.projected_total)}
          sublabel={`Daily avg ${fmtVal(data.forecast_totals.projected_daily_avg)}`}
          icon={<CalendarRange className="h-4 w-4" />}
        />
      </section>

      {/* Main Backtest + Forward Forecast Chart with 80% Empirical Uncertainty Band */}
      <ChartCard
        title="Out-of-Sample Test Backtest & Forward Projection (with 80% Uncertainty Band)"
        subtitle={`${data.meta.scope} · Last 45 days of untouched Test window (Actual vs Model) followed by ${horizon}-day projection starting 2026-12-01`}
        action={
          <div className="flex flex-wrap items-center gap-4 text-[12px] text-ink-secondary">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-glacier" />
              Actual (Test)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-brand" />
              Model Backtest / Forecast
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-4 rounded-sm border border-brand/60 bg-brand/30" />
              80% Interval
            </span>
          </div>
        }
      >
        <div className="h-[330px] w-full pt-2">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={combinedSeries} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 4" vertical={false} />
              <XAxis dataKey="date" tick={{ fill: "var(--chart-tick)", fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={22} />
              <YAxis tickFormatter={(v) => (target === "revenue" ? formatTRY(Number(v), true) : formatNumber(Number(v)))} tick={{ fill: "var(--chart-tick)", fontSize: 11 }} axisLine={false} tickLine={false} width={66} />
              <Tooltip
                contentStyle={chartTooltipStyle}
                formatter={(val: unknown, name: string) => {
                  if (Array.isArray(val)) {
                    return [`${fmtExact(Number(val[0]))} – ${fmtExact(Number(val[1]))}`, "80% Prediction Interval"];
                  }
                  if (val === null || val === undefined) return ["—", name];
                  return [
                    fmtExact(Number(val)),
                    name === "actual" ? "Actual" : name === "backtest_pred" ? "Backtest Prediction" : "Forward Forecast",
                  ];
                }}
              />
              <Area type="monotone" dataKey="band" stroke="none" fill="var(--chart-primary)" fillOpacity={0.16} />
              <Line type="monotone" dataKey="actual" stroke="var(--chart-secondary)" strokeWidth={2} dot={false} connectNulls={false} />
              <Line type="monotone" dataKey="backtest_pred" stroke="var(--chart-primary)" strokeWidth={1.8} strokeDasharray="4 3" dot={false} connectNulls={false} />
              <Line type="monotone" dataKey="forecast" stroke="var(--chart-primary)" strokeWidth={2.4} dot={false} connectNulls={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>

      {/* Chronological Split + Out-of-Sample Benchmark Table */}
      <Card className="p-5 sm:p-6">
        <SectionHeader
          title="Chronological Out-of-Sample Model Comparison"
          subtitle={`Train: ${data.meta.splits.train.start}–${data.meta.splits.train.end} (${data.meta.splits.train.days}d) · Validation: ${data.meta.splits.validation.start}–${data.meta.splits.validation.end} (${data.meta.splits.validation.days}d) · Test: ${data.meta.splits.test.start}–${data.meta.splits.test.end} (${data.meta.splits.test.days}d)`}
        />

        <div className="overflow-x-auto rounded-2xl border border-hairline">
          <table className="w-full text-left text-[13px]">
            <thead>
              <tr className="border-b border-hairline bg-surface-subtle text-[11px] uppercase tracking-wider text-ink-tertiary">
                <th className="px-4 py-3">Model</th>
                <th className="px-4 py-3">Family</th>
                <th className="px-4 py-3 text-right">Val WAPE</th>
                <th className="px-4 py-3 text-right">Test WAPE</th>
                <th className="px-4 py-3 text-right">Test MAE</th>
                <th className="px-4 py-3 text-right">Test RMSE</th>
                <th className="px-4 py-3 text-right">Bias</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline">
              {data.leaderboard.map((row, idx) => (
                <tr key={row.model_id} className={cn("hover:bg-surface-subtle/70", idx === 0 && "bg-brand-mist/25")}>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-ink">{row.model_name}</span>
                      {idx === 0 && <Badge tone="brand">Selected</Badge>}
                    </div>
                    <p className="mt-0.5 text-[11.5px] text-ink-tertiary">{row.description}</p>
                  </td>
                  <td className="px-4 py-3 text-ink-secondary">{row.family}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{formatPct(row.val_wape_pct, 2)}</td>
                  <td className="px-4 py-3 text-right tabular-nums font-semibold text-ink">{formatPct(row.test_wape_pct, 2)}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{target === "revenue" ? formatTRY(row.test_mae) : row.test_mae.toFixed(2)}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{target === "revenue" ? formatTRY(row.test_rmse) : row.test_rmse.toFixed(2)}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-ink-secondary">{row.test_bias > 0 ? `+${row.test_bias.toFixed(1)}` : row.test_bias.toFixed(1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
