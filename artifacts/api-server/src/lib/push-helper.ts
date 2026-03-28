import { db } from "@workspace/db";
import { usersTable, ordersTable, abandonedCartsTable } from "@workspace/db";
import { eq, or, isNotNull, and, inArray, sql, gt } from "drizzle-orm";
import { sendFcmNotification, isFcmEnabled } from "./fcm-push";
import { sendExpoPushNotification } from "./expo-push";
import { logger } from "./logger";

interface UserToken {
  id: number;
  fcmToken: string | null;
  pushToken: string | null;
}

const HAS_ANY_TOKEN = or(isNotNull(usersTable.pushToken), isNotNull(usersTable.fcmToken))!;

async function dispatchToUsers(
  users: UserToken[],
  title: string,
  body: string,
  data?: Record<string, string>,
): Promise<{ sent: number; failed: number }> {
  let sent = 0;
  let failed = 0;

  const fcmEnabled = isFcmEnabled();

  if (fcmEnabled) {
    const fcmTokens = users.map(u => u.fcmToken).filter((t): t is string => Boolean(t));
    if (fcmTokens.length > 0) {
      const result = await sendFcmNotification(fcmTokens, title, body, data);
      sent += result.sent;
      failed += result.failed;
    }
  }

  const expoUsers = users.filter(u =>
    (!fcmEnabled || !u.fcmToken) &&
    typeof u.pushToken === "string" &&
    u.pushToken.startsWith("ExponentPushToken[")
  );

  if (expoUsers.length > 0) {
    const BATCH = 100;
    const tokens = expoUsers.map(u => u.pushToken as string);
    for (let i = 0; i < tokens.length; i += BATCH) {
      const batch = tokens.slice(i, i + BATCH);
      try {
        await sendExpoPushNotification(batch.map(token => ({ to: token, title, body, data, sound: "default" as const })));
        sent += batch.length;
      } catch {
        failed += batch.length;
      }
    }
  }

  return { sent, failed };
}

export async function pushToUser(
  userId: number,
  title: string,
  body: string,
  data?: Record<string, string>,
): Promise<void> {
  try {
    const [user] = await db
      .select({ id: usersTable.id, fcmToken: usersTable.fcmToken, pushToken: usersTable.pushToken })
      .from(usersTable)
      .where(eq(usersTable.id, userId))
      .limit(1);

    if (!user) return;
    await dispatchToUsers([user], title, body, data);
  } catch (err) {
    logger.warn({ err: err instanceof Error ? err.message : String(err), userId }, "pushToUser error (non-fatal)");
  }
}

export type PushSegment = "all" | "cart_abandoners" | "new_users" | "repeat_buyers";

export async function pushToSegment(
  segment: PushSegment,
  title: string,
  body: string,
  data?: Record<string, string>,
): Promise<{ sent: number; failed: number }> {
  try {
    let users: UserToken[];

    if (segment === "all") {
      users = await db
        .select({ id: usersTable.id, fcmToken: usersTable.fcmToken, pushToken: usersTable.pushToken })
        .from(usersTable)
        .where(HAS_ANY_TOKEN);
    } else if (segment === "new_users") {
      const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      users = await db
        .select({ id: usersTable.id, fcmToken: usersTable.fcmToken, pushToken: usersTable.pushToken })
        .from(usersTable)
        .where(and(gt(usersTable.createdAt, sevenDaysAgo), HAS_ANY_TOKEN));
    } else if (segment === "cart_abandoners") {
      const rows = await db
        .selectDistinct({ userId: abandonedCartsTable.userId })
        .from(abandonedCartsTable);
      const ids = rows.map(r => r.userId);
      if (ids.length === 0) return { sent: 0, failed: 0 };
      users = await db
        .select({ id: usersTable.id, fcmToken: usersTable.fcmToken, pushToken: usersTable.pushToken })
        .from(usersTable)
        .where(and(inArray(usersTable.id, ids), HAS_ANY_TOKEN));
    } else if (segment === "repeat_buyers") {
      const rows = await db
        .select({ userId: ordersTable.userId })
        .from(ordersTable)
        .groupBy(ordersTable.userId)
        .having(sql`count(*) > 1`);
      const ids = rows.map(r => r.userId);
      if (ids.length === 0) return { sent: 0, failed: 0 };
      users = await db
        .select({ id: usersTable.id, fcmToken: usersTable.fcmToken, pushToken: usersTable.pushToken })
        .from(usersTable)
        .where(and(inArray(usersTable.id, ids), HAS_ANY_TOKEN));
    } else {
      users = [];
    }

    if (users.length === 0) return { sent: 0, failed: 0 };
    return await dispatchToUsers(users, title, body, data);
  } catch (err) {
    logger.warn({ err: err instanceof Error ? err.message : String(err), segment }, "pushToSegment error");
    return { sent: 0, failed: 0 };
  }
}

export async function pushToAllUsers(
  title: string,
  body: string,
  data?: Record<string, string>,
): Promise<{ sent: number; failed: number }> {
  return pushToSegment("all", title, body, data);
}
