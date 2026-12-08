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
import { useApp } from "@/context/AppContext";
import {
  formatCurrency,
  formatDateLocalized,
  formatNum,
  formatPercent,
  translateCategory,
  translateModel,
} from "@/i18n/formatters";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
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
    test_interval_80_coverage_pct?: number;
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
  const { language, t } = useApp();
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
      setError(e instanceof Error ? e.message : t.common.loadErrorTitle);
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
        <PageHeader title={t.forecasting.title} description={t.forecasting.subtitle} />
        <PageSkeleton />
      </div>
    );
  }

  if (error || !data) {
    return <ErrorState message={error ?? t.common.loadErrorTitle} onRetry={load} />;
  }

  const best = data.leaderboard[0];
  const bestLoc = translateModel(
    best.model_id,
    best.model_name,
    best.family,
    best.description,
    language
  );
  const scopeLabel =
    data.meta.category_id === null
      ? t.forecasting.allScope
      : translateCategory(data.meta.scope, language);

  const fmtVal = (v: number) =>
    target === "revenue"
      ? formatCurrency(v, language, true)
      : `${formatNum(v, language, 0)} ${t.common.units}`;
  const fmtExact = (v: number) =>
    target === "revenue"
      ? formatCurrency(v, language)
      : `${formatNum(v, language, 1)} ${t.common.units}`;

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

  const daySuffix = language === "tr" ? "g" : "d";
  const splits = data.meta.splits;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.forecasting.title}
        description={t.forecasting.subtitle}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label={t.common.category}
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="h-9 rounded-xl border border-hairline-strong bg-surface-subtle px-3 text-[12.5px] text-ink"
            >
              <option value="">{t.forecasting.allScope}</option>
              {data.categories_lookup.map((c) => (
                <option key={c.category_id} value={c.category_id}>
                  {translateCategory(c.category_name, language)}
                </option>
              ))}
            </select>

            <div className="inline-flex rounded-xl border border-hairline bg-surface-subtle p-0.5 text-[12px]">
              {(
                [
                  { id: "units", label: t.forecasting.targetUnits },
                  { id: "revenue", label: t.forecasting.targetRevenue },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTarget(opt.id)}
                  className={cn(
                    "rounded-lg px-2.5 py-1 font-medium transition-all",
                    target === opt.id ? "bg-titanium text-ink shadow-sm" : "text-ink-secondary hover:text-ink"
                  )}
                >
                  {opt.label}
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
                    "rounded-lg px-2.5 py-1 font-medium transition-all",
                    horizon === h ? "bg-titanium text-ink shadow-sm" : "text-ink-secondary hover:text-ink"
                  )}
                >
                  +{h}
                  {daySuffix}
                </button>
              ))}
            </div>
          </div>
        }
      />

      {/* Essential Synthetic-Data Honesty Disclaimer (Compact) */}
      <div className="flex items-start gap-2.5 rounded-2xl border border-semantic-warning/25 bg-semantic-warning-bg px-4 py-2.5 text-[12.5px] text-ink">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-semantic-warning" />
        <p className="leading-relaxed">
          <strong className="font-semibold">{t.forecasting.disclaimerTitle}:</strong>{" "}
          {t.forecasting.disclaimerBody}
        </p>
      </div>

      {/* KPIs */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label={t.forecasting.kpiModel}
          value={bestLoc.name.split(" (")[0]}
          sublabel={bestLoc.family}
          tooltip={t.forecasting.kpiModelTip}
          icon={<Award className="h-4 w-4" />}
          accent
        />
        <KpiCard
          label={t.forecasting.kpiWape}
          value={formatPercent(best.test_wape_pct, language, 2)}
          sublabel={
            data.meta.wape_improvement_vs_seasonal_naive_pts >= 0
              ? t.forecasting.betterThanBaseline(data.meta.wape_improvement_vs_seasonal_naive_pts)
              : t.forecasting.vsBaseline(Math.abs(data.meta.wape_improvement_vs_seasonal_naive_pts))
          }
          tooltip={t.forecasting.kpiWapeTip}
          icon={<TrendingUp className="h-4 w-4" />}
        />
        <KpiCard
          label={t.forecasting.kpiMae}
          value={
            target === "revenue"
              ? formatCurrency(best.test_mae, language, true)
              : `${formatNum(best.test_mae, language, 1)} ${t.common.units}`
          }
          sublabel={`RMSE: ${
            target === "revenue"
              ? formatCurrency(best.test_rmse, language, true)
              : `${formatNum(best.test_rmse, language, 1)} ${t.common.units}`
          }`}
        />
        <KpiCard
          label={t.forecasting.kpiProj(horizon)}
          value={fmtVal(data.forecast_totals.projected_total)}
          sublabel={`${t.forecasting.dailyAvg} ${fmtVal(data.forecast_totals.projected_daily_avg)}`}
          icon={<CalendarRange className="h-4 w-4" />}
        />
      </section>

      {/* Main Backtest + Forward Forecast Chart */}
      <ChartCard
        title={t.forecasting.chartTitle}
        subtitle={t.forecasting.chartSub(
          scopeLabel,
          horizon,
          data.meta.test_interval_80_coverage_pct
        )}
        action={
          <div className="flex flex-wrap items-center gap-4 text-[12px] text-ink-secondary">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-glacier" />
              {t.forecasting.legendActual}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-brand" />
              {t.forecasting.legendForecast}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-4 rounded-sm border border-brand/60 bg-brand/30" />
              {t.forecasting.legendBand}
            </span>
          </div>
        }
      >
        <div className="h-[330px] w-full pt-2">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={combinedSeries} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 4" vertical={false} />
              <XAxis dataKey="date" tick={{ fill: "var(--chart-tick)", fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={22} />
              <YAxis
                tickFormatter={(v) =>
                  target === "revenue" ? formatCurrency(Number(v), language, true) : formatNum(Number(v), language)
                }
                tick={{ fill: "var(--chart-tick)", fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                width={70}
              />
              <Tooltip
                contentStyle={chartTooltipStyle}
                formatter={(val: unknown, name: string) => {
                  if (Array.isArray(val)) {
                    return [`${fmtExact(Number(val[0]))} – ${fmtExact(Number(val[1]))}`, t.forecasting.legendBand];
                  }
                  if (val === null || val === undefined) return ["—", name];
                  return [
                    fmtExact(Number(val)),
                    name === "actual" ? t.forecasting.legendActual : t.forecasting.legendForecast,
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

      {/* Model Comparison Leaderboard */}
      <Card className="p-5 sm:p-6">
        <SectionHeader
          title={t.forecasting.leaderboardTitle}
          subtitle={t.forecasting.leaderboardSub(
            `${formatDateLocalized(splits.train.start, language)} – ${formatDateLocalized(splits.train.end, language)}`,
            `${formatDateLocalized(splits.validation.start, language)} – ${formatDateLocalized(splits.validation.end, language)}`,
            `${formatDateLocalized(splits.test.start, language)} – ${formatDateLocalized(splits.test.end, language)}`
          )}
        />

        <div className="overflow-x-auto rounded-2xl border border-hairline">
          <table className="w-full text-left text-[13px]">
            <thead>
              <tr className="border-b border-hairline bg-surface-subtle text-[11px] uppercase tracking-wider text-ink-tertiary">
                <th className="px-4 py-3">{t.forecasting.cols.model}</th>
                <th className="px-4 py-3">{t.forecasting.cols.family}</th>
                <th className="px-4 py-3 text-right">{t.forecasting.cols.valWape}</th>
                <th className="px-4 py-3 text-right">{t.forecasting.cols.testWape}</th>
                <th className="px-4 py-3 text-right">{t.forecasting.cols.testMae}</th>
                <th className="px-4 py-3 text-right">{t.forecasting.cols.testRmse}</th>
                <th className="px-4 py-3 text-right">{t.forecasting.cols.bias}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline">
              {data.leaderboard.map((row, idx) => {
                const loc = translateModel(
                  row.model_id,
                  row.model_name,
                  row.family,
                  row.description,
                  language
                );
                return (
                  <tr key={row.model_id} className={cn("hover:bg-surface-subtle/70", idx === 0 && "bg-brand-mist/25")}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-ink">{loc.name}</span>
                        {idx === 0 && <Badge tone="brand">{t.forecasting.selectedBadge}</Badge>}
                      </div>
                      <p className="mt-0.5 text-[11.5px] text-ink-tertiary">{loc.desc}</p>
                    </td>
                    <td className="px-4 py-3 text-ink-secondary">{loc.family}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{formatPercent(row.val_wape_pct, language, 2)}</td>
                    <td className="px-4 py-3 text-right tabular-nums font-semibold text-ink">
                      {formatPercent(row.test_wape_pct, language, 2)}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {target === "revenue" ? formatCurrency(row.test_mae, language) : formatNum(row.test_mae, language, 2)}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {target === "revenue" ? formatCurrency(row.test_rmse, language) : formatNum(row.test_rmse, language, 2)}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-ink-secondary">
                      {row.test_bias > 0 ? `+${formatNum(row.test_bias, language, 1)}` : formatNum(row.test_bias, language, 1)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
