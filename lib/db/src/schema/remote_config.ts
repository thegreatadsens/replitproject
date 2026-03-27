import { pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const remoteConfigTable = pgTable("remote_config", {
  id: serial("id").primaryKey(),
  key: text("key").notNull().unique(),
  value: text("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertRemoteConfigSchema = createInsertSchema(remoteConfigTable).omit({ id: true, updatedAt: true });
export type InsertRemoteConfig = z.infer<typeof insertRemoteConfigSchema>;
export type RemoteConfig = typeof remoteConfigTable.$inferSelect;
