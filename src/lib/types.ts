export type Role = "customer" | "owner" | "delivery";

export type User = {
  id: number;
  fullName: string;
  username: string;
  email: string | null;
  role: Role;
  phone: string | null;
  address: string | null;
  company: string | null;
  status: string;
  available: boolean;
  joinedAt: string;
};

export type Product = {
  id: number;
  productName: string;
  category: string;
  price: number;
  stockQuantity: number;
  expiryDate: string | null;
  image: string | null;
  unit: string | null;
  threshold: number;
  active: boolean;
};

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

export const ORDER_STAGES = ["Pending", "Confirmed", "Picked Up", "Out for Delivery", "Delivered"] as const;

export const CATEGORY_IMAGE: Record<string, string> = {
  Groceries: "images/cat-groceries.jpg",
  Dairy: "images/cat-dairy.jpg",
  Snacks: "images/cat-snacks.jpg",
  Beverages: "images/cat-beverages.jpg",
};

export const STATUS_STYLE: Record<string, { bg: string; fg: string; label?: string }> = {
  Pending: { bg: "bg-amber/15", fg: "text-amber" },
  Confirmed: { bg: "bg-ledger/15", fg: "text-ledger" },
  "Picked Up": { bg: "bg-vermilion/12", fg: "text-vermilion-dark" },
  "Out for Delivery": { bg: "bg-vermilion/15", fg: "text-vermilion" },
  Delivered: { bg: "bg-ledger/20", fg: "text-ledger" },
  Rejected: { bg: "bg-ink/10", fg: "text-ink-soft" },
  Cancelled: { bg: "bg-ink/10", fg: "text-ink-soft" },
  "Delivery Failed": { bg: "bg-vermilion/20", fg: "text-vermilion-dark" },
};

export async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const data = (await res.json().catch(() => ({}))) as T & { ok?: boolean; error?: string };
  if (!res.ok || data.ok === false) {
    throw new Error(data?.error ?? `Request failed (${res.status})`);
  }
  return data;
}
