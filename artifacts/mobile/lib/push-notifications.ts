import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import Constants from "expo-constants";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export interface PushTokens {
  expoToken: string | null;
  fcmToken: string | null;
}

export async function registerForPushNotificationsAsync(): Promise<PushTokens> {
  if (Platform.OS === "web") return { expoToken: null, fcmToken: null };

  try {
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    if (existingStatus !== "granted") {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== "granted") return { expoToken: null, fcmToken: null };

    const projectId =
      Constants.expoConfig?.extra?.eas?.projectId ??
      Constants.easConfig?.projectId;

    let expoToken: string | null = null;
    try {
      const tokenData = await Notifications.getExpoPushTokenAsync(
        projectId ? { projectId } : undefined,
      );
      expoToken = tokenData.data;
    } catch {
      // Expo push token unavailable (e.g. no project ID in dev)
    }

    let fcmToken: string | null = null;
    if (Platform.OS === "android") {
      try {
        const deviceTokenData = await Notifications.getDevicePushTokenAsync();
        fcmToken = deviceTokenData.data as string;
      } catch {
        // Native FCM token unavailable
      }
    }

    return { expoToken, fcmToken };
  } catch {
    return { expoToken: null, fcmToken: null };
  }
}
