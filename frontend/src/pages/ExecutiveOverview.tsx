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
import { api } from "@/lib/api";
import {
  cn,
  exportToCsv,
  formatNumber,
  formatPct,
  formatTRY,
} from "@/lib/utils";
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
  insights: {
    id: string;
    severity: "positive" | "warning" | "danger" | "info";
    tag: string;
    title: string;
    detail: string;
    action_label: string;
    action_route: string;
  }[];
}

type TableTab = "categories" | "alerts" | "top_products";

export default function ExecutiveOverview() {
  const { startDate, endDate, referenceDate } = useApp();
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
      setError(err instanceof Error ? err.message : "Failed to load overview metrics.");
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
          eyebrow="Executive Overview"
          title="Pharmacy Business Summary"
          description="Live PostgreSQL financial performance, inventory health, and prioritized operational insights."
        />
        <PageSkeleton />
      </div>
    );
  }

  if (error || !data) {
    return (
      <ErrorState
        title="Unable to load Executive Overview"
        message={error ?? "Database response was empty."}
        onRetry={load}
      />
    );
  }

  const { kpis, inventory_health: inv, meta } = data;
  const expiryExposure = inv.expired_value + inv.near_expiry_value;
  const totalAlertSkus = inv.low_stock_count + inv.out_of_stock_count;

  const categoryCols: ColumnDef<OverviewResponse["categories"][number]>[] = [
    {
      key: "category_name",
      header: "Category",
      sortable: true,
      render: (r) => (
        <div>
          <p className="font-medium text-ink">{r.category_name}</p>
          <p className="text-[11.5px] text-ink-tertiary">{r.sku_count} SKUs</p>
        </div>
      ),
    },
    {
      key: "transactions",
      header: "Sales",
      align: "right",
      sortable: true,
      render: (r) => formatNumber(r.transactions),
    },
    {
      key: "units_sold",
      header: "Units",
      align: "right",
      sortable: true,
      render: (r) => formatNumber(r.units_sold),
    },
    {
      key: "revenue",
      header: "Revenue",
      align: "right",
      sortable: true,
      render: (r) => <span className="font-medium">{formatTRY(r.revenue)}</span>,
    },
    {
      key: "gross_profit",
      header: "Gross Profit",
      align: "right",
      sortable: true,
      render: (r) => formatTRY(r.gross_profit),
    },
    {
      key: "gross_margin_pct",
      header: "Margin",
      align: "right",
      sortable: true,
      render: (r) => (
        <Badge tone={r.gross_margin_pct >= 35 ? "positive" : r.gross_margin_pct >= 22 ? "brand" : "warning"}>
          {formatPct(r.gross_margin_pct, 1)}
        </Badge>
      ),
    },
    {
      key: "inventory_value",
      header: "Stock Value",
      align: "right",
      sortable: true,
      render: (r) => formatTRY(r.inventory_value),
    },
    {
      key: "expired_value",
      header: "Expired Stock",
      align: "right",
      sortable: true,
      render: (r) =>
        r.expired_value > 0 ? (
          <span className="text-semantic-danger font-medium">{formatTRY(r.expired_value)}</span>
        ) : (
          <span className="text-ink-tertiary">₺0.00</span>
        ),
    },
  ];

  const alertCols: ColumnDef<OverviewResponse["low_stock_alerts"][number]>[] = [
    {
      key: "product_name",
      header: "Product",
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
      header: "Category",
      sortable: true,
      render: (r) => r.category_name,
    },
    {
      key: "available_stock",
      header: "Eligible Stock",
      align: "right",
      sortable: true,
      render: (r) => (
        <span className={r.available_stock === 0 ? "text-semantic-danger font-semibold" : "font-medium"}>
          {formatNumber(r.available_stock)}
        </span>
      ),
    },
    {
      key: "minimum_stock",
      header: "Min Threshold",
      align: "right",
      sortable: true,
      render: (r) => formatNumber(r.minimum_stock),
    },
    {
      key: "deficit",
      header: "Shortfall",
      align: "right",
      sortable: true,
      render: (r) => <span className="text-semantic-warning font-medium">-{formatNumber(r.deficit)}</span>,
    },
    {
      key: "period_units_sold",
      header: "Period Demand",
      align: "right",
      sortable: true,
      render: (r) => `${formatNumber(r.period_units_sold)} units`,
    },
    {
      key: "status",
      header: "Status",
      align: "center",
      sortable: true,
      render: (r) => (
        <Badge tone={r.status === "Out of Stock" ? "danger" : "warning"}>{r.status}</Badge>
      ),
    },
  ];

  const topProdCols: ColumnDef<OverviewResponse["top_products"][number]>[] = [
    {
      key: "product_name",
      header: "Product",
      sortable: true,
      render: (r) => <span className="font-medium text-ink">{r.product_name}</span>,
    },
    {
      key: "category_name",
      header: "Category",
      sortable: true,
      render: (r) => r.category_name,
    },
    {
      key: "units_sold",
      header: "Units Sold",
      align: "right",
      sortable: true,
      render: (r) => formatNumber(r.units_sold),
    },
    {
      key: "revenue",
      header: "Revenue",
      align: "right",
      sortable: true,
      render: (r) => formatTRY(r.revenue),
    },
    {
      key: "gross_profit",
      header: "Gross Profit",
      align: "right",
      sortable: true,
      render: (r) => <span className="font-medium text-semantic-positive">{formatTRY(r.gross_profit)}</span>,
    },
    {
      key: "gross_margin_pct",
      header: "Margin",
      align: "right",
      sortable: true,
      render: (r) => <Badge tone="brand">{formatPct(r.gross_margin_pct, 1)}</Badge>,
    },
  ];

  const healthyPct = inv.total_products > 0 ? (inv.healthy_stock_count / inv.total_products) * 100 : 0;

  return (
    <div className="space-y-6">
      {/* Header + Action Strip */}
      <PageHeader
        eyebrow="Executive Overview"
        title="Pharmacy Performance & Health"
        description={`Actual PostgreSQL sales, historical batch profitability, and stock risk from ${meta.start_date} to ${meta.end_date} (stock snapshot as of ${meta.reference_date}).`}
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => exportToCsv(`executive-categories-${meta.end_date}.csv`, data.categories)}
            >
              <Download className="h-3.5 w-3.5" />
              Export Summary
            </Button>
            <Button variant="primary" size="sm" onClick={() => navigate("/transactions")}>
              <Plus className="h-3.5 w-3.5" />
              New Transaction
            </Button>
          </>
        }
      />

      {/* Row 1: Refined KPI Row (4 Spacious Cards) */}
      <section aria-label="Key business performance indicators" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Period Revenue"
          value={formatTRY(kpis.total_revenue, true)}
          deltaPct={kpis.revenue_delta_pct}
          sublabel={`vs ${meta.previous_start_date} – ${meta.previous_end_date}`}
          tooltip="Total sales value (SUM of quantity × transaction-time selling price) recorded in PostgreSQL during the selected date window."
          icon={<TrendingUp className="h-4 w-4" />}
          accent
        />
        <KpiCard
          label="Gross Profit"
          value={formatTRY(kpis.total_gross_profit, true)}
          deltaPct={kpis.gross_profit_delta_pct}
          sublabel={`Gross margin ${formatPct(kpis.gross_margin_pct, 2)} · Historical batch COGS`}
          tooltip="Revenue minus historical Cost of Goods Sold (using each allocated batch's actual acquisition cost, never overwritten by later price changes)."
          icon={<Wallet className="h-4 w-4" />}
        />
        <KpiCard
          label="Sales Transactions"
          value={formatNumber(kpis.transaction_count)}
          deltaPct={kpis.transaction_delta_pct}
          sublabel={`Avg basket ${formatTRY(kpis.avg_basket_value)} · ${formatNumber(kpis.units_sold)} units`}
          tooltip="Total completed multi-product customer checkouts in the selected window and average revenue per basket."
          icon={<Receipt className="h-4 w-4" />}
        />
        <KpiCard
          label="Expiration Exposure"
          value={formatTRY(expiryExposure, true)}
          sublabel={`${inv.expired_batches} expired · ${inv.near_expiry_batches} near-expiry (≤30d) · ${totalAlertSkus} stock alerts`}
          tooltip={`Acquisition value of physical inventory batches already expired or expiring within 30 days of ${meta.reference_date}.`}
          icon={<ShieldAlert className="h-4 w-4" />}
        />
      </section>

      {/* Row 2: Hero 8-Col Dual-Series Area Chart + 4-Col Signature Business Intelligence Insights Panel */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-stretch">
        <ChartCard
          className="lg:col-span-8 flex flex-col"
          title="Revenue & Gross Profit Trajectory"
          subtitle={`Aggregated by ${meta.granularity === "month" ? "month" : "day"} from PostgreSQL historical transaction snapshots`}
          tooltip="Glacier Blue tracks total sales revenue; Periwinkle tracks actual gross profit after subtracting batch acquisition costs."
          action={
            <div className="flex items-center gap-4 text-[12px] text-ink-secondary">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-glacier" />
                Revenue
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-brand" />
                Gross Profit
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
                <CartesianGrid
                  stroke="var(--chart-grid)"
                  strokeDasharray="3 4"
                  vertical={false}
                />
                <XAxis
                  dataKey="period"
                  tick={{ fill: "var(--chart-tick)", fontSize: 11.5 }}
                  axisLine={false}
                  tickLine={false}
                  minTickGap={28}
                />
                <YAxis
                  tickFormatter={(v) => formatTRY(Number(v), true)}
                  tick={{ fill: "var(--chart-tick)", fontSize: 11.5 }}
                  axisLine={false}
                  tickLine={false}
                  width={68}
                />
                <Tooltip
                  contentStyle={chartTooltipStyle}
                  cursor={{ stroke: "var(--border-strong)", strokeDasharray: "4 4" }}
                  formatter={(value: number, name: string) => [
                    formatTRY(value),
                    name === "revenue" ? "Revenue" : "Gross Profit",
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
              <p className="text-ink-tertiary">Historical COGS</p>
              <p className="mt-0.5 font-semibold text-ink tabular-nums">{formatTRY(kpis.total_cogs, true)}</p>
            </div>
            <div>
              <p className="text-ink-tertiary">Gross Margin</p>
              <p className="mt-0.5 font-semibold text-semantic-positive tabular-nums">{formatPct(kpis.gross_margin_pct, 2)}</p>
            </div>
            <div>
              <p className="text-ink-tertiary">Units Sold</p>
              <p className="mt-0.5 font-semibold text-ink tabular-nums">{formatNumber(kpis.units_sold)}</p>
            </div>
            <div>
              <p className="text-ink-tertiary">Avg Basket</p>
              <p className="mt-0.5 font-semibold text-ink tabular-nums">{formatTRY(kpis.avg_basket_value)}</p>
            </div>
          </div>
        </ChartCard>

        {/* Signature Business Intelligence Insights Panel (100% PostgreSQL-backed, zero fake AI) */}
        <Card className="bi-insights-surface lg:col-span-4 flex flex-col justify-between p-5 sm:p-6">
          <div>
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-[15.5px] font-semibold tracking-[-0.016em] text-ink">
                    Business Intelligence Insights
                  </h2>
                  <InfoTooltip
                    label="How insights are generated"
                    content="Deterministic findings computed directly from live PostgreSQL financial and inventory risk queries — never fabricated or placeholder commentary."
                  />
                </div>
                <p className="mt-0.5 text-[12px] text-ink-secondary">
                  Evidence-based priorities from PostgreSQL
                </p>
              </div>
              <Badge tone="brand">Live SQL</Badge>
            </div>

            <div className="mt-4 space-y-2.5">
              {data.insights.map((ins) => (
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
                      {ins.tag}
                    </Badge>
                    <ArrowUpRight className="h-3.5 w-3.5 text-ink-tertiary transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-brand" />
                  </div>
                  <p className="mt-2 text-[13px] font-medium text-ink leading-snug">
                    {ins.title}
                  </p>
                  <p className="mt-1 text-[12px] text-ink-secondary leading-relaxed">
                    {ins.detail}
                  </p>
                </button>
              ))}
            </div>
          </div>

          <Button
            variant="primary"
            className="mt-4 w-full justify-between px-4"
            onClick={() => navigate("/risk")}
          >
            <span>Review Expiry & Stock Risk</span>
            <ArrowRight className="h-4 w-4" />
          </Button>
        </Card>
      </section>

      {/* Row 3: Inventory Health Snapshot Bar */}
      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-mist text-brand">
              <Layers className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-[14.5px] font-semibold text-ink">
                Inventory Health Snapshot
              </h2>
              <p className="text-[12px] text-ink-secondary">
                {formatTRY(inv.total_inventory_value)} total physical stock value across{" "}
                {formatNumber(inv.total_products)} catalog SKUs as of {meta.reference_date}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-[12.5px]">
            <div>
              <span className="text-ink-tertiary">Healthy</span>
              <p className="font-semibold text-semantic-positive tabular-nums">
                {formatNumber(inv.healthy_stock_count)}{" "}
                <span className="font-normal text-ink-tertiary">({formatPct(healthyPct, 1)})</span>
              </p>
            </div>
            <div>
              <span className="text-ink-tertiary">Low Stock</span>
              <p className="font-semibold text-semantic-warning tabular-nums">
                {formatNumber(inv.low_stock_count)}
              </p>
            </div>
            <div>
              <span className="text-ink-tertiary">Out of Stock</span>
              <p className="font-semibold text-semantic-danger tabular-nums">
                {formatNumber(inv.out_of_stock_count)}
              </p>
            </div>
            <div>
              <span className="text-ink-tertiary">Inactive</span>
              <p className="font-semibold text-ink-secondary tabular-nums">
                {formatNumber(inv.inactive_count)}
              </p>
            </div>
          </div>
        </div>

        {/* Clean segmented stock bar */}
        <div className="mt-4 flex h-2 w-full overflow-hidden rounded-full bg-surface-subtle">
          <div
            style={{ width: `${(inv.healthy_stock_count / Math.max(1, inv.total_products)) * 100}%` }}
            className="bg-brand transition-all"
            title={`Healthy: ${inv.healthy_stock_count}`}
          />
          <div
            style={{ width: `${(inv.low_stock_count / Math.max(1, inv.total_products)) * 100}%` }}
            className="bg-semantic-warning transition-all"
            title={`Low Stock: ${inv.low_stock_count}`}
          />
          <div
            style={{ width: `${(inv.out_of_stock_count / Math.max(1, inv.total_products)) * 100}%` }}
            className="bg-semantic-danger transition-all"
            title={`Out of Stock: ${inv.out_of_stock_count}`}
          />
          <div
            style={{ width: `${(inv.inactive_count / Math.max(1, inv.total_products)) * 100}%` }}
            className="bg-ink-tertiary/40 transition-all"
            title={`Inactive: ${inv.inactive_count}`}
          />
        </div>
      </Card>

      {/* Row 4: Polished Interactive Data Table with Sub-View Switcher */}
      <Card className="p-5 sm:p-6">
        <SectionHeader
          title={
            activeTab === "categories"
              ? "Category Performance & Stock Health"
              : activeTab === "alerts"
                ? "Priority Low-Stock & Out-of-Stock Alerts"
                : "Top Gross-Profit Products"
          }
          subtitle={
            activeTab === "categories"
              ? "Compare revenue, historical gross profit margin, inventory valuation, and expiration exposure by category."
              : activeTab === "alerts"
                ? `Active products with eligible stock below minimum threshold as of ${meta.reference_date}.`
                : "Highest gross-profit contributors during the selected reporting period."
          }
          action={
            <div className="inline-flex items-center rounded-xl border border-hairline bg-surface-subtle p-0.5 text-[12px]">
              {(
                [
                  { id: "categories", label: "Categories (15)" },
                  { id: "alerts", label: `Low Stock (${data.low_stock_alerts.length})` },
                  { id: "top_products", label: "Top Profit SKUs" },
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
            searchPlaceholder="Filter categories..."
            exportFilename={`category-performance-${meta.end_date}.csv`}
            pageSize={15}
          />
        )}

        {activeTab === "alerts" && (
          data.low_stock_alerts.length > 0 ? (
            <DataTable
              data={data.low_stock_alerts}
              columns={alertCols}
              searchPlaceholder="Search alert products..."
              exportFilename={`low-stock-alerts-${meta.reference_date}.csv`}
              pageSize={10}
            />
          ) : (
            <div className="flex items-center gap-3 rounded-xl border border-hairline bg-surface-subtle p-6 text-[13.5px] text-ink-secondary">
              <AlertTriangle className="h-4 w-4 text-semantic-positive" />
              All active products are currently at or above their minimum stock thresholds.
            </div>
          )
        )}

        {activeTab === "top_products" && (
          <DataTable
            data={data.top_products}
            columns={topProdCols}
            searchPlaceholder="Search top products..."
            exportFilename={`top-profit-products-${meta.end_date}.csv`}
            pageSize={10}
          />
        )}
      </Card>
    </div>
  );
}
