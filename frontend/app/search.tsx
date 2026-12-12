// Global search: one box for courses, glossary terms and your own notes.
// Results come from your real lessons, your glossary terms on this device,
// and your notes on this device. Recent searches are saved on this device.
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { useAuth } from "@/src/auth";
import { row, txtAlign, useI18n } from "@/src/i18n";
import { makeStyles, radius, spacing, useTheme } from "@/src/theme";
import { storage } from "@/src/utils/storage";

type Lesson = {
  lesson_id: string;
  subject: string;
  title_en: string;
  title_ar: string;
  description_en: string;
  description_ar: string;
  pages?: number;
};

type Note = { id: string; title: string; body: string; category: string };

type Term = {
  id: string;
  en: string;
  ar: string;
  defEn?: string;
  category: string;
  source?: string;
  lessonId?: string;
};

type Scope = "all" | "Courses" | "Glossary" | "Notes";

type Result = {
  id: string;
  scope: Exclude<Scope, "all">;
  title: string;
  sub: string;
  haystack: string;
  icon: string;
  accent: boolean;
  go: () => void;
};

export default function SearchScreen() {
  const { t, lang, isRTL } = useI18n();
  const { colors } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { user } = useAuth();

  const userId = user?.user_id ?? "guest";
  const notesKey = `notes_${userId}`;
  const termsKey = `glossary_${userId}`;
  const recentKey = `search_recent_${userId}`;

  const [query, setQuery] = useState("");
  const [scope, setScope] = useState<Scope>("all");
  const [notes, setNotes] = useState<Note[]>([]);
  const [myTerms, setMyTerms] = useState<Term[]>([]);
  const [recents, setRecents] = useState<string[]>([]);

  const lessons = useQuery<{ lessons: Lesson[] }>({
    queryKey: ["lessons", "all"],
    queryFn: () => api("/lessons?q=&level=&type=&subject="),
  });

  useEffect(() => {
    Promise.all([
      storage.getItem<string>(notesKey, ""),
      storage.getItem<string>(termsKey, ""),
      storage.getItem<string>(recentKey, ""),
    ]).then(([rawNotes, rawTerms, rawRecent]) => {
      try {
        const parsed = JSON.parse(rawNotes || "[]");
        if (Array.isArray(parsed)) setNotes(parsed);
      } catch {}
      try {
        const parsed = JSON.parse(rawTerms || "[]");
        if (Array.isArray(parsed)) setMyTerms(parsed);
      } catch {}
      try {
        const parsed = JSON.parse(rawRecent || "[]");
        if (Array.isArray(parsed)) {
          setRecents(parsed.filter((x: any) => typeof x === "string").slice(0, 8));
        }
      } catch {}
    });
  }, [notesKey, termsKey, recentKey]);

  const saveRecent = (value: string) => {
    const clean = value.trim();
    if (!clean) return;
    setRecents((prev) => {
      const next = [clean, ...prev.filter((x) => x.toLowerCase() !== clean.toLowerCase())].slice(0, 8);
      storage.setItem(recentKey, JSON.stringify(next));
      return next;
    });
  };

  const clearRecents = () => {
    setRecents([]);
    storage.setItem(recentKey, JSON.stringify([]));
  };

  const allLessons = lessons.data?.lessons ?? [];

  const platformTerms: Term[] = useMemo(
    () =>
      allLessons.map((lesson) => ({
        id: `lesson_${lesson.lesson_id}`,
        en: lesson.title_en,
        ar: lesson.title_ar,
        defEn: lesson.description_en,
        category: lesson.subject,
        source: "platform",
        lessonId: lesson.lesson_id,
      })),
    [allLessons],
  );

  const glossaryPool = [...myTerms, ...platformTerms];

  const results: Result[] = useMemo(() => {
    const courseResults: Result[] = allLessons.map((lesson) => ({
      id: `course_${lesson.lesson_id}`,
      scope: "Courses" as const,
      title: lang === "ar" && lesson.title_ar ? lesson.title_ar : lesson.title_en,
      sub: `${t("sr_courses")} · ${lesson.subject}`,
      haystack: `${lesson.title_en} ${lesson.title_ar} ${lesson.subject} ${lesson.description_en} ${lesson.description_ar}`,
      icon: "book",
      accent: true,
      go: () => router.push(`/course?subject=${encodeURIComponent(lesson.subject)}`),
    }));

    const glossaryResults: Result[] = glossaryPool.map((term) => ({
      id: `term_${term.id}`,
      scope: "Glossary" as const,
      title: term.ar ? `${term.en} · ${term.ar}` : term.en,
      sub: `${t("sr_glossary")} · ${term.category}`,
      haystack: `${term.en} ${term.ar} ${term.category} ${term.defEn ?? ""}`,
      icon: "book-outline",
      accent: false,
      go: () =>
        term.source === "platform" && term.category
          ? router.push(`/glossary?subject=${encodeURIComponent(term.category)}`)
          : router.push("/glossary"),
    }));

    const noteResults: Result[] = notes.map((note) => ({
      id: `note_${note.id}`,
      scope: "Notes" as const,
      title: note.title,
      sub: `${t("sr_notes")} · ${note.category}`,
      haystack: `${note.title} ${note.body} ${note.category}`,
      icon: "create-outline",
      accent: false,
      go: () => router.push("/notes"),
    }));

    return [...courseResults, ...glossaryResults, ...noteResults];
  }, [allLessons, glossaryPool, notes, lang, t, router]);

  const needle = query.trim().toLowerCase();

  const shown = results.filter((r) => {
    if (scope !== "all" && r.scope !== scope) return false;
    if (!needle) return true;
    return r.haystack.toLowerCase().includes(needle);
  });

  // With no text typed, show a short top list like the design: first a
  // course, then a term, then a note, round and round.
  const visible = needle
    ? shown.slice(0, 12)
    : (["Courses", "Glossary", "Notes"] as const).reduce<Result[]>(
        (acc, sc) => {
          const pool = shown.filter((r) => r.scope === sc);
          pool.forEach((r, i) => {
            acc.splice(i * 3 + ["Courses", "Glossary", "Notes"].indexOf(sc), 0, r);
          });
          return acc;
        },
        [],
      ).slice(0, 6);

  const scopes: { key: Scope; label: string }[] = [
    { key: "all", label: t("all_count") },
    { key: "Courses", label: t("sr_courses") },
    { key: "Glossary", label: t("sr_glossary") },
    { key: "Notes", label: t("sr_notes") },
  ];

  const eyebrow = lang === "ar" ? "استكشف • Explore" : "Explore • البحث";

  return (
    <View style={[styles.root, { backgroundColor: colors.surface }]} testID="search-screen">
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
            testID="search-back"
            onPress={() => router.back()}
            style={({ pressed }) => [styles.roundButton, pressed && { opacity: 0.85 }]}
            accessibilityRole="button"
            accessibilityLabel={lang === "ar" ? "رجوع" : "Back"}
          >
            <Ionicons name={isRTL ? "arrow-forward" : "arrow-back"} size={19} color={colors.onSurface} />
          </Pressable>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[styles.eyebrow, txtAlign(isRTL)]}>{eyebrow.toUpperCase()}</Text>
            <Text style={[styles.title, txtAlign(isRTL)]}>{t("sr_title")}</Text>
          </View>
        </View>

        {/* Search box */}
        <View style={[styles.searchWrap, row(isRTL)]}>
          <Ionicons name="search" size={17} color={colors.muted} />
          <TextInput
            testID="search-input"
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={() => saveRecent(query)}
            placeholder={t("sr_placeholder")}
            placeholderTextColor={colors.muted}
            returnKeyType="search"
            style={[styles.searchInput, txtAlign(isRTL)]}
          />
          {query ? (
            <Pressable
              testID="search-clear-input"
              onPress={() => setQuery("")}
              accessibilityRole="button"
              accessibilityLabel={t("sr_clear")}
              style={styles.clearInputButton}
            >
              <Ionicons name="close-circle" size={16} color={colors.muted} />
            </Pressable>
          ) : null}
        </View>

        {/* Scope chips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: spacing.xs, paddingHorizontal: 1 }}
          style={{ flexGrow: 0 }}
        >
          {scopes.map((s) => {
            const on = scope === s.key;
            return (
              <Pressable
                key={s.key}
                testID={`search-scope-${s.key.toLowerCase()}`}
                onPress={() => setScope(s.key)}
                style={[
                  styles.chip,
                  on ? { backgroundColor: colors.focalButton } : { backgroundColor: colors.card },
                ]}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
              >
                <Text style={[styles.chipText, { color: on ? colors.onFocalButton : colors.onSurface }]}>
                  {s.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Recent searches */}
        {recents.length > 0 ? (
          <View style={{ gap: spacing.xs }}>
            <View style={[styles.recentHead, row(isRTL)]}>
              <Text style={[styles.sectionLabel, txtAlign(isRTL)]}>{t("sr_recent").toUpperCase()}</Text>
              <Pressable testID="search-clear-recent" onPress={clearRecents} accessibilityRole="button">
                <Text style={styles.recentClear}>{t("sr_clear")}</Text>
              </Pressable>
            </View>
            <View style={[styles.recentWrap, row(isRTL)]}>
              {recents.map((word) => (
                <Pressable
                  key={word}
                  testID={`search-recent-${word}`}
                  onPress={() => {
                    setQuery(word);
                    saveRecent(word);
                  }}
                  style={({ pressed }) => [styles.recentPill, pressed && { opacity: 0.85 }]}
                  accessibilityRole="button"
                >
                  <Text style={styles.recentText}>{word}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : null}

        {/* Results */}
        <View style={{ gap: spacing.sm }}>
          <Text style={[styles.resultsTitle, txtAlign(isRTL)]}>{t("sr_top_matches")}</Text>

          {visible.map((r) => (
            <Pressable
              key={r.id}
              testID={`search-result-${r.id}`}
              onPress={() => {
                saveRecent(query);
                r.go();
              }}
              style={({ pressed }) => [styles.resultCard, row(isRTL), pressed && { opacity: 0.9 }]}
              accessibilityRole="button"
            >
              <View style={[styles.resultLeft, row(isRTL)]}>
                <View
                  style={[
                    styles.resultIcon,
                    { backgroundColor: r.accent ? colors.brandTertiary : colors.surfaceSecondary },
                  ]}
                >
                  <Ionicons
                    name={r.icon as any}
                    size={18}
                    color={r.accent ? colors.brandPrimary : colors.onSurface}
                  />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[styles.resultTitle, txtAlign(isRTL)]} numberOfLines={2}>
                    {r.title}
                  </Text>
                  <Text style={[styles.resultSub, txtAlign(isRTL)]} numberOfLines={1}>
                    {r.sub}
                  </Text>
                </View>
              </View>
              <Ionicons name={isRTL ? "chevron-back" : "chevron-forward"} size={16} color={colors.muted} />
            </Pressable>
          ))}

          {visible.length === 0 ? (
            <View style={styles.emptyCard}>
              <Ionicons name="search" size={22} color={colors.muted} />
              <Text style={styles.emptyText}>
                {lessons.isLoading ? t("loading") : t("sr_no_results")}
              </Text>
            </View>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  root: { flex: 1 },

  header: { alignItems: "flex-start", gap: spacing.md },
  roundButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.card,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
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
  title: { fontSize: 28, fontWeight: "600", color: colors.onSurface, lineHeight: 34 },

  searchWrap: {
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    height: 48,
    borderRadius: radius.pill,
    backgroundColor: colors.card,
    shadowColor: colors.shadow,
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  searchInput: { flex: 1, minWidth: 0, fontSize: 14, color: colors.onSurface, outlineStyle: "none" } as any,
  clearInputButton: { padding: 2, flexShrink: 0 },

  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.pill,
    flexShrink: 0,
  },
  chipText: { fontSize: 11, fontWeight: "700" },

  recentHead: { alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  sectionLabel: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.8,
    textTransform: "uppercase",
    color: colors.muted,
  },
  recentClear: { fontSize: 11, fontWeight: "700", color: colors.brandPrimary, flexShrink: 0 },
  recentWrap: { flexWrap: "wrap", gap: spacing.xs },
  recentPill: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceTertiary,
    flexShrink: 0,
  },
  recentText: { fontSize: 12, color: colors.onSurface },

  resultsTitle: { fontSize: 16, fontWeight: "700", color: colors.onSurface },

  resultCard: {
    backgroundColor: colors.card,
    borderRadius: radius.xl,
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
  resultLeft: { alignItems: "center", gap: spacing.md, flex: 1, minWidth: 0 },
  resultIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  resultTitle: { fontSize: 14, fontWeight: "700", color: colors.onSurface },
  resultSub: { fontSize: 12, color: colors.muted, marginTop: 2 },

  emptyCard: {
    backgroundColor: colors.card,
    borderRadius: radius.xxl,
    padding: spacing.lg,
    alignItems: "center",
    gap: spacing.sm,
  },
  emptyText: { fontSize: 12, color: colors.muted, textAlign: "center" },
} as const));
