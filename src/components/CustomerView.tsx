"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  ChevronDown,
  Minus,
  Plus,
  Receipt,
  Search,
  ShoppingBag,
  Trash2,
  Truck,
  X,
} from "lucide-react";
import type { OrderRow, Product, User } from "@/lib/types";
import { CATEGORY_IMAGE, ORDER_STAGES, api } from "@/lib/types";
import { Empty, Kpi, Row, SectionHead, StatusPill, Td, Th, ease, money } from "@/components/ui";

type Stats = Record<string, any>;
type CartLine = { productId: number; quantity: number };

type Props = {
  view: string;
  stats: Stats | null;
  orders: OrderRow[];
  products: Product[];
  user: User;
  cart: CartLine[];
  setQty: (productId: number, quantity: number) => void;
  dropLine: (productId: number) => void;
  clearCart: () => void;
  pushCart: (productId: number, qty: number, stock: number) => void;
  refresh: () => Promise<void>;
  notify: (text: string, tone?: string) => void;
  setAccountView: (v: string) => void;
};

const CATEGORIES = ["All", "Groceries", "Dairy", "Snacks", "Beverages"];

export default function CustomerView(props: Props) {
  const { view, stats, orders, products, user, cart, setQty, dropLine, clearCart, pushCart, refresh, notify } = props;
  const customer = stats?.customer ?? {};
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("All");
  const [openCart, setOpenCart] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<any>(null);
  const [openOrder, setOpenOrder] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [checkout, setCheckout] = useState({
    address: user.address ?? "",
    phone: user.phone ?? "",
    method: "Cash on Delivery",
  });
  const [profile, setProfile] = useState({
    fullName: user.fullName,
    email: user.email ?? "",
    phone: user.phone ?? "",
    address: user.address ?? "",
    password: "",
  });

  const shelf = useMemo(
    () =>
      products.filter((p) => {
        if (!p.active) return false;
        if (cat !== "All" && p.category !== cat) return false;
        if (q && !p.productName.toLowerCase().includes(q.toLowerCase())) return false;
        return true;
      }),
    [products, cat, q],
  );

  const lines = cart
    .map((l) => ({ line: l, product: products.find((p) => p.id === l.productId) }))
    .filter((x): x is { line: CartLine; product: Product } => Boolean(x.product));
  const subtotal = lines.reduce((a, x) => a + x.product.price * x.line.quantity, 0);
  const deliveryFee = lines.length ? 250 : 0;
  const cartCount = cart.reduce((a, l) => a + l.quantity, 0);

  async function placeOrder() {
    setError(null);
    if (!lines.length) return;
    setBusy(true);
    try {
      const res = await api<{ ok: boolean; invoice: any; order: OrderRow }>("/api/orders", {
        method: "POST",
        body: JSON.stringify({
          action: "checkout",
          customerId: user.id,
          items: cart.map((l) => ({ productId: l.productId, quantity: l.quantity })),
          address: checkout.address,
          phone: checkout.phone,
          paymentMethod: checkout.method,
        }),
      });
      setReceipt(res.invoice);
      clearCart();
      setOpenCart(false);
      notify(`INVOICE ${res.invoice.invoiceNo} PRINTED`, "ledger");
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Checkout failed.");
    } finally {
      setBusy(false);
    }
  }

  async function cancel(o: OrderRow) {
    setBusy(true);
    try {
      await api("/api/orders", { method: "POST", body: JSON.stringify({ action: "updateStatus", id: o.id, status: "Cancelled" }) });
      notify(`MM-${String(o.id).padStart(5, "0")} CANCELLED`);
      await refresh();
    } catch (e) {
      notify(e instanceof Error ? e.message : "Cancel failed");
    } finally {
      setBusy(false);
    }
  }

  async function saveProfile() {
    setBusy(true);
    try {
      const res = await api<{ user: User }>("/api/auth", {
        method: "POST",
        body: JSON.stringify({
          action: "updateProfile",
          id: user.id,
          fullName: profile.fullName,
          email: profile.email,
          phone: profile.phone,
          address: profile.address,
          password: profile.password || undefined,
        }),
      });
      sessionStorage.setItem("mmms.session", JSON.stringify(res.user));
      notify("PROFILE UPDATED", "ledger");
      setProfile((p) => ({ ...p, password: "" }));
    } catch (e) {
      notify(e instanceof Error ? e.message : "Update failed");
    } finally {
      setBusy(false);
    }
  }

  /* ------------------------------------------------------------------ CATALOGUE */
  if (view === "shop") {
    return (
      <div>
        <SectionHead
          index="B.1"
          title="Catalogue"
          desc="Everything on the shelf, filtered by aisle. Quantities are checked against live stock the moment you add them — and again inside the checkout transaction."
          right={
            <div className="relative">
              <Search size={13} className="absolute left-2 top-1/2 -translate-y-1/2 text-taupe" />
              <input className="field !w-[220px] !pl-7 !py-2" placeholder="Search products…" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
          }
        />

        <div className="grid grid-cols-2 lg:grid-cols-3 gap-x-5 border-y border-ink/20 mb-6">
          <Kpi label="Orders placed" value={customer.totalOrders ?? 0} sub={`${customer.activeOrders ?? 0} in progress`} />
          <Kpi label="Total spend" value={money(customer.totalSpent ?? 0)} tone="vermilion" sub="lifetime, excl. cancelled" />
          <Kpi label="This month" value={money(customer.thisMonth ?? 0)} tone="ledger" sub="rolling 30 days" />
          <Kpi label="In cart now" value={money(subtotal)} tone="amber" sub={`${cartCount} item${cartCount === 1 ? "" : "s"}`} />
        </div>

        <div className="flex flex-wrap items-center gap-2 mb-6">
          {CATEGORIES.map((c) => (
            <button
              key={c}
              onClick={() => setCat(c)}
              className={`micro px-3.5 py-2 border transition-all ${
                cat === c ? "bg-ink text-paper border-ink" : "border-ink/20 text-taupe hover:border-ink hover:text-ink"
              }`}
            >
              {c}
            </button>
          ))}
          <button className="btn btn-primary ml-auto !py-2" onClick={() => setOpenCart(true)}>
            <ShoppingBag size={14} /> Cart · {cartCount}
          </button>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 2xl:grid-cols-4 gap-4 sm:gap-5">
          {shelf.map((p, i) => {
            const inCart = cart.find((l) => l.productId === p.id)?.quantity ?? 0;
            const out = p.stockQuantity === 0;
            const low = !out && p.stockQuantity <= p.threshold;
            return (
              <motion.article
                key={p.id}
                initial={{ opacity: 0, y: 16, clipPath: "inset(0 0 100% 0)" }}
                animate={{ opacity: 1, y: 0, clipPath: "inset(0 0 0% 0)" }}
                transition={{ delay: Math.min(i * 0.04, 0.4), duration: 0.4, ease }}
                className={`group relative border bg-kraft overflow-hidden ${out ? "opacity-60" : "border-ink/18 hover:border-ink"}`}
              >
                <div className="relative aspect-[5/4] overflow-hidden">
                  <img
                    src={p.image ?? CATEGORY_IMAGE[p.category]}
                    alt={p.productName}
                    className={`h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.06] ${
                      out ? "grayscale" : "saturate-[0.9]"
                    }`}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-ink/85 via-ink/15 to-transparent" />
                  <div className="absolute top-2.5 right-2.5 bg-vermilion text-white px-2.5 py-1.5 rotate-[-2.5deg] shadow-[3px_3px_0_rgba(23,21,15,0.45)]">
                    <span className="font-mono text-[15px] font-bold tracking-tight">{money(p.price)}</span>
                  </div>
                  <div className="absolute bottom-0 left-0 right-0 p-3">
                    <div className="font-display text-[14.5px] leading-[1.15] text-paper tracking-tight">{p.productName}</div>
                    <div className="micro-sm text-paper/65 mt-1">
                      {p.unit} · {p.category}
                    </div>
                  </div>
                </div>

                <div className="p-3">
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span
                      className={`micro-sm px-1.5 py-1 ${
                        out ? "bg-vermilion/15 text-vermilion" : low ? "bg-amber/18 text-amber" : "bg-ledger/15 text-ledger"
                      }`}
                    >
                      {out ? "OUT OF STOCK" : `${p.stockQuantity} LEFT`}
                    </span>
                    <span className="micro-sm text-taupe">EXP {p.expiryDate?.slice(5) ?? "—"}</span>
                  </div>

                  {out ? (
                    <button className="btn btn-ghost w-full !py-2 opacity-60 cursor-not-allowed" disabled>
                      Unavailable
                    </button>
                  ) : inCart ? (
                    <div className="flex items-stretch border border-ink">
                      <button className="px-3 hover:bg-ink hover:text-paper transition-colors" onClick={() => setQty(p.id, Math.max(0, inCart - 1))} aria-label="Decrease">
                        <Minus size={13} />
                      </button>
                      <div className="flex-1 grid place-items-center font-mono text-[13px] border-x border-ink">{inCart}</div>
                      <button
                        className="px-3 hover:bg-ink hover:text-paper transition-colors disabled:opacity-40"
                        onClick={() => setQty(p.id, Math.min(p.stockQuantity, inCart + 1))}
                        disabled={inCart >= p.stockQuantity}
                        aria-label="Increase"
                      >
                        <Plus size={13} />
                      </button>
                    </div>
                  ) : (
                    <button className="btn btn-dark w-full !py-2" onClick={() => pushCart(p.id, 1, p.stockQuantity)}>
                      <Plus size={13} /> Add to cart
                    </button>
                  )}
                </div>
              </motion.article>
            );
          })}
        </div>
        {!shelf.length && <Empty title="Nothing on this shelf" note="Try a different aisle or clear your search." />}

        {/* ---------- cart drawer ---------- */}
        <AnimatePresence>
          {openCart && (
            <>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 bg-ink/55 z-40"
                onClick={() => setOpenCart(false)}
              />
              <motion.aside
                initial={{ x: "100%" }}
                animate={{ x: 0 }}
                exit={{ x: "100%" }}
                transition={{ type: "tween", duration: 0.32, ease }}
                className="fixed right-0 top-0 bottom-0 w-full sm:w-[440px] bg-paper-2 z-50 border-l-2 border-ink flex flex-col"
                role="dialog"
                aria-label="Shopping cart"
              >
                <div className="awning h-2 shrink-0" />
                <div className="flex items-center justify-between px-5 py-4 border-b border-ink/20 shrink-0">
                  <div>
                    <div className="font-display text-[17px] tracking-tight">Basket</div>
                    <div className="micro-sm text-taupe">{cartCount} item(s) · live stock check</div>
                  </div>
                  <button onClick={() => setOpenCart(false)} className="p-2 hover:text-vermilion" aria-label="Close basket">
                    <X size={18} />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto px-5">
                  {lines.map(({ line, product }) => (
                    <div key={product.id} className="py-4 border-b border-dashed border-ink/25">
                      <div className="flex gap-3">
                        <img src={product.image ?? CATEGORY_IMAGE[product.category]} alt="" className="w-14 h-14 object-cover border border-ink/15" />
                        <div className="flex-1 min-w-0">
                          <div className="text-[13.5px] font-medium leading-tight">{product.productName}</div>
                          <div className="micro-sm text-taupe mt-1">{money(product.price)} each</div>
                          <div className="flex items-center gap-2 mt-2.5">
                            <div className="flex items-stretch border border-ink/40">
                              <button className="px-2.5 hover:bg-ink hover:text-paper transition-colors" onClick={() => setQty(product.id, Math.max(0, line.quantity - 1))} aria-label="Decrease">
                                <Minus size={12} />
                              </button>
                              <span className="px-3 grid place-items-center font-mono text-[12.5px] border-x border-ink/40">{line.quantity}</span>
                              <button
                                className="px-2.5 hover:bg-ink hover:text-paper transition-colors disabled:opacity-40"
                                onClick={() => setQty(product.id, Math.min(product.stockQuantity, line.quantity + 1))}
                                disabled={line.quantity >= product.stockQuantity}
                                aria-label="Increase"
                              >
                                <Plus size={12} />
                              </button>
                            </div>
                            <button className="text-taupe hover:text-vermilion transition-colors p-1" onClick={() => dropLine(product.id)} aria-label="Remove line">
                              <Trash2 size={14} />
                            </button>
                          </div>
                          {line.quantity >= product.stockQuantity && (
                            <div className="micro-sm text-amber mt-1.5">Only {product.stockQuantity} in stock</div>
                          )}
                        </div>
                        <div className="font-mono text-[13px] text-right">{money(product.price * line.quantity)}</div>
                      </div>
                    </div>
                  ))}
                  {!lines.length && <Empty title="Your basket is empty" note="Add something from the shelf to begin an order." />}
                </div>

                <div className="shrink-0 border-t border-ink/25 px-5 py-4">
                  <div className="flex justify-between font-mono text-[13px] py-1">
                    <span className="text-taupe">Subtotal</span>
                    <span>{money(subtotal)}</span>
                  </div>
                  <div className="flex justify-between font-mono text-[13px] py-1">
                    <span className="text-taupe">Delivery fee</span>
                    <span>{money(deliveryFee)}</span>
                  </div>
                  <div className="flex justify-between items-end border-t border-ink mt-2 pt-2.5">
                    <span className="micro">Payable</span>
                    <span className="font-display text-[26px] tracking-[-0.03em]">{money(subtotal + deliveryFee)}</span>
                  </div>

                  <AnimatePresence>
                    {placing && (
                      <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                        <div className="pt-4 space-y-3">
                          <label className="block">
                            <span className="micro-sm text-taupe">Delivery address</span>
                            <input className="field" value={checkout.address} onChange={(e) => setCheckout({ ...checkout, address: e.target.value })} />
                          </label>
                          <label className="block">
                            <span className="micro-sm text-taupe">Contact number</span>
                            <input className="field" value={checkout.phone} onChange={(e) => setCheckout({ ...checkout, phone: e.target.value })} />
                          </label>
                          <div className="grid grid-cols-2 gap-2">
                            {["Cash on Delivery", "Digital Payment"].map((m) => (
                              <button
                                key={m}
                                type="button"
                                onClick={() => setCheckout({ ...checkout, method: m })}
                                className={`micro border px-2 py-2.5 transition-colors ${
                                  checkout.method === m ? "bg-ink text-paper border-ink" : "border-ink/25 text-taupe hover:border-ink"
                                }`}
                              >
                                {m === "Cash on Delivery" ? "COD" : "Digital"}
                              </button>
                            ))}
                          </div>
                          {error && <div className="border-l-4 border-vermilion bg-vermilion/8 px-3 py-2 text-[12.5px] text-vermilion-dark">{error}</div>}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  <div className="flex gap-2 mt-4">
                    {!placing ? (
                      <button className="btn btn-primary flex-1" disabled={!lines.length} onClick={() => setPlacing(true)}>
                        Checkout
                      </button>
                    ) : (
                      <>
                        <button className="btn btn-ghost" onClick={() => setPlacing(false)}>
                          Back
                        </button>
                        <button className="btn btn-primary flex-1" disabled={busy || !lines.length} onClick={placeOrder}>
                          {busy ? "Placing…" : `Place order · ${money(subtotal + deliveryFee)}`}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </motion.aside>
            </>
          )}
        </AnimatePresence>

        {/* ---------- receipt ---------- */}
        <AnimatePresence>
          {receipt && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-ink/65 z-50 grid place-items-center p-4"
              onClick={() => setReceipt(null)}
            >
              <motion.div
                initial={{ y: -40, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: 20, opacity: 0 }}
                transition={{ duration: 0.4, ease }}
                className="tape w-full max-w-[360px] max-h-[88vh] overflow-y-auto tape-top tape-bottom px-6 py-7"
                onClick={(e) => e.stopPropagation()}
                role="dialog"
                aria-label="Order receipt"
              >
                <div className="text-center">
                  <div className="font-display text-[18px] tracking-tight">MINI MARKET</div>
                  <div className="micro-sm text-taupe mt-1">42 Brookfield High Street</div>
                  <div className="micro-sm text-taupe mt-0.5">Invoice {receipt.invoiceNo}</div>
                </div>
                <div className="border-t border-dashed border-ink/35 my-4" />
                {receipt.lines.map((l: any, i: number) => (
                  <div key={i} className="flex justify-between font-mono text-[12px] py-1.5 border-b border-dotted border-ink/20">
                    <span className="truncate pr-2">
                      {l.quantity} × {l.name}
                    </span>
                    <span>{money(l.subTotal)}</span>
                  </div>
                ))}
                <div className="border-t border-dashed border-ink/35 my-4" />
                <div className="flex justify-between font-mono text-[12px] py-1">
                  <span className="text-taupe">Subtotal</span>
                  <span>{money(receipt.subtotal)}</span>
                </div>
                <div className="flex justify-between font-mono text-[12px] py-1">
                  <span className="text-taupe">Delivery</span>
                  <span>{money(receipt.deliveryFee)}</span>
                </div>
                <div className="flex justify-between items-end border-t border-ink mt-2 pt-3">
                  <span className="micro">Total</span>
                  <span className="font-display text-[28px] tracking-[-0.03em]">{money(receipt.total)}</span>
                </div>
                <div className="micro-sm text-taupe mt-3 leading-[1.9]">
                  PAID BY {receipt.paymentMethod.toUpperCase()}
                  <br />
                  SHIP TO {receipt.address}
                  <br />
                  {new Date(receipt.placedAt).toLocaleString("en-GB")}
                </div>
                <div className="border-t border-dashed border-ink/35 my-4" />
                <div className="micro-sm text-center text-taupe leading-[1.9]">
                  STOCK DEDUCTED FROM INVENTORY
                  <br />
                  STATUS: PENDING OWNER APPROVAL
                  <br />──── THANK YOU ────
                </div>
                <button className="btn btn-dark w-full mt-5" onClick={() => setReceipt(null)}>
                  <Check size={14} /> Done
                </button>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  /* ------------------------------------------------------------------ ORDERS */
  if (view === "orders") {
    const sorted = [...orders].sort((a, b) => +new Date(b.orderDate) - +new Date(a.orderDate));
    return (
      <div>
        <SectionHead
          index="B.2"
          title="Order history & tracking"
          desc="Track each order through Pending → Confirmed → Out for Delivery → Delivered, reopen any invoice, and cancel while the order is still Pending."
          right={
            <button className="btn btn-ghost !py-2" onClick={() => props.setAccountView("shop")}>
              <ShoppingBag size={13} /> Order again
            </button>
          }
        />

        <div className="grid grid-cols-2 lg:grid-cols-3 gap-x-5 border-y border-ink/20 mb-8">
          <Kpi label="Total orders" value={customer.totalOrders ?? 0} sub="lifetime" />
          <Kpi label="In progress" value={customer.activeOrders ?? 0} tone="amber" sub="awaiting handover" />
          <Kpi label="Delivered" value={orders.filter((o) => o.orderStatus === "Delivered").length} tone="ledger" sub="completed" />
          <Kpi label="Total spent" value={money(customer.totalSpent ?? 0)} tone="vermilion" sub="excluding cancelled" />
          <Kpi label="Last order" value={customer.lastOrderAt ? new Date(customer.lastOrderAt).toLocaleDateString("en-GB", { day: "2-digit", month: "short" }) : "—"} sub="most recent" />
        </div>

        <div className="space-y-4">
          {sorted.map((o, i) => {
            const stageIdx = ORDER_STAGES.indexOf(o.orderStatus as any);
            const cancelled = ["Cancelled", "Rejected", "Delivery Failed"].includes(o.orderStatus);
            const open = openOrder === o.id;
            return (
              <motion.article
                key={o.id}
                initial={{ opacity: 0, y: 14, clipPath: "inset(0 0 100% 0)" }}
                animate={{ opacity: 1, y: 0, clipPath: "inset(0 0 0% 0)" }}
                transition={{ delay: Math.min(i * 0.05, 0.3), duration: 0.4, ease }}
                className="border border-ink/20 bg-paper-2"
              >
                <div className="p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-[13px]">MM-{String(o.id).padStart(5, "0")}</span>
                        <StatusPill status={o.orderStatus} />
                      </div>
                      <div className="micro-sm text-taupe mt-2">
                        {new Date(o.orderDate).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })} ·{" "}
                        {o.paymentMethod}
                      </div>
                      <div className="text-[13px] text-taupe mt-1.5 max-w-[52ch] leading-[1.5]">{o.deliveryAddress}</div>
                      {o.failReason && <div className="micro-sm text-vermilion mt-1.5">REASON: {o.failReason}</div>}
                    </div>
                    <div className="text-right">
                      <div className="font-display text-[24px] tracking-[-0.03em]">{money(o.totalAmount)}</div>
                      <div className="micro-sm text-taupe">{o.items.length} line(s)</div>
                      <div className="flex gap-2 mt-3 justify-end">
                        {o.orderStatus === "Pending" && (
                          <button className="btn btn-ghost !py-1.5 !px-3" disabled={busy} onClick={() => cancel(o)}>
                            Cancel order
                          </button>
                        )}
                        <button className="btn btn-dark !py-1.5 !px-3" onClick={() => setOpenOrder(open ? null : o.id)}>
                          <Receipt size={12} /> Invoice
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* tracker */}
                  <div className="mt-5 pt-4 border-t border-dashed border-ink/25">
                    {cancelled ? (
                      <div className="flex items-center gap-2 micro text-vermilion">
                        <X size={13} /> {o.orderStatus.toUpperCase()}
                        <span className="text-taupe normal-case tracking-normal font-sans text-[12.5px]">
                          {o.orderStatus === "Cancelled" ? "— cancelled before approval, stock returned to shelf." : "— stopped by the shop."}
                        </span>
                      </div>
                    ) : (
                      <div className="flex items-center">
                        {["Pending", "Confirmed", "Out for Delivery", "Delivered"].map((s, idx) => {
                          const reached = stageIdx >= [0, 1, 3, 4][idx];
                          return (
                            <div key={s} className="flex-1 flex items-center last:flex-none">
                              <div className="flex flex-col items-center gap-1.5">
                                <span
                                  className={`h-2.5 w-2.5 rounded-full transition-colors ${
                                    reached ? "bg-vermilion" : "bg-kraft-2"
                                  }`}
                                />
                                <span className={`micro-sm whitespace-nowrap ${reached ? "text-ink" : "text-taupe-2"}`}>{s}</span>
                              </div>
                              {idx < 3 && <div className={`flex-1 h-px mx-1.5 mb-4 ${stageIdx >= [0, 1, 3, 4][idx + 1] ? "bg-vermilion" : "bg-kraft-2"}`} />}
                            </div>
                          );
                        })}
                      </div>
                    )}
                    {o.partnerCompany && (
                      <div className="micro-sm text-taupe mt-3 flex items-center gap-1.5">
                        <Truck size={12} /> RIDER: {o.partnerCompany} · {o.partnerName}
                      </div>
                    )}
                  </div>

                  <AnimatePresence>
                    {open && (
                      <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                        <div className="mt-4 pt-4 border-t border-ink/20">
                          <table className="w-full">
                            <thead>
                              <tr>
                                <Th>Item</Th>
                                <Th align="right">Qty</Th>
                                <Th align="right">Unit</Th>
                                <Th align="right">Subtotal</Th>
                              </tr>
                            </thead>
                            <tbody>
                              {o.items.map((it) => (
                                <Row key={it.detailId}>
                                  <Td>{it.productName}</Td>
                                  <Td mono align="right">
                                    {it.quantity}
                                  </Td>
                                  <Td mono align="right">
                                    {money(it.unitPrice)}
                                  </Td>
                                  <Td mono align="right">
                                    {money(it.subTotal)}
                                  </Td>
                                </Row>
                              ))}
                              <tr className="border-t border-ink">
                                <Td mono align="right">
                                  <span className="micro text-taupe">TOTAL</span>
                                </Td>
                                <Td> </Td>
                                <Td> </Td>
                                <Td mono align="right">
                                  <strong>{money(o.totalAmount)}</strong>
                                </Td>
                              </tr>
                            </tbody>
                          </table>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </motion.article>
            );
          })}
        </div>
        {!sorted.length && <Empty title="No orders yet" note="Your first order will appear here with a live status tracker." />}
      </div>
    );
  }

  /* ------------------------------------------------------------------ PROFILE */
  return (
    <div>
      <SectionHead index="B.3" title="Profile management" desc="Update your contact number, default delivery address, email or password." />
      <div className="grid lg:grid-cols-[1.1fr_0.9fr] gap-9">
        <div className="border border-ink/20 bg-paper-2 p-5 sm:p-6">
          <div className="grid sm:grid-cols-2 gap-4">
            <label className="block sm:col-span-2">
              <span className="micro-sm text-taupe">Full name</span>
              <input className="field" value={profile.fullName} onChange={(e) => setProfile({ ...profile, fullName: e.target.value })} />
            </label>
            <label className="block">
              <span className="micro-sm text-taupe">Email</span>
              <input className="field" value={profile.email} onChange={(e) => setProfile({ ...profile, email: e.target.value })} />
            </label>
            <label className="block">
              <span className="micro-sm text-taupe">Contact number</span>
              <input className="field" value={profile.phone} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} />
            </label>
            <label className="block sm:col-span-2">
              <span className="micro-sm text-taupe">Default delivery address</span>
              <input className="field" value={profile.address} onChange={(e) => setProfile({ ...profile, address: e.target.value })} />
            </label>
            <label className="block sm:col-span-2">
              <span className="micro-sm text-taupe">New password (leave blank to keep current)</span>
              <input className="field" type="password" value={profile.password} onChange={(e) => setProfile({ ...profile, password: e.target.value })} placeholder="••••••••" />
            </label>
          </div>
          <div className="mt-6 flex items-center gap-3">
            <button className="btn btn-primary" disabled={busy} onClick={saveProfile}>
              <Check size={14} /> Save profile
            </button>
            <span className="micro text-taupe">username: {user.username}</span>
          </div>
        </div>

        <aside>
          <div className="border border-ink/20 p-5 bg-kraft/50">
            <div className="micro text-taupe">Account</div>
            <div className="font-display text-[26px] tracking-tight mt-1.5">{user.fullName}</div>
            <div className="micro-sm text-taupe mt-1.5">ROLE · CUSTOMER</div>
            <dl className="mt-4 space-y-2.5 text-[13px]">
              <div className="flex justify-between border-b border-dotted border-ink/25 pb-2">
                <dt className="text-taupe">Status</dt>
                <dd className="text-ledger">{user.status}</dd>
              </div>
              <div className="flex justify-between border-b border-dotted border-ink/25 pb-2">
                <dt className="text-taupe">Orders</dt>
                <dd className="font-mono">{customer.totalOrders ?? 0}</dd>
              </div>
              <div className="flex justify-between border-b border-dotted border-ink/25 pb-2">
                <dt className="text-taupe">Lifetime spend</dt>
                <dd className="font-mono">{money(customer.totalSpent ?? 0)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-taupe">Member since</dt>
                <dd className="font-mono">{new Date(user.joinedAt).toLocaleDateString("en-GB")}</dd>
              </div>
            </dl>
          </div>
          <div className="mt-5 flex items-start gap-2 text-[12.5px] text-taupe leading-[1.6]">
            <ChevronDown size={14} className="mt-0.5 shrink-0" />
            Passwords are re-hashed before storage; the session lives only in this browser tab.
          </div>
        </aside>
      </div>
    </div>
  );
}
