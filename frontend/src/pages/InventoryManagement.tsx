import React, { useEffect, useState } from "react";
import { Boxes, CheckCircle2, Edit3, Eye, PackagePlus, Plus, Trash2 } from "lucide-react";
import { useApp } from "@/context/AppContext";
import {
  formatCurrency,
  formatDateLocalized,
  formatNum,
  translateCategory,
  translateStatus,
} from "@/i18n/formatters";
import { api } from "@/lib/api";
import {
  Badge,
  Button,
  Card,
  ErrorState,
  KpiCard,
  PageHeader,
  PageSkeleton,
  SectionHeader,
} from "@/components/ui/primitives";
import { ModalDialog } from "@/components/ui/overlays";
import { ColumnDef, DataTable } from "@/components/ui/DataTable";

interface ProductRow {
  product_id: number;
  barcode: string;
  product_name: string;
  category_id: number;
  category_name: string;
  manufacturer_id: number;
  manufacturer_name: string;
  selling_price: number;
  minimum_stock: number;
  is_active: boolean;
  physical_stock: number;
  available_stock: number;
  expired_stock: number;
  inventory_value: number;
  active_batches: number;
  next_fefo_expiry: string | null;
  stock_status: string;
  has_history: boolean;
}

interface InventoryResponse {
  reference_date: string;
  summary: {
    total_products: number;
    total_physical_units: number;
    total_available_units: number;
    total_inventory_value: number;
    in_stock: number;
    low_stock: number;
    out_of_stock: number;
    inactive: number;
  };
  products: ProductRow[];
}

interface LookupsResponse {
  categories: { category_id: number; category_name: string }[];
  manufacturers: { manufacturer_id: number; manufacturer_name: string }[];
  suppliers: { supplier_id: number; supplier_name: string }[];
}

interface BatchRow {
  batch_id: number;
  lot_number: string;
  supplier_name: string;
  purchased_at: string;
  expiry_date: string;
  days_until_expiry: number;
  purchased_quantity: number;
  quantity_on_hand: number;
  unit_cost: number;
  batch_value: number;
  expiry_status: string;
  fefo_order_rank: number | null;
}

export default function InventoryManagement() {
  const { language, t, referenceDate, pushToast } = useApp();
  const [data, setData] = useState<InventoryResponse | null>(null);
  const [lookups, setLookups] = useState<LookupsResponse | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedProduct, setSelectedProduct] = useState<ProductRow | null>(null);
  const [batches, setBatches] = useState<BatchRow[]>([]);
  const [loadingBatches, setLoadingBatches] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ProductRow | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formState, setFormState] = useState({
    barcode: "",
    product_name: "",
    category_id: "",
    manufacturer_id: "",
    selling_price: "150.00",
    minimum_stock: "10",
    is_active: true,
  });

  const [masterOpen, setMasterOpen] = useState(false);
  const [masterKind, setMasterKind] = useState<"categories" | "manufacturers" | "suppliers">("categories");
  const [masterName, setMasterName] = useState("");

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [invRes, lkpRes] = await Promise.all([
        api.get<InventoryResponse>("/inventory/products", {
          reference_date: referenceDate,
          category_id: categoryFilter ? Number(categoryFilter) : undefined,
          status: statusFilter || undefined,
        }),
        api.get<LookupsResponse>("/inventory/lookups"),
      ]);
      setData(invRes);
      setLookups(lkpRes);
    } catch (e) {
      setError(e instanceof Error ? e.message : t.common.loadErrorTitle);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [referenceDate, categoryFilter, statusFilter]);

  const inspectBatches = async (product: ProductRow) => {
    setSelectedProduct(product);
    setLoadingBatches(true);
    try {
      const res = await api.get<{ batches: BatchRow[] }>(
        `/inventory/products/${product.product_id}/batches`,
        { reference_date: referenceDate }
      );
      setBatches(res.batches);
    } catch (e) {
      pushToast({
        variant: "error",
        title: t.common.loadErrorTitle,
        description: e instanceof Error ? e.message : "",
      });
    } finally {
      setLoadingBatches(false);
    }
  };

  const openCreateModal = () => {
    setEditing(null);
    setFormState({
      barcode: "",
      product_name: "",
      category_id: String(lookups?.categories[0]?.category_id ?? ""),
      manufacturer_id: String(lookups?.manufacturers[0]?.manufacturer_id ?? ""),
      selling_price: "150.00",
      minimum_stock: "10",
      is_active: true,
    });
    setFormOpen(true);
  };

  const openEditModal = (p: ProductRow) => {
    setEditing(p);
    setFormState({
      barcode: p.barcode,
      product_name: p.product_name,
      category_id: String(p.category_id),
      manufacturer_id: String(p.manufacturer_id),
      selling_price: p.selling_price.toFixed(2),
      minimum_stock: String(p.minimum_stock),
      is_active: p.is_active,
    });
    setFormOpen(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (editing) {
        await api.put(`/inventory/products/${editing.product_id}`, {
          category_id: Number(formState.category_id),
          manufacturer_id: Number(formState.manufacturer_id),
          product_name: formState.product_name.trim(),
          selling_price: Number(formState.selling_price),
          minimum_stock: Number(formState.minimum_stock),
          is_active: formState.is_active,
        });
        pushToast({
          variant: "success",
          title: t.inventory.toasts.updated,
          description: formState.product_name.trim(),
        });
      } else {
        await api.post("/inventory/products", {
          category_id: Number(formState.category_id),
          manufacturer_id: Number(formState.manufacturer_id),
          barcode: formState.barcode.trim(),
          product_name: formState.product_name.trim(),
          selling_price: Number(formState.selling_price),
          minimum_stock: Number(formState.minimum_stock),
          is_active: formState.is_active,
        });
        pushToast({
          variant: "success",
          title: t.inventory.toasts.created,
          description: formState.product_name.trim(),
        });
      }
      setFormOpen(false);
      await load();
    } catch (err) {
      pushToast({
        variant: "error",
        title: t.inventory.toasts.saveFailed,
        description: err instanceof Error ? err.message : "",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteProduct = async (p: ProductRow) => {
    try {
      await api.delete(`/inventory/products/${p.product_id}`);
      pushToast({
        variant: "success",
        title: t.inventory.toasts.deleted,
        description: p.product_name,
      });
      await load();
    } catch (err) {
      pushToast({
        variant: "error",
        title: t.inventory.toasts.deleteBlocked,
        description: err instanceof Error ? err.message : "",
      });
    }
  };

  const handleCreateMaster = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!masterName.trim()) return;
    setSubmitting(true);
    try {
      await api.post(`/inventory/${masterKind}`, { name: masterName.trim() });
      pushToast({
        variant: "success",
        title: t.inventory.toasts.lookupAdded,
        description: masterName.trim(),
      });
      setMasterName("");
      setMasterOpen(false);
      await load();
    } catch (err) {
      pushToast({
        variant: "error",
        title: t.inventory.toasts.saveFailed,
        description: err instanceof Error ? err.message : "",
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (loading && !data) {
    return (
      <div>
        <PageHeader title={t.inventory.title} description={t.inventory.subtitle} />
        <PageSkeleton />
      </div>
    );
  }

  if (error || !data) {
    return <ErrorState message={error ?? t.common.loadErrorTitle} onRetry={load} />;
  }

  const columns: ColumnDef<ProductRow>[] = [
    {
      key: "product_name",
      header: t.common.product,
      sortable: true,
      render: (r) => (
        <div className="max-w-[185px]">
          <p className="truncate font-medium text-ink">{r.product_name}</p>
          <p className="truncate text-[11px] text-ink-tertiary font-mono">
            {r.barcode} · {r.manufacturer_name}
          </p>
        </div>
      ),
    },
    {
      key: "category_name",
      header: t.common.category,
      sortable: true,
      sortValue: (r) => translateCategory(r.category_name, language),
      render: (r) => (
        <span className="block max-w-[125px] truncate text-[12px] text-ink-secondary" title={translateCategory(r.category_name, language)}>
          {translateCategory(r.category_name, language)}
        </span>
      ),
    },
    {
      key: "available_stock",
      header: t.inventory.cols.availPhys,
      align: "right",
      sortable: true,
      render: (r) => (
        <div className="tabular-nums whitespace-nowrap">
          <span
            className={
              r.available_stock < r.minimum_stock && r.is_active
                ? "text-semantic-warning font-semibold"
                : "font-medium"
            }
          >
            {formatNum(r.available_stock, language)}
          </span>
          <span className="text-ink-tertiary"> / {formatNum(r.physical_stock, language)}</span>
          <span className="block text-[10.5px] text-ink-tertiary">
            {t.inventory.minPrefix} {formatNum(r.minimum_stock, language)}
          </span>
        </div>
      ),
    },
    {
      key: "selling_price",
      header: t.inventory.cols.price,
      align: "right",
      sortable: true,
      render: (r) => <span className="whitespace-nowrap">{formatCurrency(r.selling_price, language)}</span>,
    },
    {
      key: "inventory_value",
      header: t.inventory.cols.value,
      align: "right",
      sortable: true,
      render: (r) => <span className="whitespace-nowrap">{formatCurrency(r.inventory_value, language)}</span>,
    },
    {
      key: "next_fefo_expiry",
      header: t.inventory.cols.nextFefo,
      sortable: true,
      render: (r) => (
        <span className="text-[12px] text-ink-secondary whitespace-nowrap tabular-nums">
          {r.next_fefo_expiry ? formatDateLocalized(r.next_fefo_expiry, language) : "—"}
        </span>
      ),
    },
    {
      key: "stock_status",
      header: t.common.status,
      align: "center",
      sortable: true,
      render: (r) => (
        <Badge
          tone={
            r.stock_status === "In Stock"
              ? "positive"
              : r.stock_status === "Low Stock"
                ? "warning"
                : r.stock_status === "Out of Stock"
                  ? "danger"
                  : "neutral"
          }
        >
          {translateStatus(r.stock_status, language)}
        </Badge>
      ),
    },
    {
      key: "actions",
      header: t.common.actions,
      align: "right",
      render: (r) => (
        <div className="inline-flex items-center gap-0.5" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => inspectBatches(r)}
            title={t.inventory.inspectTip}
            aria-label={t.inventory.inspectTip}
            className="rounded-lg p-1.5 text-ink-secondary hover:bg-titanium hover:text-glacier transition-colors"
          >
            <Eye className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => openEditModal(r)}
            title={t.inventory.editTip}
            aria-label={t.inventory.editTip}
            className="rounded-lg p-1.5 text-ink-secondary hover:bg-titanium hover:text-brand transition-colors"
          >
            <Edit3 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => handleDeleteProduct(r)}
            title={r.has_history ? t.inventory.deleteProtectedTip : t.inventory.deleteTip}
            aria-label={r.has_history ? t.inventory.deleteProtectedTip : t.inventory.deleteTip}
            className="rounded-lg p-1.5 text-ink-tertiary hover:bg-semantic-danger-bg hover:text-semantic-danger transition-colors"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.inventory.title}
        description={t.inventory.subtitle}
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={() => setMasterOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              {t.inventory.addLookup}
            </Button>
            <Button variant="primary" size="sm" onClick={openCreateModal}>
              <PackagePlus className="h-3.5 w-3.5" />
              {t.inventory.addProduct}
            </Button>
          </>
        }
      />

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label={t.inventory.kpiProducts}
          value={formatNum(data.summary.total_products, language)}
          sublabel={`${formatNum(data.summary.in_stock, language)} ${t.overview.healthy.toLowerCase()} · ${formatNum(data.summary.inactive, language)} ${t.overview.inactive.toLowerCase()}`}
          icon={<Boxes className="h-4 w-4" />}
          accent
        />
        <KpiCard
          label={t.inventory.kpiAvailable}
          value={formatNum(data.summary.total_available_units, language)}
          sublabel={t.inventory.kpiAvailableSub(formatNum(data.summary.total_physical_units, language))}
          tooltip={t.inventory.kpiAvailableTip}
          icon={<CheckCircle2 className="h-4 w-4" />}
        />
        <KpiCard
          label={t.inventory.kpiValue}
          value={formatCurrency(data.summary.total_inventory_value, language, true)}
          sublabel={t.inventory.kpiValueSub}
          tooltip={t.inventory.kpiValueTip}
        />
        <KpiCard
          label={t.inventory.kpiAlerts}
          value={formatNum(data.summary.low_stock + data.summary.out_of_stock, language)}
          sublabel={`${formatNum(data.summary.low_stock, language)} ${t.overview.lowStock.toLowerCase()} · ${formatNum(data.summary.out_of_stock, language)} ${t.overview.outOfStock.toLowerCase()}`}
        />
      </section>

      <Card className="p-5 sm:p-6">
        <SectionHeader
          title={t.inventory.tableTitle}
          subtitle={t.inventory.tableSub}
          action={
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label={t.common.category}
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="h-8 rounded-xl border border-hairline-strong bg-surface-subtle px-2.5 text-[12px] text-ink"
              >
                <option value="">{t.common.allCategories}</option>
                {lookups?.categories.map((c) => (
                  <option key={c.category_id} value={c.category_id}>
                    {translateCategory(c.category_name, language)}
                  </option>
                ))}
              </select>
              <select
                aria-label={t.common.status}
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-8 rounded-xl border border-hairline-strong bg-surface-subtle px-2.5 text-[12px] text-ink"
              >
                <option value="">{t.common.allStatuses}</option>
                <option value="In Stock">{translateStatus("In Stock", language)}</option>
                <option value="Low Stock">{translateStatus("Low Stock", language)}</option>
                <option value="Out of Stock">{translateStatus("Out of Stock", language)}</option>
                <option value="Inactive">{translateStatus("Inactive", language)}</option>
              </select>
            </div>
          }
        />

        <DataTable
          compact
          data={data.products}
          columns={columns}
          searchFilter={(r, q) =>
            r.product_name.toLowerCase().includes(q) ||
            r.barcode.toLowerCase().includes(q) ||
            r.manufacturer_name.toLowerCase().includes(q) ||
            translateCategory(r.category_name, language).toLowerCase().includes(q)
          }
          exportFilename={`inventory-catalog-${data.reference_date}.csv`}
          pageSize={15}
          onRowClick={inspectBatches}
        />
      </Card>

      {/* Batch FEFO Inspector Modal */}
      <ModalDialog
        open={Boolean(selectedProduct)}
        onOpenChange={(open) => !open && setSelectedProduct(null)}
        title={selectedProduct ? selectedProduct.product_name : t.inventory.batchModalTitle}
        description={
          selectedProduct
            ? t.inventory.batchModalSub(
                selectedProduct.barcode,
                formatDateLocalized(referenceDate, language)
              )
            : ""
        }
        maxWidth="max-w-3xl"
      >
        {loadingBatches ? (
          <p className="py-6 text-center text-[13px] text-ink-secondary">{t.common.loading}</p>
        ) : batches.length === 0 ? (
          <p className="py-6 text-center text-[13px] text-ink-secondary">{t.inventory.noBatches}</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-hairline">
            <table className="w-full text-left text-[12.5px]">
              <thead>
                <tr className="border-b border-hairline bg-surface-subtle text-[11px] uppercase tracking-wider text-ink-tertiary">
                  <th className="px-3 py-2.5">{t.inventory.batchCols.fefo}</th>
                  <th className="px-3 py-2.5">{t.inventory.batchCols.lot}</th>
                  <th className="px-3 py-2.5">{t.inventory.batchCols.supplier}</th>
                  <th className="px-3 py-2.5">{t.inventory.batchCols.expiry}</th>
                  <th className="px-3 py-2.5 text-right">{t.inventory.batchCols.onHand}</th>
                  <th className="px-3 py-2.5 text-right">{t.inventory.batchCols.unitCost}</th>
                  <th className="px-3 py-2.5 text-center">{t.common.status}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {batches.map((b) => (
                  <tr key={b.batch_id} className="hover:bg-surface-subtle/60">
                    <td className="px-3 py-2.5 font-mono">
                      {b.fefo_order_rank ? (
                        <Badge tone="brand">#{b.fefo_order_rank}</Badge>
                      ) : (
                        <span className="text-ink-tertiary">—</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[12px]">{b.lot_number}</td>
                    <td className="px-3 py-2.5 text-ink-secondary">{b.supplier_name}</td>
                    <td className="px-3 py-2.5 tabular-nums whitespace-nowrap">
                      {formatDateLocalized(b.expiry_date, language)}{" "}
                      <span className="text-[11px] text-ink-tertiary">
                        (
                        {b.days_until_expiry < 0
                          ? t.risk.daysAgo(Math.abs(b.days_until_expiry))
                          : t.risk.daysLeft(b.days_until_expiry)}
                        )
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums font-medium">
                      {formatNum(b.quantity_on_hand, language)} / {formatNum(b.purchased_quantity, language)}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {formatCurrency(b.unit_cost, language)}
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      <Badge
                        tone={
                          b.quantity_on_hand === 0
                            ? "neutral"
                            : b.expiry_status === "Expired"
                              ? "danger"
                              : b.expiry_status === "Near Expiry"
                                ? "warning"
                                : "positive"
                        }
                      >
                        {translateStatus(b.quantity_on_hand === 0 ? "Depleted" : b.expiry_status, language)}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </ModalDialog>

      {/* Create / Edit Product Modal */}
      <ModalDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        title={editing ? t.inventory.productModalEdit : t.inventory.productModalCreate}
        description={t.inventory.productModalDesc}
      >
        <form onSubmit={handleSaveProduct} className="space-y-4 text-[13px]">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[12px] font-medium text-ink-secondary">
                {t.inventory.fields.barcode}
              </label>
              <input
                required
                disabled={Boolean(editing)}
                value={formState.barcode}
                onChange={(e) => setFormState((s) => ({ ...s, barcode: e.target.value }))}
                placeholder="SYN9000000001"
                className="h-9 w-full rounded-xl border border-hairline-strong bg-surface-subtle px-3 text-ink disabled:opacity-60"
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-medium text-ink-secondary">
                {t.inventory.fields.price}
              </label>
              <input
                required
                type="number"
                step="0.01"
                min="0"
                value={formState.selling_price}
                onChange={(e) => setFormState((s) => ({ ...s, selling_price: e.target.value }))}
                className="h-9 w-full rounded-xl border border-hairline-strong bg-surface-subtle px-3 text-ink tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[12px] font-medium text-ink-secondary">
              {t.inventory.fields.name}
            </label>
            <input
              required
              value={formState.product_name}
              onChange={(e) => setFormState((s) => ({ ...s, product_name: e.target.value }))}
              className="h-9 w-full rounded-xl border border-hairline-strong bg-surface-subtle px-3 text-ink"
            />
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[12px] font-medium text-ink-secondary">
                {t.inventory.fields.category}
              </label>
              <select
                required
                value={formState.category_id}
                onChange={(e) => setFormState((s) => ({ ...s, category_id: e.target.value }))}
                className="h-9 w-full rounded-xl border border-hairline-strong bg-surface-subtle px-3 text-ink"
              >
                {lookups?.categories.map((c) => (
                  <option key={c.category_id} value={c.category_id}>
                    {translateCategory(c.category_name, language)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-medium text-ink-secondary">
                {t.inventory.fields.manufacturer}
              </label>
              <select
                required
                value={formState.manufacturer_id}
                onChange={(e) => setFormState((s) => ({ ...s, manufacturer_id: e.target.value }))}
                className="h-9 w-full rounded-xl border border-hairline-strong bg-surface-subtle px-3 text-ink"
              >
                {lookups?.manufacturers.map((m) => (
                  <option key={m.manufacturer_id} value={m.manufacturer_id}>
                    {m.manufacturer_name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 items-center">
            <div>
              <label className="mb-1 block text-[12px] font-medium text-ink-secondary">
                {t.inventory.fields.minStock}
              </label>
              <input
                required
                type="number"
                min="0"
                value={formState.minimum_stock}
                onChange={(e) => setFormState((s) => ({ ...s, minimum_stock: e.target.value }))}
                className="h-9 w-full rounded-xl border border-hairline-strong bg-surface-subtle px-3 text-ink tabular-nums"
              />
            </div>
            <label className="mt-5 flex items-center gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={formState.is_active}
                onChange={(e) => setFormState((s) => ({ ...s, is_active: e.target.checked }))}
                className="h-4 w-4 rounded accent-brand"
              />
              <span className="text-[13px] text-ink">{t.inventory.fields.active}</span>
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-hairline">
            <Button type="button" variant="secondary" onClick={() => setFormOpen(false)}>
              {t.common.cancel}
            </Button>
            <Button type="submit" variant="primary" disabled={submitting}>
              {submitting
                ? t.common.saving
                : editing
                  ? t.common.save
                  : t.inventory.addProduct}
            </Button>
          </div>
        </form>
      </ModalDialog>

      {/* Add Lookup Entity Modal */}
      <ModalDialog
        open={masterOpen}
        onOpenChange={setMasterOpen}
        title={t.inventory.lookupModalTitle}
        description={t.inventory.lookupModalDesc}
      >
        <form onSubmit={handleCreateMaster} className="space-y-4">
          <div>
            <label className="mb-1 block text-[12px] font-medium text-ink-secondary">
              {t.inventory.entityType}
            </label>
            <select
              value={masterKind}
              onChange={(e) =>
                setMasterKind(e.target.value as "categories" | "manufacturers" | "suppliers")
              }
              className="h-9 w-full rounded-xl border border-hairline-strong bg-surface-subtle px-3 text-[13px] text-ink"
            >
              <option value="categories">{t.inventory.entityTypes.categories}</option>
              <option value="manufacturers">{t.inventory.entityTypes.manufacturers}</option>
              <option value="suppliers">{t.inventory.entityTypes.suppliers}</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[12px] font-medium text-ink-secondary">
              {t.inventory.entityName}
            </label>
            <input
              required
              value={masterName}
              onChange={(e) => setMasterName(e.target.value)}
              className="h-9 w-full rounded-xl border border-hairline-strong bg-surface-subtle px-3 text-[13px] text-ink"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setMasterOpen(false)}>
              {t.common.cancel}
            </Button>
            <Button type="submit" variant="primary" disabled={submitting}>
              {submitting ? t.common.saving : t.common.create}
            </Button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
