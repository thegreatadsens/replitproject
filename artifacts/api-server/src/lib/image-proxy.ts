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
    if (!isAllowedHost(hostname)) return null;
    return `/api/image?url=${encodeURIComponent(originalUrl)}`;
  } catch {
    return null;
  }
}

export { ALLOWED_IMAGE_HOSTS, PRIVATE_IP_RE, isAllowedHost };
