import React, { useEffect, useState } from "react";
import { Boxes, CheckCircle2, Edit3, Eye, PackagePlus, Plus, Trash2 } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { api } from "@/lib/api";
import { formatNumber, formatTRY } from "@/lib/utils";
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
  const { referenceDate, pushToast } = useApp();
  const [data, setData] = useState<InventoryResponse | null>(null);
  const [lookups, setLookups] = useState<LookupsResponse | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Batch FEFO Inspector state
  const [selectedProduct, setSelectedProduct] = useState<ProductRow | null>(null);
  const [batches, setBatches] = useState<BatchRow[]>([]);
  const [loadingBatches, setLoadingBatches] = useState(false);

  // Create / Edit Product Modal state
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

  // Add Category/Manufacturer/Supplier quick dialog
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
      setError(e instanceof Error ? e.message : "Failed to load inventory.");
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
        title: "Failed to load batches",
        description: e instanceof Error ? e.message : "Unknown error",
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
          title: "Product updated",
          description: `${formState.product_name} saved via PostgreSQL manage_update_product().`,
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
          title: "Product registered",
          description: `${formState.product_name} added via PostgreSQL manage_create_product().`,
        });
      }
      setFormOpen(false);
      await load();
    } catch (err) {
      pushToast({
        variant: "error",
        title: "Save rejected by database",
        description: err instanceof Error ? err.message : "Validation error",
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
        title: "Product removed",
        description: `${p.product_name} had no historical batches and was safely deleted.`,
      });
      await load();
    } catch (err) {
      pushToast({
        variant: "error",
        title: "Deletion blocked (Referential Integrity)",
        description: err instanceof Error ? err.message : "Product cannot be deleted.",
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
        title: "Master record added",
        description: `"${masterName.trim()}" created in ${masterKind}.`,
      });
      setMasterName("");
      setMasterOpen(false);
      await load();
    } catch (err) {
      pushToast({
        variant: "error",
        title: "Could not add record",
        description: err instanceof Error ? err.message : "Validation failed",
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (loading && !data) {
    return (
      <div>
        <PageHeader
          eyebrow="Inventory & Supply"
          title="Inventory Management"
          description="Monitor physical vs sale-eligible stock, inspect FEFO batch order, and manage catalog products safely."
        />
        <PageSkeleton />
      </div>
    );
  }

  if (error || !data) {
    return <ErrorState message={error ?? "Unable to load inventory."} onRetry={load} />;
  }

  const columns: ColumnDef<ProductRow>[] = [
    {
      key: "product_name",
      header: "Product",
      sortable: true,
      render: (r) => (
        <div>
          <p className="font-medium text-ink">{r.product_name}</p>
          <p className="text-[11px] text-ink-tertiary font-mono">
            {r.barcode} · {r.manufacturer_name}
          </p>
        </div>
      ),
    },
    { key: "category_name", header: "Category", sortable: true, render: (r) => r.category_name },
    {
      key: "physical_stock",
      header: "Physical",
      align: "right",
      sortable: true,
      render: (r) => formatNumber(r.physical_stock),
    },
    {
      key: "available_stock",
      header: "Available (FEFO)",
      align: "right",
      sortable: true,
      render: (r) => (
        <span className={r.available_stock < r.minimum_stock && r.is_active ? "text-semantic-warning font-semibold" : "font-medium"}>
          {formatNumber(r.available_stock)}
        </span>
      ),
    },
    {
      key: "minimum_stock",
      header: "Min",
      align: "right",
      sortable: true,
      render: (r) => <span className="text-ink-secondary">{formatNumber(r.minimum_stock)}</span>,
    },
    {
      key: "selling_price",
      header: "Price",
      align: "right",
      sortable: true,
      render: (r) => formatTRY(r.selling_price),
    },
    {
      key: "inventory_value",
      header: "Stock Value",
      align: "right",
      sortable: true,
      render: (r) => formatTRY(r.inventory_value),
    },
    {
      key: "next_fefo_expiry",
      header: "Next FEFO Expiry",
      sortable: true,
      render: (r) => (
        <span className="font-mono text-[12px] text-ink-secondary">
          {r.next_fefo_expiry ?? "—"}
        </span>
      ),
    },
    {
      key: "stock_status",
      header: "Status",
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
          {r.stock_status}
        </Badge>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (r) => (
        <div className="inline-flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => inspectBatches(r)}
            title="Inspect FEFO batches"
            className="rounded-lg p-1.5 text-ink-secondary hover:bg-titanium hover:text-glacier transition-colors"
          >
            <Eye className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => openEditModal(r)}
            title="Edit product"
            className="rounded-lg p-1.5 text-ink-secondary hover:bg-titanium hover:text-brand transition-colors"
          >
            <Edit3 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => handleDeleteProduct(r)}
            title={r.has_history ? "Protected by historical records (deactivate via Edit)" : "Delete unused product"}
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
        eyebrow="Inventory & Supply"
        title="Inventory Management"
        description={`Track physical vs sale-eligible units, batch-level FEFO priority, valuation, and controlled product CRUD as of ${data.reference_date}.`}
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={() => setMasterOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              Add Lookup
            </Button>
            <Button variant="primary" size="sm" onClick={openCreateModal}>
              <PackagePlus className="h-3.5 w-3.5" />
              Register Product
            </Button>
          </>
        }
      />

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Catalog Products"
          value={formatNumber(data.summary.total_products)}
          sublabel={`${data.summary.in_stock} healthy · ${data.summary.inactive} inactive`}
          icon={<Boxes className="h-4 w-4" />}
          accent
        />
        <KpiCard
          label="Sale-Eligible Units"
          value={formatNumber(data.summary.total_available_units)}
          sublabel={`Out of ${formatNumber(data.summary.total_physical_units)} total physical units`}
          tooltip="Excludes expired batches and inactive products so pharmacy staff see true sellable stock."
          icon={<CheckCircle2 className="h-4 w-4" />}
        />
        <KpiCard
          label="Physical Stock Valuation"
          value={formatTRY(data.summary.total_inventory_value, true)}
          sublabel="Valued at historical batch acquisition cost"
          tooltip="Calculated as SUM(quantity_on_hand × purchase_items.unit_cost) across all physical batches (BR-037)."
        />
        <KpiCard
          label="Restock Alerts"
          value={formatNumber(data.summary.low_stock + data.summary.out_of_stock)}
          sublabel={`${data.summary.low_stock} low stock · ${data.summary.out_of_stock} out of stock`}
        />
      </section>

      <Card className="p-5 sm:p-6">
        <SectionHeader
          title="Product Catalog & Stock Balances"
          subtitle="Click any row or eye icon to inspect lot numbers, expiration dates, and FEFO allocation order."
          action={
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter category"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="h-8 rounded-xl border border-hairline-strong bg-surface-subtle px-2.5 text-[12px] text-ink"
              >
                <option value="">All Categories</option>
                {lookups?.categories.map((c) => (
                  <option key={c.category_id} value={c.category_id}>
                    {c.category_name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-8 rounded-xl border border-hairline-strong bg-surface-subtle px-2.5 text-[12px] text-ink"
              >
                <option value="">All Statuses</option>
                <option value="In Stock">In Stock</option>
                <option value="Low Stock">Low Stock</option>
                <option value="Out of Stock">Out of Stock</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>
          }
        />

        <DataTable
          data={data.products}
          columns={columns}
          searchPlaceholder="Search product name, barcode, or manufacturer..."
          exportFilename={`inventory-catalog-${data.reference_date}.csv`}
          pageSize={15}
          onRowClick={inspectBatches}
        />
      </Card>

      {/* Batch FEFO Inspector Modal */}
      <ModalDialog
        open={Boolean(selectedProduct)}
        onOpenChange={(open) => !open && setSelectedProduct(null)}
        title={selectedProduct ? selectedProduct.product_name : "Batches"}
        description={
          selectedProduct
            ? `Barcode ${selectedProduct.barcode} · FEFO priority evaluated as of ${referenceDate}`
            : ""
        }
        maxWidth="max-w-3xl"
      >
        {loadingBatches ? (
          <p className="py-6 text-center text-[13px] text-ink-secondary">Loading batches...</p>
        ) : batches.length === 0 ? (
          <p className="py-6 text-center text-[13px] text-ink-secondary">
            No purchase batches have been recorded for this product yet.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-hairline">
            <table className="w-full text-left text-[12.5px]">
              <thead>
                <tr className="border-b border-hairline bg-surface-subtle text-[11px] uppercase tracking-wider text-ink-tertiary">
                  <th className="px-3 py-2.5">FEFO</th>
                  <th className="px-3 py-2.5">Lot Number</th>
                  <th className="px-3 py-2.5">Supplier</th>
                  <th className="px-3 py-2.5">Expiry Date</th>
                  <th className="px-3 py-2.5 text-right">On Hand / Orig</th>
                  <th className="px-3 py-2.5 text-right">Unit Cost</th>
                  <th className="px-3 py-2.5 text-center">Status</th>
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
                    <td className="px-3 py-2.5 tabular-nums">
                      {b.expiry_date}{" "}
                      <span className="text-[11px] text-ink-tertiary">({b.days_until_expiry}d)</span>
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums font-medium">
                      {b.quantity_on_hand} / {b.purchased_quantity}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{formatTRY(b.unit_cost)}</td>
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
                        {b.quantity_on_hand === 0 ? "Depleted" : b.expiry_status}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </ModalDialog>

      {/* Register / Edit Product Modal */}
      <ModalDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        title={editing ? "Update Product" : "Register New Product"}
        description="Validated and persisted through PostgreSQL least-privilege SECURITY DEFINER functions."
      >
        <form onSubmit={handleSaveProduct} className="space-y-4 text-[13px]">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[12px] font-medium text-ink-secondary">Barcode</label>
              <input
                required
                disabled={Boolean(editing)}
                value={formState.barcode}
                onChange={(e) => setFormState((s) => ({ ...s, barcode: e.target.value }))}
                placeholder="e.g. SYN9000000001"
                className="h-9 w-full rounded-xl border border-hairline-strong bg-surface-subtle px-3 text-ink disabled:opacity-60"
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-medium text-ink-secondary">Selling Price (TRY)</label>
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
            <label className="mb-1 block text-[12px] font-medium text-ink-secondary">Product Name</label>
            <input
              required
              value={formState.product_name}
              onChange={(e) => setFormState((s) => ({ ...s, product_name: e.target.value }))}
              placeholder="e.g. SIM-01 Vitamin D3 Drops"
              className="h-9 w-full rounded-xl border border-hairline-strong bg-surface-subtle px-3 text-ink"
            />
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[12px] font-medium text-ink-secondary">Category</label>
              <select
                required
                value={formState.category_id}
                onChange={(e) => setFormState((s) => ({ ...s, category_id: e.target.value }))}
                className="h-9 w-full rounded-xl border border-hairline-strong bg-surface-subtle px-3 text-ink"
              >
                {lookups?.categories.map((c) => (
                  <option key={c.category_id} value={c.category_id}>
                    {c.category_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-medium text-ink-secondary">Manufacturer</label>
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
              <label className="mb-1 block text-[12px] font-medium text-ink-secondary">Minimum Stock Threshold</label>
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
              <span className="text-[13px] text-ink">Active (eligible for new sales)</span>
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-hairline">
            <Button type="button" variant="secondary" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={submitting}>
              {submitting ? "Saving..." : editing ? "Save Changes" : "Register Product"}
            </Button>
          </div>
        </form>
      </ModalDialog>

      {/* Add Lookup Entity Modal */}
      <ModalDialog
        open={masterOpen}
        onOpenChange={setMasterOpen}
        title="Add Master Lookup Record"
        description="Create a new category, manufacturer, or supplier in PostgreSQL."
      >
        <form onSubmit={handleCreateMaster} className="space-y-4">
          <div>
            <label className="mb-1 block text-[12px] font-medium text-ink-secondary">Entity Type</label>
            <select
              value={masterKind}
              onChange={(e) => setMasterKind(e.target.value as "categories" | "manufacturers" | "suppliers")}
              className="h-9 w-full rounded-xl border border-hairline-strong bg-surface-subtle px-3 text-[13px] text-ink"
            >
              <option value="categories">Category</option>
              <option value="manufacturers">Manufacturer</option>
              <option value="suppliers">Supplier</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[12px] font-medium text-ink-secondary">Name</label>
            <input
              required
              value={masterName}
              onChange={(e) => setMasterName(e.target.value)}
              placeholder="Enter unique name..."
              className="h-9 w-full rounded-xl border border-hairline-strong bg-surface-subtle px-3 text-[13px] text-ink"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setMasterOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={submitting}>
              {submitting ? "Adding..." : "Create"}
            </Button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
