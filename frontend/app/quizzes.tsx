// Quizzes list: all practice quizzes with best scores.
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { EmptyState, ErrorState, SkeletonCard } from "@/src/components/ui";
import { row, txtAlign, useI18n } from "@/src/i18n";
import { makeStyles, radius, spacing, useTheme } from "@/src/theme";

type QuizSummary = {
  quiz_id: string;
  title_en: string;
  title_ar: string;
  level: string;
  subject: string;
  question_count: number;
  best_score: number;
};

export default function QuizzesScreen() {
  const { t, lang, isRTL } = useI18n();
  const { colors } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const quizzes = useQuery<{ quizzes: QuizSummary[] }>({
    queryKey: ["quizzes"],
    queryFn: () => api("/quizzes"),
  });

  const title = (q: QuizSummary) => (lang === "ar" && q.title_ar ? q.title_ar : q.title_en);

  return (
    <View style={[styles.root, { backgroundColor: colors.surface }]} testID="quizzes-screen">
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <Pressable testID="quizzes-back-button" onPress={() => router.back()} hitSlop={8} style={styles.backButton}>
          <Ionicons name={isRTL ? "chevron-forward" : "chevron-back"} size={24} color={colors.onSurface} />
        </Pressable>
        <Text style={[styles.headerTitle, txtAlign(isRTL)]}>{t("quizzes")}</Text>
        <View style={styles.backButton} />
      </View>

      {quizzes.isLoading ? (
        <View style={{ padding: spacing.lg, gap: spacing.md }}>
          <SkeletonCard height={88} />
          <SkeletonCard height={88} />
          <SkeletonCard height={88} />
        </View>
      ) : quizzes.isError ? (
        <ErrorState message={t("error_generic")} onRetry={() => quizzes.refetch()} testID="quizzes-error" />
      ) : (quizzes.data?.quizzes.length ?? 0) === 0 ? (
        <EmptyState icon="checkbox" title={t("no_quizzes")} message={t("no_quizzes_sub")} testID="quizzes-empty" />
      ) : (
        <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: insets.bottom + spacing.xl, gap: spacing.md }}>
          {quizzes.data?.quizzes.map((q) => (
            <Pressable
              key={q.quiz_id}
              testID={`quizzes-open-${q.quiz_id}`}
              onPress={() => router.push(`/quiz/${q.quiz_id}`)}
              style={({ pressed }) => [styles.card, row(isRTL), pressed && { opacity: 0.9 }]}
            >
              <View style={[styles.iconBox, { backgroundColor: q.best_score >= 70 ? colors.success : colors.brandTertiary }]}>
                <Ionicons name={q.best_score >= 70 ? "checkmark" : "checkbox"} size={20} color={q.best_score >= 70 ? colors.onSuccess : colors.brandPrimary} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[styles.cardTitle, txtAlign(isRTL)]} numberOfLines={1}>
                  {title(q)}
                </Text>
                <Text style={[styles.cardMeta, txtAlign(isRTL)]}>
                  {q.subject} · {t(q.level)} · {q.question_count} {t("questions")}
                </Text>
                {q.best_score ? (
                  <Text style={[styles.bestScore, txtAlign(isRTL)]} testID={`quizzes-best-${q.quiz_id}`}>
                    {t("best_score")}: {q.best_score}%
                  </Text>
                ) : null}
              </View>
              <Ionicons name={isRTL ? "chevron-back" : "chevron-forward"} size={18} color={colors.muted} />
            </Pressable>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  root: { flex: 1 },
  header: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.lg, paddingBottom: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.divider },
  backButton: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surfaceTertiary, alignItems: "center", justifyContent: "center" },
  headerTitle: { flex: 1, fontSize: 18, fontWeight: "800", color: colors.onSurface, textAlign: "center" },
  card: { alignItems: "center", gap: spacing.md, backgroundColor: colors.surfaceSecondary, borderRadius: radius.md, borderWidth: 1, borderColor: colors.divider, padding: spacing.md },
  iconBox: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  cardTitle: { fontSize: 15, fontWeight: "800", color: colors.onSurface },
  cardMeta: { fontSize: 12, color: colors.muted },
  bestScore: { fontSize: 12, color: colors.success, fontWeight: "700", marginTop: 2 },
} as const));
