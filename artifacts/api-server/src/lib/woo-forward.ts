import { db } from "@workspace/db";
import { remoteConfigTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { logger } from "./logger";

interface WpConfig {
  siteUrl?: string;
  consumerKey?: string;
  consumerSecret?: string;
}

interface WooLineItem {
  product_id: number;
  quantity: number;
  name: string;
  price: number;
}

interface WooOrderPayload {
  customer_note: string;
  line_items: WooLineItem[];
  billing: {
    first_name: string;
    address_1: string;
    city: string;
    state: string;
    postcode: string;
    country: string;
    phone: string;
    email: string;
  };
  meta_data: { key: string; value: string }[];
}

export async function forwardDropshipToWoo(
  orderId: number,
  dropshipItems: Array<{ productId: number; title: string; price: number; quantity: number; woocommerceId?: number | null }>,
  address: { fullName: string; phone: string; addressLine1: string; city: string; state?: string | null; country: string; postalCode?: string | null },
): Promise<string | null> {
  try {
    const [raw] = await db.select().from(remoteConfigTable).where(eq(remoteConfigTable.key, "wordpress")).limit(1);
    if (!raw) return null;
    const wpConfig = JSON.parse(raw.value) as WpConfig;
    if (!wpConfig?.siteUrl || !wpConfig?.consumerKey) return null;

    const lineItems: WooLineItem[] = dropshipItems
      .filter(i => i.woocommerceId)
      .map(i => ({
        product_id: i.woocommerceId!,
        quantity: i.quantity,
        name: i.title,
        price: i.price,
      }));

    if (lineItems.length === 0) return null;

    const [firstName, ...rest] = address.fullName.split(" ");
    const payload: WooOrderPayload = {
      customer_note: `MobiShop Order #${orderId}`,
      line_items: lineItems,
      billing: {
        first_name: firstName ?? address.fullName,
        address_1: address.addressLine1,
        city: address.city,
        state: address.state ?? "",
        postcode: address.postalCode ?? "",
        country: address.country,
        phone: address.phone,
        email: `order+${orderId}@mobishop.local`,
      },
      meta_data: [
        { key: "mobishop_order_id", value: String(orderId) },
        { key: "customer_last_name", value: rest.join(" ") || "-" },
      ],
    };

    const credentials = Buffer.from(`${wpConfig.consumerKey}:${wpConfig.consumerSecret ?? ""}`).toString("base64");
    const response = await fetch(`${wpConfig.siteUrl}/wp-json/wc/v3/orders`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${credentials}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) {
      const err = await response.text();
      logger.warn({ orderId, status: response.status, err }, "WooCommerce order forward failed");
      return null;
    }

    const wooOrder = (await response.json()) as { id?: number };
    const wooOrderId = wooOrder.id ? String(wooOrder.id) : null;
    logger.info({ orderId, wooOrderId }, "Dropship order forwarded to WooCommerce");
    return wooOrderId;
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown";
    logger.warn({ orderId, err: msg }, "WooCommerce forward error (non-fatal)");
    return null;
  }
}
