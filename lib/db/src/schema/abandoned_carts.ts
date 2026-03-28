import { pgTable, serial, integer, text, real, timestamp, json } from "drizzle-orm/pg-core";
import { usersTable } from "./users";

export const abandonedCartsTable = pgTable("abandoned_carts", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").references(() => usersTable.id, { onDelete: "cascade" }),
  sessionId: text("session_id"),
  email: text("email"),
  phone: text("phone"),
  items: json("items").$type<Array<{ productId: number; title: string; price: number; quantity: number; imageUrl: string | null }>>().notNull().default([]),
  totalValue: real("total_value").notNull().default(0),
  reminderSentAt: timestamp("reminder_sent_at", { withTimezone: true }),
  recoveredAt: timestamp("recovered_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export type AbandonedCart = typeof abandonedCartsTable.$inferSelect;
export type InsertAbandonedCart = typeof abandonedCartsTable.$inferInsert;
