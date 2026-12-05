import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { orderDetails, orders, payments, products, users } from "@/db/schema";
import { ensureSeed } from "@/lib/seed";

export type OrderItem = {
  detailId: number;
  productId: number;
  productName: string;
  category: string;
  quantity: number;
  unitPrice: number;
  subTotal: number;
};

export type OrderRow = {
  id: number;
  customerId: number;
  deliveryId: number | null;
  orderDate: string;
  totalAmount: number;
  deliveryFee: number;
  paymentMethod: string;
  orderStatus: string;
  deliveryAddress: string | null;
  phone: string | null;
  failReason: string | null;
  pickedUpAt: string | null;
  deliveredAt: string | null;
  codSettled: boolean;
  customerName: string;
  partnerName: string | null;
  partnerCompany: string | null;
  items: OrderItem[];
};

async function hydrate(rows: typeof orders.$inferSelect[]): Promise<OrderRow[]> {
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const userIds = [...new Set(rows.flatMap((r) => [r.customerId, r.deliveryId].filter(Boolean) as number[]))];

  const det = await db
    .select({
      detailId: orderDetails.id,
      orderId: orderDetails.orderId,
      productId: orderDetails.productId,
      quantity: orderDetails.quantity,
      unitPrice: orderDetails.unitPrice,
      subTotal: orderDetails.subTotal,
      productName: products.productName,
      category: products.category,
    })
    .from(orderDetails)
    .innerJoin(products, eq(orderDetails.productId, products.id))
    .where(inArray(orderDetails.orderId, ids));

  const people = await db
    .select({ id: users.id, name: users.fullName, company: users.company })
    .from(users)
    .where(inArray(users.id, userIds));

  const pmap = new Map(people.map((p) => [p.id, p]));

  return rows.map((o) => {
    const c = pmap.get(o.customerId);
    const d = o.deliveryId ? pmap.get(o.deliveryId) : undefined;
    return {
      id: o.id,
      customerId: o.customerId,
      deliveryId: o.deliveryId,
      orderDate: o.orderDate.toISOString(),
      totalAmount: o.totalAmount,
      deliveryFee: o.deliveryFee,
      paymentMethod: o.paymentMethod,
      orderStatus: o.orderStatus,
      deliveryAddress: o.deliveryAddress,
      phone: o.phone,
      failReason: o.failReason,
      pickedUpAt: o.pickedUpAt ? o.pickedUpAt.toISOString() : null,
      deliveredAt: o.deliveredAt ? o.deliveredAt.toISOString() : null,
      codSettled: o.codSettled,
      customerName: c?.name ?? "Unknown customer",
      partnerName: d?.name ?? null,
      partnerCompany: d?.company ?? null,
      items: det
        .filter((x) => x.orderId === o.id)
        .map((x) => ({
          detailId: x.detailId,
          productId: x.productId,
          productName: x.productName,
          category: x.category,
          quantity: x.quantity,
          unitPrice: x.unitPrice,
          subTotal: x.subTotal,
        })),
    };
  });
}

export async function GET(req: NextRequest) {
  await ensureSeed();
  const sp = new URL(req.url).searchParams;
  const scope = sp.get("scope") ?? "owner";
  const id = Number(sp.get("id") ?? 0);
  const from = sp.get("from");
  const to = sp.get("to");
  const category = sp.get("category");

  const conds = [eq(products.active, true)];
  if (from) conds.push(gte(orders.orderDate, new Date(`${from}T00:00:00`)));
  if (to) conds.push(lte(orders.orderDate, new Date(`${to}T23:59:59`)));

  let rows = await db
    .select()
    .from(orders)
    .orderBy(desc(orders.orderDate))
    .limit(scope === "owner" ? 400 : 200);

  if (scope === "customer" && id) rows = rows.filter((r) => r.customerId === id);
  if (scope === "delivery" && id) rows = rows.filter((r) => r.deliveryId === id);
  if (scope === "pending-assignment") rows = rows.filter((r) => r.orderStatus === "Confirmed" && !r.deliveryId);

  if (from || to) {
    rows = rows.filter((r) => {
      const t = r.orderDate.getTime();
      if (from && t < new Date(`${from}T00:00:00`).getTime()) return false;
      if (to && t > new Date(`${to}T23:59:59`).getTime()) return false;
      return true;
    });
  }

  let out = await hydrate(rows);
  if (category && category !== "All") out = out.filter((o) => o.items.some((i) => i.category === category));
  void conds;
  void sql;

  return NextResponse.json({ orders: out });
}

const ALLOWED: Record<string, string[]> = {
  Pending: ["Confirmed", "Rejected", "Cancelled"],
  Confirmed: ["Picked Up", "Rejected"],
  "Picked Up": ["Out for Delivery"],
  "Out for Delivery": ["Delivered", "Delivery Failed"],
  Delivered: [],
  Rejected: [],
  Cancelled: [],
  "Delivery Failed": [],
};

export async function POST(req: NextRequest) {
  await ensureSeed();
  const body = await req.json().catch(() => ({}) as Record<string, unknown>);
  const action = String(body.action ?? "checkout");

  if (action === "checkout") {
    const customerId = Number(body.customerId);
    const items = (body.items as { productId: number; quantity: number }[]) ?? [];
    const address = String(body.address ?? "").trim();
    const phone = String(body.phone ?? "").trim();
    const paymentMethod = String(body.paymentMethod ?? "Cash on Delivery");

    if (!customerId) return NextResponse.json({ ok: false, error: "Session expired. Please sign in again." }, { status: 401 });
    if (!items.length) return NextResponse.json({ ok: false, error: "Your cart is empty." }, { status: 400 });
    if (!address) return NextResponse.json({ ok: false, error: "A delivery address is required." }, { status: 400 });

    try {
      const result = await db.transaction(async (tx) => {
        const ids = items.map((i) => i.productId);
        const stock = await tx.select().from(products).where(inArray(products.id, ids)).for("update");
        const byId = new Map(stock.map((s) => [s.id, s]));

        let subtotal = 0;
        const lines = items.map((i) => {
          const p = byId.get(i.productId);
          if (!p || !p.active) throw new Error("A product in your cart is no longer sold here.");
          const qty = Math.max(1, Math.round(Number(i.quantity)));
          if (p.stockQuantity < qty) {
            throw new Error(`Only ${p.stockQuantity} × ${p.productName} left in stock.`);
          }
          const unit = p.price;
          subtotal += unit * qty;
          return { productId: p.id, quantity: qty, unitPrice: unit, subTotal: unit * qty, name: p.productName };
        });

        const deliveryFee = paymentMethod === "Cash on Delivery" ? 250 : 250;
        const total = subtotal + deliveryFee;

        const [order] = await tx
          .insert(orders)
          .values({
            customerId,
            deliveryId: null,
            totalAmount: total,
            deliveryFee,
            paymentMethod,
            orderStatus: "Pending",
            deliveryAddress: address,
            phone,
          })
          .returning();

        await tx.insert(orderDetails).values(lines.map((l) => ({ ...l, orderId: order.id })));
        await tx.insert(payments).values({
          orderId: order.id,
          amountPaid: total,
          paymentStatus: paymentMethod === "Digital Payment" ? "Paid" : "Due on delivery",
          method: paymentMethod,
        });

        for (const l of lines) {
          await tx
            .update(products)
            .set({ stockQuantity: sql`${products.stockQuantity} - ${l.quantity}` })
            .where(eq(products.id, l.productId));
        }

        return { order, lines, subtotal, deliveryFee, total };
      });

      const rows = await hydrate([result.order]);
      return NextResponse.json(
        {
          ok: true,
          order: rows[0],
          invoice: {
            orderNo: `MM-${String(result.order.id).padStart(5, "0")}`,
            lines: result.lines,
            subtotal: result.subtotal,
            deliveryFee: result.deliveryFee,
            total: result.total,
            paymentMethod,
            address,
            placedAt: result.order.orderDate.toISOString(),
          },
        },
        { status: 201 },
      );
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Checkout failed.";
      return NextResponse.json({ ok: false, error: msg }, { status: 409 });
    }
  }

  if (action === "updateStatus") {
    const id = Number(body.id);
    const next = String(body.status ?? "");
    const current = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
    if (!current.length) return NextResponse.json({ ok: false, error: "Order not found." }, { status: 404 });

    const now = new Date();
    const patch: Record<string, unknown> = { orderStatus: next };
    if (next === "Picked Up") patch.pickedUpAt = now;
    if (next === "Delivered") {
      patch.deliveredAt = now;
      patch.codSettled = current[0].paymentMethod === "Digital Payment" ? true : current[0].codSettled;
    }
    if (next === "Delivery Failed") patch.failReason = String(body.failReason ?? "Recipient unavailable");
    if (body.deliveryId !== undefined) patch.deliveryId = body.deliveryId === null ? null : Number(body.deliveryId);
    if (body.codSettled !== undefined) patch.codSettled = Boolean(body.codSettled);

    if (next && !ALLOWED[current[0].orderStatus]?.includes(next)) {
      return NextResponse.json(
        { ok: false, error: `Cannot move an order from ${current[0].orderStatus} to ${next}.` },
        { status: 409 },
      );
    }

    // Rejected / cancelled orders return their stock to the shelf.
    if (next === "Rejected" || next === "Cancelled") {
      const det = await db.select().from(orderDetails).where(eq(orderDetails.orderId, id));
      for (const d of det) {
        await db
          .update(products)
          .set({ stockQuantity: sql`${products.stockQuantity} + ${d.quantity}` })
          .where(eq(products.id, d.productId));
      }
      await db
        .update(payments)
        .set({ paymentStatus: "Refunded" })
        .where(eq(payments.orderId, id));
    }

    const [updated] = await db.update(orders).set(patch).where(eq(orders.id, id)).returning();
    const rows = await hydrate([updated]);
    return NextResponse.json({ ok: true, order: rows[0] });
  }

  return NextResponse.json({ ok: false, error: "Unknown action." }, { status: 400 });
}
