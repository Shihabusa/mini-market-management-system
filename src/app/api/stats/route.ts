import { NextRequest, NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { orderDetails, orders, payments, products, users } from "@/db/schema";
import { ensureSeed } from "@/lib/seed";
import { publicUser } from "@/lib/auth";

const REVENUE_EXCLUDED = ["Cancelled", "Rejected", "Delivery Failed"];
const dayKey = (d: Date) => d.toISOString().slice(0, 10);

export async function GET(req: NextRequest) {
  await ensureSeed();
  const sp = new URL(req.url).searchParams;
  const role = sp.get("role") ?? "owner";
  const id = Number(sp.get("id") ?? 0);
  const from = sp.get("from");
  const to = sp.get("to");
  const category = sp.get("category") ?? "All";

  const [allOrders, det, prods, allUsers, pays] = await Promise.all([
    db.select().from(orders).orderBy(asc(orders.orderDate)).limit(500),
    db.select().from(orderDetails),
    db.select().from(products),
    db.select().from(users),
    db.select().from(payments),
  ]);

  const pmap = new Map(prods.map((p) => [p.id, p]));
  const umap = new Map(allUsers.map((u) => [u.id, u]));
  const detByOrder = new Map<number, typeof det>();
  for (const d of det) {
    const arr = detByOrder.get(d.orderId) ?? [];
    arr.push(d);
    detByOrder.set(d.orderId, arr);
  }

  const countsFor = (o: typeof orders.$inferSelect) => detByOrder.get(o.id) ?? [];

  const today = dayKey(new Date());
  const monthPrefix = today.slice(0, 7);

  const isRevenue = (o: typeof orders.$inferSelect) => !REVENUE_EXCLUDED.includes(o.orderStatus);
  const sum = (list: typeof orders.$inferSelect[]) => list.reduce((a, o) => a + o.totalAmount, 0);

  const within = (o: typeof orders.$inferSelect, f?: string | null, t?: string | null) => {
    const k = dayKey(o.orderDate);
    if (f && k < f) return false;
    if (t && k > t) return false;
    return true;
  };

  const filtered = allOrders.filter((o) => within(o, from, to));
  const catFiltered =
    category === "All"
      ? filtered
      : filtered.filter((o) => countsFor(o).some((d) => pmap.get(d.productId)?.category === category));

  const activeProducts = prods.filter((p) => p.active);
  const lowStock = activeProducts.filter((p) => p.stockQuantity <= p.threshold);
  const expiryLimit = new Date(Date.now() + 14 * 86400000);
  const expiringSoon = activeProducts.filter(
    (p) => p.expiryDate && new Date(`${p.expiryDate}T00:00:00`) <= expiryLimit,
  );

  // 14-day revenue series
  const series: { day: string; revenue: number; orders: number }[] = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const k = dayKey(d);
    const dayOrders = allOrders.filter((o) => dayKey(o.orderDate) === k && isRevenue(o));
    series.push({ day: k, revenue: sum(dayOrders), orders: dayOrders.length });
  }

  const byCategory: Record<string, number> = {};
  for (const o of filtered) {
    if (!isRevenue(o)) continue;
    for (const d of countsFor(o)) {
      const c = pmap.get(d.productId)?.category ?? "Other";
      byCategory[c] = (byCategory[c] ?? 0) + d.subTotal;
    }
  }

  const owner = {
    revenueToday: sum(allOrders.filter((o) => dayKey(o.orderDate) === today && isRevenue(o))),
    revenueMonth: sum(allOrders.filter((o) => dayKey(o.orderDate).startsWith(monthPrefix) && isRevenue(o))),
    revenueFiltered: sum(catFiltered.filter(isRevenue)),
    ordersToday: allOrders.filter((o) => dayKey(o.orderDate) === today).length,
    ordersMonth: allOrders.filter((o) => dayKey(o.orderDate).startsWith(monthPrefix)).length,
    activeProductCount: activeProducts.length,
    lowStock,
    expiringSoon,
    pendingOrders: allOrders.filter((o) => o.orderStatus === "Pending").length,
    unassignedOrders: allOrders.filter((o) => o.orderStatus === "Confirmed" && !o.deliveryId).length,
    openOrders: allOrders.filter((o) => ["Pending", "Confirmed", "Picked Up", "Out for Delivery"].includes(o.orderStatus))
      .length,
    partners: allUsers.filter((u) => u.role === "delivery"),
    customers: allUsers.filter((u) => u.role === "customer"),
    recentSales: [...allOrders]
      .sort((a, b) => b.orderDate.getTime() - a.orderDate.getTime())
      .slice(0, 8)
      .map((o) => ({
        id: o.id,
        customer: umap.get(o.customerId)?.fullName ?? "—",
        date: o.orderDate.toISOString(),
        amount: o.totalAmount,
        status: o.orderStatus,
        method: o.paymentMethod,
      })),
    series,
    byCategory,
    reportOrders: catFiltered,
  };

  const deliveryList = allOrders.filter((o) => o.deliveryId === id);
  const feeOf = (o: typeof orders.$inferSelect) => o.deliveryFee;
  const delivery = {
    assignedActive: deliveryList.filter((o) =>
      ["Confirmed", "Picked Up", "Out for Delivery"].includes(o.orderStatus),
    ).length,
    completed: deliveryList.filter((o) => o.orderStatus === "Delivered").length,
    completedMonth: deliveryList.filter(
      (o) => o.orderStatus === "Delivered" && dayKey(o.deliveredAt ?? o.orderDate).startsWith(monthPrefix),
    ).length,
    earnings: deliveryList.filter((o) => o.orderStatus === "Delivered").reduce((a, o) => a + feeOf(o), 0),
    commission: Math.round(deliveryList.filter((o) => o.orderStatus === "Delivered").reduce((a, o) => a + feeOf(o), 0) * 0.6),
    codToCollect: deliveryList
      .filter((o) => o.paymentMethod === "Cash on Delivery" && ["Confirmed", "Picked Up", "Out for Delivery"].includes(o.orderStatus))
      .reduce((a, o) => a + o.totalAmount, 0),
    codSettled: deliveryList
      .filter((o) => o.paymentMethod === "Cash on Delivery" && o.orderStatus === "Delivered")
      .reduce((a, o) => a + o.totalAmount, 0),
    codUnsettled: deliveryList
      .filter((o) => o.paymentMethod === "Cash on Delivery" && o.orderStatus === "Delivered" && !o.codSettled)
      .reduce((a, o) => a + o.totalAmount, 0),
    history: deliveryList.filter((o) => o.orderStatus === "Delivered"),
  };

  const mine = allOrders.filter((o) => o.customerId === id);
  const customer = {
    totalOrders: mine.length,
    activeOrders: mine.filter((o) => ["Pending", "Confirmed", "Picked Up", "Out for Delivery"].includes(o.orderStatus))
      .length,
    totalSpent: mine.filter(isRevenue).reduce((a, o) => a + o.totalAmount, 0),
    thisMonth: mine.filter((o) => dayKey(o.orderDate).startsWith(monthPrefix) && isRevenue(o)).reduce((a, o) => a + o.totalAmount, 0),
    lastOrderAt: mine.length ? [...mine].sort((a, b) => b.orderDate.getTime() - a.orderDate.getTime())[0].orderDate.toISOString() : null,
  };

  const revenueOf = (list: typeof orders.$inferSelect[]) => sum(list.filter(isRevenue));

  return NextResponse.json({
    role,
    owner,
    delivery,
    customer,
    meta: {
      productCount: prods.length,
      orderCount: allOrders.length,
      paymentCount: pays.length,
      userCount: allUsers.length,
      window: { from: from ?? null, to: to ?? null, category },
      windowRevenue: revenueOf(catFiltered),
      windowOrders: catFiltered.length,
    },
    users: allUsers.map(publicUser),
  });
}
