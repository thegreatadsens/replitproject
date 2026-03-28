import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { pushNotificationsTable, usersTable } from "@workspace/db";
import { isNotNull, sql } from "drizzle-orm";
import { requireAdmin } from "../../lib/auth";
import { pushToAllUsers } from "../../lib/push-helper";
import { isFcmEnabled } from "../../lib/fcm-push";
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

  let sent = 0;
  let failed = 0;
  let totalTargeted = 0;

  if (!scheduledAt) {
    const usersWithAnyToken = await db
      .select({ fcmToken: usersTable.fcmToken, pushToken: usersTable.pushToken })
      .from(usersTable)
      .where(isNotNull(usersTable.pushToken));
    totalTargeted = usersWithAnyToken.length;

    const result = await pushToAllUsers(title, body, { segment });
    sent = result.sent;
    failed = result.failed;
  } else {
    const usersCount = await db
      .select({ id: usersTable.id })
      .from(usersTable)
      .where(isNotNull(usersTable.pushToken));
    totalTargeted = usersCount.length;
    sent = totalTargeted;
  }

  await db.insert(pushNotificationsTable).values({
    title,
    body,
    segment,
    sentCount: sent,
    failedCount: failed,
    scheduledAt: scheduledAt ? new Date(scheduledAt) : null,
  });

  logger.info({ title, sent, failed, totalTargeted, scheduledAt }, "Admin push notification dispatched");

  res.json({
    sent,
    failed,
    totalTargeted,
    message: scheduledAt
      ? `Notification scheduled for ${totalTargeted} users`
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

router.get("/admin/notifications/status", requireAdmin, async (_req, res): Promise<void> => {
  const [usersWithFcm] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(usersTable)
    .where(isNotNull(usersTable.fcmToken));

  const [usersWithExpo] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(usersTable)
    .where(isNotNull(usersTable.pushToken));

  res.json({
    fcmEnabled: isFcmEnabled(),
    fcmTokenCount: usersWithFcm?.count ?? 0,
    expoTokenCount: usersWithExpo?.count ?? 0,
  });
});

export default router;
