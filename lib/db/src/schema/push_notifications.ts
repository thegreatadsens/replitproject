import { pgTable, serial, text, integer, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const pushNotificationsTable = pgTable("push_notifications", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  body: text("body").notNull(),
  segment: text("segment").notNull().default("all"),
  sentCount: integer("sent_count").notNull().default(0),
  failedCount: integer("failed_count").notNull().default(0),
  fcmSent: integer("fcm_sent").notNull().default(0),
  fcmFailed: integer("fcm_failed").notNull().default(0),
  expoSent: integer("expo_sent").notNull().default(0),
  expoFailed: integer("expo_failed").notNull().default(0),
  channel: text("channel").notNull().default("mixed"),
  scheduledAt: timestamp("scheduled_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertPushNotificationSchema = createInsertSchema(pushNotificationsTable).omit({ id: true, createdAt: true });
export type InsertPushNotification = z.infer<typeof insertPushNotificationSchema>;
export type PushNotification = typeof pushNotificationsTable.$inferSelect;
