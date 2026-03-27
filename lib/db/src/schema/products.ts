import { pgTable, serial, text, boolean, integer, real, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const productsTable = pgTable("products", {
  id: serial("id").primaryKey(),
  type: text("type").notNull().default("own"),
  title: text("title").notNull(),
  customTitle: text("custom_title"),
  description: text("description"),
  price: real("price").notNull(),
  salePrice: real("sale_price"),
  alidropshipCost: real("alidropship_cost"),
  stockQty: integer("stock_qty").notNull().default(0),
  inStock: boolean("in_stock").notNull().default(true),
  categoryId: integer("category_id"),
  isFeatured: boolean("is_featured").notNull().default(false),
  isNewArrival: boolean("is_new_arrival").notNull().default(false),
  isBestSeller: boolean("is_best_seller").notNull().default(false),
  isTrending: boolean("is_trending").notNull().default(false),
  isVisible: boolean("is_visible").notNull().default(true),
  deliveryText: text("delivery_text"),
  woocommerceId: integer("woocommerce_id"),
  aliproviderId: text("aliprovider_id"),
  supplierLink: text("supplier_link"),
  lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertProductSchema = createInsertSchema(productsTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertProduct = z.infer<typeof insertProductSchema>;
export type Product = typeof productsTable.$inferSelect;
