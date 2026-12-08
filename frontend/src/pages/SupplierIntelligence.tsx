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
import { Layers, PieChart, Truck, Wallet } from "lucide-react";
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

interface SupplierResponse {
  meta: {
    start_date: string;
    end_date: string;
    reference_date: string;
    schema_scope_note: string;
  };
  kpis: {
    total_spend: number;
    total_orders: number;
    total_units: number;
    active_suppliers: number;
    hhi_concentration: number;
    top3_spend_share_pct: number;
  };
  suppliers: {
    supplier_id: number;
    supplier_name: string;
    purchase_orders: number;
    distinct_products: number;
    categories_covered: number;
    units_purchased: number;
    total_spend: number;
    weighted_avg_unit_cost: number;
    spend_share_pct: number;
  }[];
  monthly_spend: { month: string; purchase_orders: number; units_purchased: number; total_spend: number }[];
  cost_comparisons: {
    product_id: number;
    product_name: string;
    category_name: string;
    supplier_count: number;
    total_units: number;
    lowest_cost: number;
    highest_cost: number;
    cost_spread_pct: number;
    lowest_cost_supplier: string;
    highest_cost_supplier: string;
  }[];
  supplier_categories: {
    supplier_name: string;
    category_name: string;
    orders: number;
    units_purchased: number;
    spend: number;
  }[];
}

export default function SupplierIntelligence() {
  const { language, t, startDate, endDate, referenceDate } = useApp();
  const [data, setData] = useState<SupplierResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<SupplierResponse>("/suppliers", {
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
        <PageHeader title={t.suppliers.title} description={t.suppliers.subtitle} />
        <PageSkeleton />
      </div>
    );
  }

  if (error || !data) {
    return <ErrorState message={error ?? t.common.loadErrorTitle} onRetry={load} />;
  }

  const supCols: ColumnDef<SupplierResponse["suppliers"][number]>[] = [
    {
      key: "supplier_name",
      header: t.suppliers.cols.supplier,
      sortable: true,
      render: (r) => <span className="font-medium text-ink">{r.supplier_name}</span>,
    },
    {
      key: "purchase_orders",
      header: t.suppliers.cols.orders,
      align: "right",
      sortable: true,
      render: (r) => formatNum(r.purchase_orders, language),
    },
    {
      key: "distinct_products",
      header: t.common.product,
      align: "right",
      sortable: true,
      render: (r) => formatNum(r.distinct_products, language),
    },
    {
      key: "units_purchased",
      header: t.suppliers.cols.unitsBought,
      align: "right",
      sortable: true,
      render: (r) => formatNum(r.units_purchased, language),
    },
    {
      key: "weighted_avg_unit_cost",
      header: t.suppliers.cols.avgCost,
      align: "right",
      sortable: true,
      render: (r) => formatCurrency(r.weighted_avg_unit_cost, language),
    },
    {
      key: "total_spend",
      header: t.suppliers.cols.spend,
      align: "right",
      sortable: true,
      render: (r) => <span className="font-medium">{formatCurrency(r.total_spend, language)}</span>,
    },
    {
      key: "spend_share_pct",
      header: t.suppliers.cols.share,
      align: "right",
      sortable: true,
      render: (r) => <Badge tone="brand">{formatPercent(r.spend_share_pct, language, 1)}</Badge>,
    },
  ];

  const compCols: ColumnDef<SupplierResponse["cost_comparisons"][number]>[] = [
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
      key: "supplier_count",
      header: t.suppliers.cols.suppliersCount,
      align: "center",
      sortable: true,
      render: (r) => formatNum(r.supplier_count, language),
    },
    {
      key: "lowest_cost",
      header: t.suppliers.cols.lowestCost,
      align: "right",
      sortable: true,
      render: (r) => (
        <div>
          <span className="font-medium text-semantic-positive">{formatCurrency(r.lowest_cost, language)}</span>
          <p className="text-[11px] text-ink-tertiary">{r.lowest_cost_supplier}</p>
        </div>
      ),
    },
    {
      key: "highest_cost",
      header: t.suppliers.cols.highestCost,
      align: "right",
      sortable: true,
      render: (r) => (
        <div>
          <span className="font-medium">{formatCurrency(r.highest_cost, language)}</span>
          <p className="text-[11px] text-ink-tertiary">{r.highest_cost_supplier}</p>
        </div>
      ),
    },
    {
      key: "cost_spread_pct",
      header: t.suppliers.cols.spread,
      align: "right",
      sortable: true,
      render: (r) => (
        <Badge tone={r.cost_spread_pct >= 8 ? "warning" : "info"}>
          +{formatPercent(r.cost_spread_pct, language, 1)}
        </Badge>
      ),
    },
  ];

  const hhiLabel =
    data.kpis.hhi_concentration < 1500
      ? t.suppliers.hhiLow
      : data.kpis.hhi_concentration < 2500
        ? t.suppliers.hhiMod
        : t.suppliers.hhiHigh;

  return (
    <div className="space-y-6">
      <div>
        <PageHeader title={t.suppliers.title} description={t.suppliers.subtitle} />
        <InfoDisclosure label={t.suppliers.scopeToggle} className="-mt-3">
          {t.suppliers.scopeDetail}
        </InfoDisclosure>
      </div>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label={t.suppliers.kpiSpend}
          value={formatCurrency(data.kpis.total_spend, language, true)}
          sublabel={`${formatNum(data.kpis.total_orders, language)} ${t.suppliers.cols.orders.toLowerCase()}`}
          icon={<Wallet className="h-4 w-4" />}
          accent
        />
        <KpiCard
          label={t.suppliers.kpiUnits}
          value={formatNum(data.kpis.total_units, language)}
          sublabel={`${formatNum(data.kpis.active_suppliers, language)} ${t.suppliers.cols.suppliersCount.toLowerCase()}`}
          icon={<Truck className="h-4 w-4" />}
        />
        <KpiCard
          label={t.suppliers.kpiTop3}
          value={formatPercent(data.kpis.top3_spend_share_pct, language, 1)}
          sublabel={t.suppliers.kpiTop3Sub}
          icon={<PieChart className="h-4 w-4" />}
        />
        <KpiCard
          label={t.suppliers.kpiHhi}
          value={formatNum(data.kpis.hhi_concentration, language, 0)}
          sublabel={hhiLabel}
          tooltip={t.suppliers.kpiHhiTip}
          icon={<Layers className="h-4 w-4" />}
        />
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <ChartCard title={t.suppliers.chartSpendTitle} subtitle={t.suppliers.chartSpendSub}>
          <div className="h-[280px] w-full pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.suppliers} layout="vertical" margin={{ top: 4, right: 16, left: 10, bottom: 0 }}>
                <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 4" horizontal={false} />
                <XAxis type="number" tickFormatter={(v) => formatCurrency(Number(v), language, true)} tick={{ fill: "var(--chart-tick)", fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="supplier_name" width={130} tick={{ fill: "var(--chart-tick)", fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={chartTooltipStyle} formatter={(v: number) => [formatCurrency(v, language), t.suppliers.cols.spend]} />
                <Bar dataKey="total_spend" fill="var(--chart-primary)" radius={[0, 6, 6, 0]} maxBarSize={18} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard title={t.suppliers.chartMonthlyTitle} subtitle={t.suppliers.chartMonthlySub}>
          <div className="h-[280px] w-full pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.monthly_spend} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="supSpendGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--chart-secondary)" stopOpacity={0.34} />
                    <stop offset="100%" stopColor="var(--chart-secondary)" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 4" vertical={false} />
                <XAxis dataKey="month" tick={{ fill: "var(--chart-tick)", fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tickFormatter={(v) => formatCurrency(Number(v), language, true)} tick={{ fill: "var(--chart-tick)", fontSize: 11 }} axisLine={false} tickLine={false} width={70} />
                <Tooltip contentStyle={chartTooltipStyle} formatter={(v: number) => [formatCurrency(v, language), t.suppliers.kpiSpend]} />
                <Area type="monotone" dataKey="total_spend" stroke="var(--chart-secondary)" strokeWidth={2} fill="url(#supSpendGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>
      </div>

      <Card className="p-5 sm:p-6">
        <SectionHeader title={t.suppliers.compTitle} subtitle={t.suppliers.compSub} />
        <DataTable
          data={data.cost_comparisons}
          columns={compCols}
          searchFilter={(r, q) =>
            r.product_name.toLowerCase().includes(q) ||
            r.lowest_cost_supplier.toLowerCase().includes(q) ||
            r.highest_cost_supplier.toLowerCase().includes(q) ||
            translateCategory(r.category_name, language).toLowerCase().includes(q)
          }
          exportFilename={`supplier-cost-comparisons-${data.meta.end_date}.csv`}
          pageSize={10}
        />
      </Card>

      <Card className="p-5 sm:p-6">
        <SectionHeader title={t.suppliers.dirTitle} />
        <DataTable
          data={data.suppliers}
          columns={supCols}
          exportFilename={`supplier-summary-${data.meta.end_date}.csv`}
          pageSize={10}
        />
      </Card>
    </div>
  );
}
