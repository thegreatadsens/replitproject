import { pgTable, serial, text, integer, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const statusRewritesTable = pgTable("status_rewrites", {
  id: serial("id").primaryKey(),
  supplierStatus: text("supplier_status").notNull().unique(),
  brandedStatus: text("branded_status").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertStatusRewriteSchema = createInsertSchema(statusRewritesTable).omit({ id: true, updatedAt: true });
export type InsertStatusRewrite = z.infer<typeof insertStatusRewriteSchema>;
export type StatusRewrite = typeof statusRewritesTable.$inferSelect;
