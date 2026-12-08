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
import { Info, Layers, PieChart, Truck, Wallet } from "lucide-react";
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
  const { startDate, endDate, referenceDate } = useApp();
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
      setError(e instanceof Error ? e.message : "Failed to load supplier intelligence.");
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
          eyebrow="Inventory & Supply"
          title="Supplier Intelligence"
          description="Analyze procurement expenditure, supplier concentration, and apples-to-apples historical unit acquisition costs."
        />
        <PageSkeleton />
      </div>
    );
  }

  if (error || !data) {
    return <ErrorState message={error ?? "Unable to load supplier data."} onRetry={load} />;
  }

  const supCols: ColumnDef<SupplierResponse["suppliers"][number]>[] = [
    { key: "supplier_name", header: "Supplier", sortable: true, render: (r) => <span className="font-medium text-ink">{r.supplier_name}</span> },
    { key: "purchase_orders", header: "Orders", align: "right", sortable: true, render: (r) => formatNumber(r.purchase_orders) },
    { key: "distinct_products", header: "SKUs", align: "right", sortable: true, render: (r) => formatNumber(r.distinct_products) },
    { key: "units_purchased", header: "Units Acquired", align: "right", sortable: true, render: (r) => formatNumber(r.units_purchased) },
    { key: "weighted_avg_unit_cost", header: "Avg Unit Cost", align: "right", sortable: true, render: (r) => formatTRY(r.weighted_avg_unit_cost) },
    { key: "total_spend", header: "Total Spend", align: "right", sortable: true, render: (r) => <span className="font-medium">{formatTRY(r.total_spend)}</span> },
    { key: "spend_share_pct", header: "Spend Share", align: "right", sortable: true, render: (r) => <Badge tone="brand">{formatPct(r.spend_share_pct, 1)}</Badge> },
  ];

  const compCols: ColumnDef<SupplierResponse["cost_comparisons"][number]>[] = [
    { key: "product_name", header: "Product (Identical SKU)", sortable: true, render: (r) => <span className="font-medium text-ink">{r.product_name}</span> },
    { key: "category_name", header: "Category", sortable: true, render: (r) => r.category_name },
    { key: "supplier_count", header: "Suppliers", align: "center", sortable: true, render: (r) => r.supplier_count },
    {
      key: "lowest_cost",
      header: "Lowest Avg Cost",
      align: "right",
      sortable: true,
      render: (r) => (
        <div>
          <span className="font-medium text-semantic-positive">{formatTRY(r.lowest_cost)}</span>
          <p className="text-[11px] text-ink-tertiary">{r.lowest_cost_supplier}</p>
        </div>
      ),
    },
    {
      key: "highest_cost",
      header: "Highest Avg Cost",
      align: "right",
      sortable: true,
      render: (r) => (
        <div>
          <span className="font-medium">{formatTRY(r.highest_cost)}</span>
          <p className="text-[11px] text-ink-tertiary">{r.highest_cost_supplier}</p>
        </div>
      ),
    },
    {
      key: "cost_spread_pct",
      header: "Cost Spread",
      align: "right",
      sortable: true,
      render: (r) => <Badge tone={r.cost_spread_pct >= 8 ? "warning" : "info"}>+{formatPct(r.cost_spread_pct, 1)}</Badge>,
    },
  ];

  const hhiLabel =
    data.kpis.hhi_concentration < 1500
      ? "Well-diversified"
      : data.kpis.hhi_concentration < 2500
        ? "Moderate concentration"
        : "High concentration";

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Inventory & Supply"
        title="Supplier Intelligence"
        description="Compare procurement spend, unit volume, supplier concentration, and equivalent-product acquisition costs strictly from recorded purchases."
      />

      <div className="flex items-start gap-3 rounded-2xl border border-hairline bg-surface-subtle px-4 py-3 text-[12.5px] text-ink-secondary">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-glacier" />
        <p>{data.meta.schema_scope_note}</p>
      </div>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Procurement Spend" value={formatTRY(data.kpis.total_spend, true)} sublabel={`${formatNumber(data.kpis.total_orders)} purchase orders`} icon={<Wallet className="h-4 w-4" />} accent />
        <KpiCard label="Units Procured" value={formatNumber(data.kpis.total_units)} sublabel={`${data.kpis.active_suppliers} active suppliers`} icon={<Truck className="h-4 w-4" />} />
        <KpiCard label="Top-3 Spend Share" value={formatPct(data.kpis.top3_spend_share_pct, 1)} sublabel="Combined share of largest 3 suppliers" icon={<PieChart className="h-4 w-4" />} />
        <KpiCard
          label="Spend HHI Index"
          value={formatNumber(data.kpis.hhi_concentration, 0)}
          sublabel={hhiLabel}
          tooltip="Herfindahl-Hirschman Index (sum of squared supplier spend shares, 0–10,000). Below 1,500 indicates balanced supplier diversification."
          icon={<Layers className="h-4 w-4" />}
        />
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <ChartCard title="Spend by Supplier" subtitle="Historical acquisition expenditure (TRY) in active window">
          <div className="h-[280px] w-full pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.suppliers} layout="vertical" margin={{ top: 4, right: 16, left: 10, bottom: 0 }}>
                <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 4" horizontal={false} />
                <XAxis type="number" tickFormatter={(v) => formatTRY(Number(v), true)} tick={{ fill: "var(--chart-tick)", fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="supplier_name" width={130} tick={{ fill: "var(--chart-tick)", fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={chartTooltipStyle} formatter={(v: number) => [formatTRY(v), "Total Spend"]} />
                <Bar dataKey="total_spend" fill="var(--chart-primary)" radius={[0, 6, 6, 0]} maxBarSize={18} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard title="Monthly Procurement Outflow" subtitle="Total purchase acquisition spend by month">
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
                <YAxis tickFormatter={(v) => formatTRY(Number(v), true)} tick={{ fill: "var(--chart-tick)", fontSize: 11 }} axisLine={false} tickLine={false} width={64} />
                <Tooltip contentStyle={chartTooltipStyle} formatter={(v: number) => [formatTRY(v), "Procurement Spend"]} />
                <Area type="monotone" dataKey="total_spend" stroke="var(--chart-secondary)" strokeWidth={2} fill="url(#supSpendGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>
      </div>

      <Card className="p-5 sm:p-6">
        <SectionHeader
          title="Equivalent-Product Supplier Cost Comparison (BR-044)"
          subtitle="Products sourced from two or more suppliers — highlights unit cost spreads across identical SKUs."
        />
        <DataTable
          data={data.cost_comparisons}
          columns={compCols}
          searchPlaceholder="Search product or supplier..."
          exportFilename={`supplier-cost-comparisons-${data.meta.end_date}.csv`}
          pageSize={10}
        />
      </Card>

      <Card className="p-5 sm:p-6">
        <SectionHeader title="Supplier Directory & Volume Summary" />
        <DataTable
          data={data.suppliers}
          columns={supCols}
          searchPlaceholder="Filter suppliers..."
          exportFilename={`supplier-summary-${data.meta.end_date}.csv`}
          pageSize={10}
        />
      </Card>
    </div>
  );
}
