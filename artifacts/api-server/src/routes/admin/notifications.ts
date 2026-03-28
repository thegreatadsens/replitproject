import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { pushNotificationsTable, usersTable } from "@workspace/db";
import { isNotNull, sql } from "drizzle-orm";
import { requireAdmin } from "../../lib/auth";
import { sendExpoPushNotification } from "../../lib/expo-push";
import { logger } from "../../lib/logger";

const router: IRouter = Router();

router.post("/admin/notifications/send", requireAdmin, async (req, res): Promise<void> => {
  const { title, body, segment, scheduledAt } = req.body as {
    title: string; body: string; segment: string; scheduledAt?: string;
  };
  if (!title || !body || !segment) {
    res.status(400).json({ error: "title, body, segment required" });
    return;
  }

  // Fetch all users with push tokens
  const usersWithTokens = await db
    .select({ pushToken: usersTable.pushToken })
    .from(usersTable)
    .where(isNotNull(usersTable.pushToken));

  const tokens = usersWithTokens
    .map(u => u.pushToken)
    .filter((t): t is string => typeof t === "string" && t.startsWith("ExponentPushToken["));

  let sent = 0;
  let failed = 0;

  if (tokens.length > 0 && !scheduledAt) {
    // Send immediately in batches of 100 (Expo limit)
    const BATCH_SIZE = 100;
    for (let i = 0; i < tokens.length; i += BATCH_SIZE) {
      const batch = tokens.slice(i, i + BATCH_SIZE);
      try {
        await sendExpoPushNotification(
          batch.map(token => ({ to: token, title, body, sound: "default" as const }))
        );
        sent += batch.length;
      } catch (err) {
        logger.error({ err }, `Push batch ${i}–${i + batch.length} failed`);
        failed += batch.length;
      }
    }
  } else {
    // Scheduled: just record — background scheduler can deliver these
    sent = tokens.length;
  }

  await db.insert(pushNotificationsTable).values({
    title,
    body,
    segment,
    sentCount: sent,
    failedCount: failed,
    scheduledAt: scheduledAt ? new Date(scheduledAt) : null,
  });

  res.json({
    sent,
    failed,
    totalTargeted: tokens.length,
    message: scheduledAt
      ? `Notification scheduled for ${tokens.length} users`
      : `Notification sent to ${sent} users${failed > 0 ? ` (${failed} failed)` : ""}`,
  });
});

router.get("/admin/notifications", requireAdmin, async (_req, res): Promise<void> => {
  const notifs = await db
    .select()
    .from(pushNotificationsTable)
    .orderBy(sql`${pushNotificationsTable.createdAt} desc`);
  res.json(
    notifs.map(n => ({
      id: n.id,
      title: n.title,
      body: n.body,
      segment: n.segment,
      sentCount: n.sentCount,
      failedCount: n.failedCount,
      scheduledAt: n.scheduledAt?.toISOString() ?? null,
      createdAt: n.createdAt.toISOString(),
    }))
  );
});

export default router;
