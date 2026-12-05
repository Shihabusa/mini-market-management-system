import {
  boolean,
  date,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  varchar,
} from "drizzle-orm/pg-core";

/**
 * Mini Market Management System — relational schema.
 * Mirrors the SQL Server tables from the project proposal:
 * Users, Products, Orders, OrderDetails, Payments.
 */

export const users = pgTable("users", {
  id: serial("userid").primaryKey(),
  fullName: varchar("fullname", { length: 120 }).notNull(),
  username: varchar("username", { length: 120 }).notNull().unique(),
  email: varchar("email", { length: 160 }),
  password: varchar("password", { length: 120 }).notNull(),
  role: varchar("role", { length: 24 }).notNull(), // customer | owner | delivery
  phone: varchar("phone", { length: 32 }),
  address: text("address"),
  company: varchar("company", { length: 120 }),
  status: varchar("status", { length: 24 }).notNull().default("active"), // active | pending | suspended
  available: boolean("available").notNull().default(true),
  joinedAt: timestamp("joined_at").notNull().defaultNow(),
});

export const products = pgTable("products", {
  id: serial("productid").primaryKey(),
  productName: varchar("product_name", { length: 160 }).notNull(),
  category: varchar("category", { length: 40 }).notNull(),
  price: integer("price_cents").notNull(), // stored in cents to keep money exact
  stockQuantity: integer("stock_quantity").notNull().default(0),
  expiryDate: date("expiry_date"),
  image: varchar("image", { length: 240 }),
  unit: varchar("unit", { length: 40 }),
  threshold: integer("threshold").notNull().default(10),
  active: boolean("active").notNull().default(true),
});

export const orders = pgTable("orders", {
  id: serial("orderid").primaryKey(),
  customerId: integer("customer_id").notNull(),
  deliveryId: integer("delivery_id"),
  orderDate: timestamp("order_date").notNull().defaultNow(),
  totalAmount: integer("total_amount_cents").notNull().default(0),
  deliveryFee: integer("delivery_fee_cents").notNull().default(0),
  paymentMethod: varchar("payment_method", { length: 32 }).notNull().default("Cash on Delivery"),
  orderStatus: varchar("order_status", { length: 32 }).notNull().default("Pending"),
  deliveryAddress: text("delivery_address"),
  phone: varchar("phone", { length: 32 }),
  failReason: varchar("fail_reason", { length: 200 }),
  pickedUpAt: timestamp("picked_up_at"),
  deliveredAt: timestamp("delivered_at"),
  codSettled: boolean("cod_settled").notNull().default(false),
});

export const orderDetails = pgTable("order_details", {
  id: serial("detailid").primaryKey(),
  orderId: integer("order_id").notNull(),
  productId: integer("product_id").notNull(),
  quantity: integer("quantity").notNull(),
  unitPrice: integer("unit_price_cents").notNull(),
  subTotal: integer("sub_total_cents").notNull(),
});

export const payments = pgTable("payments", {
  id: serial("paymentid").primaryKey(),
  orderId: integer("order_id").notNull(),
  amountPaid: integer("amount_paid_cents").notNull(),
  paymentStatus: varchar("payment_status", { length: 32 }).notNull().default("Paid"),
  method: varchar("method", { length: 32 }).notNull().default("Cash on Delivery"),
  transactionDate: timestamp("transaction_date").notNull().defaultNow(),
});

export type User = typeof users.$inferSelect;
export type Product = typeof products.$inferSelect;
export type Order = typeof orders.$inferSelect;
export type OrderDetail = typeof orderDetails.$inferSelect;
export type Payment = typeof payments.$inferSelect;
