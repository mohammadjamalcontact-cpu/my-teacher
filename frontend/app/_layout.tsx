import { QueryClientProvider } from "@tanstack/react-query";
import { Stack, useRouter } from "expo-router";
import { useCallback } from "react";
import { LogBox, StyleSheet, Text, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { ActivityIndicator } from "react-native";
import { StatusBar } from "expo-status-bar";

import { ErrorBoundary } from "@/src/components/error-boundary";
import { queryClient } from "@/src/query-client";
import { AuthProvider, useAuth } from "@/src/auth";
import { usePushTaps } from "@/src/push";
import { LanguageProvider, useI18n } from "@/src/i18n";
import { ToastProvider } from "@/src/toast";
import { AuthScreen } from "@/src/screens/AuthScreen";
import { makeStyles, useTheme } from "@/src/theme";

// Disable logbox errors etc so that users can see the app
// and agent works as expected.
LogBox.ignoreAllLogs(true)

// One gate owns all auth navigation: loading shows a splash, guest shows the
// auth screen, authenticated renders the app (even over /auth routes).
function AuthGate({ children }: { children: React.ReactNode }) {
  const { status } = useAuth();
  const { colors } = useTheme();
  const styles = useStyles();
  const { t } = useI18n();

  if (status === "loading") {
    return (
      <View style={[styles.splash, { backgroundColor: colors.surface }]} testID="auth-loading">
        <View style={styles.splashBadge}>
          <Text style={styles.splashEmoji}>🎓</Text>
        </View>
        <Text style={[styles.splashTitle, { color: colors.brandPrimary }]}>{t("app_name")}</Text>
        <ActivityIndicator color={colors.brandPrimary} style={{ marginTop: 16 }} />
      </View>
    );
  }
  if (status === "guest") {
    return <AuthScreen />;
  }
  return <>{children}</>;
}

export default function RootLayout() {
  // One app level ErrorBoundary; a render crash shows a reload screen
  // instead of a blank app. GestureHandlerRootView must wrap the whole tree
  // or any gesture/swipe/drawer screen crashes in Expo Go.
  const { scheme, colors } = useTheme();
  const router = useRouter();
  // A tap on a push opens the screen named in its data.route.
  const openRoute = useCallback((route: string) => router.push(route as never), [router]);
  usePushTaps(openRoute);

  return (
    <GestureHandlerRootView style={styles.root}>
      <StatusBar style={scheme === "dark" ? "light" : "dark"} />
      <ErrorBoundary>
        <QueryClientProvider client={queryClient}>
          <LanguageProvider>
            <KeyboardProvider>
              <AuthProvider>
                <ToastProvider>
                  <AuthGate>
                    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.surface } }} />
                  </AuthGate>
                </ToastProvider>
              </AuthProvider>
            </KeyboardProvider>
          </LanguageProvider>
        </QueryClientProvider>
      </ErrorBoundary>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});

const useStyles = makeStyles((colors) => ({
  splash: { flex: 1, alignItems: "center", justifyContent: "center" },
  splashBadge: {
    width: 88,
    height: 88,
    borderRadius: 28,
    backgroundColor: colors.brandTertiary,
    alignItems: "center",
    justifyContent: "center",
  },
  splashEmoji: { fontSize: 40 },
  splashTitle: { fontSize: 26, fontWeight: "800", marginTop: 20 },
} as const));
