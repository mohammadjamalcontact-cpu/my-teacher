// Student dashboard: greeting, progress strip, the current lesson as the focal
// card, quick actions and subject shortcuts.
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { useAuth } from "@/src/auth";
import { Avatar } from "@/src/components/Avatar";
import { EmptyState, SkeletonCard } from "@/src/components/ui";
import { row, txtAlign, useI18n } from "@/src/i18n";
import { usesNativeTabs } from "@/src/navigation";
import { makeStyles, radius, spacing, useTheme } from "@/src/theme";

type LessonSummary = {
  lesson_id: string;
  type: string;
  level: string;
  subject: string;
  title_en: string;
  title_ar: string;
  description_en: string;
  description_ar: string;
  thumbnail_url: string;
};

type Progress = {
  user: { name: string; role: string };
  points: number;
  streak_count: number;
  completed_count: number;
  total_lessons: number;
  last_lesson: LessonSummary | null;
  recent_lessons: LessonSummary[];
};

const SUBJECTS = [
  { key: "", label: "all", icon: "grid" },
  { key: "Math", label: "Math", icon: "calculator" },
  { key: "Science", label: "Science", icon: "flask" },
  { key: "Arabic", label: "Arabic", icon: "language" },
  { key: "English", label: "English", icon: "create" },
  { key: "Computer Science", label: "Computer Science", icon: "code-slash" },
  { key: "Economics", label: "Economics", icon: "trending-up" },
];

export default function HomeScreen() {
  const { t, lang, isRTL, setLang } = useI18n();
  const { colors } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const bottomChrome = usesNativeTabs ? insets.bottom : 0;

  const progress = useQuery<Progress>({
    queryKey: ["progress"],
    queryFn: () => api("/users/me/progress"),
  });
  const unread = useQuery<{ count: number }>({
    queryKey: ["notifications", "unread"],
    queryFn: () => api("/notifications/unread-count"),
    refetchInterval: 30000,
  });

  const hour = new Date().getHours();
  const greeting = hour < 12 ? t("greeting_morning") : hour < 18 ? t("greeting_afternoon") : t("greeting_evening");
  const name = progress.data?.user.name ?? user?.name ?? "";
  const streak = progress.data?.streak_count ?? 0;
  const points = progress.data?.points ?? 0;
  const done = progress.data?.completed_count ?? 0;
  const lesson = progress.data?.last_lesson ?? null;
  const unreadCount = unread.data?.count ?? 0;

  const title = (l: LessonSummary) => (lang === "ar" && l.title_ar ? l.title_ar : l.title_en);
  const desc = (l: LessonSummary) => (lang === "ar" && l.description_ar ? l.description_ar : l.description_en);

  return (
    <View style={[styles.root, { backgroundColor: colors.surface }]} testID="home-screen">
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + spacing.lg,
          paddingBottom: bottomChrome + spacing.xl,
          paddingHorizontal: spacing.lg + spacing.xs,
          gap: spacing.lg,
        }}
      >
        {/* Header: avatar, role, title, greeting, language and bell */}
        <View style={[styles.headerRow, row(isRTL)]}>
          <View style={[styles.identity, row(isRTL)]}>
            <Avatar style={styles.avatar} label={t("role_student")} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.role, txtAlign(isRTL)]}>{t("role_student")}</Text>
              <Text style={[styles.headline, txtAlign(isRTL)]} numberOfLines={1}>
                {t("dashboard_title")}
              </Text>
              <Text style={[styles.greeting, txtAlign(isRTL)]} numberOfLines={1}>
                {greeting}, {name}
              </Text>
            </View>
          </View>

          <View style={[styles.headerActions, row(isRTL)]}>
            <Pressable
              testID="home-lang-toggle"
              onPress={() => setLang(lang === "en" ? "ar" : "en")}
              style={({ pressed }) => [styles.langChip, pressed && { opacity: 0.85 }]}
              accessibilityRole="button"
            >
              <Text style={styles.langChipText}>{lang === "en" ? "عربي" : "EN"}</Text>
            </Pressable>
            <Pressable
              testID="home-search-button"
              onPress={() => router.push("/search")}
              style={({ pressed }) => [styles.iconButton, pressed && { opacity: 0.85 }]}
              accessibilityRole="button"
              accessibilityLabel={t("sr_title")}
            >
              <Ionicons name="search" size={20} color={colors.onSurface} />
            </Pressable>
            <Pressable
              testID="home-planner-button"
              onPress={() => router.push("/planner")}
              style={({ pressed }) => [styles.iconButton, pressed && { opacity: 0.85 }]}
              accessibilityRole="button"
              accessibilityLabel={t("study_planner")}
            >
              <Ionicons name="calendar-outline" size={20} color={colors.onSurface} />
            </Pressable>
            <Pressable
              testID="home-notifications-button"
              onPress={() => router.push("/notifications")}
              style={({ pressed }) => [styles.iconButton, pressed && { opacity: 0.85 }]}
              accessibilityRole="button"
              accessibilityLabel={t("notifications")}
            >
              <Ionicons name="notifications" size={20} color={colors.onSurface} />
              {unreadCount > 0 ? (
                <View style={styles.badge} testID="home-unread-badge">
                  <Text style={styles.badgeText}>{unreadCount}</Text>
                </View>
              ) : null}
            </Pressable>
          </View>
        </View>

        {/* Progress strip */}
        <View style={{ gap: spacing.sm }}>
          <View style={[styles.sectionRow, row(isRTL)]}>
            <Text style={[styles.sectionTitle, txtAlign(isRTL)]}>{t("your_progress")}</Text>
            <Pressable
              testID="home-view-progress"
              onPress={() => router.push("/progress")}
              style={({ pressed }) => [styles.linkPill, pressed && { opacity: 0.85 }]}
              accessibilityRole="button"
            >
              <Text style={styles.linkPillText}>{t("view_progress")}</Text>
              <Ionicons name={isRTL ? "arrow-back" : "arrow-forward"} size={12} color={colors.onSurface} />
            </Pressable>
          </View>

          <View style={[styles.metricsRow, row(isRTL)]}>
            <View style={styles.metricCard}>
              <Ionicons name="flame" size={18} color={colors.brandPrimary} />
              <View>
                <Text style={styles.metricValue} testID="home-streak">
                  {streak}
                </Text>
                <Text style={styles.metricLabel}>{t("streak")}</Text>
              </View>
            </View>
            <View style={styles.metricCard}>
              <Ionicons name="star" size={18} color={colors.brandPrimary} />
              <View>
                <Text style={styles.metricValue} testID="home-points">
                  {points}
                </Text>
                <Text style={styles.metricLabel}>{t("points")}</Text>
              </View>
            </View>
            <View style={styles.metricCard}>
              <Ionicons name="checkmark-done" size={18} color={colors.muted} />
              <View>
                <Text style={styles.metricValue} testID="home-completed">
                  {done}
                </Text>
                <Text style={styles.metricLabel} numberOfLines={1}>
                  {t("lessons_done")}
                </Text>
              </View>
            </View>
          </View>
        </View>

        {/* Focal card: current lesson */}
        <View style={styles.focalWrap}>
          {streak > 0 ? (
            <View style={styles.streakBadge} accessibilityLabel={`${streak} ${t("streak")}`}>
              <Ionicons name="flash" size={14} color={colors.onBrandPrimary} />
              <Text style={styles.streakBadgeText}>{streak}</Text>
            </View>
          ) : null}

          {progress.isLoading ? (
            <SkeletonCard height={220} />
          ) : lesson ? (
            <View style={styles.focalCard}>
              <View style={styles.focalBadge}>
                <Ionicons name="sparkles" size={10} color={colors.onSurfaceSecondary} />
                <Text style={styles.focalBadgeText}>{t("role_student")}</Text>
              </View>

              <Text style={styles.focalKicker}>{t("continue_learning")}</Text>
              <Text style={styles.focalTitle} numberOfLines={3}>
                {title(lesson)}
              </Text>
              <Text style={styles.focalDesc} numberOfLines={3}>
                {desc(lesson)}
              </Text>

              <View style={[styles.focalButtons, row(isRTL)]}>
                <Pressable
                  testID="home-continue-card"
                  onPress={() => router.push(`/lesson/${lesson.lesson_id}`)}
                  style={({ pressed }) => [styles.startButton, pressed && { opacity: 0.9 }]}
                  accessibilityRole="button"
                >
                  <Text style={styles.startButtonText}>{t("start_now")}</Text>
                  <Ionicons name={isRTL ? "arrow-back" : "arrow-forward"} size={16} color={colors.onFocalButton} />
                </Pressable>
                <Pressable
                  testID="home-focal-quizzes"
                  onPress={() => router.push("/practice")}
                  style={({ pressed }) => [styles.ghostButton, pressed && { opacity: 0.9 }]}
                  accessibilityRole="button"
                >
                  <Text style={styles.ghostButtonText}>{t("quizzes")}</Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <EmptyState
              icon="rocket"
              title={t("ready_to_learn")}
              message={t("ready_to_learn_sub")}
              actionLabel={t("view_library")}
              onAction={() => router.push("/library")}
              testID="home-empty"
            />
          )}
        </View>

        {/* Quick actions, 2 x 2 so labels never cut */}
        <View style={{ gap: spacing.sm }}>
          <Text style={[styles.sectionTitle, txtAlign(isRTL)]}>{t("quick_actions")}</Text>
          <View style={[styles.actionsGrid, row(isRTL)]}>
            {[
              { key: "quizzes", icon: "checkbox", route: "/practice", testID: "home-quick-quizzes" },
              { key: "pronunciation", icon: "mic", route: "/pronunciation", testID: "home-quick-pronunciation" },
              { key: "tutor", icon: "sparkles", route: "/tutor", testID: "home-quick-tutor" },
              { key: "notifications", icon: "notifications", route: "/notifications", testID: "home-quick-notifications" },
            ].map((a, i) => (
              <Pressable
                key={a.key}
                testID={a.testID}
                onPress={() => router.push(a.route as any)}
                style={({ pressed }) => [styles.actionCard, pressed && { opacity: 0.85 }]}
              >
                <View style={styles.actionIcon}>
                  <Ionicons
                    name={a.icon as any}
                    size={16}
                    color={i === 0 || i === 2 ? colors.brandPrimary : colors.muted}
                  />
                </View>
                <Text style={[styles.actionLabel, txtAlign(isRTL)]} numberOfLines={1}>
                  {t(a.key)}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        {/* Subjects */}
        <View style={{ gap: spacing.sm }}>
          <Text style={[styles.sectionTitle, txtAlign(isRTL)]}>{t("subjects")}</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: spacing.xs, paddingHorizontal: 1 }}
            style={{ flexGrow: 0 }}
          >
            {SUBJECTS.map((s) => {
              const selected = s.key === "";
              return (
                <Pressable
                  key={s.key || "all"}
                  testID={`home-subject-${(s.key || "all").toLowerCase().replace(" ", "-")}`}
                  onPress={() =>
                    router.push(s.key ? ({ pathname: "/library", params: { subject: s.key } } as any) : "/library")
                  }
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  style={({ pressed }) => [styles.subjectChip, selected && styles.subjectChipOn, pressed && { opacity: 0.85 }]}
                >
                  <Ionicons
                    name={s.icon as any}
                    size={14}
                    color={selected ? colors.onFocalButton : colors.muted}
                  />
                  <Text style={[styles.subjectChipText, selected && { color: colors.onFocalButton }]}>
                    {s.label === "all" ? t("all") : s.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  root: { flex: 1 },
  headerRow: { alignItems: "center", gap: spacing.sm },
  identity: { alignItems: "center", gap: spacing.md, flex: 1, minWidth: 0 },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surfaceTertiary,
    borderWidth: 1,
    borderColor: colors.border,
  },
  role: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    color: colors.brandPrimary,
  },
  headline: { fontSize: 25, fontWeight: "700", color: colors.onSurface, lineHeight: 30 },
  greeting: { fontSize: 12, color: colors.muted, marginTop: 1 },
  headerActions: { alignItems: "center", gap: spacing.sm },
  langChip: {
    height: 34,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.card,
    alignItems: "center",
    justifyContent: "center",
  },
  langChipText: { color: colors.onSurface, fontWeight: "700", fontSize: 12 },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.card,
    alignItems: "center",
    justifyContent: "center",
  },
  badge: {
    position: "absolute",
    top: -2,
    end: -2,
    backgroundColor: colors.brandPrimary,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  badgeText: { color: colors.onBrandPrimary, fontSize: 10, fontWeight: "700" },

  sectionRow: { alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  sectionTitle: { fontSize: 16, fontWeight: "700", color: colors.onSurface },
  linkPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: spacing.md,
    height: 28,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceTertiary,
  },
  linkPillText: { fontSize: 11, fontWeight: "700", color: colors.onSurface },

  metricsRow: { gap: spacing.sm, alignItems: "stretch" },
  metricCard: {
    flex: 1,
    minWidth: 0,
    backgroundColor: colors.card,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.xs,
    justifyContent: "space-between",
    shadowColor: colors.shadow,
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 8 },
    elevation: 2,
  },
  metricValue: { fontSize: 18, fontWeight: "700", color: colors.onSurface },
  metricLabel: { fontSize: 11, color: colors.muted },

  focalWrap: { position: "relative" },
  streakBadge: {
    position: "absolute",
    top: -4,
    end: 8,
    zIndex: 10,
    width: 52,
    height: 52,
    borderRadius: radius.lg,
    backgroundColor: colors.brandPrimary,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: colors.shadow,
    shadowOpacity: 0.24,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
  streakBadgeText: { color: colors.onBrandPrimary, fontSize: 11, fontWeight: "700", lineHeight: 13 },
  focalCard: {
    backgroundColor: colors.card,
    borderRadius: radius.xxl,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xl,
    alignItems: "center",
    gap: spacing.md,
    shadowColor: colors.shadow,
    shadowOpacity: 0.07,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 12 },
    elevation: 3,
  },
  focalBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceSecondary,
  },
  focalBadgeText: { fontSize: 11, fontWeight: "700", color: colors.onSurfaceSecondary },
  focalKicker: { fontSize: 12, color: colors.muted, textAlign: "center", marginTop: spacing.xs },
  focalTitle: { fontSize: 26, fontWeight: "700", color: colors.onSurface, textAlign: "center", lineHeight: 32 },
  focalDesc: { fontSize: 14, color: colors.muted, textAlign: "center", lineHeight: 20 },
  focalButtons: { gap: spacing.sm, marginTop: spacing.xs, alignItems: "center", justifyContent: "center", flexWrap: "wrap" },
  startButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    height: 46,
    paddingHorizontal: spacing.xl,
    borderRadius: radius.pill,
    backgroundColor: colors.focalButton,
  },
  startButtonText: { color: colors.onFocalButton, fontWeight: "700", fontSize: 14 },
  ghostButton: {
    alignItems: "center",
    justifyContent: "center",
    height: 46,
    paddingHorizontal: spacing.xl,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceSecondary,
  },
  ghostButtonText: { color: colors.onSurface, fontWeight: "700", fontSize: 14 },

  actionsGrid: { gap: spacing.sm, flexWrap: "wrap", alignItems: "stretch" },
  actionCard: {
    flexGrow: 1,
    flexBasis: "45%",
    minWidth: 0,
    backgroundColor: colors.card,
    borderRadius: radius.md,
    padding: spacing.sm,
    gap: spacing.sm,
    alignItems: "center",
    flexDirection: "row",
    shadowColor: colors.shadow,
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 8 },
    elevation: 2,
  },
  actionIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
  },
  actionLabel: { flexShrink: 1, fontWeight: "700", fontSize: 13, color: colors.onSurface },

  subjectChip: {
    flexShrink: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    height: 38,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.card,
  },
  subjectChipOn: { backgroundColor: colors.focalButton },
  subjectChipText: { fontSize: 12, fontWeight: "700", color: colors.onSurface },
} as const));
