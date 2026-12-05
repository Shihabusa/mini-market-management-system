"use client";

import { Fragment, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { AlertTriangle, Check, Pencil, Plus, Search, Trash2, X, Truck, Ban } from "lucide-react";
import type { OrderRow, Product, User } from "@/lib/types";
import { CATEGORY_IMAGE } from "@/lib/types";
import { Empty, Kpi, Row, SectionHead, StatusPill, Td, Th, ease, money } from "@/components/ui";
import { api } from "@/lib/types";

type Stats = Record<string, any>;

type Props = {
  view: string;
  stats: Stats | null;
  orders: OrderRow[];
  products: Product[];
  user: User;
  refresh: () => Promise<void>;
  notify: (text: string, tone?: string) => void;
};

const CATEGORIES = ["Groceries", "Dairy", "Snacks", "Beverages"];

export default function OwnerView({ view, stats, orders, products, user, refresh, notify }: Props) {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("All");
  const [lowOnly, setLowOnly] = useState(false);
  const [editing, setEditing] = useState<Partial<Product> | null>(null);
  const [statusFilter, setStatusFilter] = useState("All");
  const [expanded, setExpanded] = useState<number | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const owner = stats?.owner ?? {};
  const filtered = useMemo(() => {
    return products.filter((p) => {
      if (cat !== "All" && p.category !== cat) return false;
      if (lowOnly && p.stockQuantity > p.threshold) return false;
      if (q && !`${p.productName} ${p.category}`.toLowerCase().includes(q.toLowerCase())) return false;
      return true;
    });
  }, [products, q, cat, lowOnly]);

  const pending = orders.filter((o) => o.orderStatus === "Pending");
  const dispatchable = orders.filter((o) => o.orderStatus === "Confirmed" && !o.deliveryId);

  async function run(key: string, fn: () => Promise<void>) {
    setBusyKey(key);
    try {
      await fn();
    } catch (e) {
      notify(e instanceof Error ? e.message : "Action failed", "vermilion");
    } finally {
      setBusyKey(null);
    }
  }

  async function setStatus(o: OrderRow, status: string, extra: Record<string, unknown> = {}) {
    await run(`st-${o.id}`, async () => {
      await api("/api/orders", {
        method: "POST",
        body: JSON.stringify({ action: "updateStatus", id: o.id, status, ...extra }),
      });
      notify(`MM-${String(o.id).padStart(5, "0")} → ${status.toUpperCase()}`, status === "Rejected" ? "vermilion" : "ledger");
      await refresh();
    });
  }

  async function saveProduct() {
    if (!editing) return;
    await run("save-product", async () => {
      const payload = {
        productName: editing.productName,
        category: editing.category,
        price: Number(editing.price) / 100,
        stockQuantity: Number(editing.stockQuantity),
        expiryDate: editing.expiryDate ?? "",
        unit: editing.unit,
        threshold: Number(editing.threshold ?? 10),
        image: editing.image ?? CATEGORY_IMAGE[editing.category ?? "Groceries"],
      };
      if (editing.id) {
        await api("/api/catalog", { method: "PUT", body: JSON.stringify({ id: editing.id, ...payload }) });
        notify(`UPDATED · ${editing.productName?.toUpperCase()}`);
      } else {
        await api("/api/catalog", { method: "POST", body: JSON.stringify(payload) });
        notify(`NEW SKU · ${String(editing.productName).toUpperCase()}`);
      }
      setEditing(null);
      await refresh();
    });
  }

  async function removeProduct(p: Product) {
    await run(`del-${p.id}`, async () => {
      await api(`/api/catalog?id=${p.id}`, { method: "DELETE" });
      notify(`DISCONTINUED · ${p.productName.toUpperCase()}`);
      await refresh();
    });
  }

  /* ------------------------------------------------ OVERVIEW */
  if (view === "overview") {
    const series = (owner.series ?? []) as { day: string; revenue: number; orders: number }[];
    const max = Math.max(1, ...series.map((s) => s.revenue));
    return (
      <div>
        <SectionHead
          index="A.1"
          title="Shop ledger"
          desc="Live position of the store: revenue, stock health, order pipeline and rider availability — recomputed from the database on every refresh."
          right={
            <span className="micro text-taupe">
              {new Date().toLocaleDateString("en-GB", { weekday: "long", day: "2-digit", month: "long" })}
            </span>
          }
        />

        <div className="grid grid-cols-2 lg:grid-cols-3 gap-x-5 border-y border-ink/20 mb-9">
          <Kpi label="Revenue · today" value={money(owner.revenueToday ?? 0)} tone="vermilion" sub={`${owner.ordersToday ?? 0} orders`} />
          <Kpi label="Revenue · month" value={money(owner.revenueMonth ?? 0)} sub={`${owner.ordersMonth ?? 0} orders`} />
          <Kpi label="Open orders" value={owner.openOrders ?? 0} tone="amber" sub={`${owner.pendingOrders ?? 0} awaiting approval`} />
          <Kpi label="Active products" value={owner.activeProductCount ?? 0} sub={`${products.length} SKUs total`} />
          <Kpi label="Low stock alerts" value={(owner.lowStock ?? []).length} tone={(owner.lowStock ?? []).length ? "vermilion" : "ledger"} sub="at or below threshold" />
          <Kpi label="Active partners" value={(owner.partners ?? []).filter((p: any) => p.available && p.status === "active").length} tone="ledger" sub={`${(owner.partners ?? []).length} registered`} />
        </div>

        <div className="grid lg:grid-cols-[1.5fr_1fr] gap-8">
          <section>
            <div className="flex items-baseline justify-between mb-3">
              <h3 className="font-display text-[17px] tracking-tight">Recent sales</h3>
              <span className="micro text-taupe">Last 8 transactions</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr>
                    <Th>Order</Th>
                    <Th>Customer</Th>
                    <Th>Method</Th>
                    <Th align="right">Amount</Th>
                    <Th>Status</Th>
                  </tr>
                </thead>
                <tbody>
                  {(owner.recentSales ?? []).map((s: any, i: number) => (
                    <Row key={s.id} i={i}>
                      <Td mono>MM-{String(s.id).padStart(5, "0")}</Td>
                      <Td>{s.customer}</Td>
                      <Td>
                        <span className="micro-sm text-taupe">{s.method}</span>
                      </Td>
                      <Td mono align="right">
                        {money(s.amount)}
                      </Td>
                      <Td>
                        <StatusPill status={s.status} />
                      </Td>
                    </Row>
                  ))}
                </tbody>
              </table>
              {!(owner.recentSales ?? []).length && <Empty title="No sales recorded yet" />}
            </div>

            <div className="mt-9">
              <div className="flex items-baseline justify-between mb-3">
                <h3 className="font-display text-[17px] tracking-tight">Revenue · last 14 days</h3>
                <span className="micro text-taupe">Peak {money(max)}</span>
              </div>
              <div className="flex items-end gap-1.5 h-[140px] border-b border-ink/30">
                {series.map((s, i) => (
                  <motion.div
                    key={s.day}
                    initial={{ height: 0 }}
                    animate={{ height: `${Math.max(3, (s.revenue / max) * 100)}%` }}
                    transition={{ delay: i * 0.03, duration: 0.45, ease }}
                    className={`flex-1 relative group ${s.revenue ? "bg-ink" : "bg-kraft-2"}`}
                    title={`${s.day} · ${money(s.revenue)} · ${s.orders} orders`}
                  >
                    <span className="absolute -top-6 left-1/2 -translate-x-1/2 micro-sm text-vermilion opacity-0 group-hover:opacity-100 whitespace-nowrap transition-opacity">
                      {money(s.revenue)}
                    </span>
                  </motion.div>
                ))}
              </div>
              <div className="flex justify-between micro-sm text-taupe mt-2">
                <span>{series[0]?.day.slice(5)}</span>
                <span>today</span>
              </div>
            </div>
          </section>

          <aside className="space-y-7">
            <div className="border border-vermilion/40 bg-vermilion/6 p-4">
              <div className="flex items-center gap-2 text-vermilion">
                <AlertTriangle size={15} />
                <span className="micro">Low stock · below threshold</span>
              </div>
              <ul className="mt-3 divide-y divide-ink/12">
                {(owner.lowStock ?? []).slice(0, 7).map((p: Product) => (
                  <li key={p.id} className="flex items-center justify-between py-2 gap-3">
                    <span className="text-[13px] truncate">{p.productName}</span>
                    <span className="font-mono text-[12px] whitespace-nowrap">
                      <span className={p.stockQuantity === 0 ? "text-vermilion" : "text-amber"}>{p.stockQuantity}</span>
                      <span className="text-taupe"> / {p.threshold}</span>
                    </span>
                  </li>
                ))}
                {!(owner.lowStock ?? []).length && <li className="text-[13px] text-taupe py-2">All shelves healthy.</li>}
              </ul>
            </div>

            <div className="border border-ink/20 bg-kraft/50 p-4">
              <span className="micro text-taupe">Expiring within 14 days</span>
              <ul className="mt-3 divide-y divide-ink/12">
                {(owner.expiringSoon ?? []).slice(0, 6).map((p: Product) => (
                  <li key={p.id} className="flex items-center justify-between py-2 gap-3">
                    <span className="text-[13px] truncate">{p.productName}</span>
                    <span className="font-mono text-[12px] text-amber">{p.expiryDate}</span>
                  </li>
                ))}
                {!(owner.expiringSoon ?? []).length && <li className="text-[13px] text-taupe py-2">No near-dated stock.</li>}
              </ul>
            </div>

            <div className="border border-ink/20 p-4">
              <span className="micro text-taupe">Delivery partners</span>
              <ul className="mt-3 divide-y divide-ink/12">
                {(owner.partners ?? []).map((p: any) => (
                  <li key={p.id} className="flex items-center justify-between py-2.5 gap-3">
                    <div className="min-w-0">
                      <div className="text-[13px] truncate">{p.company ?? p.fullName}</div>
                      <div className="micro-sm text-taupe">{p.status === "pending" ? "awaiting approval" : p.phone}</div>
                    </div>
                    <span
                      className={`micro-sm px-2 py-1 ${
                        p.status === "pending"
                          ? "bg-amber/15 text-amber"
                          : p.available
                            ? "bg-ledger/15 text-ledger"
                            : "bg-ink/10 text-taupe"
                      }`}
                    >
                      {p.status === "pending" ? "PENDING" : p.available ? "AVAILABLE" : "BUSY"}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </aside>
        </div>
      </div>
    );
  }

  /* ------------------------------------------------ PRODUCTS */
  if (view === "products") {
    return (
      <div>
        <SectionHead
          index="A.2"
          title="Product & inventory"
          desc="Add products with price, stock, expiry date and image; update quantities and prices; discontinue items without breaking historical order lines."
          right={
            <>
              <div className="relative">
                <Search size={13} className="absolute left-2 top-1/2 -translate-y-1/2 text-taupe" />
                <input
                  className="field !w-[190px] !pl-7 !py-2"
                  placeholder="Search product…"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                />
              </div>
              <select className="field !w-[130px] !py-2" value={cat} onChange={(e) => setCat(e.target.value)}>
                <option>All</option>
                {CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
              <button className={`btn ${lowOnly ? "btn-dark" : "btn-ghost"} !py-2`} onClick={() => setLowOnly((v) => !v)}>
                Low stock
              </button>
              <button className="btn btn-primary !py-2" onClick={() => setEditing({ category: "Groceries", threshold: 10, price: 0, stockQuantity: 0 })}>
                <Plus size={14} /> New product
              </button>
            </>
          }
        />

        {editing && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-6 border-2 border-ink bg-paper-2 p-5 shadow-[6px_6px_0_rgba(23,21,15,0.14)]"
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-[16px] tracking-tight">
                {editing.id ? `Edit · ${editing.productName}` : "Add new product"}
              </h3>
              <button onClick={() => setEditing(null)} className="text-taupe hover:text-vermilion" aria-label="Close">
                <X size={17} />
              </button>
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <label className="block sm:col-span-2 lg:col-span-1">
                <span className="micro-sm text-taupe">Product name</span>
                <input className="field" value={editing.productName ?? ""} onChange={(e) => setEditing({ ...editing, productName: e.target.value })} />
              </label>
              <label className="block">
                <span className="micro-sm text-taupe">Category</span>
                <select className="field" value={editing.category} onChange={(e) => setEditing({ ...editing, category: e.target.value })}>
                  {CATEGORIES.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="micro-sm text-taupe">Unit</span>
                <input className="field" value={editing.unit ?? ""} placeholder="pack" onChange={(e) => setEditing({ ...editing, unit: e.target.value })} />
              </label>
              <label className="block">
                <span className="micro-sm text-taupe">Unit price ($)</span>
                <input className="field" type="number" step="0.01" min="0" value={editing.price ?? 0} onChange={(e) => setEditing({ ...editing, price: Number(e.target.value) })} />
              </label>
              <label className="block">
                <span className="micro-sm text-taupe">Stock quantity</span>
                <input className="field" type="number" min="0" value={editing.stockQuantity ?? 0} onChange={(e) => setEditing({ ...editing, stockQuantity: Number(e.target.value) })} />
              </label>
              <label className="block">
                <span className="micro-sm text-taupe">Low-stock threshold</span>
                <input className="field" type="number" min="1" value={editing.threshold ?? 10} onChange={(e) => setEditing({ ...editing, threshold: Number(e.target.value) })} />
              </label>
              <label className="block">
                <span className="micro-sm text-taupe">Expiry date</span>
                <input className="field" type="date" value={editing.expiryDate ?? ""} onChange={(e) => setEditing({ ...editing, expiryDate: e.target.value })} />
              </label>
              <div className="flex items-end gap-3">
                <button className="btn btn-primary flex-1" onClick={saveProduct} disabled={busyKey === "save-product"}>
                  <Check size={14} /> {editing.id ? "Save changes" : "Create product"}
                </button>
              </div>
            </div>
          </motion.div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full border-collapse min-w-[840px]">
            <thead>
              <tr>
                <Th>SKU</Th>
                <Th>Product</Th>
                <Th>Category</Th>
                <Th align="right">Price</Th>
                <Th align="right">Stock</Th>
                <Th align="center">Threshold</Th>
                <Th>Expiry</Th>
                <Th align="right">Actions</Th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((p, i) => (
                <Row key={p.id} i={i}>
                  <Td mono>{String(p.id).padStart(4, "0")}</Td>
                  <Td>
                    <div className="flex items-center gap-3">
                      <img
                        src={p.image ?? CATEGORY_IMAGE[p.category]}
                        alt=""
                        className="h-9 w-9 object-cover border border-ink/20 grayscale-[35%]"
                      />
                      <div>
                        <div className="font-medium">{p.productName}</div>
                        <div className="micro-sm text-taupe">{p.unit}</div>
                      </div>
                    </div>
                  </Td>
                  <Td>
                    <span className="micro text-taupe">{p.category}</span>
                  </Td>
                  <Td mono align="right">
                    {money(p.price)}
                  </Td>
                  <Td mono align="right">
                    <span className={p.stockQuantity === 0 ? "text-vermilion" : p.stockQuantity <= p.threshold ? "text-amber" : ""}>
                      {p.stockQuantity}
                    </span>
                  </Td>
                  <Td mono align="center">
                    <span className="text-taupe">{p.threshold}</span>
                  </Td>
                  <Td mono>
                    <span className={!p.active ? "text-taupe line-through" : ""}>{p.expiryDate ?? "—"}</span>
                  </Td>
                  <Td align="right">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        className="p-1.5 border border-ink/20 hover:border-ink hover:bg-ink/5 transition-colors"
                        onClick={() => setEditing({ ...p, price: p.price })}
                        aria-label={`Edit ${p.productName}`}
                      >
                        <Pencil size={13} />
                      </button>
                      <button
                        className="p-1.5 border border-ink/20 hover:border-vermilion hover:text-vermilion transition-colors disabled:opacity-40"
                        onClick={() => removeProduct(p)}
                        disabled={busyKey === `del-${p.id}`}
                        aria-label={`Discontinue ${p.productName}`}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </Td>
                </Row>
              ))}
            </tbody>
          </table>
          {!filtered.length && <Empty title="No products match this filter" note="Clear the search box or switch the category filter." />}
        </div>
      </div>
    );
  }

  /* ------------------------------------------------ ORDERS */
  if (view === "orders") {
    const statuses = ["All", "Pending", "Confirmed", "Picked Up", "Out for Delivery", "Delivered", "Rejected", "Cancelled"];
    const list = orders.filter((o) => statusFilter === "All" || o.orderStatus === statusFilter);
    return (
      <div>
        <SectionHead
          index="A.3"
          title="Order management"
          desc="Incoming orders are checked against live stock before approval. Confirming publishes the order to the dispatch board; rejecting returns reserved items to the shelf."
          right={
            <div className="flex flex-wrap gap-1.5">
              {statuses.map((s) => (
                <button
                  key={s}
                  onClick={() => setStatusFilter(s)}
                  className={`micro-sm px-2.5 py-1.5 border transition-colors ${
                    statusFilter === s ? "bg-ink text-paper border-ink" : "border-ink/20 text-taupe hover:border-ink/50"
                  }`}
                >
                  {s}
                  {s === "Pending" && pending.length ? ` (${pending.length})` : ""}
                </button>
              ))}
            </div>
          }
        />

        <div className="overflow-x-auto">
          <table className="w-full border-collapse min-w-[880px]">
            <thead>
              <tr>
                <Th>Order</Th>
                <Th>Date</Th>
                <Th>Customer</Th>
                <Th>Items</Th>
                <Th align="right">Payable</Th>
                <Th>Status</Th>
                <Th>Rider</Th>
                <Th align="right">Approval</Th>
              </tr>
            </thead>
            <tbody>
              {list.map((o, i) => (
                <Fragment key={o.id}>
                  <Row i={i}>
                    <Td mono>
                      <button className="text-vermilion underline underline-offset-2" onClick={() => setExpanded(expanded === o.id ? null : o.id)}>
                        MM-{String(o.id).padStart(5, "0")}
                      </button>
                    </Td>
                    <Td mono>
                      <span className="text-taupe">{new Date(o.orderDate).toLocaleDateString("en-GB", { day: "2-digit", month: "short" })}</span>
                    </Td>
                    <Td>{o.customerName}</Td>
                    <Td mono>
                      {o.items.reduce((a, it) => a + it.quantity, 0)} ×
                      <span className="text-taupe"> {o.items[0]?.productName ?? ""}</span>
                    </Td>
                    <Td mono align="right">
                      {money(o.totalAmount)}
                      <div className="micro-sm text-taupe">{o.paymentMethod === "Cash on Delivery" ? "COD" : "DIGITAL"}</div>
                    </Td>
                    <Td>
                      <StatusPill status={o.orderStatus} />
                    </Td>
                    <Td>
                      <span className="micro-sm text-taupe">{o.partnerCompany ?? "unassigned"}</span>
                    </Td>
                    <Td align="right">
                      <div className="flex items-center justify-end gap-1.5">
                        {o.orderStatus === "Pending" && (
                          <>
                            <button
                              className="btn btn-dark !py-1.5 !px-2.5 disabled:opacity-50"
                              disabled={busyKey === `st-${o.id}`}
                              onClick={() => setStatus(o, "Confirmed")}
                            >
                              <Check size={12} /> Confirm
                            </button>
                            <button className="btn btn-ghost !py-1.5 !px-2.5" onClick={() => setStatus(o, "Rejected")}>
                              <Ban size={12} /> Reject
                            </button>
                          </>
                        )}
                        {o.orderStatus !== "Pending" && <span className="micro-sm text-taupe">—</span>}
                      </div>
                    </Td>
                  </Row>
                  {expanded === o.id && (
                    <tr className="bg-kraft/60 border-b border-ink/15">
                      <td colSpan={8} className="px-4 py-4">
                        <div className="grid sm:grid-cols-2 gap-5">
                          <div>
                            <div className="micro text-taupe mb-2">Line items</div>
                            <table className="w-full">
                              <tbody>
                                {o.items.map((it) => (
                                  <tr key={it.detailId} className="border-b border-dotted border-ink/20">
                                    <td className="py-1.5 text-[13px]">{it.productName}</td>
                                    <td className="py-1.5 font-mono text-[12px] text-taupe text-right">{it.quantity} × {money(it.unitPrice)}</td>
                                    <td className="py-1.5 font-mono text-[12px] text-right">{money(it.subTotal)}</td>
                                  </tr>
                                ))}
                                <tr>
                                  <td className="py-1.5 micro text-taupe">Delivery fee</td>
                                  <td />
                                  <td className="py-1.5 font-mono text-[12px] text-right">{money(o.deliveryFee)}</td>
                                </tr>
                              </tbody>
                            </table>
                          </div>
                          <div className="text-[13px] leading-[1.7]">
                            <div className="micro text-taupe mb-2">Delivery</div>
                            {o.deliveryAddress}
                            <br />
                            <span className="font-mono">{o.phone}</span>
                            <div className="micro text-taupe mt-3">Status timeline</div>
                            <div className="font-mono text-[12px] text-taupe">
                              PLACED {new Date(o.orderDate).toLocaleString("en-GB")}
                              {o.pickedUpAt && <><br />PICKED UP {new Date(o.pickedUpAt).toLocaleString("en-GB")}</>}
                              {o.deliveredAt && <><br />DELIVERED {new Date(o.deliveredAt).toLocaleString("en-GB")}</>}
                              {o.failReason && <><br /><span className="text-vermilion">FAILED · {o.failReason}</span></>}
                            </div>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
          {!list.length && <Empty title="No orders with that status" note="Orders appear here as soon as a customer checks out." />}
        </div>
      </div>
    );
  }

  /* ------------------------------------------------ DISPATCH */
  if (view === "assignment") {
    const partners = (owner.partners ?? []) as any[];
    return (
      <div>
        <SectionHead
          index="A.4"
          title="Delivery assignment"
          desc="Confirmed orders wait here until a rider is allocated. Only partners flagged Available and approved by the owner can receive new work."
          right={<span className="micro text-taupe">{dispatchable.length} awaiting rider</span>}
        />

        <div className="grid lg:grid-cols-[1.3fr_1fr] gap-8">
          <div>
            <div className="micro text-taupe mb-3">Confirmed · unassigned</div>
            <div className="space-y-3">
              {dispatchable.map((o) => (
                <motion.div
                  key={o.id}
                  layout
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="border border-ink/20 bg-paper-2 p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="font-mono text-[13px]">MM-{String(o.id).padStart(5, "0")}</div>
                      <div className="text-[14px] font-medium mt-0.5">{o.customerName}</div>
                      <div className="text-[12.5px] text-taupe leading-[1.5] mt-1 max-w-[46ch]">{o.deliveryAddress}</div>
                      <div className="font-mono text-[12px] text-taupe mt-1">{o.phone}</div>
                    </div>
                    <div className="text-right">
                      <div className="font-display text-[22px] tracking-tight">{money(o.totalAmount)}</div>
                      <div className="micro-sm text-taupe">{o.paymentMethod === "Cash on Delivery" ? "COLLECT CASH" : "PREPAID"}</div>
                    </div>
                  </div>
                  <div className="mt-3 pt-3 border-t border-dashed border-ink/25 flex flex-wrap gap-1.5">
                    {partners
                      .filter((p) => p.status === "active" && p.available)
                      .map((p) => (
                        <button
                          key={p.id}
                          className="btn btn-ghost !py-1.5 !px-3 hover:!bg-ink hover:!text-paper"
                          disabled={busyKey === `as-${o.id}`}
                          onClick={() =>
                            run(`as-${o.id}`, async () => {
                              await api("/api/orders", {
                                method: "POST",
                                body: JSON.stringify({ action: "updateStatus", id: o.id, status: "Confirmed", deliveryId: p.id }),
                              });
                              notify(`MM-${String(o.id).padStart(5, "0")} → ${String(p.company ?? p.fullName).toUpperCase()}`, "ledger");
                              await refresh();
                            })
                          }
                        >
                          <Truck size={12} /> {p.company ?? p.fullName}
                        </button>
                      ))}
                    {!partners.some((p) => p.status === "active" && p.available) && (
                      <span className="micro text-vermilion">No partner is currently available — toggle a rider to Available.</span>
                    )}
                  </div>
                </motion.div>
              ))}
              {!dispatchable.length && <Empty title="Nothing waiting for dispatch" note="Confirmed orders appear here the moment the owner approves them." />}
            </div>
          </div>

          <aside>
            <div className="micro text-taupe mb-3">Partner roster</div>
            <div className="divide-y divide-ink/15 border-y border-ink/20">
              {partners.map((p) => (
                <div key={p.id} className="py-3.5 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[13.5px] font-medium truncate">{p.company ?? p.fullName}</div>
                    <div className="micro-sm text-taupe mt-1">{p.fullName} · {p.phone}</div>
                    <div className="micro-sm text-taupe mt-1">
                      {(orders.filter((o) => o.deliveryId === p.id && o.orderStatus !== "Delivered").length)} active job(s)
                    </div>
                  </div>
                  <span
                    className={`micro-sm px-2 py-1 shrink-0 ${
                      p.status === "pending"
                        ? "bg-amber/15 text-amber"
                        : p.available
                          ? "bg-ledger/15 text-ledger"
                          : "bg-ink/10 text-taupe"
                    }`}
                  >
                    {p.status === "pending" ? "PENDING" : p.available ? "AVAILABLE" : "BUSY"}
                  </span>
                </div>
              ))}
            </div>
            <p className="text-[12.5px] text-taupe mt-4 leading-[1.6]">
              Delivery partners set their own availability from their dashboard. Pending accounts cannot sign in until
              approved under <span className="text-ink">Accounts</span>.
            </p>
          </aside>
        </div>
      </div>
    );
  }

  /* ------------------------------------------------ REPORTS */
  if (view === "reports") return <Reports orders={orders} notify={notify} />;

  /* ------------------------------------------------ ACCOUNTS */
  if (view === "accounts") {
    const customers = (owner.customers ?? []) as any[];
    const partners = (owner.partners ?? []) as any[];
    const spendOf = (id: number) =>
      orders.filter((o) => o.customerId === id && !["Cancelled", "Rejected"].includes(o.orderStatus)).reduce((a, o) => a + o.totalAmount, 0);

    return (
      <div>
        <SectionHead
          index="A.6"
          title="User oversight"
          desc="Registered customers, their lifetime spend, and approval control over delivery company accounts."
        />
        <div className="grid lg:grid-cols-2 gap-9">
          <div>
            <div className="micro text-taupe mb-3">Customers · {customers.length}</div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr>
                    <Th>Name</Th>
                    <Th>Contact</Th>
                    <Th align="right">Orders</Th>
                    <Th align="right">Lifetime</Th>
                  </tr>
                </thead>
                <tbody>
                  {customers.map((c, i) => (
                    <Row key={c.id} i={i}>
                      <Td>
                        <div className="font-medium">{c.fullName}</div>
                        <div className="micro-sm text-taupe">@{c.username}</div>
                      </Td>
                      <Td>
                        <div className="font-mono text-[12px]">{c.phone}</div>
                        <div className="text-[12px] text-taupe truncate max-w-[26ch]">{c.address}</div>
                      </Td>
                      <Td mono align="right">
                        {orders.filter((o) => o.customerId === c.id).length}
                      </Td>
                      <Td mono align="right">
                        {money(spendOf(c.id))}
                      </Td>
                    </Row>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div>
            <div className="micro text-taupe mb-3">Delivery companies · {partners.length}</div>
            <div className="space-y-3">
              {partners.map((p) => (
                <div key={p.id} className="border border-ink/20 bg-paper-2 p-4 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="text-[14px] font-medium">{p.company ?? p.fullName}</div>
                    <div className="micro-sm text-taupe mt-1">
                      {p.email} · {p.phone}
                    </div>
                    <div className="micro-sm text-taupe mt-1">registered {new Date(p.joinedAt).toLocaleDateString("en-GB")}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    {p.status === "pending" ? (
                      <>
                        <button
                          className="btn btn-primary !py-1.5 !px-3"
                          onClick={() =>
                            run(`ap-${p.id}`, async () => {
                              await api("/api/auth", { method: "POST", body: JSON.stringify({ action: "approvePartner", id: p.id, status: "active" }) });
                              notify(`${String(p.company ?? p.fullName).toUpperCase()} APPROVED`, "ledger");
                              await refresh();
                            })
                          }
                        >
                          <Check size={12} /> Approve
                        </button>
                        <button
                          className="btn btn-ghost !py-1.5 !px-3"
                          onClick={() =>
                            run(`rj-${p.id}`, async () => {
                              await api("/api/auth", { method: "POST", body: JSON.stringify({ action: "approvePartner", id: p.id, status: "suspended" }) });
                              notify(`${String(p.company ?? p.fullName).toUpperCase()} REJECTED`);
                              await refresh();
                            })
                          }
                        >
                          Reject
                        </button>
                      </>
                    ) : (
                      <>
                        <span className={`micro-sm px-2 py-1 ${p.available ? "bg-ledger/15 text-ledger" : "bg-ink/10 text-taupe"}`}>
                          {p.available ? "AVAILABLE" : "BUSY"}
                        </span>
                        <button
                          className="btn btn-ghost !py-1.5 !px-3"
                          onClick={() =>
                            run(`sp-${p.id}`, async () => {
                              await api("/api/auth", {
                                method: "POST",
                                body: JSON.stringify({ action: "approvePartner", id: p.id, status: p.status === "suspended" ? "active" : "suspended" }),
                              });
                              notify(`ACCOUNT ${p.status === "suspended" ? "REINSTATED" : "SUSPENDED"}`);
                              await refresh();
                            })
                          }
                        >
                          {p.status === "suspended" ? "Reinstate" : "Suspend"}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
        <p className="mt-8 text-[12.5px] text-taupe leading-[1.6] max-w-[70ch]">
          Owner accounts are provisioned by the administrator only — the registration module deliberately excludes the
          Shop Owner role.
        </p>
        <span className="sr-only">{user.username}</span>
      </div>
    );
  }

  return null;
}

/* ------------------------------------------------ REPORTS */
function Reports({ orders, notify }: { orders: OrderRow[]; notify: (t: string, e?: string) => void }) {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [category, setCategory] = useState("All");

  const rows = useMemo(() => {
    return orders.filter((o) => {
      const k = new Date(o.orderDate).toISOString().slice(0, 10);
      if (from && k < from) return false;
      if (to && k > to) return false;
      if (category !== "All" && !o.items.some((i) => i.category === category)) return false;
      return true;
    });
  }, [orders, from, to, category]);

  const gross = rows.filter((o) => !["Cancelled", "Rejected", "Delivery Failed"].includes(o.orderStatus)).reduce((a, o) => a + o.totalAmount, 0);
  const fees = rows.reduce((a, o) => a + o.deliveryFee, 0);
  const byCat: Record<string, number> = {};
  for (const o of rows) {
    if (["Cancelled", "Rejected"].includes(o.orderStatus)) continue;
    for (const it of o.items) byCat[it.category] = (byCat[it.category] ?? 0) + it.subTotal;
  }
  const catMax = Math.max(1, ...Object.values(byCat));
  const aov = rows.length ? Math.round(gross / rows.length) : 0;

  return (
    <div>
      <SectionHead
        index="A.5"
        title="Sales & financial reports"
        desc="Filter transactions by date range and category. Totals exclude cancelled and rejected orders; delivery fees are reported separately."
        right={
          <>
            <label className="flex items-center gap-2">
              <span className="micro text-taupe">From</span>
              <input type="date" className="field !w-[150px] !py-1.5" value={from} onChange={(e) => setFrom(e.target.value)} />
            </label>
            <label className="flex items-center gap-2">
              <span className="micro text-taupe">To</span>
              <input type="date" className="field !w-[150px] !py-1.5" value={to} onChange={(e) => setTo(e.target.value)} />
            </label>
            <select className="field !w-[130px] !py-1.5" value={category} onChange={(e) => setCategory(e.target.value)}>
              <option>All</option>
              {CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <button className="btn btn-ghost !py-1.5" onClick={() => notify(`REPORT REGENERATED · ${rows.length} TRANSACTIONS`)}>
              Generate
            </button>
          </>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-x-5 border-y border-ink/20 mb-8">
        <Kpi label="Gross sales" value={money(gross)} tone="vermilion" sub={`${rows.length} transactions`} />
        <Kpi label="Avg. order value" value={money(aov)} sub="gross ÷ transactions" />
        <Kpi label="Delivery fees" value={money(fees)} tone="ledger" sub="charged to customers" />
        <Kpi label="Est. net to shop" value={money(gross - fees)} tone="amber" sub="gross less delivery fees" />
      </div>

      <div className="grid lg:grid-cols-[1fr_1.4fr] gap-9">
        <div>
          <div className="micro text-taupe mb-4">Sales by category</div>
          <div className="space-y-4">
            {CATEGORIES.map((c) => (
              <div key={c}>
                <div className="flex justify-between items-baseline">
                  <span className="text-[13px]">{c}</span>
                  <span className="font-mono text-[13px]">{money(byCat[c] ?? 0)}</span>
                </div>
                <div className="h-2.5 bg-kraft-2 mt-1.5">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${((byCat[c] ?? 0) / catMax) * 100}%` }}
                    transition={{ duration: 0.5, ease }}
                    className="h-full bg-vermilion"
                  />
                </div>
              </div>
            ))}
            {!Object.keys(byCat).length && <p className="text-[13px] text-taupe">No transactions in this window.</p>}
          </div>
          <div className="mt-8 border border-ink/20 p-4 bg-kraft/50">
            <div className="micro text-taupe">Period total</div>
            <div className="font-display text-[34px] tracking-[-0.03em] mt-1">{money(gross)}</div>
            <div className="micro-sm text-taupe mt-1">{from || "inception"} → {to || "today"} · {category}</div>
          </div>
        </div>

        <div>
          <div className="micro text-taupe mb-3">Transactions</div>
          <div className="overflow-x-auto max-h-[560px] overflow-y-auto">
            <table className="w-full border-collapse">
              <thead className="sticky top-0 bg-paper">
                <tr>
                  <Th>Ref</Th>
                  <Th>Date</Th>
                  <Th>Customer</Th>
                  <Th>Category mix</Th>
                  <Th align="right">Total</Th>
                  <Th>Status</Th>
                </tr>
              </thead>
              <tbody>
                {rows.map((o, i) => (
                  <Row key={o.id} i={i}>
                    <Td mono>MM-{String(o.id).padStart(5, "0")}</Td>
                    <Td mono>{new Date(o.orderDate).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "2-digit" })}</Td>
                    <Td>{o.customerName}</Td>
                    <Td>
                      <span className="micro text-taupe">
                        {[...new Set(o.items.map((it) => it.category))].join(" · ")}
                      </span>
                    </Td>
                    <Td mono align="right">
                      {money(o.totalAmount)}
                    </Td>
                    <Td>
                      <StatusPill status={o.orderStatus} />
                    </Td>
                  </Row>
                ))}
              </tbody>
            </table>
            {!rows.length && <Empty title="No transactions in this window" note="Widen the date range or pick a different category." />}
          </div>
        </div>
      </div>
    </div>
  );
}
