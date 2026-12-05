"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { Check, MapPin, Phone, PackageCheck, XCircle, Banknote, Power } from "lucide-react";
import type { OrderRow, User } from "@/lib/types";
import { api } from "@/lib/types";
import { Empty, Kpi, Row, SectionHead, StatusPill, Td, Th, ease, money } from "@/components/ui";

type Stats = Record<string, any>;

type Props = {
  view: string;
  stats: Stats | null;
  orders: OrderRow[];
  user: User;
  refresh: () => Promise<void>;
  notify: (text: string, tone?: string) => void;
  reloadUser: (u: User) => void;
};

export default function DeliveryView({ view, stats, orders, user, refresh, notify, reloadUser }: Props) {
  const d = stats?.delivery ?? {};
  const [busy, setBusy] = useState<number | null>(null);
  const [failFor, setFailFor] = useState<number | null>(null);
  const [reason, setReason] = useState("Recipient unavailable");
  const [toggling, setToggling] = useState(false);

  const queue = orders.filter((o) => ["Confirmed", "Picked Up", "Out for Delivery"].includes(o.orderStatus));
  const history = orders.filter((o) => o.orderStatus === "Delivered").sort((a, b) => +new Date(b.deliveredAt ?? b.orderDate) - +new Date(a.deliveredAt ?? a.orderDate));

  async function advance(o: OrderRow, status: string) {
    setBusy(o.id);
    try {
      await api("/api/orders", { method: "POST", body: JSON.stringify({ action: "updateStatus", id: o.id, status }) });
      notify(`MM-${String(o.id).padStart(5, "0")} → ${status.toUpperCase()}`, "ledger");
      await refresh();
    } catch (e) {
      notify(e instanceof Error ? e.message : "Update failed");
    } finally {
      setBusy(null);
    }
  }

  async function fail(o: OrderRow) {
    setBusy(o.id);
    try {
      await api("/api/orders", {
        method: "POST",
        body: JSON.stringify({ action: "updateStatus", id: o.id, status: "Delivery Failed", failReason: reason }),
      });
      notify(`MM-${String(o.id).padStart(5, "0")} FAILED · ${reason.toUpperCase()}`);
      setFailFor(null);
      await refresh();
    } catch (e) {
      notify(e instanceof Error ? e.message : "Update failed");
    } finally {
      setBusy(null);
    }
  }

  async function settle(o: OrderRow) {
    setBusy(o.id);
    try {
      await api("/api/orders", { method: "POST", body: JSON.stringify({ action: "updateStatus", id: o.id, status: o.orderStatus, codSettled: true }) });
      notify(`COD ${money(o.totalAmount)} SETTLED FOR MM-${String(o.id).padStart(5, "0")}`, "ledger");
      await refresh();
    } catch (e) {
      notify(e instanceof Error ? e.message : "Settlement failed");
    } finally {
      setBusy(null);
    }
  }

  async function toggleAvailability() {
    setToggling(true);
    try {
      const res = await api<{ user: User }>("/api/auth", {
        method: "POST",
        body: JSON.stringify({ action: "setAvailability", id: user.id, available: !user.available }),
      });
      reloadUser(res.user);
      notify(`STATUS → ${res.user.available ? "AVAILABLE" : "BUSY"}`, res.user.available ? "ledger" : "vermilion");
      await refresh();
    } catch (e) {
      notify(e instanceof Error ? e.message : "Toggle failed");
    } finally {
      setToggling(false);
    }
  }

  /* ------------------------------------------------------------- QUEUE */
  if (view === "queue") {
    return (
      <div>
        <SectionHead
          index="C.1"
          title="Active delivery queue"
          desc="Orders the shop owner allocated to you. Move each one forward: Picked Up → Out for Delivery → Delivered, or report a failed handover with a reason."
          right={
            <button
              className={`btn ${user.available ? "btn-dark" : "btn-primary"} !py-2`}
              onClick={toggleAvailability}
              disabled={toggling}
            >
              <Power size={13} /> {user.available ? "Available — go busy" : "Busy — go available"}
            </button>
          }
        />

        <div className="grid grid-cols-2 lg:grid-cols-3 gap-x-5 border-y border-ink/20 mb-8">
          <Kpi label="Pending pickups" value={d.assignedActive ?? 0} tone="amber" sub="awaiting handover" />
          <Kpi label="Completed" value={d.completed ?? 0} tone="ledger" sub={`${d.completedMonth ?? 0} this month`} />
          <Kpi label="COD to collect" value={money(d.codToCollect ?? 0)} tone="vermilion" sub="cash from customers" />
          <Kpi label="COD settled" value={money(d.codSettled ?? 0)} sub="handed to the shop" />
          <Kpi label="Earnings" value={money(d.earnings ?? 0)} sub={`${money(d.commission ?? 0)} after 40% commission`} />
        </div>

        <div className="grid lg:grid-cols-[1.55fr_1fr] gap-8">
          <div className="space-y-4">
            {queue.map((o, i) => (
              <motion.article
                key={o.id}
                layout
                initial={{ opacity: 0, y: 14, clipPath: "inset(0 0 100% 0)" }}
                animate={{ opacity: 1, y: 0, clipPath: "inset(0 0 0% 0)" }}
                transition={{ delay: Math.min(i * 0.05, 0.3), duration: 0.4, ease }}
                className="border border-ink/20 bg-paper-2"
              >
                <div className="flex items-center justify-between px-4 py-2.5 border-b border-ink/15 bg-kraft/60">
                  <span className="font-mono text-[13px]">MM-{String(o.id).padStart(5, "0")}</span>
                  <div className="flex items-center gap-2">
                    <StatusPill status={o.orderStatus} />
                    <span className={`micro-sm px-2 py-1 ${o.paymentMethod === "Cash on Delivery" ? "bg-amber/18 text-amber" : "bg-ledger/15 text-ledger"}`}>
                      {o.paymentMethod === "Cash on Delivery" ? "COLLECT CASH" : "PREPAID"}
                    </span>
                  </div>
                </div>

                <div className="p-4 grid sm:grid-cols-[1.4fr_1fr] gap-4">
                  <div>
                    <div className="font-display text-[16px] tracking-tight">{o.customerName}</div>
                    <div className="flex items-start gap-1.5 text-[13px] text-ink-soft mt-2 leading-[1.5]">
                      <MapPin size={13} className="mt-0.5 shrink-0 text-taupe" />
                      {o.deliveryAddress}
                    </div>
                    <div className="flex items-center gap-1.5 font-mono text-[12.5px] text-taupe mt-1.5">
                      <Phone size={12} /> {o.phone}
                    </div>
                    <ul className="mt-3 space-y-1">
                      {o.items.map((it) => (
                        <li key={it.detailId} className="text-[12.5px] text-taupe flex justify-between max-w-[34ch]">
                          <span className="truncate pr-2">
                            {it.quantity} × {it.productName}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="sm:text-right">
                    <div className="micro text-taupe">Total payable</div>
                    <div className="font-display text-[30px] tracking-[-0.035em] leading-none mt-1">{money(o.totalAmount)}</div>
                    {o.paymentMethod === "Cash on Delivery" && (
                      <div className="micro-sm text-amber mt-1.5">{o.codSettled ? "SETTLED" : "CASH TO COLLECT"}</div>
                    )}

                    <div className="mt-4 flex flex-wrap gap-2 sm:justify-end">
                      {o.orderStatus === "Confirmed" && (
                        <button className="btn btn-dark !py-2 !px-3" disabled={busy === o.id} onClick={() => advance(o, "Picked Up")}>
                          <PackageCheck size={13} /> Picked up
                        </button>
                      )}
                      {o.orderStatus === "Picked Up" && (
                        <button className="btn btn-dark !py-2 !px-3" disabled={busy === o.id} onClick={() => advance(o, "Out for Delivery")}>
                          Out for delivery
                        </button>
                      )}
                      {o.orderStatus === "Out for Delivery" && (
                        <>
                          <button className="btn btn-primary !py-2 !px-3" disabled={busy === o.id} onClick={() => advance(o, "Delivered")}>
                            <Check size={13} /> Delivered
                          </button>
                          <button className="btn btn-ghost !py-2 !px-3" onClick={() => setFailFor(failFor === o.id ? null : o.id)}>
                            <XCircle size={13} /> Failed
                          </button>
                        </>
                      )}
                      {o.orderStatus === "Delivered" && o.paymentMethod === "Cash on Delivery" && !o.codSettled && (
                        <button className="btn btn-primary !py-2 !px-3" disabled={busy === o.id} onClick={() => settle(o)}>
                          <Banknote size={13} /> Settle COD
                        </button>
                      )}
                    </div>

                    {failFor === o.id && (
                      <div className="mt-3 border border-vermilion/50 bg-vermilion/8 p-3 text-left">
                        <span className="micro-sm text-vermilion-dark">Failure reason</span>
                        <select className="field !py-1.5 mt-1" value={reason} onChange={(e) => setReason(e.target.value)}>
                          {["Recipient unavailable", "Wrong address", "Customer refused delivery", "Damaged in transit", "Phone unreachable"].map((r) => (
                            <option key={r}>{r}</option>
                          ))}
                        </select>
                        <div className="flex gap-2 mt-2">
                          <button className="btn btn-dark !py-1.5 !px-3 flex-1" onClick={() => fail(o)} disabled={busy === o.id}>
                            Report failure
                          </button>
                          <button className="btn btn-ghost !py-1.5 !px-3" onClick={() => setFailFor(null)}>
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                <div className="px-4 py-2.5 border-t border-dashed border-ink/25 flex flex-wrap gap-x-5 gap-y-1 micro-sm text-taupe">
                  <span>ORDER DATE {new Date(o.orderDate).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
                  {o.pickedUpAt && <span>PICKED UP {new Date(o.pickedUpAt).toLocaleString("en-GB")}</span>}
                  <span>ITEMS {o.items.reduce((a, it) => a + it.quantity, 0)}</span>
                </div>
              </motion.article>
            ))}
            {!queue.length && (
              <Empty title="No active deliveries" note="The shop owner allocates confirmed orders to you — availability must be switched on first." />
            )}
          </div>

          <aside className="space-y-6">
            <div className="border border-ink/20 p-4 bg-paper-2">
              <div className="micro text-taupe mb-3">Cash collection ledger</div>
              <div className="space-y-2.5 font-mono text-[13px]">
                <div className="flex justify-between border-b border-dotted border-ink/25 pb-2">
                  <span className="text-taupe font-sans text-[12.5px]">To collect (in hand)</span>
                  <span className="text-amber">{money(d.codToCollect ?? 0)}</span>
                </div>
                <div className="flex justify-between border-b border-dotted border-ink/25 pb-2">
                  <span className="text-taupe font-sans text-[12.5px]">Delivered, not yet settled</span>
                  <span className="text-vermilion">{money(d.codUnsettled ?? 0)}</span>
                </div>
                <div className="flex justify-between border-b border-dotted border-ink/25 pb-2">
                  <span className="text-taupe font-sans text-[12.5px]">Settled with shop owner</span>
                  <span className="text-ledger">{money(d.codSettled ?? 0)}</span>
                </div>
                <div className="flex justify-between pt-1">
                  <span className="font-sans text-[12.5px] font-semibold">Commission earned</span>
                  <span className="text-ledger">{money(d.commission ?? 0)}</span>
                </div>
              </div>
              <p className="text-[12px] text-taupe mt-4 leading-[1.6]">
                COD cash is collected from the customer at handover and settled to the shop owner on the daily run.
                60% of each delivery fee is retained as commission.
              </p>
            </div>

            <div className="border border-ink/20 p-4">
              <div className="micro text-taupe mb-3">Rider status</div>
              <div className="flex items-center gap-3">
                <button
                  onClick={toggleAvailability}
                  disabled={toggling}
                  className={`relative h-8 w-[62px] border transition-colors ${
                    user.available ? "bg-ledger/20 border-ledger" : "bg-kraft-2 border-ink/25"
                  }`}
                  aria-pressed={user.available}
                  aria-label="Toggle availability"
                >
                  <motion.span
                    layout
                    transition={{ type: "spring", stiffness: 500, damping: 34 }}
                    className={`absolute top-[3px] h-[22px] w-[26px] ${user.available ? "left-[33px] bg-ledger" : "left-[3px] bg-taupe"}`}
                  />
                </button>
                <span className={`micro ${user.available ? "text-ledger" : "text-taupe"}`}>
                  {user.available ? "AVAILABLE FOR NEW ORDERS" : "BUSY — NOT TAKING ORDERS"}
                </span>
              </div>
            </div>
          </aside>
        </div>
      </div>
    );
  }

  /* ------------------------------------------------------------- HISTORY */
  if (view === "history") {
    return (
      <div>
        <SectionHead
          index="C.2"
          title="Delivery history"
          desc="Every completed run with pickup and handover timestamps, cash collected and the amount settled back to the shop."
          right={<span className="micro text-taupe">{history.length} completed</span>}
        />
        <div className="overflow-x-auto">
          <table className="w-full border-collapse min-w-[860px]">
            <thead>
              <tr>
                <Th>Order</Th>
                <Th>Customer</Th>
                <Th>Address</Th>
                <Th>Picked up</Th>
                <Th>Delivered</Th>
                <Th align="right">Amount</Th>
                <Th>Cash</Th>
              </tr>
            </thead>
            <tbody>
              {history.map((o, i) => (
                <Row key={o.id} i={i}>
                  <Td mono>MM-{String(o.id).padStart(5, "0")}</Td>
                  <Td>{o.customerName}</Td>
                  <Td>
                    <span className="text-taupe text-[12.5px]">{o.deliveryAddress}</span>
                  </Td>
                  <Td mono>
                    <span className="text-taupe">{o.pickedUpAt ? new Date(o.pickedUpAt).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "—"}</span>
                  </Td>
                  <Td mono>
                    {o.deliveredAt ? new Date(o.deliveredAt).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "—"}
                  </Td>
                  <Td mono align="right">
                    {money(o.totalAmount)}
                  </Td>
                  <Td>
                    {o.paymentMethod !== "Cash on Delivery" ? (
                      <span className="micro-sm text-ledger">PREPAID</span>
                    ) : o.codSettled ? (
                      <span className="micro-sm text-ledger">SETTLED</span>
                    ) : (
                      <button className="micro-sm text-amber hover:text-vermilion underline underline-offset-2" onClick={() => settle(o)}>
                        SETTLE NOW
                      </button>
                    )}
                  </Td>
                </Row>
              ))}
            </tbody>
          </table>
          {!history.length && <Empty title="No completed deliveries yet" note="Finish a run from the queue and it will be logged here with timestamps." />}
        </div>
      </div>
    );
  }

  /* ------------------------------------------------------------- PROFILE */
  return (
    <div>
      <SectionHead index="C.3" title="Partner profile" desc="Company details, availability and the commercial terms agreed with the shop owner." />
      <div className="grid lg:grid-cols-2 gap-8">
        <div className="border border-ink/20 bg-paper-2 p-5 sm:p-6">
          <div className="micro text-taupe">Registered company</div>
          <div className="font-display text-[28px] tracking-[-0.03em] mt-1.5">{user.company ?? user.fullName}</div>
          <dl className="mt-5 space-y-2.5 text-[13px]">
            {[
              ["Contact person", user.fullName],
              ["Phone", user.phone ?? "—"],
              ["Email", user.email ?? "—"],
              ["Depot address", user.address ?? "—"],
              ["Username", user.username],
              ["Account status", user.status],
              ["Member since", new Date(user.joinedAt).toLocaleDateString("en-GB")],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 border-b border-dotted border-ink/25 pb-2">
                <dt className="text-taupe shrink-0">{k}</dt>
                <dd className="text-right">{v}</dd>
              </div>
            ))}
          </dl>
          <button className={`btn mt-6 ${user.available ? "btn-dark" : "btn-primary"}`} onClick={toggleAvailability} disabled={toggling}>
            <Power size={13} /> {user.available ? "Set myself busy" : "Set myself available"}
          </button>
        </div>

        <div className="space-y-5">
          <div className="border border-ink/20 p-5">
            <div className="micro text-taupe">Terms</div>
            <div className="mt-3 space-y-2.5 text-[13px]">
              <div className="flex justify-between border-b border-dotted border-ink/25 pb-2">
                <span className="text-taupe">Delivery fee per order</span>
                <span className="font-mono">$2.50 – $3.00</span>
              </div>
              <div className="flex justify-between border-b border-dotted border-ink/25 pb-2">
                <span className="text-taupe">Commission retained</span>
                <span className="font-mono text-ledger">60%</span>
              </div>
              <div className="flex justify-between">
                <span className="text-taupe">Settlement</span>
                <span className="font-mono">Daily, cash on handover</span>
              </div>
            </div>
          </div>
          <div className="border border-ink/20 p-5 bg-kraft/50">
            <div className="micro text-taupe">Lifecycle you operate</div>
            <ol className="mt-3 space-y-2 text-[13px]">
              {["Order confirmed by shop owner", "Assigned to your company", "Picked up from the shelf", "Out for delivery", "Handed to customer · COD collected"].map(
                (s, i) => (
                  <li key={s} className="flex gap-3">
                    <span className="font-mono text-[12px] text-vermilion">{String(i + 1).padStart(2, "0")}</span>
                    <span>{s}</span>
                  </li>
                ),
              )}
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
}
