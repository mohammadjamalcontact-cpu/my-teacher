// Study progress: completion ring, metrics, study goals and milestones.
// Progress numbers come from the API; goals are kept on the device.
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle } from "react-native-svg";

import { api } from "@/src/api";
import { useAuth } from "@/src/auth";
import { makeStyles, radius, spacing, useTheme } from "@/src/theme";
import { row, txtAlign, useI18n } from "@/src/i18n";
import { useToast } from "@/src/toast";
import { storage } from "@/src/utils/storage";

type SubjectStat = { subject: string; done: number; total: number };

type Progress = {
  user: { name: string };
  points: number;
  streak_count: number;
  completed_count: number;
  total_lessons: number;
  quizzes_mastered?: number;
  subjects?: SubjectStat[];
};

type Milestone = {
  key: string;
  icon: string;
  title: string;
  sub: string;
  earned: boolean;
  value: number;
  need: number;
  unit: string;
  unitPlural: string;
};

type Goal = { id: string; title: string; subject: string; target: number };

const RING = 176;
const STROKE = 14;
const R = (RING - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * R;

const GOAL_SUBJECTS = ["Arabic", "Math", "Science"];

export default function ProgressScreen() {
  const { t, lang, isRTL, setLang } = useI18n();
  const { colors } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const showToast = useToast();
  const { user } = useAuth();

  const [tab, setTab] = useState<"progress" | "milestones">("progress");
  const [selected, setSelected] = useState("");
  const [goals, setGoals] = useState<Goal[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [goalTitle, setGoalTitle] = useState("");
  const [goalSubject, setGoalSubject] = useState(GOAL_SUBJECTS[0]);
  const [goalTarget, setGoalTarget] = useState("3");

  const goalsKey = `study_goals_${user?.user_id ?? "guest"}`;

  const progress = useQuery<Progress>({
    queryKey: ["progress"],
    queryFn: () => api("/users/me/progress"),
  });

  useEffect(() => {
    storage.getItem<string>(goalsKey, "").then((raw) => {
      if (!raw) return;
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setGoals(parsed as Goal[]);
      } catch {
        // bad data on the device: start empty
      }
    });
  }, [goalsKey]);

  const saveGoals = (next: Goal[]) => {
    setGoals(next);
    storage.setItem(goalsKey, JSON.stringify(next));
  };

  const subjects = progress.data?.subjects ?? [];
  const totalLessons = progress.data?.total_lessons ?? 0;
  const totalDone = progress.data?.completed_count ?? 0;
  const active = subjects.find((s) => s.subject === selected);
  const done = active ? active.done : totalDone;
  const total = active ? active.total : totalLessons;
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;
  const name = progress.data?.user.name ?? user?.name ?? "";
  const points = progress.data?.points ?? 0;
  const streak = progress.data?.streak_count ?? 0;
  const confirmed = progress.data?.completed_count ?? 0;

  const shareText = `${pct}% — ${done} ${t("of")} ${total} ${t("lessons_word")}, ${points} ${t("points")}`;

  const onShare = async () => {
    try {
      await Share.share({ message: shareText });
    } catch {
      showToast(shareText, "info");
    }
  };

  const submitGoal = () => {
    const title = goalTitle.trim();
    const target = Math.max(1, Math.min(30, parseInt(goalTarget, 10) || 1));
    if (!title) return;
    saveGoals([
      ...goals,
      { id: `${Date.now()}`, title, subject: goalSubject, target },
    ]);
    setGoalTitle("");
    setGoalTarget("3");
    setModalOpen(false);
    showToast(t("goal_saved"), "success");
  };

  const chip = (key: string, label: string, on: boolean, onPress: () => void, testID: string) => (
    <Pressable
      key={key}
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      style={({ pressed }) => [styles.subjectChip, on && styles.subjectChipOn, pressed && { opacity: 0.85 }]}
    >
      <Text style={[styles.subjectChipText, on && { color: colors.onFocalButton }]}>{label}</Text>
    </Pressable>
  );

  // The first subject with lessons drives the "starter" milestone.
  const starter = subjects.find((s) => s.subject === "Arabic") ?? subjects[0] ?? null;
  const starterTitle = starter
    ? lang === "ar"
      ? `${t("starter_word")} ${starter.subject}`
      : `${starter.subject} ${t("starter_word")}`
    : `${t("starter_word")}`;
  const quizzesMastered = progress.data?.quizzes_mastered ?? 0;

  const milestones: Milestone[] = [
    {
      key: "streak",
      icon: "flame",
      title: t("milestone_streak"),
      sub: t("milestone_streak_sub"),
      earned: streak >= 1,
      value: Math.min(streak, 1),
      need: 1,
      unit: t("unit_day"),
      unitPlural: t("unit_day"),
    },
    {
      key: "points",
      icon: "star",
      title: t("milestone_points_title"),
      sub: t("milestone_points_sub2"),
      earned: points >= 10,
      value: Math.min(points, 10),
      need: 10,
      unit: t("unit_point"),
      unitPlural: t("points"),
    },
    {
      key: "starter",
      icon: "language",
      title: starterTitle,
      sub: starter
        ? `${t("milestone_starter_sub")} • ${starter.done} ${t("of")} ${starter.total}`
        : t("milestone_starter_sub"),
      earned: !!starter && starter.total > 0 && starter.done >= starter.total,
      value: starter ? starter.done : 0,
      need: starter && starter.total > 0 ? starter.total : 1,
      unit: t("unit_lesson"),
      unitPlural: t("lessons_word"),
    },
    {
      key: "quizzes",
      icon: "help-circle",
      title: t("milestone_quiz_title"),
      sub: t("milestone_quiz_sub"),
      earned: quizzesMastered >= 3,
      value: Math.min(quizzesMastered, 3),
      need: 3,
      unit: t("unit_quiz"),
      unitPlural: t("quiz_word"),
    },
  ];

  const earnedCount = milestones.filter((m) => m.earned).length;
  const next = milestones.find((m) => !m.earned) ?? null;
  const nextPct = next ? Math.min(100, Math.round((next.value / next.need) * 100)) : 100;
  const nextLeft = next ? Math.max(1, next.need - next.value) : 0;
  const nextText = next
    ? lang === "ar"
      ? `أكمل ${nextLeft} ${nextLeft === 1 ? next.unit : next.unitPlural} لفتح ${t("badge_word")} ${next.title}`
      : `${nextLeft} more ${nextLeft === 1 ? next.unit : next.unitPlural} to unlock your ${next.title} ${t("badge_word")}.`
    : "";

  return (
    <View style={[styles.root, { backgroundColor: colors.surface }]} testID="progress-screen">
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
              testID="progress-back"
              onPress={() => router.back()}
              style={({ pressed }) => [styles.iconButton, pressed && { opacity: 0.85 }]}
              accessibilityRole="button"
              accessibilityLabel={t("back_to_home")}
            >
              <Ionicons name={isRTL ? "arrow-forward" : "arrow-back"} size={20} color={colors.onSurface} />
            </Pressable>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.eyebrow, txtAlign(isRTL)]}>{t("back_to_home")}</Text>
              <Text style={[styles.headline, txtAlign(isRTL)]} numberOfLines={1}>
                {t("progress_title")}
              </Text>
              <Text style={[styles.greeting, txtAlign(isRTL)]} numberOfLines={1}>
                {t("great_work")}, {name}
              </Text>
            </View>
          </View>

          <View style={[styles.headerActions, row(isRTL)]}>
            <Pressable
              testID="progress-lang-toggle"
              onPress={() => setLang(lang === "en" ? "ar" : "en")}
              style={({ pressed }) => [styles.langChip, pressed && { opacity: 0.85 }]}
              accessibilityRole="button"
            >
              <Text style={styles.langChipText}>{lang === "en" ? "عربي" : "EN"}</Text>
            </Pressable>
            <Pressable
              testID="progress-notifications-button"
              onPress={() => router.push("/notifications")}
              style={({ pressed }) => [styles.iconButton, pressed && { opacity: 0.85 }]}
              accessibilityRole="button"
              accessibilityLabel={t("notifications")}
            >
              <Ionicons name="notifications" size={20} color={colors.onSurface} />
            </Pressable>
          </View>
        </View>

        {/* Segmented tabs */}
        <View style={[styles.segment, row(isRTL)]}>
          {(["progress", "milestones"] as const).map((key) => {
            const on = tab === key;
            return (
              <Pressable
                key={key}
                testID={`progress-tab-${key}`}
                onPress={() => setTab(key)}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                style={[styles.segmentItem, on && styles.segmentItemOn]}
              >
                <Text style={[styles.segmentText, on && { color: colors.onSurface, fontWeight: "700" }]}>
                  {key === "progress" ? t("tab_progress") : t("tab_milestones")}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {tab === "progress" ? (
          <>
            {/* Ring card */}
            <View style={styles.card}>
              <View style={[styles.cardHeader, row(isRTL)]}>
                <Text style={[styles.cardTitle, txtAlign(isRTL)]}>{t("total_progress")}</Text>
                <Pressable
                  testID="progress-share"
                  onPress={onShare}
                  style={({ pressed }) => [styles.softPill, row(isRTL), pressed && { opacity: 0.85 }]}
                  accessibilityRole="button"
                >
                  <Text style={styles.softPillText}>{t("share")}</Text>
                  <Ionicons name="share-outline" size={13} color={colors.onSurfaceSecondary} />
                </Pressable>
              </View>

              <View style={styles.ringBox}>
                <Svg width={RING} height={RING} style={{ transform: [{ rotate: "-90deg" }] }}>
                  <Circle
                    cx={RING / 2}
                    cy={RING / 2}
                    r={R}
                    stroke={colors.surfaceTertiary}
                    strokeWidth={STROKE}
                    fill="none"
                  />
                  <Circle
                    cx={RING / 2}
                    cy={RING / 2}
                    r={R}
                    stroke={colors.brandPrimary}
                    strokeWidth={STROKE}
                    fill="none"
                    strokeDasharray={`${CIRCUMFERENCE}`}
                    strokeDashoffset={CIRCUMFERENCE - (pct / 100) * CIRCUMFERENCE}
                    strokeLinecap="round"
                  />
                </Svg>
                <View style={styles.ringCenter} pointerEvents="none">
                  <Text style={styles.ringPercent} testID="progress-percent">
                    {pct}%
                  </Text>
                  <Text style={styles.ringLabel}>
                    {done} {t("of")} {total} {t("lessons_word")}
                  </Text>
                </View>
              </View>

              <Text style={[styles.statement, txtAlign(isRTL)]}>
                {t("statement_earned")} <Text style={styles.statementStrong}>{points} {t("points")}</Text>{" "}
                {t("statement_finished")} <Text style={styles.statementStrong}>{done} {t("lessons_word")}</Text>.
              </Text>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={[styles.chipsRow, { justifyContent: "center" }]}
                style={{ flexGrow: 0 }}
              >
                {chip("all", t("all"), selected === "", () => setSelected(""), "progress-subject-all")}
                {subjects.map((s) =>
                  chip(s.subject, s.subject, selected === s.subject, () => setSelected(s.subject), `progress-subject-${s.subject.toLowerCase()}`),
                )}
              </ScrollView>

              <View style={[styles.cardFooter, row(isRTL)]}>
                <Pressable
                  testID="progress-log-lesson"
                  onPress={() => router.push("/library")}
                  style={({ pressed }) => [styles.primaryPill, pressed && { opacity: 0.9 }]}
                  accessibilityRole="button"
                >
                  <Ionicons name="add-circle-outline" size={16} color={colors.onFocalButton} />
                  <Text style={styles.primaryPillText}>{t("log_lesson")}</Text>
                </Pressable>
                <Pressable
                  testID="progress-add-goal"
                  onPress={() => setModalOpen(true)}
                  style={({ pressed }) => [styles.secondaryPill, pressed && { opacity: 0.9 }]}
                  accessibilityRole="button"
                >
                  <Ionicons name="add" size={16} color={colors.onSurface} />
                  <Text style={styles.secondaryPillText}>{t("add_goal")}</Text>
                </Pressable>
              </View>
            </View>

            {/* Metrics */}
            <View style={[styles.metricsRow, row(isRTL)]}>
              <View style={styles.metricCard}>
                <Ionicons name="flame" size={18} color={colors.brandPrimary} />
                <View>
                  <Text style={styles.metricValue}>{streak}</Text>
                  <Text style={styles.metricLabel}>{t("streak")}</Text>
                </View>
              </View>
              <View style={styles.metricCard}>
                <Ionicons name="star" size={18} color={colors.brandPrimary} />
                <View>
                  <Text style={styles.metricValue} testID="progress-points">
                    {points}
                  </Text>
                  <Text style={styles.metricLabel}>{t("points")}</Text>
                </View>
              </View>
              <View style={styles.metricCard}>
                <Ionicons name="checkmark-done" size={18} color={colors.muted} />
                <View>
                  <Text style={styles.metricValue} testID="progress-lessons">
                    {confirmed}
                  </Text>
                  <Text style={styles.metricLabel} numberOfLines={1}>
                    {t("lessons_done")}
                  </Text>
                </View>
              </View>
            </View>

            {/* Study goals */}
            <View style={{ gap: spacing.sm }}>
              <View style={[styles.sectionRow, row(isRTL)]}>
                <Text style={[styles.sectionTitle, txtAlign(isRTL)]}>{t("study_goals")}</Text>
                <Pressable
                  testID="progress-section-new-goal"
                  onPress={() => setModalOpen(true)}
                  style={({ pressed }) => [styles.softPill, row(isRTL), pressed && { opacity: 0.85 }]}
                  accessibilityRole="button"
                >
                  <Ionicons name="add" size={13} color={colors.onSurface} />
                  <Text style={styles.softPillText}>{t("new_goal")}</Text>
                </Pressable>
              </View>

              {goals.length === 0 ? (
                <View style={styles.emptyGoals}>
                  <Text style={styles.emptyTitle}>{t("no_goals")}</Text>
                  <Text style={styles.emptyBody}>{t("no_goals_sub")}</Text>
                </View>
              ) : (
                goals.map((g) => (
                  <View key={g.id} style={[styles.goalCard, row(isRTL)]}>
                    <View style={[styles.goalLeft, row(isRTL)]}>
                      <View style={styles.goalIcon}>
                        <Ionicons name="flag" size={16} color={colors.brandPrimary} />
                      </View>
                      <View style={{ flexShrink: 1 }}>
                        <Text style={[styles.goalTitle, txtAlign(isRTL)]} numberOfLines={1}>
                          {g.title}
                        </Text>
                        <Text style={[styles.goalSub, txtAlign(isRTL)]} numberOfLines={1}>
                          {g.subject} • {t("custom_goal")}
                        </Text>
                      </View>
                    </View>
                    <View style={styles.goalBadge}>
                      <Text style={styles.goalBadgeText}>
                        0 / {g.target}
                      </Text>
                    </View>
                  </View>
                ))
              )}
            </View>
          </>
        ) : (
          <>
            {/* Featured milestone card */}
            <View style={styles.heroWrap}>
              <View style={styles.trophyBadge} accessibilityLabel={`${earnedCount} ${t("milestones_word")}`}>
                <Ionicons name="trophy" size={14} color={colors.onBrandPrimary} />
                <Text style={styles.trophyText}>{earnedCount}</Text>
              </View>

              <View style={styles.heroCard}>
                <View style={styles.heroBadge}>
                  <Ionicons name="ribbon" size={10} color={colors.brandPrimary} />
                  <Text style={styles.heroBadgeText}>{t("tab_milestones")}</Text>
                </View>

                <Text style={styles.heroTitle}>
                  {t("unlocked")}{" "}
                  <Text style={styles.heroUnderline}>
                    {earnedCount} {t("milestones_word")}
                  </Text>
                </Text>

                {next ? <Text style={styles.heroDesc}>{nextText}</Text> : null}

                {next ? (
                  <View style={{ width: "100%", gap: spacing.xs }}>
                    <View style={styles.nextRow}>
                      <Text style={styles.nextLabel}>{t("next_badge")}</Text>
                      <Text style={styles.nextPct}>{nextPct}%</Text>
                    </View>
                    <View style={styles.track}>
                      <View style={[styles.trackFill, { width: `${nextPct}%` }]} />
                    </View>
                  </View>
                ) : null}
              </View>
            </View>

            {/* All milestones */}
            <View style={{ gap: spacing.sm }}>
              <View style={[styles.sectionRow, row(isRTL)]}>
                <Text style={[styles.sectionTitle, txtAlign(isRTL)]}>{t("milestones_all")}</Text>
                <Text style={styles.countLabel}>
                  {earnedCount} {t("of")} {milestones.length} {t("earned_word")}
                </Text>
              </View>

              {milestones.map((m) => (
                <View key={m.key} style={[styles.goalCard, row(isRTL)]}>
                  <View style={[styles.goalLeft, row(isRTL)]}>
                    <View
                      style={[
                        styles.goalIcon,
                        m.earned && { backgroundColor: colors.brandPrimary },
                      ]}
                    >
                      <Ionicons
                        name={m.icon as any}
                        size={18}
                        color={m.earned ? colors.onBrandPrimary : colors.muted}
                      />
                    </View>
                    <View style={{ flexShrink: 1 }}>
                      <Text style={[styles.goalTitle, txtAlign(isRTL)]} numberOfLines={1}>
                        {m.title}
                      </Text>
                      <Text style={[styles.goalSub, txtAlign(isRTL)]} numberOfLines={2}>
                        {m.sub}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.goalBadge}>
                    <Text
                      style={[
                        styles.goalBadgeText,
                        m.earned && { color: colors.brandPrimary },
                      ]}
                    >
                      {m.earned
                        ? t("earned")
                        : m.value > 0
                          ? t("in_progress")
                          : `${m.value} / ${m.need}`}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          </>
        )}
      </ScrollView>

      {/* Add goal sheet */}
      <Modal visible={modalOpen} transparent animationType="fade" onRequestClose={() => setModalOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={[styles.cardHeader, row(isRTL)]}>
              <Text style={[styles.modalTitle, txtAlign(isRTL)]}>{t("add_goal_title")}</Text>
              <Pressable
                testID="progress-close-goal"
                onPress={() => setModalOpen(false)}
                style={styles.closeButton}
                accessibilityRole="button"
                accessibilityLabel={t("cancel")}
              >
                <Ionicons name="close" size={18} color={colors.onSurface} />
              </Pressable>
            </View>

            <Text style={[styles.fieldLabel, txtAlign(isRTL)]}>{t("goal_title")}</Text>
            <TextInput
              testID="progress-goal-title"
              value={goalTitle}
              onChangeText={setGoalTitle}
              placeholder={t("goal_title_ph")}
              placeholderTextColor={colors.muted}
              style={[styles.input, txtAlign(isRTL)]}
            />

            <Text style={[styles.fieldLabel, txtAlign(isRTL)]}>{t("subject_label")}</Text>
            <View style={[styles.chipsRow, row(isRTL)]}>
              {GOAL_SUBJECTS.map((s) => (
                <Pressable
                  key={s}
                  testID={`progress-goal-subject-${s.toLowerCase()}`}
                  onPress={() => setGoalSubject(s)}
                  style={[styles.subjectChip, goalSubject === s && styles.subjectChipOn]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: goalSubject === s }}
                >
                  <Text style={[styles.subjectChipText, goalSubject === s && { color: colors.onFocalButton }]}>{s}</Text>
                </Pressable>
              ))}
            </View>

            <Text style={[styles.fieldLabel, txtAlign(isRTL)]}>{t("target_lessons")}</Text>
            <TextInput
              testID="progress-goal-target"
              value={goalTarget}
              onChangeText={setGoalTarget}
              keyboardType="number-pad"
              style={styles.input}
            />

            <View style={[styles.modalActions, row(isRTL)]}>
              <Pressable
                testID="progress-cancel-goal"
                onPress={() => setModalOpen(false)}
                style={({ pressed }) => [styles.secondaryPill, pressed && { opacity: 0.9 }]}
              >
                <Text style={styles.secondaryPillText}>{t("cancel")}</Text>
              </Pressable>
              <Pressable
                testID="progress-save-goal"
                onPress={submitGoal}
                style={({ pressed }) => [styles.primaryPill, pressed && { opacity: 0.9 }]}
              >
                <Text style={styles.primaryPillText}>{t("save_goal")}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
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

  segment: { backgroundColor: colors.surfaceTertiary, borderRadius: radius.pill, padding: spacing.xs, gap: spacing.xs },
  segmentItem: { flex: 1, height: 40, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  segmentItemOn: {
    backgroundColor: colors.card,
    shadowColor: colors.shadow,
    shadowOpacity: 0.08,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  segmentText: { fontSize: 12, fontWeight: "600", color: colors.muted },

  card: {
    backgroundColor: colors.card,
    borderRadius: radius.xxl,
    padding: spacing.xl,
    gap: spacing.lg,
    shadowColor: colors.shadow,
    shadowOpacity: 0.07,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 12 },
    elevation: 3,
  },
  cardHeader: { alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  cardTitle: { fontSize: 16, fontWeight: "700", color: colors.onSurface },
  softPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: spacing.md,
    height: 28,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceSecondary,
  },
  softPillText: { fontSize: 11, fontWeight: "700", color: colors.onSurface },

  ringBox: { alignSelf: "center", alignItems: "center", justifyContent: "center" },
  ringCenter: { position: "absolute", alignItems: "center", justifyContent: "center" },
  ringPercent: { fontSize: 30, fontWeight: "700", color: colors.onSurface, lineHeight: 34 },
  ringLabel: { fontSize: 12, color: colors.muted, marginTop: 2, textAlign: "center" },

  statement: { fontSize: 20, lineHeight: 28, fontWeight: "600", color: colors.onSurface, textAlign: "center" },
  statementStrong: {
    textDecorationLine: "underline",
    textDecorationColor: colors.brandPrimary,
  },

  chipsRow: { gap: spacing.xs, alignItems: "center" },
  subjectChip: {
    flexShrink: 0,
    height: 30,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
  },
  subjectChipOn: { backgroundColor: colors.focalButton },
  subjectChipText: { fontSize: 12, fontWeight: "700", color: colors.onSurfaceSecondary },

  cardFooter: { alignItems: "center", justifyContent: "center", gap: spacing.sm, flexWrap: "wrap" },
  primaryPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    height: 44,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    backgroundColor: colors.focalButton,
  },
  primaryPillText: { color: colors.onFocalButton, fontWeight: "700", fontSize: 14 },
  secondaryPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    height: 44,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceSecondary,
  },
  secondaryPillText: { color: colors.onSurface, fontWeight: "700", fontSize: 14 },

  metricsRow: { gap: spacing.sm, alignItems: "stretch" },
  metricCard: {
    flex: 1,
    minWidth: 0,
    backgroundColor: colors.card,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.xs,
    justifyContent: "space-between",
    shadowColor: colors.shadow,
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 8 },
    elevation: 2,
  },
  metricValue: { fontSize: 18, fontWeight: "700", color: colors.onSurface },
  metricLabel: { fontSize: 11, color: colors.muted },

  sectionRow: { alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  sectionTitle: { fontSize: 16, fontWeight: "700", color: colors.onSurface },

  emptyGoals: {
    backgroundColor: colors.card,
    borderRadius: radius.md,
    padding: spacing.lg,
    gap: 4,
    alignItems: "center",
  },
  emptyTitle: { fontSize: 14, fontWeight: "700", color: colors.onSurface },
  emptyBody: { fontSize: 12, color: colors.muted, textAlign: "center" },

  goalCard: {
    backgroundColor: colors.card,
    borderRadius: radius.md,
    padding: spacing.md,
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
    shadowColor: colors.shadow,
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 8 },
    elevation: 2,
  },
  goalLeft: { alignItems: "center", gap: spacing.md, flexShrink: 1 },
  goalIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
  },
  goalTitle: { fontSize: 14, fontWeight: "700", color: colors.onSurface },
  goalSub: { fontSize: 12, color: colors.muted },
  goalBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceSecondary,
  },
  goalBadgeText: { fontSize: 11, fontWeight: "700", color: colors.onSurfaceSecondary },

  heroWrap: { position: "relative", paddingTop: spacing.xs },
  trophyBadge: {
    position: "absolute",
    top: -4,
    end: 8,
    zIndex: 10,
    width: 52,
    height: 52,
    borderRadius: radius.lg,
    backgroundColor: colors.brandPrimary,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: colors.shadow,
    shadowOpacity: 0.24,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
  trophyText: { color: colors.onBrandPrimary, fontSize: 11, fontWeight: "700", lineHeight: 13 },
  heroCard: {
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
  heroBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceSecondary,
  },
  heroBadgeText: { fontSize: 11, fontWeight: "700", color: colors.onSurfaceSecondary },
  heroTitle: { fontSize: 26, fontWeight: "700", color: colors.onSurface, lineHeight: 32, textAlign: "center" },
  heroUnderline: { textDecorationLine: "underline", textDecorationColor: colors.brandPrimary },
  heroDesc: { fontSize: 14, color: colors.muted, textAlign: "center", lineHeight: 20 },
  nextRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  nextLabel: { fontSize: 11, fontWeight: "700", color: colors.muted },
  nextPct: { fontSize: 11, fontWeight: "700", color: colors.onSurface },
  track: { height: 10, borderRadius: 5, backgroundColor: colors.surfaceSecondary, overflow: "hidden" },
  trackFill: { height: 10, borderRadius: 5, backgroundColor: colors.brandPrimary },
  countLabel: { fontSize: 11, fontWeight: "700", color: colors.muted },

  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(19,20,17,0.55)",
    justifyContent: Platform.OS === "web" ? "center" : "flex-end",
    padding: spacing.lg + spacing.xs,
  },
  modalCard: {
    backgroundColor: colors.card,
    borderRadius: radius.xxl,
    padding: spacing.xl,
    gap: spacing.sm,
  },
  modalTitle: { fontSize: 20, fontWeight: "700", color: colors.onSurface },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
  },
  fieldLabel: { fontSize: 12, fontWeight: "700", color: colors.onSurface, marginTop: spacing.xs },
  input: {
    height: 46,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    color: colors.onSurface,
    fontSize: 14,
  },
  modalActions: { justifyContent: "flex-end", alignItems: "center", gap: spacing.sm, marginTop: spacing.sm },
} as const));
