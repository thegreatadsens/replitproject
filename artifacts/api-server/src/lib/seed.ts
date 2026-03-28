import { db } from "@workspace/db";
import {
  adminUsersTable,
  categoriesTable,
  productsTable,
  productImagesTable,
  bannersTable,
  remoteConfigTable,
  appSectionsTable,
  shippingZonesTable,
  paymentGatewaysTable,
  statusRewritesTable,
  couponsTable,
} from "@workspace/db";
import bcrypt from "bcryptjs";
import { logger } from "./logger";

export async function seed() {
  try {
    const existingAdmins = await db.select().from(adminUsersTable).limit(1);
    if (existingAdmins.length > 0) {
      logger.info("Seed already ran, skipping");
      return;
    }

    logger.info("Seeding database...");

    const isProduction = process.env.NODE_ENV === "production";
    const adminEmail = process.env.ADMIN_EMAIL ?? (isProduction ? null : "admin@mobishop.com");
    const adminPassword = process.env.ADMIN_PASSWORD ?? (isProduction ? null : "admin123");

    if (adminEmail && adminPassword) {
      const passwordHash = await bcrypt.hash(adminPassword, 10);
      await db.insert(adminUsersTable).values({
        name: "Admin",
        email: adminEmail,
        passwordHash,
        role: "admin",
        isActive: true,
      }).onConflictDoNothing();
      logger.info({ adminEmail }, "Admin account seeded");
    } else {
      logger.warn("ADMIN_EMAIL/ADMIN_PASSWORD not set in production — skipping admin account seeding. Set these env vars to create the initial admin.");
    }

    await db.insert(categoriesTable).values([
      { name: "Phone Cases", iconUrl: null, color: "#FF6B6B", sortOrder: 1, isVisible: true },
      { name: "Chargers", iconUrl: null, color: "#4ECDC4", sortOrder: 2, isVisible: true },
      { name: "Earphones", iconUrl: null, color: "#45B7D1", sortOrder: 3, isVisible: true },
      { name: "Power Banks", iconUrl: null, color: "#96CEB4", sortOrder: 4, isVisible: true },
      { name: "Screen Guards", iconUrl: null, color: "#FFEAA7", sortOrder: 5, isVisible: true },
      { name: "Cables", iconUrl: null, color: "#DDA0DD", sortOrder: 6, isVisible: true },
    ]).onConflictDoNothing();

    const [cat1, cat2, cat3] = await db.select().from(categoriesTable).limit(3);

    if (cat1) {
      const sampleProducts = [
        { title: "Premium iPhone 15 Case", price: 14.99, salePrice: 9.99, stockQty: 50, categoryId: cat1.id, isFeatured: true, isNewArrival: true, isBestSeller: false, isTrending: true, isVisible: true, type: "own" as const },
        { title: "Fast Charge 65W Adapter", price: 29.99, salePrice: 19.99, stockQty: 30, categoryId: cat2.id, isFeatured: false, isNewArrival: true, isBestSeller: true, isTrending: false, isVisible: true, type: "own" as const },
        { title: "Wireless Bluetooth Earbuds", price: 49.99, salePrice: 34.99, stockQty: 20, categoryId: cat3 ? cat3.id : null, isFeatured: true, isNewArrival: false, isBestSeller: true, isTrending: true, isVisible: true, type: "own" as const },
        { title: "20000mAh Power Bank", price: 39.99, salePrice: null, stockQty: 15, categoryId: null, isFeatured: false, isNewArrival: false, isBestSeller: false, isTrending: false, isVisible: true, type: "own" as const },
        { title: "Samsung Galaxy S23 Clear Case", price: 12.99, salePrice: 8.99, stockQty: 45, categoryId: cat1.id, isFeatured: false, isNewArrival: true, isBestSeller: false, isTrending: false, isVisible: true, type: "own" as const },
      ];

      for (const p of sampleProducts) {
        const [product] = await db.insert(productsTable).values(p).returning();
        await db.insert(productImagesTable).values({
          productId: product.id,
          originalUrl: `https://picsum.photos/seed/${product.id}/400/400`,
          sortOrder: 0,
          isPrimary: true,
        });
      }
    }

    await db.insert(bannersTable).values([
      { imageUrl: "https://picsum.photos/seed/banner1/1200/400", linkType: "url", linkValue: "/products", sortOrder: 0, isActive: true },
      { imageUrl: "https://picsum.photos/seed/banner2/1200/400", linkType: "category", linkValue: "1", sortOrder: 1, isActive: true },
    ]).onConflictDoNothing();

    const defaultTheme = {
      primaryColor: "#FF6B35",
      secondaryColor: "#2C3E50",
      backgroundColor: "#F8F9FA",
      cardColor: "#FFFFFF",
      textColor: "#1A1A1A",
      buttonStyle: "rounded",
      fontStyle: "modern",
      darkModeEnabled: false,
    };

    const defaultStore = {
      name: "MobiShop",
      tagline: "Your Premium Mobile Accessories Store",
      logoUrl: null,
      contactPhone: "+1 234 567 8900",
      contactEmail: "support@mobishop.com",
      whatsapp: "+1234567890",
      facebookUrl: null,
      instagramUrl: null,
      aboutUs: "MobiShop is your one-stop shop for premium mobile phone accessories.",
      returnPolicy: "We accept returns within 30 days of purchase.",
      shippingPolicy: "Free shipping on orders over $50. Delivery in 3-7 business days.",
      maintenanceMode: false,
      deliveryText: "Estimated delivery: 3-7 business days",
    };

    await db.insert(remoteConfigTable).values([
      { key: "theme", value: JSON.stringify(defaultTheme) },
      { key: "store", value: JSON.stringify(defaultStore) },
    ]).onConflictDoNothing();

    await db.insert(appSectionsTable).values([
      { key: "flash_sale", label: "Flash Sale", isVisible: true, sortOrder: 1, productLimit: 8 },
      { key: "new_arrivals", label: "New Arrivals", isVisible: true, sortOrder: 2, productLimit: 10 },
      { key: "best_sellers", label: "Best Sellers", isVisible: true, sortOrder: 3, productLimit: 10 },
      { key: "trending", label: "Trending Now", isVisible: true, sortOrder: 4, productLimit: 10 },
      { key: "featured", label: "Featured Products", isVisible: true, sortOrder: 5, productLimit: 12 },
    ]).onConflictDoNothing();

    await db.insert(shippingZonesTable).values([
      { name: "Pakistan", countries: ["PK"], deliveryDaysMin: 2, deliveryDaysMax: 5, shippingCost: 3.99, freeShippingThreshold: 30 },
      { name: "United States", countries: ["US"], deliveryDaysMin: 7, deliveryDaysMax: 14, shippingCost: 9.99, freeShippingThreshold: 100 },
      { name: "United Kingdom", countries: ["GB"], deliveryDaysMin: 10, deliveryDaysMax: 21, shippingCost: 12.99, freeShippingThreshold: 80 },
      { name: "Europe", countries: ["DE", "FR", "IT", "ES", "NL", "BE", "SE"], deliveryDaysMin: 12, deliveryDaysMax: 25, shippingCost: 14.99, freeShippingThreshold: 120 },
      { name: "Worldwide", countries: [], deliveryDaysMin: 15, deliveryDaysMax: 30, shippingCost: 19.99, freeShippingThreshold: null },
    ]).onConflictDoNothing();

    await db.insert(paymentGatewaysTable).values([
      { gatewayId: "jazzcash", name: "JazzCash", countries: ["PK"], isEnabled: true, sortOrder: 1 },
      { gatewayId: "easypaisa", name: "Easypaisa", countries: ["PK"], isEnabled: true, sortOrder: 2 },
      { gatewayId: "cod", name: "Cash on Delivery", countries: ["PK"], isEnabled: true, sortOrder: 3 },
      { gatewayId: "stripe", name: "Credit/Debit Card (Stripe)", countries: ["US", "GB", "DE", "FR", "IT", "ES", "NL", "BE", "SE"], isEnabled: true, sortOrder: 4 },
      { gatewayId: "paypal", name: "PayPal", countries: ["US", "GB", "DE", "FR", "IT", "ES", "NL", "BE", "SE"], isEnabled: true, sortOrder: 5 },
    ]).onConflictDoNothing();

    await db.insert(statusRewritesTable).values([
      { supplierStatus: "pending", brandedStatus: "Order Received", sortOrder: 1 },
      { supplierStatus: "processing", brandedStatus: "Being Prepared", sortOrder: 2 },
      { supplierStatus: "shipped", brandedStatus: "On the Way", sortOrder: 3 },
      { supplierStatus: "delivered", brandedStatus: "Delivered", sortOrder: 4 },
      { supplierStatus: "cancelled", brandedStatus: "Cancelled", sortOrder: 5 },
      { supplierStatus: "refunded", brandedStatus: "Refunded", sortOrder: 6 },
    ]).onConflictDoNothing();

    await db.insert(couponsTable).values([
      { code: "WELCOME10", type: "percentage", value: 10, minOrderAmount: 20, maxUsage: 1000, isActive: true },
      { code: "FLAT5", type: "fixed", value: 5, minOrderAmount: 30, maxUsage: null, isActive: true },
    ]).onConflictDoNothing();

    logger.info("Seed completed successfully. Admin: admin@mobishop.com / admin123");
  } catch (err) {
    logger.error({ err }, "Seed failed");
  }
}
