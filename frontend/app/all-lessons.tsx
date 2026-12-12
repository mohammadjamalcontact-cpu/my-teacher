// All lessons: the full catalogue with search and level/type filters.
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Image, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { EmptyState, ErrorState, SkeletonCard } from "@/src/components/ui";
import { row, txtAlign, useI18n } from "@/src/i18n";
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
  pages: number;
  slides: number;
};

const LEVELS = ["", "school", "university"] as const;
const TYPES = ["", "book", "video", "presentation"] as const;

export default function AllLessonsScreen() {
  const { t, lang, isRTL, setLang } = useI18n();
  const { colors } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [q, setQ] = useState("");
  const [level, setLevel] = useState<"" | "school" | "university">("");
  const [type, setType] = useState<"" | "book" | "video" | "presentation">("");

  const query = useQuery<{ lessons: LessonSummary[] }>({
    queryKey: ["lessons", "catalog", q, level, type],
    queryFn: () => api(`/lessons?q=${encodeURIComponent(q)}&level=${level}&type=${type}&subject=`),
  });

  const lessons = query.data?.lessons ?? [];

  const title = (l: LessonSummary) => (lang === "ar" && l.title_ar ? l.title_ar : l.title_en);
  const desc = (l: LessonSummary) => (lang === "ar" && l.description_ar ? l.description_ar : l.description_en);
  const typeMeta = (l: LessonSummary) => {
    if (l.type === "video") return t("videos");
    if (l.type === "presentation") return `${t("presentations")} • ${l.slides} ${t("slides_label")}`;
    return `${t("books")} • ${l.pages} ${t("pages_label")}`;
  };
  const typeIcon = (type: string) =>
    type === "video" ? "play-circle" : type === "presentation" ? "albums" : "book";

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

  return (
    <View style={[styles.root, { backgroundColor: colors.surface }]} testID="all-lessons-screen">
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + spacing.lg,
          paddingBottom: spacing.xxl + insets.bottom,
          paddingHorizontal: spacing.lg + spacing.xs,
          gap: spacing.lg,
        }}
      >
        {/* Header */}
        <View style={[styles.headerRow, row(isRTL)]}>
          <View style={[styles.identity, row(isRTL)]}>
            <Pressable
              testID="all-lessons-back"
              onPress={() => router.back()}
              style={({ pressed }) => [styles.iconButton, pressed && { opacity: 0.85 }]}
              accessibilityRole="button"
              accessibilityLabel={t("back_to_library")}
            >
              <Ionicons name={isRTL ? "arrow-forward" : "arrow-back"} size={20} color={colors.onSurface} />
            </Pressable>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.eyebrow, txtAlign(isRTL)]}>{t("back_to_library")}</Text>
              <Text style={[styles.headline, txtAlign(isRTL)]} numberOfLines={1}>
                {t("all_lessons")}
              </Text>
              <Text style={[styles.greeting, txtAlign(isRTL)]} numberOfLines={1} testID="all-lessons-count">
                {lessons.length} {t("lessons_word")} {t("available")}
              </Text>
            </View>
          </View>

          <View style={[styles.headerActions, row(isRTL)]}>
            <Pressable
              testID="all-lessons-lang-toggle"
              onPress={() => setLang(lang === "en" ? "ar" : "en")}
              style={({ pressed }) => [styles.langChip, pressed && { opacity: 0.85 }]}
              accessibilityRole="button"
            >
              <Text style={styles.langChipText}>{lang === "en" ? "عربي" : "EN"}</Text>
            </Pressable>
            <Pressable
              testID="all-lessons-notifications-button"
              onPress={() => router.push("/notifications")}
              style={({ pressed }) => [styles.iconButton, pressed && { opacity: 0.85 }]}
              accessibilityRole="button"
              accessibilityLabel={t("notifications")}
            >
              <Ionicons name="notifications" size={20} color={colors.onSurface} />
            </Pressable>
          </View>
        </View>

        {/* Search */}
        <View style={[styles.searchBox, row(isRTL)]}>
          <Ionicons name="search" size={18} color={colors.muted} />
          <TextInput
            testID="all-lessons-search-input"
            value={q}
            onChangeText={setQ}
            placeholder={t("search_placeholder")}
            placeholderTextColor={colors.muted}
            style={[styles.searchInput, txtAlign(isRTL)]}
          />
        </View>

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
                `all-lessons-level-${lv || "all"}`,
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
                `all-lessons-type-${tp || "all"}`,
                tp ? typeIcon(tp) : undefined,
              ),
            )}
          </ScrollView>
        </View>

        {/* Catalogue */}
        {query.isLoading ? (
          <View style={{ gap: spacing.md }}>
            <SkeletonCard height={200} />
            <SkeletonCard height={200} />
          </View>
        ) : query.isError ? (
          <ErrorState message={t("error_generic")} onRetry={() => query.refetch()} testID="all-lessons-error" />
        ) : lessons.length === 0 ? (
          <EmptyState
            icon="search"
            title={t("empty_library")}
            message={t("ready_to_learn_sub")}
            actionLabel={t("reset_filters")}
            onAction={() => {
              setQ("");
              setLevel("");
              setType("");
            }}
            testID="all-lessons-empty"
          />
        ) : (
          <View style={{ gap: spacing.md }}>
            {lessons.map((l) => (
              <Pressable
                key={l.lesson_id}
                testID={`all-lessons-card-${l.lesson_id}`}
                onPress={() => router.push(`/lesson/${l.lesson_id}`)}
                style={({ pressed }) => [styles.card, pressed && { opacity: 0.9 }]}
              >
                {l.thumbnail_url ? (
                  <Image source={{ uri: l.thumbnail_url }} style={styles.cardImage} resizeMode="cover" />
                ) : null}

                <View style={[styles.badgeRow, row(isRTL)]}>
                  <View style={styles.metaBadge}>
                    <Text style={styles.metaBadgeText}>{typeMeta(l)}</Text>
                  </View>
                  <Text style={styles.levelText} numberOfLines={1}>
                    {t(l.level as "school" | "university")}
                  </Text>
                </View>

                <Text style={[styles.cardTitle, txtAlign(isRTL)]} numberOfLines={3}>
                  {title(l)}
                </Text>
                <Text style={[styles.cardDesc, txtAlign(isRTL)]} numberOfLines={3}>
                  {desc(l)}
                </Text>

                <View style={[styles.cardFooter, row(isRTL)]}>
                  <Text style={[styles.cardSubject, txtAlign(isRTL)]} numberOfLines={1}>
                    {l.subject}
                  </Text>
                  <Ionicons name={isRTL ? "chevron-back" : "chevron-forward"} size={18} color={colors.muted} />
                </View>
              </Pressable>
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  root: { flex: 1 },

  headerRow: { alignItems: "center", gap: spacing.sm },
  identity: { alignItems: "center", gap: spacing.md, flex: 1, minWidth: 0 },
  eyebrow: {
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
  searchInput: { flex: 1, minWidth: 0, color: colors.onSurface, fontSize: 14, outlineStyle: "none" } as any,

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

  card: {
    backgroundColor: colors.card,
    borderRadius: radius.xxl,
    padding: spacing.lg,
    gap: spacing.sm,
    shadowColor: colors.shadow,
    shadowOpacity: 0.07,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 12 },
    elevation: 3,
  },
  cardImage: { width: "100%", height: 128, borderRadius: radius.sm },
  badgeRow: { alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  metaBadge: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  metaBadgeText: { fontSize: 11, fontWeight: "700", color: colors.onSurfaceSecondary },
  levelText: { flexShrink: 1, fontSize: 11, fontWeight: "700", color: colors.brandPrimary },
  cardTitle: { fontSize: 20, fontWeight: "700", color: colors.onSurface, lineHeight: 26 },
  cardDesc: { fontSize: 13, color: colors.muted, lineHeight: 19 },
  cardFooter: { alignItems: "center", justifyContent: "space-between", gap: spacing.sm, marginTop: spacing.xs },
  cardSubject: { flexShrink: 1, fontSize: 12, fontWeight: "700", color: colors.onSurface },
} as const));
