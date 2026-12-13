// Flashcards: a deck built from the bilingual lesson titles. Front side is the
// English title, back side is the Arabic title plus the lesson description.
// Every rating is saved on the server (POST /api/flashcards/review), and the
// server returns the next review date. Due cards come first.
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { row, txtAlign, useI18n } from "@/src/i18n";
import { makeStyles, radius, spacing, useTheme } from "@/src/theme";
import { useToast } from "@/src/toast";

type Lesson = {
  lesson_id: string;
  type: string;
  subject: string;
  title_en: string;
  title_ar: string;
  description_en: string;
  description_ar: string;
};

type CardProgress = {
  card_id: string;
  interval_days: number;
  reps: number;
  review_count: number;
  due: boolean;
  next_review_at: string | null;
};

type Rating = "again" | "good" | "easy";

export default function FlashcardsScreen() {
  const { t, lang, isRTL } = useI18n();
  const { colors } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const showToast = useToast();
  const queryClient = useQueryClient();
  const params = useLocalSearchParams<{ subject?: string }>();

  const [flipped, setFlipped] = useState(false);
  const [index, setIndex] = useState(0);
  const [subject, setSubject] = useState(typeof params.subject === "string" ? params.subject : "");

  const lessons = useQuery<{ lessons: Lesson[] }>({
    queryKey: ["lessons", "all"],
    queryFn: () => api("/lessons?q=&level=&type=&subject="),
  });

  const progress = useQuery<{ cards: CardProgress[]; due_count: number }>({
    queryKey: ["flashcards", "progress"],
    queryFn: () => api("/flashcards/progress"),
  });

  const review = useMutation({
    mutationFn: (vars: { card_id: string; rating: Rating }) =>
      api<CardProgress & { next_review_at: string }>("/flashcards/review", {
        method: "POST",
        body: vars,
      }),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["flashcards", "progress"] });
      const when = data.next_review_at ? new Date(data.next_review_at) : null;
      const label = when
        ? `${t("fc_next_review")}: ${when.toLocaleDateString()} ${when.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
        : t("fc_saved");
      showToast(label, "info");
    },
    onError: () => showToast(t("error_generic"), "error"),
  });

  const progressById = useMemo(() => {
    const map = new Map<string, CardProgress>();
    for (const card of progress.data?.cards ?? []) map.set(card.card_id, card);
    return map;
  }, [progress.data]);

  // One deck per subject, built from the lessons of that subject.
  const decks = useMemo(() => {
    const groups = new Map<string, Lesson[]>();
    for (const lesson of lessons.data?.lessons ?? []) {
      const key = lesson.subject || t("course");
      groups.set(key, [...(groups.get(key) ?? []), lesson]);
    }
    return Array.from(groups.entries()).map(([key, items]) => ({ subject: key, cards: items }));
  }, [lessons.data, t]);

  const activeSubject = subject || decks[0]?.subject || "";
  const deck = decks.find((d) => d.subject === activeSubject)?.cards ?? [];
  // Due cards and cards never reviewed come first. Future cards wait at the end.
  const orderedDeck = useMemo(() => {
    const due: Lesson[] = [];
    const later: Lesson[] = [];
    for (const lesson of deck) {
      const state = progressById.get(`lesson_${lesson.lesson_id}`);
      if (!state || state.due) due.push(lesson);
      else later.push(lesson);
    }
    return [...due, ...later];
  }, [deck, progressById]);
  const card = orderedDeck[index] ?? null;
  const cardState = card ? progressById.get(`lesson_${card.lesson_id}`) : undefined;
  // A card is due when it was never reviewed, or when its next review has passed.
  const dueCount = deck.filter((lesson) => {
    const state = progressById.get(`lesson_${lesson.lesson_id}`);
    return !state || state.due;
  }).length;
  const percent = deck.length ? Math.round(((index + 1) / deck.length) * 100) : 0;

  useEffect(() => {
    setIndex(0);
    setFlipped(false);
  }, [activeSubject]);

  const rate = (rating: Rating) => {
    if (card) review.mutate({ card_id: `lesson_${card.lesson_id}`, rating });
    setFlipped(false);
    setIndex((i) => (deck.length ? (i + 1) % deck.length : 0));
  };

  const front = card ? (lang === "ar" && card.title_ar ? card.title_ar : card.title_en) : "";
  const backTitle = card ? (lang === "ar" ? card.title_en : card.title_ar) : "";
  const backText = card ? (lang === "ar" && card.description_ar ? card.description_ar : card.description_en) : "";

  return (
    <View style={[styles.root, { backgroundColor: colors.surface }]} testID="flashcards-screen">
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
              testID="flashcards-back"
              onPress={() => router.back()}
              style={({ pressed }) => [styles.roundButton, pressed && { opacity: 0.85 }]}
              accessibilityRole="button"
              accessibilityLabel={t("back_to_library")}
            >
              <Ionicons name={isRTL ? "arrow-forward" : "arrow-back"} size={19} color={colors.onSurface} />
            </Pressable>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.eyebrow, txtAlign(isRTL)]}>{t("spaced_review_eyebrow").toUpperCase()}</Text>
              <Text style={[styles.title, txtAlign(isRTL)]}>{t("flashcards")}</Text>
            </View>
          </View>

          <View style={styles.counterPill}>
            <Text style={styles.counterText}>
              {deck.length ? index + 1 : 0} / {deck.length}
            </Text>
          </View>
        </View>

        {/* Deck progress */}
        <View style={{ gap: spacing.xs }}>
          <View style={[styles.progressRow, row(isRTL)]}>
            <Text style={styles.deckLabel}>
              {activeSubject} · {deck.length} {deck.length === 1 ? t("card_word") : t("cards_word")}
            </Text>
            <Text style={styles.deckPercent}>
              {dueCount} {t("fc_due_today")} · {percent}%
            </Text>
          </View>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${percent}%` }]} />
          </View>
        </View>

        {/* Card */}
        {card ? (
          <Pressable
            testID="flashcard"
            onPress={() => setFlipped((v) => !v)}
            style={({ pressed }) => [styles.card, pressed && { opacity: 0.96 }]}
            accessibilityRole="button"
            accessibilityLabel={t("tap_to_flip")}
          >
            <View style={[styles.cardTop, row(isRTL)]}>
              <View style={styles.categoryPill}>
                <Text style={styles.categoryText}>{card.subject}</Text>
              </View>
              <View style={[styles.flipHint, row(isRTL)]}>
                <Ionicons name="sync-outline" size={12} color={colors.muted} />
                <Text style={styles.flipHintText}>{t("tap_to_flip")}</Text>
              </View>
            </View>

            {flipped ? (
              <View style={{ gap: spacing.sm }}>
                <View style={styles.backBlock}>
                  <Text style={styles.backLabel}>{t("arabic_translation")}</Text>
                  <Text style={[styles.backWord, txtAlign(isRTL)]}>{backTitle}</Text>
                </View>
                <Text style={[styles.backText, txtAlign(isRTL)]}>{backText}</Text>
              </View>
            ) : (
              <View style={styles.frontBlock}>
                <Text style={[styles.frontWord, txtAlign(true)]} numberOfLines={3}>
                  {front}
                </Text>
                <Text style={styles.frontSub}>{card.type}</Text>
              </View>
            )}

            <Text style={styles.cardFoot}>{t("tap_card_toggle")}</Text>
          </Pressable>
        ) : (
          <View style={styles.card}>
            <Text style={[styles.frontSub, { textAlign: "center" }]}>
              {lessons.isLoading ? t("loading") : t("no_cards")}
            </Text>
          </View>
        )}

        {/* Ratings */}
        <View style={[styles.ratingsRow, row(isRTL)]}>
          <Pressable
            testID="flashcards-again"
            onPress={() => rate("again")}
            disabled={!card || review.isPending}
            style={({ pressed }) => [styles.ratingLight, pressed && { opacity: 0.9 }]}
            accessibilityRole="button"
          >
            <Text style={styles.ratingLightTitle}>{t("again_label")}</Text>
            <Text style={styles.ratingLightSub}>{t("interval_1m")}</Text>
          </Pressable>

          <Pressable
            testID="flashcards-good"
            onPress={() => rate("good")}
            disabled={!card || review.isPending}
            style={({ pressed }) => [styles.ratingInk, pressed && { opacity: 0.9 }]}
            accessibilityRole="button"
          >
            <Text style={styles.ratingInkTitle}>{t("good_label")}</Text>
            <Text style={styles.ratingInkSub}>{t("interval_1d")}</Text>
          </Pressable>

          <Pressable
            testID="flashcards-easy"
            onPress={() => rate("easy")}
            disabled={!card || review.isPending}
            style={({ pressed }) => [styles.ratingBrand, pressed && { opacity: 0.9 }]}
            accessibilityRole="button"
          >
            <Text style={styles.ratingBrandTitle}>{t("easy_label")}</Text>
            <Text style={styles.ratingBrandSub}>{t("interval_4d")}</Text>
          </Pressable>
        </View>

        {cardState ? (
          <View style={[styles.scheduleRow, row(isRTL)]}>
            <Ionicons name="time-outline" size={14} color={colors.brandPrimary} />
            <Text style={[styles.scheduleText, txtAlign(isRTL)]}>
              {t("fc_next_review")}:{" "}
              {cardState.next_review_at
                ? `${new Date(cardState.next_review_at).toLocaleDateString()} · `
                : ""}
              {cardState.interval_days < 1
                ? t("interval_1m")
                : `${Math.round(cardState.interval_days)} ${t("unit_day")}`}
            </Text>
          </View>
        ) : null}

        {/* Other decks */}
        <View style={{ gap: spacing.xs }}>
          <Text style={[styles.sectionTitle, txtAlign(isRTL)]}>{t("other_decks")}</Text>
          {decks
            .filter((d) => d.subject !== activeSubject)
            .map((d) => (
              <Pressable
                key={d.subject}
                testID={`flashcards-deck-${d.subject}`}
                onPress={() => setSubject(d.subject)}
                style={({ pressed }) => [styles.deckRow, row(isRTL), pressed && { opacity: 0.9 }]}
                accessibilityRole="button"
              >
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[styles.deckName, txtAlign(isRTL)]}>{d.subject}</Text>
                  <Text style={[styles.deckMeta, txtAlign(isRTL)]}>
                    {d.cards.length} {d.cards.length === 1 ? t("card_word") : t("cards_word")}
                  </Text>
                </View>
                <Ionicons name={isRTL ? "chevron-back" : "chevron-forward"} size={16} color={colors.muted} />
              </Pressable>
            ))}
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
  counterPill: {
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
  counterText: { fontSize: 12, fontWeight: "700", color: colors.onSurface },

  progressRow: { alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  deckLabel: { fontSize: 12, fontWeight: "700", color: colors.muted },
  deckPercent: { fontSize: 11, fontWeight: "700", color: colors.brandPrimary },
  progressTrack: { height: 8, borderRadius: 4, backgroundColor: colors.surfaceSecondary, overflow: "hidden" },
  progressFill: { height: "100%", borderRadius: 4, backgroundColor: colors.brandPrimary },

  card: {
    backgroundColor: colors.card,
    borderRadius: radius.xxl,
    padding: spacing.xl,
    minHeight: 260,
    justifyContent: "space-between",
    gap: spacing.lg,
    shadowColor: colors.shadow,
    shadowOpacity: 0.08,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 9 },
    elevation: 4,
  },
  cardTop: { alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  categoryPill: {
    backgroundColor: colors.brandTertiary,
    borderRadius: radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  categoryText: { fontSize: 11, fontWeight: "700", color: colors.onBrandTertiary },
  flipHint: { alignItems: "center", gap: 4 },
  flipHintText: { fontSize: 11, color: colors.muted },
  frontBlock: { alignItems: "center", gap: spacing.xs, paddingVertical: spacing.md },
  frontWord: { fontSize: 28, fontWeight: "600", color: colors.onSurface, textAlign: "center" },
  frontSub: { fontSize: 12, color: colors.muted, textTransform: "capitalize" },
  backBlock: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: 2,
  },
  backLabel: { fontSize: 11, fontWeight: "700", color: colors.brandPrimary },
  backWord: { fontSize: 20, fontWeight: "500", color: colors.onSurface },
  backText: { fontSize: 12, color: colors.muted, lineHeight: 18 },
  cardFoot: { fontSize: 11, color: colors.muted, textAlign: "center" },

  ratingsRow: { alignItems: "stretch", gap: spacing.sm },
  ratingLight: {
    flex: 1,
    paddingVertical: spacing.md,
    borderRadius: radius.xxl,
    backgroundColor: colors.card,
    alignItems: "center",
    gap: 1,
    shadowColor: colors.shadow,
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  ratingLightTitle: { fontSize: 12, fontWeight: "700", color: colors.onSurface },
  ratingLightSub: { fontSize: 11, color: colors.muted },
  ratingInk: {
    flex: 1,
    paddingVertical: spacing.md,
    borderRadius: radius.xxl,
    backgroundColor: colors.focalButton,
    alignItems: "center",
    gap: 1,
  },
  ratingInkTitle: { fontSize: 12, fontWeight: "700", color: colors.onFocalButton },
  ratingInkSub: { fontSize: 11, color: colors.onFocalButton, opacity: 0.8 },
  ratingBrand: {
    flex: 1,
    paddingVertical: spacing.md,
    borderRadius: radius.xxl,
    backgroundColor: colors.brandPrimary,
    alignItems: "center",
    gap: 1,
  },
  ratingBrandTitle: { fontSize: 12, fontWeight: "700", color: colors.onBrandPrimary },
  ratingBrandSub: { fontSize: 11, color: colors.onBrandPrimary, opacity: 0.85 },

  sectionTitle: { fontSize: 15, fontWeight: "700", color: colors.onSurface },
  deckRow: {
    backgroundColor: colors.card,
    borderRadius: radius.xxl,
    padding: spacing.md,
    alignItems: "center",
    gap: spacing.sm,
    shadowColor: colors.shadow,
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  scheduleRow: {
    alignItems: "center",
    gap: spacing.xs,
    backgroundColor: colors.brandTertiary,
    borderRadius: radius.md,
    padding: spacing.sm,
  },
  scheduleText: { fontSize: 11, fontWeight: "700", color: colors.onBrandTertiary, flex: 1 },
  deckName: { fontSize: 13, fontWeight: "700", color: colors.onSurface },
  deckMeta: { fontSize: 11, color: colors.muted, marginTop: 1 },
} as const));
