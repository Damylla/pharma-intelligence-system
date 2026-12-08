import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Info, Percent, Receipt, TrendingUp, Wallet } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { api } from "@/lib/api";
import { formatNumber, formatPct, formatTRY } from "@/lib/utils";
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

interface ProfitabilityResponse {
  meta: {
    start_date: string;
    end_date: string;
    reference_date: string;
    methodology_note: string;
  };
  kpis: {
    revenue: number;
    cogs: number;
    gross_profit: number;
    gross_margin_pct: number;
    units_sold: number;
    transactions: number;
  };
  monthly: { month: string; revenue: number; cogs: number; gross_profit: number; gross_margin_pct: number }[];
  categories: {
    category_name: string;
    active_skus: number;
    units_sold: number;
    revenue: number;
    cogs: number;
    gross_profit: number;
    gross_margin_pct: number;
    profit_share_pct: number;
  }[];
  products: {
    product_id: number;
    product_name: string;
    category_name: string;
    current_catalog_price: number;
    avg_historical_price: number;
    avg_historical_cost: number;
    units_sold: number;
    revenue: number;
    cogs: number;
    gross_profit: number;
    gross_margin_pct: number;
    profit_contribution_pct: number;
  }[];
}

export default function ProfitabilityAnalytics() {
  const { startDate, endDate, referenceDate } = useApp();
  const [data, setData] = useState<ProfitabilityResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<ProfitabilityResponse>("/profitability", {
        start_date: startDate,
        end_date: endDate,
        reference_date: referenceDate,
      });
      setData(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load profitability analytics.");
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
        <PageHeader
          eyebrow="Commercial"
          title="Profitability Analytics"
          description="Historical gross profit and margin analysis grounded in transaction-time selling prices and batch acquisition costs."
        />
        <PageSkeleton />
      </div>
    );
  }

  if (error || !data) {
    return <ErrorState message={error ?? "Unable to load profitability data."} onRetry={load} />;
  }

  const productCols: ColumnDef<ProfitabilityResponse["products"][number]>[] = [
    { key: "product_name", header: "Product", sortable: true, render: (r) => <span className="font-medium text-ink">{r.product_name}</span> },
    { key: "category_name", header: "Category", sortable: true, render: (r) => r.category_name },
    { key: "avg_historical_price", header: "Avg Hist. Price", align: "right", sortable: true, render: (r) => formatTRY(r.avg_historical_price) },
    { key: "current_catalog_price", header: "Current Price", align: "right", sortable: true, render: (r) => <span className="text-ink-secondary">{formatTRY(r.current_catalog_price)}</span> },
    { key: "avg_historical_cost", header: "Avg Batch Cost", align: "right", sortable: true, render: (r) => formatTRY(r.avg_historical_cost) },
    { key: "revenue", header: "Revenue", align: "right", sortable: true, render: (r) => formatTRY(r.revenue) },
    { key: "gross_profit", header: "Gross Profit", align: "right", sortable: true, render: (r) => <span className="font-medium text-semantic-positive">{formatTRY(r.gross_profit)}</span> },
    {
      key: "gross_margin_pct",
      header: "Margin",
      align: "right",
      sortable: true,
      render: (r) => (
        <Badge tone={r.gross_margin_pct >= 35 ? "positive" : r.gross_margin_pct >= 20 ? "brand" : "warning"}>
          {formatPct(r.gross_margin_pct, 1)}
        </Badge>
      ),
    },
    { key: "profit_contribution_pct", header: "Share", align: "right", sortable: true, render: (r) => `${r.profit_contribution_pct.toFixed(2)}%` },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Commercial Intelligence"
        title="Profitability Analytics"
        description="Measure true revenue, Cost of Goods Sold (COGS), gross profit, and margin contribution from preserved PostgreSQL transaction snapshots."
      />

      {/* Accounting Methodology Note */}
      <div className="flex items-start gap-3 rounded-2xl border border-brand/25 bg-brand-mist/60 px-4 py-3 text-[12.5px] text-ink">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
        <p className="leading-relaxed">
          <strong className="font-semibold">Historical Snapshot Integrity (BR-020 / BR-041):</strong>{" "}
          {data.meta.methodology_note} Simplified synthetic gross profit excludes taxes, discounts, and operating overhead.
        </p>
      </div>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Historical Revenue" value={formatTRY(data.kpis.revenue, true)} sublabel={`${formatNumber(data.kpis.transactions)} transactions`} icon={<TrendingUp className="h-4 w-4" />} />
        <KpiCard label="Historical COGS" value={formatTRY(data.kpis.cogs, true)} sublabel={`${formatNumber(data.kpis.units_sold)} units allocated via FEFO`} icon={<Receipt className="h-4 w-4" />} />
        <KpiCard label="Gross Profit" value={formatTRY(data.kpis.gross_profit, true)} sublabel="Revenue minus historical batch COGS" icon={<Wallet className="h-4 w-4" />} accent />
        <KpiCard label="Gross Margin" value={formatPct(data.kpis.gross_margin_pct, 2)} sublabel="Weighted across selected reporting period" icon={<Percent className="h-4 w-4" />} />
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <ChartCard
          className="lg:col-span-7"
          title="Monthly Revenue, COGS & Gross Margin %"
          subtitle="Tracks margin stability across quarterly price and supplier cost adjustments"
          action={
            <div className="flex flex-wrap items-center gap-3.5 text-[11.5px] text-ink-secondary">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-glacier" />
                Revenue
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-ink-secondary/75" />
                COGS
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-0.5 w-3.5 rounded-full bg-brand" />
                Margin %
              </span>
            </div>
          }
        >
          <div className="h-[300px] w-full pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={data.monthly} barGap={3} barCategoryGap="24%" margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 4" vertical={false} />
                <XAxis dataKey="month" tick={{ fill: "var(--chart-tick)", fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis yAxisId="left" tickFormatter={(v) => formatTRY(Number(v), true)} tick={{ fill: "var(--chart-tick)", fontSize: 11 }} axisLine={false} tickLine={false} width={66} />
                <YAxis yAxisId="right" orientation="right" domain={[0, 60]} tickFormatter={(v) => `${v}%`} tick={{ fill: "var(--chart-tick)", fontSize: 11 }} axisLine={false} tickLine={false} width={40} />
                <Tooltip
                  contentStyle={chartTooltipStyle}
                  formatter={(v: number, name: string) => [
                    name === "gross_margin_pct" ? formatPct(v, 2) : formatTRY(v),
                    name === "revenue" ? "Revenue" : name === "cogs" ? "COGS" : "Gross Margin",
                  ]}
                />
                <Bar yAxisId="left" dataKey="revenue" fill="var(--chart-secondary)" radius={[4, 4, 0, 0]} maxBarSize={24} />
                <Bar yAxisId="left" dataKey="cogs" fill="var(--chart-tertiary)" fillOpacity={0.55} radius={[4, 4, 0, 0]} maxBarSize={24} />
                <Line yAxisId="right" type="monotone" dataKey="gross_margin_pct" stroke="var(--chart-primary)" strokeWidth={2.5} dot={{ r: 3 }} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard
          className="lg:col-span-5"
          title="Category Profit Contribution"
          subtitle="Gross profit (TRY) ranked from highest to lowest"
        >
          <div className="h-[300px] w-full pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.categories.slice(0, 10)} layout="vertical" margin={{ top: 4, right: 14, left: 10, bottom: 0 }}>
                <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 4" horizontal={false} />
                <XAxis type="number" tickFormatter={(v) => formatTRY(Number(v), true)} tick={{ fill: "var(--chart-tick)", fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="category_name" width={128} tick={{ fill: "var(--chart-tick)", fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={chartTooltipStyle} formatter={(v: number) => [formatTRY(v), "Gross Profit"]} />
                <Bar dataKey="gross_profit" fill="var(--chart-primary)" radius={[0, 6, 6, 0]} maxBarSize={18} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>
      </div>

      <Card className="p-5 sm:p-6">
        <SectionHeader
          title="Product Profitability & Historical Price Snapshot Comparison"
          subtitle="Notice how average historical selling prices differ from current catalog prices — proving historical snapshot preservation."
        />
        <DataTable
          data={data.products}
          columns={productCols}
          searchPlaceholder="Search product or category..."
          exportFilename={`product-profitability-${data.meta.end_date}.csv`}
          pageSize={12}
        />
      </Card>
    </div>
  );
}
