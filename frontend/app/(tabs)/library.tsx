// Lesson library: search, Library/Saved tabs, one featured lesson, level and
// type filters, then the rest of the lessons as cards.
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Image, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { useAuth } from "@/src/auth";
import { Avatar } from "@/src/components/Avatar";
import { EmptyState, ErrorState, SkeletonCard } from "@/src/components/ui";
import { row, txtAlign, useI18n } from "@/src/i18n";
import { usesNativeTabs } from "@/src/navigation";
import { makeStyles, radius, spacing, useTheme } from "@/src/theme";
import { storage } from "@/src/utils/storage";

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
  pages: number;
  slides: number;
};

const LEVELS = ["", "school", "university"] as const;
const TYPES = ["", "book", "video", "presentation"] as const;

export default function LibraryScreen() {
  const { t, lang, isRTL, setLang } = useI18n();
  const { colors } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const bottomChrome = usesNativeTabs ? insets.bottom : 0;
  const params = useLocalSearchParams<{ subject?: string; tab?: string }>();

  const [q, setQ] = useState("");
  const [level, setLevel] = useState<"" | "school" | "university">("");
  const [type, setType] = useState<"" | "book" | "video" | "presentation">("");
  const [subject, setSubject] = useState("");
  const [tab, setTab] = useState<"library" | "saved">("library");
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const { user } = useAuth();
  const savedKey = `saved_lessons_${user?.user_id ?? "guest"}`;

  // Saved lessons live on the device, one list per account.
  useEffect(() => {
    storage.getItem<string>(savedKey, "").then((raw) => {
      if (!raw) return;
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setSavedIds(parsed.filter((x) => typeof x === "string"));
      } catch {
        // bad data on the device: start empty
      }
    });
  }, [savedKey]);

  const toggleSave = (id: string) => {
    const next = savedIds.includes(id) ? savedIds.filter((x) => x !== id) : [...savedIds, id];
    setSavedIds(next);
    storage.setItem(savedKey, JSON.stringify(next));
  };

  useEffect(() => {
    setSubject(typeof params.subject === "string" ? params.subject : "");
  }, [params.subject]);

  useEffect(() => {
    if (params.tab === "saved") setTab("saved");
  }, [params.tab]);

  const query = useQuery<{ lessons: LessonSummary[] }>({
    queryKey: ["lessons", q, level, type, subject],
    queryFn: () =>
      api(
        `/lessons?q=${encodeURIComponent(q)}&level=${level}&type=${type}&subject=${encodeURIComponent(subject)}`,
      ),
  });

  const lessons = query.data?.lessons ?? [];
  const featured = lessons[0] ?? null;
  const rest = lessons.slice(1);

  const savedQuery = useQuery<{ lessons: LessonSummary[] }>({
    queryKey: ["lessons", "saved-pool"],
    queryFn: () => api("/lessons?q=&level=&type=&subject="),
    enabled: tab === "saved",
  });
  const savedLessons = (savedQuery.data?.lessons ?? []).filter((l) => savedIds.includes(l.lesson_id));

  const title = (l: LessonSummary) => (lang === "ar" && l.title_ar ? l.title_ar : l.title_en);
  const desc = (l: LessonSummary) => (lang === "ar" && l.description_ar ? l.description_ar : l.description_en);
  const typeMeta = (l: LessonSummary) => {
    if (l.type === "video") return t("videos");
    if (l.type === "presentation") return `${t("presentations")} • ${l.slides} ${t("slides_label")}`;
    return `${t("books")} • ${l.pages} ${t("pages_label")}`;
  };
  const typeIcon = (type: string) =>
    type === "video" ? "play-circle" : type === "presentation" ? "albums" : "book";

  const reset = () => {
    setQ("");
    setLevel("");
    setType("");
    setSubject("");
  };

  const filterChip = (
    key: string,
    label: string,
    on: boolean,
    onPress: () => void,
    testID: string,
    icon?: string,
  ) => (
    <Pressable
      key={key}
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      style={({ pressed }) => [styles.filterChip, on && styles.filterChipOn, pressed && { opacity: 0.85 }]}
    >
      {icon ? <Ionicons name={icon as any} size={13} color={on ? colors.onFocalButton : colors.muted} /> : null}
      <Text style={[styles.filterChipText, on && { color: colors.onFocalButton }]}>{label}</Text>
    </Pressable>
  );

  const lessonMeta = (l: LessonSummary) => [`${l.subject}`, t(l.level as "school" | "university")];

  return (
    <View style={[styles.root, { backgroundColor: colors.surface }]} testID="library-screen">
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + spacing.lg,
          paddingBottom: bottomChrome + spacing.xl,
          paddingHorizontal: spacing.lg + spacing.xs,
          gap: spacing.lg,
        }}
      >
        {/* Header */}
        <View style={[styles.headerRow, row(isRTL)]}>
          <View style={[styles.identity, row(isRTL)]}>
            <Avatar style={styles.avatar} label={t("role_student")} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.role, txtAlign(isRTL)]}>{t("role_student")}</Text>
              <Text style={[styles.headline, txtAlign(isRTL)]} numberOfLines={1}>
                {t("library_title")}
              </Text>
              <Text style={[styles.greeting, txtAlign(isRTL)]} numberOfLines={1}>
                {tab === "library" ? t("library_sub") : t("saved_sub")}
              </Text>
            </View>
          </View>

          <View style={[styles.headerActions, row(isRTL)]}>
            <Pressable
              testID="library-lang-toggle"
              onPress={() => setLang(lang === "en" ? "ar" : "en")}
              style={({ pressed }) => [styles.langChip, pressed && { opacity: 0.85 }]}
              accessibilityRole="button"
            >
              <Text style={styles.langChipText}>{lang === "en" ? "عربي" : "EN"}</Text>
            </Pressable>
            <Pressable
              testID="library-search-button"
              onPress={() => router.push("/search")}
              style={({ pressed }) => [styles.iconButton, pressed && { opacity: 0.85 }]}
              accessibilityRole="button"
              accessibilityLabel={t("sr_title")}
            >
              <Ionicons name="search" size={20} color={colors.onSurface} />
            </Pressable>
            <Pressable
              testID="library-notifications-button"
              onPress={() => router.push("/notifications")}
              style={({ pressed }) => [styles.iconButton, pressed && { opacity: 0.85 }]}
              accessibilityRole="button"
              accessibilityLabel={t("notifications")}
            >
              <Ionicons name="notifications" size={20} color={colors.onSurface} />
            </Pressable>
          </View>
        </View>

        {/* Search (Library tab only) */}
        <View style={[styles.searchBox, row(isRTL), tab === "saved" && styles.hidden]}>
          <Ionicons name="search" size={18} color={colors.muted} />
          <TextInput
            testID="library-search-input"
            value={q}
            onChangeText={setQ}
            placeholder={t("search_placeholder")}
            placeholderTextColor={colors.muted}
            style={[styles.searchInput, txtAlign(isRTL)]}
          />
        </View>

        {/* Library / Saved */}
        <View style={[styles.segment, row(isRTL)]}>
          {(["library", "saved"] as const).map((key) => {
            const on = tab === key;
            return (
              <Pressable
                key={key}
                testID={`library-tab-${key}`}
                onPress={() => setTab(key)}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                style={[styles.segmentItem, on && styles.segmentItemOn]}
              >
                <Text style={[styles.segmentText, on && { color: colors.onSurface, fontWeight: "700" }]}>
                  {key === "library" ? t("library_title") : t("saved")}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {tab === "saved" ? (
          savedIds.length === 0 ? (
            <View style={styles.emptyCard} testID="library-saved-empty">
              <View style={styles.emptyIcon}>
                <Ionicons name="bookmark-outline" size={20} color={colors.muted} />
              </View>
              <Text style={styles.emptyTitle}>{t("no_saved")}</Text>
              <Text style={styles.emptyBody}>{t("no_saved_sub")}</Text>
              <Pressable
                testID="library-saved-browse"
                onPress={() => setTab("library")}
                style={({ pressed }) => [styles.browseButton, row(isRTL), pressed && { opacity: 0.9 }]}
                accessibilityRole="button"
              >
                <Text style={styles.browseButtonText}>{t("browse_library")}</Text>
              </Pressable>
            </View>
          ) : (
            <View style={{ gap: spacing.md }}>
              <View style={[styles.sectionRow, row(isRTL)]}>
                <View style={[styles.sectionIconRow, row(isRTL)]}>
                  <Ionicons name="bookmark" size={16} color={colors.brandPrimary} />
                  <Text style={[styles.sectionTitle, txtAlign(isRTL)]}>{t("bookmarked_lessons")}</Text>
                </View>
                <Text style={styles.countLabel}>
                  {savedLessons.length} {t("saved_word")}
                </Text>
              </View>

              {savedLessons.map((l) => (
                <Pressable
                  key={l.lesson_id}
                  testID={`library-saved-${l.lesson_id}`}
                  onPress={() => router.push(`/lesson/${l.lesson_id}`)}
                  style={({ pressed }) => [styles.featureCard, pressed && { opacity: 0.9 }]}
                >
                  <Image source={{ uri: l.thumbnail_url }} style={styles.featureImage} resizeMode="cover" />

                  <View style={[styles.badgeRow, row(isRTL)]}>
                    <View style={styles.metaBadge}>
                      <Text style={styles.metaBadgeText}>{typeMeta(l)}</Text>
                    </View>
                    <Pressable
                      testID={`library-unsave-${l.lesson_id}`}
                      onPress={() => toggleSave(l.lesson_id)}
                      style={({ pressed }) => [styles.savedChip, row(isRTL), pressed && { opacity: 0.8 }]}
                      accessibilityRole="button"
                      accessibilityLabel={`${t("unsave_lesson")}: ${title(l)}`}
                    >
                      <Ionicons name="bookmark" size={12} color={colors.brandPrimary} />
                      <Text style={styles.savedChipText}>{t("saved")}</Text>
                    </Pressable>
                  </View>

                  <Text style={[styles.featureTitle, txtAlign(isRTL)]} numberOfLines={3}>
                    {title(l)}
                  </Text>
                  <Text style={[styles.featureDesc, txtAlign(isRTL)]} numberOfLines={3}>
                    {desc(l)}
                  </Text>

                  <View style={[styles.featureFooter, row(isRTL)]}>
                    <Text style={[styles.featureMetaText, txtAlign(isRTL)]} numberOfLines={1}>
                      {lessonMeta(l).filter(Boolean).join(" • ")}
                    </Text>
                    <View style={[styles.roundButton, styles.roundButtonInk]}>
                      <Ionicons
                        name={isRTL ? "chevron-back" : "chevron-forward"}
                        size={16}
                        color={colors.onFocalButton}
                      />
                    </View>
                  </View>
                </Pressable>
              ))}
            </View>
          )
        ) : query.isLoading ? (
          <View style={{ gap: spacing.md }}>
            <SkeletonCard height={220} />
            <SkeletonCard height={220} />
          </View>
        ) : query.isError ? (
          <ErrorState message={t("error_generic")} onRetry={() => query.refetch()} testID="library-error" />
        ) : lessons.length === 0 ? (
          <EmptyState
            icon="search"
            title={t("empty_library")}
            message={t("ready_to_learn_sub")}
            actionLabel={t("reset_filters")}
            onAction={reset}
            testID="library-empty"
          />
        ) : (
          <>
            {/* Featured lesson */}
            {featured ? (
              <View style={{ gap: spacing.sm }}>
                <View style={[styles.sectionRow, row(isRTL)]}>
                  <View style={[styles.sectionIconRow, row(isRTL)]}>
                    <Ionicons name="sunny" size={16} color={colors.brandPrimary} />
                    <Text style={[styles.sectionTitle, txtAlign(isRTL)]}>{t("featured_lesson")}</Text>
                  </View>
                  <View style={[row(isRTL), { gap: spacing.md }]}>
                    <Pressable
                      testID="library-notes-link"
                      onPress={() => router.push("/notes")}
                      style={({ pressed }) => [styles.linkRow, row(isRTL), pressed && { opacity: 0.7 }]}
                      accessibilityRole="button"
                    >
                      <Text style={styles.linkText}>{t("notes")}</Text>
                      <Ionicons name={isRTL ? "chevron-back" : "chevron-forward"} size={13} color={colors.muted} />
                    </Pressable>
                    <Pressable
                      testID="library-course-link"
                      onPress={() => router.push(`/course?subject=${encodeURIComponent(featured.subject)}`)}
                      style={({ pressed }) => [styles.linkRow, row(isRTL), pressed && { opacity: 0.7 }]}
                      accessibilityRole="button"
                    >
                      <Text style={styles.linkText}>{t("course")}</Text>
                      <Ionicons name={isRTL ? "chevron-back" : "chevron-forward"} size={13} color={colors.muted} />
                    </Pressable>
                    <Pressable
                      testID="library-view-all"
                      onPress={() => router.push("/all-lessons")}
                      style={({ pressed }) => [styles.linkRow, row(isRTL), pressed && { opacity: 0.7 }]}
                      accessibilityRole="button"
                    >
                      <Text style={styles.linkText}>{t("view_all")}</Text>
                      <Ionicons name={isRTL ? "chevron-back" : "chevron-forward"} size={13} color={colors.muted} />
                    </Pressable>
                  </View>
                </View>

                <Pressable
                  testID={`library-lesson-${featured.lesson_id}`}
                  onPress={() => router.push(`/lesson/${featured.lesson_id}`)}
                  style={({ pressed }) => [styles.featureCard, pressed && { opacity: 0.9 }]}
                >
                  <View>
                    <Image source={{ uri: featured.thumbnail_url }} style={styles.featureImage} resizeMode="cover" />
                    <Pressable
                      testID={`library-save-${featured.lesson_id}`}
                      onPress={() => toggleSave(featured.lesson_id)}
                      style={({ pressed }) => [styles.saveButton, pressed && { opacity: 0.8 }]}
                      accessibilityRole="button"
                      accessibilityLabel={`${savedIds.includes(featured.lesson_id) ? t("unsave_lesson") : t("save_lesson")}: ${title(featured)}`}
                    >
                      <Ionicons
                        name={savedIds.includes(featured.lesson_id) ? "bookmark" : "bookmark-outline"}
                        size={16}
                        color={colors.brandPrimary}
                      />
                    </Pressable>
                  </View>

                  <View style={[styles.badgeRow, row(isRTL)]}>
                    <View style={styles.metaBadge}>
                      <Text style={styles.metaBadgeText}>{typeMeta(featured)}</Text>
                    </View>
                    <View style={styles.levelBadge}>
                      <Text style={styles.levelBadgeText}>{t(featured.level as "school" | "university")}</Text>
                    </View>
                  </View>

                  <Text style={[styles.featureTitle, txtAlign(isRTL)]} numberOfLines={3}>
                    {title(featured)}
                  </Text>
                  <Text style={[styles.featureDesc, txtAlign(isRTL)]} numberOfLines={3}>
                    {desc(featured)}
                  </Text>

                  <View style={[styles.featureFooter, row(isRTL)]}>
                    <Text style={[styles.featureMetaText, txtAlign(isRTL)]} numberOfLines={1}>
                      {lessonMeta(featured).filter(Boolean).join(" • ")}
                    </Text>
                    <View style={styles.roundButton}>
                      <Ionicons name={isRTL ? "chevron-back" : "chevron-forward"} size={16} color={colors.onSurface} />
                    </View>
                  </View>
                </Pressable>
              </View>
            ) : null}

            {/* Filters */}
            <View style={{ gap: spacing.xs }}>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: spacing.xs, paddingHorizontal: 1 }}
                style={{ flexGrow: 0 }}
              >
                {LEVELS.map((lv) =>
                  filterChip(
                    `lv-${lv || "all"}`,
                    lv === "" ? t("all_levels") : t(lv),
                    level === lv,
                    () => setLevel(lv as any),
                    `library-level-${lv || "all"}`,
                  ),
                )}
              </ScrollView>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: spacing.xs, paddingHorizontal: 1 }}
                style={{ flexGrow: 0 }}
              >
                {TYPES.map((tp) =>
                  filterChip(
                    `tp-${tp || "all"}`,
                    tp === "" ? t("all_types") : t(tp === "book" ? "books" : tp === "video" ? "videos" : "presentations"),
                    type === tp,
                    () => setType(tp as any),
                    `library-type-${tp || "all"}`,
                    tp ? typeIcon(tp) : undefined,
                  ),
                )}
              </ScrollView>
            </View>

            {/* More lessons */}
            <View style={{ gap: spacing.sm }}>
              <View style={[styles.sectionRow, row(isRTL)]}>
                <View style={[styles.sectionIconRow, row(isRTL)]}>
                  <Ionicons name="library" size={16} color={colors.onSurface} />
                  <Text style={[styles.sectionTitle, txtAlign(isRTL)]}>{t("more_lessons")}</Text>
                </View>
                <Text style={styles.countLabel}>
                  {rest.length} {t("lessons_word")}
                </Text>
              </View>

              {rest.map((l) => (
                <Pressable
                  key={l.lesson_id}
                  testID={`library-lesson-${l.lesson_id}`}
                  onPress={() => router.push(`/lesson/${l.lesson_id}`)}
                  style={({ pressed }) => [styles.featureCard, pressed && { opacity: 0.9 }]}
                >
                  <View>
                    <Image source={{ uri: l.thumbnail_url }} style={styles.featureImage} resizeMode="cover" />
                    <Pressable
                      testID={`library-save-${l.lesson_id}`}
                      onPress={() => toggleSave(l.lesson_id)}
                      style={({ pressed }) => [styles.saveButton, pressed && { opacity: 0.8 }]}
                      accessibilityRole="button"
                      accessibilityLabel={`${savedIds.includes(l.lesson_id) ? t("unsave_lesson") : t("save_lesson")}: ${title(l)}`}
                    >
                      <Ionicons
                        name={savedIds.includes(l.lesson_id) ? "bookmark" : "bookmark-outline"}
                        size={16}
                        color={colors.brandPrimary}
                      />
                    </Pressable>
                  </View>

                  <View style={[styles.badgeRow, row(isRTL)]}>
                    <View style={styles.metaBadge}>
                      <Text style={styles.metaBadgeText}>{typeMeta(l)}</Text>
                    </View>
                    <Text style={styles.levelText} numberOfLines={1}>
                      {t(l.level as "school" | "university")}
                    </Text>
                  </View>

                  <Text style={[styles.featureTitle, txtAlign(isRTL)]} numberOfLines={3}>
                    {title(l)}
                  </Text>
                  <Text style={[styles.featureDesc, txtAlign(isRTL)]} numberOfLines={3}>
                    {desc(l)}
                  </Text>

                  <View style={[styles.featureFooter, row(isRTL)]}>
                    <Text style={[styles.featureMetaText, txtAlign(isRTL)]} numberOfLines={1}>
                      {l.subject}
                    </Text>
                    <View style={styles.roundButton}>
                      <Ionicons name={isRTL ? "chevron-back" : "chevron-forward"} size={16} color={colors.onSurface} />
                    </View>
                  </View>
                </Pressable>
              ))}
            </View>
          </>
        )}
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

  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    height: 46,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    backgroundColor: colors.card,
    shadowColor: colors.shadow,
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  },
  hidden: { display: "none" },
  searchInput: { flex: 1, minWidth: 0, color: colors.onSurface, fontSize: 14, outlineStyle: "none" } as any,

  segment: { backgroundColor: colors.surfaceTertiary, borderRadius: radius.pill, padding: spacing.xs, gap: spacing.xs },
  segmentItem: { flex: 1, height: 38, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  segmentItemOn: {
    backgroundColor: colors.card,
    shadowColor: colors.shadow,
    shadowOpacity: 0.08,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  segmentText: { fontSize: 12, fontWeight: "600", color: colors.muted },

  sectionRow: { alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  sectionIconRow: { alignItems: "center", gap: spacing.xs, flexShrink: 1 },
  sectionTitle: { fontSize: 16, fontWeight: "700", color: colors.onSurface },
  linkRow: { alignItems: "center", gap: 2 },
  linkText: { fontSize: 12, fontWeight: "700", color: colors.muted },
  countLabel: { fontSize: 11, fontWeight: "700", color: colors.muted },

  featureCard: {
    backgroundColor: colors.card,
    borderRadius: radius.xxl,
    padding: spacing.lg,
    gap: spacing.md,
    shadowColor: colors.shadow,
    shadowOpacity: 0.07,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 12 },
    elevation: 3,
  },
  featureImage: { width: "100%", height: 144, borderRadius: radius.sm },
  badgeRow: { alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  metaBadge: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  metaBadgeText: { fontSize: 11, fontWeight: "700", color: colors.onSurfaceSecondary },
  levelBadge: {
    backgroundColor: colors.brandPrimary,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    flexShrink: 1,
  },
  levelBadgeText: { fontSize: 11, fontWeight: "700", color: colors.onBrandPrimary },
  levelText: { fontSize: 11, fontWeight: "700", color: colors.brandPrimary, flexShrink: 1 },
  featureTitle: { fontSize: 22, fontWeight: "700", color: colors.onSurface, lineHeight: 28 },
  featureDesc: { fontSize: 14, color: colors.muted, lineHeight: 20 },
  featureFooter: { alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  featureMetaText: { flexShrink: 1, fontSize: 12, fontWeight: "700", color: colors.onSurface },
  roundButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
  },

  saveButton: {
    position: "absolute",
    top: spacing.sm,
    end: spacing.sm,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.card,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: colors.shadow,
    shadowOpacity: 0.14,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  savedChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceSecondary,
  },
  savedChipText: { fontSize: 11, fontWeight: "700", color: colors.brandPrimary },
  roundButtonInk: { backgroundColor: colors.focalButton },

  emptyCard: {
    backgroundColor: colors.card,
    borderRadius: radius.xxl,
    padding: spacing.xl,
    alignItems: "center",
    gap: spacing.md,
    shadowColor: colors.shadow,
    shadowOpacity: 0.07,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 12 },
    elevation: 3,
  },
  emptyIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyTitle: { fontSize: 20, fontWeight: "700", color: colors.onSurface, textAlign: "center" },
  emptyBody: { fontSize: 14, color: colors.muted, textAlign: "center", lineHeight: 20 },
  browseButton: {
    height: 42,
    paddingHorizontal: spacing.xl,
    borderRadius: radius.pill,
    backgroundColor: colors.focalButton,
    alignItems: "center",
    justifyContent: "center",
  },
  browseButtonText: { fontSize: 14, fontWeight: "700", color: colors.onFocalButton },

  filterChip: {
    flexShrink: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    height: 32,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.card,
  },
  filterChipOn: { backgroundColor: colors.focalButton },
  filterChipText: { fontSize: 12, fontWeight: "700", color: colors.onSurface },
} as const));
