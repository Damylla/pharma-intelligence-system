import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowLeftRight,
  CheckCircle2,
  Eye,
  Plus,
  ShoppingCart,
  Trash2,
  Truck,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import {
  formatCurrency,
  formatDateLocalized,
  formatNum,
  translateStatus,
} from "@/i18n/formatters";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import {
  Badge,
  Button,
  Card,
  ErrorState,
  PageHeader,
  PageSkeleton,
  SectionHeader,
} from "@/components/ui/primitives";

interface ProductOption {
  product_id: number;
  barcode: string;
  product_name: string;
  category_name: string;
  selling_price: number;
  available_stock: number;
  is_active: boolean;
}

interface SupplierOption {
  supplier_id: number;
  supplier_name: string;
}

interface RecentResponse {
  recent_sales: {
    sale_id: number;
    sold_at: string;
    distinct_products: number;
    batch_allocations: number;
    total_units: number;
    total_revenue: number;
    total_cogs: number;
    gross_profit: number;
  }[];
  recent_purchases: {
    purchase_id: number;
    purchased_at: string;
    supplier_name: string;
    batch_count: number;
    total_units: number;
    total_cost: number;
  }[];
  recent_movements: {
    movement_id: number;
    movement_at: string;
    movement_type: string;
    quantity_change: number;
    batch_id: number;
    lot_number: string;
    product_name: string;
  }[];
}

interface SalePreview {
  sold_at: string;
  can_commit: boolean;
  issues: string[];
  total_revenue: number;
  total_cogs: number;
  estimated_gross_profit: number;
  lines: {
    product_id: number;
    product_name: string;
    requested_quantity: number;
    shortage: number;
    allocations: {
      batch_id: number;
      lot_number: string;
      expiry_date: string;
      allocated_quantity: number;
      unit_price: number;
      unit_cost: number;
      line_revenue: number;
    }[];
  }[];
}

export default function TransactionCenter() {
  const { language, t, referenceDate, pushToast } = useApp();
  const [mode, setMode] = useState<"sale" | "purchase">("sale");
  const [historyTab, setHistoryTab] = useState<"sales" | "purchases" | "movements">("sales");
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierOption[]>([]);
  const [recent, setRecent] = useState<RecentResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [saleSearch, setSaleSearch] = useState("");
  const [saleItems, setSaleItems] = useState<{ product_id: number; quantity: number }[]>([]);
  const [preview, setPreview] = useState<SalePreview | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [supplierId, setSupplierId] = useState<string>("");
  const [purchaseSearch, setPurchaseSearch] = useState("");
  const [purchaseLines, setPurchaseLines] = useState<
    { product_id: number; lot_number: string; expiry_date: string; quantity: number; unit_cost: number }[]
  >([]);

  const loadAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const [invRes, lkpRes, recRes] = await Promise.all([
        api.get<{ products: ProductOption[] }>("/inventory/products", {
          reference_date: referenceDate,
        }),
        api.get<{ suppliers: SupplierOption[] }>("/inventory/lookups"),
        api.get<RecentResponse>("/transactions/recent", { limit: 20 }),
      ]);
      setProducts(invRes.products);
      setSuppliers(lkpRes.suppliers);
      if (!supplierId && lkpRes.suppliers.length > 0) {
        setSupplierId(String(lkpRes.suppliers[0].supplier_id));
      }
      setRecent(recRes);
    } catch (e) {
      setError(e instanceof Error ? e.message : t.common.loadErrorTitle);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [referenceDate]);

  const productMap = useMemo(
    () => Object.fromEntries(products.map((p) => [p.product_id, p])),
    [products]
  );

  const filteredSaleProducts = useMemo(() => {
    const q = saleSearch.trim().toLowerCase();
    const list = products.filter(
      (p) => !q || p.product_name.toLowerCase().includes(q) || p.barcode.toLowerCase().includes(q)
    );
    return list.slice(0, 8);
  }, [products, saleSearch]);

  const filteredPurchaseProducts = useMemo(() => {
    const q = purchaseSearch.trim().toLowerCase();
    const list = products.filter(
      (p) => !q || p.product_name.toLowerCase().includes(q) || p.barcode.toLowerCase().includes(q)
    );
    return list.slice(0, 8);
  }, [products, purchaseSearch]);

  const addSaleProduct = (p: ProductOption) => {
    setPreview(null);
    setSaleItems((prev) => {
      const existing = prev.find((i) => i.product_id === p.product_id);
      if (existing) {
        return prev.map((i) =>
          i.product_id === p.product_id ? { ...i, quantity: i.quantity + 1 } : i
        );
      }
      return [...prev, { product_id: p.product_id, quantity: 1 }];
    });
  };

  const runPreview = async () => {
    if (!saleItems.length) return;
    try {
      const res = await api.post<SalePreview>("/transactions/sales/preview", {
        items: saleItems,
      });
      setPreview(res);
    } catch (e) {
      pushToast({
        variant: "error",
        title: t.transactions.toasts.previewFail,
        description: e instanceof Error ? e.message : "",
      });
    }
  };

  const commitSale = async () => {
    if (!saleItems.length) return;
    setSubmitting(true);
    try {
      const res = await api.post<{ sale_id: number; total_revenue: number; message: string }>(
        "/transactions/sales",
        { items: saleItems }
      );
      pushToast({
        variant: "success",
        title: t.transactions.toasts.saleOk(res.sale_id),
        description: formatCurrency(res.total_revenue, language),
      });
      setSaleItems([]);
      setPreview(null);
      await loadAll();
    } catch (e) {
      pushToast({
        variant: "error",
        title: t.transactions.toasts.saleFail,
        description: e instanceof Error ? e.message : "",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const addPurchaseProduct = (p: ProductOption) => {
    const defaultExpiry = new Date();
    defaultExpiry.setFullYear(defaultExpiry.getFullYear() + 1);
    const expStr = defaultExpiry.toISOString().slice(0, 10);
    const lot = `LOT-LIVE-${p.product_id}-${Date.now().toString().slice(-4)}`;
    setPurchaseLines((prev) => [
      ...prev,
      {
        product_id: p.product_id,
        lot_number: lot,
        expiry_date: expStr,
        quantity: 20,
        unit_cost: Number((p.selling_price * 0.65).toFixed(2)),
      },
    ]);
  };

  const commitPurchase = async () => {
    if (!purchaseLines.length || !supplierId) return;
    setSubmitting(true);
    try {
      const res = await api.post<{ purchase_id: number; total_cost: number; message: string }>(
        "/transactions/purchases",
        {
          supplier_id: Number(supplierId),
          items: purchaseLines,
        }
      );
      pushToast({
        variant: "success",
        title: t.transactions.toasts.purchOk(res.purchase_id),
        description: formatCurrency(res.total_cost, language),
      });
      setPurchaseLines([]);
      await loadAll();
    } catch (e) {
      pushToast({
        variant: "error",
        title: t.transactions.toasts.purchFail,
        description: e instanceof Error ? e.message : "",
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (loading && !recent) {
    return (
      <div>
        <PageHeader title={t.transactions.title} description={t.transactions.subtitle} />
        <PageSkeleton />
      </div>
    );
  }

  if (error || !recent) {
    return <ErrorState message={error ?? t.common.loadErrorTitle} onRetry={loadAll} />;
  }

  const purchaseTotal = purchaseLines.reduce((acc, l) => acc + l.quantity * l.unit_cost, 0);
  const tr = language === "tr";

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.transactions.title}
        description={t.transactions.subtitle}
        actions={
          <div className="inline-flex rounded-xl border border-hairline bg-surface-subtle p-0.5 text-[12.5px]">
            <button
              type="button"
              onClick={() => setMode("sale")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 font-medium transition-all",
                mode === "sale" ? "bg-titanium text-ink shadow-sm" : "text-ink-secondary hover:text-ink"
              )}
            >
              <ShoppingCart className="h-3.5 w-3.5" />
              {t.transactions.saleMode}
            </button>
            <button
              type="button"
              onClick={() => setMode("purchase")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 font-medium transition-all",
                mode === "purchase" ? "bg-titanium text-ink shadow-sm" : "text-ink-secondary hover:text-ink"
              )}
            >
              <Truck className="h-3.5 w-3.5" />
              {t.transactions.purchaseMode}
            </button>
          </div>
        }
      />

      {mode === "sale" ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <Card className="p-5 lg:col-span-5">
            <SectionHeader title={t.transactions.step1Sale} subtitle={t.transactions.step1SaleSub} />
            <input
              type="search"
              value={saleSearch}
              onChange={(e) => setSaleSearch(e.target.value)}
              placeholder={t.transactions.searchProducts}
              className="mb-3 h-9 w-full rounded-xl border border-hairline-strong bg-surface-subtle px-3 text-[13px] text-ink"
            />
            <div className="divide-y divide-hairline rounded-xl border border-hairline overflow-hidden">
              {filteredSaleProducts.map((p) => (
                <div
                  key={p.product_id}
                  className="flex items-center justify-between gap-2 bg-surface px-3.5 py-2.5 text-[12.5px] hover:bg-surface-subtle"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-ink">{p.product_name}</p>
                    <p className="text-[11px] text-ink-tertiary tabular-nums">
                      {formatCurrency(p.selling_price, language)} · {t.transactions.availPrefix}:{" "}
                      {formatNum(p.available_stock, language)}{" "}
                      {!p.is_active && `· ${translateStatus("Inactive", language)}`}
                    </p>
                  </div>
                  <Button size="sm" variant="secondary" onClick={() => addSaleProduct(p)}>
                    <Plus className="h-3.5 w-3.5" />
                    {t.transactions.add}
                  </Button>
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-5 lg:col-span-7 flex flex-col justify-between">
            <div>
              <SectionHeader
                title={t.transactions.step2Sale}
                subtitle={t.transactions.step2SaleSub}
                tooltip={t.transactions.step2SaleTip}
              />

              {saleItems.length === 0 ? (
                <div className="rounded-xl border border-dashed border-hairline-strong py-12 text-center text-[13px] text-ink-secondary">
                  {t.transactions.emptyBasket}
                </div>
              ) : (
                <div className="space-y-3">
                  {saleItems.map((item) => {
                    const p = productMap[item.product_id];
                    return (
                      <div
                        key={item.product_id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-hairline bg-surface-subtle/60 px-3.5 py-2.5"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="font-medium text-ink text-[13px]">
                            {p?.product_name ?? `#${item.product_id}`}
                          </p>
                          <p className="text-[11.5px] text-ink-tertiary tabular-nums">
                            {formatCurrency(p?.selling_price, language)} · {t.transactions.availPrefix}:{" "}
                            {formatNum(p?.available_stock ?? 0, language)}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            min={1}
                            max={999}
                            value={item.quantity}
                            onChange={(e) => {
                              setPreview(null);
                              const q = Math.max(1, Number(e.target.value) || 1);
                              setSaleItems((prev) =>
                                prev.map((x) =>
                                  x.product_id === item.product_id ? { ...x, quantity: q } : x
                                )
                              );
                            }}
                            className="h-8 w-20 rounded-lg border border-hairline-strong bg-surface px-2.5 text-right text-[13px] tabular-nums"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              setPreview(null);
                              setSaleItems((prev) =>
                                prev.filter((x) => x.product_id !== item.product_id)
                              );
                            }}
                            aria-label={t.common.close}
                            className="rounded-lg p-1.5 text-ink-tertiary hover:bg-semantic-danger-bg hover:text-semantic-danger"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}

                  {preview && (
                    <div
                      className={cn(
                        "mt-4 rounded-xl border p-4 text-[12.5px]",
                        preview.can_commit
                          ? "border-semantic-positive/35 bg-semantic-positive-bg/50"
                          : "border-semantic-danger/35 bg-semantic-danger-bg/50"
                      )}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
                          {preview.can_commit ? (
                            <CheckCircle2 className="h-4 w-4 text-semantic-positive" />
                          ) : (
                            <AlertCircle className="h-4 w-4 text-semantic-danger" />
                          )}
                          {preview.can_commit ? t.transactions.fefoReady : t.transactions.fefoBlocked}
                        </span>
                        <span className="font-semibold text-ink tabular-nums">
                          {t.transactions.total}: {formatCurrency(preview.total_revenue, language)} (
                          {t.transactions.estProfit}{" "}
                          {formatCurrency(preview.estimated_gross_profit, language)})
                        </span>
                      </div>

                      {preview.issues.length > 0 && (
                        <ul className="mt-2 list-disc pl-5 text-semantic-danger space-y-0.5">
                          {preview.issues.map((msg, i) => (
                            <li key={i}>{msg}</li>
                          ))}
                        </ul>
                      )}

                      {preview.lines.some((l) => l.allocations.length > 0) && (
                        <div className="mt-3 space-y-1.5 border-t border-hairline pt-2.5">
                          {preview.lines.flatMap((l) =>
                            l.allocations.map((a) => (
                              <div
                                key={`${l.product_id}-${a.batch_id}`}
                                className="flex flex-wrap justify-between gap-2 text-[12px] text-ink-secondary tabular-nums"
                              >
                                <span>
                                  {l.product_name} → <span className="font-mono">{a.lot_number}</span> (
                                  {formatDateLocalized(a.expiry_date, language)})
                                </span>
                                <span>
                                  {formatNum(a.allocated_quantity, language)} ×{" "}
                                  {formatCurrency(a.unit_price, language)} ({t.transactions.cost}{" "}
                                  {formatCurrency(a.unit_cost, language)})
                                </span>
                              </div>
                            ))
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="mt-5 flex flex-wrap justify-end gap-2 border-t border-hairline pt-4">
              <Button variant="secondary" disabled={!saleItems.length} onClick={runPreview}>
                <Eye className="h-3.5 w-3.5" />
                {t.transactions.previewBtn}
              </Button>
              <Button variant="primary" disabled={!saleItems.length || submitting} onClick={commitSale}>
                <ArrowLeftRight className="h-3.5 w-3.5" />
                {submitting ? t.transactions.committing : t.transactions.commitSaleBtn}
              </Button>
            </div>
          </Card>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <Card className="p-5 lg:col-span-5">
            <SectionHeader title={t.transactions.step1Purch} subtitle={t.transactions.step1PurchSub} />
            <label className="mb-3 block">
              <span className="mb-1 block text-[12px] font-medium text-ink-secondary">
                {t.transactions.supplierLabel}
              </span>
              <select
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                className="h-9 w-full rounded-xl border border-hairline-strong bg-surface-subtle px-3 text-[13px] text-ink"
              >
                {suppliers.map((s) => (
                  <option key={s.supplier_id} value={s.supplier_id}>
                    {s.supplier_name}
                  </option>
                ))}
              </select>
            </label>
            <input
              type="search"
              value={purchaseSearch}
              onChange={(e) => setPurchaseSearch(e.target.value)}
              placeholder={t.transactions.searchProducts}
              className="mb-3 h-9 w-full rounded-xl border border-hairline-strong bg-surface-subtle px-3 text-[13px] text-ink"
            />
            <div className="divide-y divide-hairline rounded-xl border border-hairline overflow-hidden">
              {filteredPurchaseProducts.map((p) => (
                <div
                  key={p.product_id}
                  className="flex items-center justify-between gap-2 bg-surface px-3.5 py-2.5 text-[12.5px] hover:bg-surface-subtle"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-ink">{p.product_name}</p>
                    <p className="text-[11px] text-ink-tertiary font-mono">{p.barcode}</p>
                  </div>
                  <Button size="sm" variant="secondary" onClick={() => addPurchaseProduct(p)}>
                    <Plus className="h-3.5 w-3.5" />
                    {t.transactions.addLot}
                  </Button>
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-5 lg:col-span-7 flex flex-col justify-between">
            <div>
              <SectionHeader title={t.transactions.step2Purch} subtitle={t.transactions.step2PurchSub} />
              {purchaseLines.length === 0 ? (
                <div className="rounded-xl border border-dashed border-hairline-strong py-12 text-center text-[13px] text-ink-secondary">
                  {t.transactions.emptyPurchase}
                </div>
              ) : (
                <div className="space-y-3">
                  {purchaseLines.map((line, idx) => {
                    const p = productMap[line.product_id];
                    return (
                      <div key={idx} className="rounded-xl border border-hairline bg-surface-subtle/60 p-3.5 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="font-medium text-ink text-[13px]">
                            {p?.product_name ?? `#${line.product_id}`}
                          </span>
                          <button
                            type="button"
                            onClick={() => setPurchaseLines((prev) => prev.filter((_, i) => i !== idx))}
                            aria-label={t.common.close}
                            className="text-ink-tertiary hover:text-semantic-danger"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 text-[12px]">
                          <label>
                            <span className="text-ink-tertiary">{t.transactions.lotNumber}</span>
                            <input
                              value={line.lot_number}
                              onChange={(e) =>
                                setPurchaseLines((prev) =>
                                  prev.map((x, i) => (i === idx ? { ...x, lot_number: e.target.value } : x))
                                )
                              }
                              className="mt-0.5 h-8 w-full rounded-lg border border-hairline-strong bg-surface px-2 font-mono text-ink"
                            />
                          </label>
                          <label>
                            <span className="text-ink-tertiary">{t.transactions.expiryDate}</span>
                            <input
                              type="date"
                              value={line.expiry_date}
                              onChange={(e) =>
                                setPurchaseLines((prev) =>
                                  prev.map((x, i) => (i === idx ? { ...x, expiry_date: e.target.value } : x))
                                )
                              }
                              className="mt-0.5 h-8 w-full rounded-lg border border-hairline-strong bg-surface px-2 text-ink tabular-nums"
                            />
                          </label>
                          <label>
                            <span className="text-ink-tertiary">{t.transactions.quantity}</span>
                            <input
                              type="number"
                              min={1}
                              value={line.quantity}
                              onChange={(e) =>
                                setPurchaseLines((prev) =>
                                  prev.map((x, i) =>
                                    i === idx ? { ...x, quantity: Math.max(1, Number(e.target.value) || 1) } : x
                                  )
                                )
                              }
                              className="mt-0.5 h-8 w-full rounded-lg border border-hairline-strong bg-surface px-2 text-right text-ink tabular-nums"
                            />
                          </label>
                          <label>
                            <span className="text-ink-tertiary">{t.transactions.unitCost}</span>
                            <input
                              type="number"
                              step="0.01"
                              min={0}
                              value={line.unit_cost}
                              onChange={(e) =>
                                setPurchaseLines((prev) =>
                                  prev.map((x, i) =>
                                    i === idx ? { ...x, unit_cost: Math.max(0, Number(e.target.value) || 0) } : x
                                  )
                                )
                              }
                              className="mt-0.5 h-8 w-full rounded-lg border border-hairline-strong bg-surface px-2 text-right text-ink tabular-nums"
                            />
                          </label>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-hairline pt-4">
              <span className="text-[13px] font-semibold text-ink tabular-nums">
                {t.transactions.totalPurchaseCost}: {formatCurrency(purchaseTotal, language)}
              </span>
              <Button variant="primary" disabled={!purchaseLines.length || submitting} onClick={commitPurchase}>
                <Truck className="h-3.5 w-3.5" />
                {submitting ? t.transactions.committing : t.transactions.commitPurchaseBtn}
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* Recent Activity */}
      <Card className="p-5 sm:p-6">
        <SectionHeader
          title={t.transactions.historyTitle}
          subtitle={t.transactions.historySub}
          action={
            <div className="inline-flex rounded-xl border border-hairline bg-surface-subtle p-0.5 text-[12px]">
              {(
                [
                  { id: "sales", label: t.transactions.tabs.sales },
                  { id: "purchases", label: t.transactions.tabs.purchases },
                  { id: "movements", label: t.transactions.tabs.movements },
                ] as const
              ).map((tb) => (
                <button
                  key={tb.id}
                  type="button"
                  onClick={() => setHistoryTab(tb.id)}
                  className={cn(
                    "rounded-lg px-3 py-1 font-medium",
                    historyTab === tb.id ? "bg-titanium text-ink shadow-sm" : "text-ink-secondary hover:text-ink"
                  )}
                >
                  {tb.label}
                </button>
              ))}
            </div>
          }
        />

        <div className="overflow-x-auto rounded-2xl border border-hairline">
          {historyTab === "sales" && (
            <table className="w-full text-left text-[12.5px]">
              <thead>
                <tr className="border-b border-hairline bg-surface-subtle text-[11px] uppercase text-ink-tertiary">
                  <th className="px-4 py-2.5">{tr ? "Satış No" : "Sale ID"}</th>
                  <th className="px-4 py-2.5">{tr ? "Tarih" : "Timestamp"}</th>
                  <th className="px-4 py-2.5 text-right">{tr ? "Ürün / Parti" : "Items / Batches"}</th>
                  <th className="px-4 py-2.5 text-right">{t.overview.cols.units}</th>
                  <th className="px-4 py-2.5 text-right">{t.common.revenue}</th>
                  <th className="px-4 py-2.5 text-right">{t.common.grossProfit}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline tabular-nums">
                {recent.recent_sales.map((s) => (
                  <tr key={s.sale_id} className="hover:bg-surface-subtle/60">
                    <td className="px-4 py-2.5 font-mono font-medium">#{s.sale_id}</td>
                    <td className="px-4 py-2.5 text-ink-secondary">{s.sold_at.replace("T", " ").slice(0, 19)}</td>
                    <td className="px-4 py-2.5 text-right">
                      {formatNum(s.distinct_products, language)} / {formatNum(s.batch_allocations, language)}
                    </td>
                    <td className="px-4 py-2.5 text-right">{formatNum(s.total_units, language)}</td>
                    <td className="px-4 py-2.5 text-right font-medium">{formatCurrency(s.total_revenue, language)}</td>
                    <td className="px-4 py-2.5 text-right text-semantic-positive">
                      {formatCurrency(s.gross_profit, language)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {historyTab === "purchases" && (
            <table className="w-full text-left text-[12.5px]">
              <thead>
                <tr className="border-b border-hairline bg-surface-subtle text-[11px] uppercase text-ink-tertiary">
                  <th className="px-4 py-2.5">{tr ? "Alış No" : "Purchase ID"}</th>
                  <th className="px-4 py-2.5">{tr ? "Tarih" : "Timestamp"}</th>
                  <th className="px-4 py-2.5">{t.suppliers.cols.supplier}</th>
                  <th className="px-4 py-2.5 text-right">{tr ? "Parti" : "Batches"}</th>
                  <th className="px-4 py-2.5 text-right">{t.overview.cols.units}</th>
                  <th className="px-4 py-2.5 text-right">{tr ? "Toplam Maliyet" : "Total Cost"}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline tabular-nums">
                {recent.recent_purchases.map((p) => (
                  <tr key={p.purchase_id} className="hover:bg-surface-subtle/60">
                    <td className="px-4 py-2.5 font-mono font-medium">#{p.purchase_id}</td>
                    <td className="px-4 py-2.5 text-ink-secondary">{p.purchased_at.replace("T", " ").slice(0, 19)}</td>
                    <td className="px-4 py-2.5">{p.supplier_name}</td>
                    <td className="px-4 py-2.5 text-right">{formatNum(p.batch_count, language)}</td>
                    <td className="px-4 py-2.5 text-right">{formatNum(p.total_units, language)}</td>
                    <td className="px-4 py-2.5 text-right font-medium">{formatCurrency(p.total_cost, language)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {historyTab === "movements" && (
            <table className="w-full text-left text-[12.5px]">
              <thead>
                <tr className="border-b border-hairline bg-surface-subtle text-[11px] uppercase text-ink-tertiary">
                  <th className="px-4 py-2.5">{tr ? "Hareket" : "Movement"}</th>
                  <th className="px-4 py-2.5">{tr ? "Tarih" : "Timestamp"}</th>
                  <th className="px-4 py-2.5">{tr ? "Tür" : "Type"}</th>
                  <th className="px-4 py-2.5">{t.common.product}</th>
                  <th className="px-4 py-2.5">Lot</th>
                  <th className="px-4 py-2.5 text-right">{tr ? "Miktar Değişimi" : "Qty Change"}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline tabular-nums">
                {recent.recent_movements.map((m) => (
                  <tr key={m.movement_id} className="hover:bg-surface-subtle/60">
                    <td className="px-4 py-2.5 font-mono">#{m.movement_id}</td>
                    <td className="px-4 py-2.5 text-ink-secondary">{m.movement_at.replace("T", " ").slice(0, 19)}</td>
                    <td className="px-4 py-2.5">
                      <Badge tone={m.movement_type === "PURCHASE" ? "positive" : "brand"}>
                        {translateStatus(m.movement_type, language)}
                      </Badge>
                    </td>
                    <td className="px-4 py-2.5 font-medium">{m.product_name}</td>
                    <td className="px-4 py-2.5 font-mono text-[11.5px] text-ink-secondary">{m.lot_number}</td>
                    <td
                      className={cn(
                        "px-4 py-2.5 text-right font-semibold",
                        m.quantity_change > 0 ? "text-semantic-positive" : "text-ink"
                      )}
                    >
                      {m.quantity_change > 0
                        ? `+${formatNum(m.quantity_change, language)}`
                        : formatNum(m.quantity_change, language)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </Card>
    </div>
  );
}
