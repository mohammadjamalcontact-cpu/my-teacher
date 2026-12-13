// My account: overview card (identity, track, status, created) and the list of
// account sections. Sections that have a screen open it; the others say that
// they are not ready yet.
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { useRouter } from "expo-router";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAuth } from "@/src/auth";
import { Avatar } from "@/src/components/Avatar";
import { row, txtAlign, useI18n } from "@/src/i18n";
import { makeStyles, radius, spacing, useTheme } from "@/src/theme";
import { useToast } from "@/src/toast";

export default function AccountScreen() {
  const { t, isRTL } = useI18n();
  const { colors } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const showToast = useToast();
  const { user } = useAuth();

  if (!user) return null;

  const created = user.created_at ? new Date(user.created_at).toLocaleDateString() : "-";

  const sections: { icon: string; title: string; sub: string; to?: string; testID: string }[] = [
    {
      icon: "person-outline",
      title: t("personal_info"),
      sub: t("personal_info_sub"),
      to: "/personal-info",
      testID: "account-link-personal",
    },
    {
      icon: "school-outline",
      title: t("academic_profile"),
      sub: t("academic_sub"),
            to: "/academic-profile",
      testID: "account-link-academic",
    },
    {
      icon: "sparkles-outline",
      title: t("ai_prefs"),
      sub: t("ai_prefs_sub"),
            to: "/ai-prefs",
      testID: "account-link-ai",
    },
    {
      icon: "color-palette-outline",
      title: t("appearance_access"),
      sub: t("appearance_sub"),
      to: "/appearance",
      testID: "account-link-appearance",
    },
    {
      icon: "notifications-outline",
      title: t("notifications"),
      sub: t("notif_sub"),
      to: "/account-notifications",
      testID: "account-link-notifications",
    },
    {
      icon: "shield-outline",
      title: t("security_privacy"),
      sub: t("security_sub"),
      to: "/security",
      testID: "account-link-security",
    },
    {
      icon: "help-circle-outline",
      title: t("help_center"),
      sub: t("help_sub"),
      to: "/help",
      testID: "account-link-help",
    },
  ];

  return (
    <View style={[styles.root, { backgroundColor: colors.surface }]} testID="account-screen">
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
            testID="account-back"
            onPress={() => router.back()}
            style={({ pressed }) => [styles.backButton, pressed && { opacity: 0.85 }]}
            accessibilityRole="button"
            accessibilityLabel={t("back_to_profile")}
          >
            <Ionicons name={isRTL ? "arrow-forward" : "arrow-back"} size={19} color={colors.onSurface} />
          </Pressable>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[styles.eyebrow, txtAlign(isRTL)]}>{t("back_to_profile").toUpperCase()}</Text>
            <Text style={[styles.title, txtAlign(isRTL)]}>{t("your_account")}</Text>
            <Text style={[styles.sub, txtAlign(isRTL)]}>{t("account_sub")}</Text>
          </View>
        </View>

        {/* Overview */}
        <View style={styles.overviewCard}>
          <View style={[styles.identityRow, row(isRTL)]}>
            <Avatar style={styles.avatar} label={t("profile_picture")} />
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <View style={[styles.nameRow, row(isRTL)]}>
                <Text style={styles.name} numberOfLines={1}>
                  {user.name}
                </Text>
                <View style={styles.activePill}>
                  <Text style={styles.activePillText}>{t("active_label")}</Text>
                </View>
              </View>
              <Text style={styles.email} numberOfLines={1}>
                {user.email}
              </Text>
              <Text style={[styles.accountKind, txtAlign(isRTL)]}>{t("student_account")}</Text>
            </View>
          </View>

          <View style={[styles.statsRow, row(isRTL)]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.statLabel, txtAlign(isRTL)]}>{t("track_label")}</Text>
              <Text style={[styles.statValue, txtAlign(isRTL)]}>{t(user.level)}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.statLabel, txtAlign(isRTL)]}>{t("status_label")}</Text>
              <Text style={[styles.statValue, { color: colors.brandPrimary }, txtAlign(isRTL)]}>
                {t("active_label")}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.statLabel, txtAlign(isRTL)]}>{t("created_label")}</Text>
              <Text style={[styles.statValue, txtAlign(isRTL)]}>{created}</Text>
            </View>
          </View>
        </View>

        {/* Sections */}
        <View style={{ gap: spacing.xs }}>
          <Text style={[styles.sectionLabel, txtAlign(isRTL)]}>{t("account_sections")}</Text>

          {sections.map((item) => (
            <Pressable
              key={item.testID}
              testID={item.testID}
              onPress={() => (item.to ? router.push(item.to as any) : showToast(t("not_ready"), "info"))}
              style={({ pressed }) => [styles.rowCard, row(isRTL), pressed && { opacity: 0.85 }]}
              accessibilityRole="button"
            >
              <View style={[styles.rowLeft, row(isRTL)]}>
                <View style={styles.rowIcon}>
                  <Ionicons name={item.icon as any} size={17} color={colors.brandPrimary} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[styles.rowTitle, txtAlign(isRTL)]}>{item.title}</Text>
                  <Text style={[styles.rowSub, txtAlign(isRTL)]} numberOfLines={2}>
                    {item.sub}
                  </Text>
                </View>
              </View>
              <Ionicons name={isRTL ? "chevron-back" : "chevron-forward"} size={16} color={colors.muted} />
            </Pressable>
          ))}

          <Text style={styles.credits}>
            {t("credits")}: NOVA-PRIME
          </Text>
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
  sub: { fontSize: 12, color: colors.muted, marginTop: 2 },

  overviewCard: {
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
  identityRow: { alignItems: "center", gap: spacing.md },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.surfaceTertiary,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  nameRow: { alignItems: "center", gap: spacing.xs },
  name: { fontSize: 20, fontWeight: "600", color: colors.onSurface, flexShrink: 1 },
  activePill: { backgroundColor: colors.brandPrimary, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2 },
  activePillText: { fontSize: 11, fontWeight: "700", color: colors.onBrandPrimary },
  email: { fontSize: 12, color: colors.muted },
  accountKind: { fontSize: 11, fontWeight: "700", color: colors.brandPrimary },

  statsRow: {
    alignItems: "flex-start",
    gap: spacing.sm,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  statLabel: { fontSize: 11, fontWeight: "700", color: colors.muted, letterSpacing: 0.4 },
  statValue: { fontSize: 12, fontWeight: "700", color: colors.onSurface, marginTop: 2 },

  sectionLabel: { fontSize: 13, fontWeight: "700", color: colors.muted, paddingHorizontal: 2 },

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
  rowIcon: {
    width: 38,
    height: 38,
    borderRadius: radius.md,
    backgroundColor: colors.brandTertiary,
    alignItems: "center",
    justifyContent: "center",
  },
  rowTitle: { fontSize: 13, fontWeight: "700", color: colors.onSurface },
  rowSub: { fontSize: 11, color: colors.muted, marginTop: 1, lineHeight: 15 },

  credits: { fontSize: 11, color: colors.muted, textAlign: "center", paddingTop: spacing.sm },
} as const));
