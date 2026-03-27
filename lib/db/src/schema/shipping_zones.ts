import { pgTable, serial, text, real, integer, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const shippingZonesTable = pgTable("shipping_zones", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  countries: text("countries").array().notNull().default([]),
  deliveryDaysMin: integer("delivery_days_min").notNull().default(3),
  deliveryDaysMax: integer("delivery_days_max").notNull().default(7),
  shippingCost: real("shipping_cost").notNull().default(0),
  freeShippingThreshold: real("free_shipping_threshold"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertShippingZoneSchema = createInsertSchema(shippingZonesTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertShippingZone = z.infer<typeof insertShippingZoneSchema>;
export type ShippingZone = typeof shippingZonesTable.$inferSelect;
