import { NextRequest, NextResponse } from "next/server";
import { and, eq, count } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { ensureSeed, getUserByUsername } from "@/lib/seed";
import { hashPassword } from "@/lib/format";
import { publicUser } from "@/lib/auth";

export async function POST(req: NextRequest) {
  await ensureSeed();
  const body = await req.json().catch(() => ({}) as Record<string, unknown>);

  if (body.action === "login") {
    const role = String(body.role ?? "");
    const username = String(body.username ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");

    if (!username || !password || !role) {
      return NextResponse.json({ ok: false, error: "Username, password and role are required." }, { status: 400 });
    }

    const user = await getUserByUsername(username, role);
    if (!user || user.password !== hashPassword(password)) {
      return NextResponse.json(
        { ok: false, error: `Credentials not recognised for the ${role} role.` },
        { status: 401 },
      );
    }
    if (user.status === "suspended") {
      return NextResponse.json({ ok: false, error: "This account has been suspended." }, { status: 403 });
    }
    if (user.role === "delivery" && user.status === "pending") {
      return NextResponse.json(
        { ok: false, error: "Delivery account awaiting shop owner approval." },
        { status: 403 },
      );
    }
    return NextResponse.json({ ok: true, user: publicUser(user) });
  }

  if (body.action === "register") {
    const role = String(body.role ?? "customer");
    if (role === "owner") {
      return NextResponse.json({ ok: false, error: "Shop owner accounts are created by the administrator." }, { status: 403 });
    }
    const username = String(body.username ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");
    const fullName = String(body.fullName ?? "").trim();

    if (fullName.length < 2) return NextResponse.json({ ok: false, error: "Full name is required." }, { status: 400 });
    if (!/^[a-z0-9._-]{3,24}$/.test(username)) {
      return NextResponse.json(
        { ok: false, error: "Username must be 3–24 characters: letters, numbers, . _ -" },
        { status: 400 },
      );
    }
    if (password.length < 6) {
      return NextResponse.json({ ok: false, error: "Password must be at least 6 characters." }, { status: 400 });
    }

    const clash = await db.select({ id: users.id }).from(users).where(eq(users.username, username)).limit(1);
    if (clash.length) return NextResponse.json({ ok: false, error: "That username is already taken." }, { status: 409 });

    const [{ value: total }] = await db.select({ value: count() }).from(users);
    const inserted = await db
      .insert(users)
      .values({
        fullName,
        username,
        email: String(body.email ?? "").trim() || null,
        password: hashPassword(password),
        role,
        phone: String(body.phone ?? "").trim() || null,
        address: String(body.address ?? "").trim() || null,
        company: role === "delivery" ? String(body.company ?? "").trim() || null : null,
        status: role === "delivery" && total > 1 ? "pending" : "active",
        available: true,
      })
      .returning();

    return NextResponse.json({ ok: true, user: publicUser(inserted[0]) }, { status: 201 });
  }

  if (body.action === "updateProfile") {
    const id = Number(body.id);
    const fields: Record<string, string | null> = {};
    if (body.phone !== undefined) fields.phone = String(body.phone) || null;
    if (body.address !== undefined) fields.address = String(body.address) || null;
    if (body.email !== undefined) fields.email = String(body.email) || null;
    if (body.fullName !== undefined) fields.fullName = String(body.fullName);
    if (body.password !== undefined && String(body.password).length >= 6) {
      fields.password = hashPassword(String(body.password));
    }
    const rows = await db.update(users).set(fields).where(eq(users.id, id)).returning();
    if (!rows.length) return NextResponse.json({ ok: false, error: "User not found." }, { status: 404 });
    return NextResponse.json({ ok: true, user: publicUser(rows[0]) });
  }

  if (body.action === "setAvailability") {
    const rows = await db
      .update(users)
      .set({ available: Boolean(body.available) })
      .where(eq(users.id, Number(body.id)))
      .returning();
    return NextResponse.json({ ok: true, user: rows[0] ? publicUser(rows[0]) : null });
  }

  if (body.action === "approvePartner") {
    const rows = await db
      .update(users)
      .set({ status: String(body.status) })
      .where(and(eq(users.id, Number(body.id)), eq(users.role, "delivery")))
      .returning();
    return NextResponse.json({ ok: true, user: rows[0] ? publicUser(rows[0]) : null });
  }

  return NextResponse.json({ ok: false, error: "Unknown action." }, { status: 400 });
}
