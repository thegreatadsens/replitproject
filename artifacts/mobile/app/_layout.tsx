import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  useFonts,
} from "@expo-google-fonts/inter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import React, { useEffect, useRef } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { setBaseUrl, customFetch } from "@workspace/api-client-react";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import { CartProvider } from "@/context/CartContext";
import { GeoProvider } from "@/context/GeoContext";
import { C } from "@/constants/colors";
import { registerForPushNotificationsAsync } from "@/lib/push-notifications";
import type { PushTokens } from "@/lib/push-notifications";
import "@/utils/i18n";

if (process.env.EXPO_PUBLIC_DOMAIN) {
  setBaseUrl(`https://${process.env.EXPO_PUBLIC_DOMAIN}`);
}

SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 30000 },
  },
});

function PushTokenRegistrar() {
  const { isAuthenticated } = useAuth();
  const registeredRef = useRef(false);

  useEffect(() => {
    if (!isAuthenticated || registeredRef.current) return;
    registeredRef.current = true;
    registerForPushNotificationsAsync().then((tokens: PushTokens) => {
      if (tokens.expoToken) {
        customFetch("/api/auth/push-token", {
          method: "POST",
          body: JSON.stringify({ token: tokens.expoToken }),
          headers: { "Content-Type": "application/json" },
        }).catch(() => {});
      }
      if (tokens.fcmToken) {
        customFetch("/api/auth/fcm-token", {
          method: "POST",
          body: JSON.stringify({ token: tokens.fcmToken }),
          headers: { "Content-Type": "application/json" },
        }).catch(() => {});
      }
    });
  }, [isAuthenticated]);

  return null;
}

function RootLayoutNav() {
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: C.bg },
        headerTintColor: C.text,
        headerTitleStyle: { fontFamily: 'Inter_600SemiBold', fontSize: 17 },
        headerShadowVisible: false,
        contentStyle: { backgroundColor: C.bg },
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="product/[id]" options={{ headerTitle: '', headerBackTitle: 'Back' }} />
      <Stack.Screen name="category/[id]" options={{ headerBackTitle: 'Back' }} />
      <Stack.Screen name="orders/index" options={{ headerTitle: 'My Orders', headerBackTitle: 'Back' }} />
      <Stack.Screen name="orders/[id]" options={{ headerTitle: 'Order Details', headerBackTitle: 'Back' }} />
      <Stack.Screen name="checkout/index" options={{ headerTitle: 'Checkout', headerBackTitle: 'Back' }} />
      <Stack.Screen name="auth/login" options={{ headerTitle: 'Sign In', presentation: 'modal' }} />
      <Stack.Screen name="auth/register" options={{ headerTitle: 'Create Account', presentation: 'modal' }} />
    </Stack>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });

  useEffect(() => {
    if (fontsLoaded || fontError) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) return null;

  return (
    <SafeAreaProvider>
      <ErrorBoundary>
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <PushTokenRegistrar />
            <GeoProvider>
              <CartProvider>
                <GestureHandlerRootView style={{ flex: 1 }}>
                  <KeyboardProvider>
                    <RootLayoutNav />
                  </KeyboardProvider>
                </GestureHandlerRootView>
              </CartProvider>
            </GeoProvider>
          </AuthProvider>
        </QueryClientProvider>
      </ErrorBoundary>
    </SafeAreaProvider>
  );
}
