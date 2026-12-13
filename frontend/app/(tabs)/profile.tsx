// Profile: centred identity header, study plan card, menu rows, settings
// (appearance, notification preferences), community banner, footer.
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { useRouter } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Modal, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { useAuth } from "@/src/auth";
import { Avatar } from "@/src/components/Avatar";
import { PrimaryButton } from "@/src/components/ui";
import { row, txtAlign, useI18n, type Lang } from "@/src/i18n";
import { usesNativeTabs } from "@/src/navigation";
import { makeStyles, radius, spacing, setColorScheme, useTheme } from "@/src/theme";
import { useToast } from "@/src/toast";
import { storage } from "@/src/utils/storage";

type Progress = { streak_count: number; points: number };

const THEME_KEY = "theme_mode";

export default function ProfileScreen() {
  const { t, lang, setLang, isRTL } = useI18n();
  const { colors, scheme } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const showToast = useToast();
  const { user, setUser, signOut } = useAuth();
  const bottomChrome = usesNativeTabs ? insets.bottom : 0;

  const [prefsOpen, setPrefsOpen] = useState(false);
  const [prefsSaving, setPrefsSaving] = useState(false);
  const [prefs, setPrefs] = useState({ streak: true, tutor: true });

  const progress = useQuery<Progress>({
    queryKey: ["progress"],
    queryFn: () => api("/users/me/progress"),
  });
  const unread = useQuery<{ count: number }>({
    queryKey: ["notifications", "unread"],
    queryFn: () => api("/notifications/unread-count"),
  });

  useEffect(() => {
    storage.getItem<string>(THEME_KEY, "").then((v) => {
      if (v === "light" || v === "dark") setColorScheme(v);
    });
  }, []);

  useEffect(() => {
    if (!user) return;
    setPrefs({ streak: user.notif_streak ?? true, tutor: user.notif_tutor ?? true });
  }, [user?.notif_streak, user?.notif_tutor]);

  if (!user) return null;

  const streak = progress.data?.streak_count ?? 0;
  const unreadCount = unread.data?.count ?? 0;

  const pickScheme = (next: "light" | "dark") => {
    setColorScheme(next);
    storage.setItem(THEME_KEY, next);
  };

  const togglePref = async (key: "streak" | "tutor") => {
    if (prefsSaving) return;
    const previousValue = prefs[key];
    const nextValue = !previousValue;
    setPrefs((current) => ({ ...current, [key]: nextValue }));
    setPrefsSaving(true);
    try {
      const fresh = await api("/users/me", {
        method: "PATCH",
        body: { [`notif_${key}`]: nextValue },
      });
      setUser(fresh as any);
    } catch {
      setPrefs((current) => ({ ...current, [key]: previousValue }));
      showToast(t("error_generic"), "error");
    } finally {
      setPrefsSaving(false);
    }
  };

  const updateLevel = async (level: "school" | "university") => {
    try {
      const fresh = await api("/users/me", { method: "PATCH", body: { level } });
      setUser(fresh as any);
      queryClient.invalidateQueries({ queryKey: ["progress"] });
    } catch {}
  };

  const changeLang = (l: Lang) => {
    setLang(l);
    queryClient.invalidateQueries({ queryKey: ["progress"] });
  };

  const Row = ({
    icon,
    label,
    onPress,
    testID,
    accent,
    pill,
  }: {
    icon: string;
    label: string;
    onPress: () => void;
    testID: string;
    accent?: boolean;
    pill?: { text: string; tone: "brand" | "quiet" };
  }) => (
    <Pressable
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [styles.rowCard, row(isRTL), pressed && { opacity: 0.85 }]}
      accessibilityRole="button"
    >
      <View style={[styles.rowLeft, row(isRTL)]}>
        <Ionicons name={icon as any} size={19} color={accent ? colors.brandPrimary : colors.onSurfaceSecondary} />
        <Text style={styles.rowLabel} numberOfLines={1}>
          {label}
        </Text>
      </View>
      <View style={[styles.rowRight, row(isRTL)]}>
        {pill ? (
          <View
            style={[
              styles.pill,
              { backgroundColor: pill.tone === "brand" ? colors.brandPrimary : colors.surfaceTertiary },
            ]}
          >
            <Text
              style={[
                styles.pillText,
                { color: pill.tone === "brand" ? colors.onBrandPrimary : colors.onSurfaceTertiary },
              ]}
            >
              {pill.text}
            </Text>
          </View>
        ) : null}
        <Ionicons name={isRTL ? "chevron-back" : "chevron-forward"} size={16} color={colors.muted} />
      </View>
    </Pressable>
  );

  return (
    <View style={[styles.root, { backgroundColor: colors.surface }]} testID="profile-screen">
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + spacing.lg,
          paddingBottom: bottomChrome + 96,
          paddingHorizontal: spacing.lg + spacing.xs,
          gap: spacing.lg,
        }}
      >
        {/* Hero */}
        <View style={styles.hero}>
          <Avatar style={styles.avatar} label={t("profile_title")} testID="profile-avatar" />
          <View style={{ alignItems: "center", gap: 2 }}>
            <Text style={styles.name}>{user.name}</Text>
            <Text style={styles.heroSub}>
              {t(user.level)} · {user.points} {t("points")}
            </Text>
          </View>
        </View>

        {/* Study plan */}
        <View style={styles.section}>
          <Text style={[styles.sectionLabel, txtAlign(isRTL)]}>{t("study_plan")}</Text>
          <View style={styles.planCard}>
            <View style={[styles.planTop, row(isRTL)]}>
              <Text style={styles.planName} numberOfLines={1}>
                {t("app_name")}
              </Text>
              <Text style={styles.planStreak}>
                {streak} {t("streak")}
              </Text>
            </View>

            <View style={[styles.planLine, row(isRTL)]}>
              <Ionicons name="checkmark" size={15} color={colors.brandPrimary} />
              <Text style={[styles.planLineText, { flex: 1 }]}>{t("plan_line")}</Text>
            </View>

            <Pressable
              testID="profile-manage-goals"
              onPress={() => router.push("/progress")}
              style={({ pressed }) => [styles.planButton, row(isRTL), pressed && { opacity: 0.85 }]}
              accessibilityRole="button"
            >
              <Text style={styles.planButtonText}>{t("manage_goals")}</Text>
              <Ionicons name={isRTL ? "chevron-back" : "chevron-forward"} size={14} color={colors.onSurface} />
            </Pressable>
          </View>
        </View>

        {/* Menu */}
        <View style={styles.section}>
          <Text style={[styles.sectionLabel, txtAlign(isRTL)]}>{t("menu_label")}</Text>
          <View style={{ gap: spacing.xs }}>
            <Row
              icon="badge-outline"
              label={t("personal_details")}
              onPress={() => router.push("/personal-details")}
              testID="profile-link-details"
              accent
            />
            <Row
              icon="notifications-outline"
              label={t("notifications")}
              onPress={() => router.push("/notifications")}
              testID="profile-link-notifications"
              pill={unreadCount > 0 ? { text: String(unreadCount), tone: "brand" } : undefined}
            />
            <Row icon="trophy-outline" label={t("milestones_badges")} onPress={() => router.push("/achievements")} testID="profile-link-milestones" />
            <Row
              icon="bookmark-outline"
              label={t("saved_lessons")}
              onPress={() => router.push("/library?tab=saved")}
              testID="profile-link-saved"
            />
            <Row
              icon="school-outline"
              label={t("academy")}
              onPress={() => router.push("/all-lessons")}
              testID="profile-link-academy"
              pill={{ text: t("new_badge"), tone: "quiet" }}
            />
            <Row
              icon="pulse-outline"
              label={t("voice_tutor_row")}
              onPress={() => router.push("/voice-tutor")}
              testID="profile-link-voice"
            />
          </View>
        </View>

        {/* Settings */}
        <View style={styles.section}>
          <Text style={[styles.sectionLabel, txtAlign(isRTL)]}>{t("settings_label")}</Text>
          <View style={{ gap: spacing.xs }}>
            <Row
              icon="person-outline"
              label={t("your_account")}
              onPress={() => router.push("/account")}
              testID="profile-link-account"
            />

            <View style={[styles.rowCard, row(isRTL)]}>
              <View style={[styles.rowLeft, row(isRTL)]}>
                <Ionicons name="contrast-outline" size={19} color={colors.onSurfaceSecondary} />
                <Text style={styles.rowLabel}>{t("appearance")}</Text>
              </View>
              <View style={[styles.themeSwitch, row(isRTL)]}>
                {(["light", "dark"] as const).map((mode) => {
                  const on = scheme === mode;
                  return (
                    <Pressable
                      key={mode}
                      testID={`profile-theme-${mode}`}
                      onPress={() => pickScheme(mode)}
                      style={[styles.themeOption, on && styles.themeOptionOn]}
                      accessibilityRole="button"
                      accessibilityState={{ selected: on }}
                    >
                      <Ionicons
                        name={mode === "light" ? "sunny-outline" : "moon-outline"}
                        size={13}
                        color={on ? colors.onSurface : colors.muted}
                      />
                      <Text style={[styles.themeText, { color: on ? colors.onSurface : colors.muted }]}>
                        {mode === "light" ? t("theme_light") : t("theme_dark")}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <Row
              icon="notifications-circle-outline"
              label={t("notification_prefs")}
              onPress={() => setPrefsOpen(true)}
              testID="profile-link-notif-prefs"
            />
          </View>
        </View>

        {/* Community banner */}
        <View style={styles.section}>
          <Text style={[styles.sectionLabel, txtAlign(isRTL)]}>{t("study_with_classmates")}</Text>
          <View style={styles.banner}>
            <Text style={styles.bannerEyebrow}>{t("community").toUpperCase()}</Text>
            <Text style={[styles.bannerTitle, txtAlign(isRTL)]}>{t("invite_title")}</Text>
            <Pressable
              testID="profile-invite"
              onPress={() => router.push("/community")}
              style={({ pressed }) => [styles.bannerButton, row(isRTL), pressed && { opacity: 0.85 }]}
              accessibilityRole="button"
            >
              <Text style={styles.bannerButtonText}>{t("learn_more")}</Text>
              <Ionicons name={isRTL ? "chevron-back" : "chevron-forward"} size={14} color={colors.onSurface} />
            </Pressable>
          </View>
        </View>

        {/* Footer */}
        <View style={styles.footer}>
          <Text style={styles.footerBrand}>{t("app_name").toUpperCase()}</Text>
          <Text style={styles.footerLine}>
            {t("member_since")} {user.created_at ? new Date(user.created_at).toLocaleDateString() : "-"} ·{" "}
            {t("version_label")} 2.4
          </Text>
        </View>

        {user.role === "admin" ? (
          <PrimaryButton
            label={t("admin_area")}
            icon="shield"
            variant="secondary"
            testID="profile-admin-button"
            onPress={() => router.push("/admin")}
          />
        ) : null}
      </ScrollView>

      {/* Notification preferences */}
      <Modal visible={prefsOpen} transparent animationType="fade" onRequestClose={() => setPrefsOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={[styles.modalHeader, row(isRTL)]}>
              <Text style={styles.modalTitle}>{t("notifications")}</Text>
              <Pressable
                testID="profile-prefs-close"
                onPress={() => setPrefsOpen(false)}
                style={styles.closeButton}
                accessibilityRole="button"
                accessibilityLabel={t("cancel")}
              >
                <Ionicons name="close" size={18} color={colors.onSurface} />
              </Pressable>
            </View>

            <Pressable
              testID="profile-pref-streak"
              onPress={() => void togglePref("streak")}
              disabled={prefsSaving}
              style={[styles.prefRow, row(isRTL)]}
              accessibilityRole="switch"
              accessibilityState={{ checked: prefs.streak }}
            >
              <Text style={styles.prefLabel}>{t("notif_pref_streak")}</Text>
              <Ionicons
                name={prefs.streak ? "checkbox" : "square-outline"}
                size={20}
                color={prefs.streak ? colors.brandPrimary : colors.muted}
              />
            </Pressable>

            <Pressable
              testID="profile-pref-tutor"
              onPress={() => void togglePref("tutor")}
              disabled={prefsSaving}
              style={[styles.prefRow, row(isRTL)]}
              accessibilityRole="switch"
              accessibilityState={{ checked: prefs.tutor }}
            >
              <Text style={styles.prefLabel}>{t("notif_pref_tutor")}</Text>
              <Ionicons
                name={prefs.tutor ? "checkbox" : "square-outline"}
                size={20}
                color={prefs.tutor ? colors.brandPrimary : colors.muted}
              />
            </Pressable>

            <Text style={styles.prefNote}>{t("prefs_note")}</Text>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  root: { flex: 1 },

  hero: { alignItems: "center", gap: spacing.sm },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: colors.surfaceTertiary,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  name: { fontSize: 28, fontWeight: "600", color: colors.onSurface, textAlign: "center" },
  heroSub: { fontSize: 13, color: colors.muted, textAlign: "center" },

  section: { gap: spacing.xs },
  sectionLabel: { fontSize: 13, fontWeight: "700", color: colors.muted, paddingHorizontal: 2 },

  planCard: {
    backgroundColor: colors.card,
    borderRadius: radius.xxl,
    padding: spacing.lg,
    gap: spacing.md,
    shadowColor: colors.shadow,
    shadowOpacity: 0.07,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
  },
  planTop: { alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  planName: { fontSize: 16, fontWeight: "700", color: colors.onSurface, flexShrink: 1 },
  planStreak: { fontSize: 12, fontWeight: "700", color: colors.muted },
  planLine: { alignItems: "center", gap: 6 },
  planLineText: { fontSize: 12, color: colors.muted, lineHeight: 17 },
  planButton: {
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  planButtonText: { fontSize: 12, fontWeight: "700", color: colors.onSurface },

  rowCard: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    shadowColor: colors.shadow,
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 5 },
    elevation: 2,
  },
  rowLeft: { alignItems: "center", gap: spacing.md, flex: 1, minWidth: 0 },
  rowLabel: { fontSize: 14, color: colors.onSurface, flexShrink: 1 },
  rowRight: { alignItems: "center", gap: spacing.xs },
  pill: { paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: radius.pill },
  pillText: { fontSize: 11, fontWeight: "700" },

  themeSwitch: {
    alignItems: "center",
    gap: 2,
    padding: 2,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceSecondary,
  },
  themeOption: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  themeOptionOn: {
    backgroundColor: colors.surface,
    shadowColor: colors.shadow,
    shadowOpacity: 0.12,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  themeText: { fontSize: 11, fontWeight: "700" },

  banner: {
    backgroundColor: colors.focalButton,
    borderRadius: radius.xxl,
    padding: spacing.lg,
    gap: spacing.md,
  },
  bannerEyebrow: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.8,
    color: colors.onFocalButton,
    opacity: 0.75,
  },
  bannerTitle: { fontSize: 22, fontWeight: "500", color: colors.onFocalButton, lineHeight: 28, marginTop: 4 },
  bannerButton: {
    alignSelf: "flex-start",
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    alignItems: "center",
    gap: 4,
  },
  bannerButtonText: { fontSize: 12, fontWeight: "700", color: colors.onSurface },

  footer: { alignItems: "center", gap: 2, paddingVertical: spacing.sm },
  footerBrand: { fontSize: 11, fontWeight: "700", letterSpacing: 0.8, color: colors.muted },
  footerLine: { fontSize: 12, color: colors.muted, textAlign: "center" },

  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(19,20,17,0.55)",
    justifyContent: "center",
    padding: spacing.lg + spacing.xs,
  },
  modalCard: { backgroundColor: colors.card, borderRadius: radius.xxl, padding: spacing.xl, gap: spacing.sm },
  modalHeader: { alignItems: "center", justifyContent: "space-between" },
  modalTitle: { fontSize: 22, fontWeight: "600", color: colors.onSurface },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
  },
  detailLabel: { fontSize: 11, fontWeight: "700", color: colors.muted, letterSpacing: 0.4, textTransform: "uppercase" },
  detailValue: { fontSize: 14, color: colors.onSurface },
  fieldLabel: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    color: colors.muted,
    marginTop: spacing.xs,
  },
  optionsRow: { gap: spacing.xs, flexWrap: "wrap" },
  optionChip: {
    height: 32,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
  },
  optionChipOn: { backgroundColor: colors.brandPrimary },
  optionChipText: { fontSize: 12, fontWeight: "700", color: colors.onSurface },
  prefRow: { alignItems: "center", justifyContent: "space-between", paddingVertical: spacing.sm, gap: spacing.sm },
  prefLabel: { fontSize: 14, color: colors.onSurface, flex: 1 },
  prefNote: { fontSize: 11, color: colors.muted },
} as const));
