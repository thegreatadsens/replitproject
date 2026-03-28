import { pgTable, serial, integer, text, boolean, timestamp } from "drizzle-orm/pg-core";
import { productsTable } from "./products";

export const stockAlertsTable = pgTable("stock_alerts", {
  id: serial("id").primaryKey(),
  productId: integer("product_id").notNull().references(() => productsTable.id, { onDelete: "cascade" }),
  alertType: text("alert_type").notNull().$type<"low_stock" | "out_of_stock" | "back_in_stock">(),
  threshold: integer("threshold").notNull().default(5),
  currentStock: integer("current_stock").notNull().default(0),
  isResolved: boolean("is_resolved").notNull().default(false),
  notifiedAt: timestamp("notified_at", { withTimezone: true }),
  resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type StockAlert = typeof stockAlertsTable.$inferSelect;
export type InsertStockAlert = typeof stockAlertsTable.$inferInsert;
