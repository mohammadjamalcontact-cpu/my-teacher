// Lesson library: search + level/type filter chip rows (sticky chrome) and a
// vertical feed of lesson cards.
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Image, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { Chip, EmptyState, ErrorState, SkeletonCard } from "@/src/components/ui";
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
  pages: number;
  slides: number;
};

const LEVELS = ["", "school", "university"] as const;
const TYPES = ["", "book", "video", "presentation"] as const;

export default function LibraryScreen() {
  const { t, lang, isRTL } = useI18n();
  const { colors } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const bottomChrome = usesNativeTabs ? insets.bottom : 0;
  const params = useLocalSearchParams<{ subject?: string }>();

  const [q, setQ] = useState("");
  const [level, setLevel] = useState<"" | "school" | "university">("");
  const [type, setType] = useState<"" | "book" | "video" | "presentation">("");
  const [subject, setSubject] = useState("");

  useEffect(() => {
    setSubject(typeof params.subject === "string" ? params.subject : "");
  }, [params.subject]);

  const query = useQuery<{ lessons: LessonSummary[] }>({
    queryKey: ["lessons", q, level, type, subject],
    queryFn: () =>
      api(
        `/lessons?q=${encodeURIComponent(q)}&level=${level}&type=${type}&subject=${encodeURIComponent(subject)}`,
      ),
  });

  const title = (l: LessonSummary) => (lang === "ar" && l.title_ar ? l.title_ar : l.title_en);
  const desc = (l: LessonSummary) => (lang === "ar" && l.description_ar ? l.description_ar : l.description_en);
  const typeMeta = (l: LessonSummary) => {
    if (l.type === "video") return t("videos");
    if (l.type === "presentation") return `${t("presentations")} · ${l.slides} ${t("slides_label")}`;
    return `${t("books")} · ${l.pages} ${t("pages_label")}`;
  };
  const typeIcon = (type: string) =>
    type === "video" ? "play-circle" : type === "presentation" ? "albums" : "book";

  const reset = () => {
    setQ("");
    setLevel("");
    setType("");
    setSubject("");
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.surface }]} testID="library-screen">
      {/* Sticky header + filter chrome */}
      <View style={styles.header}>
        <View style={{ paddingTop: insets.top + 8, gap: spacing.sm }}>
          <Text style={[styles.title, txtAlign(isRTL)]}>{t("library_title")}</Text>
          <TextInput
            testID="library-search-input"
            value={q}
            onChangeText={setQ}
            placeholder={t("search_placeholder")}
            placeholderTextColor={colors.muted}
            style={styles.search}
          />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }} style={{ flexGrow: 0 }}>
            {LEVELS.map((lv) => (
              <Chip
                key={`lv-${lv}`}
                label={lv === "" ? t("all_levels") : t(lv)}
                selected={level === lv}
                testID={`library-level-${lv || "all"}`}
                onPress={() => setLevel(lv as any)}
              />
            ))}
          </ScrollView>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }} style={{ flexGrow: 0 }}>
            {TYPES.map((tp) => (
              <Chip
                key={`tp-${tp}`}
                label={tp === "" ? t("all_types") : t(tp === "book" ? "books" : tp === "video" ? "videos" : "presentations")}
                icon={tp ? typeIcon(tp) : undefined}
                selected={type === tp}
                testID={`library-type-${tp || "all"}`}
                onPress={() => setType(tp as any)}
              />
            ))}
          </ScrollView>
        </View>
      </View>

      {/* Feed */}
      {query.isLoading ? (
        <View style={{ padding: spacing.lg, gap: spacing.md }}>
          <SkeletonCard height={120} />
          <SkeletonCard height={120} />
          <SkeletonCard height={120} />
        </View>
      ) : query.isError ? (
        <ErrorState message={t("error_generic")} onRetry={() => query.refetch()} testID="library-error" />
      ) : (query.data?.lessons.length ?? 0) === 0 ? (
        <EmptyState
          icon="search"
          title={t("empty_library")}
          message={t("ready_to_learn_sub")}
          actionLabel={t("reset_filters")}
          onAction={reset}
          testID="library-empty"
        />
      ) : (
        <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: bottomChrome + spacing.xl, gap: spacing.md }}>
          {(query.data?.lessons ?? []).map((l) => (
            <Pressable
              key={l.lesson_id}
              testID={`library-lesson-${l.lesson_id}`}
              onPress={() => router.push(`/lesson/${l.lesson_id}`)}
              style={({ pressed }) => [styles.card, pressed && { opacity: 0.9 }]}
            >
              <Image source={{ uri: l.thumbnail_url }} style={styles.cardImage} resizeMode="cover" />
              <View style={styles.cardBody}>
                <View style={[styles.cardMeta, row(isRTL)]}>
                  <View style={[styles.typeBadge, row(isRTL)]}>
                    <Ionicons name={typeIcon(l.type) as any} size={12} color={colors.onBrandSecondary} />
                    <Text style={styles.typeBadgeText}>{typeMeta(l)}</Text>
                  </View>
                  <View style={[styles.levelBadge, row(isRTL)]}>
                    <Text style={styles.levelBadgeText}>{t(l.level)}</Text>
                  </View>
                </View>
                <Text style={[styles.cardTitle, txtAlign(isRTL)]} numberOfLines={2}>
                  {title(l)}
                </Text>
                <Text style={[styles.cardDesc, txtAlign(isRTL)]} numberOfLines={2}>
                  {desc(l)}
                </Text>
                <View style={[styles.cardFooter, row(isRTL)]}>
                  <Text style={styles.subjectText}>{l.subject}</Text>
                  <Ionicons name={isRTL ? "chevron-back" : "chevron-forward"} size={16} color={colors.muted} />
                </View>
              </View>
            </Pressable>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  root: { flex: 1 },
  header: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
    backgroundColor: colors.surface,
  },
  title: { fontSize: 24, fontWeight: "800", color: colors.onSurface },
  search: {
    height: 44,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceTertiary,
    paddingHorizontal: 14,
    color: colors.onSurface,
    fontSize: 14,
  },
  card: {
    borderRadius: radius.md,
    backgroundColor: colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: colors.divider,
    overflow: "hidden",
  },
  cardImage: { width: "100%", height: 120 },
  cardBody: { padding: spacing.md, gap: spacing.xs },
  cardMeta: { alignItems: "center", gap: spacing.sm, justifyContent: "space-between" },
  typeBadge: {
    backgroundColor: colors.brandSecondary,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
    alignItems: "center",
    gap: 4,
  },
  typeBadgeText: { color: colors.onBrandSecondary, fontSize: 11, fontWeight: "700" },
  levelBadge: {
    backgroundColor: colors.brandTertiary,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  levelBadgeText: { color: colors.onBrandTertiary, fontSize: 11, fontWeight: "700" },
  cardTitle: { fontSize: 16, fontWeight: "800", color: colors.onSurface },
  cardDesc: { fontSize: 13, color: colors.muted, lineHeight: 18 },
  cardFooter: { alignItems: "center", justifyContent: "space-between", marginTop: 2 },
  subjectText: { color: colors.onSurfaceTertiary, fontSize: 12, fontWeight: "700" },
} as const));
