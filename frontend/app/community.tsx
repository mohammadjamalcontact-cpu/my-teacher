// Community: real lesson topics only. Each lesson shows as a card in your
// language; the subject chips filter the list. There is no peer feed in the
// backend, so no posts, likes or replies are faked.
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { row, txtAlign, useI18n } from "@/src/i18n";
import { makeStyles, radius, spacing, useTheme } from "@/src/theme";
import { useToast } from "@/src/toast";

type Lesson = {
  lesson_id: string;
  type: string;
  level: string;
  subject: string;
  title_en: string;
  title_ar: string;
  description_en: string;
  description_ar: string;
  duration_min: number;
  completed?: boolean;
};

export default function CommunityScreen() {
  const { t, lang, isRTL } = useI18n();
  const { colors } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const showToast = useToast();

  const [subject, setSubject] = useState("all");

  const lessons = useQuery<{ lessons: Lesson[] }>({
    queryKey: ["lessons", "all"],
    queryFn: () => api("/lessons?q=&level=&type=&subject="),
  });

  const subjects = useMemo(() => {
    const set = new Set<string>();
    for (const lesson of lessons.data?.lessons ?? []) if (lesson.subject) set.add(lesson.subject);
    return Array.from(set);
  }, [lessons.data]);

  const shown = (lessons.data?.lessons ?? []).filter(
    (lesson) => subject === "all" || lesson.subject === subject,
  );

  const titleOf = (lesson: Lesson) =>
    lang === "ar" && lesson.title_ar ? lesson.title_ar : lesson.title_en;
  const bodyOf = (lesson: Lesson) =>
    lang === "ar" && lesson.description_ar ? lesson.description_ar : lesson.description_en;

  const levelLabel = (level: string) =>
    level === "university" ? t("university") : level === "school" ? t("school") : level;

  return (
    <View style={[styles.root, { backgroundColor: colors.surface }]} testID="community-screen">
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
          <View style={[styles.headerLeft, row(isRTL)]}>
            <Pressable
              testID="community-back"
              onPress={() => router.back()}
              style={({ pressed }) => [styles.roundButton, pressed && { opacity: 0.85 }]}
              accessibilityRole="button"
              accessibilityLabel={t("back_to_home")}
            >
              <Ionicons name={isRTL ? "arrow-forward" : "arrow-back"} size={19} color={colors.onSurface} />
            </Pressable>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.eyebrow, txtAlign(isRTL)]}>{t("peers_eyebrow")}</Text>
              <Text style={[styles.title, txtAlign(isRTL)]}>{t("community")}</Text>
            </View>
          </View>

          <Pressable
            testID="community-groups"
            onPress={() => router.push("/study-groups")}
            style={({ pressed }) => [styles.groupsButton, pressed && { opacity: 0.85 }]}
            accessibilityRole="button"
          >
            <Text style={styles.groupsButtonText}>{t("groups_label")}</Text>
          </Pressable>
        </View>

        {/* Subject chips */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.xs }}>
          <Pressable
            testID="community-chip-all"
            onPress={() => setSubject("all")}
            style={[styles.chip, subject === "all" ? { backgroundColor: colors.focalButton } : { backgroundColor: colors.card }]}
            accessibilityRole="button"
            accessibilityState={{ selected: subject === "all" }}
          >
            <Text style={[styles.chipText, { color: subject === "all" ? colors.onFocalButton : colors.onSurface }]}>
              {t("all_posts")}
            </Text>
          </Pressable>
          {subjects.map((key) => {
            const on = subject === key;
            return (
              <Pressable
                key={key}
                testID={`community-chip-${key}`}
                onPress={() => setSubject(key)}
                style={[styles.chip, on ? { backgroundColor: colors.focalButton } : { backgroundColor: colors.card }]}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
              >
                <Text style={[styles.chipText, { color: on ? colors.onFocalButton : colors.onSurface }]}>{key}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Feed */}
        <View style={{ gap: spacing.sm }} testID="community-feed">
          {shown.map((lesson) => (
            <Pressable
              key={lesson.lesson_id}
              testID={`community-post-${lesson.lesson_id}`}
              onPress={() => router.push(`/lesson/${lesson.lesson_id}`)}
              style={({ pressed }) => [styles.card, pressed && { opacity: 0.9 }]}
              accessibilityRole="button"
            >
              <View style={[styles.cardTop, row(isRTL)]}>
                <View style={[styles.author, row(isRTL)]}>
                  <View style={styles.avatar} />
                  <View style={{ minWidth: 0 }}>
                    <Text style={[styles.authorName, txtAlign(isRTL)]} numberOfLines={1}>
                      {lesson.subject}
                    </Text>
                    <Text style={[styles.authorMeta, txtAlign(isRTL)]} numberOfLines={1}>
                      {levelLabel(lesson.level)} · {lesson.type} · {lesson.duration_min} {t("min")}
                    </Text>
                  </View>
                </View>
                <View style={styles.tag}>
                  <Text style={styles.tagText}>{lesson.completed ? t("completed_word") : lesson.subject}</Text>
                </View>
              </View>

              <Text style={[styles.cardTitle, txtAlign(isRTL)]} numberOfLines={2}>
                {titleOf(lesson)}
              </Text>
              <Text style={[styles.cardBody, txtAlign(isRTL)]} numberOfLines={3}>
                {bodyOf(lesson)}
              </Text>

              <View style={[styles.cardFoot, row(isRTL)]}>
                <View style={[styles.footItem, row(isRTL)]}>
                  <Ionicons name="heart-outline" size={14} color={colors.muted} />
                  <Text style={styles.footText}>0 {t("likes_word")}</Text>
                </View>
                <View style={[styles.footItem, row(isRTL)]}>
                  <Ionicons name="chatbubble-outline" size={14} color={colors.muted} />
                  <Text style={styles.footText}>0</Text>
                </View>
              </View>
            </Pressable>
          ))}

          {shown.length === 0 ? (
            <View style={styles.emptyCard}>
              <Ionicons name="people-outline" size={22} color={colors.muted} />
              <Text style={styles.emptyText}>{lessons.isLoading ? t("loading") : t("no_posts")}</Text>
              <Text style={styles.emptyHint}>{t("first_post_hint")}</Text>
            </View>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  root: { flex: 1 },

  header: { alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  headerLeft: { alignItems: "center", gap: spacing.md, flex: 1, minWidth: 0 },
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
  groupsButton: {
    backgroundColor: colors.card,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
    shadowColor: colors.shadow,
    shadowOpacity: 0.06,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  groupsButtonText: { fontSize: 11, fontWeight: "700", color: colors.onSurface },

  chip: { paddingHorizontal: spacing.md, paddingVertical: 6, borderRadius: radius.pill },
  chipText: { fontSize: 11, fontWeight: "700" },

  card: {
    backgroundColor: colors.card,
    borderRadius: radius.xxl,
    padding: spacing.lg,
    gap: spacing.sm,
    shadowColor: colors.shadow,
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  cardTop: { alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  author: { alignItems: "center", gap: spacing.sm, flex: 1, minWidth: 0 },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surfaceTertiary,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    flexShrink: 0,
  },
  authorName: { fontSize: 13, fontWeight: "700", color: colors.onSurface },
  authorMeta: { fontSize: 11, color: colors.muted },
  tag: {
    backgroundColor: colors.brandTertiary,
    borderRadius: radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
    flexShrink: 0,
  },
  tagText: { fontSize: 11, fontWeight: "700", color: colors.onBrandTertiary },
  cardTitle: { fontSize: 15, fontWeight: "700", color: colors.onSurface, lineHeight: 21 },
  cardBody: { fontSize: 12, color: colors.muted, lineHeight: 18 },
  cardFoot: { alignItems: "center", gap: spacing.lg, paddingTop: spacing.xs },
  footItem: { alignItems: "center", gap: 4 },
  footText: { fontSize: 11, color: colors.muted },

  emptyCard: {
    backgroundColor: colors.card,
    borderRadius: radius.xxl,
    padding: spacing.lg,
    alignItems: "center",
    gap: spacing.sm,
  },
  emptyText: { fontSize: 12, fontWeight: "700", color: colors.onSurface, textAlign: "center" },
  emptyHint: { fontSize: 11, color: colors.muted, textAlign: "center", lineHeight: 16 },
} as const));
