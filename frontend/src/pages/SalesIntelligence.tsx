import { useEffect, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { BarChart3, Layers, Receipt, ShoppingBag } from "lucide-react";
import { useApp } from "@/context/AppContext";
import {
  formatCurrency,
  formatDateLocalized,
  formatNum,
  formatPercent,
  translateCategory,
  translateDay,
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
import { ColumnDef, DataTable } from "@/components/ui/DataTable";

interface SalesResponse {
  meta: {
    start_date: string;
    end_date: string;
    reference_date: string;
    granularity: string;
    category_id: number | null;
  };
  kpis: {
    revenue: number;
    revenue_delta_pct: number | null;
    transactions: number;
    transactions_delta_pct: number | null;
    units_sold: number;
    units_delta_pct: number | null;
    avg_basket_value: number;
    avg_units_per_sale: number;
    active_skus_sold: number;
  };
  trend: { period: string; transactions: number; units_sold: number; revenue: number; gross_profit: number }[];
  weekday_pattern: { dow: number; day_name: string; avg_transactions: number; avg_units: number; avg_revenue: number }[];
  monthly_seasonality: { month_num: number; month_name: string; transactions: number; units_sold: number; revenue: number }[];
  category_rankings: { category_id: number; category_name: string; transactions: number; units_sold: number; revenue: number; share_pct: number }[];
  product_rankings: {
    revenue_rank: number;
    product_id: number;
    product_name: string;
    barcode: string;
    category_name: string;
    transactions: number;
    units_sold: number;
    revenue: number;
    gross_profit: number;
    gross_margin_pct: number;
  }[];
  basket_distribution: { basket_size: number; transaction_count: number; share_pct: number; avg_basket_value: number }[];
  copurchase_pairs: { category_a: string; category_b: string; co_occurrences: number; support_pct: number }[];
  categories_lookup: { category_id: number; category_name: string }[];
}

export default function SalesIntelligence() {
  const { language, t, startDate, endDate, referenceDate } = useApp();
  const [categoryId, setCategoryId] = useState<string>("");
  const [granularity, setGranularity] = useState<"auto" | "day" | "week" | "month">("auto");
  const [rankTab, setRankTab] = useState<"products" | "categories" | "baskets">("products");
  const [data, setData] = useState<SalesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<SalesResponse>("/sales", {
        start_date: startDate,
        end_date: endDate,
        reference_date: referenceDate,
        category_id: categoryId ? Number(categoryId) : undefined,
        granularity,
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
  }, [startDate, endDate, referenceDate, categoryId, granularity]);

  if (loading && !data) {
    return (
      <div>
        <PageHeader title={t.sales.title} description={t.sales.subtitle} />
        <PageSkeleton />
      </div>
    );
  }

  if (error || !data) {
    return <ErrorState message={error ?? t.common.loadErrorTitle} onRetry={load} />;
  }

  const granLabel =
    data.meta.granularity === "day"
      ? t.sales.granularity.day
      : data.meta.granularity === "week"
        ? t.sales.granularity.week
        : t.sales.granularity.month;

  const localizedWeekdays = data.weekday_pattern.map((w) => ({
    ...w,
    label: translateDay(w.day_name, language),
  }));

  const productCols: ColumnDef<SalesResponse["product_rankings"][number]>[] = [
    {
      key: "revenue_rank",
      header: t.sales.cols.rank,
      align: "center",
      sortable: true,
      render: (r) => <span className="text-ink-tertiary font-mono">#{r.revenue_rank}</span>,
    },
    {
      key: "product_name",
      header: t.common.product,
      sortable: true,
      render: (r) => (
        <div>
          <p className="font-medium text-ink">{r.product_name}</p>
          <p className="text-[11px] text-ink-tertiary font-mono">{r.barcode}</p>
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
      key: "transactions",
      header: t.sales.cols.baskets,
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
      key: "gross_margin_pct",
      header: t.common.margin,
      align: "right",
      sortable: true,
      render: (r) => <Badge tone="brand">{formatPercent(r.gross_margin_pct, language, 1)}</Badge>,
    },
  ];

  const categoryCols: ColumnDef<SalesResponse["category_rankings"][number]>[] = [
    {
      key: "category_name",
      header: t.common.category,
      sortable: true,
      sortValue: (r) => translateCategory(r.category_name, language),
      render: (r) => <span className="font-medium text-ink">{translateCategory(r.category_name, language)}</span>,
    },
    {
      key: "transactions",
      header: t.sales.kpiTx,
      align: "right",
      sortable: true,
      render: (r) => formatNum(r.transactions, language),
    },
    {
      key: "units_sold",
      header: t.sales.kpiUnits,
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
      key: "share_pct",
      header: t.sales.cols.share,
      align: "right",
      sortable: true,
      render: (r) => <Badge tone="info">{formatPercent(r.share_pct, language, 1)}</Badge>,
    },
  ];

  const pairCols: ColumnDef<SalesResponse["copurchase_pairs"][number]>[] = [
    {
      key: "category_a",
      header: t.sales.cols.catA,
      sortable: true,
      sortValue: (r) => translateCategory(r.category_a, language),
      render: (r) => <span className="font-medium text-ink">{translateCategory(r.category_a, language)}</span>,
    },
    {
      key: "category_b",
      header: t.sales.cols.catB,
      sortable: true,
      sortValue: (r) => translateCategory(r.category_b, language),
      render: (r) => <span className="font-medium text-ink">{translateCategory(r.category_b, language)}</span>,
    },
    {
      key: "co_occurrences",
      header: t.sales.cols.jointBaskets,
      align: "right",
      sortable: true,
      render: (r) => formatNum(r.co_occurrences, language),
    },
    {
      key: "support_pct",
      header: t.sales.cols.support,
      align: "right",
      sortable: true,
      render: (r) => <Badge tone="brand">{formatPercent(r.support_pct, language, 2)}</Badge>,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.sales.title}
        description={t.sales.subtitle}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label={t.common.category}
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="h-9 rounded-xl border border-hairline-strong bg-surface-subtle px-3 text-[12.5px] text-ink focus:border-brand focus:outline-none"
            >
              <option value="">{t.common.allCategories}</option>
              {data.categories_lookup.map((c) => (
                <option key={c.category_id} value={c.category_id}>
                  {translateCategory(c.category_name, language)}
                </option>
              ))}
            </select>

            <div className="inline-flex rounded-xl border border-hairline bg-surface-subtle p-0.5 text-[12px]">
              {(["auto", "day", "week", "month"] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGranularity(g)}
                  className={cn(
                    "rounded-lg px-2.5 py-1 font-medium transition-all",
                    granularity === g ? "bg-titanium text-ink shadow-sm" : "text-ink-secondary hover:text-ink"
                  )}
                >
                  {t.sales.granularity[g]}
                </button>
              ))}
            </div>
          </div>
        }
      />

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label={t.sales.kpiRevenue}
          value={formatCurrency(data.kpis.revenue, language, true)}
          deltaPct={data.kpis.revenue_delta_pct}
          sublabel={t.common.vsPrior}
          icon={<BarChart3 className="h-4 w-4" />}
          accent
        />
        <KpiCard
          label={t.sales.kpiTx}
          value={formatNum(data.kpis.transactions, language)}
          deltaPct={data.kpis.transactions_delta_pct}
          sublabel={`${formatNum(data.kpis.avg_units_per_sale, language, 2)} ${t.sales.avgUnitsPerSale}`}
          icon={<Receipt className="h-4 w-4" />}
        />
        <KpiCard
          label={t.sales.kpiUnits}
          value={formatNum(data.kpis.units_sold, language)}
          deltaPct={data.kpis.units_delta_pct}
          sublabel={`${formatNum(data.kpis.active_skus_sold, language)} ${t.sales.distinctSkus}`}
          icon={<ShoppingBag className="h-4 w-4" />}
        />
        <KpiCard
          label={t.sales.kpiBasket}
          value={formatCurrency(data.kpis.avg_basket_value, language)}
          sublabel={granLabel}
          icon={<Layers className="h-4 w-4" />}
        />
      </section>

      <ChartCard
        title={t.sales.trendTitle}
        subtitle={`${formatDateLocalized(data.meta.start_date, language)} – ${formatDateLocalized(data.meta.end_date, language)} · ${granLabel}`}
      >
        <div className="h-[300px] w-full pt-2">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data.trend} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="salesTrendGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--chart-secondary)" stopOpacity={0.34} />
                  <stop offset="100%" stopColor="var(--chart-secondary)" stopOpacity={0.01} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 4" vertical={false} />
              <XAxis dataKey="period" tick={{ fill: "var(--chart-tick)", fontSize: 11.5 }} axisLine={false} tickLine={false} minTickGap={26} />
              <YAxis tickFormatter={(v) => formatCurrency(Number(v), language, true)} tick={{ fill: "var(--chart-tick)", fontSize: 11.5 }} axisLine={false} tickLine={false} width={72} />
              <Tooltip
                contentStyle={chartTooltipStyle}
                formatter={(val: number, name: string) => [
                  name === "revenue" ? formatCurrency(val, language) : formatNum(val, language),
                  name === "revenue" ? t.common.revenue : t.sales.kpiUnits,
                ]}
              />
              <Area type="monotone" dataKey="revenue" stroke="var(--chart-secondary)" strokeWidth={2} fill="url(#salesTrendGrad)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <ChartCard title={t.sales.weekdayTitle} subtitle={t.sales.weekdaySub}>
          <div className="h-[250px] w-full pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={localizedWeekdays} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 4" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: "var(--chart-tick)", fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis tickFormatter={(v) => formatCurrency(Number(v), language, true)} tick={{ fill: "var(--chart-tick)", fontSize: 11.5 }} axisLine={false} tickLine={false} width={66} />
                <Tooltip contentStyle={chartTooltipStyle} formatter={(v: number) => [formatCurrency(v, language), t.common.revenue]} />
                <Bar dataKey="avg_revenue" fill="var(--chart-primary)" radius={[6, 6, 0, 0]} maxBarSize={38} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard title={t.sales.basketTitle} subtitle={t.sales.basketSub}>
          <div className="h-[250px] w-full pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.basket_distribution} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 4" vertical={false} />
                <XAxis
                  dataKey="basket_size"
                  tickFormatter={(v) => (language === "tr" ? `${v} Ürün` : `${v} ${v > 1 ? "Items" : "Item"}`)}
                  tick={{ fill: "var(--chart-tick)", fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis tickFormatter={(v) => formatPercent(Number(v), language, 0)} tick={{ fill: "var(--chart-tick)", fontSize: 11.5 }} axisLine={false} tickLine={false} width={48} />
                <Tooltip
                  contentStyle={chartTooltipStyle}
                  formatter={(v: number, name: string) => [
                    name === "share_pct" ? formatPercent(v, language, 1) : formatCurrency(v, language),
                    name === "share_pct" ? t.sales.cols.share : t.sales.kpiBasket,
                  ]}
                />
                <Bar dataKey="share_pct" fill="var(--chart-secondary)" radius={[6, 6, 0, 0]} maxBarSize={42} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>
      </div>

      <Card className="p-5 sm:p-6">
        <SectionHeader
          title={
            rankTab === "products"
              ? t.sales.tableTitles.products
              : rankTab === "categories"
                ? t.sales.tableTitles.categories
                : t.sales.tableTitles.baskets
          }
          subtitle={
            rankTab === "products"
              ? t.sales.tableSubs.products
              : rankTab === "categories"
                ? t.sales.tableSubs.categories
                : t.sales.tableSubs.baskets
          }
          action={
            <div className="inline-flex rounded-xl border border-hairline bg-surface-subtle p-0.5 text-[12px]">
              {(
                [
                  { id: "products", label: t.sales.tabs.products },
                  { id: "categories", label: t.sales.tabs.categories },
                  { id: "baskets", label: t.sales.tabs.baskets },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setRankTab(tab.id)}
                  className={cn(
                    "rounded-lg px-3 py-1 font-medium transition-all",
                    rankTab === tab.id ? "bg-titanium text-ink shadow-sm" : "text-ink-secondary hover:text-ink"
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          }
        />

        {rankTab === "products" && (
          <DataTable
            data={data.product_rankings}
            columns={productCols}
            searchFilter={(r, q) =>
              r.product_name.toLowerCase().includes(q) ||
              r.barcode.toLowerCase().includes(q) ||
              translateCategory(r.category_name, language).toLowerCase().includes(q)
            }
            exportFilename={`sales-product-rankings-${data.meta.end_date}.csv`}
            pageSize={12}
          />
        )}
        {rankTab === "categories" && (
          <DataTable
            data={data.category_rankings}
            columns={categoryCols}
            searchFilter={(r, q) =>
              r.category_name.toLowerCase().includes(q) ||
              translateCategory(r.category_name, language).toLowerCase().includes(q)
            }
            exportFilename={`sales-category-rankings-${data.meta.end_date}.csv`}
            pageSize={15}
          />
        )}
        {rankTab === "baskets" && (
          <DataTable
            data={data.copurchase_pairs}
            columns={pairCols}
            searchFilter={(r, q) =>
              translateCategory(r.category_a, language).toLowerCase().includes(q) ||
              translateCategory(r.category_b, language).toLowerCase().includes(q)
            }
            exportFilename={`copurchase-associations-${data.meta.end_date}.csv`}
            pageSize={15}
          />
        )}
      </Card>
    </div>
  );
}
