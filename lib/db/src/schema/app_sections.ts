import { pgTable, serial, text, boolean, integer, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const appSectionsTable = pgTable("app_sections", {
  id: serial("id").primaryKey(),
  key: text("key").notNull().unique(),
  label: text("label").notNull(),
  isVisible: boolean("is_visible").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  productLimit: integer("product_limit").notNull().default(10),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertAppSectionSchema = createInsertSchema(appSectionsTable).omit({ id: true, updatedAt: true });
export type InsertAppSection = z.infer<typeof insertAppSectionSchema>;
export type AppSection = typeof appSectionsTable.$inferSelect;
