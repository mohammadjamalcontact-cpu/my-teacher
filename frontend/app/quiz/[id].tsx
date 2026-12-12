// Quiz player: one question at a time, instant feedback, celebratory summary.
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Modal, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { PrimaryButton, ProgressBar } from "@/src/components/ui";
import { row, txtAlign, useI18n } from "@/src/i18n";
import { useToast } from "@/src/toast";
import { makeStyles, radius, spacing, useTheme } from "@/src/theme";

type Question = { question_id: string; prompt_en: string; prompt_ar: string; options_en: string[]; options_ar: string[] };
type Quiz = { quiz_id: string; title_en: string; title_ar: string; subject: string; level: string; questions: Question[] };
type SubmitResult = { score: number; total: number; points_earned: number; timed_out?: boolean };
type TimedSession = { session_id: string; seconds_left: number; time_limit_seconds: number };

function clock(seconds: number) {
  const safe = Math.max(0, seconds);
  const minutes = Math.floor(safe / 60);
  return `${minutes}:${String(safe % 60).padStart(2, "0")}`;
}

export default function QuizScreen() {
  const { id, timed } = useLocalSearchParams<{ id: string; timed?: string }>();
  const isTimed = timed === "1" || timed === "true";
  const { t, lang, isRTL } = useI18n();
  const { colors } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const queryClient = useQueryClient();

  const quiz = useQuery<Quiz>({ queryKey: ["quiz", id], queryFn: () => api(`/quizzes/${id}`), enabled: !!id });

  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [revealed, setRevealed] = useState(false);
  const [showSummary, setShowSummary] = useState(false);
  const [result, setResult] = useState<SubmitResult | null>(null);
  const [session, setSession] = useState<TimedSession | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const startedRef = useRef(false);
  const autoSubmittedRef = useRef(false);

  useEffect(() => {
    setIndex(0);
    setAnswers({});
    setRevealed(false);
    setShowSummary(false);
    setResult(null);
    setSession(null);
    setSecondsLeft(null);
    startedRef.current = false;
    autoSubmittedRef.current = false;
  }, [id, isTimed]);

  const submit = useMutation({
    mutationFn: () =>
      api<SubmitResult>(`/quizzes/${id}/submit`, {
        method: "POST",
        body: {
          answers: Object.entries(answers).map(([question_id, answer_index]) => ({ question_id, answer_index })),
          session_id: session?.session_id,
        },
      }),
    onSuccess: (res) => {
      setResult(res);
      setShowSummary(true);
      setSecondsLeft(null);
      queryClient.invalidateQueries({ queryKey: ["progress"] });
      queryClient.invalidateQueries({ queryKey: ["quizzes"] });
      queryClient.invalidateQueries({ queryKey: ["mistakes"] });
    },
    onError: () => toast(t("error_generic"), "error"),
  });

  // A timed run gets its deadline from the server. The phone only shows it.
  const startTimed = useMutation({
    mutationFn: () => api<TimedSession>(`/quizzes/${id}/start`, { method: "POST" }),
    onSuccess: (res) => {
      setSession(res);
      setSecondsLeft(res.seconds_left);
    },
    onError: () => toast(t("error_generic"), "error"),
  });

  useEffect(() => {
    if (!isTimed || !id || startedRef.current) return;
    startedRef.current = true;
    startTimed.mutate();
  }, [isTimed, id]);

  useEffect(() => {
    if (!session) return;
    const timer = setInterval(() => setSecondsLeft((value) => (value === null ? value : Math.max(0, value - 1))), 1000);
    return () => clearInterval(timer);
  }, [session?.session_id]);

  // At zero the app submits at once. The server rejects anything past the deadline.
  useEffect(() => {
    if (!isTimed || secondsLeft !== 0 || autoSubmittedRef.current || showSummary) return;
    autoSubmittedRef.current = true;
    submit.mutate();
  }, [secondsLeft, showSummary, isTimed]);

  if (quiz.isLoading || !quiz.data) {
    return (
      <View style={[styles.root, { backgroundColor: colors.surface, paddingTop: insets.top + spacing.xl, alignItems: "center" }]}>
        <Text style={{ color: colors.muted }}>{t("loading")}</Text>
      </View>
    );
  }

  const data = quiz.data;
  const qtitle = lang === "ar" && data.title_ar ? data.title_ar : data.title_en;
  const q = data.questions[index];
  const prompt = lang === "ar" ? q.prompt_ar : q.prompt_en;
  const options = lang === "ar" && q.options_ar?.length ? q.options_ar : q.options_en;
  const correctIndex = (q as any).correct_index as number | undefined;
  const selected = answers[q.question_id];
  const isLast = index === data.questions.length - 1;
  const pct = result ? Math.round((result.score / Math.max(result.total, 1)) * 100) : 0;

  const choose = (i: number) => {
    if (revealed) return;
    setAnswers((prev) => ({ ...prev, [q.question_id]: i }));
    setRevealed(true);
  };

  const next = () => {
    if (isLast) submit.mutate();
    else {
      setIndex((i) => i + 1);
      setRevealed(false);
    }
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.surface }]} testID="quiz-screen">
      {/* Header */}
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <Pressable testID="quiz-back-button" onPress={() => router.back()} hitSlop={8} style={styles.backButton}>
          <Ionicons name={isRTL ? "chevron-forward" : "chevron-back"} size={24} color={colors.onSurface} />
        </Pressable>
        <Text style={[styles.headerTitle, txtAlign(isRTL)]} numberOfLines={1}>
          {qtitle}
        </Text>
        {isTimed && secondsLeft !== null ? (
          <View style={[styles.timerChip, row(isRTL)]} testID="quiz-timer">
            <Ionicons name="timer-outline" size={15} color={colors.brandPrimary} />
            <Text style={styles.timerText}>{clock(secondsLeft)}</Text>
          </View>
        ) : (
          <View style={styles.backButton} />
        )}
      </View>

      <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg }}>
        <View style={{ gap: spacing.sm }}>
          <Text style={[styles.counter, txtAlign(isRTL)]} testID="quiz-progress-counter">
            {t("question")} {index + 1} {t("of")} {data.questions.length}
          </Text>
          <ProgressBar progress={((index + 1) / data.questions.length) * 100} />
        </View>

        <View style={styles.questionCard}>
          <Text style={[styles.prompt, txtAlign(isRTL)]}>{prompt}</Text>
        </View>

        <View style={{ gap: spacing.sm }}>
          {options.map((opt, i) => {
            const chosen = selected === i;
            const isCorrect = revealed && correctIndex !== undefined && i === correctIndex;
            const isWrong = revealed && chosen && correctIndex !== undefined && i !== correctIndex;
            return (
              <Pressable
                key={i}
                testID={`quiz-option-${index}-${i}`}
                onPress={() => choose(i)}
                disabled={revealed}
                style={[
                  styles.option,
                  chosen && !revealed && styles.optionChosen,
                  isCorrect && styles.optionCorrect,
                  isWrong && styles.optionWrong,
                ]}
              >
                <View style={[styles.letter, (chosen || isCorrect || isWrong) && styles.letterActive]}>
                  <Text style={styles.letterText}>{String.fromCharCode(65 + i)}</Text>
                </View>
                <Text style={[styles.optionText, txtAlign(isRTL)]}>{opt}</Text>
                {isCorrect ? <Ionicons name="checkmark-circle" size={20} color={colors.onSuccess} /> : null}
                {isWrong ? <Ionicons name="close-circle" size={20} color={colors.error} /> : null}
              </Pressable>
            );
          })}
        </View>

        {revealed ? (
          <View
            style={[
              styles.feedback,
              selected === correctIndex ? { backgroundColor: colors.success } : { backgroundColor: colors.error },
            ]}
            testID="quiz-feedback"
          >
            <Text
              style={[
                styles.feedbackText,
                { color: selected === correctIndex ? colors.onSuccess : colors.onError },
              ]}
            >
              {selected === correctIndex ? t("correct") : t("incorrect")}
            </Text>
          </View>
        ) : null}
      </ScrollView>

      {/* Sticky next bar */}
      <View style={[styles.bottomBar, { paddingBottom: insets.bottom + spacing.md }]}>
        <PrimaryButton
          label={isLast ? t("finish") : t("next")}
          onPress={next}
          disabled={!revealed}
          loading={submit.isPending}
          testID="quiz-next-button"
        />
      </View>

      {/* Summary modal */}
      <Modal visible={showSummary} transparent animationType="fade">
        <View style={styles.summaryBackdrop}>
          <View style={styles.summaryCard} testID="quiz-summary">
            <View style={[styles.scoreRing, { backgroundColor: pct >= 70 ? colors.success : pct >= 40 ? colors.warning : colors.error }]} testID="quiz-score-ring">
              <Text style={[styles.scoreText, { color: pct >= 70 ? colors.onSuccess : pct >= 40 ? colors.onWarning : colors.onError }]}>{pct}%</Text>
            </View>
            <Text style={styles.summaryTitle}>
              {result?.timed_out ? t("quiz_time_up_title") : t("quiz_complete_title")}
            </Text>
            <Text style={styles.summaryScore} testID="quiz-summary-score">
              {result?.score} / {result?.total}
            </Text>
            {result?.timed_out ? (
              <Text style={styles.summaryNote} testID="quiz-time-up-note">
                {t("quiz_time_up_body")}
              </Text>
            ) : null}
            <View style={[styles.pointsChip, row(isRTL)]}>
              <Ionicons name="star" size={14} color={colors.warning} />
              <Text style={styles.pointsText}>
                +{result?.points_earned} {t("points_earned")}
              </Text>
            </View>
            <View style={{ gap: spacing.sm, alignSelf: "stretch", marginTop: spacing.md }}>
              {result?.timed_out ? null : (
                <PrimaryButton
                  label={t("retry_quiz")}
                  variant="outline"
                  testID="quiz-retry-button"
                  onPress={() => {
                    setIndex(0);
                    setAnswers({});
                    setRevealed(false);
                    setShowSummary(false);
                    setResult(null);
                    autoSubmittedRef.current = false;
                    if (isTimed) {
                      setSession(null);
                      setSecondsLeft(null);
                      startedRef.current = true;
                      startTimed.mutate();
                    }
                  }}
                />
              )}
              <PrimaryButton
                label={t("done")}
                testID="quiz-done-button"
                onPress={() => {
                  setShowSummary(false);
                  router.back();
                }}
              />
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  root: { flex: 1 },
  header: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.lg, paddingBottom: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.divider },
  backButton: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surfaceTertiary, alignItems: "center", justifyContent: "center" },
  headerTitle: { flex: 1, fontSize: 16, fontWeight: "800", color: colors.onSurface, textAlign: "center" },
  counter: { fontSize: 13, fontWeight: "700", color: colors.muted },
  questionCard: {
    backgroundColor: colors.brandTertiary,
    borderRadius: radius.md,
    padding: spacing.lg,
  },
  prompt: { fontSize: 18, fontWeight: "700", color: colors.onSurface, lineHeight: 26 },
  option: {
    minHeight: 56,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.md,
  },
  optionChosen: { borderColor: colors.brandPrimary, backgroundColor: colors.brandTertiary },
  optionCorrect: { borderColor: colors.success, backgroundColor: colors.success },
  optionWrong: { borderColor: colors.error, backgroundColor: colors.error },
  letter: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.surfaceTertiary,
    alignItems: "center",
    justifyContent: "center",
  },
  letterActive: { backgroundColor: "rgba(255,255,255,0.3)" },
  letterText: { fontWeight: "800", fontSize: 13, color: colors.onSurface },
  optionText: { flex: 1, fontSize: 15, fontWeight: "600", color: colors.onSurface },
  feedback: { borderRadius: radius.sm, padding: spacing.md, alignItems: "center" },
  feedbackText: { fontWeight: "800", fontSize: 14 },
  bottomBar: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: spacing.lg, paddingTop: spacing.md, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.divider },
  summaryBackdrop: { flex: 1, backgroundColor: "rgba(31,28,24,0.55)", alignItems: "center", justifyContent: "center", padding: spacing.xl },
  summaryCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.xl,
    alignItems: "center",
    gap: spacing.sm,
    width: "100%",
  },
  scoreRing: {
    width: 96,
    height: 96,
    borderRadius: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  scoreText: { fontSize: 26, fontWeight: "800" },
  summaryTitle: { fontSize: 20, fontWeight: "800", color: colors.onSurface, textAlign: "center" },
  summaryNote: { fontSize: 13, lineHeight: 19, color: colors.muted, textAlign: "center" },
  timerChip: {
    alignItems: "center",
    gap: 5,
    paddingHorizontal: spacing.sm + 2,
    height: 34,
    borderRadius: radius.pill,
    backgroundColor: colors.brandTertiary,
  },
  timerText: { fontSize: 13, fontWeight: "800", color: colors.brandPrimary },
  summaryScore: { fontSize: 15, color: colors.muted },
  pointsChip: { backgroundColor: colors.surfaceTertiary, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 6, gap: 6, alignItems: "center" },
  pointsText: { color: colors.onSurface, fontWeight: "700", fontSize: 13 },
} as const));
