import { logger } from "./logger";
import type { Messaging } from "firebase-admin/messaging";

let messagingInstance: Messaging | null = null;
let initAttempted = false;

const ALL_CUSTOMERS_TOPIC = "all_customers";

async function getMessaging(): Promise<Messaging | null> {
  if (messagingInstance) return messagingInstance;
  if (initAttempted) return null;
  initAttempted = true;

  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) return null;

  try {
    const serviceAccount = JSON.parse(raw) as import("firebase-admin").ServiceAccount;
    const { initializeApp, getApps, cert } = await import("firebase-admin/app");
    const { getMessaging } = await import("firebase-admin/messaging");
    if (getApps().length === 0) {
      initializeApp({ credential: cert(serviceAccount) });
    }
    messagingInstance = getMessaging();
    logger.info("Firebase Admin SDK initialized");
    return messagingInstance;
  } catch (err) {
    logger.warn({ err: err instanceof Error ? err.message : String(err) }, "Firebase Admin init failed");
    return null;
  }
}

export function isFcmEnabled(): boolean {
  return Boolean(process.env.FIREBASE_SERVICE_ACCOUNT);
}

export async function subscribeTokenToAllCustomersTopic(token: string): Promise<void> {
  try {
    const msg = await getMessaging();
    if (!msg) return;
    await msg.subscribeToTopic([token], ALL_CUSTOMERS_TOPIC);
    logger.debug({ token: token.slice(0, 20) }, "FCM token subscribed to all_customers topic");
  } catch (err) {
    logger.warn({ err: err instanceof Error ? err.message : String(err) }, "FCM topic subscribe error (non-fatal)");
  }
}

export async function sendFcmTopicNotification(
  title: string,
  body: string,
  data?: Record<string, string>,
): Promise<{ sent: number; failed: number }> {
  try {
    const msg = await getMessaging();
    if (!msg) return { sent: 0, failed: 0 };

    await msg.send({
      topic: ALL_CUSTOMERS_TOPIC,
      notification: { title, body },
      android: {
        priority: "high",
        notification: { sound: "default", channelId: "default" },
      },
      data: data ?? {},
    });

    logger.info({ topic: ALL_CUSTOMERS_TOPIC, title }, "FCM topic notification sent");
    return { sent: 1, failed: 0 };
  } catch (err) {
    logger.warn({ err: err instanceof Error ? err.message : String(err) }, "FCM topic send error (non-fatal)");
    return { sent: 0, failed: 1 };
  }
}

export async function sendFcmNotification(
  tokens: string[],
  title: string,
  body: string,
  data?: Record<string, string>,
): Promise<{ sent: number; failed: number }> {
  if (tokens.length === 0) return { sent: 0, failed: 0 };
  try {
    const msg = await getMessaging();
    if (!msg) return { sent: 0, failed: 0 };

    const BATCH = 500;
    let sent = 0;
    let failed = 0;

    for (let i = 0; i < tokens.length; i += BATCH) {
      const batch = tokens.slice(i, i + BATCH);
      const result = await msg.sendEachForMulticast({
        tokens: batch,
        notification: { title, body },
        android: {
          priority: "high",
          notification: { sound: "default", channelId: "default" },
        },
        data: data ?? {},
      });
      sent += result.successCount;
      failed += result.failureCount;
      if (result.failureCount > 0) {
        const errors = result.responses
          .filter(r => !r.success)
          .map(r => r.error?.message)
          .slice(0, 5);
        logger.warn({ errors }, "Some FCM tokens failed");
      }
    }

    logger.info({ sent, failed, total: tokens.length }, "FCM notifications sent");
    return { sent, failed };
  } catch (err) {
    logger.warn({ err: err instanceof Error ? err.message : String(err) }, "FCM send error (non-fatal)");
    return { sent: 0, failed: tokens.length };
  }
}
