import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { couponsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { requireAuth } from "../lib/auth";

const router: IRouter = Router();

router.post("/coupons/validate", requireAuth, async (req, res): Promise<void> => {
  const { code, orderAmount } = req.body;
  if (!code || !orderAmount) { res.status(400).json({ error: "code and orderAmount required" }); return; }

  const [coupon] = await db.select().from(couponsTable).where(eq(couponsTable.code, (code as string).toUpperCase())).limit(1);

  if (!coupon || !coupon.isActive) {
    res.json({ valid: false, discountAmount: null, message: "Invalid or inactive coupon" });
    return;
  }
  if (coupon.expiresAt && new Date(coupon.expiresAt) < new Date()) {
    res.json({ valid: false, discountAmount: null, message: "Coupon has expired" });
    return;
  }
  if (coupon.maxUsage && coupon.usageCount >= coupon.maxUsage) {
    res.json({ valid: false, discountAmount: null, message: "Coupon usage limit reached" });
    return;
  }
  if (coupon.minOrderAmount && orderAmount < coupon.minOrderAmount) {
    res.json({ valid: false, discountAmount: null, message: `Minimum order amount is $${coupon.minOrderAmount}` });
    return;
  }

  const discountAmount = coupon.type === "percentage" ? orderAmount * (coupon.value / 100) : coupon.value;
  res.json({ valid: true, discountAmount: Math.round(discountAmount * 100) / 100, message: `${coupon.type === "percentage" ? coupon.value + "%" : "$" + coupon.value} discount applied` });
});

export default router;
