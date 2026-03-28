import { logger } from "./logger";

interface ExpoPushMessage {
  to: string | string[];
  title: string;
  body: string;
  data?: Record<string, unknown>;
  sound?: "default" | null;
  badge?: number;
}

interface ExpoPushTicket {
  status: "ok" | "error";
  id?: string;
  message?: string;
  details?: { error?: string };
}

export async function sendExpoPushNotification(messages: ExpoPushMessage[]): Promise<void> {
  if (messages.length === 0) return;
  try {
    const response = await fetch("https://exp.host/--/api/v2/push/send", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "accept-encoding": "gzip, deflate",
      },
      body: JSON.stringify(messages.length === 1 ? messages[0] : messages),
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) {
      const err = await response.text();
      logger.warn({ status: response.status, err }, "Expo push notification HTTP error");
      return;
    }

    const result = (await response.json()) as { data?: ExpoPushTicket | ExpoPushTicket[] };
    const tickets = Array.isArray(result.data) ? result.data : result.data ? [result.data] : [];
    const failed = tickets.filter(t => t.status === "error");
    if (failed.length > 0) {
      logger.warn({ failed }, "Some Expo push tickets failed");
    } else {
      logger.info({ count: messages.length }, "Expo push notifications sent");
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    logger.warn({ err: msg }, "Expo push notification error (non-fatal)");
  }
}
