import { db } from "@workspace/db";
import { usersTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { sendFcmNotification, isFcmEnabled } from "./fcm-push";
import { sendExpoPushNotification } from "./expo-push";
import { logger } from "./logger";

export async function pushToUser(
  userId: number,
  title: string,
  body: string,
  data?: Record<string, string>,
): Promise<void> {
  try {
    const [user] = await db
      .select({ fcmToken: usersTable.fcmToken, pushToken: usersTable.pushToken })
      .from(usersTable)
      .where(eq(usersTable.id, userId))
      .limit(1);

    if (!user) return;

    if (isFcmEnabled() && user.fcmToken) {
      await sendFcmNotification([user.fcmToken], title, body, data);
      return;
    }

    if (user.pushToken && user.pushToken.startsWith("ExponentPushToken[")) {
      void sendExpoPushNotification([{ to: user.pushToken, title, body, data, sound: "default" }]);
    }
  } catch (err) {
    logger.warn({ err: err instanceof Error ? err.message : String(err), userId }, "pushToUser error (non-fatal)");
  }
}

export async function pushToAllUsers(
  title: string,
  body: string,
  data?: Record<string, string>,
): Promise<{ sent: number; failed: number }> {
  try {
    const users = await db
      .select({ fcmToken: usersTable.fcmToken, pushToken: usersTable.pushToken })
      .from(usersTable);

    if (isFcmEnabled()) {
      const fcmTokens = users.map(u => u.fcmToken).filter((t): t is string => Boolean(t));
      if (fcmTokens.length > 0) {
        return await sendFcmNotification(fcmTokens, title, body, data);
      }
    }

    const expoTokens = users
      .map(u => u.pushToken)
      .filter((t): t is string => typeof t === "string" && t.startsWith("ExponentPushToken["));

    if (expoTokens.length === 0) return { sent: 0, failed: 0 };

    const BATCH = 100;
    let sent = 0;
    let failed = 0;
    for (let i = 0; i < expoTokens.length; i += BATCH) {
      const batch = expoTokens.slice(i, i + BATCH);
      try {
        await sendExpoPushNotification(batch.map(token => ({ to: token, title, body, data, sound: "default" as const })));
        sent += batch.length;
      } catch {
        failed += batch.length;
      }
    }
    return { sent, failed };
  } catch (err) {
    logger.warn({ err: err instanceof Error ? err.message : String(err) }, "pushToAllUsers error");
    return { sent: 0, failed: 0 };
  }
}
