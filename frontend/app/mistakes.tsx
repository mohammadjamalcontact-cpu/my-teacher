// Mistake Review: every wrong quiz answer, with the correct answer, the reason,
// and a status that moves from New to Needs practice to Mastered.
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { useRouter } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { PrimaryButton } from "@/src/components/ui";
import { row, txtAlign, useI18n } from "@/src/i18n";
import { makeStyles, radius, spacing, useTheme } from "@/src/theme";
import { useToast } from "@/src/toast";

type Status = "new" | "needs_practice" | "mastered";

type Mistake = {
  mistake_id: string;
  quiz_id: string;
  quiz_title_en: string;
  quiz_title_ar: string;
  subject: string;
  question_id: string;
  prompt_en: string;
  prompt_ar: string;
  options_en: string[];
  options_ar: string[];
  correct_index: number;
  explanation_en: string;
  explanation_ar: string;
  my_answer_index: number | null;
  status: Status;
  wrong_count: number;
  review_count: number;
};

type MistakeResponse = {
  mistakes: Mistake[];
  counts: { new: number; needs_practice: number; mastered: number; total: number };
};

type ReviewResult = {
  correct: boolean;
  correct_index: number;
  explanation_en: string;
  explanation_ar: string;
  status: Status;
  review_count: number;
};

const FILTERS = ["all", "new", "needs_practice", "mastered"] as const;
type Filter = (typeof FILTERS)[number];

export default function MistakesScreen() {
  const { t, lang, isRTL } = useI18n();
  const { colors } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const queryClient = useQueryClient();

  const [filter, setFilter] = useState<Filter>("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [result, setResult] = useState<ReviewResult | null>(null);

  const list = useQuery<MistakeResponse>({
    queryKey: ["mistakes"],
    queryFn: () => api("/mistakes"),
  });

  const review = useMutation({
    mutationFn: ({ mistakeId, answerIndex }: { mistakeId: string; answerIndex: number }) =>
      api<ReviewResult>(`/mistakes/${mistakeId}/review`, { method: "POST", body: { answer_index: answerIndex } }),
    onSuccess: (data) => {
      setResult(data);
      queryClient.invalidateQueries({ queryKey: ["mistakes"] });
      queryClient.invalidateQueries({ queryKey: ["progress"] });
    },
    onError: () => toast(t("error_generic"), "error"),
  });

  const all = list.data?.mistakes ?? [];
  const counts = list.data?.counts ?? { new: 0, needs_practice: 0, mastered: 0, total: 0 };
  const visible = filter === "all" ? all : all.filter((m) => m.status === filter);
  const current = all.find((m) => m.mistake_id === openId) ?? null;

  const prompt = (m: Mistake) => (lang === "ar" && m.prompt_ar ? m.prompt_ar : m.prompt_en);
  const options = (m: Mistake) => (lang === "ar" && m.options_ar?.length ? m.options_ar : m.options_en);
  const explanation = (m: Mistake) => (lang === "ar" && m.explanation_ar ? m.explanation_ar : m.explanation_en);
  const quizTitle = (m: Mistake) => (lang === "ar" && m.quiz_title_ar ? m.quiz_title_ar : m.quiz_title_en);

  const statusLabel = (status: Status) =>
    status === "mastered" ? t("mn_mastered") : status === "needs_practice" ? t("mn_needs") : t("mn_new");

  const statusStyle = (status: Status) => ({
    backgroundColor:
      status === "mastered" ? colors.success : status === "needs_practice" ? colors.warning : colors.brandTertiary,
    color: status === "mastered" ? colors.onSuccess : status === "needs_practice" ? colors.onWarning : colors.brandPrimary,
  });

  const open = (mistake: Mistake) => {
    setOpenId(mistake.mistake_id);
    setPicked(null);
    setResult(null);
  };

  const choose = (index: number) => {
    if (!current || review.isPending) return;
    if (result?.correct) return; // already mastered; go to the next mistake
    setPicked(index);
    setResult(null);
    review.mutate({ mistakeId: current.mistake_id, answerIndex: index });
  };

  const nextMistake = () => {
    const pool = visible.filter((m) => m.mistake_id !== openId);
    const next = pool.find((m) => m.status !== "mastered") ?? pool[0];
    if (next) open(next);
    else {
      setOpenId(null);
      setPicked(null);
      setResult(null);
    }
  };

  const optionStyle = (index: number) => {
    if (result?.correct && index === result.correct_index) {
      return [styles.option, { backgroundColor: colors.success }];
    }
    if (result && !result.correct && index === picked) {
      return [styles.option, { backgroundColor: colors.error }];
    }
    return [styles.option, { backgroundColor: colors.surfaceSecondary }];
  };

  const optionColor = (index: number) => {
    if (result?.correct && index === result.correct_index) return colors.onSuccess;
    if (result && !result.correct && index === picked) return colors.onError;
    return colors.onSurface;
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.surface }]} testID="mistakes-screen">
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + spacing.lg,
          paddingBottom: insets.bottom + spacing.xl,
          paddingHorizontal: spacing.lg,
          gap: spacing.lg,
        }}
      >
        <View style={[styles.header, row(isRTL)]}>
          <Pressable
            testID="mistakes-back"
            onPress={() => router.back()}
            style={({ pressed }) => [styles.roundButton, pressed && { opacity: 0.85 }]}
            accessibilityRole="button"
            accessibilityLabel={t("back_to_library")}
          >
            <Ionicons name={isRTL ? "arrow-forward" : "arrow-back"} size={19} color={colors.onSurface} />
          </Pressable>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[styles.eyebrow, txtAlign(isRTL)]}>{t("practice_hub").toUpperCase()}</Text>
            <Text style={[styles.title, txtAlign(isRTL)]}>{t("mn_title")}</Text>
          </View>
          <View style={styles.countPill}>
            <Text style={styles.countPillText} testID="mistakes-open-count">
              {counts.new + counts.needs_practice} {t("mn_open")}
            </Text>
          </View>
        </View>

        <View style={[styles.filters, row(isRTL)]}>
          {FILTERS.map((key) => {
            const active = filter === key;
            const label =
              key === "all" ? t("mn_all") : key === "new" ? t("mn_new") : key === "needs_practice" ? t("mn_needs") : t("mn_mastered");
            return (
              <Pressable
                key={key}
                testID={`mistakes-filter-${key}`}
                onPress={() => setFilter(key)}
                style={({ pressed }) => [
                  styles.chip,
                  { backgroundColor: active ? colors.focalButton : colors.card },
                  pressed && { opacity: 0.9 },
                ]}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
              >
                <Text style={[styles.chipText, { color: active ? colors.onFocalButton : colors.onSurface }]}>{label}</Text>
              </Pressable>
            );
          })}
        </View>

        {current ? (
          <View style={styles.reviewCard} testID="mistakes-review-card">
            <Text style={styles.reviewMeta}>
              {(quizTitle(current) || current.subject).toUpperCase()} · {statusLabel(current.status).toUpperCase()}
            </Text>
            <Text style={[styles.prompt, txtAlign(isRTL)]}>{prompt(current)}</Text>

            <View style={{ gap: spacing.xs }}>
              {options(current).map((label, index) => (
                <Pressable
                  key={`${current.mistake_id}-${index}`}
                  testID={`mistakes-option-${index}`}
                  onPress={() => choose(index)}
                  disabled={result?.correct === true}
                  style={({ pressed }) => [optionStyle(index), row(isRTL), pressed && { opacity: 0.9 }]}
                  accessibilityRole="button"
                >
                  <Text style={[styles.optionText, { color: optionColor(index), flex: 1 }]}>{label}</Text>
                  {result?.correct && index === result.correct_index ? (
                    <Ionicons name="checkmark-circle" size={17} color={colors.onSuccess} />
                  ) : null}
                  {result && !result.correct && index === picked ? (
                    <Ionicons name="close-circle" size={17} color={colors.onError} />
                  ) : null}
                </Pressable>
              ))}
            </View>

            {result ? (
              <View style={{ gap: spacing.sm }} testID="mistakes-feedback">
                <Text style={[styles.feedback, { color: result.correct ? colors.success : colors.brandPrimary }]}>
                  {result.correct ? t("mn_mastered_msg") : t("mn_needs_msg")}
                </Text>
                {explanation(current) ? (
                  <View style={styles.explanationBox}>
                    <Text style={styles.explanationLabel}>{t("mn_why").toUpperCase()}</Text>
                    <Text style={[styles.explanationText, txtAlign(isRTL)]}>{explanation(current)}</Text>
                  </View>
                ) : null}
              </View>
            ) : explanation(current) ? (
              <View style={styles.explanationBox}>
                <Text style={styles.explanationLabel}>{t("mn_why").toUpperCase()}</Text>
                <Text style={[styles.explanationText, txtAlign(isRTL)]}>{explanation(current)}</Text>
              </View>
            ) : null}

            <View style={{ gap: spacing.sm }}>
              {result ? (
                <PrimaryButton label={t("mn_next")} onPress={nextMistake} testID="mistakes-next" />
              ) : null}
              <PrimaryButton
                label={t("done")}
                variant="outline"
                testID="mistakes-close"
                onPress={() => {
                  setOpenId(null);
                  setPicked(null);
                  setResult(null);
                }}
              />
            </View>
          </View>
        ) : null}

        {list.isLoading ? <Text style={styles.emptyBody}>{t("loading")}</Text> : null}

        {!list.isLoading && visible.length === 0 ? (
          <View style={styles.empty} testID="mistakes-empty">
            <View style={styles.emptyIcon}>
              <Ionicons name="sparkles-outline" size={22} color={colors.brandPrimary} />
            </View>
            <Text style={styles.emptyTitle}>{t("mn_empty_title")}</Text>
            <Text style={[styles.emptyBody, txtAlign(isRTL)]}>{t("mn_empty_body")}</Text>
          </View>
        ) : null}

        {visible.map((mistake) => {
          const tone = statusStyle(mistake.status);
          return (
            <Pressable
              key={mistake.mistake_id}
              testID={`mistakes-item-${mistake.mistake_id}`}
              onPress={() => open(mistake)}
              style={({ pressed }) => [styles.item, pressed && { opacity: 0.9 }]}
              accessibilityRole="button"
            >
              <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                <View style={[styles.itemTop, row(isRTL)]}>
                  <View style={[styles.statusPill, { backgroundColor: tone.backgroundColor }]}>
                    <Text style={[styles.statusText, { color: tone.color }]}>{statusLabel(mistake.status)}</Text>
                  </View>
                  <Text style={styles.itemMeta} numberOfLines={1}>
                    {mistake.subject}
                  </Text>
                </View>
                <Text style={[styles.itemPrompt, txtAlign(isRTL)]} numberOfLines={2}>
                  {prompt(mistake)}
                </Text>
                <Text style={[styles.itemMeta, txtAlign(isRTL)]} numberOfLines={1}>
                  {quizTitle(mistake)}
                </Text>
              </View>
              <Ionicons name={isRTL ? "chevron-back" : "chevron-forward"} size={18} color={colors.muted} />
            </Pressable>
          );
        })}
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
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.8,
    textTransform: "uppercase",
    color: colors.brandPrimary,
  },
  title: { fontSize: 24, fontWeight: "600", color: colors.onSurface, lineHeight: 30 },
  countPill: { backgroundColor: colors.card, borderRadius: radius.pill, paddingHorizontal: spacing.md, paddingVertical: 5 },
  countPillText: { fontSize: 12, fontWeight: "700", color: colors.brandPrimary },

  filters: { gap: spacing.xs, flexWrap: "wrap" },
  chip: { paddingHorizontal: spacing.md, paddingVertical: 7, borderRadius: radius.pill },
  chipText: { fontSize: 12, fontWeight: "700" },

  reviewCard: {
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
  reviewMeta: { fontSize: 10, fontWeight: "700", letterSpacing: 0.6, color: colors.brandPrimary },
  prompt: { fontSize: 19, fontWeight: "600", color: colors.onSurface, lineHeight: 26 },
  option: { borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: 11, alignItems: "center", gap: spacing.sm },
  optionText: { fontSize: 14 },
  feedback: { fontSize: 13, fontWeight: "700", lineHeight: 19 },
  explanationBox: { backgroundColor: colors.surfaceSecondary, borderRadius: radius.md, padding: spacing.md, gap: 4 },
  explanationLabel: { fontSize: 10, fontWeight: "700", letterSpacing: 0.6, color: colors.brandPrimary },
  explanationText: { fontSize: 13, lineHeight: 19, color: colors.onSurface },

  empty: { alignItems: "center", gap: spacing.sm, paddingVertical: spacing.xl },
  emptyIcon: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.brandTertiary,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyTitle: { fontSize: 16, fontWeight: "700", color: colors.onSurface },
  emptyBody: { fontSize: 13, lineHeight: 19, color: colors.muted, textAlign: "center" },

  item: {
    backgroundColor: colors.card,
    borderRadius: radius.xxl,
    padding: spacing.md,
    alignItems: "center",
    gap: spacing.sm,
    flexDirection: "row",
    shadowColor: colors.shadow,
    shadowOpacity: 0.05,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  itemTop: { alignItems: "center", gap: spacing.sm },
  statusPill: { borderRadius: radius.pill, paddingHorizontal: 9, paddingVertical: 3 },
  statusText: { fontSize: 10, fontWeight: "700" },
  itemPrompt: { fontSize: 13, fontWeight: "600", color: colors.onSurface, lineHeight: 18 },
  itemMeta: { fontSize: 11, color: colors.muted },
} as const));
