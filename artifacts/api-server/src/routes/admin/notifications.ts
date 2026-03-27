import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { pushNotificationsTable, usersTable } from "@workspace/db";
import { eq, sql } from "drizzle-orm";
import { requireAdmin } from "../../lib/auth";

const router: IRouter = Router();

router.post("/admin/notifications/send", requireAdmin, async (req, res): Promise<void> => {
  const { title, body, segment, scheduledAt } = req.body;
  if (!title || !body || !segment) { res.status(400).json({ error: "title, body, segment required" }); return; }

  const [{ count }] = await db.select({ count: sql<number>`count(*)` }).from(usersTable);
  const sent = Number(count);

  const [notif] = await db.insert(pushNotificationsTable).values({
    title, body, segment, sentCount: sent, failedCount: 0,
    scheduledAt: scheduledAt ? new Date(scheduledAt) : null,
  }).returning();

  res.json({ sent, failed: 0, message: `Notification queued for ${sent} users` });
});

router.get("/admin/notifications", requireAdmin, async (_req, res): Promise<void> => {
  const notifs = await db.select().from(pushNotificationsTable);
  res.json(notifs.map(n => ({ id: n.id, title: n.title, body: n.body, segment: n.segment, sentCount: n.sentCount, failedCount: n.failedCount, createdAt: n.createdAt.toISOString() })));
});

export default router;
