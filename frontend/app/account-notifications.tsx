// Account Notifications: which kinds of notifications the account receives.
// Every checkbox saves to the server account (PATCH /users/me) on tap, so
// the choices stay after a reload and on another device.
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { useAuth } from "@/src/auth";
import { row, txtAlign, useI18n } from "@/src/i18n";
import { makeStyles, radius, spacing, useTheme } from "@/src/theme";
import { useToast } from "@/src/toast";

type PrefKey =
  | "notif_learning"
  | "notif_assignments"
  | "notif_materials"
  | "notif_announcements"
  | "notif_email"
  | "notif_streak"
  | "notif_tutor";

type PrefUser = {
  notif_learning?: boolean;
  notif_assignments?: boolean;
  notif_materials?: boolean;
  notif_announcements?: boolean;
  notif_email?: boolean;
  notif_streak?: boolean;
  notif_tutor?: boolean;
};

const ROWS: {
  key: PrefKey;
  labelKey: string;
  testID: string;
  defaultOn: boolean;
}[] = [
  { key: "notif_learning", labelKey: "an_learning", testID: "account-notif-learning", defaultOn: true },
  { key: "notif_assignments", labelKey: "an_assignments", testID: "account-notif-assignments", defaultOn: true },
  { key: "notif_materials", labelKey: "an_materials", testID: "account-notif-materials", defaultOn: true },
  { key: "notif_announcements", labelKey: "an_announcements", testID: "account-notif-announcements", defaultOn: false },
  { key: "notif_email", labelKey: "an_email", testID: "account-notif-email", defaultOn: false },
  { key: "notif_streak", labelKey: "notif_pref_streak", testID: "account-notif-streak", defaultOn: true },
  { key: "notif_tutor", labelKey: "notif_pref_tutor", testID: "account-notif-tutor", defaultOn: true },
];

export default function AccountNotificationsScreen() {
  const { t, isRTL } = useI18n();
  const { colors } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const showToast = useToast();
  const { user, setUser } = useAuth();

  const me = (user ?? {}) as PrefUser;

  const [prefs, setPrefs] = useState<Record<PrefKey, boolean>>(() => {
    const init = {} as Record<PrefKey, boolean>;
    for (const row of ROWS) {
      const value = me[row.key];
      init[row.key] = typeof value === "boolean" ? value : row.defaultOn;
    }
    return init;
  });
  const [savingKey, setSavingKey] = useState<PrefKey | null>(null);

  useEffect(() => {
    if (!user) return;
    setPrefs((current) => {
      const next = { ...current };
      for (const row of ROWS) {
        const value = me[row.key];
        next[row.key] = typeof value === "boolean" ? value : row.defaultOn;
      }
      return next;
    });
  }, [user?.notif_learning, user?.notif_assignments, user?.notif_materials, user?.notif_announcements, user?.notif_email, user?.notif_streak, user?.notif_tutor]);

  if (!user) return null;

  const toggle = async (key: PrefKey) => {
    if (savingKey) return;
    const previousValue = prefs[key];
    const nextValue = !previousValue;
    setPrefs((current) => ({ ...current, [key]: nextValue }));
    setSavingKey(key);
    try {
      const fresh = await api("/users/me", { method: "PATCH", body: { [key]: nextValue } });
      setUser(fresh as any);
    } catch {
      setPrefs((current) => ({ ...current, [key]: previousValue }));
      showToast(t("error_generic"), "error");
    } finally {
      setSavingKey(null);
    }
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.surface }]} testID="account-notifications-screen">
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + spacing.lg,
          paddingBottom: insets.bottom + spacing.xl,
          paddingHorizontal: spacing.lg + spacing.xs,
          gap: spacing.lg,
        }}
      >
        {/* Header */}
        <View style={[styles.header, row(isRTL)]}>
          <Pressable
            testID="account-notifications-back"
            onPress={() => router.back()}
            style={({ pressed }) => [styles.backButton, pressed && { opacity: 0.85 }]}
            accessibilityRole="button"
            accessibilityLabel={t("back_to_account")}
          >
            <Ionicons name={isRTL ? "arrow-forward" : "arrow-back"} size={19} color={colors.onSurface} />
          </Pressable>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Pressable
              testID="account-notifications-back-link"
              onPress={() => router.back()}
              accessibilityRole="link"
            >
              <Text style={[styles.eyebrow, txtAlign(isRTL)]}>{t("back_to_account").toUpperCase()}</Text>
            </Pressable>
            <Text style={[styles.title, txtAlign(isRTL)]}>{t("notifications_title")}</Text>
          </View>
        </View>

        {/* Notification choices */}
        <View style={styles.card}>
          {ROWS.map((item, index) => {
            const on = prefs[item.key];
            const last = index === ROWS.length - 1;
            return (
              <Pressable
                key={item.key}
                testID={item.testID}
                onPress={() => void toggle(item.key)}
                disabled={savingKey !== null}
                accessibilityRole="switch"
                accessibilityState={{ checked: on }}
                style={({ pressed }) => [
                  styles.checkRow,
                  row(isRTL),
                  !last && styles.rowDivider,
                  pressed && { opacity: 0.9 },
                ]}
              >
                <Text style={[styles.checkLabel, txtAlign(isRTL)]}>{t(item.labelKey)}</Text>
                <Ionicons
                  name={on ? "checkbox" : "square-outline"}
                  size={22}
                  color={on ? colors.brandPrimary : colors.muted}
                />
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  root: { flex: 1 },

  header: { alignItems: "flex-start", gap: spacing.md },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.card,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: colors.shadow,
    shadowOpacity: 0.08,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.8,
    textTransform: "uppercase",
    color: colors.brandPrimary,
  },
  title: { fontSize: 26, fontWeight: "600", color: colors.onSurface, lineHeight: 32 },

  card: {
    backgroundColor: colors.card,
    borderRadius: radius.xxl,
    padding: spacing.lg,
    gap: spacing.sm,
    shadowColor: colors.shadow,
    shadowOpacity: 0.07,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
  },

  checkRow: {
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  rowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  checkLabel: { fontSize: 15, color: colors.onSurface, flex: 1 },
} as const));
