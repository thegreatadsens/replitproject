import { Router, type IRouter } from "express";
import bcrypt from "bcryptjs";
import { db } from "@workspace/db";
import { usersTable, addressesTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { signToken, requireAuth } from "../lib/auth";
import {
  RegisterCustomerBody,
  LoginCustomerBody,
  UpdateCustomerProfileBody,
  AddCustomerAddressBody,
  DeleteCustomerAddressParams,
} from "@workspace/api-zod";

const router: IRouter = Router();

router.post("/auth/register", async (req, res): Promise<void> => {
  const parsed = RegisterCustomerBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const { name, email, password, phone } = parsed.data;

  const existing = await db.select().from(usersTable).where(eq(usersTable.email, email)).limit(1);
  if (existing.length > 0) {
    res.status(400).json({ error: "Email already registered" });
    return;
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const [user] = await db.insert(usersTable).values({ name, email, passwordHash, phone: phone ?? null }).returning();
  const token = signToken({ userId: user.id, role: "customer" });

  res.status(201).json({
    token,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      avatarUrl: user.avatarUrl,
      country: user.country,
      isBlocked: user.isBlocked,
      createdAt: user.createdAt.toISOString(),
    },
  });
});

router.post("/auth/login", async (req, res): Promise<void> => {
  const parsed = LoginCustomerBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const { email, password } = parsed.data;

  const [user] = await db.select().from(usersTable).where(eq(usersTable.email, email)).limit(1);
  if (!user) {
    res.status(401).json({ error: "Invalid credentials" });
    return;
  }
  if (user.isBlocked) {
    res.status(403).json({ error: "Account is blocked" });
    return;
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    res.status(401).json({ error: "Invalid credentials" });
    return;
  }

  const token = signToken({ userId: user.id, role: "customer" });
  res.json({
    token,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      avatarUrl: user.avatarUrl,
      country: user.country,
      isBlocked: user.isBlocked,
      createdAt: user.createdAt.toISOString(),
    },
  });
});

router.get("/auth/me", requireAuth, async (req, res): Promise<void> => {
  const userId = req.user!.userId;
  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, userId)).limit(1);
  if (!user) {
    res.status(404).json({ error: "User not found" });
    return;
  }
  res.json({
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    avatarUrl: user.avatarUrl,
    country: user.country,
    isBlocked: user.isBlocked,
    createdAt: user.createdAt.toISOString(),
  });
});

router.put("/auth/profile", requireAuth, async (req, res): Promise<void> => {
  const userId = req.user!.userId;
  const parsed = UpdateCustomerProfileBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const updates: Record<string, unknown> = {};
  if (parsed.data.name !== undefined) updates.name = parsed.data.name;
  if (parsed.data.phone !== undefined) updates.phone = parsed.data.phone;
  if (parsed.data.avatarUrl !== undefined) updates.avatarUrl = parsed.data.avatarUrl;

  const [user] = await db.update(usersTable).set(updates).where(eq(usersTable.id, userId)).returning();
  res.json({
    id: user.id, name: user.name, email: user.email, phone: user.phone,
    avatarUrl: user.avatarUrl, country: user.country, isBlocked: user.isBlocked,
    createdAt: user.createdAt.toISOString(),
  });
});

router.get("/auth/addresses", requireAuth, async (req, res): Promise<void> => {
  const userId = req.user!.userId;
  const addresses = await db.select().from(addressesTable).where(eq(addressesTable.userId, userId));
  res.json(addresses.map(a => ({
    id: a.id, label: a.label, fullName: a.fullName, phone: a.phone,
    addressLine1: a.addressLine1, addressLine2: a.addressLine2,
    city: a.city, state: a.state, country: a.country, postalCode: a.postalCode, isDefault: a.isDefault,
  })));
});

router.post("/auth/addresses", requireAuth, async (req, res): Promise<void> => {
  const userId = req.user!.userId;
  const parsed = AddCustomerAddressBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [addr] = await db.insert(addressesTable).values({ ...parsed.data, userId }).returning();
  res.status(201).json({
    id: addr.id, label: addr.label, fullName: addr.fullName, phone: addr.phone,
    addressLine1: addr.addressLine1, addressLine2: addr.addressLine2,
    city: addr.city, state: addr.state, country: addr.country, postalCode: addr.postalCode, isDefault: addr.isDefault,
  });
});

router.delete("/auth/addresses/:id", requireAuth, async (req, res): Promise<void> => {
  const userId = req.user!.userId;
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }
  const [addr] = await db.select().from(addressesTable).where(and(eq(addressesTable.id, id), eq(addressesTable.userId, userId))).limit(1);
  if (!addr) { res.status(404).json({ error: "Address not found" }); return; }
  await db.delete(addressesTable).where(and(eq(addressesTable.id, id), eq(addressesTable.userId, userId)));
  res.sendStatus(204);
});

router.post("/auth/push-token", requireAuth, async (req, res): Promise<void> => {
  const userId = req.user!.userId;
  const { token } = req.body as { token?: unknown };
  if (!token || typeof token !== "string") {
    res.status(400).json({ error: "token required" });
    return;
  }
  await db.update(usersTable).set({ pushToken: token }).where(eq(usersTable.id, userId));
  res.json({ ok: true });
});

async function saveFcmToken(req: import("express").Request, res: import("express").Response): Promise<void> {
  const userId = req.user!.userId;
  const { token } = req.body as { token?: unknown };
  if (!token || typeof token !== "string") {
    res.status(400).json({ error: "token required" });
    return;
  }
  await db.update(usersTable).set({ fcmToken: token }).where(eq(usersTable.id, userId));
  try {
    const { subscribeTokenToAllCustomersTopic } = await import("../lib/fcm-push");
    await subscribeTokenToAllCustomersTopic(token);
  } catch { }
  res.json({ ok: true });
}

router.post("/auth/fcm-token", requireAuth, saveFcmToken);
router.post("/customer/fcm-token", requireAuth, saveFcmToken);

export default router;
