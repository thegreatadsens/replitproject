import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { pushNotificationsTable, usersTable } from "@workspace/db";
import { isNotNull, or, sql } from "drizzle-orm";
import { requireAdmin } from "../../lib/auth";
import { pushToSegment } from "../../lib/push-helper";
import type { PushSegment } from "../../lib/push-helper";
import { isFcmEnabled } from "../../lib/fcm-push";
import { logger } from "../../lib/logger";

const router: IRouter = Router();

const VALID_SEGMENTS = new Set<string>(["all", "cart_abandoners", "new_users", "repeat_buyers"]);

router.post("/admin/notifications/send", requireAdmin, async (req, res): Promise<void> => {
  const { title, body, segment, scheduledAt } = req.body as {
    title: string; body: string; segment: string; scheduledAt?: string;
  };
  if (!title || !body || !segment) {
    res.status(400).json({ error: "title, body, segment required" });
    return;
  }
  if (!VALID_SEGMENTS.has(segment)) {
    res.status(400).json({ error: `segment must be one of: ${[...VALID_SEGMENTS].join(", ")}` });
    return;
  }

  const pushSegment = segment as PushSegment;
  let sent = 0;
  let failed = 0;
  let fcmSent = 0;
  let fcmFailed = 0;
  let expoSent = 0;
  let expoFailed = 0;
  let channel: string = "mixed";
  let totalTargeted = 0;
  let isTopicBroadcast = false;

  if (!scheduledAt) {
    const pushResult = await pushToSegment(pushSegment, title, body, { segment });
    sent = pushResult.sent;
    failed = pushResult.failed;
    fcmSent = pushResult.fcmSent;
    fcmFailed = pushResult.fcmFailed;
    expoSent = pushResult.expoSent;
    expoFailed = pushResult.expoFailed;
    channel = pushResult.channel;
    isTopicBroadcast = pushResult.channel === "topic";
    totalTargeted = sent + failed;
  } else {
    const usersCount = await db
      .select({ id: usersTable.id })
      .from(usersTable)
      .where(or(isNotNull(usersTable.pushToken), isNotNull(usersTable.fcmToken)));
    totalTargeted = usersCount.length;
    sent = totalTargeted;
  }

  await db.insert(pushNotificationsTable).values({
    title,
    body,
    segment,
    sentCount: sent,
    failedCount: failed,
    fcmSent,
    fcmFailed,
    expoSent,
    expoFailed,
    channel,
    scheduledAt: scheduledAt ? new Date(scheduledAt) : null,
  });

  logger.info({ title, segment, sent, failed, fcmSent, expoSent, channel, isTopicBroadcast, scheduledAt }, "Admin push notification dispatched");

  res.json({
    sent,
    failed,
    fcmSent,
    fcmFailed,
    expoSent,
    expoFailed,
    channel,
    isTopicBroadcast,
    totalTargeted,
    message: scheduledAt
      ? `Notification scheduled for ${totalTargeted} users`
      : isTopicBroadcast
        ? `Topic broadcast dispatched via FCM /topics/all_users${expoSent > 0 ? ` + ${expoSent} Expo fallback` : ""}`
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
      fcmSent: n.fcmSent,
      fcmFailed: n.fcmFailed,
      expoSent: n.expoSent,
      expoFailed: n.expoFailed,
      channel: n.channel,
      scheduledAt: n.scheduledAt?.toISOString() ?? null,
      createdAt: n.createdAt.toISOString(),
    }))
  );
});

router.get("/admin/notifications/status", requireAdmin, async (_req, res): Promise<void> => {
  const [withFcm] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(usersTable)
    .where(isNotNull(usersTable.fcmToken));

  const [withExpo] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(usersTable)
    .where(isNotNull(usersTable.pushToken));

  res.json({
    fcmEnabled: isFcmEnabled(),
    fcmTokenCount: withFcm?.count ?? 0,
    expoTokenCount: withExpo?.count ?? 0,
  });
});

export default router;
