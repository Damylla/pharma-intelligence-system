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
import {
  formatCurrency,
  formatDateLocalized,
  formatNum,
  translateCategory,
  translateStatus,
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
  const { language, t, referenceDate } = useApp();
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
      setError(e instanceof Error ? e.message : t.common.loadErrorTitle);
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
        <PageHeader title={t.risk.title} description={t.risk.subtitle} />
        <PageSkeleton />
      </div>
    );
  }

  if (error || !data) {
    return <ErrorState message={error ?? t.common.loadErrorTitle} onRetry={load} />;
  }

  const s = data.summary;
  const localizedExposure = data.category_exposure.map((c) => ({
    ...c,
    label: translateCategory(c.category_name, language),
  }));

  const expiryCols: ColumnDef<RiskResponse["expiry_batches"][number]>[] = [
    {
      key: "product_name",
      header: t.risk.cols.productLot,
      sortable: true,
      render: (r) => (
        <div>
          <p className="font-medium text-ink">{r.product_name}</p>
          <p className="text-[11px] font-mono text-ink-tertiary">
            {r.lot_number} · {r.supplier_name}
          </p>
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
      key: "expiry_date",
      header: t.risk.cols.expiry,
      sortable: true,
      render: (r) => (
        <span className="text-[12px] text-ink-secondary whitespace-nowrap tabular-nums">
          {formatDateLocalized(r.expiry_date, language)}
        </span>
      ),
    },
    {
      key: "days_until_expiry",
      header: t.risk.cols.remaining,
      align: "right",
      sortable: true,
      render: (r) => (
        <span
          className={
            r.days_until_expiry < 0
              ? "text-semantic-danger font-semibold"
              : r.days_until_expiry <= nearDays
                ? "text-semantic-warning font-medium"
                : "text-ink-secondary"
          }
        >
          {r.days_until_expiry < 0
            ? t.risk.daysAgo(Math.abs(r.days_until_expiry))
            : t.risk.daysLeft(r.days_until_expiry)}
        </span>
      ),
    },
    {
      key: "quantity_on_hand",
      header: t.overview.cols.units,
      align: "right",
      sortable: true,
      render: (r) => formatNum(r.quantity_on_hand, language),
    },
    {
      key: "financial_exposure",
      header: t.risk.cols.exposure,
      align: "right",
      sortable: true,
      render: (r) => <span className="font-medium">{formatCurrency(r.financial_exposure, language)}</span>,
    },
    {
      key: "risk_bucket",
      header: t.risk.cols.classification,
      align: "center",
      sortable: true,
      render: (r) => (
        <Badge tone={r.risk_bucket === "Expired" ? "danger" : r.risk_bucket === "Near Expiry" ? "warning" : "info"}>
          {translateStatus(r.risk_bucket, language)}
        </Badge>
      ),
    },
  ];

  const stockCols: ColumnDef<RiskResponse["stock_risks"][number]>[] = [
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
      key: "physical_stock",
      header: t.risk.cols.physical,
      align: "right",
      sortable: true,
      render: (r) => formatNum(r.physical_stock, language),
    },
    {
      key: "available_stock",
      header: t.risk.cols.available,
      align: "right",
      sortable: true,
      render: (r) => formatNum(r.available_stock, language),
    },
    {
      key: "minimum_stock",
      header: t.overview.cols.minStock,
      align: "right",
      sortable: true,
      render: (r) => formatNum(r.minimum_stock, language),
    },
    {
      key: "physical_value",
      header: t.risk.cols.physValue,
      align: "right",
      sortable: true,
      render: (r) => formatCurrency(r.physical_value, language),
    },
    {
      key: "stock_status",
      header: t.common.status,
      align: "center",
      sortable: true,
      render: (r) => (
        <Badge tone={r.stock_status === "Out of Stock" ? "danger" : r.stock_status === "Low Stock" ? "warning" : "neutral"}>
          {translateStatus(r.stock_status, language)}
        </Badge>
      ),
    },
  ];

  const slowCols: ColumnDef<RiskResponse["slow_moving"][number]>[] = [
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
      key: "available_stock",
      header: t.risk.cols.available,
      align: "right",
      sortable: true,
      render: (r) => formatNum(r.available_stock, language),
    },
    {
      key: "units_sold_window",
      header: t.risk.cols.sold90,
      align: "right",
      sortable: true,
      render: (r) => formatNum(r.units_sold_window, language),
    },
    {
      key: "last_sale_date",
      header: t.risk.cols.lastSale,
      sortable: true,
      render: (r) => (
        <span className="text-[12px] text-ink-secondary tabular-nums whitespace-nowrap">
          {r.last_sale_date ? formatDateLocalized(r.last_sale_date, language) : t.risk.neverSold}
        </span>
      ),
    },
    {
      key: "tied_capital",
      header: t.risk.cols.tiedCapital,
      align: "right",
      sortable: true,
      render: (r) => <span className="font-medium">{formatCurrency(r.tied_capital, language)}</span>,
    },
  ];

  const daySuffix = language === "tr" ? "g" : "d";

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.risk.title}
        description={t.risk.subtitle}
        actions={
          <div className="inline-flex items-center gap-1.5 rounded-xl border border-hairline bg-surface-subtle p-1 text-[12px]">
            <span className="px-2 text-ink-tertiary">{t.risk.windowLabel}:</span>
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
                {d}
                {daySuffix}
              </button>
            ))}
          </div>
        }
      />

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label={t.risk.kpiExpired}
          value={formatCurrency(s.expired_value, language, true)}
          sublabel={`${formatNum(s.expired_batches, language)} ${t.common.batches} · ${formatNum(s.expired_units, language)} ${t.common.units}`}
          icon={<ShieldAlert className="h-4 w-4 text-semantic-danger" />}
        />
        <KpiCard
          label={t.risk.kpiNear(nearDays)}
          value={formatCurrency(s.near_expiry_value, language, true)}
          sublabel={`${formatNum(s.near_expiry_batches, language)} ${t.common.batches} · ${formatNum(s.near_expiry_units, language)} ${t.common.units}`}
          icon={<Clock className="h-4 w-4 text-semantic-warning" />}
          accent
        />
        <KpiCard
          label={t.risk.kpiStockAlerts}
          value={formatNum(s.out_of_stock_count + s.low_stock_count, language)}
          sublabel={`${formatNum(s.out_of_stock_count, language)} ${t.overview.outOfStock.toLowerCase()} · ${formatNum(s.low_stock_count, language)} ${t.overview.lowStock.toLowerCase()}`}
          icon={<AlertTriangle className="h-4 w-4" />}
        />
        <KpiCard
          label={t.risk.kpiInactiveSlow}
          value={formatCurrency(s.inactive_physical_value + s.slow_moving_capital, language, true)}
          sublabel={`${formatNum(s.inactive_count, language)} ${t.overview.inactive.toLowerCase()} · ${formatNum(s.slow_moving_count, language)} ${t.risk.tabs.slow.toLowerCase()}`}
          icon={<PackageX className="h-4 w-4" />}
        />
      </section>

      <ChartCard
        title={t.risk.chartTitle}
        subtitle={t.risk.chartSub(nearDays, formatDateLocalized(data.meta.reference_date, language))}
        action={
          <div className="flex items-center gap-4 text-[12px] text-ink-secondary">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-semantic-danger" />
              {translateStatus("Expired", language)}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-semantic-warning" />
              {t.risk.kpiNear(nearDays)}
            </span>
          </div>
        }
      >
        <div className="h-[280px] w-full pt-2">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={localizedExposure} margin={{ top: 8, right: 8, left: 0, bottom: 20 }}>
              <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 4" vertical={false} />
              <XAxis dataKey="label" angle={-20} textAnchor="end" interval={0} height={64} tick={{ fill: "var(--chart-tick)", fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis tickFormatter={(v) => formatCurrency(Number(v), language, true)} tick={{ fill: "var(--chart-tick)", fontSize: 11 }} axisLine={false} tickLine={false} width={68} />
              <Tooltip
                contentStyle={chartTooltipStyle}
                formatter={(v: number, name: string) => [
                  formatCurrency(v, language),
                  name === "expired_value" ? t.risk.kpiExpired : t.risk.kpiNear(nearDays),
                ]}
              />
              <Bar dataKey="expired_value" stackId="exp" fill="var(--chart-danger)" radius={[0, 0, 0, 0]} maxBarSize={32} />
              <Bar dataKey="near_expiry_value" stackId="exp" fill="var(--chart-warning)" radius={[6, 6, 0, 0]} maxBarSize={32} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>

      <Card className="p-5 sm:p-6">
        <SectionHeader
          title={t.risk.tableTitle}
          tooltip={t.risk.tableTip}
          action={
            <div className="inline-flex rounded-xl border border-hairline bg-surface-subtle p-0.5 text-[12px]">
              {(
                [
                  { id: "expiry", label: `${t.risk.tabs.expiry} (${data.expiry_batches.length})` },
                  { id: "stock", label: `${t.risk.tabs.stock} (${data.stock_risks.length})` },
                  { id: "slow", label: `${t.risk.tabs.slow} (${data.slow_moving.length})` },
                ] as const
              ).map((tb) => (
                <button
                  key={tb.id}
                  type="button"
                  onClick={() => setTab(tb.id)}
                  className={cn(
                    "rounded-lg px-3 py-1 font-medium transition-all",
                    tab === tb.id ? "bg-titanium text-ink shadow-sm" : "text-ink-secondary hover:text-ink"
                  )}
                >
                  {tb.label}
                </button>
              ))}
            </div>
          }
        />

        {tab === "expiry" && (
          <DataTable
            compact
            data={data.expiry_batches}
            columns={expiryCols}
            searchFilter={(r, q) =>
              r.product_name.toLowerCase().includes(q) ||
              r.lot_number.toLowerCase().includes(q) ||
              r.supplier_name.toLowerCase().includes(q) ||
              translateCategory(r.category_name, language).toLowerCase().includes(q)
            }
            exportFilename={`expiry-risk-batches-${data.meta.reference_date}.csv`}
            pageSize={12}
          />
        )}
        {tab === "stock" && (
          <DataTable
            compact
            data={data.stock_risks}
            columns={stockCols}
            searchFilter={(r, q) =>
              r.product_name.toLowerCase().includes(q) ||
              translateCategory(r.category_name, language).toLowerCase().includes(q) ||
              translateStatus(r.stock_status, language).toLowerCase().includes(q)
            }
            exportFilename={`stock-status-risks-${data.meta.reference_date}.csv`}
            pageSize={12}
          />
        )}
        {tab === "slow" && (
          <DataTable
            compact
            data={data.slow_moving}
            columns={slowCols}
            searchFilter={(r, q) =>
              r.product_name.toLowerCase().includes(q) ||
              translateCategory(r.category_name, language).toLowerCase().includes(q)
            }
            exportFilename={`slow-moving-inventory-${data.meta.reference_date}.csv`}
            pageSize={12}
          />
        )}
      </Card>
    </div>
  );
}
