// AI Learning Preferences: explanation language, explanation style and
// learning difficulty. Choices save to the account (PATCH /users/me) and the
// tutor prompt reads them on every message.
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { useRouter } from "expo-router";
import { useRef, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { useAuth } from "@/src/auth";
import { row, txtAlign, useI18n } from "@/src/i18n";
import { makeStyles, radius, spacing, useTheme } from "@/src/theme";
import { useToast } from "@/src/toast";

type Lang = "ar" | "en" | "both";
type Style = "short" | "detailed" | "examples";
type Diff = "beginner" | "intermediate" | "advanced" | "adaptive";
type PrefUser = { ai_lang?: string; ai_style?: string; ai_difficulty?: string };

// The design's native clipboard library is not installed; on web the browser
// clipboard works, on a phone the button shows the copied text instead.
async function writeClipboard(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {}
  return false;
}

export default function AiPrefsScreen() {
  const { t, isRTL } = useI18n();
  const { colors } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const showToast = useToast();
  const { user, setUser } = useAuth();

  const me = (user ?? {}) as PrefUser & { language?: string };
  const defaultLang: Lang = me.ai_lang === "ar" || me.ai_lang === "en" ? me.ai_lang : "both";
  const defaultStyle: Style =
    me.ai_style === "short" || me.ai_style === "examples" ? me.ai_style : "detailed";
  const defaultDiff: Diff =
    me.ai_difficulty === "beginner" || me.ai_difficulty === "advanced" || me.ai_difficulty === "adaptive"
      ? me.ai_difficulty
      : "intermediate";

  const [lang, setLang] = useState<Lang>(defaultLang);
  const [style, setStyle] = useState<Style>(defaultStyle);
  const [difficulty, setDifficulty] = useState<Diff>(defaultDiff);
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const savedRef = useRef<Set<string>>(new Set());

  if (!user) return null;

  const patch = async (key: string, value: string) => {
    const sig = `${key}=${value}`;
    if (savedRef.current.has(sig)) return;
    savedRef.current.add(sig);
    setSaving(true);
    try {
      const fresh = await api("/users/me", { method: "PATCH", body: { [key]: value } });
      setUser(fresh as any);
    } catch {
      savedRef.current.delete(sig);
      showToast(t("error_generic"), "error");
    } finally {
      setSaving(false);
    }
  };

  const pickLang = (v: Lang) => {
    setLang(v);
    setCopied(false);
    void patch("ai_lang", v);
  };
  const pickStyle = (v: Style) => {
    setStyle(v);
    setCopied(false);
    void patch("ai_style", v);
  };
  const pickDiff = (v: Diff) => {
    setDifficulty(v);
    setCopied(false);
    void patch("ai_difficulty", v);
  };

  const copyPrefs = async () => {
    const text = [
      t("aipref_lang_label") + ": " + t(lang === "ar" ? "aipref_lang_ar" : lang === "en" ? "aipref_lang_en" : "aipref_lang_both"),
      t("aipref_style_label") + ": " + t(style === "short" ? "aipref_style_short" : style === "detailed" ? "aipref_style_detailed" : "aipref_style_examples"),
      t("aipref_diff_label") + ": " + t(difficulty === "beginner" ? "aipref_diff_beginner" : difficulty === "intermediate" ? "aipref_diff_intermediate" : difficulty === "advanced" ? "aipref_diff_advanced" : "aipref_diff_adaptive"),
    ].join("\n");
    const ok = await writeClipboard(text);
    setCopied(true);
    showToast(ok ? t("aipref_copied") : text, ok ? "success" : "info");
    setTimeout(() => setCopied(false), 6000);
  };

  const pill = (value: string, label: string, selected: boolean, onPress: () => void, testID: string) => (
    <Pressable
      key={testID}
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={({ pressed }) => [
        styles.pill,
        selected && { backgroundColor: colors.brandPrimary },
        pressed && { opacity: 0.9 },
      ]}
    >
      <Text style={[styles.pillText, { color: selected ? colors.onBrandPrimary : colors.onSurface }]}>{label}</Text>
    </Pressable>
  );

  const styleRow = (value: Style, label: string) => {
    const on = style === value;
    return (
      <Pressable
        key={value}
        testID={`aipref-style-${value}`}
        onPress={() => pickStyle(value)}
        accessibilityRole="button"
        accessibilityState={{ selected: on }}
        style={({ pressed }) => [
          styles.styleButton,
          on && { backgroundColor: colors.focalButton },
          pressed && { opacity: 0.9 },
        ]}
      >
        <Text style={[styles.styleText, txtAlign(isRTL), { color: on ? colors.onFocalButton : colors.onSurface }]}>
          {label}
        </Text>
      </Pressable>
    );
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.surface }]} testID="aiprefs-screen">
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
            testID="aiprefs-back"
            onPress={() => router.back()}
            style={({ pressed }) => [styles.backButton, pressed && { opacity: 0.85 }]}
            accessibilityRole="button"
            accessibilityLabel={t("back_to_account")}
          >
            <Ionicons name={isRTL ? "arrow-forward" : "arrow-back"} size={19} color={colors.onSurface} />
          </Pressable>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Pressable testID="aiprefs-back-link" onPress={() => router.back()} accessibilityRole="link">
              <Text style={[styles.eyebrow, txtAlign(isRTL)]}>{t("back_to_account").toUpperCase()}</Text>
            </Pressable>
            <Text style={[styles.title, txtAlign(isRTL)]}>{t("aipref_title")}</Text>
          </View>
        </View>

        {/* Preferences card */}
        <View style={styles.card}>
          <Text style={[styles.sub, txtAlign(isRTL)]}>{t("aipref_sub")}</Text>

          {/* Language */}
          <View style={{ gap: spacing.xs }}>
            <Text style={[styles.fieldLabel, txtAlign(isRTL)]}>{t("aipref_lang_label").toUpperCase()}</Text>
            <View style={[styles.langRow, row(isRTL)]}>
              {pill("ar", t("aipref_lang_ar"), lang === "ar", () => pickLang("ar"), "aipref-lang-ar")}
              {pill("en", t("aipref_lang_en"), lang === "en", () => pickLang("en"), "aipref-lang-en")}
              {pill("both", t("aipref_lang_both"), lang === "both", () => pickLang("both"), "aipref-lang-both")}
            </View>
          </View>

          {/* Style */}
          <View style={{ gap: spacing.xs }}>
            <Text style={[styles.fieldLabel, txtAlign(isRTL)]}>{t("aipref_style_label").toUpperCase()}</Text>
            <View style={{ gap: spacing.xs }}>
              {styleRow("short", t("aipref_style_short"))}
              {styleRow("detailed", t("aipref_style_detailed"))}
              {styleRow("examples", t("aipref_style_examples"))}
            </View>
          </View>

          {/* Difficulty */}
          <View style={{ gap: spacing.xs }}>
            <Text style={[styles.fieldLabel, txtAlign(isRTL)]}>{t("aipref_diff_label").toUpperCase()}</Text>
            <View style={[styles.diffGrid, row(isRTL)]}>
              {pill("beginner", t("aipref_diff_beginner"), difficulty === "beginner", () => pickDiff("beginner"), "aipref-diff-beginner")}
              {pill("intermediate", t("aipref_diff_intermediate"), difficulty === "intermediate", () => pickDiff("intermediate"), "aipref-diff-intermediate")}
              {pill("advanced", t("aipref_diff_advanced"), difficulty === "advanced", () => pickDiff("advanced"), "aipref-diff-advanced")}
              {pill("adaptive", t("aipref_diff_adaptive"), difficulty === "adaptive", () => pickDiff("adaptive"), "aipref-diff-adaptive")}
            </View>
          </View>

          {/* Footer row */}
          <View style={[styles.footerRow, row(isRTL)]}>
            <Pressable
              testID="aiprefs-copy"
              onPress={copyPrefs}
              style={({ pressed }) => [styles.copyButton, row(isRTL), pressed && { opacity: 0.9 }]}
              accessibilityRole="button"
            >
              <Ionicons name={copied ? "checkmark" : "copy-outline"} size={15} color={colors.onFocalButton} />
              <Text style={styles.copyText}>{copied ? t("aipref_copied") : t("aipref_copy")}</Text>
            </Pressable>
            <Pressable
              testID="aiprefs-open-tutor"
              onPress={() => router.push("/tutor" as any)}
              style={({ pressed }) => [styles.openTutorRow, row(isRTL), pressed && { opacity: 0.9 }]}
              accessibilityRole="link"
            >
              <Text style={styles.openTutorText}>{t("aipref_open_tutor")}</Text>
              <Ionicons name={isRTL ? "arrow-back" : "arrow-forward"} size={14} color={colors.brandPrimary} />
            </Pressable>
          </View>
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
  sub: { fontSize: 12, color: colors.muted, lineHeight: 17 },

  fieldLabel: { fontSize: 11, fontWeight: "700", letterSpacing: 0.4, textTransform: "uppercase", color: colors.muted },

  langRow: { gap: spacing.xs, flexWrap: "wrap" },
  pill: {
    flexGrow: 1,
    flexBasis: 0,
    minWidth: 0,
    paddingVertical: spacing.xs + 2,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
  },
  pillText: { fontSize: 11, fontWeight: "700" },

  styleButton: {
    width: "100%",
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.xl,
    backgroundColor: colors.surfaceSecondary,
  },
  styleText: { fontSize: 14 },

  diffGrid: { flexWrap: "wrap", gap: spacing.xs },
  // Diff pills share the .pill style; basis is set per index below via flexShrink.

  footerRow: {
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  copyButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    height: 36,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    backgroundColor: colors.focalButton,
  },
  copyText: { fontSize: 12, fontWeight: "700", color: colors.onFocalButton },
  openTutorRow: { alignItems: "center", gap: 2 },
  openTutorText: { fontSize: 12, fontWeight: "700", color: colors.brandPrimary },
} as const));
