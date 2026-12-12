// Academic Profile: school/university, track, grade, major, subjects of
// interest, academic goals, and the My Glossary on/off switch. Everything
// saves to the server account (PATCH /users/me).
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, Switch, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { useAuth } from "@/src/auth";
import { row, txtAlign, useI18n } from "@/src/i18n";
import { makeStyles, radius, spacing, useTheme } from "@/src/theme";
import { useToast } from "@/src/toast";

type AcademicUser = {
  level?: string;
  school_name?: string;
  grade_year?: string;
  major?: string;
  interests?: string[];
  academic_goals?: string;
  glossary_enabled?: boolean;
};

export default function AcademicProfileScreen() {
  const { t, isRTL } = useI18n();
  const { colors } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const showToast = useToast();
  const { user, setUser } = useAuth();

  const me = (user ?? {}) as AcademicUser;

  const [schoolName, setSchoolName] = useState(me.school_name ?? "");
  const [track, setTrack] = useState<"school" | "university">(me.level === "university" ? "university" : "school");
  const [gradeYear, setGradeYear] = useState(me.grade_year ?? "");
  const [major, setMajor] = useState(me.major ?? "");
  const [interests, setInterests] = useState<string[]>(Array.isArray(me.interests) ? me.interests : []);
  const [newInterest, setNewInterest] = useState("");
  const [goals, setGoals] = useState(me.academic_goals ?? "");
  const [glossaryOn, setGlossaryOn] = useState(me.glossary_enabled !== false);
  const [saving, setSaving] = useState(false);
  const [savedOnce, setSavedOnce] = useState(false);

  // Keep the form in sync if the account user loads after first render.
  useEffect(() => {
    if (!user) return;
    setSchoolName((prev) => prev || me.school_name || "");
    setGradeYear((prev) => prev || me.grade_year || "");
    setMajor((prev) => prev || me.major || "");
    setGoals((prev) => prev || me.academic_goals || "");
    setInterests((prev) => (prev.length ? prev : Array.isArray(me.interests) ? me.interests : []));
    if (me.level === "university" || me.level === "school") setTrack(me.level);
    if (typeof me.glossary_enabled === "boolean") setGlossaryOn(me.glossary_enabled);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.user_id, me.level, me.school_name, me.grade_year, me.major, me.academic_goals, me.glossary_enabled]);

  if (!user) return null;

  const addInterest = () => {
    const value = newInterest.trim();
    if (!value) return;
    setInterests((prev) => (prev.includes(value) ? prev : [...prev, value]));
    setNewInterest("");
    setSavedOnce(false);
  };

  const removeInterest = (item: string) =>
    setInterests((prev) => prev.filter((x) => x !== item));

  const save = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const fresh = await api("/users/me", {
        method: "PATCH",
        body: {
          level: track,
          school_name: schoolName.trim(),
          grade_year: gradeYear.trim(),
          major: major.trim(),
          interests,
          academic_goals: goals.trim(),
          glossary_enabled: glossaryOn,
        },
      });
      setUser(fresh as any);
      setSavedOnce(true);
      showToast(t("ac_saved"), "success");
    } catch {
      showToast(t("error_generic"), "error");
    } finally {
      setSaving(false);
    }
  };

  const Field = ({
    label,
    value,
    onChangeText,
    placeholder,
    testID,
  }: {
    label: string;
    value: string;
    onChangeText: (v: string) => void;
    placeholder?: string;
    testID: string;
  }) => (
    <View style={{ gap: 4 }}>
      <Text style={[styles.fieldLabel, txtAlign(isRTL)]}>{label}</Text>
      <TextInput
        testID={testID}
        value={value}
        onChangeText={(v) => {
          onChangeText(v);
          setSavedOnce(false);
        }}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        style={[styles.input, txtAlign(isRTL)]}
      />
    </View>
  );

  const trackChip = (value: "university" | "school", label: string, testID: string) => {
    const on = track === value;
    return (
      <Pressable
        key={testID}
        testID={testID}
        onPress={() => {
          setTrack(value);
          setSavedOnce(false);
        }}
        style={[styles.trackChip, on && { backgroundColor: colors.focalButton }]}
        accessibilityRole="button"
        accessibilityState={{ selected: on }}
      >
        <Text style={[styles.trackChipText, { color: on ? colors.onFocalButton : colors.onSurface }]}>
          {label}
        </Text>
      </Pressable>
    );
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.surface }]} testID="academic-screen">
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
            testID="academic-back"
            onPress={() => router.back()}
            style={({ pressed }) => [styles.backButton, pressed && { opacity: 0.85 }]}
            accessibilityRole="button"
            accessibilityLabel={t("back_to_account")}
          >
            <Ionicons name={isRTL ? "arrow-forward" : "arrow-back"} size={19} color={colors.onSurface} />
          </Pressable>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Pressable
              testID="academic-back-link"
              onPress={() => router.back()}
              accessibilityRole="link"
            >
              <Text style={[styles.eyebrow, txtAlign(isRTL)]}>{t("back_to_account").toUpperCase()}</Text>
            </Pressable>
            <Text style={[styles.title, txtAlign(isRTL)]}>{t("academic_profile")}</Text>
          </View>
        </View>

        {/* Form card */}
        <View style={styles.card}>
          <Field
            label={t("ac_school")}
            value={schoolName}
            onChangeText={setSchoolName}
            placeholder={t("ac_school_ph")}
            testID="academic-school"
          />

          <View style={[styles.halfRow, row(isRTL)]}>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={[styles.fieldLabel, txtAlign(isRTL)]}>{t("ac_track")}</Text>
              <View style={[styles.trackRow, row(isRTL)]}>
                {trackChip("university", t("ac_university"), "academic-track-university")}
                {trackChip("school", t("ac_school_track"), "academic-track-school")}
              </View>
            </View>
            <View style={{ flex: 1 }}>
              <Field
                label={t("ac_grade")}
                value={gradeYear}
                onChangeText={setGradeYear}
                placeholder={t("ac_grade_ph")}
                testID="academic-grade"
              />
            </View>
          </View>

          <Field
            label={t("ac_major")}
            value={major}
            onChangeText={setMajor}
            placeholder={t("ac_major_ph")}
            testID="academic-major"
          />

          {/* Interests */}
          <View style={{ gap: 6 }}>
            <Text style={[styles.fieldLabel, txtAlign(isRTL)]}>{t("ac_interests")}</Text>
            <View style={[styles.chipWrap, row(isRTL)]}>
              {interests.map((item, index) => (
                <Pressable
                  key={`${item}-${index}`}
                  testID={`academic-interest-${index}`}
                  onPress={() => {
                    removeInterest(item);
                    setSavedOnce(false);
                  }}
                  style={[styles.interestChip, index === 0 && { backgroundColor: colors.brandPrimary }]}
                  accessibilityRole="button"
                  accessibilityLabel={item}
                >
                  <Text
                    style={[
                      styles.interestChipText,
                      { color: index === 0 ? colors.onBrandPrimary : colors.onSurface },
                    ]}
                  >
                    {item}
                  </Text>
                  <Ionicons
                    name="close"
                    size={11}
                    color={index === 0 ? colors.onBrandPrimary : colors.muted}
                  />
                </Pressable>
              ))}
            </View>
            <View style={[styles.inlineRow, row(isRTL)]}>
              <TextInput
                testID="academic-interest-input"
                value={newInterest}
                onChangeText={setNewInterest}
                placeholder={t("ac_interest_ph")}
                placeholderTextColor={colors.muted}
                onSubmitEditing={addInterest}
                returnKeyType="done"
                style={[styles.inlineInput, txtAlign(isRTL)]}
              />
              <Pressable
                testID="academic-interest-add"
                onPress={addInterest}
                style={({ pressed }) => [styles.addButton, pressed && { opacity: 0.9 }]}
                accessibilityRole="button"
              >
                <Text style={styles.addButtonText}>{t("ac_add")}</Text>
              </Pressable>
            </View>
          </View>

          <Field
            label={t("ac_goals")}
            value={goals}
            onChangeText={setGoals}
            placeholder={t("ac_goals_ph")}
            testID="academic-goals"
          />

          {/* Glossary switch */}
          <View style={[styles.glossaryRow, row(isRTL)]}>
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Text style={[styles.glossaryTitle, txtAlign(isRTL)]}>{t("ac_glossary_title")}</Text>
              <Text
                testID="academic-glossary-status"
                style={[
                  styles.glossaryStatus,
                  txtAlign(isRTL),
                  { color: glossaryOn ? colors.brandPrimary : colors.muted },
                ]}
              >
                {glossaryOn ? t("ac_glossary_on") : t("ac_glossary_off")}
              </Text>
            </View>
            <Switch
              testID="academic-glossary-toggle"
              value={glossaryOn}
              onValueChange={(v) => {
                setGlossaryOn(v);
                setSavedOnce(false);
              }}
              trackColor={{ false: colors.surfaceTertiary, true: colors.brandPrimary }}
              thumbColor={colors.onBrandPrimary}
              accessibilityLabel={t("ac_glossary_title")}
            />
          </View>

          <Pressable
            testID="academic-save"
            onPress={save}
            style={({ pressed }) => [styles.saveButton, pressed && { opacity: 0.9 }]}
            accessibilityRole="button"
          >
            <Text style={styles.saveButtonText}>
              {saving ? t("ac_saving") : savedOnce ? t("ac_saved") : t("ac_save")}
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  root: { flex: 1 },

  header: { alignItems: "flex-start", gap: spacing.md },
  backButton: {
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

  card: {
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

  fieldLabel: { fontSize: 11, fontWeight: "700", color: colors.muted, letterSpacing: 0.3 },
  input: {
    height: 44,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceSecondary,
    paddingHorizontal: spacing.md,
    fontSize: 14,
    color: colors.onSurface,
    outlineStyle: "none",
  } as any,

  halfRow: { alignItems: "flex-start", gap: spacing.sm },
  trackRow: { gap: spacing.xs, flexWrap: "wrap" },
  trackChip: {
    height: 44,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
  },
  trackChipText: { fontSize: 13, fontWeight: "700" },

  chipWrap: { flexWrap: "wrap", gap: spacing.xs, alignItems: "center" },
  interestChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceSecondary,
  },
  interestChipText: { fontSize: 11, fontWeight: "700" },

  inlineRow: { alignItems: "center", gap: spacing.xs },
  inlineInput: {
    flex: 1,
    minWidth: 0,
    height: 42,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceSecondary,
    paddingHorizontal: spacing.md,
    fontSize: 13,
    color: colors.onSurface,
    outlineStyle: "none",
  } as any,
  addButton: {
    height: 42,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    backgroundColor: colors.focalButton,
    alignItems: "center",
    justifyContent: "center",
  },
  addButtonText: { fontSize: 12, fontWeight: "700", color: colors.onFocalButton },

  glossaryRow: {
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  glossaryTitle: { fontSize: 14, fontWeight: "700", color: colors.onSurface },
  glossaryStatus: { fontSize: 12 },

  saveButton: {
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.brandPrimary,
    alignItems: "center",
    justifyContent: "center",
    marginTop: spacing.xs,
  },
  saveButtonText: { fontSize: 13, fontWeight: "700", color: colors.onBrandPrimary },
} as const));
