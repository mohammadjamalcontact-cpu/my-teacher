// Student dashboard: greeting, streak & points, continue learning, quick
// actions, subject shortcuts and recent lessons.
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Image } from "expo-image";

import { api } from "@/src/api";
import { useAuth } from "@/src/auth";
import { Chip, EmptyState, ErrorState, ProgressBar, SkeletonCard } from "@/src/components/ui";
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
  { key: "", icon: "grid" },
  { key: "Math", icon: "calculator" },
  { key: "Science", icon: "leaf" },
  { key: "Arabic", icon: "language" },
  { key: "English", icon: "create" },
  { key: "Computer Science", icon: "code-slash" },
  { key: "Economics", icon: "trending-up" },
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
  const title = (l: LessonSummary) => (lang === "ar" && l.title_ar ? l.title_ar : l.title_en);
  const desc = (l: LessonSummary) => (lang === "ar" && l.description_ar ? l.description_ar : l.description_en);

  return (
    <View style={[styles.root, { backgroundColor: colors.surface }]}>
      <ScrollView
        contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: bottomChrome + spacing.xl, paddingHorizontal: spacing.lg, gap: spacing.lg }}
        testID="home-screen"
      >
        {/* Header */}
        <View style={[styles.headerRow, row(isRTL)]}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.greeting, txtAlign(isRTL)]}>{greeting} 👋</Text>
            <Text style={[styles.name, txtAlign(isRTL)]} numberOfLines={1}>{progress.data?.user.name ?? user?.name ?? ""}</Text>
          </View>
          <Pressable
            testID="home-lang-toggle"
            onPress={() => setLang(lang === "en" ? "ar" : "en")}
            style={styles.langButton}
            accessibilityRole="button"
          >
            <Text style={styles.langButtonText}>{lang === "en" ? "عربي" : "EN"}</Text>
          </Pressable>
          <Pressable
            testID="home-notifications-button"
            onPress={() => router.push("/notifications")}
            style={styles.bellButton}
            accessibilityRole="button"
          >
            <Ionicons name="notifications" size={22} color={colors.onSurface} />
            {(unread.data?.count ?? 0) > 0 ? (
              <View style={styles.badge} testID="home-unread-badge">
                <Text style={styles.badgeText}>{unread.data!.count}</Text>
              </View>
            ) : null}
          </Pressable>
        </View>

        {/* Streak & points */}
        <View style={[styles.statsRow, row(isRTL)]}>
          <View style={[styles.statCard, { backgroundColor: colors.brandTertiary }]}>
            <Ionicons name="flame" size={22} color={colors.brandPrimary} />
            <Text style={[styles.statValue, { color: colors.brandPrimary }]} testID="home-streak">
              {progress.data?.streak_count ?? 0}
            </Text>
            <Text style={[styles.statLabel, { color: colors.onBrandTertiary }]}>{t("streak")}</Text>
          </View>
          <View style={[styles.statCard, { backgroundColor: colors.surfaceSecondary }]}>
            <Ionicons name="star" size={22} color={colors.warning} />
            <Text style={[styles.statValue, { color: colors.onSurface }]} testID="home-points">
              {progress.data?.points ?? 0}
            </Text>
            <Text style={[styles.statLabel, { color: colors.muted }]}>{t("points")}</Text>
          </View>
          <View style={[styles.statCard, { backgroundColor: colors.surfaceSecondary }]}>
            <Ionicons name="checkmark-done" size={22} color={colors.brandSecondary} />
            <Text style={[styles.statValue, { color: colors.onSurface }]} testID="home-completed">
              {progress.data?.completed_count ?? 0}
            </Text>
            <Text style={[styles.statLabel, { color: colors.muted }]}>{t("lessons_done")}</Text>
          </View>
        </View>

        {/* Continue learning */}
        {progress.isLoading ? (
          <SkeletonCard height={140} />
        ) : progress.data?.last_lesson ? (
          <Pressable
            testID="home-continue-card"
            onPress={() => router.push(`/lesson/${progress.data!.last_lesson!.lesson_id}`)}
            style={({ pressed }) => [styles.heroCard, pressed && { opacity: 0.9 }]}
          >
            <Image source={{ uri: progress.data.last_lesson.thumbnail_url }} style={styles.heroImage} contentFit="cover" />
            <View style={styles.heroBody}>
              <Text style={[styles.heroKicker, txtAlign(isRTL)]}>{t("continue_learning")}</Text>
              <Text style={[styles.heroTitle, txtAlign(isRTL)]} numberOfLines={2}>
                {title(progress.data.last_lesson)}
              </Text>
              <Text style={[styles.heroDesc, txtAlign(isRTL)]} numberOfLines={2}>
                {desc(progress.data.last_lesson)}
              </Text>
              <View style={[styles.heroFooter, row(isRTL)]}>
                <View style={{ flex: 1 }}>
                  <ProgressBar progress={40} />
                </View>
                <View style={[styles.heroCta, row(isRTL)]}>
                  <Text style={styles.heroCtaText}>{t("start_now")}</Text>
                  <Ionicons name={isRTL ? "arrow-back" : "arrow-forward"} size={14} color={colors.onBrandPrimary} />
                </View>
              </View>
            </View>
          </Pressable>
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

        {/* Quick actions */}
        <View style={{ gap: spacing.sm }}>
          <Text style={[styles.sectionTitle, txtAlign(isRTL)]}>{t("quick_actions")}</Text>
          <View style={[{ gap: spacing.md }, row(isRTL)]}>
            {[
              { key: "quizzes", icon: "checkbox", color: colors.brandPrimary, route: "/quizzes", testID: "home-quick-quizzes" },
              { key: "pronunciation", icon: "mic", color: colors.brandSecondary, route: "/pronunciation", testID: "home-quick-pronunciation" },
              { key: "tutor", icon: "sparkles", color: colors.warning, route: "/tutor", testID: "home-quick-tutor" },
              { key: "notifications", icon: "notifications", color: colors.info, route: "/notifications", testID: "home-quick-notifications" },
            ].map((a) => (
              <Pressable
                key={a.key}
                testID={a.testID}
                onPress={() => router.push(a.route as any)}
                style={({ pressed }) => [styles.actionCard, pressed && { opacity: 0.85 }]}
              >
                <View style={[styles.actionIcon, { backgroundColor: colors.brandTertiary }]}>
                  <Ionicons name={a.icon as any} size={20} color={a.color} />
                </View>
                <Text style={[styles.actionLabel, { color: colors.onSurface }]} numberOfLines={1}>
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
            contentContainerStyle={{ gap: spacing.sm, paddingHorizontal: 1 }}
            style={{ flexGrow: 0 }}
          >
            {SUBJECTS.map((s) => (
              <Chip
                key={s.key}
                label={s.key === "" ? t("all") : s.key}
                icon={s.icon}
                testID={`home-subject-${(s.key || "all").toLowerCase().replace(" ", "-")}`}
                onPress={() =>
                  router.push(s.key ? ({ pathname: "/library", params: { subject: s.key } } as any) : "/library")
                }
              />
            ))}
          </ScrollView>
        </View>

        {/* Recent lessons */}
        {progress.data?.recent_lessons?.length ? (
          <View style={{ gap: spacing.sm }}>
            <Text style={[styles.sectionTitle, txtAlign(isRTL)]}>{t("recent_lessons")}</Text>
            {progress.data.recent_lessons.slice(0, 3).map((l) => (
              <Pressable
                key={l.lesson_id}
                testID={`home-lesson-${l.lesson_id}`}
                onPress={() => router.push(`/lesson/${l.lesson_id}`)}
                style={({ pressed }) => [styles.recentCard, row(isRTL), pressed && { opacity: 0.9 }]}
              >
                <Image source={{ uri: l.thumbnail_url }} style={styles.recentImage} contentFit="cover" />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[styles.recentTitle, txtAlign(isRTL)]} numberOfLines={1}>
                    {title(l)}
                  </Text>
                  <Text style={[styles.recentMeta, txtAlign(isRTL)]} numberOfLines={1}>
                    {l.subject} · {t(l.type === "video" ? "videos" : l.type === "presentation" ? "presentations" : "books")}
                  </Text>
                </View>
                <Ionicons name={isRTL ? "chevron-back" : "chevron-forward"} size={18} color={colors.muted} />
              </Pressable>
            ))}
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  root: { flex: 1 },
  headerRow: { alignItems: "center", gap: spacing.sm },
  greeting: { fontSize: 14, color: colors.muted },
  name: { fontSize: 20, fontWeight: "800", color: colors.onSurface },
  langButton: {
    height: 40,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceTertiary,
    alignItems: "center",
    justifyContent: "center",
  },
  langButtonText: { color: colors.onSurfaceTertiary, fontWeight: "700", fontSize: 13 },
  bellButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surfaceTertiary,
    alignItems: "center",
    justifyContent: "center",
  },
  badge: {
    position: "absolute",
    top: -2,
    end: -2,
    backgroundColor: colors.error,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  badgeText: { color: colors.onError, fontSize: 10, fontWeight: "700" },
  statsRow: { gap: spacing.md },
  statCard: {
    flex: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    alignItems: "flex-start",
    gap: 2,
  },
  statValue: { fontSize: 22, fontWeight: "800" },
  statLabel: { fontSize: 11, fontWeight: "600" },
  heroCard: {
    borderRadius: radius.lg,
    overflow: "hidden",
    backgroundColor: colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: colors.divider,
  },
  heroImage: { width: "100%", height: 110 },
  heroBody: { padding: spacing.md, gap: spacing.xs },
  heroKicker: { fontSize: 11, fontWeight: "700", color: colors.brandPrimary, textTransform: "uppercase" },
  heroTitle: { fontSize: 17, fontWeight: "800", color: colors.onSurface },
  heroDesc: { fontSize: 13, color: colors.muted, lineHeight: 18 },
  heroFooter: { alignItems: "center", gap: spacing.md, marginTop: spacing.xs },
  heroCta: {
    backgroundColor: colors.brandPrimary,
    borderRadius: radius.pill,
    paddingHorizontal: 14,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  heroCtaText: { color: colors.onBrandPrimary, fontWeight: "700", fontSize: 12 },
  sectionTitle: { fontSize: 16, fontWeight: "800", color: colors.onSurface },
  actionCard: {
    flex: 1,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.divider,
    padding: spacing.md,
    gap: spacing.sm,
    alignItems: "flex-start",
    minHeight: 84,
  },
  actionIcon: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  actionLabel: { fontWeight: "700", fontSize: 13 },
  recentCard: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.divider,
    padding: spacing.sm,
    gap: spacing.sm,
    alignItems: "center",
  },
  recentImage: { width: 56, height: 56, borderRadius: radius.sm },
  recentTitle: { fontSize: 14, fontWeight: "700", color: colors.onSurface },
  recentMeta: { fontSize: 12, color: colors.muted },
} as const));
