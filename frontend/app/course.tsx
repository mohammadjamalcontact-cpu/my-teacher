// Course details for one subject: hero card with a real progress bar, then the
// lessons of that subject as modules. Tabs switch between modules, overview and
// resources.
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Image, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { useAuth } from "@/src/auth";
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
  thumbnail_url: string;
  pages: number;
  slides: number;
  completed?: boolean;
};

type Tab = "modules" | "overview" | "resources";

export default function CourseScreen() {
  const { t, lang, isRTL } = useI18n();
  const { colors } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const showToast = useToast();
  const { user } = useAuth();
  const params = useLocalSearchParams<{ subject?: string }>();
  const subject = typeof params.subject === "string" ? params.subject : "";

  const [tab, setTab] = useState<Tab>("modules");
  const queryClient = useQueryClient();

  const query = useQuery<{ lessons: Lesson[] }>({
    queryKey: ["lessons", "course", subject],
    queryFn: () => api(`/lessons?q=&level=&type=&subject=${encodeURIComponent(subject)}`),
  });

  const lessons = query.data?.lessons ?? [];

  // The bookmark saves every lesson of this subject on the server, so it also
  // appears in Library → Saved on another device.
  const savedQuery = useQuery<{ lesson_ids: string[] }>({
    queryKey: ["saved-lessons"],
    queryFn: () => api("/me/saved-lessons"),
  });
  const savedIds = savedQuery.data?.lesson_ids ?? [];
  const allSaved = lessons.length > 0 && lessons.every((l) => savedIds.includes(l.lesson_id));

  const toggleSaved = useMutation({
    mutationFn: async () => {
      await Promise.all(
        lessons.map((lesson) =>
          allSaved
            ? api(`/me/saved-lessons/${lesson.lesson_id}`, { method: "DELETE" })
            : api(`/me/saved-lessons/${lesson.lesson_id}`, { method: "PUT" }),
        ),
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["saved-lessons"] });
      showToast(allSaved ? t("course_unsaved") : t("course_saved"), "success");
    },
    onError: () => showToast(t("error_generic"), "error"),
  });

  const doneCount = lessons.filter((l) => l.completed).length;
  const percent = lessons.length ? Math.round((100 * doneCount) / lessons.length) : 0;
  const hero = lessons.find((l) => !!l.thumbnail_url) ?? lessons[0] ?? null;
  const nextLesson = lessons.find((l) => !l.completed) ?? lessons[0] ?? null;

  const title = (l: Lesson) => (lang === "ar" && l.title_ar ? l.title_ar : l.title_en);
  const moduleMeta = (l: Lesson) =>
    l.type === "video"
      ? t("videos")
      : l.type === "presentation"
        ? `${l.slides} ${t("slides_label")}`
        : `${l.pages} ${t("pages_label")}`;
  const desc = (l: Lesson) => (lang === "ar" && l.description_ar ? l.description_ar : l.description_en);

  // The first lesson that is not done yet is the one in progress.
  const inProgressId = nextLesson && !nextLesson.completed ? nextLesson.lesson_id : null;

  const tabs: { key: Tab; label: string }[] = [
    { key: "modules", label: t("modules_tab") },
    { key: "overview", label: t("overview_tab") },
    { key: "resources", label: t("resources_tab") },
  ];

  return (
    <View style={[styles.root, { backgroundColor: colors.surface }]} testID="course-screen">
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
              testID="course-back"
              onPress={() => router.back()}
              style={({ pressed }) => [styles.roundButton, pressed && { opacity: 0.85 }]}
              accessibilityRole="button"
              accessibilityLabel={t("back_to_library")}
            >
              <Ionicons name={isRTL ? "arrow-forward" : "arrow-back"} size={19} color={colors.onSurface} />
            </Pressable>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.eyebrow, txtAlign(isRTL)]}>
                {t(user?.level ?? "school")} · {subject || t("course")}
              </Text>
              <Text style={[styles.title, txtAlign(isRTL)]}>{t("course_details")}</Text>
            </View>
          </View>

          <Pressable
            testID="course-bookmark"
            onPress={() => toggleSaved.mutate()}
            disabled={lessons.length === 0 || toggleSaved.isPending}
            style={({ pressed }) => [styles.roundButton, pressed && { opacity: 0.85 }]}
            accessibilityRole="button"
            accessibilityState={{ selected: allSaved }}
            accessibilityLabel={allSaved ? t("unsave_lesson") : t("save_lesson")}
          >
            <Ionicons
              name={allSaved ? "bookmark" : "bookmark-outline"}
              size={18}
              color={allSaved ? colors.brandPrimary : colors.onSurface}
            />
          </Pressable>
        </View>

        {/* Hero */}
        <View style={styles.heroCard}>
          {hero?.thumbnail_url ? (
            <Image source={{ uri: hero.thumbnail_url }} style={styles.heroImage} resizeMode="cover" />
          ) : (
            <View style={[styles.heroImage, styles.heroImageEmpty]}>
              <Ionicons name="book-outline" size={28} color={colors.muted} />
            </View>
          )}

          <View style={{ gap: spacing.xs }}>
            <View style={[styles.heroMetaRow, row(isRTL)]}>
              <View style={styles.subjectPill}>
                <Text style={styles.subjectPillText}>{subject || t("course")}</Text>
              </View>
              <Text style={styles.heroMeta}>
                {lessons.length} {lessons.length === 1 ? t("module_word") : t("modules_word")}
              </Text>
            </View>
            <Text style={[styles.heroTitle, txtAlign(isRTL)]}>{subject || t("course_details")}</Text>
            <Text style={[styles.heroDesc, txtAlign(isRTL)]} numberOfLines={3}>
              {hero ? desc(hero) : ""}
            </Text>
          </View>

          {/* Progress */}
          <View style={{ gap: spacing.xs }}>
            <View style={[styles.progressRow, row(isRTL)]}>
              <Text style={styles.progressLabel}>{t("course_progress")}</Text>
              <Text style={styles.progressValue}>{percent}%</Text>
            </View>
            <View style={styles.progressTrack}>
              <View style={[styles.progressFill, { width: `${percent}%` }]} />
            </View>
          </View>

          {/* Actions */}
          <View style={[styles.actionsRow, row(isRTL)]}>
            <Pressable
              testID="course-continue"
              onPress={() => nextLesson && router.push(`/lesson/${nextLesson.lesson_id}`)}
              style={({ pressed }) => [styles.primaryAction, row(isRTL), pressed && { opacity: 0.9 }]}
              accessibilityRole="button"
            >
              <Ionicons name="play" size={13} color={colors.onFocalButton} />
              <Text style={styles.primaryActionText}>{t("continue_label")}</Text>
            </Pressable>
            <Pressable
              testID="course-ask-tutor"
              onPress={() => router.push("/tutor")}
              style={({ pressed }) => [styles.secondaryAction, row(isRTL), pressed && { opacity: 0.9 }]}
              accessibilityRole="button"
            >
              <Ionicons name="sparkles" size={13} color={colors.brandPrimary} />
              <Text style={styles.secondaryActionText}>{t("ask_tutor")}</Text>
            </Pressable>
          </View>
        </View>

        {/* Tabs */}
        <View style={[styles.segment, row(isRTL)]}>
          {tabs.map((item) => {
            const on = tab === item.key;
            return (
              <Pressable
                key={item.key}
                testID={`course-tab-${item.key}`}
                onPress={() => setTab(item.key)}
                style={[styles.segmentItem, on && styles.segmentItemOn]}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
              >
                <Text style={[styles.segmentText, { color: on ? colors.onSurface : colors.muted }]}>{item.label}</Text>
              </Pressable>
            );
          })}
        </View>

        {query.isLoading ? <Text style={styles.muted}>{t("loading")}</Text> : null}

        {/* Modules */}
        {tab === "modules" ? (
          <View style={{ gap: spacing.xs }}>
            {lessons.map((lesson, index) => {
              const done = !!lesson.completed;
              const active = lesson.lesson_id === inProgressId;
              return (
                <Pressable
                  key={lesson.lesson_id}
                  testID={`course-module-${lesson.lesson_id}`}
                  onPress={() => router.push(`/lesson/${lesson.lesson_id}`)}
                  style={({ pressed }) => [
                    styles.moduleCard,
                    active && { shadowOpacity: 0.09 },
                    pressed && { opacity: 0.85 },
                  ]}
                  accessibilityRole="button"
                >
                  <View style={[styles.moduleLeft, row(isRTL)]}>
                    <View
                      style={[
                        styles.moduleIcon,
                        { backgroundColor: done || active ? colors.brandPrimary : colors.surfaceTertiary },
                      ]}
                    >
                      <Ionicons
                        name={done ? "checkmark-circle" : active ? "play-circle" : "ellipse-outline"}
                        size={18}
                        color={done || active ? colors.onBrandPrimary : colors.muted}
                      />
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={[styles.moduleTitle, txtAlign(isRTL)]} numberOfLines={2}>
                        {index + 1}. {title(lesson)}
                      </Text>
                      <Text
                        style={[
                          styles.moduleSub,
                          txtAlign(isRTL),
                          active && { color: colors.brandPrimary },
                        ]}
                      >
                        {done ? t("completed_word") : active ? t("in_progress") : t("up_next")} · {moduleMeta(lesson)}
                      </Text>
                    </View>
                  </View>
                  <Ionicons name={isRTL ? "chevron-back" : "chevron-forward"} size={16} color={colors.muted} />
                </Pressable>
              );
            })}

            {!query.isLoading && lessons.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.muted}>{t("no_results")}</Text>
              </View>
            ) : null}
          </View>
        ) : null}

        {/* Overview */}
        {tab === "overview" ? (
          <View style={{ gap: spacing.md }}>
            <View style={styles.card}>
              <Text style={[styles.cardTitle, txtAlign(isRTL)]}>{t("what_you_learn")}</Text>
              <Text style={[styles.cardBody, txtAlign(isRTL)]}>
                {hero ? desc(hero) : ""} {doneCount}/{lessons.length} {t("completed_word")}
              </Text>
            </View>

            <Pressable
              testID="course-glossary"
              onPress={() => router.push(`/glossary?subject=${encodeURIComponent(subject)}`)}
              style={({ pressed }) => [styles.rowCard, row(isRTL), pressed && { opacity: 0.85 }]}
              accessibilityRole="button"
            >
              <View style={[styles.rowLeft, row(isRTL)]}>
                <View style={styles.rowIcon}>
                  <Ionicons name="book-outline" size={17} color={colors.brandPrimary} />
                </View>
                <Text style={styles.rowTitle}>{t("linked_glossary")}</Text>
              </View>
              <Ionicons name={isRTL ? "chevron-back" : "chevron-forward"} size={16} color={colors.muted} />
            </Pressable>
          </View>
        ) : null}

        {/* Resources */}
        {tab === "resources" ? (
          <View style={styles.emptyCard}>
            <Text style={[styles.muted, { textAlign: "center" }]}>{t("no_resources")}</Text>
          </View>
        ) : null}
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
  title: { fontSize: 24, fontWeight: "600", color: colors.onSurface, lineHeight: 30 },

  heroCard: {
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
  heroImage: { width: "100%", height: 140, borderRadius: radius.md },
  heroImageEmpty: { backgroundColor: colors.surfaceTertiary, alignItems: "center", justifyContent: "center" },
  heroMetaRow: { alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  subjectPill: { backgroundColor: colors.brandTertiary, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2 },
  subjectPillText: { fontSize: 11, fontWeight: "700", color: colors.onBrandTertiary },
  heroMeta: { fontSize: 11, color: colors.muted },
  heroTitle: { fontSize: 22, fontWeight: "500", color: colors.onSurface, lineHeight: 28 },
  heroDesc: { fontSize: 12, color: colors.muted, lineHeight: 18 },

  progressRow: { alignItems: "center", justifyContent: "space-between" },
  progressLabel: { fontSize: 11, fontWeight: "700", color: colors.muted },
  progressValue: { fontSize: 13, fontWeight: "700", color: colors.brandPrimary },
  progressTrack: { height: 8, borderRadius: 4, backgroundColor: colors.surfaceSecondary, overflow: "hidden" },
  progressFill: { height: "100%", borderRadius: 4, backgroundColor: colors.brandPrimary },

  actionsRow: { gap: spacing.sm },
  primaryAction: {
    flex: 1,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.focalButton,
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
  },
  primaryActionText: { fontSize: 12, fontWeight: "700", color: colors.onFocalButton },
  secondaryAction: {
    flex: 1,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
  },
  secondaryActionText: { fontSize: 12, fontWeight: "700", color: colors.onSurface },

  segment: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.pill,
    padding: 4,
    gap: 2,
  },
  segmentItem: { flex: 1, height: 34, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  segmentItemOn: {
    backgroundColor: colors.card,
    shadowColor: colors.shadow,
    shadowOpacity: 0.1,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  segmentText: { fontSize: 11, fontWeight: "700" },

  moduleCard: {
    backgroundColor: colors.card,
    borderRadius: radius.xxl,
    padding: spacing.md,
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    flexDirection: "row",
    shadowColor: colors.shadow,
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  moduleLeft: { alignItems: "center", gap: spacing.md, flex: 1, minWidth: 0 },
  moduleIcon: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center" },
  moduleTitle: { fontSize: 13, fontWeight: "700", color: colors.onSurface },
  moduleSub: { fontSize: 11, color: colors.muted, marginTop: 1 },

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
  cardTitle: { fontSize: 15, fontWeight: "700", color: colors.onSurface },
  cardBody: { fontSize: 12, color: colors.muted, lineHeight: 18 },

  rowCard: {
    backgroundColor: colors.card,
    borderRadius: radius.xxl,
    padding: spacing.md,
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    shadowColor: colors.shadow,
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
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

  emptyCard: {
    backgroundColor: colors.card,
    borderRadius: radius.xxl,
    padding: spacing.lg,
    alignItems: "center",
    gap: spacing.sm,
  },
  muted: { fontSize: 12, color: colors.muted },
} as const));
