// Profile & settings: language, study level, quick links, admin entry, sign out.
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { useRouter } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { useAuth } from "@/src/auth";
import { PrimaryButton } from "@/src/components/ui";
import { row, txtAlign, useI18n, type Lang } from "@/src/i18n";
import { usesNativeTabs } from "@/src/navigation";
import { makeStyles, radius, spacing, useTheme } from "@/src/theme";

export default function ProfileScreen() {
  const { t, lang, setLang, isRTL } = useI18n();
  const { colors } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const { user, setUser, signOut } = useAuth();
  const bottomChrome = usesNativeTabs ? insets.bottom : 0;

  if (!user) return null;
  const initials = user.name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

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

  const LinkRow = ({ icon, label, onPress, testID, color }: { icon: string; label: string; onPress: () => void; testID: string; color?: string }) => (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.row, row(isRTL), pressed && { opacity: 0.85 }]} testID={testID}>
      <View style={[styles.rowIcon, { backgroundColor: colors.brandTertiary }]}>
        <Ionicons name={icon as any} size={18} color={color ?? colors.brandPrimary} />
      </View>
      <Text style={[styles.rowLabel, { color: color ?? colors.onSurface }]}>{label}</Text>
      <Ionicons name={isRTL ? "chevron-back" : "chevron-forward"} size={16} color={colors.muted} />
    </Pressable>
  );

  return (
    <View style={[styles.root, { backgroundColor: colors.surface }]} testID="profile-screen">
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 16, paddingBottom: bottomChrome + spacing.xl, paddingHorizontal: spacing.lg, gap: spacing.lg }}>
        <Text style={[styles.title, txtAlign(isRTL)]}>{t("profile_title")}</Text>

        {/* Identity card */}
        <View style={[styles.card, row(isRTL)]}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials || "S"}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.name, txtAlign(isRTL)]}>{user.name}</Text>
            <Text style={[styles.email, txtAlign(isRTL)]}>{user.email}</Text>
            <View style={[styles.chipsRow, row(isRTL)]}>
              <View style={[styles.miniChip, { backgroundColor: colors.brandTertiary }]}>
                <Text style={[styles.miniChipText, { color: colors.onBrandTertiary }]}>{t(user.level)}</Text>
              </View>
              <View style={[styles.miniChip, { backgroundColor: colors.surfaceTertiary }]}>
                <Ionicons name="star" size={11} color={colors.warning} />
                <Text style={[styles.miniChipText, { color: colors.onSurfaceTertiary }]}>
                  {user.points} {t("points")}
                </Text>
              </View>
            </View>
          </View>
        </View>

        {/* Language */}
        <View style={styles.card}>
          <Text style={[styles.sectionLabel, txtAlign(isRTL)]}>{t("language")}</Text>
          <View style={[{ gap: spacing.sm, marginTop: spacing.sm }, row(isRTL)]}>
            {(["en", "ar"] as Lang[]).map((l) => (
              <Pressable
                key={l}
                testID={`profile-lang-${l}`}
                onPress={() => changeLang(l)}
                style={[styles.option, lang === l && styles.optionActive]}
              >
                <Text style={[styles.optionText, lang === l && styles.optionTextActive]}>{l === "en" ? t("english") : t("arabic")}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        {/* Study level */}
        <View style={styles.card}>
          <Text style={[styles.sectionLabel, txtAlign(isRTL)]}>{t("study_level")}</Text>
          <View style={[{ gap: spacing.sm, marginTop: spacing.sm }, row(isRTL)]}>
            {(["school", "university"] as const).map((lv) => (
              <Pressable
                key={lv}
                testID={`profile-level-${lv}`}
                onPress={() => updateLevel(lv)}
                style={[styles.option, user.level === lv && styles.optionActive]}
              >
                <Text style={[styles.optionText, user.level === lv && styles.optionTextActive]}>{t(lv)}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        {/* More learning */}
        <View style={styles.card}>
          <Text style={[styles.sectionLabel, txtAlign(isRTL)]}>{t("more_learning")}</Text>
          <View style={{ marginTop: spacing.sm, gap: spacing.xs }}>
            <LinkRow icon="checkbox" label={t("quizzes")} onPress={() => router.push("/quizzes")} testID="profile-link-quizzes" />
            <LinkRow icon="mic" label={t("pronunciation")} onPress={() => router.push("/pronunciation")} testID="profile-link-pronunciation" />
            <LinkRow icon="notifications" label={t("notifications")} onPress={() => router.push("/notifications")} testID="profile-link-notifications" />
          </View>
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
        {user.role === "teacher" ? (
          <PrimaryButton
            label={t("teacher_area")}
            icon="school"
            variant="secondary"
            testID="profile-teacher-button"
            onPress={() => router.push("/teacher")}
          />
        ) : null}

        <PrimaryButton label={t("sign_out")} icon="log-out" variant="outline" testID="profile-signout-button" onPress={signOut} />

        {user.created_at ? (
          <Text style={[styles.memberSince, txtAlign(isRTL)]}>
            {t("member_since")} {new Date(user.created_at).toLocaleDateString()}
          </Text>
        ) : null}
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  root: { flex: 1 },
  title: { fontSize: 24, fontWeight: "800", color: colors.onSurface },
  card: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.divider,
    padding: spacing.md,
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.brandPrimary,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { color: colors.onBrandPrimary, fontSize: 22, fontWeight: "800" },
  name: { fontSize: 18, fontWeight: "800", color: colors.onSurface },
  email: { fontSize: 13, color: colors.muted, marginTop: 2 },
  chipsRow: { gap: spacing.sm, marginTop: spacing.sm },
  miniChip: { borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4, flexDirection: "row", alignItems: "center", gap: 4 },
  miniChipText: { fontSize: 11, fontWeight: "700" },
  sectionLabel: { fontSize: 14, fontWeight: "700", color: colors.onSurfaceSecondary },
  option: {
    flex: 1,
    height: 44,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  optionActive: { backgroundColor: colors.brandPrimary, borderColor: colors.brandPrimary },
  optionText: { color: colors.onSurfaceTertiary, fontWeight: "600", fontSize: 14 },
  optionTextActive: { color: colors.onBrandPrimary, fontWeight: "700" },
  row: { alignItems: "center", gap: spacing.md, paddingVertical: spacing.sm + 2 },
  rowIcon: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  rowLabel: { flex: 1, fontSize: 15, fontWeight: "600" },
  memberSince: { color: colors.muted, fontSize: 12, textAlign: "center" },
} as const));
