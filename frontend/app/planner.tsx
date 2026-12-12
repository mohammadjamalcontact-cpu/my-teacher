// Study planner: a week strip, the day summary, a quick add form and the list
// of planned blocks. Blocks are kept on this device, one list per account.
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAuth } from "@/src/auth";
import { row, txtAlign, useI18n } from "@/src/i18n";
import { makeStyles, radius, spacing, useTheme } from "@/src/theme";
import { storage } from "@/src/utils/storage";

type Session = { id: string; title: string; time: string; duration: string; done: boolean };
type Days = Record<string, Session[]>;

const dateKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

// "35 min" -> 35, "1h 30m" -> 90, "45" -> 45
function parseMinutes(text: string): number {
  const hours = /(\d+)\s*(h|hour)/i.exec(text);
  const mins = /(\d+)\s*(m|min)/i.exec(text);
  if (hours || mins) return (hours ? Number(hours[1]) * 60 : 0) + (mins ? Number(mins[1]) : 0);
  const bare = /(\d+)/.exec(text);
  return bare ? Number(bare[1]) : 0;
}

export default function PlannerScreen() {
  const { t, lang, isRTL } = useI18n();
  const { colors } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { user } = useAuth();

  const storageKey = `planner_sessions_${user?.user_id ?? "guest"}`;

  const [days, setDays] = useState<Days>({});
  const [loaded, setLoaded] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [draftTitle, setDraftTitle] = useState("");
  const [draftTime, setDraftTime] = useState("08:00 PM");
  const [draftDuration, setDraftDuration] = useState("30 min");

  const today = useMemo(() => new Date(), []);
  const todayKey = dateKey(today);
  const [selectedKey, setSelectedKey] = useState(todayKey);

  // Monday first, seven days of the current week.
  const week = useMemo(() => {
    const dow = (today.getDay() + 6) % 7;
    const start = new Date(today);
    start.setDate(today.getDate() - dow);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return d;
    });
  }, [today]);

  useEffect(() => {
    storage.getItem<string>(storageKey, "").then((raw) => {
      if (raw) {
        try {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === "object") setDays(parsed);
        } catch {}
      }
      setLoaded(true);
    });
  }, [storageKey]);

  useEffect(() => {
    if (loaded) storage.setItem(storageKey, JSON.stringify(days));
  }, [days, loaded, storageKey]);

  const sessions = days[selectedKey] ?? [];
  const plannedMinutes = sessions.reduce((sum, s) => sum + parseMinutes(s.duration), 0);
  const doneCount = sessions.filter((s) => s.done).length;
  const selectedDate = new Date(`${selectedKey}T12:00:00`);
  const isToday = selectedKey === todayKey;

  const locale = lang === "ar" ? "ar" : "en";
  const monthName = selectedDate.toLocaleDateString(locale, { month: "long" });
  const dayLabel = `${selectedDate.toLocaleDateString(locale, { weekday: "short" })} ${selectedDate.getDate()}`;

  const addSession = () => {
    const title = draftTitle.trim();
    if (!title) return;
    const next: Session = {
      id: `blk_${Date.now()}`,
      title,
      time: draftTime.trim() || "08:00 PM",
      duration: draftDuration.trim() || "30 min",
      done: false,
    };
    setDays((prev) => ({ ...prev, [selectedKey]: [...(prev[selectedKey] ?? []), next] }));
    setDraftTitle("");
    setAddOpen(false);
  };

  const toggleDone = (id: string) => {
    setDays((prev) => ({
      ...prev,
      [selectedKey]: (prev[selectedKey] ?? []).map((s) => (s.id === id ? { ...s, done: !s.done } : s)),
    }));
  };

  const hours = Math.floor(plannedMinutes / 60);
  const minutes = plannedMinutes % 60;
  const plannedText =
    hours > 0
      ? minutes > 0
        ? `${hours}${t("hour_short")} ${minutes}${t("min_short")}`
        : `${hours}${t("hour_short")}`
      : `${minutes}${t("min_short")}`;

  return (
    <View style={[styles.root, { backgroundColor: colors.surface }]} testID="planner-screen">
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
              testID="planner-back"
              onPress={() => router.back()}
              style={({ pressed }) => [styles.roundButton, pressed && { opacity: 0.85 }]}
              accessibilityRole="button"
              accessibilityLabel={t("back_to_home")}
            >
              <Ionicons name={isRTL ? "arrow-forward" : "arrow-back"} size={19} color={colors.onSurface} />
            </Pressable>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.eyebrow, txtAlign(isRTL)]}>
                {t("schedule_eyebrow").toUpperCase()} · {monthName}
              </Text>
              <Text style={[styles.title, txtAlign(isRTL)]}>{t("study_planner")}</Text>
            </View>
          </View>

          <Pressable
            testID="planner-add-toggle"
            onPress={() => setAddOpen((v) => !v)}
            style={({ pressed }) => [styles.addButton, row(true), pressed && { opacity: 0.9 }]}
            accessibilityRole="button"
          >
            <Ionicons name="add" size={14} color={colors.onBrandPrimary} />
            <Text style={styles.addButtonText}>{t("add_label")}</Text>
          </Pressable>
        </View>

        {/* Week strip */}
        <View style={[styles.weekCard, row(isRTL)]}>
          {week.map((d) => {
            const key = dateKey(d);
            const on = key === selectedKey;
            return (
              <Pressable
                key={key}
                testID={`planner-day-${key}`}
                onPress={() => setSelectedKey(key)}
                style={[styles.dayPill, on && { backgroundColor: colors.focalButton }]}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
              >
                <Text style={[styles.dayLetter, { color: on ? colors.onFocalButton : colors.muted }]}>
                  {d.toLocaleDateString(locale, { weekday: "short" })}
                </Text>
                <Text style={[styles.dayNumber, { color: on ? colors.onFocalButton : colors.onSurface }]}>{d.getDate()}</Text>
              </Pressable>
            );
          })}
        </View>

        {/* Summary */}
        <View style={styles.summaryCard}>
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Text style={styles.summaryEyebrow}>
              {(isToday ? t("today_label") : t("selected_label")).toUpperCase()} · {dayLabel}
            </Text>
            <Text style={[styles.summaryTitle, txtAlign(isRTL)]}>
              {sessions.length} {t("study_blocks")}
            </Text>
            <Text style={[styles.summarySub, txtAlign(isRTL)]}>
              {plannedText} {t("planned_word")} · {doneCount} {t("completed_word")}
            </Text>
          </View>
          <View style={styles.summaryIcon}>
            <Ionicons name="calendar-clear-outline" size={20} color={colors.brandPrimary} />
          </View>
        </View>

        {/* Add form */}
        {addOpen ? (
          <View style={styles.formCard}>
            <Text style={styles.formTitle}>{t("new_block")}</Text>
            <TextInput
              testID="planner-title-input"
              value={draftTitle}
              onChangeText={setDraftTitle}
              placeholder={t("block_title_ph")}
              placeholderTextColor={colors.muted}
              style={[styles.input, txtAlign(isRTL)]}
            />
            <View style={[styles.inputsRow, row(isRTL)]}>
              <TextInput
                testID="planner-time-input"
                value={draftTime}
                onChangeText={setDraftTime}
                placeholder="08:00 PM"
                placeholderTextColor={colors.muted}
                style={[styles.input, { flex: 1 }, txtAlign(isRTL)]}
              />
              <TextInput
                testID="planner-duration-input"
                value={draftDuration}
                onChangeText={setDraftDuration}
                placeholder="30 min"
                placeholderTextColor={colors.muted}
                style={[styles.input, { flex: 1 }, txtAlign(isRTL)]}
              />
            </View>
            <Pressable
              testID="planner-submit"
              onPress={addSession}
              style={({ pressed }) => [styles.submitButton, pressed && { opacity: 0.9 }]}
              accessibilityRole="button"
            >
              <Text style={styles.submitButtonText}>{t("add_to_schedule")}</Text>
            </Pressable>
          </View>
        ) : null}

        {/* Sessions */}
        <View style={{ gap: spacing.sm }}>
          <View style={[styles.sessionsHeader, row(isRTL)]}>
            <Text style={[styles.sectionTitle, txtAlign(isRTL)]}>{t("planned_sessions")}</Text>
            <Text style={styles.hint}>{t("tap_circle")}</Text>
          </View>

          {sessions.length === 0 ? (
            <View style={styles.emptyCard}>
              <Ionicons name="calendar-outline" size={22} color={colors.muted} />
              <Text style={styles.emptyText}>{t("no_sessions")}</Text>
            </View>
          ) : (
            sessions.map((s) => (
              <View key={s.id} style={[styles.sessionCard, row(isRTL)]}>
                <Pressable
                  testID={`planner-toggle-${s.id}`}
                  onPress={() => toggleDone(s.id)}
                  style={[
                    styles.checkCircle,
                    { backgroundColor: s.done ? colors.brandPrimary : colors.surfaceSecondary },
                  ]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: s.done }}
                  accessibilityLabel={t("completed_word")}
                >
                  <Ionicons
                    name={s.done ? "checkmark-circle" : "ellipse-outline"}
                    size={20}
                    color={s.done ? colors.onBrandPrimary : colors.muted}
                  />
                </Pressable>

                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text
                    style={[
                      styles.sessionTitle,
                      txtAlign(isRTL),
                      s.done && { color: colors.muted, textDecorationLine: "line-through" },
                    ]}
                    numberOfLines={2}
                  >
                    {s.title}
                  </Text>
                  <Text style={[styles.sessionSub, txtAlign(isRTL), !s.done && { color: colors.brandPrimary }]}>
                    {s.time} · {s.duration} · {s.done ? t("done_label") : t("up_next")}
                  </Text>
                </View>
              </View>
            ))
          )}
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
  addButton: {
    height: 36,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.brandPrimary,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
  },
  addButtonText: { fontSize: 11, fontWeight: "700", color: colors.onBrandPrimary },

  weekCard: {
    backgroundColor: colors.card,
    borderRadius: radius.xxl,
    padding: spacing.md,
    gap: spacing.xs,
    shadowColor: colors.shadow,
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  },
  dayPill: { flex: 1, paddingVertical: spacing.sm, borderRadius: radius.md, alignItems: "center", gap: 2 },
  dayLetter: { fontSize: 9, fontWeight: "700" },
  dayNumber: { fontSize: 13, fontWeight: "700" },

  summaryCard: {
    backgroundColor: colors.focalButton,
    borderRadius: radius.xxl,
    padding: spacing.lg,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  summaryEyebrow: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.8,
    color: colors.onFocalButton,
    opacity: 0.75,
    textTransform: "uppercase",
  },
  summaryTitle: { fontSize: 22, fontWeight: "500", color: colors.onFocalButton, lineHeight: 28 },
  summarySub: { fontSize: 12, color: colors.onFocalButton, opacity: 0.85 },
  summaryIcon: {
    width: 46,
    height: 46,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },

  formCard: {
    backgroundColor: colors.card,
    borderRadius: radius.xxl,
    padding: spacing.lg,
    gap: spacing.sm,
    shadowColor: colors.shadow,
    shadowOpacity: 0.07,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  },
  formTitle: { fontSize: 13, fontWeight: "700", color: colors.onSurface },
  inputsRow: { gap: spacing.sm },
  input: {
    height: 40,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceSecondary,
    paddingHorizontal: spacing.md,
    fontSize: 12,
    color: colors.onSurface,
    outlineStyle: "none",
  } as any,
  submitButton: {
    height: 42,
    borderRadius: radius.pill,
    backgroundColor: colors.brandPrimary,
    alignItems: "center",
    justifyContent: "center",
    marginTop: spacing.xs,
  },
  submitButtonText: { fontSize: 12, fontWeight: "700", color: colors.onBrandPrimary },

  sessionsHeader: { alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  sectionTitle: { fontSize: 15, fontWeight: "700", color: colors.onSurface },
  hint: { fontSize: 11, color: colors.muted },

  sessionCard: {
    backgroundColor: colors.card,
    borderRadius: radius.xxl,
    padding: spacing.md,
    alignItems: "center",
    gap: spacing.md,
    shadowColor: colors.shadow,
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  checkCircle: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  sessionTitle: { fontSize: 13, fontWeight: "700", color: colors.onSurface },
  sessionSub: { fontSize: 11, color: colors.muted, marginTop: 1 },

  emptyCard: {
    backgroundColor: colors.card,
    borderRadius: radius.xxl,
    padding: spacing.lg,
    alignItems: "center",
    gap: spacing.sm,
  },
  emptyText: { fontSize: 12, color: colors.muted, textAlign: "center" },
} as const));
