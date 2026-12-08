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
  const { startDate, endDate, referenceDate } = useApp();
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
      setError(e instanceof Error ? e.message : "Failed to load sales intelligence.");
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
        <PageHeader
          eyebrow="Commercial"
          title="Sales Intelligence"
          description="Explore sales momentum, weekday and seasonal demand patterns, product rankings, and basket behavior."
        />
        <PageSkeleton />
      </div>
    );
  }

  if (error || !data) {
    return <ErrorState message={error ?? "Unable to load sales data."} onRetry={load} />;
  }

  const productCols: ColumnDef<SalesResponse["product_rankings"][number]>[] = [
    { key: "revenue_rank", header: "#", align: "center", sortable: true, render: (r) => <span className="text-ink-tertiary font-mono">#{r.revenue_rank}</span> },
    {
      key: "product_name",
      header: "Product",
      sortable: true,
      render: (r) => (
        <div>
          <p className="font-medium text-ink">{r.product_name}</p>
          <p className="text-[11px] text-ink-tertiary font-mono">{r.barcode}</p>
        </div>
      ),
    },
    { key: "category_name", header: "Category", sortable: true, render: (r) => r.category_name },
    { key: "transactions", header: "Baskets", align: "right", sortable: true, render: (r) => formatNumber(r.transactions) },
    { key: "units_sold", header: "Units", align: "right", sortable: true, render: (r) => formatNumber(r.units_sold) },
    { key: "revenue", header: "Revenue", align: "right", sortable: true, render: (r) => <span className="font-medium">{formatTRY(r.revenue)}</span> },
    { key: "gross_margin_pct", header: "Margin", align: "right", sortable: true, render: (r) => <Badge tone="brand">{formatPct(r.gross_margin_pct, 1)}</Badge> },
  ];

  const categoryCols: ColumnDef<SalesResponse["category_rankings"][number]>[] = [
    { key: "category_name", header: "Category", sortable: true, render: (r) => <span className="font-medium text-ink">{r.category_name}</span> },
    { key: "transactions", header: "Transactions", align: "right", sortable: true, render: (r) => formatNumber(r.transactions) },
    { key: "units_sold", header: "Units Sold", align: "right", sortable: true, render: (r) => formatNumber(r.units_sold) },
    { key: "revenue", header: "Revenue", align: "right", sortable: true, render: (r) => <span className="font-medium">{formatTRY(r.revenue)}</span> },
    { key: "share_pct", header: "Revenue Share", align: "right", sortable: true, render: (r) => <Badge tone="info">{formatPct(r.share_pct, 1)}</Badge> },
  ];

  const pairCols: ColumnDef<SalesResponse["copurchase_pairs"][number]>[] = [
    { key: "category_a", header: "Category A", sortable: true, render: (r) => <span className="font-medium text-ink">{r.category_a}</span> },
    { key: "category_b", header: "Frequently Bought With", sortable: true, render: (r) => <span className="font-medium text-ink">{r.category_b}</span> },
    { key: "co_occurrences", header: "Joint Baskets", align: "right", sortable: true, render: (r) => formatNumber(r.co_occurrences) },
    { key: "support_pct", header: "Basket Support", align: "right", sortable: true, render: (r) => <Badge tone="brand">{formatPct(r.support_pct, 2)}</Badge> },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Commercial Intelligence"
        title="Sales Intelligence"
        description="Analyze sales trajectories, weekly shopping rhythms, seasonal peaks, top-selling products, and multi-item basket combinations."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by category"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="h-9 rounded-xl border border-hairline-strong bg-surface-subtle px-3 text-[12.5px] text-ink focus:border-brand focus:outline-none"
            >
              <option value="">All 15 Categories</option>
              {data.categories_lookup.map((c) => (
                <option key={c.category_id} value={c.category_id}>
                  {c.category_name}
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
                    "rounded-lg px-2.5 py-1 capitalize font-medium transition-all",
                    granularity === g ? "bg-titanium text-ink shadow-sm" : "text-ink-secondary hover:text-ink"
                  )}
                >
                  {g}
                </button>
              ))}
            </div>
          </div>
        }
      />

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Filtered Revenue"
          value={formatTRY(data.kpis.revenue, true)}
          deltaPct={data.kpis.revenue_delta_pct}
          sublabel="Compared to preceding window"
          tooltip="Total sales revenue for the active date range and optional category filter."
          icon={<BarChart3 className="h-4 w-4" />}
          accent
        />
        <KpiCard
          label="Transactions"
          value={formatNumber(data.kpis.transactions)}
          deltaPct={data.kpis.transactions_delta_pct}
          sublabel={`${data.kpis.avg_units_per_sale.toFixed(2)} avg units / basket`}
          icon={<Receipt className="h-4 w-4" />}
        />
        <KpiCard
          label="Units Sold"
          value={formatNumber(data.kpis.units_sold)}
          deltaPct={data.kpis.units_delta_pct}
          sublabel={`${formatNumber(data.kpis.active_skus_sold)} distinct SKUs sold`}
          icon={<ShoppingBag className="h-4 w-4" />}
        />
        <KpiCard
          label="Average Basket"
          value={formatTRY(data.kpis.avg_basket_value)}
          sublabel={`Granularity: ${data.meta.granularity}`}
          tooltip="Average transaction revenue per customer checkout."
          icon={<Layers className="h-4 w-4" />}
        />
      </section>

      {/* Main Temporal Trend */}
      <ChartCard
        title="Sales Revenue & Unit Volume Over Time"
        subtitle={`${data.meta.start_date} to ${data.meta.end_date} · grouped by ${data.meta.granularity}`}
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
              <YAxis tickFormatter={(v) => formatTRY(Number(v), true)} tick={{ fill: "var(--chart-tick)", fontSize: 11.5 }} axisLine={false} tickLine={false} width={68} />
              <Tooltip
                contentStyle={chartTooltipStyle}
                formatter={(val: number, name: string) => [
                  name === "revenue" ? formatTRY(val) : formatNumber(val),
                  name === "revenue" ? "Revenue" : "Units Sold",
                ]}
              />
              <Area type="monotone" dataKey="revenue" stroke="var(--chart-secondary)" strokeWidth={2} fill="url(#salesTrendGrad)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>

      {/* Seasonality & Basket Row */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <ChartCard
          title="Day-of-Week Sales Rhythm"
          subtitle="Average daily revenue by weekday — helps schedule pharmacy staffing and deliveries"
        >
          <div className="h-[250px] w-full pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.weekday_pattern} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 4" vertical={false} />
                <XAxis dataKey="day_name" tick={{ fill: "var(--chart-tick)", fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis tickFormatter={(v) => formatTRY(Number(v), true)} tick={{ fill: "var(--chart-tick)", fontSize: 11.5 }} axisLine={false} tickLine={false} width={62} />
                <Tooltip contentStyle={chartTooltipStyle} formatter={(v: number) => [formatTRY(v), "Avg Daily Revenue"]} />
                <Bar dataKey="avg_revenue" fill="var(--chart-primary)" radius={[6, 6, 0, 0]} maxBarSize={38} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard
          title="Basket Size Distribution"
          subtitle="Share of customer visits by number of distinct products in the basket"
        >
          <div className="h-[250px] w-full pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.basket_distribution} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 4" vertical={false} />
                <XAxis dataKey="basket_size" tickFormatter={(v) => `${v} SKU${v > 1 ? "s" : ""}`} tick={{ fill: "var(--chart-tick)", fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis tickFormatter={(v) => `${v}%`} tick={{ fill: "var(--chart-tick)", fontSize: 11.5 }} axisLine={false} tickLine={false} width={44} />
                <Tooltip
                  contentStyle={chartTooltipStyle}
                  formatter={(v: number, name: string) => [
                    name === "share_pct" ? formatPct(v, 1) : formatTRY(v),
                    name === "share_pct" ? "Share of Baskets" : "Avg Basket Value",
                  ]}
                />
                <Bar dataKey="share_pct" fill="var(--chart-secondary)" radius={[6, 6, 0, 0]} maxBarSize={42} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>
      </div>

      {/* Rankings & Co-Purchase Tables */}
      <Card className="p-5 sm:p-6">
        <SectionHeader
          title={
            rankTab === "products"
              ? "Top 100 Ranked Products"
              : rankTab === "categories"
                ? "Category Revenue Rankings"
                : "Category Co-Purchase Associations"
          }
          subtitle={
            rankTab === "baskets"
              ? "Categories most frequently purchased together in the same customer checkout."
              : "Search, sort, and export database-backed rankings for the active reporting period."
          }
          action={
            <div className="inline-flex rounded-xl border border-hairline bg-surface-subtle p-0.5 text-[12px]">
              {(
                [
                  { id: "products", label: "Products" },
                  { id: "categories", label: "Categories" },
                  { id: "baskets", label: "Co-Purchase Pairs" },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setRankTab(t.id)}
                  className={cn(
                    "rounded-lg px-3 py-1 font-medium transition-all",
                    rankTab === t.id ? "bg-titanium text-ink shadow-sm" : "text-ink-secondary hover:text-ink"
                  )}
                >
                  {t.label}
                </button>
              ))}
            </div>
          }
        />

        {rankTab === "products" && (
          <DataTable
            data={data.product_rankings}
            columns={productCols}
            searchPlaceholder="Search product name, barcode, or category..."
            exportFilename={`sales-product-rankings-${data.meta.end_date}.csv`}
            pageSize={12}
          />
        )}
        {rankTab === "categories" && (
          <DataTable
            data={data.category_rankings}
            columns={categoryCols}
            searchPlaceholder="Filter categories..."
            exportFilename={`sales-category-rankings-${data.meta.end_date}.csv`}
            pageSize={15}
          />
        )}
        {rankTab === "baskets" && (
          <DataTable
            data={data.copurchase_pairs}
            columns={pairCols}
            searchPlaceholder="Search category pairs..."
            exportFilename={`copurchase-associations-${data.meta.end_date}.csv`}
            pageSize={15}
          />
        )}
      </Card>
    </div>
  );
}
