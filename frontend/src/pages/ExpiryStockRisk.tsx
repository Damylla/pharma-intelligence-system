import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AlertTriangle, Clock, PackageX, ShieldAlert } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { api } from "@/lib/api";
import { cn, formatNumber, formatTRY } from "@/lib/utils";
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

interface RiskResponse {
  meta: {
    reference_date: string;
    near_expiry_days: number;
    slow_moving_days: number;
    thresholds_explanation: Record<string, string>;
  };
  summary: {
    expired_batches: number;
    expired_units: number;
    expired_value: number;
    near_expiry_batches: number;
    near_expiry_units: number;
    near_expiry_value: number;
    out_of_stock_count: number;
    low_stock_count: number;
    inactive_count: number;
    inactive_physical_value: number;
    slow_moving_count: number;
    slow_moving_capital: number;
  };
  expiry_batches: {
    batch_id: number;
    product_id: number;
    product_name: string;
    barcode: string;
    category_name: string;
    supplier_name: string;
    lot_number: string;
    expiry_date: string;
    days_until_expiry: number;
    quantity_on_hand: number;
    unit_cost: number;
    financial_exposure: number;
    is_active: boolean;
    risk_bucket: string;
  }[];
  category_exposure: {
    category_name: string;
    expired_value: number;
    near_expiry_value: number;
    expired_batches: number;
    near_expiry_batches: number;
  }[];
  stock_risks: {
    product_id: number;
    barcode: string;
    product_name: string;
    category_name: string;
    minimum_stock: number;
    physical_stock: number;
    available_stock: number;
    physical_value: number;
    stock_deficit: number;
    stock_status: string;
  }[];
  slow_moving: {
    product_id: number;
    product_name: string;
    barcode: string;
    category_name: string;
    available_stock: number;
    tied_capital: number;
    units_sold_window: number;
    last_sale_date: string | null;
  }[];
}

export default function ExpiryStockRisk() {
  const { referenceDate } = useApp();
  const [nearDays, setNearDays] = useState(30);
  const [tab, setTab] = useState<"expiry" | "stock" | "slow">("expiry");
  const [data, setData] = useState<RiskResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<RiskResponse>("/risk", {
        reference_date: referenceDate,
        near_expiry_days: nearDays,
        slow_moving_days: 90,
      });
      setData(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load risk metrics.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [referenceDate, nearDays]);

  if (loading && !data) {
    return (
      <div>
        <PageHeader
          eyebrow="Inventory & Supply"
          title="Expiry & Stock Risk"
          description="Prioritize financial exposure across expired batches, near-expiry lots, stockouts, low stock, inactive SKUs, and slow-moving inventory."
        />
        <PageSkeleton />
      </div>
    );
  }

  if (error || !data) {
    return <ErrorState message={error ?? "Unable to load risk view."} onRetry={load} />;
  }

  const s = data.summary;

  const expiryCols: ColumnDef<RiskResponse["expiry_batches"][number]>[] = [
    {
      key: "product_name",
      header: "Product & Lot",
      sortable: true,
      render: (r) => (
        <div>
          <p className="font-medium text-ink">{r.product_name}</p>
          <p className="text-[11px] font-mono text-ink-tertiary">{r.lot_number} · {r.supplier_name}</p>
        </div>
      ),
    },
    { key: "category_name", header: "Category", sortable: true, render: (r) => r.category_name },
    { key: "expiry_date", header: "Expiry Date", sortable: true, render: (r) => <span className="font-mono text-[12px]">{r.expiry_date}</span> },
    {
      key: "days_until_expiry",
      header: "Days Remaining",
      align: "right",
      sortable: true,
      render: (r) => (
        <span className={r.days_until_expiry < 0 ? "text-semantic-danger font-semibold" : r.days_until_expiry <= nearDays ? "text-semantic-warning font-medium" : "text-ink-secondary"}>
          {r.days_until_expiry < 0 ? `${Math.abs(r.days_until_expiry)}d ago` : `${r.days_until_expiry}d`}
        </span>
      ),
    },
    { key: "quantity_on_hand", header: "Units", align: "right", sortable: true, render: (r) => formatNumber(r.quantity_on_hand) },
    { key: "financial_exposure", header: "Exposure (Cost)", align: "right", sortable: true, render: (r) => <span className="font-medium">{formatTRY(r.financial_exposure)}</span> },
    {
      key: "risk_bucket",
      header: "Classification",
      align: "center",
      sortable: true,
      render: (r) => (
        <Badge tone={r.risk_bucket === "Expired" ? "danger" : r.risk_bucket === "Near Expiry" ? "warning" : "info"}>
          {r.risk_bucket}
        </Badge>
      ),
    },
  ];

  const stockCols: ColumnDef<RiskResponse["stock_risks"][number]>[] = [
    { key: "product_name", header: "Product", sortable: true, render: (r) => <span className="font-medium text-ink">{r.product_name}</span> },
    { key: "category_name", header: "Category", sortable: true, render: (r) => r.category_name },
    { key: "physical_stock", header: "Physical", align: "right", sortable: true, render: (r) => formatNumber(r.physical_stock) },
    { key: "available_stock", header: "Available", align: "right", sortable: true, render: (r) => formatNumber(r.available_stock) },
    { key: "minimum_stock", header: "Min Stock", align: "right", sortable: true, render: (r) => formatNumber(r.minimum_stock) },
    { key: "physical_value", header: "Physical Value", align: "right", sortable: true, render: (r) => formatTRY(r.physical_value) },
    {
      key: "stock_status",
      header: "Status",
      align: "center",
      sortable: true,
      render: (r) => (
        <Badge tone={r.stock_status === "Out of Stock" ? "danger" : r.stock_status === "Low Stock" ? "warning" : "neutral"}>
          {r.stock_status}
        </Badge>
      ),
    },
  ];

  const slowCols: ColumnDef<RiskResponse["slow_moving"][number]>[] = [
    { key: "product_name", header: "Product", sortable: true, render: (r) => <span className="font-medium text-ink">{r.product_name}</span> },
    { key: "category_name", header: "Category", sortable: true, render: (r) => r.category_name },
    { key: "available_stock", header: "Eligible Stock", align: "right", sortable: true, render: (r) => formatNumber(r.available_stock) },
    { key: "units_sold_window", header: "Sold (Last 90d)", align: "right", sortable: true, render: (r) => formatNumber(r.units_sold_window) },
    { key: "last_sale_date", header: "Last Sale Date", sortable: true, render: (r) => <span className="font-mono text-[12px] text-ink-secondary">{r.last_sale_date ?? "Never sold"}</span> },
    { key: "tied_capital", header: "Tied Capital", align: "right", sortable: true, render: (r) => <span className="font-medium">{formatTRY(r.tied_capital)}</span> },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Inventory & Supply"
        title="Expiry & Stock Risk Monitoring"
        description={`Evaluated against reference date ${data.meta.reference_date}. Clearly separates blocked expired stock, near-expiry exposure, low stock, stockouts, and inactive SKUs.`}
        actions={
          <div className="inline-flex items-center gap-1.5 rounded-xl border border-hairline bg-surface-subtle p-1 text-[12px]">
            <span className="px-2 text-ink-tertiary">Near-Expiry Window:</span>
            {[30, 60, 90].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setNearDays(d)}
                className={cn(
                  "rounded-lg px-2.5 py-1 font-medium transition-all",
                  nearDays === d ? "bg-titanium text-ink shadow-sm" : "text-ink-secondary hover:text-ink"
                )}
              >
                {d}d
              </button>
            ))}
          </div>
        }
      />

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Expired Exposure"
          value={formatTRY(s.expired_value, true)}
          sublabel={`${s.expired_batches} batches · ${formatNumber(s.expired_units)} units blocked from sale`}
          tooltip={`Batches where expiry_date < ${data.meta.reference_date}. Automatically rejected by PostgreSQL FEFO triggers.`}
          icon={<ShieldAlert className="h-4 w-4 text-semantic-danger" />}
        />
        <KpiCard
          label={`Near Expiry (≤${nearDays}d)`}
          value={formatTRY(s.near_expiry_value, true)}
          sublabel={`${s.near_expiry_batches} batches · ${formatNumber(s.near_expiry_units)} units expiring soon`}
          icon={<Clock className="h-4 w-4 text-semantic-warning" />}
          accent
        />
        <KpiCard
          label="Low & Out of Stock"
          value={formatNumber(s.out_of_stock_count + s.low_stock_count)}
          sublabel={`${s.out_of_stock_count} out of stock · ${s.low_stock_count} low stock (active)`}
          icon={<AlertTriangle className="h-4 w-4" />}
        />
        <KpiCard
          label="Inactive & Slow Capital"
          value={formatTRY(s.inactive_physical_value + s.slow_moving_capital, true)}
          sublabel={`${s.inactive_count} inactive SKUs · ${s.slow_moving_count} slow-moving`}
          icon={<PackageX className="h-4 w-4" />}
        />
      </section>

      <ChartCard
        title="Financial Exposure by Category"
        subtitle={`Acquisition cost (TRY) locked in Expired vs Near-Expiry (≤${nearDays} days) batches as of ${data.meta.reference_date}`}
        action={
          <div className="flex items-center gap-4 text-[12px] text-ink-secondary">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-semantic-danger" />
              Expired
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-semantic-warning" />
              Near Expiry (≤{nearDays}d)
            </span>
          </div>
        }
      >
        <div className="h-[280px] w-full pt-2">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.category_exposure} margin={{ top: 8, right: 8, left: 0, bottom: 20 }}>
              <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 4" vertical={false} />
              <XAxis dataKey="category_name" angle={-20} textAnchor="end" interval={0} height={60} tick={{ fill: "var(--chart-tick)", fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis tickFormatter={(v) => formatTRY(Number(v), true)} tick={{ fill: "var(--chart-tick)", fontSize: 11 }} axisLine={false} tickLine={false} width={62} />
              <Tooltip
                contentStyle={chartTooltipStyle}
                formatter={(v: number, name: string) => [formatTRY(v), name === "expired_value" ? "Expired Value" : `Near Expiry (≤${nearDays}d)`]}
              />
              <Bar dataKey="expired_value" stackId="exp" fill="var(--chart-danger)" radius={[0, 0, 0, 0]} maxBarSize={32} />
              <Bar dataKey="near_expiry_value" stackId="exp" fill="var(--chart-warning)" radius={[6, 6, 0, 0]} maxBarSize={32} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>

      <Card className="p-5 sm:p-6">
        <SectionHeader
          title="Actionable Risk Register"
          subtitle="Explicit threshold rules: Expired (< ref date), Near Expiry (0..window), Low Stock (0 < avail < min), Out of Stock (avail = 0), Inactive (is_active = false)."
          action={
            <div className="inline-flex rounded-xl border border-hairline bg-surface-subtle p-0.5 text-[12px]">
              {(
                [
                  { id: "expiry", label: `Expiry Batches (${data.expiry_batches.length})` },
                  { id: "stock", label: `Stock & Inactive (${data.stock_risks.length})` },
                  { id: "slow", label: `Slow / Unsold (${data.slow_moving.length})` },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={cn(
                    "rounded-lg px-3 py-1 font-medium transition-all",
                    tab === t.id ? "bg-titanium text-ink shadow-sm" : "text-ink-secondary hover:text-ink"
                  )}
                >
                  {t.label}
                </button>
              ))}
            </div>
          }
        />

        {tab === "expiry" && (
          <DataTable
            data={data.expiry_batches}
            columns={expiryCols}
            searchPlaceholder="Search product, lot number, or supplier..."
            exportFilename={`expiry-risk-batches-${data.meta.reference_date}.csv`}
            pageSize={12}
          />
        )}
        {tab === "stock" && (
          <DataTable
            data={data.stock_risks}
            columns={stockCols}
            searchPlaceholder="Search low stock, stockout, or inactive SKU..."
            exportFilename={`stock-status-risks-${data.meta.reference_date}.csv`}
            pageSize={12}
          />
        )}
        {tab === "slow" && (
          <DataTable
            data={data.slow_moving}
            columns={slowCols}
            searchPlaceholder="Search slow-moving or unsold product..."
            exportFilename={`slow-moving-inventory-${data.meta.reference_date}.csv`}
            pageSize={12}
          />
        )}
      </Card>
    </div>
  );
}
