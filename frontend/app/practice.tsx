// Practice hub: one real quick-check question, two practice modes and the list
// of subject quizzes with their best score.
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { useRouter } from "expo-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { row, txtAlign, useI18n } from "@/src/i18n";
import { makeStyles, radius, spacing, useTheme } from "@/src/theme";
import { useToast } from "@/src/toast";

type QuizSummary = {
  quiz_id: string;
  title_en: string;
  title_ar: string;
  level: string;
  subject: string;
  question_count: number;
  time_limit_seconds: number;
  best_score: number;
};

type MistakeCounts = { new: number; needs_practice: number; mastered: number; total: number };

type Question = {
  question_id: string;
  prompt_en: string;
  prompt_ar: string;
  options_en: string[];
  options_ar: string[];
};

type QuizDetail = {
  quiz_id: string;
  title_en: string;
  title_ar: string;
  subject: string;
  questions: Question[];
};

export default function PracticeScreen() {
  const { t, lang, isRTL } = useI18n();
  const { colors } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const showToast = useToast();

  const [picked, setPicked] = useState<number | null>(null);
  const [result, setResult] = useState<{ correct: boolean; correct_index: number } | null>(null);

  const quizzes = useQuery<{ quizzes: QuizSummary[] }>({
    queryKey: ["quizzes"],
    queryFn: () => api("/quizzes"),
  });

  const first = quizzes.data?.quizzes[0] ?? null;

  const mistakes = useQuery<{ counts: MistakeCounts }>({
    queryKey: ["mistakes"],
    queryFn: () => api("/mistakes"),
  });
  const openMistakes = (mistakes.data?.counts.new ?? 0) + (mistakes.data?.counts.needs_practice ?? 0);

  const detail = useQuery<QuizDetail>({
    queryKey: ["quiz", first?.quiz_id],
    queryFn: () => api(`/quizzes/${first?.quiz_id}`),
    enabled: !!first,
  });

  const question = detail.data?.questions[0] ?? null;
  const options = question ? (lang === "ar" ? question.options_ar : question.options_en) : [];

  useEffect(() => {
    setPicked(null);
    setResult(null);
  }, [question?.question_id]);

  const check = useMutation({
    mutationFn: (answerIndex: number) =>
      api<{ correct: boolean; correct_index: number }>(`/quizzes/${first?.quiz_id}/check`, {
        method: "POST",
        body: { question_id: question?.question_id, answer_index: answerIndex },
      }),
    onSuccess: (data) => setResult(data),
    onError: () => showToast(t("error_generic"), "error"),
  });

  const answer = (index: number) => {
    if (result || check.isPending) return;
    setPicked(index);
    check.mutate(index);
  };

  const withScores = (quizzes.data?.quizzes ?? []).filter((q) => q.best_score > 0);
  const avg = withScores.length
    ? Math.round(withScores.reduce((sum, q) => sum + q.best_score, 0) / withScores.length)
    : 0;

  const quizTitle = (q: QuizSummary) => (lang === "ar" && q.title_ar ? q.title_ar : q.title_en);

  const optionStyle = (index: number) => {
    if (!result) return [styles.option, { backgroundColor: colors.surfaceSecondary }];
    if (index === result.correct_index) return [styles.option, { backgroundColor: colors.brandPrimary }];
    if (index === picked) return [styles.option, { backgroundColor: colors.surfaceTertiary }];
    return [styles.option, { backgroundColor: colors.surfaceSecondary }];
  };

  const optionTextColor = (index: number) =>
    result && index === result.correct_index ? colors.onBrandPrimary : colors.onSurface;

  return (
    <View style={[styles.root, { backgroundColor: colors.surface }]} testID="practice-screen">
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
              testID="practice-back"
              onPress={() => router.back()}
              style={({ pressed }) => [styles.roundButton, pressed && { opacity: 0.85 }]}
              accessibilityRole="button"
              accessibilityLabel={t("back_to_library")}
            >
              <Ionicons name={isRTL ? "arrow-forward" : "arrow-back"} size={19} color={colors.onSurface} />
            </Pressable>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.eyebrow, txtAlign(isRTL)]}>{t("practice_hub").toUpperCase()}</Text>
              <Text style={[styles.title, txtAlign(isRTL)]}>{t("quizzes_practice")}</Text>
            </View>
          </View>

          <View style={styles.avgPill}>
            <Text style={styles.avgPillText}>
              {avg}% {t("avg_word")}
            </Text>
          </View>
        </View>

        {/* Quick check */}
        <View style={styles.quickCard}>
          <View style={[styles.quickTop, row(isRTL)]}>
            <Text style={styles.quickLabel}>
              {t("quick_check").toUpperCase()} · {(detail.data?.subject ?? first?.subject ?? "").toUpperCase()}
            </Text>
            {question ? (
              <Text style={styles.quickCount}>
                {t("question_short")}1 / {detail.data?.questions.length ?? 1}
              </Text>
            ) : null}
          </View>

          {question ? (
            <>
              <Text style={[styles.quickPrompt, txtAlign(isRTL)]}>
                {lang === "ar" && question.prompt_ar ? question.prompt_ar : question.prompt_en}
              </Text>

              <View style={{ gap: spacing.xs }}>
                {options.map((label, index) => (
                  <Pressable
                    key={`${question.question_id}-${index}`}
                    testID={`practice-option-${index}`}
                    onPress={() => answer(index)}
                    style={({ pressed }) => [optionStyle(index), row(isRTL), pressed && { opacity: 0.9 }]}
                    accessibilityRole="button"
                  >
                    <Text style={[styles.optionText, { color: optionTextColor(index), flex: 1 }]}>{label}</Text>
                    <Ionicons
                      name={
                        result && index === result.correct_index
                          ? "checkmark-circle"
                          : result && index === picked
                            ? "close-circle"
                            : "ellipse-outline"
                      }
                      size={17}
                      color={result && index === result.correct_index ? colors.onBrandPrimary : colors.muted}
                    />
                  </Pressable>
                ))}
              </View>

              {result ? (
                <Text
                  testID="practice-feedback"
                  style={[styles.feedback, { color: result.correct ? colors.success : colors.brandPrimary }]}
                >
                  {result.correct ? t("correct_feedback") : t("wrong_feedback")}
                </Text>
              ) : null}
            </>
          ) : (
            <Text style={styles.feedback}>{quizzes.isLoading ? t("loading") : t("no_quiz_yet")}</Text>
          )}
        </View>

        {/* Modes */}
        <View style={[styles.modesRow, row(isRTL)]}>
          <Pressable
            testID="practice-timed"
            onPress={() => {
              if (!first) {
                showToast(t("no_quiz_yet"), "info");
                return;
              }
              router.push(`/quiz/${first.quiz_id}?timed=1`);
            }}
            style={({ pressed }) => [styles.modeDark, pressed && { opacity: 0.9 }]}
            accessibilityRole="button"
          >
            <View style={styles.modeDarkIcon}>
              <Ionicons name="timer-outline" size={17} color={colors.brandPrimary} />
            </View>
            <View>
              <Text style={styles.modeDarkTitle}>{t("timed_quiz")}</Text>
              <Text style={styles.modeDarkSub} testID="practice-timed-sub">
                {first
                  ? `${first.question_count} ${t("questions")} · ${Math.round((first.time_limit_seconds ?? 300) / 60)} ${t("min_short")}`
                  : t("no_quiz_yet")}
              </Text>
            </View>
          </Pressable>

          <Pressable
            testID="practice-mistakes"
            onPress={() => router.push("/mistakes")}
            style={({ pressed }) => [styles.modeLight, pressed && { opacity: 0.9 }]}
            accessibilityRole="button"
          >
            <View style={styles.modeLightIcon}>
              <Ionicons name="sparkles-outline" size={17} color={colors.brandPrimary} />
            </View>
            <View>
              <Text style={styles.modeLightTitle}>{t("mistake_review")}</Text>
              <Text style={styles.modeLightSub} testID="practice-mistakes-sub">
                {openMistakes > 0 ? `${openMistakes} ${t("mn_open")}` : t("mn_all_clear")}
              </Text>
            </View>
          </Pressable>
        </View>

        {/* Subject quizzes */}
        <View style={{ gap: spacing.sm }}>
          <Text style={[styles.sectionTitle, txtAlign(isRTL)]}>{t("subject_quizzes")}</Text>

          {(quizzes.data?.quizzes ?? []).map((q) => (
            <Pressable
              key={q.quiz_id}
              testID={`practice-quiz-${q.quiz_id}`}
              onPress={() => router.push(`/quiz/${q.quiz_id}`)}
              style={({ pressed }) => [styles.quizRow, row(isRTL), pressed && { opacity: 0.9 }]}
              accessibilityRole="button"
            >
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[styles.quizTitle, txtAlign(isRTL)]} numberOfLines={2}>
                  {quizTitle(q)}
                </Text>
                <Text style={[styles.quizMeta, txtAlign(isRTL)]}>
                  {q.question_count} {t("questions")} ·{" "}
                  {q.best_score > 0 ? `${t("best_word")} ${q.best_score}%` : t("new_badge")}
                </Text>
              </View>
              <View
                style={[
                  styles.startPill,
                  { backgroundColor: q.best_score >= 80 ? colors.brandPrimary : colors.surfaceSecondary },
                ]}
              >
                <Text
                  style={[
                    styles.startPillText,
                    { color: q.best_score >= 80 ? colors.onBrandPrimary : colors.onSurface },
                  ]}
                >
                  {t("start_label")}
                </Text>
              </View>
            </Pressable>
          ))}

          {!quizzes.isLoading && (quizzes.data?.quizzes ?? []).length === 0 ? (
            <Text style={styles.feedback}>{t("no_quizzes")}</Text>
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
  title: { fontSize: 24, fontWeight: "600", color: colors.onSurface, lineHeight: 30 },
  avgPill: {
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
  avgPillText: { fontSize: 12, fontWeight: "700", color: colors.brandPrimary },

  quickCard: {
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
  quickTop: { alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  quickLabel: { fontSize: 10, fontWeight: "700", letterSpacing: 0.6, color: colors.brandPrimary },
  quickCount: { fontSize: 11, color: colors.muted },
  quickPrompt: { fontSize: 20, fontWeight: "500", color: colors.onSurface, lineHeight: 26 },
  option: { borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: 10, alignItems: "center", gap: spacing.sm },
  optionText: { fontSize: 13 },
  feedback: { fontSize: 12, color: colors.muted, lineHeight: 17 },

  modesRow: { alignItems: "stretch", gap: spacing.sm },
  modeDark: {
    flex: 1,
    backgroundColor: colors.focalButton,
    borderRadius: radius.xxl,
    padding: spacing.md,
    gap: spacing.sm,
    justifyContent: "space-between",
    minHeight: 108,
  },
  modeDarkIcon: {
    width: 32,
    height: 32,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  modeDarkTitle: { fontSize: 13, fontWeight: "700", color: colors.onFocalButton },
  modeDarkSub: { fontSize: 11, color: colors.onFocalButton, opacity: 0.75, marginTop: 1 },
  modeLight: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: radius.xxl,
    padding: spacing.md,
    gap: spacing.sm,
    justifyContent: "space-between",
    minHeight: 108,
    shadowColor: colors.shadow,
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  modeLightIcon: {
    width: 32,
    height: 32,
    borderRadius: radius.sm,
    backgroundColor: colors.brandTertiary,
    alignItems: "center",
    justifyContent: "center",
  },
  modeLightTitle: { fontSize: 13, fontWeight: "700", color: colors.onSurface },
  modeLightSub: { fontSize: 11, color: colors.muted, marginTop: 1 },

  sectionTitle: { fontSize: 15, fontWeight: "700", color: colors.onSurface },
  quizRow: {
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
  quizTitle: { fontSize: 13, fontWeight: "700", color: colors.onSurface },
  quizMeta: { fontSize: 11, color: colors.muted, marginTop: 2 },
  startPill: { paddingHorizontal: spacing.md, paddingVertical: 5, borderRadius: radius.pill },
  startPillText: { fontSize: 11, fontWeight: "700" },
} as const));
