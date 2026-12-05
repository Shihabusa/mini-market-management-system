import { and, eq, count } from "drizzle-orm";
import { db } from "@/db";
import { orderDetails, orders, payments, products, users } from "@/db/schema";
import { hashPassword } from "@/lib/format";

let seeding: Promise<void> | null = null;

const CATS = {
  Groceries: "images/cat-groceries.jpg",
  Dairy: "images/cat-dairy.jpg",
  Snacks: "images/cat-snacks.jpg",
  Beverages: "images/cat-beverages.jpg",
} as const;

type P = [string, string, number, number, number, string, number];
// name, category, price$, stock, daysToExpiry, unit, threshold
const PRODUCT_ROWS: P[] = [
  ["Basmati Rice 5kg", "Groceries", 12.4, 48, 240, "bag", 10],
  ["Whole Wheat Flour 2kg", "Groceries", 4.15, 30, 180, "pack", 10],
  ["Extra Virgin Olive Oil 1L", "Groceries", 9.8, 12, 300, "bottle", 8],
  ["Penne Pasta 500g", "Groceries", 2.25, 4, 400, "pack", 10],
  ["Granulated Sugar 1kg", "Groceries", 1.9, 61, 320, "pack", 12],
  ["Long Grain Rice 1kg", "Groceries", 3.4, 26, 210, "pack", 10],
  ["Fresh Milk 1L", "Dairy", 1.65, 22, 6, "bottle", 12],
  ["Greek Yogurt 500g", "Dairy", 3.4, 9, 11, "tub", 10],
  ["Salted Butter 250g", "Dairy", 4.2, 3, 45, "block", 8],
  ["Cheddar Block 400g", "Dairy", 6.75, 14, 60, "block", 6],
  ["Free-Range Eggs 12pc", "Dairy", 4.55, 27, 18, "tray", 10],
  ["Mozzarella 250g", "Dairy", 5.1, 0, 14, "pack", 6],
  ["Potato Chips 150g", "Snacks", 2.8, 40, 150, "bag", 12],
  ["Dark Chocolate 90g", "Snacks", 3.15, 18, 220, "bar", 10],
  ["Salted Peanuts 200g", "Snacks", 2.6, 7, 260, "pack", 10],
  ["Butter Crackers 300g", "Snacks", 2.1, 21, 130, "pack", 10],
  ["Cola 1.5L", "Beverages", 2.35, 35, 190, "bottle", 12],
  ["Orange Juice 1L", "Beverages", 3.9, 11, 25, "carton", 10],
  ["Still Water 6x1.5L", "Beverages", 4.25, 16, 365, "pack", 8],
  ["Ground Coffee 250g", "Beverages", 8.6, 6, 270, "pack", 8],
];

const CUSTOMERS: [string, string, string, string, string][] = [
  ["Amelia Hart", "amelia", "amelia@shopmail.com", "+1 415 220 8871", "218 Larkspur Lane, Brookfield"],
  ["Daniel Okafor", "daniel", "daniel@shopmail.com", "+1 415 771 4402", "12 Hartley Court, Northgate"],
  ["Priya Raman", "priya", "priya@shopmail.com", "+1 628 904 1176", "940 Cedar Street, Eastbrook"],
  ["Marcus Feld", "marcus", "marcus@shopmail.com", "+1 415 336 2098", "57 Old Mill Road, Brookfield"],
  ["Sofia Alvarez", "sofia", "sofia@shopmail.com", "+1 628 553 7719", "301 Wren Avenue, Northgate"],
  ["Tom Whitfield", "tom", "tom@shopmail.com", "+1 415 884 3320", "88 Quarry Bend, Eastbrook"],
];

const PARTNERS: [string, string, string, string][] = [
  ["SwiftCart Logistics", "swiftcart", "Ravi Menon", "+1 415 118 9004"],
  ["MetroRider Express", "metrorider", "Elena Costa", "+1 628 442 1187"],
  ["Kestrel Courier Co.", "kestrel", "Jonah Blake", "+1 415 660 2231"],
];

type Line = [number, number]; // productId (1-based order), qty
const ORDER_SEED: [number, number, string, string, number, number, boolean, Line[]][] = [
  // [daysAgo, customerIdx, status, paymentMethod, deliveryIdx|null, deliveryFee$, codSettled, lines]
  [0, 0, "Pending", "Cash on Delivery", -1, 2.5, false, [[1, 1], [13, 2], [17, 1]]],
  [0, 2, "Confirmed", "Digital Payment", -1, 2.5, false, [[7, 2], [11, 1], [15, 1]]],
  [0, 4, "Pending", "Cash on Delivery", -1, 3.0, false, [[3, 1], [19, 2]]],
  [1, 1, "Out for Delivery", "Cash on Delivery", 0, 2.5, false, [[9, 1], [14, 2], [20, 1]]],
  [1, 3, "Confirmed", "Digital Payment", 1, 2.5, false, [[5, 2], [16, 3]]],
  [2, 5, "Delivered", "Cash on Delivery", 2, 3.0, true, [[2, 1], [18, 2], [10, 1]]],
  [3, 0, "Delivered", "Digital Payment", 0, 2.5, true, [[13, 4], [17, 2]]],
  [4, 2, "Delivered", "Cash on Delivery", 1, 2.5, true, [[4, 3], [6, 1], [15, 2]]],
  [5, 4, "Rejected", "Cash on Delivery", -1, 0, false, [[12, 2]]],
  [6, 1, "Delivered", "Digital Payment", 2, 3.0, true, [[8, 2], [11, 2], [1, 1]]],
  [8, 3, "Delivered", "Cash on Delivery", 0, 2.5, true, [[16, 2], [14, 1]]],
  [11, 5, "Delivered", "Digital Payment", 1, 2.5, true, [[3, 2], [19, 1], [5, 1]]],
  [14, 0, "Delivered", "Cash on Delivery", 2, 3.0, true, [[10, 1], [20, 1], [7, 3]]],
  [17, 2, "Cancelled", "Cash on Delivery", -1, 0, false, [[18, 1]]],
  [19, 5, "Delivered", "Digital Payment", 0, 2.5, true, [[2, 2], [13, 2], [16, 1]]],
  [23, 3, "Delivered", "Cash on Delivery", 1, 2.5, true, [[1, 1], [6, 2], [15, 1]]],
  [26, 4, "Delivered", "Digital Payment", 2, 3.0, true, [[11, 1], [9, 1], [14, 3]]],
  [29, 1, "Delivered", "Cash on Delivery", 0, 2.5, true, [[17, 4], [19, 2], [4, 2]]],
];

const daysAgo = (n: number, hour = 11) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  d.setHours(hour, (n * 13) % 60, 0, 0);
  return d;
};

const iso = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
};

async function run() {
  const [{ value: userCount }] = await db.select({ value: count() }).from(users);
  if (userCount > 0) return;

  const userIds: number[] = [];

  const owner = await db
    .insert(users)
    .values({
      fullName: "Rehana Kapoor",
      username: "owner",
      email: "owner@minimarket.app",
      password: hashPassword("owner123"),
      role: "owner",
      phone: "+1 415 900 1000",
      address: "42 Brookfield High Street — Mini Market HQ",
      status: "active",
    })
    .returning({ id: users.id });
  userIds.push(owner[0].id);

  for (const c of CUSTOMERS) {
    const r = await db
      .insert(users)
      .values({
        fullName: c[0],
        username: c[1],
        email: c[2],
        password: hashPassword("demo1234"),
        role: "customer",
        phone: c[3],
        address: c[4],
        status: "active",
      })
      .returning({ id: users.id });
    userIds.push(r[0].id);
  }

  for (const p of PARTNERS) {
    const r = await db
      .insert(users)
      .values({
        fullName: p[2],
        username: p[1],
        email: `${p[1]}@courier.co`,
        password: hashPassword("demo1234"),
        role: "delivery",
        company: p[0],
        phone: p[3],
        address: "Depot 7, Industrial Way, Brookfield",
        status: "active",
        available: p[1] !== "kestrel",
      })
      .returning({ id: users.id });
    userIds.push(r[0].id);
  }

  // one delivery partner waiting for owner approval
  await db.insert(users).values({
    fullName: "Nadia Ferreira",
    username: "nadiarides",
    email: "nadia@courier.co",
    password: hashPassword("demo1234"),
    role: "delivery",
    company: "Nadia Rides",
    phone: "+1 628 331 7745",
    address: "19 Foundry Row, Northgate",
    status: "pending",
    available: true,
  });

  const productIds: number[] = [];
  for (const p of PRODUCT_ROWS) {
    const r = await db
      .insert(products)
      .values({
        productName: p[0],
        category: p[1],
        price: Math.round(p[2] * 100),
        stockQuantity: p[3],
        expiryDate: iso(p[4]),
        image: CATS[p[1] as keyof typeof CATS],
        unit: p[5],
        threshold: p[6],
        active: true,
      })
      .returning({ id: products.id });
    productIds.push(r[0].id);
  }

  const ownerUserId = userIds[0];
  const customerIds = userIds.slice(1, 7);
  const partnerIds = userIds.slice(7, 10);

  for (const o of ORDER_SEED) {
    const [ago, custIdx, status, method, delIdx, fee, settled, lines] = o;
    const customerId = customerIds[custIdx];
    const deliveryId = delIdx >= 0 ? partnerIds[delIdx] : null;
    const placed = daysAgo(ago, 9 + (custIdx % 8));

    let total = 0;
    const detailRows = lines.map(([pid, qty]) => {
      const row = PRODUCT_ROWS[pid - 1];
      const unit = Math.round(row[2] * 100);
      total += unit * qty;
      return {
        productId: productIds[pid - 1],
        quantity: qty,
        unitPrice: unit,
        subTotal: unit * qty,
      };
    });
    total += Math.round(fee * 100);

    const cust = CUSTOMERS[custIdx];
    const done = status === "Delivered";

    const inserted = await db
      .insert(orders)
      .values({
        customerId,
        deliveryId,
        orderDate: placed,
        totalAmount: total,
        deliveryFee: Math.round(fee * 100),
        paymentMethod: method,
        orderStatus: status,
        deliveryAddress: cust[4],
        phone: cust[3],
        codSettled: settled,
        pickedUpAt: done || status === "Out for Delivery" ? daysAgo(Math.max(0, ago - 1), 14) : null,
        deliveredAt: done ? daysAgo(Math.max(0, ago - 1), 17) : null,
        failReason: null,
      })
      .returning({ id: orders.id });

    const orderId = inserted[0].id;
    await db.insert(orderDetails).values(detailRows.map((d) => ({ ...d, orderId })));
    await db.insert(payments).values({
      orderId,
      amountPaid: total,
      paymentStatus: status === "Rejected" || status === "Cancelled" ? "Refunded" : "Paid",
      method,
      transactionDate: placed,
    });
  }

  void ownerUserId;
}

export async function ensureSeed() {
  if (!seeding) seeding = run().finally(() => undefined);
  await seeding;
}

export async function isSeeded(): Promise<boolean> {
  const [{ value }] = await db.select({ value: count() }).from(users);
  return value > 0;
}

export async function getUserByUsername(username: string, role: string) {
  const rows = await db
    .select()
    .from(users)
    .where(and(eq(users.username, username), eq(users.role, role)))
    .limit(1);
  return rows[0] ?? null;
}
