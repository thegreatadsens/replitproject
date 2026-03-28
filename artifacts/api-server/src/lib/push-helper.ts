import { db } from "@workspace/db";
import { usersTable, ordersTable, abandonedCartsTable } from "@workspace/db";
import { eq, or, isNotNull, isNull, and, inArray, sql, gt } from "drizzle-orm";
import { sendFcmNotification, sendFcmTopicNotification, isFcmEnabled } from "./fcm-push";
import { sendExpoPushNotification } from "./expo-push";
import { logger } from "./logger";

interface UserToken {
  id: number;
  fcmToken: string | null;
  pushToken: string | null;
}

export interface ChannelResult {
  sent: number;
  failed: number;
  fcmSent: number;
  fcmFailed: number;
  expoSent: number;
  expoFailed: number;
  channel: "fcm" | "expo" | "mixed" | "topic";
}

const HAS_ANY_TOKEN = or(isNotNull(usersTable.pushToken), isNotNull(usersTable.fcmToken))!;

async function dispatchToUsers(
  users: UserToken[],
  title: string,
  body: string,
  data?: Record<string, string>,
): Promise<ChannelResult> {
  let fcmSent = 0;
  let fcmFailed = 0;
  let expoSent = 0;
  let expoFailed = 0;

  const fcmEnabled = isFcmEnabled();

  if (fcmEnabled) {
    const fcmTokens = users.map(u => u.fcmToken).filter((t): t is string => Boolean(t));
    if (fcmTokens.length > 0) {
      const result = await sendFcmNotification(fcmTokens, title, body, data);
      fcmSent += result.sent;
      fcmFailed += result.failed;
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
        expoSent += batch.length;
      } catch {
        expoFailed += batch.length;
      }
    }
  }

  const sent = fcmSent + expoSent;
  const failed = fcmFailed + expoFailed;
  const channel: ChannelResult["channel"] =
    fcmSent > 0 && expoSent > 0 ? "mixed" : fcmSent > 0 ? "fcm" : "expo";

  return { sent, failed, fcmSent, fcmFailed, expoSent, expoFailed, channel };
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
): Promise<ChannelResult> {
  const empty: ChannelResult = { sent: 0, failed: 0, fcmSent: 0, fcmFailed: 0, expoSent: 0, expoFailed: 0, channel: "mixed" };

  try {
    if (segment === "all" && isFcmEnabled()) {
      const result = await sendFcmTopicNotification(title, body, data);
      const expoUsers = await db
        .select({ id: usersTable.id, fcmToken: usersTable.fcmToken, pushToken: usersTable.pushToken })
        .from(usersTable)
        .where(and(isNotNull(usersTable.pushToken), isNull(usersTable.fcmToken)));

      let expoSent = 0;
      let expoFailed = 0;
      if (expoUsers.length > 0) {
        const BATCH = 100;
        const tokens = expoUsers.map(u => u.pushToken as string).filter(t => t.startsWith("ExponentPushToken["));
        for (let i = 0; i < tokens.length; i += BATCH) {
          const batch = tokens.slice(i, i + BATCH);
          try {
            await sendExpoPushNotification(batch.map(token => ({ to: token, title, body, data, sound: "default" as const })));
            expoSent += batch.length;
          } catch {
            expoFailed += batch.length;
          }
        }
      }
      return {
        sent: result.sent + expoSent,
        failed: result.failed + expoFailed,
        fcmSent: result.sent,
        fcmFailed: result.failed,
        expoSent,
        expoFailed,
        channel: "topic",
      };
    }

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
      if (ids.length === 0) return empty;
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
      if (ids.length === 0) return empty;
      users = await db
        .select({ id: usersTable.id, fcmToken: usersTable.fcmToken, pushToken: usersTable.pushToken })
        .from(usersTable)
        .where(and(inArray(usersTable.id, ids), HAS_ANY_TOKEN));
    } else {
      return empty;
    }

    if (users.length === 0) return empty;
    return await dispatchToUsers(users, title, body, data);
  } catch (err) {
    logger.warn({ err: err instanceof Error ? err.message : String(err), segment }, "pushToSegment error");
    return empty;
  }
}

export async function pushToAllUsers(
  title: string,
  body: string,
  data?: Record<string, string>,
): Promise<ChannelResult> {
  return pushToSegment("all", title, body, data);
}
