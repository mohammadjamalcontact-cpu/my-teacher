// Security & Privacy: Google account state, active sessions, change
// password, sign out of all devices, and delete account with confirmation.
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { useRouter } from "expo-router";
import { openBrowserAsync } from "expo-web-browser";
import { useCallback, useEffect, useState } from "react";
import { Modal, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api, clearToken } from "@/src/api";
import { useAuth } from "@/src/auth";
import { row, txtAlign, useI18n } from "@/src/i18n";
import { makeStyles, radius, spacing, useTheme } from "@/src/theme";
import { useToast } from "@/src/toast";

type SecurityUser = { provider?: string };

export default function SecurityScreen() {
  const { t, isRTL } = useI18n();
  const { colors } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const showToast = useToast();
  const { user, setUser, signOut } = useAuth();

  const me = user as unknown as SecurityUser | null;
  const isGoogle = (me?.provider ?? "password") === "google";

  const [sessions, setSessions] = useState<number | null>(null);
  const [pwOpen, setPwOpen] = useState(false);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [googleOpen, setGoogleOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadSessions = useCallback(async () => {
    try {
      const data = await api<{ count: number }>("/auth/sessions");
      setSessions(data.count);
    } catch {
      setSessions(null);
    }
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const data = await api<{ count: number }>("/auth/sessions");
        if (alive) setSessions(data.count);
      } catch {
        if (alive) setSessions(null);
      }
    })();
    return () => { alive = false; };
  }, []);

  if (!user) return null;

  const closePassword = () => {
    setPwOpen(false);
    setCurrent("");
    setNext("");
    setConfirm("");
  };

  const savePassword = async () => {
    if (saving) return;
    if (next.length < 6) {
      showToast(t("password_short"), "error");
      return;
    }
    if (next !== confirm) {
      showToast(t("sec_password_mismatch"), "error");
      return;
    }
    setSaving(true);
    try {
      const fresh = await api("/auth/password", {
        method: "POST",
        body: { current_password: current, new_password: next },
      });
      setUser(fresh as any);
      closePassword();
      showToast(t("sec_password_saved"), "success");
    } catch (e: any) {
      const msg = String(e?.message ?? "");
      showToast(msg.includes("Incorrect current") ? t("sec_wrong_current") : t("error_generic"), "error");
    } finally {
      setSaving(false);
    }
  };

  const signOutAll = async () => {
    try {
      await api("/auth/logout-all", { method: "POST", body: {} });
    } catch {
      showToast(t("error_generic"), "error");
      return;
    }
    await clearToken();
    setUser(null);
    showToast(t("sec_signed_out_all"), "success");
  };

  const confirmDelete = async () => {
    if (deleting) return;
    setDeleting(true);
    try {
      await api("/users/me", { method: "DELETE", body: { password: deletePassword } });
      await clearToken();
      setUser(null);
      setDeleteOpen(false);
    } catch (e: any) {
      const status = e?.status;
      showToast(status === 401 ? t("sec_wrong_password") : t("error_generic"), "error");
    } finally {
      setDeleting(false);
    }
  };

  const Field = ({
    label,
    value,
    onChangeText,
    testID,
  }: {
    label: string;
    value: string;
    onChangeText: (v: string) => void;
    testID: string;
  }) => (
    <View style={{ gap: 3 }}>
      <Text style={[styles.fieldLabel, txtAlign(isRTL)]}>{label}</Text>
      <TextInput
        testID={testID}
        value={value}
        onChangeText={onChangeText}
        secureTextEntry
        autoCapitalize="none"
        autoCorrect={false}
        placeholderTextColor={colors.muted}
        style={[styles.input, txtAlign(isRTL)]}
      />
    </View>
  );

  const sessionCount = Math.max(1, sessions ?? 1);
  const sessionText = sessionCount === 1 ? `1 ${t("sec_this_device")}` : `${sessionCount} ${t("sec_sessions").toLowerCase()}`;

  return (
    <View style={[styles.root, { backgroundColor: colors.surface }]} testID="security-screen">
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
            testID="security-back"
            onPress={() => router.back()}
            style={({ pressed }) => [styles.backButton, pressed && { opacity: 0.85 }]}
            accessibilityRole="button"
            accessibilityLabel={t("back_to_account")}
          >
            <Ionicons name={isRTL ? "arrow-forward" : "arrow-back"} size={19} color={colors.onSurface} />
          </Pressable>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Pressable testID="security-back-link" onPress={() => router.back()} accessibilityRole="link">
              <Text style={[styles.eyebrow, txtAlign(isRTL)]}>{t("back_to_account").toUpperCase()}</Text>
            </Pressable>
            <Text style={[styles.title, txtAlign(isRTL)]}>{t("security_privacy")}</Text>
          </View>
        </View>

        {/* Security card */}
        <View style={styles.card}>
          <View style={[styles.infoRow, styles.rowDivider, row(isRTL)]}>
            <Text style={[styles.infoLabel, txtAlign(isRTL)]}>{t("sec_google")}</Text>
            <Text
              style={[
                styles.infoValue,
                { color: isGoogle ? colors.brandPrimary : colors.muted },
              ]}
            >
              {isGoogle ? t("sec_connected") : t("sec_not_connected")}
            </Text>
          </View>

          <View style={[styles.infoRow, styles.rowDivider, row(isRTL)]}>
            <Text style={[styles.infoLabel, txtAlign(isRTL)]}>{t("sec_sessions")}</Text>
            <Text style={[styles.infoValueMuted, txtAlign(isRTL)]}>{sessionText}</Text>
          </View>

          <Pressable
            testID="security-change-password"
            onPress={() => (isGoogle ? setGoogleOpen(true) : setPwOpen(true))}
            style={({ pressed }) => [styles.actionButton, pressed && { opacity: 0.9 }]}
            accessibilityRole="button"
          >
            <Text style={styles.actionText}>{t("sec_change_password")}</Text>
          </Pressable>

          <Pressable
            testID="security-sign-out-all"
            onPress={signOutAll}
            style={({ pressed }) => [styles.actionButton, pressed && { opacity: 0.9 }]}
            accessibilityRole="button"
          >
            <Text style={styles.actionText}>{t("sec_sign_out_all")}</Text>
          </Pressable>

          <Pressable
            testID="security-delete-account"
            onPress={() => setDeleteOpen(true)}
            style={({ pressed }) => [styles.deleteButton, pressed && { opacity: 0.9 }]}
            accessibilityRole="button"
          >
            <Text style={styles.deleteText}>{t("sec_delete_account")}</Text>
          </Pressable>
        </View>
      </ScrollView>

      {/* Change password */}
      <Modal visible={pwOpen} transparent animationType="fade" onRequestClose={closePassword}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={[styles.modalTitle, txtAlign(isRTL)]}>{t("sec_change_password")}</Text>
            <View style={{ gap: spacing.md }}>
              <Field label={t("sec_current")} value={current} onChangeText={setCurrent} testID="security-current" />
              <Field label={t("sec_new")} value={next} onChangeText={setNext} testID="security-new" />
              <Field label={t("sec_confirm_new")} value={confirm} onChangeText={setConfirm} testID="security-confirm-new" />
            </View>
            <View style={[styles.actionRow, row(isRTL)]}>
              <Pressable
                testID="security-password-cancel"
                onPress={closePassword}
                style={({ pressed }) => [styles.cancelButton, pressed && { opacity: 0.9 }]}
                accessibilityRole="button"
              >
                <Text style={styles.cancelText}>{t("cancel")}</Text>
              </Pressable>
              <Pressable
                testID="security-password-save"
                onPress={savePassword}
                style={({ pressed }) => [styles.confirmButton, pressed && { opacity: 0.9 }]}
                accessibilityRole="button"
              >
                <Text style={styles.confirmText}>{saving ? t("saving") : t("sec_save_password")}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Google password is managed outside the app */}
      <Modal
        visible={googleOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setGoogleOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard} testID="security-google-modal">
            <Text style={[styles.modalTitle, txtAlign(isRTL)]}>{t("sec_google_pw_title")}</Text>
            <Text style={[styles.modalBody, txtAlign(isRTL)]}>{t("sec_google_pw_body")}</Text>
            <View style={[styles.actionRow, row(isRTL)]}>
              <Pressable
                testID="security-open-google"
                onPress={() => {
                  setGoogleOpen(false);
                  openBrowserAsync("https://myaccount.google.com/security").catch(() => {});
                }}
                style={({ pressed }) => [styles.confirmButton, pressed && { opacity: 0.9 }]}
                accessibilityRole="link"
              >
                <Text style={styles.confirmText}>{t("sec_open_google")}</Text>
              </Pressable>
            </View>
            <Pressable
              testID="security-google-close"
              onPress={() => setGoogleOpen(false)}
              style={({ pressed }) => [styles.cancelButton, pressed && { opacity: 0.9 }]}
              accessibilityRole="button"
            >
              <Text style={styles.cancelText}>{t("cancel")}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Delete account */}
      <Modal
        visible={deleteOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setDeleteOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={[styles.modalTitle, txtAlign(isRTL)]}>{t("sec_delete_title")}</Text>
            <Text style={[styles.modalBody, txtAlign(isRTL)]}>{t("sec_delete_body")}</Text>
            {!isGoogle ? (
              <Field
                label={t("sec_enter_password")}
                value={deletePassword}
                onChangeText={setDeletePassword}
                testID="security-delete-password"
              />
            ) : null}
            <View style={[styles.actionRow, row(isRTL)]}>
              <Pressable
                testID="security-delete-cancel"
                onPress={() => {
                  setDeleteOpen(false);
                  setDeletePassword("");
                }}
                style={({ pressed }) => [styles.cancelButton, pressed && { opacity: 0.9 }]}
                accessibilityRole="button"
              >
                <Text style={styles.cancelText}>{t("cancel")}</Text>
              </Pressable>
              <Pressable
                testID="security-delete-confirm"
                onPress={confirmDelete}
                style={({ pressed }) => [styles.dangerButton, pressed && { opacity: 0.9 }]}
                accessibilityRole="button"
              >
                <Text style={styles.dangerText}>{deleting ? t("saving") : t("sec_confirm_delete")}</Text>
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
    gap: spacing.sm,
    shadowColor: colors.shadow,
    shadowOpacity: 0.07,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
  },
  infoRow: {
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  rowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  infoLabel: { fontSize: 14, color: colors.onSurface, flex: 1 },
  infoValue: { fontSize: 11, fontWeight: "700" },
  infoValueMuted: { fontSize: 11, color: colors.muted, fontWeight: "700" },

  actionButton: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
  },
  actionText: { fontSize: 12, fontWeight: "700", color: colors.onSurface },
  deleteButton: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.error,
    alignItems: "center",
    justifyContent: "center",
  },
  deleteText: { fontSize: 12, fontWeight: "700", color: colors.onError },

  modalBackdrop: {
    flex: 1,
    backgroundColor: colors.shadow,
    opacity: 0.55,
    justifyContent: "center",
    padding: spacing.lg + spacing.xs,
  },
  modalCard: {
    backgroundColor: colors.card,
    borderRadius: radius.xxl,
    padding: spacing.xl,
    gap: spacing.md,
    shadowColor: colors.shadow,
    shadowOpacity: 0.12,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
    elevation: 5,
  },
  modalTitle: { fontSize: 22, fontWeight: "600", color: colors.onSurface, lineHeight: 28 },
  modalBody: { fontSize: 12, color: colors.muted, lineHeight: 17 },

  fieldLabel: { fontSize: 11, fontWeight: "700", color: colors.muted, letterSpacing: 0.3 },
  input: {
    height: 42,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceSecondary,
    paddingHorizontal: spacing.md,
    fontSize: 14,
    color: colors.onSurface,
    outlineStyle: "none",
  } as any,

  actionRow: { gap: spacing.sm },
  cancelButton: {
    flex: 1,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelText: { fontSize: 12, fontWeight: "700", color: colors.onSurface },
  confirmButton: {
    flex: 1,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.brandPrimary,
    alignItems: "center",
    justifyContent: "center",
  },
  confirmText: { fontSize: 12, fontWeight: "700", color: colors.onBrandPrimary },
  dangerButton: {
    flex: 1,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.error,
    alignItems: "center",
    justifyContent: "center",
  },
  dangerText: { fontSize: 12, fontWeight: "700", color: colors.onError },
} as const));
