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

/**
 * Resolve a product image to a stealth-safe URL.
 *
 * Priority:
 *  1. cloudinaryUrl already set → return as-is (already on Cloudinary CDN).
 *  2. CLOUDINARY_CLOUD_NAME env set → wrap originalUrl in a Cloudinary fetch URL
 *     so all images are served through Cloudinary regardless of origin (hides supplier).
 *  3. Fallback → proxy via /api/image?url=... only if the host is in the allow-list.
 *
 * This ensures customer-facing images never directly expose supplier domains.
 */
export function resolveStealthImageUrl(
  cloudinaryUrl: string | null,
  originalUrl: string | null,
): string | null {
  if (cloudinaryUrl) return cloudinaryUrl;
  if (!originalUrl) return null;

  try {
    const { hostname, protocol } = new URL(originalUrl);
    if (!["http:", "https:"].includes(protocol)) return null;
    if (PRIVATE_IP_RE.test(hostname)) return null;

    const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
    if (cloudName) {
      // Cloudinary fetch: transforms and caches remote images on-the-fly.
      // w_800,q_auto,f_auto strips EXIF metadata and applies lossless compression.
      // Note: the encoded source URL is visible in the fetch URL path. For strict
      // stealth (zero supplier URL exposure), pre-upload images to Cloudinary storage
      // and set cloudinaryUrl on the product — those return as clean /upload/ paths.
      const encoded = encodeURIComponent(originalUrl);
      return `https://res.cloudinary.com/${cloudName}/image/fetch/w_800,q_auto,f_auto/${encoded}`;
    }

    if (!isAllowedHost(hostname)) return null;
    return `/api/image?url=${encodeURIComponent(originalUrl)}`;
  } catch {
    return null;
  }
}

export { ALLOWED_IMAGE_HOSTS, PRIVATE_IP_RE, isAllowedHost };
