import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { productReviewsTable, productsTable } from "@workspace/db";
import { eq, and, desc, avg, count, sql } from "drizzle-orm";

const router: IRouter = Router();

router.get("/products/:id/reviews", async (req, res): Promise<void> => {
  const productId = parseInt(req.params.id, 10);
  if (isNaN(productId)) { res.status(400).json({ error: "Invalid id" }); return; }

  const page = parseInt(req.query.page as string || "1", 10);
  const limit = Math.min(parseInt(req.query.limit as string || "10", 10), 50);
  const offset = (page - 1) * limit;

  const [reviews, agg] = await Promise.all([
    db.select().from(productReviewsTable)
      .where(and(eq(productReviewsTable.productId, productId), eq(productReviewsTable.isApproved, true)))
      .orderBy(desc(productReviewsTable.createdAt))
      .limit(limit).offset(offset),
    db.select({
      avgRating: avg(productReviewsTable.rating),
      total: count(productReviewsTable.id),
      r5: sql<number>`count(*) filter (where rating = 5)`,
      r4: sql<number>`count(*) filter (where rating = 4)`,
      r3: sql<number>`count(*) filter (where rating = 3)`,
      r2: sql<number>`count(*) filter (where rating = 2)`,
      r1: sql<number>`count(*) filter (where rating = 1)`,
    }).from(productReviewsTable)
      .where(and(eq(productReviewsTable.productId, productId), eq(productReviewsTable.isApproved, true))),
  ]);

  const summary = agg[0];
  res.json({
    summary: {
      avgRating: summary.avgRating ? parseFloat(Number(summary.avgRating).toFixed(1)) : 0,
      total: Number(summary.total),
      breakdown: {
        5: Number(summary.r5), 4: Number(summary.r4), 3: Number(summary.r3),
        2: Number(summary.r2), 1: Number(summary.r1),
      },
    },
    reviews: reviews.map(r => ({
      id: r.id,
      reviewerName: r.reviewerName,
      rating: r.rating,
      comment: r.comment,
      verifiedPurchase: r.verifiedPurchase,
      helpfulCount: r.helpfulCount,
      createdAt: r.createdAt.toISOString(),
    })),
    page,
    limit,
    total: Number(summary.total),
    totalPages: Math.ceil(Number(summary.total) / limit),
  });
});

router.post("/products/:id/reviews", async (req, res): Promise<void> => {
  const productId = parseInt(req.params.id, 10);
  if (isNaN(productId)) { res.status(400).json({ error: "Invalid id" }); return; }

  const [product] = await db.select({ id: productsTable.id }).from(productsTable).where(eq(productsTable.id, productId)).limit(1);
  if (!product) { res.status(404).json({ error: "Product not found" }); return; }

  const { reviewerName, reviewerEmail, rating, comment } = req.body as { reviewerName?: string; reviewerEmail?: string; rating?: number; comment?: string };
  if (!reviewerName?.trim()) { res.status(400).json({ error: "Reviewer name required" }); return; }
  const r = Math.min(5, Math.max(1, Math.round(rating ?? 5)));

  const [created] = await db.insert(productReviewsTable).values({
    productId, reviewerName: reviewerName.trim(), reviewerEmail: reviewerEmail?.trim() || null,
    rating: r, comment: comment?.trim() || null, source: "customer", isApproved: true,
  }).returning();

  res.status(201).json({ id: created.id, reviewerName: created.reviewerName, rating: created.rating, comment: created.comment, verifiedPurchase: false, helpfulCount: 0, createdAt: created.createdAt.toISOString() });
});

export default router;
