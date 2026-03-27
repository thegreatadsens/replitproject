import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { usersTable, ordersTable } from "@workspace/db";
import { eq, like, and, sql, inArray } from "drizzle-orm";
import { requireAdmin } from "../../lib/auth";

const router: IRouter = Router();

router.get("/admin/customers", requireAdmin, async (req, res): Promise<void> => {
  const page = parseInt(req.query.page as string || "1", 10);
  const limit = parseInt(req.query.limit as string || "20", 10);
  const offset = (page - 1) * limit;
  const search = req.query.search as string | undefined;

  const conditions = search ? [like(usersTable.name, `%${search}%`)] : [];
  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const [totalResult, users] = await Promise.all([
    db.select({ count: sql<number>`count(*)` }).from(usersTable).where(whereClause),
    db.select().from(usersTable).where(whereClause).limit(limit).offset(offset),
  ]);

  const userIds = users.map(u => u.id);
  const orderStats = userIds.length > 0
    ? await db.select({ userId: ordersTable.userId, totalOrders: sql<number>`count(*)`, totalSpent: sql<number>`COALESCE(SUM(total),0)` })
        .from(ordersTable).where(inArray(ordersTable.userId, userIds)).groupBy(ordersTable.userId)
    : [];

  const items = users.map(u => {
    const stats = orderStats.find(s => s.userId === u.id);
    return {
      id: u.id, name: u.name, email: u.email, phone: u.phone, country: u.country,
      totalOrders: Number(stats?.totalOrders || 0), totalSpent: Number(stats?.totalSpent || 0),
      isBlocked: u.isBlocked, createdAt: u.createdAt.toISOString(),
    };
  });

  res.json({ items, total: Number(totalResult[0]?.count || 0), page, totalPages: Math.ceil(Number(totalResult[0]?.count || 0) / limit) });
});

router.put("/admin/customers/:id/block", requireAdmin, async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);
  const { isBlocked } = req.body;
  const [user] = await db.update(usersTable).set({ isBlocked: isBlocked === true }).where(eq(usersTable.id, id)).returning();
  if (!user) { res.status(404).json({ error: "User not found" }); return; }
  res.json({ id: user.id, name: user.name, email: user.email, phone: user.phone, country: user.country, totalOrders: 0, totalSpent: 0, isBlocked: user.isBlocked, createdAt: user.createdAt.toISOString() });
});

export default router;
