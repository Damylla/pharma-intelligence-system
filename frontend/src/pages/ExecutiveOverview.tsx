import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Download,
  Layers,
  Plus,
  Receipt,
  ShieldAlert,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import {
  formatCurrency,
  formatDateLocalized,
  formatNum,
  formatPercent,
  translateCategory,
  translateStatus,
} from "@/i18n/formatters";
import { Language, translations } from "@/i18n/translations";
import { api } from "@/lib/api";
import { cn, exportToCsv } from "@/lib/utils";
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
import { ChartCard, chartTooltipStyle } from "@/components/ui/overlays";
import { ColumnDef, DataTable } from "@/components/ui/DataTable";

interface OverviewInsight {
  id: string;
  severity: "positive" | "warning" | "danger" | "info";
  tag: string;
  title: string;
  detail: string;
  action_label: string;
  action_route: string;
  metrics?: Record<string, string | number>;
}

interface OverviewResponse {
  meta: {
    start_date: string;
    end_date: string;
    previous_start_date: string;
    previous_end_date: string;
    reference_date: string;
    granularity: string;
    near_expiry_days: number;
    currency: string;
  };
  kpis: {
    total_revenue: number;
    revenue_delta_pct: number | null;
    total_cogs: number;
    total_gross_profit: number;
    gross_profit_delta_pct: number | null;
    gross_margin_pct: number;
    gross_margin_delta_pts: number | null;
    transaction_count: number;
    transaction_delta_pct: number | null;
    units_sold: number;
    avg_basket_value: number;
    avg_basket_delta_pct: number | null;
  };
  trend: {
    period: string;
    transaction_count: number;
    units_sold: number;
    revenue: number;
    cogs: number;
    gross_profit: number;
    gross_margin_pct: number;
  }[];
  inventory_health: {
    total_inventory_value: number;
    expired_value: number;
    expired_units: number;
    expired_batches: number;
    near_expiry_value: number;
    near_expiry_units: number;
    near_expiry_batches: number;
    low_stock_count: number;
    out_of_stock_count: number;
    inactive_count: number;
    healthy_stock_count: number;
    total_products: number;
  };
  categories: {
    category_id: number;
    category_name: string;
    transactions: number;
    units_sold: number;
    revenue: number;
    cogs: number;
    gross_profit: number;
    gross_margin_pct: number;
    revenue_share_pct: number;
    sku_count: number;
    inventory_value: number;
    expired_value: number;
  }[];
  low_stock_alerts: {
    product_id: number;
    product_name: string;
    barcode: string;
    category_name: string;
    available_stock: number;
    minimum_stock: number;
    deficit: number;
    period_units_sold: number;
    status: string;
  }[];
  top_products: {
    product_id: number;
    product_name: string;
    category_name: string;
    units_sold: number;
    revenue: number;
    gross_profit: number;
    gross_margin_pct: number;
  }[];
  insights: OverviewInsight[];
}

type TableTab = "categories" | "alerts" | "top_products";

function localizeInsight(
  ins: OverviewInsight,
  lang: Language,
  t: (typeof translations)[Language]
): { tag: string; title: string; detail: string } {
  const tagMap = t.overview.insightTags as Record<string, string>;
  const tag = tagMap[ins.id] ?? ins.tag;
  const m = ins.metrics;
  if (!m) {
    return { tag, title: ins.title, detail: ins.detail };
  }

  if (ins.id === "revenue-driver") {
    const cat = translateCategory(String(m.category_name ?? ""), lang);
    const rev = formatCurrency(Number(m.revenue ?? 0), lang, true);
    const share = formatPercent(Number(m.share_pct ?? 0), lang, 1);
    const margin = formatPercent(Number(m.margin_pct ?? 0), lang, 1);
    return lang === "tr"
      ? {
          tag,
          title: `${cat} ciroda lider`,
          detail: `${rev} ciro (${share} pay) ve ${margin} brüt marj üretti.`,
        }
      : {
          tag,
          title: `${cat} leads sales`,
          detail: `${rev} revenue (${share} share) at ${margin} gross margin.`,
        };
  }

  if (ins.id === "margin-leader") {
    const cat = translateCategory(String(m.category_name ?? ""), lang);
    const margin = formatPercent(Number(m.margin_pct ?? 0), lang, 1);
    const profit = formatCurrency(Number(m.gross_profit ?? 0), lang, true);
    return lang === "tr"
      ? {
          tag,
          title: `${cat} en yüksek kâr marjında`,
          detail: `${margin} brüt marj ile ${profit} brüt kâr sağladı.`,
        }
      : {
          tag,
          title: `${cat} delivers top margin`,
          detail: `${margin} gross margin with ${profit} in gross profit.`,
        };
  }

  if (ins.id === "expiry-exposure") {
    const total = formatCurrency(Number(m.total_exposure ?? 0), lang, true);
    const expB = formatNum(Number(m.expired_batches ?? 0), lang);
    const expV = formatCurrency(Number(m.expired_value ?? 0), lang, true);
    const nearB = formatNum(Number(m.near_expiry_batches ?? 0), lang);
    const nearV = formatCurrency(Number(m.near_expiry_value ?? 0), lang, true);
    const days = Number(m.near_days ?? 30);
    return lang === "tr"
      ? {
          tag,
          title: `${total} stok SKT riski altında`,
          detail: `${expB} süresi dolmuş (${expV}) ve ≤${days} günde dolacak ${nearB} parti (${nearV}).`,
        }
      : {
          tag,
          title: `${total} stock at expiry risk`,
          detail: `${expB} expired (${expV}) and ${nearB} expiring ≤${days}d (${nearV}).`,
        };
  }

  if (ins.id === "replenishment-priority") {
    const total = formatNum(Number(m.total_alerts ?? 0), lang);
    const oos = formatNum(Number(m.out_of_stock ?? 0), lang);
    const low = formatNum(Number(m.low_stock ?? 0), lang);
    return lang === "tr"
      ? {
          tag,
          title: `${total} aktif ürün sipariş bekliyor`,
          detail: `${oos} ürün tükendi, ${low} ürün minimum stok seviyesinin altında.`,
        }
      : {
          tag,
          title: `${total} active products need restock`,
          detail: `${oos} out of stock and ${low} below minimum level.`,
        };
  }

  return { tag, title: ins.title, detail: ins.detail };
}

export default function ExecutiveOverview() {
  const { language, t, startDate, endDate, referenceDate } = useApp();
  const navigate = useNavigate();
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<TableTab>("categories");

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<OverviewResponse>("/overview", {
        start_date: startDate,
        end_date: endDate,
        reference_date: referenceDate,
        near_expiry_days: 30,
      });
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.loadErrorTitle);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [startDate, endDate, referenceDate]);

  if (loading && !data) {
    return (
      <div>
        <PageHeader title={t.overview.title} description={t.overview.subtitle} />
        <PageSkeleton />
      </div>
    );
  }

  if (error || !data) {
    return <ErrorState message={error ?? t.common.loadErrorTitle} onRetry={load} />;
  }

  const { kpis, inventory_health: inv, meta } = data;
  const expiryExposure = inv.expired_value + inv.near_expiry_value;
  const totalAlertSkus = inv.low_stock_count + inv.out_of_stock_count;

  const categoryCols: ColumnDef<OverviewResponse["categories"][number]>[] = [
    {
      key: "category_name",
      header: t.common.category,
      sortable: true,
      sortValue: (r) => translateCategory(r.category_name, language),
      render: (r) => (
        <div>
          <p className="font-medium text-ink">{translateCategory(r.category_name, language)}</p>
          <p className="text-[11.5px] text-ink-tertiary">
            {formatNum(r.sku_count, language)} {t.common.skus}
          </p>
        </div>
      ),
    },
    {
      key: "transactions",
      header: t.overview.cols.sales,
      align: "right",
      sortable: true,
      render: (r) => formatNum(r.transactions, language),
    },
    {
      key: "units_sold",
      header: t.overview.cols.units,
      align: "right",
      sortable: true,
      render: (r) => formatNum(r.units_sold, language),
    },
    {
      key: "revenue",
      header: t.common.revenue,
      align: "right",
      sortable: true,
      render: (r) => <span className="font-medium">{formatCurrency(r.revenue, language)}</span>,
    },
    {
      key: "gross_profit",
      header: t.common.grossProfit,
      align: "right",
      sortable: true,
      render: (r) => formatCurrency(r.gross_profit, language),
    },
    {
      key: "gross_margin_pct",
      header: t.common.margin,
      align: "right",
      sortable: true,
      render: (r) => (
        <Badge
          tone={r.gross_margin_pct >= 35 ? "positive" : r.gross_margin_pct >= 22 ? "brand" : "warning"}
        >
          {formatPercent(r.gross_margin_pct, language, 1)}
        </Badge>
      ),
    },
    {
      key: "inventory_value",
      header: t.overview.cols.stockValue,
      align: "right",
      sortable: true,
      render: (r) => formatCurrency(r.inventory_value, language),
    },
    {
      key: "expired_value",
      header: t.overview.cols.expired,
      align: "right",
      sortable: true,
      render: (r) =>
        r.expired_value > 0 ? (
          <span className="text-semantic-danger font-medium">
            {formatCurrency(r.expired_value, language)}
          </span>
        ) : (
          <span className="text-ink-tertiary">{formatCurrency(0, language)}</span>
        ),
    },
  ];

  const alertCols: ColumnDef<OverviewResponse["low_stock_alerts"][number]>[] = [
    {
      key: "product_name",
      header: t.common.product,
      sortable: true,
      render: (r) => (
        <div>
          <p className="font-medium text-ink">{r.product_name}</p>
          <p className="text-[11.5px] text-ink-tertiary font-mono">{r.barcode}</p>
        </div>
      ),
    },
    {
      key: "category_name",
      header: t.common.category,
      sortable: true,
      sortValue: (r) => translateCategory(r.category_name, language),
      render: (r) => translateCategory(r.category_name, language),
    },
    {
      key: "available_stock",
      header: t.overview.cols.eligibleStock,
      align: "right",
      sortable: true,
      render: (r) => (
        <span className={r.available_stock === 0 ? "text-semantic-danger font-semibold" : "font-medium"}>
          {formatNum(r.available_stock, language)}
        </span>
      ),
    },
    {
      key: "minimum_stock",
      header: t.overview.cols.minStock,
      align: "right",
      sortable: true,
      render: (r) => formatNum(r.minimum_stock, language),
    },
    {
      key: "deficit",
      header: t.overview.cols.shortfall,
      align: "right",
      sortable: true,
      render: (r) => (
        <span className="text-semantic-warning font-medium">-{formatNum(r.deficit, language)}</span>
      ),
    },
    {
      key: "period_units_sold",
      header: t.overview.cols.demand,
      align: "right",
      sortable: true,
      render: (r) => `${formatNum(r.period_units_sold, language)} ${t.common.units}`,
    },
    {
      key: "status",
      header: t.common.status,
      align: "center",
      sortable: true,
      render: (r) => (
        <Badge tone={r.status === "Out of Stock" ? "danger" : "warning"}>
          {translateStatus(r.status, language)}
        </Badge>
      ),
    },
  ];

  const topProdCols: ColumnDef<OverviewResponse["top_products"][number]>[] = [
    {
      key: "product_name",
      header: t.common.product,
      sortable: true,
      render: (r) => <span className="font-medium text-ink">{r.product_name}</span>,
    },
    {
      key: "category_name",
      header: t.common.category,
      sortable: true,
      sortValue: (r) => translateCategory(r.category_name, language),
      render: (r) => translateCategory(r.category_name, language),
    },
    {
      key: "units_sold",
      header: t.overview.cols.units,
      align: "right",
      sortable: true,
      render: (r) => formatNum(r.units_sold, language),
    },
    {
      key: "revenue",
      header: t.common.revenue,
      align: "right",
      sortable: true,
      render: (r) => formatCurrency(r.revenue, language),
    },
    {
      key: "gross_profit",
      header: t.common.grossProfit,
      align: "right",
      sortable: true,
      render: (r) => (
        <span className="font-medium text-semantic-positive">
          {formatCurrency(r.gross_profit, language)}
        </span>
      ),
    },
    {
      key: "gross_margin_pct",
      header: t.common.margin,
      align: "right",
      sortable: true,
      render: (r) => <Badge tone="brand">{formatPercent(r.gross_margin_pct, language, 1)}</Badge>,
    },
  ];

  const healthyPct = inv.total_products > 0 ? (inv.healthy_stock_count / inv.total_products) * 100 : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.overview.title}
        description={t.overview.subtitle}
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => exportToCsv(`executive-categories-${meta.end_date}.csv`, data.categories)}
            >
              <Download className="h-3.5 w-3.5" />
              {t.common.exportSummary}
            </Button>
            <Button variant="primary" size="sm" onClick={() => navigate("/transactions")}>
              <Plus className="h-3.5 w-3.5" />
              {t.overview.newTransaction}
            </Button>
          </>
        }
      />

      {/* Row 1: 4 Concise, Spacious KPI Cards */}
      <section aria-label={t.overview.title} className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label={t.overview.kpiRevenue}
          value={formatCurrency(kpis.total_revenue, language, true)}
          deltaPct={kpis.revenue_delta_pct}
          sublabel={t.common.vsPrior}
          tooltip={t.overview.kpiRevenueTip}
          icon={<TrendingUp className="h-4 w-4" />}
          accent
        />
        <KpiCard
          label={t.overview.kpiProfit}
          value={formatCurrency(kpis.total_gross_profit, language, true)}
          deltaPct={kpis.gross_profit_delta_pct}
          sublabel={`${t.overview.kpiProfitSub}: ${formatPercent(kpis.gross_margin_pct, language, 1)}`}
          tooltip={t.overview.kpiProfitTip}
          icon={<Wallet className="h-4 w-4" />}
        />
        <KpiCard
          label={t.overview.kpiTx}
          value={formatNum(kpis.transaction_count, language)}
          deltaPct={kpis.transaction_delta_pct}
          sublabel={`${t.overview.kpiAvgBasket} ${formatCurrency(kpis.avg_basket_value, language)}`}
          tooltip={t.overview.kpiTxTip}
          icon={<Receipt className="h-4 w-4" />}
        />
        <KpiCard
          label={t.overview.kpiRisk}
          value={formatCurrency(expiryExposure, language, true)}
          sublabel={t.overview.kpiRiskSub(inv.expired_batches, inv.near_expiry_batches, totalAlertSkus)}
          tooltip={t.overview.kpiRiskTip}
          icon={<ShieldAlert className="h-4 w-4" />}
        />
      </section>

      {/* Row 2: Hero 8-Col Area Chart + 4-Col Business Insights Panel */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-stretch">
        <ChartCard
          className="lg:col-span-8 flex flex-col"
          title={t.overview.chartTitle}
          subtitle={meta.granularity === "month" ? t.overview.chartSubMonth : t.overview.chartSubDay}
          tooltip={t.overview.chartTip}
          action={
            <div className="flex items-center gap-4 text-[12px] text-ink-secondary">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-glacier" />
                {t.common.revenue}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-brand" />
                {t.common.grossProfit}
              </span>
            </div>
          }
        >
          <div className="flex-1 min-h-[340px] w-full pt-2">
            <ResponsiveContainer width="100%" height="100%" minHeight={340}>
              <AreaChart data={data.trend} margin={{ top: 10, right: 10, left: 0, bottom: 4 }}>
                <defs>
                  <linearGradient id="revGlacierGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--chart-secondary)" stopOpacity={0.34} />
                    <stop offset="100%" stopColor="var(--chart-secondary)" stopOpacity={0.01} />
                  </linearGradient>
                  <linearGradient id="profitPeriwinkleGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--chart-primary)" stopOpacity={0.36} />
                    <stop offset="100%" stopColor="var(--chart-primary)" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 4" vertical={false} />
                <XAxis
                  dataKey="period"
                  tick={{ fill: "var(--chart-tick)", fontSize: 11.5 }}
                  axisLine={false}
                  tickLine={false}
                  minTickGap={28}
                />
                <YAxis
                  tickFormatter={(v) => formatCurrency(Number(v), language, true)}
                  tick={{ fill: "var(--chart-tick)", fontSize: 11.5 }}
                  axisLine={false}
                  tickLine={false}
                  width={72}
                />
                <Tooltip
                  contentStyle={chartTooltipStyle}
                  cursor={{ stroke: "var(--border-strong)", strokeDasharray: "4 4" }}
                  formatter={(value: number, name: string) => [
                    formatCurrency(value, language),
                    name === "revenue" ? t.common.revenue : t.common.grossProfit,
                  ]}
                  labelStyle={{ fontWeight: 600, marginBottom: 6, color: "var(--text-primary)" }}
                />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  stroke="var(--chart-secondary)"
                  strokeWidth={2}
                  fill="url(#revGlacierGrad)"
                  activeDot={{ r: 4.5, strokeWidth: 2, stroke: "var(--bg-surface)" }}
                />
                <Area
                  type="monotone"
                  dataKey="gross_profit"
                  stroke="var(--chart-primary)"
                  strokeWidth={2}
                  fill="url(#profitPeriwinkleGrad)"
                  activeDot={{ r: 4.5, strokeWidth: 2, stroke: "var(--bg-surface)" }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 border-t border-hairline pt-4 sm:grid-cols-4 text-[12px]">
            <div>
              <p className="text-ink-tertiary">{t.common.cogs}</p>
              <p className="mt-0.5 font-semibold text-ink tabular-nums">
                {formatCurrency(kpis.total_cogs, language, true)}
              </p>
            </div>
            <div>
              <p className="text-ink-tertiary">{t.overview.kpiProfitSub}</p>
              <p className="mt-0.5 font-semibold text-semantic-positive tabular-nums">
                {formatPercent(kpis.gross_margin_pct, language, 2)}
              </p>
            </div>
            <div>
              <p className="text-ink-tertiary">{t.sales.kpiUnits}</p>
              <p className="mt-0.5 font-semibold text-ink tabular-nums">
                {formatNum(kpis.units_sold, language)}
              </p>
            </div>
            <div>
              <p className="text-ink-tertiary">{t.overview.kpiAvgBasket}</p>
              <p className="mt-0.5 font-semibold text-ink tabular-nums">
                {formatCurrency(kpis.avg_basket_value, language)}
              </p>
            </div>
          </div>
        </ChartCard>

        {/* Signature Business Insights Panel (Clean, Owner-Friendly, 100% DB-Backed) */}
        <Card className="bi-insights-surface lg:col-span-4 flex flex-col justify-between p-5 sm:p-6">
          <div>
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-1.5">
                  <h2 className="text-[15.5px] font-semibold tracking-[-0.016em] text-ink">
                    {t.overview.insightsTitle}
                  </h2>
                  <InfoTooltip label={t.overview.insightsTitle} content={t.overview.insightsTip} />
                </div>
                <p className="mt-0.5 text-[12px] text-ink-secondary">{t.overview.insightsSub}</p>
              </div>
            </div>

            <div className="mt-4 space-y-2.5">
              {data.insights.map((ins) => {
                const loc = localizeInsight(ins, language, t);
                return (
                  <button
                    key={ins.id}
                    type="button"
                    onClick={() => navigate(ins.action_route)}
                    className="group w-full rounded-xl border border-hairline bg-surface/65 p-3.5 text-left transition-all duration-150 hover:border-brand/35 hover:bg-surface-elevated"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Badge
                        tone={
                          ins.severity === "danger"
                            ? "danger"
                            : ins.severity === "warning"
                              ? "warning"
                              : ins.severity === "positive"
                                ? "positive"
                                : "info"
                        }
                      >
                        {loc.tag}
                      </Badge>
                      <ArrowUpRight className="h-3.5 w-3.5 text-ink-tertiary transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-brand" />
                    </div>
                    <p className="mt-2 text-[13px] font-medium text-ink leading-snug">{loc.title}</p>
                    <p className="mt-1 text-[12px] text-ink-secondary leading-relaxed">{loc.detail}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <Button
            variant="primary"
            className="mt-4 w-full justify-between px-4"
            onClick={() => navigate("/risk")}
          >
            <span>{t.overview.insightsCta}</span>
            <ArrowRight className="h-4 w-4" />
          </Button>
        </Card>
      </section>

      {/* Row 3: Inventory Health Bar */}
      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-mist text-brand">
              <Layers className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-[14.5px] font-semibold text-ink">{t.overview.healthTitle}</h2>
              <p className="text-[12px] text-ink-secondary">
                {t.overview.healthSub(
                  formatCurrency(inv.total_inventory_value, language),
                  formatNum(inv.total_products, language),
                  formatDateLocalized(meta.reference_date, language)
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-[12.5px]">
            <div>
              <span className="text-ink-tertiary">{t.overview.healthy}</span>
              <p className="font-semibold text-semantic-positive tabular-nums">
                {formatNum(inv.healthy_stock_count, language)}{" "}
                <span className="font-normal text-ink-tertiary">
                  ({formatPercent(healthyPct, language, 1)})
                </span>
              </p>
            </div>
            <div>
              <span className="text-ink-tertiary">{t.overview.lowStock}</span>
              <p className="font-semibold text-semantic-warning tabular-nums">
                {formatNum(inv.low_stock_count, language)}
              </p>
            </div>
            <div>
              <span className="text-ink-tertiary">{t.overview.outOfStock}</span>
              <p className="font-semibold text-semantic-danger tabular-nums">
                {formatNum(inv.out_of_stock_count, language)}
              </p>
            </div>
            <div>
              <span className="text-ink-tertiary">{t.overview.inactive}</span>
              <p className="font-semibold text-ink-secondary tabular-nums">
                {formatNum(inv.inactive_count, language)}
              </p>
            </div>
          </div>
        </div>

        <div className="mt-4 flex h-2 w-full overflow-hidden rounded-full bg-surface-subtle">
          <div
            style={{ width: `${(inv.healthy_stock_count / Math.max(1, inv.total_products)) * 100}%` }}
            className="bg-brand transition-all"
            title={`${t.overview.healthy}: ${formatNum(inv.healthy_stock_count, language)}`}
          />
          <div
            style={{ width: `${(inv.low_stock_count / Math.max(1, inv.total_products)) * 100}%` }}
            className="bg-semantic-warning transition-all"
            title={`${t.overview.lowStock}: ${formatNum(inv.low_stock_count, language)}`}
          />
          <div
            style={{ width: `${(inv.out_of_stock_count / Math.max(1, inv.total_products)) * 100}%` }}
            className="bg-semantic-danger transition-all"
            title={`${t.overview.outOfStock}: ${formatNum(inv.out_of_stock_count, language)}`}
          />
          <div
            style={{ width: `${(inv.inactive_count / Math.max(1, inv.total_products)) * 100}%` }}
            className="bg-ink-tertiary/40 transition-all"
            title={`${t.overview.inactive}: ${formatNum(inv.inactive_count, language)}`}
          />
        </div>
      </Card>

      {/* Row 4: Interactive Data Table */}
      <Card className="p-5 sm:p-6">
        <SectionHeader
          title={
            activeTab === "categories"
              ? t.overview.tableTitles.categories
              : activeTab === "alerts"
                ? t.overview.tableTitles.alerts
                : t.overview.tableTitles.topProducts
          }
          subtitle={
            activeTab === "categories"
              ? t.overview.tableSubs.categories
              : activeTab === "alerts"
                ? t.overview.tableSubs.alerts
                : t.overview.tableSubs.topProducts
          }
          action={
            <div className="inline-flex items-center rounded-xl border border-hairline bg-surface-subtle p-0.5 text-[12px]">
              {(
                [
                  { id: "categories", label: `${t.overview.tabs.categories} (${data.categories.length})` },
                  { id: "alerts", label: `${t.overview.tabs.alerts} (${data.low_stock_alerts.length})` },
                  { id: "top_products", label: t.overview.tabs.topProducts },
                ] as { id: TableTab; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    "rounded-lg px-3 py-1 font-medium transition-all",
                    activeTab === tab.id
                      ? "bg-titanium text-ink shadow-sm"
                      : "text-ink-secondary hover:text-ink"
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          }
        />

        {activeTab === "categories" && (
          <DataTable
            data={data.categories}
            columns={categoryCols}
            searchFilter={(r, q) =>
              r.category_name.toLowerCase().includes(q) ||
              translateCategory(r.category_name, language).toLowerCase().includes(q)
            }
            exportFilename={`category-performance-${meta.end_date}.csv`}
            pageSize={15}
          />
        )}

        {activeTab === "alerts" &&
          (data.low_stock_alerts.length > 0 ? (
            <DataTable
              data={data.low_stock_alerts}
              columns={alertCols}
              searchFilter={(r, q) =>
                r.product_name.toLowerCase().includes(q) ||
                r.barcode.toLowerCase().includes(q) ||
                translateCategory(r.category_name, language).toLowerCase().includes(q)
              }
              exportFilename={`low-stock-alerts-${meta.reference_date}.csv`}
              pageSize={10}
            />
          ) : (
            <div className="flex items-center gap-3 rounded-xl border border-hairline bg-surface-subtle p-6 text-[13.5px] text-ink-secondary">
              <AlertTriangle className="h-4 w-4 text-semantic-positive" />
              {t.overview.allHealthyMsg}
            </div>
          ))}

        {activeTab === "top_products" && (
          <DataTable
            data={data.top_products}
            columns={topProdCols}
            searchFilter={(r, q) =>
              r.product_name.toLowerCase().includes(q) ||
              translateCategory(r.category_name, language).toLowerCase().includes(q)
            }
            exportFilename={`top-profit-products-${meta.end_date}.csv`}
            pageSize={10}
          />
        )}
      </Card>
    </div>
  );
}
