// Native push notifications (Expo). The web build has no push, so each
// function stops early there. A failed sign-up never blocks the app.
import { useCallback, useEffect } from "react";
import Constants from "expo-constants";
import { Platform } from "react-native";

import { api } from "@/src/api";
import { storage } from "@/src/utils/storage";

const PUSH_TOKEN_KEY = "push_token";
const DEFAULT_TIMEZONE = "Asia/Amman";

// One token refresh listener for the whole app run. A second sign-in must not
// add another listener, or the server hears about the same token many times.
let tokenListener: { remove: () => void } | null = null;

// Load expo-notifications only on a phone: the browser has no push API here.
async function notifications() {
  return import("expo-notifications");
}

export function deviceTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || DEFAULT_TIMEZONE;
  } catch {
    return DEFAULT_TIMEZONE;
  }
}

function projectId(): string | undefined {
  const extra = Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined;
  const easConfig = Constants as unknown as { easConfig?: { projectId?: string } };
  return extra?.eas?.projectId ?? easConfig.easConfig?.projectId;
}

/** Ask for permission and save this phone's token. Safe to call more than once. */
export async function registerPush(): Promise<void> {
  if (Platform.OS === "web") return;
  try {
    const N = await notifications();
    if (Platform.OS === "android") {
      await N.setNotificationChannelAsync("default", {
        name: "Study reminders",
        importance: N.AndroidImportance.DEFAULT,
        sound: "default",
      });
    }
    let permission = await N.getPermissionsAsync();
    if (!permission.granted && permission.canAskAgain) {
      permission = await N.requestPermissionsAsync();
    }
    if (!permission.granted) return;

    const id = projectId();
    // Without a project id there is no token yet. The app still works.
    if (!id) return;

    const { data: token } = await N.getExpoPushTokenAsync({ projectId: id });
    await saveToken(token);

    // Expo can change the token on the same phone. Keep the server in step.
    tokenListener?.remove();
    tokenListener = N.addPushTokenListener(async (next) => {
      try {
        await saveToken(next.data);
      } catch {
        // try again on the next app start
      }
    });
  } catch {
    // Push stays off. The app keeps working.
  }
}

async function saveToken(token: string): Promise<void> {
  await api("/users/me/push-token", {
    method: "POST",
    body: { token, platform: Platform.OS, timezone: deviceTimezone() },
  });
  await storage.setItem(PUSH_TOKEN_KEY, token);
}

/** Sign-out removes this phone only. Other phones keep their push. */
export async function unregisterPush(): Promise<void> {
  if (Platform.OS === "web") return;
  // Stop listening first, so a late refresh cannot save the token again.
  tokenListener?.remove();
  tokenListener = null;
  const token = (await storage.getItem(PUSH_TOKEN_KEY, "")) ?? "";
  if (!token) return;
  try {
    await api("/users/me/push-token", { method: "DELETE", body: { token } });
  } catch {
    // The server already forgot it, or there is no network.
  }
  await storage.removeItem(PUSH_TOKEN_KEY);
}

/** Open the screen named in the push when the student taps it. */
export function usePushTaps(open: (route: string) => void): void {
  const handle = useCallback(
    (data: unknown) => {
      const route = (data as { route?: unknown } | undefined)?.route;
      if (typeof route === "string" && route.startsWith("/")) open(route);
    },
    [open],
  );

  useEffect(() => {
    if (Platform.OS === "web") return;
    let active = true;
    let unsubscribe: (() => void) | undefined;

    (async () => {
      const N = await notifications();
      if (!active) return;
      N.setNotificationHandler({
        handleNotification: async () =>
          ({
            shouldShowAlert: true,
            shouldShowBanner: true,
            shouldShowList: true,
            shouldPlaySound: false,
            shouldSetBadge: false,
          }) as never,
      });
      // A tap that opened the app from cold state.
      N.getLastNotificationResponseAsync()
        .then((response) => {
          if (!response) return;
          // Clear the tap, so the next app start does not open the screen again.
          void N.clearLastNotificationResponseAsync?.();
          if (active) handle(response.notification.request.content.data);
        })
        .catch(() => {});
      const sub = N.addNotificationResponseReceivedListener((response) => {
        handle(response.notification.request.content.data);
      });
      unsubscribe = () => sub.remove();
    })();

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [handle]);
}
