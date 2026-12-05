import { NextRequest, NextResponse } from "next/server";
import { and, eq, ilike, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { products } from "@/db/schema";
import { ensureSeed } from "@/lib/seed";

const CATEGORIES = ["Groceries", "Dairy", "Snacks", "Beverages"];

export async function GET(req: NextRequest) {
  await ensureSeed();
  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") ?? "").trim();
  const category = (searchParams.get("category") ?? "").trim();
  const all = searchParams.get("all") === "1";

  const conditions = [];
  if (!all) conditions.push(eq(products.active, true));
  if (q) conditions.push(or(ilike(products.productName, `%${q}%`), ilike(products.category, `%${q}%`)));
  if (category && CATEGORIES.includes(category)) conditions.push(eq(products.category, category));

  const rows = await db
    .select()
    .from(products)
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(products.category, products.productName);

  return NextResponse.json({ products: rows, categories: CATEGORIES });
}

export async function POST(req: NextRequest) {
  await ensureSeed();
  const body = await req.json().catch(() => ({}) as Record<string, string>);
  const productName = String(body.productName ?? "").trim();
  if (!productName) return NextResponse.json({ ok: false, error: "Product name is required." }, { status: 400 });

  const rows = await db
    .insert(products)
    .values({
      productName,
      category: CATEGORIES.includes(String(body.category)) ? String(body.category) : "Groceries",
      price: Math.round(Number(body.price ?? 0) * 100),
      stockQuantity: Math.max(0, Math.round(Number(body.stockQuantity ?? 0))),
      expiryDate: body.expiryDate ? String(body.expiryDate).slice(0, 10) : null,
      image: String(body.image ?? `images/cat-${String(body.category ?? "groceries").toLowerCase()}.jpg`),
      unit: String(body.unit ?? "unit"),
      threshold: Math.max(1, Math.round(Number(body.threshold ?? 10))),
      active: true,
    })
    .returning();

  return NextResponse.json({ ok: true, product: rows[0] }, { status: 201 });
}

export async function PUT(req: NextRequest) {
  await ensureSeed();
  const body = await req.json().catch(() => ({}) as Record<string, string>);
  const id = Number(body.id);
  if (!id) return NextResponse.json({ ok: false, error: "Product id required." }, { status: 400 });

  const patch: Record<string, unknown> = {};
  if (body.productName !== undefined) patch.productName = String(body.productName).trim();
  if (body.category !== undefined && CATEGORIES.includes(String(body.category))) patch.category = body.category;
  if (body.price !== undefined) patch.price = Math.round(Number(body.price) * 100);
  if (body.stockQuantity !== undefined) patch.stockQuantity = Math.max(0, Math.round(Number(body.stockQuantity)));
  if (body.expiryDate !== undefined) patch.expiryDate = body.expiryDate ? String(body.expiryDate).slice(0, 10) : null;
  if (body.unit !== undefined) patch.unit = String(body.unit);
  if (body.threshold !== undefined) patch.threshold = Math.max(1, Math.round(Number(body.threshold)));
  if (body.active !== undefined) patch.active = Boolean(body.active);
  if (body.image !== undefined) patch.image = String(body.image);

  const rows = await db.update(products).set(patch).where(eq(products.id, id)).returning();
  if (!rows.length) return NextResponse.json({ ok: false, error: "Product not found." }, { status: 404 });
  return NextResponse.json({ ok: true, product: rows[0] });
}

export async function DELETE(req: NextRequest) {
  await ensureSeed();
  const id = Number(new URL(req.url).searchParams.get("id"));
  if (!id) return NextResponse.json({ ok: false, error: "Product id required." }, { status: 400 });
  // Soft delete keeps historical order lines intact.
  const rows = await db.update(products).set({ active: false }).where(eq(products.id, id)).returning();
  if (!rows.length) return NextResponse.json({ ok: false, error: "Product not found." }, { status: 404 });
  void sql;
  return NextResponse.json({ ok: true });
}
