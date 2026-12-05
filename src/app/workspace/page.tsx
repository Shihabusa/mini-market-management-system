"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  BarChart3,
  Bike,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Package,
  Receipt,
  ShoppingBag,
  Truck,
  UserCog,
  Users,
} from "lucide-react";
import type { OrderRow, Product, User } from "@/lib/types";
import { Mark, ease, money } from "@/components/ui";
import OwnerView from "@/components/OwnerView";
import CustomerView from "@/components/CustomerView";
import DeliveryView from "@/components/DeliveryView";

type NavItem = { key: string; label: string; icon: typeof Package };
type Stats = Record<string, any>;

const NAV: Record<string, NavItem[]> = {
  owner: [
    { key: "overview", label: "Ledger", icon: LayoutDashboard },
    { key: "products", label: "Inventory", icon: Package },
    { key: "orders", label: "Orders", icon: ClipboardList },
    { key: "assignment", label: "Dispatch", icon: Truck },
    { key: "reports", label: "Reports", icon: BarChart3 },
    { key: "accounts", label: "Accounts", icon: Users },
  ],
  customer: [
    { key: "shop", label: "Catalogue", icon: ShoppingBag },
    { key: "orders", label: "My orders", icon: Receipt },
    { key: "account", label: "Profile", icon: UserCog },
  ],
  delivery: [
    { key: "queue", label: "Queue", icon: Truck },
    { key: "history", label: "History", icon: ClipboardList },
    { key: "account", label: "Profile", icon: UserCog },
  ],
};

const TITLES: Record<string, Record<string, string>> = {
  owner: {
    overview: "Shop ledger",
    products: "Product & inventory",
    orders: "Order management",
    assignment: "Delivery assignment",
    reports: "Sales & financial reports",
    accounts: "User oversight",
  },
  customer: {
    shop: "Catalogue",
    orders: "Order history & tracking",
    account: "Profile",
  },
  delivery: {
    queue: "Delivery queue",
    history: "Delivery history",
    account: "Profile",
  },
};

export type CartLine = { productId: number; quantity: number };

export default function WorkspacePage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null | "loading">("loading");
  const [view, setView] = useState("overview");
  const [stats, setStats] = useState<Stats | null>(null);
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [flash, setFlash] = useState<{ id: number; text: string; tone: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const flashId = useRef(1);

  useEffect(() => {
    const raw = sessionStorage.getItem("mmms.session");
    if (!raw) {
      setUser(null);
      return;
    }
    try {
      const u = JSON.parse(raw) as User;
      setUser(u);
      setView(NAV[u.role][0].key);
    } catch {
      setUser(null);
    }
  }, []);

  const load = useCallback(
    async (u: User) => {
      const scope = u.role === "owner" ? "owner" : u.role;
      const [s, o, p] = await Promise.all([
        fetch(`/api/stats?role=${u.role}&id=${u.id}`).then((r) => r.json()),
        fetch(`/api/orders?scope=${scope}&id=${u.id}`).then((r) => r.json()),
        fetch(`/api/catalog?all=1`).then((r) => r.json()),
      ]);
      setStats(s);
      setOrders((o.orders ?? []) as OrderRow[]);
      setProducts((p.products ?? []) as Product[]);
    },
    [],
  );

  useEffect(() => {
    if (user && user !== "loading") void load(user);
  }, [user, load]);

  const notify = useCallback((text: string, tone = "vermilion") => {
    const id = flashId.current++;
    setFlash((f) => [...f, { id, text, tone }]);
    setTimeout(() => setFlash((f) => f.filter((x) => x.id !== id)), 7000);
  }, []);

  const refresh = useCallback(async () => {
    if (user && user !== "loading") {
      setBusy(true);
      await load(user);
      setBusy(false);
    }
  }, [user, load]);

  const pushCart = useCallback((productId: number, qty: number, stock: number) => {
    setCart((c) => {
      const found = c.find((l) => l.productId === productId);
      if (!found) return [...c, { productId, quantity: Math.min(qty, stock) }];
      return c.map((l) =>
        l.productId === productId ? { ...l, quantity: Math.min(l.quantity + qty, stock) } : l,
      );
    });
  }, []);

  const setQty = useCallback((productId: number, quantity: number) => {
    setCart((c) => c.map((l) => (l.productId === productId ? { ...l, quantity } : l)));
  }, []);

  const dropLine = useCallback((productId: number) => {
    setCart((c) => c.filter((l) => l.productId !== productId));
  }, []);

  const nav = user && user !== "loading" ? NAV[user.role] : [];

  const tape = useMemo(() => {
    const lines = orders.slice(0, 8).map((o) => ({
      key: `${o.id}:${o.orderStatus}`,
      left: `MM-${String(o.id).padStart(5, "0")}`,
      right: money(o.totalAmount),
      sub: `${o.customerName.split(" ")[0]} · ${o.orderStatus.toUpperCase()}`,
      ok: o.orderStatus === "Delivered",
    }));
    return lines;
  }, [orders]);

  if (user === "loading") {
    return (
      <div className="min-h-screen grid place-items-center">
        <div className="text-center">
          <Mark size={40} />
          <div className="micro text-taupe mt-4">Reading session…</div>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen grid place-items-center px-6">
        <div className="max-w-md text-center">
          <Mark size={44} />
          <h1 className="font-display text-[30px] tracking-tight mt-5">No active session</h1>
          <p className="text-[14px] text-taupe mt-3 leading-[1.6]">
            The workspace is protected by role-based access control. Sign in through the unified portal to be routed to
            your dashboard.
          </p>
          <button className="btn btn-primary mt-6" onClick={() => router.push("/")}>
            Back to login portal
          </button>
        </div>
      </div>
    );
  }

  const cartCount = cart.reduce((a, l) => a + l.quantity, 0);
  const roleLabel = user.role === "owner" ? "Shop Owner" : user.role === "delivery" ? "Delivery Company" : "Customer";

  return (
    <div className="min-h-screen flex">
      {/* ---------- shelf spine ---------- */}
      <aside className="hidden md:flex w-[76px] shrink-0 flex-col items-center bg-ink text-paper sticky top-0 h-screen py-5 z-40">
        <button onClick={() => router.push("/")} title="Home" className="text-paper hover:text-vermilion-light transition-colors">
          <Mark size={30} />
        </button>
        <div className="mt-7 flex-1 flex flex-col gap-1.5 w-full items-center">
          {nav.map((n) => {
            const active = view === n.key;
            const Icon = n.icon;
            return (
              <button
                key={n.key}
                onClick={() => setView(n.key)}
                aria-current={active ? "page" : undefined}
                className={`group relative w-full py-3 grid place-items-center transition-colors ${
                  active ? "text-vermilion" : "text-paper/45 hover:text-paper"
                }`}
              >
                {active && <span className="absolute left-0 top-1 bottom-1 w-[3px] bg-vermilion" />}
                <Icon size={19} strokeWidth={1.9} />
                <span className="micro-sm mt-1.5 text-[8px] tracking-[0.1em]">{n.label.slice(0, 8)}</span>
              </button>
            );
          })}
        </div>
        <button
          onClick={() => {
            sessionStorage.removeItem("mmms.session");
            router.push("/");
          }}
          className="text-paper/50 hover:text-vermilion-light transition-colors p-2"
          title="Sign out"
        >
          <LogOut size={18} />
        </button>
      </aside>

      <div className="flex-1 min-w-0">
        {/* ---------- header ---------- */}
        <header className="sticky top-0 z-30 bg-paper/95 backdrop-blur-sm border-b border-ink/20">
          <div className="awning h-2" />
          <div className="px-4 sm:px-7 py-3 flex items-center justify-between gap-4">
            <div className="min-w-0">
                <div className="micro-sm text-taupe truncate">
                Mini Market / {roleLabel} /{" "}
                <span className="text-vermilion">{TITLES[user.role]?.[view] ?? view}</span>
              </div>
              <div className="font-display text-[17px] leading-tight tracking-tight truncate">
                {user.company ?? user.fullName}
              </div>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              {user.role === "customer" && (
                <span className="hidden sm:inline-flex items-center gap-2 micro border border-ink/25 px-2.5 py-2">
                  <ShoppingBag size={13} /> {cartCount} item{cartCount === 1 ? "" : "s"}
                </span>
              )}
              {busy && <span className="micro text-vermilion animate-pulse">SYNC</span>}
              <span className="hidden sm:inline micro text-taupe">{user.username}</span>
              <button
                onClick={() => {
                  sessionStorage.removeItem("mmms.session");
                  router.push("/");
                }}
                className="btn btn-ghost !py-2 !px-3"
              >
                <LogOut size={13} /> Exit
              </button>
            </div>
          </div>
          {/* mobile nav */}
          <nav className="md:hidden flex overflow-x-auto border-t border-ink/15">
            {nav.map((n) => (
              <button
                key={n.key}
                onClick={() => setView(n.key)}
                className={`micro px-4 py-3 whitespace-nowrap border-r border-ink/12 ${
                  view === n.key ? "bg-ink text-paper" : "text-taupe"
                }`}
              >
                {n.label}
              </button>
            ))}
          </nav>
        </header>

        <div className="flex items-start">
          <main className="flex-1 min-w-0 px-4 sm:px-7 py-7 grain relative">
            <motion.div
              key={view}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.32, ease }}
            >
              {user.role === "owner" && (
                <OwnerView
                  view={view}
                  stats={stats}
                  orders={orders}
                  products={products}
                  user={user}
                  refresh={refresh}
                  notify={notify}
                />
              )}
              {user.role === "customer" && (
                <CustomerView
                  view={view}
                  stats={stats}
                  orders={orders}
                  products={products}
                  user={user}
                  cart={cart}
                  setQty={setQty}
                  dropLine={dropLine}
                  clearCart={() => setCart([])}
                  pushCart={pushCart}
                  refresh={refresh}
                  notify={notify}
                  setAccountView={setView}
                />
              )}
              {user.role === "delivery" && (
                <DeliveryView
                  view={view}
                  stats={stats}
                  orders={orders}
                  user={user}
                  refresh={refresh}
                  notify={notify}
                  reloadUser={(u: User) => {
                    sessionStorage.setItem("mmms.session", JSON.stringify(u));
                    setUser(u);
                  }}
                />
              )}
            </motion.div>
          </main>

          {/* ---------- receipt tape ---------- */}
          <aside className="hidden xl:block w-[300px] shrink-0 border-l border-ink/15 sticky top-[104px] h-[calc(100vh-104px)] p-5 overflow-hidden">
            <div className="micro text-taupe mb-3">Register tape · live</div>
            <div className="tape relative h-[calc(100%-28px)] tape-top tape-bottom overflow-hidden">
              <div className="px-4 pt-7 pb-3 text-center border-b border-dashed border-ink/30 mx-3">
                <div className="font-display text-[15px] tracking-tight">MINI MARKET</div>
                <div className="micro-sm text-taupe mt-1">Transaction journal</div>
              </div>
              <div className="px-5 py-3">
                <AnimatePresence initial={false}>
                  {tape.map((t) => (
                    <motion.div
                      key={t.key}
                      layout
                      initial={{ opacity: 0, y: -18, height: 0 }}
                      animate={{ opacity: 1, y: 0, height: "auto" }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.35, ease }}
                      className="border-b border-dotted border-ink/20 py-2 overflow-hidden"
                    >
                      <div className="flex justify-between font-mono text-[12px]">
                        <span>{t.left}</span>
                        <span className={t.ok ? "text-ledger" : ""}>{t.right}</span>
                      </div>
                      <div className={`micro-sm mt-1 ${t.ok ? "text-ledger" : "text-taupe"}`}>{t.sub}</div>
                    </motion.div>
                  ))}
                </AnimatePresence>
                <AnimatePresence initial={false}>
                  {flash.map((f) => (
                    <motion.div
                      key={f.id}
                      initial={{ opacity: 0, y: -14 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.3, ease }}
                      className={`border-b border-dotted border-ink/20 py-2 font-mono text-[11px] ${
                        f.tone === "ledger" ? "text-ledger" : "text-vermilion"
                      }`}
                    >
                      &gt; {f.text}
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}


