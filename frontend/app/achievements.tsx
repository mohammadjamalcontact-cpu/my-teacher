// Achievements: a summary banner and the badge grid, built from your real
// progress (points, streak, lessons done, quizzes mastered). A badge shows a
// lock until its rule is met; the "7-Day Streak" and "30-Day Mastery" badges
// are the only streak badges and they never unlock early.

import { Ionicons } from "@react-native-vector-icons/ionicons";
import { useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { row, txtAlign, useI18n } from "@/src/i18n";
import { makeStyles, radius, spacing, useTheme } from "@/src/theme";

type Progress = {
  points: number;
  streak_count: number;
  completed_count: number;
  total_lessons: number;
  quizzes_mastered?: number;
  avg_quiz_score?: number;
};

type Badge = {
  key: string;
  icon: string;
  title: string;
  sub: string;
  earned: boolean;
};

export default function AchievementsScreen() {
  const { t, lang, isRTL } = useI18n();
  const { colors } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const router = useRouter();

  const progress = useQuery<Progress>({
    queryKey: ["progress"],
    queryFn: () => api("/users/me/progress"),
  });

  const points = progress.data?.points ?? 0;
  const streak = progress.data?.streak_count ?? 0;
  const lessonsDone = progress.data?.completed_count ?? 0;
  const quizzesMastered = progress.data?.quizzes_mastered ?? 0;
  const avgScore = progress.data?.avg_quiz_score ?? 0;

  const badges: Badge[] = [
    {
      key: "streak-7",
      icon: "flame",
      title: t("badge_7day_title"),
      sub: streak >= 7 ? t("badge_7day_sub") : `${streak} / 7 · ${t("badge_7day_sub")}`,
      earned: streak >= 7,
    },
    {
      key: "lessons",
      icon: "book",
      title: t("badge_lessons_title"),
      sub: `${lessonsDone} ${t("lessons_done")}`,
      earned: lessonsDone > 0,
    },
    {
      key: "quiz-master",
      icon: "help-circle",
      title: t("milestone_quiz_title"),
      sub: t("milestone_quiz_sub"),
      earned: quizzesMastered >= 3,
    },
    {
      key: "points",
      icon: "star",
      title: t("milestone_points_title"),
      sub: `${points} ${t("points")}`,
      earned: points >= 10,
    },
    {
      key: "streak-30",
      icon: "lock-closed",
      title: t("badge_30day_title"),
      sub:
        streak >= 30
          ? t("badge_7day_sub")
          : `${Math.max(0, 30 - streak)} ${t("days_remaining")}`,
      earned: streak >= 30,
    },
    {
      key: "avg-score",
      icon: "trophy",
      title: t("quiz_word"),
      sub: `${avgScore}% ${t("stat_avg")}`,
      earned: avgScore >= 80,
    },
  ];

  const earnedCount = badges.filter((b) => b.earned).length;

  return (
    <View style={[styles.root, { backgroundColor: colors.surface }]} testID="achievements-screen">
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
            testID="achievements-back"
            onPress={() => router.back()}
            style={({ pressed }) => [styles.roundButton, pressed && { opacity: 0.85 }]}
            accessibilityRole="button"
            accessibilityLabel={t("back_to_profile")}
          >
            <Ionicons name={isRTL ? "arrow-forward" : "arrow-back"} size={19} color={colors.onSurface} />
          </Pressable>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[styles.eyebrow, txtAlign(isRTL)]}>{t("achievements_eyebrow")}</Text>
            <Text style={[styles.title, txtAlign(isRTL)]}>{t("achievements")}</Text>
          </View>
        </View>

        {/* Summary banner */}
        <View style={[styles.banner, row(isRTL)]}>
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Text style={[styles.bannerEyebrow, txtAlign(isRTL)]}>{t("level_scholar").toUpperCase()}</Text>
            <Text style={[styles.bannerTitle, txtAlign(isRTL)]} testID="achievements-summary">
              {earnedCount} / {badges.length} {t("badges_word")}
            </Text>
            <Text style={[styles.bannerSub, txtAlign(isRTL)]}>
              {points.toLocaleString(lang === "ar" ? "ar" : "en")} {t("xp_earned_line")}
            </Text>
          </View>
          <View style={styles.trophyBadge}>
            <Ionicons name="trophy" size={22} color={colors.brandPrimary} />
          </View>
        </View>

        {/* Earned badges */}
        <View style={{ gap: spacing.sm }}>
          <Text style={[styles.sectionTitle, txtAlign(isRTL)]}>{t("earned_badges")}</Text>

          <View style={{ gap: spacing.sm }}>
            {[0, 2, 4].map((start) => (
              <View key={start} style={[styles.badgeRow, row(isRTL)]}>
                {badges.slice(start, start + 2).map((badge) =>
                  badge.earned ? (
                    <View key={badge.key} style={styles.badgeCardOn} testID={`achievement-${badge.key}`}>
                      <View style={styles.badgeIconOn}>
                        <Ionicons name={badge.icon as any} size={18} color={colors.brandPrimary} />
                      </View>
                      <Text style={[styles.badgeTitleOn, txtAlign(isRTL)]} numberOfLines={2}>
                        {badge.title}
                      </Text>
                      <Text style={[styles.badgeSubOn, txtAlign(isRTL)]} numberOfLines={3}>
                        {badge.sub}
                      </Text>
                    </View>
                  ) : (
                    <View key={badge.key} style={styles.badgeCardOff} testID={`achievement-${badge.key}`}>
                      <View style={styles.badgeIconOff}>
                        <Ionicons name="lock-closed" size={18} color={colors.muted} />
                      </View>
                      <Text style={[styles.badgeTitleOff, txtAlign(isRTL)]} numberOfLines={2}>
                        {badge.title}
                      </Text>
                      <Text style={[styles.badgeSubOff, txtAlign(isRTL)]} numberOfLines={3}>
                        {badge.sub}
                      </Text>
                    </View>
                  ),
                )}
              </View>
            ))}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  root: { flex: 1 },

  header: { alignItems: "center", gap: spacing.md },
  roundButton: {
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

  banner: {
    backgroundColor: colors.focalButton,
    borderRadius: radius.xxl,
    padding: spacing.lg,
    alignItems: "center",
    gap: spacing.md,
    shadowColor: colors.shadow,
    shadowOpacity: 0.18,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 4,
  },
  bannerEyebrow: { fontSize: 11, fontWeight: "700", letterSpacing: 0.8, textTransform: "uppercase", color: colors.brandPrimary },
  bannerTitle: { fontSize: 22, fontWeight: "600", color: colors.onFocalButton, lineHeight: 28 },
  bannerSub: { fontSize: 12, color: colors.onFocalButton, opacity: 0.8 },
  trophyBadge: {
    width: 48,
    height: 48,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },

  sectionTitle: { fontSize: 15, fontWeight: "700", color: colors.onSurface },
  badgeRow: { gap: spacing.sm },

  badgeCardOn: {
    flex: 1,
    minWidth: 0,
    backgroundColor: colors.card,
    borderRadius: radius.xxl,
    padding: spacing.md,
    gap: spacing.xs,
    shadowColor: colors.shadow,
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  badgeIconOn: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    backgroundColor: colors.brandTertiary,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeTitleOn: { fontSize: 13, fontWeight: "700", color: colors.onSurface, lineHeight: 18, marginTop: 2 },
  badgeSubOn: { fontSize: 11, color: colors.muted, lineHeight: 16 },

  badgeCardOff: {
    flex: 1,
    minWidth: 0,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.xxl,
    padding: spacing.md,
    gap: spacing.xs,
  },
  badgeIconOff: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceTertiary,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeTitleOff: { fontSize: 13, fontWeight: "700", color: colors.muted, lineHeight: 18, marginTop: 2 },
  badgeSubOff: { fontSize: 11, color: colors.muted, lineHeight: 16 },
} as const));
