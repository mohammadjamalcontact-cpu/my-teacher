// Sign in / sign up + Emergent-managed Google sign-in, with EN/AR toggle.
import { Ionicons } from "@react-native-vector-icons/ionicons";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { useEffect, useRef, useState } from "react";
import { Image, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import { api, googleAuthUrl, setToken } from "@/src/api";
import { useAuth, type AuthUser } from "@/src/auth";
import { Field, PrimaryButton } from "@/src/components/ui";
import { row, txtAlign, useI18n, type Lang } from "@/src/i18n";
import { makeStyles, radius, spacing, useTheme } from "@/src/theme";

const HERO = "https://images.unsplash.com/photo-1523240795612-9a054b0db644?auto=format&fit=crop&w=800&q=80";

function extractSessionId(url: string | null | undefined): string | null {
  if (!url) return null;
  const match = url.match(/[?#&]session_id=([^&#]+)/);
  return match ? match[1] : null;
}

export function AuthScreen() {
  const { colors } = useTheme();
  const { t, lang, setLang, isRTL } = useI18n();
  const { setUser } = useAuth();
  const insets = useSafeAreaInsets();
  const styles = useStyles();

  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [level, setLevel] = useState<"school" | "university">("school");
  const [role, setRole] = useState<"student" | "teacher">("student");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const processed = useRef(new Set<string>());

  const exchange = async (sessionId: string): Promise<boolean> => {
    if (processed.current.has(sessionId)) return false;
    processed.current.add(sessionId);
    try {
      const res = await api<{ session_token: string; user: AuthUser }>("/auth/session", {
        method: "POST",
        body: { session_id: sessionId },
        auth: false,
      });
      await setToken(res.session_token);
      setUser(res.user);
      return true;
    } catch (e: any) {
      setError(e?.message ? t("error_generic") : t("error_generic"));
      return false;
    }
  };

  // Web: process a ?/#session_id in the URL FIRST (before session restore).
  useEffect(() => {
    if (Platform.OS !== "web") return;
    const raw = `${window.location.hash}&${window.location.search}`;
    const sid = extractSessionId(raw);
    if (sid) {
      exchange(sid).then((ok) => {
        if (ok) window.history.replaceState(window.history.state, `${window.location.origin}/`);
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Native cold start: the OS may relaunch the app on the deep link instead of
  // returning to openAuthSessionAsync.
  useEffect(() => {
    if (Platform.OS === "web") return;
    Linking.getInitialURL().then(async (url) => {
      const sid = extractSessionId(url);
      if (sid) await exchange(sid);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleGoogle = async () => {
    setError("");
    if (Platform.OS === "web") {
      window.location.href = googleAuthUrl();
      return;
    }
    setGoogleLoading(true);
    let captured: string | null = null;
    const redirect = Linking.createURL("");
    const authUrl = `https://auth.emergentagent.com/?redirect=${encodeURIComponent(redirect)}`;
    const listener = Linking.addEventListener("url", (e) => {
      const sid = extractSessionId(e.url);
      if (sid && !captured) captured = sid;
    });
    try {
      const result = await WebBrowser.openAuthSessionAsync(authUrl, redirect);
      const fromResult = extractSessionId((result as any)?.url);
      const sid = fromResult ?? captured;
      if (sid) {
        await exchange(sid);
        return;
      }
      const initial = await Linking.getInitialURL();
      const sidInitial = extractSessionId(initial);
      if (sidInitial) {
        await exchange(sidInitial);
        return;
      }
      if ((result as any)?.type === "dismiss" && captured) await exchange(captured);
    } catch {
      setError(t("error_generic"));
    } finally {
      listener.remove();
      setGoogleLoading(false);
      if (captured && !processed.current.has(captured)) await exchange(captured);
    }
  };

  const submit = async () => {
    setError("");
    if (mode === "signup" && password.length < 6) {
      setError(t("password_short"));
      return;
    }
    setLoading(true);
    try {
      if (mode === "signin") {
        const res = await api<{ token: string; user: AuthUser }>("/auth/login", {
          method: "POST",
          body: { email: email.trim(), password },
          auth: false,
        });
        await setToken(res.token);
        setUser(res.user);
      } else {
        const res = await api<{ token: string; user: AuthUser }>("/auth/register", {
          method: "POST",
          body: { name: name.trim(), email: email.trim(), password, level, language: lang, role },
          auth: false,
        });
        await setToken(res.token);
        setUser(res.user);
      }
    } catch (e: any) {
      const msg: string = e?.message ?? "";
      setError(msg.includes("already exists") ? t("error_email_exists") : msg.includes("Incorrect") ? t("error_invalid_creds") : msg || t("error_generic"));
    } finally {
      setLoading(false);
    }
  };

  const langToggle = (
    <View style={[styles.langToggle, row(isRTL)]}>
      {(["en", "ar"] as Lang[]).map((l) => (
        <Pressable
          key={l}
          testID={`auth-lang-${l}`}
          onPress={() => setLang(l)}
          style={[styles.langOption, lang === l && styles.langOptionActive]}
        >
          <Text style={[styles.langText, lang === l && styles.langTextActive]}>{l === "en" ? "EN" : "عربي"}</Text>
        </Pressable>
      ))}
    </View>
  );

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        testID="auth-screen"
      >
        <View style={styles.topRow}>
          <View>
            <Text style={[styles.brand, txtAlign(isRTL)]}>{t("app_name")}</Text>
          </View>
          {langToggle}
        </View>

        <View style={styles.heroWrap}>
          <Image source={{ uri: HERO }} style={styles.hero} resizeMode="cover" />
          <View style={styles.heroOverlay}>
            <Text style={[styles.heroTitle, txtAlign(isRTL)]}>{t("auth_welcome")}</Text>
            <Text style={[styles.heroSub, txtAlign(isRTL)]}>{t("auth_welcome_sub")}</Text>
          </View>
        </View>

        <View style={[styles.tabs, row(isRTL)]}>
          <Pressable
            testID="auth-toggle-signin"
            onPress={() => setMode("signin")}
            style={[styles.tab, mode === "signin" && styles.tabActive]}
          >
            <Text style={[styles.tabText, mode === "signin" && styles.tabTextActive]}>{t("signin")}</Text>
          </Pressable>
          <Pressable
            testID="auth-toggle-signup"
            onPress={() => setMode("signup")}
            style={[styles.tab, mode === "signup" && styles.tabActive]}
          >
            <Text style={[styles.tabText, mode === "signup" && styles.tabTextActive]}>{t("signup")}</Text>
          </Pressable>
        </View>

        {error ? (
          <View style={styles.errorBanner} testID="auth-error">
            <Ionicons name="alert-circle" size={16} color={colors.onError} />
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        <View style={styles.form}>
          {mode === "signup" ? (
            <Field
              label={t("full_name")}
              testID="auth-name-input"
              value={name}
              onChangeText={setName}
              placeholder="Sara Ahmed"
              autoCapitalize="words"
            />
          ) : null}
          <Field
            label={t("email")}
            testID="auth-email-input"
            value={email}
            onChangeText={setEmail}
            placeholder="you@school.edu"
            keyboardType="email-address"
            autoCapitalize="none"
          />
          <Field
            label={t("password")}
            testID="auth-password-input"
            value={password}
            onChangeText={setPassword}
            placeholder="••••••••"
            secureTextEntry
          />

          {mode === "signup" ? (
            <View style={{ gap: spacing.md }}>
              <View style={{ gap: spacing.sm }}>
                <Text style={[styles.fieldLabel, txtAlign(isRTL)]}>{t("signup_role_label")}</Text>
                <View style={[{ gap: spacing.sm }, row(isRTL)]}>
                  {(["student", "teacher"] as const).map((signupRole) => (
                    <Pressable
                      key={signupRole}
                      testID={`auth-role-${signupRole}`}
                      onPress={() => setRole(signupRole)}
                      style={[styles.levelChip, role === signupRole && styles.levelChipActive]}
                    >
                      <Text style={[styles.levelText, role === signupRole && styles.levelTextActive]}>
                        {t(signupRole === "student" ? "signup_student" : "signup_teacher")}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
              <View style={{ gap: spacing.sm }}>
                <Text style={[styles.fieldLabel, txtAlign(isRTL)]}>{t("level_label")}</Text>
                <View style={[{ gap: spacing.sm }, row(isRTL)]}>
                  <Pressable
                    testID="auth-level-school"
                    onPress={() => setLevel("school")}
                    style={[styles.levelChip, level === "school" && styles.levelChipActive]}
                  >
                    <Ionicons name="school" size={16} color={level === "school" ? colors.onBrandPrimary : colors.onSurfaceTertiary} />
                    <Text style={[styles.levelText, level === "school" && styles.levelTextActive]}>{t("school")}</Text>
                  </Pressable>
                  <Pressable
                    testID="auth-level-university"
                    onPress={() => setLevel("university")}
                    style={[styles.levelChip, level === "university" && styles.levelChipActive]}
                  >
                    <Ionicons name="library" size={16} color={level === "university" ? colors.onBrandPrimary : colors.onSurfaceTertiary} />
                    <Text style={[styles.levelText, level === "university" && styles.levelTextActive]}>{t("university")}</Text>
                  </Pressable>
                </View>
              </View>
            </View>
          ) : null}

          <PrimaryButton
            label={mode === "signin" ? t("signin_cta") : t("signup_cta")}
            onPress={submit}
            loading={loading}
            disabled={loading || googleLoading}
            testID="auth-submit-button"
          />

          <View style={styles.dividerRow}>
            <View style={styles.divider} />
            <Text style={styles.dividerText}>or</Text>
            <View style={styles.divider} />
          </View>

          <Pressable
            testID="auth-google-button"
            onPress={handleGoogle}
            disabled={googleLoading || loading}
            style={({ pressed }) => [styles.googleButton, pressed && { opacity: 0.85 }]}
          >
            <Ionicons name="logo-google" size={18} color={colors.onSurface} />
            <Text style={styles.googleText}>{googleLoading ? "…" : t("continue_google")}</Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const useStyles = makeStyles((colors) => ({
  safe: { flex: 1, backgroundColor: colors.surface },
  scroll: { flex: 1 },
  content: { padding: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.lg },
  topRow: { alignItems: "center", justifyContent: "space-between" },
  brand: { fontSize: 22, fontWeight: "800", color: colors.brandPrimary },
  langToggle: {
    backgroundColor: colors.surfaceTertiary,
    borderRadius: radius.pill,
    padding: 3,
  },
  langOption: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill },
  langOptionActive: { backgroundColor: colors.brandPrimary },
  langText: { fontSize: 12, fontWeight: "700", color: colors.onSurfaceTertiary },
  langTextActive: { color: colors.onBrandPrimary },
  heroWrap: {
    height: 190,
    borderRadius: radius.lg,
    overflow: "hidden",
  },
  hero: { ...({} as any), width: "100%", height: "100%" },
  heroOverlay: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    padding: spacing.lg,
    backgroundColor: "rgba(31,28,24,0.55)",
  },
  heroTitle: { color: "#FFFFFF", fontSize: 22, fontWeight: "800" },
  heroSub: { color: "#F5EFEB", fontSize: 13, marginTop: 4, lineHeight: 18 },
  tabs: {
    backgroundColor: colors.surfaceTertiary,
    borderRadius: radius.md,
    padding: 4,
  },
  tab: { flex: 1, height: 40, borderRadius: radius.sm, alignItems: "center", justifyContent: "center" },
  tabActive: { backgroundColor: colors.surface, shadowColor: "#000", shadowOpacity: 0.08, shadowRadius: 4, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  tabText: { color: colors.muted, fontWeight: "600", fontSize: 14 },
  tabTextActive: { color: colors.brandPrimary },
  errorBanner: {
    backgroundColor: colors.error,
    borderRadius: radius.sm,
    padding: spacing.md,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  errorText: { color: colors.onError, fontSize: 13, fontWeight: "600", flex: 1 },
  form: { gap: spacing.md },
  fieldLabel: { color: colors.onSurfaceSecondary, fontSize: 13, fontWeight: "600" },
  levelChip: {
    flex: 1,
    height: 48,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
  },
  levelChipActive: { backgroundColor: colors.brandPrimary, borderColor: colors.brandPrimary },
  levelText: { color: colors.onSurfaceTertiary, fontWeight: "600", fontSize: 14 },
  levelTextActive: { color: colors.onBrandPrimary },
  dividerRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, marginTop: spacing.xs },
  divider: { flex: 1, height: 1, backgroundColor: colors.divider },
  dividerText: { color: colors.muted, fontSize: 12 },
  googleButton: {
    height: 50,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
  },
  googleText: { color: colors.onSurface, fontWeight: "700", fontSize: 15 },
} as const));
