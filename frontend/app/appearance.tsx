// Appearance & Accessibility: theme (Light / Dark / System), interface
// language (English / Arabic), larger reading font size and reduced
// animations. Every choice applies at once and is kept on this device.
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { useAuth } from "@/src/auth";
import { row, txtAlign, useI18n, type Lang } from "@/src/i18n";
import {
  getLargeFont,
  getReducedMotion,
  getThemeMode,
  makeStyles,
  radius,
  setLargeFont,
  setReducedMotion,
  setThemeMode,
  spacing,
  useTheme,
  type ThemeMode,
} from "@/src/theme";
import { useToast } from "@/src/toast";
import { storage } from "@/src/utils/storage";

const THEME_KEY = "theme_mode";
const FONT_KEY = "large_font";
const MOTION_KEY = "reduced_motion";

export default function AppearanceScreen() {
  const { t, lang, setLang, isRTL } = useI18n();
  const { colors } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const showToast = useToast();
  const { user, setUser } = useAuth();

  const [mode, setMode] = useState<ThemeMode>(getThemeMode());
  const [loaded, setLoaded] = useState(false);
  const [largeFont, setLargeFontState] = useState(getLargeFont());
  const [reducedMotion, setReducedMotionState] = useState(getReducedMotion());

  // Load the device values once; until then the screen shows what the app
  // already applied (from the profile switch or the design default).
  useEffect(() => {
    let alive = true;
    (async () => {
      const [savedMode, savedLarge, savedMotion] = await Promise.all([
        storage.getItem<string>(THEME_KEY, ""),
        storage.getItem<string>(FONT_KEY, ""),
        storage.getItem<string>(MOTION_KEY, ""),
      ]);
      if (!alive) return;
      if (savedMode === "light" || savedMode === "dark" || savedMode === "system") {
        setThemeMode(savedMode);
        setMode(savedMode);
      }
      if (savedLarge === "1" || savedLarge === "0") {
        setLargeFont(savedLarge === "1");
        setLargeFontState(savedLarge === "1");
      }
      if (savedMotion === "1" || savedMotion === "0") {
        setReducedMotion(savedMotion === "1");
        setReducedMotionState(savedMotion === "1");
      }
      setLoaded(true);
    })();
    return () => { alive = false; };
  }, []);

  if (!user) return null;

  const pickMode = (next: ThemeMode) => {
    setMode(next);
    setThemeMode(next);
    storage.setItem(THEME_KEY, next);
  };

  const pickLang = (next: Lang) => {
    setLang(next);
    // The profile screen invalidates progress after a language change; do
    // the same here so labels that use level names stay correct.
    api("/users/me", { method: "PATCH", body: { language: next } })
      .then((fresh) => setUser(fresh as any))
      .catch(() => showToast(t("error_generic"), "error"));
  };

  const toggleLargeFont = () => {
    const next = !largeFont;
    setLargeFontState(next);
    setLargeFont(next);
    storage.setItem(FONT_KEY, next ? "1" : "0");
  };

  const toggleReducedMotion = () => {
    const next = !reducedMotion;
    setReducedMotionState(next);
    setReducedMotion(next);
    storage.setItem(MOTION_KEY, next ? "1" : "0");
  };

  const segButton = (value: string, label: string, on: boolean, onPress: () => void, testID: string) => (
    <Pressable
      key={testID}
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      style={({ pressed }) => [
        styles.seg,
        on && { backgroundColor: colors.brandPrimary },
        pressed && { opacity: 0.9 },
      ]}
    >
      <Text style={[styles.segText, { color: on ? colors.onBrandPrimary : colors.onSurface }]}>{label}</Text>
    </Pressable>
  );

  const checkRow = ({
    testID,
    label,
    on,
    onToggle,
  }: {
    testID: string;
    label: string;
    on: boolean;
    onToggle: () => void;
  }) => (
    <Pressable
      testID={testID}
      onPress={onToggle}
      accessibilityRole="switch"
      accessibilityState={{ checked: on }}
      style={({ pressed }) => [
        styles.checkRow,
        row(isRTL),
        pressed && { opacity: 0.9 },
      ]}
    >
      <Text style={[styles.checkLabel, txtAlign(isRTL)]}>{label}</Text>
      <Ionicons
        name={on ? "checkbox" : "square-outline"}
        size={22}
        color={on ? colors.brandPrimary : colors.muted}
      />
    </Pressable>
  );

  return (
    <View style={[styles.root, { backgroundColor: colors.surface }]} testID="appearance-screen">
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
            testID="appearance-back"
            onPress={() => router.back()}
            style={({ pressed }) => [styles.backButton, pressed && { opacity: 0.85 }]}
            accessibilityRole="button"
            accessibilityLabel={t("back_to_account")}
          >
            <Ionicons name={isRTL ? "arrow-forward" : "arrow-back"} size={19} color={colors.onSurface} />
          </Pressable>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Pressable testID="appearance-back-link" onPress={() => router.back()} accessibilityRole="link">
              <Text style={[styles.eyebrow, txtAlign(isRTL)]}>{t("back_to_account").toUpperCase()}</Text>
            </Pressable>
            <Text style={[styles.title, txtAlign(isRTL)]}>{t("ap_title")}</Text>
          </View>
        </View>

        {/* Settings card */}
        <View style={styles.card}>
          <View style={{ gap: spacing.xs }}>
            <Text style={[styles.fieldLabel, txtAlign(isRTL)]}>{t("ap_theme").toUpperCase()}</Text>
            <View style={[styles.segRow, row(isRTL)]}>
              {segButton("light", t("theme_light"), mode === "light", () => pickMode("light"), "appearance-theme-light")}
              {segButton("dark", t("theme_dark"), mode === "dark", () => pickMode("dark"), "appearance-theme-dark")}
              {segButton("system", t("ap_system"), mode === "system", () => pickMode("system"), "appearance-theme-system")}
            </View>
          </View>

          <View style={{ gap: spacing.xs }}>
            <Text style={[styles.fieldLabel, txtAlign(isRTL)]}>{t("ap_language").toUpperCase()}</Text>
            <View style={[styles.segRow, row(isRTL)]}>
              {segButton("en", t("english"), lang === "en", () => pickLang("en"), "appearance-lang-en")}
              {segButton("ar", t("arabic"), lang === "ar", () => pickLang("ar"), "appearance-lang-ar")}
            </View>
          </View>

          <View style={styles.divider} />
          {checkRow({
            testID: "appearance-large-font",
            label: t("ap_large_font"),
            on: largeFont,
            onToggle: toggleLargeFont,
          })}
          {checkRow({
            testID: "appearance-reduced-motion",
            label: t("ap_reduced"),
            on: reducedMotion,
            onToggle: toggleReducedMotion,
          })}
        </View>

        {!loaded ? <Text style={[styles.loading, txtAlign(isRTL)]}>{t("loading")}</Text> : null}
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
  fieldLabel: { fontSize: 11, fontWeight: "700", letterSpacing: 0.4, textTransform: "uppercase", color: colors.muted },

  segRow: { gap: spacing.xs },
  seg: {
    flex: 1,
    minWidth: 0,
    height: 36,
    borderRadius: radius.xl,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.xs,
  },
  segText: { fontSize: 11, fontWeight: "700" },

  divider: { borderTopWidth: 1, borderTopColor: colors.divider, marginTop: spacing.xs },

  checkRow: {
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  checkLabel: { fontSize: 15, color: colors.onSurface, flex: 1 },

  loading: { fontSize: 11, color: colors.muted, textAlign: "center" },
} as const));
