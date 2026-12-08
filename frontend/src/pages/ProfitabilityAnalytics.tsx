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
import { Percent, Receipt, TrendingUp, Wallet } from "lucide-react";
import { useApp } from "@/context/AppContext";
import {
  formatCurrency,
  formatNum,
  formatPercent,
  translateCategory,
} from "@/i18n/formatters";
import { api } from "@/lib/api";
import {
  Badge,
  Card,
  ErrorState,
  InfoDisclosure,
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
  const { language, t, startDate, endDate, referenceDate } = useApp();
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
      setError(e instanceof Error ? e.message : t.common.loadErrorTitle);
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
        <PageHeader title={t.profitability.title} description={t.profitability.subtitle} />
        <PageSkeleton />
      </div>
    );
  }

  if (error || !data) {
    return <ErrorState message={error ?? t.common.loadErrorTitle} onRetry={load} />;
  }

  const localizedCategories = data.categories.slice(0, 10).map((c) => ({
    ...c,
    label: translateCategory(c.category_name, language),
  }));

  const productCols: ColumnDef<ProfitabilityResponse["products"][number]>[] = [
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
      key: "avg_historical_price",
      header: t.profitability.cols.histPrice,
      align: "right",
      sortable: true,
      render: (r) => formatCurrency(r.avg_historical_price, language),
    },
    {
      key: "current_catalog_price",
      header: t.profitability.cols.curPrice,
      align: "right",
      sortable: true,
      render: (r) => (
        <span className="text-ink-secondary">{formatCurrency(r.current_catalog_price, language)}</span>
      ),
    },
    {
      key: "avg_historical_cost",
      header: t.profitability.cols.histCost,
      align: "right",
      sortable: true,
      render: (r) => formatCurrency(r.avg_historical_cost, language),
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
      render: (r) => (
        <Badge tone={r.gross_margin_pct >= 35 ? "positive" : r.gross_margin_pct >= 20 ? "brand" : "warning"}>
          {formatPercent(r.gross_margin_pct, language, 1)}
        </Badge>
      ),
    },
    {
      key: "profit_contribution_pct",
      header: t.profitability.cols.share,
      align: "right",
      sortable: true,
      render: (r) => formatPercent(r.profit_contribution_pct, language, 2),
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <PageHeader title={t.profitability.title} description={t.profitability.subtitle} />
        <InfoDisclosure label={t.profitability.methodToggle} className="-mt-3">
          {t.profitability.methodDetail}
        </InfoDisclosure>
      </div>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label={t.profitability.kpiRev}
          value={formatCurrency(data.kpis.revenue, language, true)}
          sublabel={`${formatNum(data.kpis.transactions, language)} ${t.overview.cols.sales.toLowerCase()}`}
          icon={<TrendingUp className="h-4 w-4" />}
        />
        <KpiCard
          label={t.profitability.kpiCogs}
          value={formatCurrency(data.kpis.cogs, language, true)}
          sublabel={`${formatNum(data.kpis.units_sold, language)} ${t.common.units}`}
          icon={<Receipt className="h-4 w-4" />}
        />
        <KpiCard
          label={t.profitability.kpiProfit}
          value={formatCurrency(data.kpis.gross_profit, language, true)}
          sublabel={language === "tr" ? "Ciro − Satılan Mal Maliyeti" : "Revenue minus Cost of Goods"}
          icon={<Wallet className="h-4 w-4" />}
          accent
        />
        <KpiCard
          label={t.profitability.kpiMargin}
          value={formatPercent(data.kpis.gross_margin_pct, language, 2)}
          sublabel={language === "tr" ? "Seçili dönem ağırlıklı oranı" : "Weighted across active window"}
          icon={<Percent className="h-4 w-4" />}
        />
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <ChartCard
          className="lg:col-span-7"
          title={t.profitability.chartMonthlyTitle}
          subtitle={t.profitability.chartMonthlySub}
          action={
            <div className="flex flex-wrap items-center gap-3.5 text-[11.5px] text-ink-secondary">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-glacier" />
                {t.common.revenue}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="h-2.5 w-2.5 rounded-sm"
                  style={{ backgroundColor: "var(--chart-tertiary)" }}
                />
                {t.common.cogs}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-0.5 w-3.5 rounded-full bg-brand" />
                {t.common.margin}
              </span>
            </div>
          }
        >
          <div className="h-[300px] w-full pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={data.monthly} barGap={3} barCategoryGap="24%" margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 4" vertical={false} />
                <XAxis dataKey="month" tick={{ fill: "var(--chart-tick)", fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis yAxisId="left" tickFormatter={(v) => formatCurrency(Number(v), language, true)} tick={{ fill: "var(--chart-tick)", fontSize: 11 }} axisLine={false} tickLine={false} width={70} />
                <YAxis yAxisId="right" orientation="right" domain={[0, 60]} tickFormatter={(v) => formatPercent(Number(v), language, 0)} tick={{ fill: "var(--chart-tick)", fontSize: 11 }} axisLine={false} tickLine={false} width={44} />
                <Tooltip
                  contentStyle={chartTooltipStyle}
                  formatter={(v: number, name: string) => [
                    name === "gross_margin_pct"
                      ? formatPercent(v, language, 2)
                      : formatCurrency(v, language),
                    name === "revenue"
                      ? t.common.revenue
                      : name === "cogs"
                        ? t.common.cogs
                        : t.profitability.kpiMargin,
                  ]}
                />
                <Bar yAxisId="left" dataKey="revenue" fill="var(--chart-secondary)" radius={[4, 4, 0, 0]} maxBarSize={24} />
                <Bar yAxisId="left" dataKey="cogs" fill="var(--chart-tertiary)" fillOpacity={0.7} radius={[4, 4, 0, 0]} maxBarSize={24} />
                <Line yAxisId="right" type="monotone" dataKey="gross_margin_pct" stroke="var(--chart-primary)" strokeWidth={2.5} dot={{ r: 3 }} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard
          className="lg:col-span-5"
          title={t.profitability.chartCatTitle}
          subtitle={t.profitability.chartCatSub}
        >
          <div className="h-[300px] w-full pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={localizedCategories} layout="vertical" margin={{ top: 4, right: 14, left: 10, bottom: 0 }}>
                <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 4" horizontal={false} />
                <XAxis type="number" tickFormatter={(v) => formatCurrency(Number(v), language, true)} tick={{ fill: "var(--chart-tick)", fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="label" width={132} tick={{ fill: "var(--chart-tick)", fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={chartTooltipStyle} formatter={(v: number) => [formatCurrency(v, language), t.common.grossProfit]} />
                <Bar dataKey="gross_profit" fill="var(--chart-primary)" radius={[0, 6, 6, 0]} maxBarSize={18} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>
      </div>

      <Card className="p-5 sm:p-6">
        <SectionHeader title={t.profitability.tableTitle} subtitle={t.profitability.tableSub} />
        <DataTable
          compact
          data={data.products}
          columns={productCols}
          searchFilter={(r, q) =>
            r.product_name.toLowerCase().includes(q) ||
            translateCategory(r.category_name, language).toLowerCase().includes(q)
          }
          exportFilename={`product-profitability-${data.meta.end_date}.csv`}
          pageSize={12}
        />
      </Card>
    </div>
  );
}
