"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { ArrowRight, Loader2, ShieldCheck, Store, Bike, User as UserIcon } from "lucide-react";
import { api, type Role, type User } from "@/lib/types";

type Sale = { id: number; customer: string; date: string; amount: number; status: string };

const ROLES: { id: Role; label: string; hint: string; icon: typeof Store }[] = [
  { id: "owner", label: "Shop Owner", hint: "Inventory · orders · reports", icon: Store },
  { id: "customer", label: "Customer", hint: "Browse · cart · track", icon: UserIcon },
  { id: "delivery", label: "Delivery Co.", hint: "Pickup · drop · cash collect", icon: Bike },
];

const DEMO: Record<Role, [string, string]> = {
  owner: ["owner", "owner123"],
  customer: ["amelia", "demo1234"],
  delivery: ["swiftcart", "demo1234"],
};

const ease = [0.2, 0.8, 0.3, 1] as const;

export default function LoginPortal() {
  const router = useRouter();
  const [role, setRole] = useState<Role>("owner");
  const [mode, setMode] = useState<"signin" | "register">("signin");
  const [form, setForm] = useState({ username: "", password: "", fullName: "", email: "", phone: "", address: "", company: "" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sales, setSales] = useState<Sale[]>([]);
  const [todayTotal, setTodayTotal] = useState(0);
  const [clock, setClock] = useState("");

  useEffect(() => {
    const tick = () =>
      setClock(
        new Date().toLocaleString("en-GB", {
          day: "2-digit",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        }),
      );
    tick();
    const t = setInterval(tick, 30000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    fetch("/api/stats?role=owner")
      .then((r) => r.json())
      .then((d) => {
        setSales((d?.owner?.recentSales ?? []) as Sale[]);
        setTodayTotal((d?.owner?.revenueToday ?? 0) as number);
      })
      .catch(() => undefined);
  }, []);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const payload =
        mode === "signin"
          ? { action: "login", username: form.username, password: form.password, role }
          : {
              action: "register",
              role,
              fullName: form.fullName,
              username: form.username,
              email: form.email,
              password: form.password,
              phone: form.phone,
              address: form.address,
              company: form.company,
            };
      const res = await api<{ ok: boolean; user: User }>("/api/auth", { method: "POST", body: JSON.stringify(payload) });
      sessionStorage.setItem("mmms.session", JSON.stringify(res.user));
      router.push("/workspace");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  function useDemo() {
    const [u, p] = DEMO[role];
    setForm((f) => ({ ...f, username: u, password: p }));
    setMode("signin");
  }

  const tapeLines = useMemo(() => {
    const money = (c: number) => "$" + (c / 100).toFixed(2);
    return sales.slice(0, 7).map((s) => ({
      left: `ORD-${String(s.id).padStart(4, "0")}`,
      right: money(s.amount),
      sub: `${s.customer.split(" ")[0]} · ${s.status}`,
    }));
  }, [sales]);

  return (
    <div className="min-h-screen flex flex-col">
      {/* awning */}
      <header className="sticky top-0 z-50">
        <div className="h-11 bg-ink text-paper flex items-center justify-between px-4 sm:px-6">
          <div className="flex items-baseline gap-3">
            <span className="font-display text-[15px] tracking-tight">MINI&nbsp;MARKET</span>
            <span className="micro-sm text-taupe-2 hidden sm:inline">Management System · MMMS 1.0</span>
          </div>
          <nav className="flex items-center gap-4">
            <a href="/setup/bn" className="bn text-[12px] text-vermilion-light hover:text-paper transition-colors">
              বাংলা গাইড
            </a>
            <a href="/setup" className="micro-sm text-paper/70 hover:text-vermilion-light transition-colors">
              Setup&nbsp;Guide
            </a>
            <a href="/workspace" className="micro-sm text-paper/70 hover:text-vermilion-light transition-colors">
              Open&nbsp;Workspace
            </a>
          </nav>
        </div>
        <div className="awning h-3" />
      </header>

      <main className="grid lg:grid-cols-[1.08fr_0.92fr] flex-1">
        {/* ---------------- portal ---------------- */}
        <section className="order-2 lg:order-1 relative grain px-5 sm:px-10 lg:px-14 py-10 lg:py-14">
          <div className="max-w-[640px]">
            <div className="flex items-center gap-3 mb-7">
              <span className="bg-vermilion text-white micro px-2.5 py-1.5 rotate-[-1.5deg] inline-block">
                Role-based access
              </span>
              <span className="micro text-taupe">SQL&nbsp;Server · C#&nbsp;WinForms · PostgreSQL&nbsp;demo</span>
            </div>

            <h1 className="font-display leading-[0.86] tracking-[-0.035em] text-[clamp(36px,5.4vw,76px)] break-words">
              {["MINI MARKET", "MANAGEMENT", "SYSTEM"].map((line, i) => (
                <motion.span
                  key={line}
                  className="block"
                  initial={{ y: 26, opacity: 0, clipPath: "inset(0 0 100% 0)" }}
                  animate={{ y: 0, opacity: 1, clipPath: "inset(0 0 0% 0)" }}
                  transition={{ delay: 0.06 * i, duration: 0.55, ease }}
                >
                  {i === 2 ? <span className="text-vermilion">{line}</span> : line}
                </motion.span>
              ))}
            </h1>

            <p className="mt-6 max-w-[52ch] text-[15px] leading-relaxed text-ink-soft">
              One counter, three workspaces. Inventory and pricing, online ordering with live stock deduction, and
              delivery logistics — routed from a single login by role.
            </p>

            {/* ---- form panel ---- */}
            <motion.div
              initial={{ y: 22, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.24, duration: 0.5, ease }}
              className="mt-9 bg-paper-2 border border-ink/15 shadow-[6px_6px_0_rgba(23,21,15,0.12)]"
            >
              <div className="flex items-stretch border-b border-ink/15">
                {(["signin", "register"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      setMode(m);
                      setError(null);
                    }}
                    className={`micro flex-1 py-3.5 transition-colors ${
                      mode === m ? "bg-ink text-paper" : "text-taupe hover:text-ink"
                    }`}
                  >
                    {m === "signin" ? "Sign in" : "Create account"}
                  </button>
                ))}
                <div className="hidden sm:flex items-center px-4 micro-sm text-taupe-2">MMMS/AUTH</div>
              </div>

              <form onSubmit={submit} className="p-5 sm:p-7">
                {/* role selector */}
                <p className="micro text-taupe mb-2.5">1 — Select your role</p>
                <div role="radiogroup" aria-label="Account role" className="grid grid-cols-3 gap-2 mb-6">
                  {ROLES.map((r) => {
                    const active = role === r.id;
                    const Icon = r.icon;
                    return (
                      <button
                        key={r.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => setRole(r.id)}
                        className={`text-left p-3 border transition-all duration-150 ${
                          active
                            ? "border-vermilion bg-vermilion/8 shadow-[3px_3px_0_var(--color-ink)]"
                            : "border-ink/18 hover:border-ink/45 hover:bg-ink/4"
                        }`}
                      >
                        <Icon size={16} strokeWidth={2} className={active ? "text-vermilion" : "text-taupe"} />
                        <div className="mt-2.5 font-semibold text-[13px] leading-tight">{r.label}</div>
                        <div className="mt-1 micro-sm text-taupe leading-[1.5] hidden sm:block">{r.hint}</div>
                      </button>
                    );
                  })}
                </div>

                <p className="micro text-taupe mb-2.5">
                  {mode === "signin" ? "2 — Credentials" : "2 — Your details"}
                </p>

                <div className="space-y-4">
                  {mode === "register" && (
                    <label className="block">
                      <span className="micro-sm text-taupe">Full name</span>
                      <input className="field" value={form.fullName} onChange={set("fullName")} placeholder="Amelia Hart" required />
                    </label>
                  )}

                  <div className="grid sm:grid-cols-2 gap-4">
                    <label className="block">
                      <span className="micro-sm text-taupe">{mode === "signin" ? "Username / email" : "Username"}</span>
                      <input
                        className="field"
                        value={form.username}
                        onChange={set("username")}
                        placeholder={mode === "signin" ? "owner" : "3–24 chars, e.g. jamie.k"}
                        autoComplete="username"
                        required
                      />
                    </label>
                    <label className="block">
                      <span className="micro-sm text-taupe">Password</span>
                      <input
                        className="field"
                        type="password"
                        value={form.password}
                        onChange={set("password")}
                        placeholder="••••••••"
                        autoComplete={mode === "signin" ? "current-password" : "new-password"}
                        required
                      />
                    </label>
                  </div>

                  {mode === "register" && (
                    <>
                      <div className="grid sm:grid-cols-2 gap-4">
                        <label className="block">
                          <span className="micro-sm text-taupe">Email</span>
                          <input className="field" type="email" value={form.email} onChange={set("email")} placeholder="you@mail.com" />
                        </label>
                        <label className="block">
                          <span className="micro-sm text-taupe">Phone</span>
                          <input className="field" value={form.phone} onChange={set("phone")} placeholder="+1 415 000 0000" />
                        </label>
                      </div>
                      <label className="block">
                        <span className="micro-sm text-taupe">Default delivery address</span>
                        <input className="field" value={form.address} onChange={set("address")} placeholder="218 Larkspur Lane, Brookfield" />
                      </label>
                      {role === "delivery" && (
                        <label className="block">
                          <span className="micro-sm text-taupe">Company / rider name</span>
                          <input className="field" value={form.company} onChange={set("company")} placeholder="SwiftCart Logistics" required />
                        </label>
                      )}
                      <p className="micro-sm text-taupe leading-[1.7]">
                        {role === "delivery"
                          ? "Delivery accounts are created as PENDING until the shop owner approves them."
                          : "Customer accounts activate immediately."}
                      </p>
                    </>
                  )}
                </div>

                {error && (
                  <div className="mt-5 border-l-4 border-vermilion bg-vermilion/8 px-4 py-3 text-[13px] text-vermilion-dark">
                    {error}
                  </div>
                )}

                <div className="mt-7 flex flex-wrap items-center gap-3">
                  <button className="btn btn-primary" disabled={busy} type="submit">
                    {busy ? <Loader2 size={15} className="animate-spin" /> : <ShieldCheck size={15} />}
                    {mode === "signin" ? `Enter as ${ROLES.find((r) => r.id === role)!.label}` : "Register"}
                    <ArrowRight size={14} />
                  </button>
                  <button className="btn btn-ghost" type="button" onClick={useDemo}>
                    Use demo login
                  </button>
                </div>

                <div className="mt-6 pt-5 border-t border-dashed border-ink/25 flex flex-wrap gap-x-7 gap-y-2">
                  {ROLES.map((r) => (
                    <span key={r.id} className="micro-sm text-taupe">
                      <span className="text-ink">{DEMO[r.id][0]}</span> / {DEMO[r.id][1]}{" "}
                      <span className="text-taupe-2">({r.label})</span>
                    </span>
                  ))}
                </div>
              </form>
            </motion.div>

            {/* role summary strip */}
            <div className="mt-9 grid sm:grid-cols-3 border-t border-ink/20">
              {[
                ["A", "Shop Owner", "Product CRUD, order approval, rider assignment, sales & category reports, account oversight."],
                ["B", "Customer", "Catalog search, stock-validated cart, COD/digital checkout, live tracker, cancellations."],
                ["C", "Delivery Co.", "Pickup queue, status updates, COD collection, availability toggle, delivery log."],
              ].map(([k, title, body]) => (
                <div key={k} className="py-5 sm:pr-6 sm:border-r border-ink/15 last:border-r-0 sm:pl-5 first:pl-0">
                  <span className="font-display text-vermilion text-[13px]">{k}</span>
                  <div className="mt-1.5 font-semibold text-[13px]">{title}</div>
                  <p className="mt-1 text-[12.5px] leading-[1.55] text-taupe">{body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ---------------- image + receipt tape ---------------- */}
        <section className="order-1 lg:order-2 relative min-h-[300px] lg:min-h-full bg-ink overflow-hidden">
          <img
            src="images/hero-counter.jpg"
            alt="The checkout counter of a small corner grocery, daylight raking across the register"
            className="absolute inset-0 h-full w-full object-cover object-center opacity-90"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-ink/70 via-ink/25 to-ink/85" />
          <div
            className="absolute inset-0 opacity-25 mix-blend-color"
            style={{ background: "linear-gradient(160deg,#E0451C 0%, transparent 60%)" }}
          />

          {/* receipt tape */}
          <motion.aside
            initial={{ y: -40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.3, duration: 0.7, ease }}
            className="hidden lg:block absolute right-7 top-8 bottom-8 w-[302px]"
            aria-hidden
          >
            <div className="tape h-full flex flex-col tape-top tape-bottom">
              <div className="px-5 pt-7 pb-4 text-center">
                <div className="font-display text-[17px] tracking-tight">MINI MARKET</div>
                <div className="micro-sm text-taupe mt-1">42 Brookfield High Street</div>
                <div className="micro-sm text-taupe mt-0.5">VAT 88-4471 · REG 01</div>
              </div>
              <div className="border-t border-dashed border-ink/30 mx-4" />
              <div className="px-5 py-3 flex justify-between micro text-ink-soft">
                <span>{clock}</span>
                <span className="text-vermilion">OPEN</span>
              </div>
              <div className="border-t border-dashed border-ink/30 mx-4" />

              <div className="px-5 pt-4 pb-2 flex justify-between micro">
                <span className="text-taupe">Order</span>
                <span className="text-taupe">Amount</span>
              </div>

              <div className="px-5 flex-1 overflow-hidden">
                {tapeLines.map((l, i) => (
                  <motion.div
                    key={l.left}
                    initial={{ y: 16, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    transition={{ delay: 0.5 + i * 0.09, duration: 0.4, ease }}
                    className="py-2 border-b border-dotted border-ink/20"
                  >
                    <div className="flex justify-between font-mono text-[12px]">
                      <span>{l.left}</span>
                      <span>{l.right}</span>
                    </div>
                    <div className="micro-sm text-taupe-2 mt-0.5">{l.sub}</div>
                  </motion.div>
                ))}
                {!tapeLines.length && (
                  <div className="micro text-taupe-2 py-6 text-center">· waiting for register ·</div>
                )}
              </div>

              <div className="px-5 py-4 border-t border-ink/60">
                <div className="flex justify-between items-end">
                  <span className="micro text-taupe">Today</span>
                  <span className="font-display text-[26px] tracking-tight">
                    ${(todayTotal / 100).toFixed(2)}
                  </span>
                </div>
                <div className="mt-3 micro-sm text-taupe text-center leading-[1.9]">
                  ────── THANK YOU ──────
                  <br />
                  RBAC · PENDING → CONFIRMED → OUT → DELIVERED
                </div>
              </div>
            </div>
          </motion.aside>

          <div className="absolute left-5 bottom-5 lg:left-8 lg:bottom-8 max-w-[300px]">
            <span className="micro bg-paper text-ink px-2 py-1.5 inline-block">Fig. 1 — The counter</span>
            <p className="mt-3 text-paper/80 text-[13px] leading-[1.6]">
              Everything the system models happens right here: the shelf, the receipt, the rider at the door.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
