import { db } from "@workspace/db";
import { remoteConfigTable } from "@workspace/db";
import { eq } from "drizzle-orm";

const ALLOWED_IMAGE_HOSTS = new Set([
  "i.imgur.com",
  "picsum.photos",
  "images.unsplash.com",
  "res.cloudinary.com",
  "cdn.shopify.com",
]);

const PRIVATE_IP_RE =
  /^(127\.|10\.|172\.(1[6-9]|2\d|3[01])\.|192\.168\.|::1$|localhost$|0\.0\.0\.0$)/i;

function isAllowedHost(hostname: string): boolean {
  if (ALLOWED_IMAGE_HOSTS.has(hostname)) return true;
  if (hostname.endsWith(".alicdn.com")) return true;
  if (hostname.endsWith(".cloudinary.com")) return true;
  if (hostname.endsWith(".shopify.com")) return true;
  return false;
}

interface CloudinaryConfig {
  cloudName: string;
  preset: string;
}

let _cloudinaryCache: CloudinaryConfig | null = null;
let _cloudinaryCacheTs = 0;
const CLOUDINARY_CACHE_TTL = 5 * 60 * 1000;

export async function getCachedCloudinaryConfig(): Promise<CloudinaryConfig | null> {
  const now = Date.now();
  if (_cloudinaryCache && now - _cloudinaryCacheTs < CLOUDINARY_CACHE_TTL) {
    return _cloudinaryCache;
  }
  try {
    const [row] = await db
      .select()
      .from(remoteConfigTable)
      .where(eq(remoteConfigTable.key, "cloudinary"))
      .limit(1);
    if (row) {
      const data = JSON.parse(row.value) as Partial<CloudinaryConfig>;
      if (data.cloudName) {
        _cloudinaryCache = { cloudName: data.cloudName, preset: data.preset ?? "w_800,q_auto,f_auto" };
        _cloudinaryCacheTs = now;
        return _cloudinaryCache;
      }
    }
  } catch { }

  const envCloud = process.env.CLOUDINARY_CLOUD_NAME;
  if (envCloud) {
    _cloudinaryCache = { cloudName: envCloud, preset: "w_800,q_auto,f_auto" };
    _cloudinaryCacheTs = now;
    return _cloudinaryCache;
  }

  _cloudinaryCache = null;
  _cloudinaryCacheTs = now;
  return null;
}

export function invalidateCloudinaryCache(): void {
  _cloudinaryCache = null;
  _cloudinaryCacheTs = 0;
}

/**
 * Resolve a product image to a stealth-safe URL.
 *
 * Priority:
 *  1. cloudinaryUrl already set → return as-is (already on Cloudinary CDN).
 *  2. cloudinaryConfig available → wrap originalUrl in a Cloudinary fetch URL.
 *  3. Fallback → proxy via /api/image?url=... only if the host is in the allow-list.
 *
 * This ensures customer-facing images never directly expose supplier domains.
 */
export function resolveStealthImageUrl(
  cloudinaryUrl: string | null,
  originalUrl: string | null,
  cloudinaryConfig?: CloudinaryConfig | null,
): string | null {
  if (cloudinaryUrl) return cloudinaryUrl;
  if (!originalUrl) return null;

  try {
    const { hostname, protocol } = new URL(originalUrl);
    if (!["http:", "https:"].includes(protocol)) return null;
    if (PRIVATE_IP_RE.test(hostname)) return null;

    const cfg = cloudinaryConfig ?? (process.env.CLOUDINARY_CLOUD_NAME
      ? { cloudName: process.env.CLOUDINARY_CLOUD_NAME, preset: "w_800,q_auto,f_auto" }
      : null);

    if (cfg?.cloudName) {
      const encoded = encodeURIComponent(originalUrl);
      return `https://res.cloudinary.com/${cfg.cloudName}/image/fetch/${cfg.preset}/${encoded}`;
    }

    if (!isAllowedHost(hostname)) return null;
    return `/api/image?url=${encodeURIComponent(originalUrl)}`;
  } catch {
    return null;
  }
}

export { ALLOWED_IMAGE_HOSTS, PRIVATE_IP_RE, isAllowedHost };
