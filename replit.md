# MobiShop — Professional eBay-Level E-Commerce System

## Overview
A full-stack e-commerce platform for phones & accessories with:
- **Expo React Native mobile app** (dark theme, #FF6B35 orange accent)
- **React-Vite admin panel** at `/admin-panel/`
- **Express API backend** at `/api/`

## Architecture

### Workspace Structure (pnpm monorepo)
```
artifacts/
  admin-panel/     React + Vite admin dashboard (port 20130, path: /admin-panel/)
  api-server/      Express API server (port 3001, path: /api/)
  mobile/          Expo React Native app (port 18115)
  mockup-sandbox/  Component preview server

lib/
  api-client-react/  Generated React Query hooks + TypeScript client (orval)
  db/                Drizzle ORM schema + PostgreSQL client
```

### Database (PostgreSQL + Drizzle ORM)
20 tables including: users, products, categories, orders, orderItems, cart, cartItems, wishlist, coupons, shippingZones, paymentGateways, banners, pushNotifications, remoteConfig, appSections, syncLogs, abandonedCarts, statusRewrites, profitSettings, aliDropshipProducts

### Admin Panel Pages (all implemented)
- `/` Dashboard — Stats, revenue, orders, quick actions
- `/products` — Dual-mode (dropship/own inventory), toggle visibility/featured  
- `/orders` — Dual-mode order table (own/dropship/mixed type filter + WooCommerce ID column), pick & pack PDF
- `/customers` — Customer list, block/unblock
- `/categories` — CRUD categories with color picker
- `/coupons` — Discount codes (percentage/fixed/free shipping)
- `/banners` — Home screen banners with image URL + link
- `/notifications` — Push notifications with targeting segments + history
- `/shipping` — Shipping zones with delivery times + free shipping threshold
- `/payments` — Payment gateway toggles (Stripe, JazzCash, Easypaisa, COD, Bank Transfer)
- `/settings` — Store info + remote config sections management + Bank Transfer account details
- `/appearance` — Remote config / app sections
- `/sync` — Product sync from WooCommerce
- `/profit-calculator` — Cost/margin/fee calculator with bulk pricing table

### Mobile App Screens
- **Tabs**: Home, Browse, Cart, Wishlist, Profile — all i18n wired (react-i18next)
- **Stack**: Product detail, Category, Orders list, Order detail, Checkout, Login, Register
- **Addresses**: List screen (add/edit/delete/default), Form screen (add & edit address)
- **i18n**: Full English translations in `utils/i18n.ts`; keys wired across all major screens

### Key Features
- **Stealth dropshipping**: Customer routes never expose supplier data
- **Multi-currency**: PKR, USD, EUR, GBP (detected by geo)
- **Regional payments**: JazzCash/Easypaisa for PK, Stripe for US/EU
- **Live remote config**: Mobile app refreshes every 60 seconds
- **Product sync**: Sync products from WooCommerce (6h automation)
- **Profit calculator**: Admin can configure margins
- **Firebase FCM push**: Native Android push via Firebase Admin SDK (falls back to Expo push). Mobile registers both Expo token (`/api/auth/push-token`) and FCM native token (`/api/auth/fcm-token`)
- **Smart automation jobs**: Abandoned cart reminders (1h), wishlist price-drop alerts (24h, ≥10% drop), post-delivery review requests (6h, 2-day delay), dropship order status push (30m supplier tracking). All toggleable from admin Settings → Smart Automation
- **Wishlist price tracking**: `priceSnapshot` + `priceDropNotifiedAt` columns on wishlist (7-day cooldown per item)
- **Order delivery tracking**: `deliveredAt` + `reviewRequestSentAt` columns on orders

### Environment Variables
- `DATABASE_URL` — PostgreSQL connection string (auto-configured by Replit)
- `EXPO_PUBLIC_DOMAIN` — Replit domain for API calls from mobile (auto-set in workflow)
- `JWT_SECRET` — Set as Replit shared environment variable (NOT committed to .replit)
- `ADMIN_EMAIL` — (Optional) Override seed admin email; required in production
- `ADMIN_PASSWORD` — (Optional) Override seed admin password; required in production

Firebase FCM (optional — falls back to Expo push if not set):
- `FIREBASE_SERVICE_ACCOUNT` — Firebase Admin SDK service account JSON (stringified). Get from Firebase Console → Project Settings → Service Accounts → Generate New Private Key

Payment gateway environment variables (optional, enable respective gateways):
- `STRIPE_SECRET_KEY` — Stripe secret key for Stripe Checkout sessions
- `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, `PAYPAL_MODE` (sandbox/live) — PayPal REST API
- `JAZZCASH_MERCHANT_ID`, `JAZZCASH_PASSWORD`, `JAZZCASH_INTEGRITY_SALT`, `JAZZCASH_MODE` — JazzCash
- `EASYPAISA_STORE_ID`, `EASYPAISA_HASH_KEY`, `EASYPAISA_MODE` — Easypaisa

### API Auth
- Admin: `POST /api/admin/login` → JWT stored in localStorage
- Customer: `POST /api/auth/register`, `POST /api/auth/login` → JWT stored in AsyncStorage

### Seed Credentials (Development only)
- In development: falls back to `admin@mobishop.com` / `admin123` if env vars not set
- In production: ADMIN_EMAIL + ADMIN_PASSWORD env vars MUST be set; seeding skipped if missing

### Code Generation
API client is generated with Orval from OpenAPI spec:
```bash
pnpm --filter @workspace/api-spec run codegen
```
The codegen script runs `orval` then `node post-codegen.mjs` (in `lib/api-spec/`). The post-codegen script wraps all `query?: UseQueryOptions<...>` with `Partial<...> >` (using a space before the outer `>` to avoid Babel's `>>` bitshift parse error in Expo bundler).

### Mobile App Key Constants
- Dark background: `#0A0A0A`
- Primary/accent: `#FF6B35` (orange)
- Tab bar height: 84px (web), auto on native
- Remote config refresh: 60,000ms

### Security
- Address delete: ownership verified (AND userId = req.user.id) before delete
- Cart item update/delete: verifies cart item belongs to user's cart before mutation
- Admin routes: all protected by requireAdmin middleware (role check)

### Responsiveness
- ProductCard uses `useWindowDimensions()` for dynamic card width (no static Dimensions.get)
- Browse FlatList uses adaptive numColumns: 2 on mobile (<768px), 3 on tablet (≥768px)
- FlatList key changes with numColumns to force proper re-render on resize
- All product FlatLists have: `initialNumToRender={8}`, `maxToRenderPerBatch={10}`, `windowSize={21}`, `removeClippedSubviews={true}`

### Images
- ProductCard uses `expo-image` (not React Native Image) with `contentFit="cover"` and `transition={200}`

### Currency Conversion
- `/api/config/geo` returns `exchangeRate` (PKR-based multiplier) for USD, GBP, EUR, AED, CAD, AUD
- GeoContext exposes `exchangeRate` (default 1 for PKR) alongside currency/countryCode
- ProductCard accepts `exchangeRate` prop and multiplies raw PKR price before formatting
- Supported currencies: PKR (1.0), USD (0.00357), GBP (0.00281), EUR (0.00330), AED (0.01316), CAD (0.00485), AUD (0.00546)

### Geo Detection
- `/api/config/geo` calls ip-api.com with 2s timeout; falls back to 'PK' on local IPs or errors
- Mobile app GeoContext: 1-hour stale time for geo data (avoids repeated lookups)
- Multi-region currencies: PK→PKR, GB→GBP, DE/FR/IT/ES/NL/BE/AT/PT/FI/IE→EUR, AE/SA→AED, CA→CAD, AU→AUD, others→USD

### TypeScript Quality
- Zero `as any` casts across all three packages (mobile, admin-panel, api-server)
- `SendNotificationRequestSegment`, `CouponRequestType`, `BannerRequestLinkType` types used directly
- `RemoteConfig` type used for settings page (no casts); field names aligned to schema
- All three pass clean `tsc --noEmit` (exit code 0): mobile, admin-panel, api-server
- Generated api.ts: all query hooks use `Partial<UseQueryOptions< ... > >` (70 occurrences) — applied by post-codegen.mjs
- `browse.tsx`: `ListProductsSortBy` imported for sort param typing
- Error handlers use typed catch blocks (`err: unknown` + narrowed type assertions)

### Scheduled Background Jobs (scheduler.ts)
- Exchange rate fetch from open.er-api.com → DB every 1 hour (with Fixer.io fallback)
- Abandoned cart detection every 30 minutes
- Stock alert creation (low stock / out of stock) every 1 hour
- WordPress product sync every 6 hours (only if WP configured)
- All jobs log failures with structured pino logger; no silent swallowing

### Stealth Image Policy
- All product images use `resolveStealthImageUrl(cloudinaryUrl, originalUrl)` helper
- Cloudinary URLs served directly; all other URLs proxied through `/api/image?url=...`
- `/api/image` endpoint has strict SSRF protection:
  - Hostname allowlist: picsum.photos, imgur, unsplash, cloudinary, shopify, *.alicdn.com
  - Private IP / localhost regex blocklist prevents SSRF to internal hosts
  - Content-Type validated to start with `image/`; 10s timeout; 24h immutable cache
- Supplier image URLs never exposed raw to clients

### Currency Engine (USD Base)
- Exchange rates stored in `exchange_rates` table with `baseCurrency = "USD"`
- Fetched from open.er-api.com (Fixer.io as optional primary if FIXER_API_KEY set)
- `/config/geo` computes `exchangeRate` as `(USD→targetCurrency) / (USD→PKR)` — PKR-relative multiplier for mobile
- `applyPsychologicalPricing(priceUsd, currency, rate)` applies .99/.49 rounding rules:
  - PKR ≥1000: round to nearest 100 minus 1; ≥100: nearest 10 minus 1
  - Others ≥100: floor minus 0.01; ≥10: floor-tenth minus 0.01

### Scheduled Background Jobs (scheduler.ts)
- Exchange rates fetched every 1h (on boot + hourly)
- Abandoned cart detection every 30min → `abandoned_carts` table
- Supplier tracking pull every 30min → polls WP REST API for order status + tracking number, applies status rewrite map, updates orders + sync_logs
- Stock alert creation every 1h → `stock_alerts` table (low_stock / out_of_stock)
- WordPress product sync every 6h (only if WP config present)

### New DB Tables
- `abandoned_carts` — tracks carts idle >30min with items snapshot, totalValue, recoveredAt
- `stock_alerts` — tracks low_stock / out_of_stock / back_in_stock per product
