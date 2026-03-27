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
- `/orders` — Order management, status updates, order detail
- `/customers` — Customer list, block/unblock
- `/categories` — CRUD categories with color picker
- `/coupons` — Discount codes (percentage/fixed/free shipping)
- `/banners` — Home screen banners with image URL + link
- `/notifications` — Push notifications with targeting segments + history
- `/shipping` — Shipping zones with delivery times + free shipping threshold
- `/payments` — Payment gateway toggles (Stripe, JazzCash, Easypaisa, COD, Bank Transfer)
- `/settings` — Store info + remote config sections management
- `/appearance` — Remote config / app sections
- `/sync` — Product sync from WooCommerce

### Mobile App Screens
- **Tabs**: Home, Browse, Cart, Wishlist, Profile
- **Stack**: Product detail, Category, Orders list, Order detail, Checkout, Login, Register

### Key Features
- **Stealth dropshipping**: Customer routes never expose supplier data
- **Multi-currency**: PKR, USD, EUR, GBP (detected by geo)
- **Regional payments**: JazzCash/Easypaisa for PK, Stripe for US/EU
- **Live remote config**: Mobile app refreshes every 60 seconds
- **Product sync**: Sync products from WooCommerce (6h automation)
- **Profit calculator**: Admin can configure margins

### Environment Variables
- `DATABASE_URL` — PostgreSQL connection string (auto-configured by Replit)
- `EXPO_PUBLIC_DOMAIN` — Replit domain for API calls from mobile (auto-set in workflow)
- JWT secret: `mobishop-secret-key-change-in-production`

### API Auth
- Admin: `POST /api/admin/login` → JWT stored in localStorage
- Customer: `POST /api/auth/register`, `POST /api/auth/login` → JWT stored in AsyncStorage

### Seed Credentials
- Admin: `admin@mobishop.com` / `admin123`

### Code Generation
API client is generated with Orval from OpenAPI spec:
```bash
pnpm --filter @workspace/api-client-react run codegen
```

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

### Geo Detection
- `/api/config/geo` calls ip-api.com with 2s timeout; falls back to 'PK' on local IPs or errors
- Mobile app GeoContext: 1-hour stale time for geo data (avoids repeated lookups)
