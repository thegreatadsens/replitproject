import { Router, type IRouter } from "express";
import bcrypt from "bcryptjs";
import { db } from "@workspace/db";
import { adminUsersTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { signToken } from "../../lib/auth";

const router: IRouter = Router();

router.post("/admin/auth/login", async (req, res): Promise<void> => {
  const { email, password } = req.body;
  if (!email || !password) { res.status(400).json({ error: "email and password required" }); return; }

  const [admin] = await db.select().from(adminUsersTable).where(eq(adminUsersTable.email, email)).limit(1);
  if (!admin || !admin.isActive) { res.status(401).json({ error: "Invalid credentials" }); return; }

  const valid = await bcrypt.compare(password, admin.passwordHash);
  if (!valid) { res.status(401).json({ error: "Invalid credentials" }); return; }

  const token = signToken({ userId: admin.id, role: "admin" });
  res.json({
    token,
    user: { id: admin.id, name: admin.name, email: admin.email, role: admin.role, isBlocked: false, createdAt: admin.createdAt.toISOString() },
  });
});

export default router;
