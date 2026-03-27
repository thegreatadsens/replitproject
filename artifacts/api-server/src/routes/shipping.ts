import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { shippingZonesTable } from "@workspace/db";

const router: IRouter = Router();

router.get("/shipping/zones", async (_req, res): Promise<void> => {
  const zones = await db.select().from(shippingZonesTable);
  res.json(zones.map(z => ({
    id: z.id, name: z.name, countries: z.countries,
    deliveryDaysMin: z.deliveryDaysMin, deliveryDaysMax: z.deliveryDaysMax,
    shippingCost: z.shippingCost, freeShippingThreshold: z.freeShippingThreshold,
  })));
});

export default router;
