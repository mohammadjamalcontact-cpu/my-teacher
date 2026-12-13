// Help center: searchable FAQ, real troubleshooting guidance, and a support
// form that saves the message on the server (POST /api/support/requests).
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Modal, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { row, txtAlign, useI18n } from "@/src/i18n";
import { makeStyles, radius, spacing, useTheme } from "@/src/theme";
import { useToast } from "@/src/toast";

export default function HelpScreen() {
  const { t, isRTL } = useI18n();
  const { colors } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const showToast = useToast();

  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(0);
  const [openTrouble, setOpenTrouble] = useState("");
  const [supportOpen, setSupportOpen] = useState(false);
  const [category, setCategory] = useState("general");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);

  const categories = [
    { key: "general", label: t("support_cat_general") },
    { key: "account", label: t("support_cat_account") },
    { key: "learning", label: t("support_cat_learning") },
    { key: "technical", label: t("support_cat_technical") },
    { key: "feedback", label: t("support_cat_feedback") },
    { key: "report", label: t("support_cat_report") },
  ];

  const sendSupport = async () => {
    if (sending) return;
    const text = message.trim();
    if (text.length < 10) {
      showToast(t("support_too_short"), "error");
      return;
    }
    setSending(true);
    try {
      await api("/support/requests", { method: "POST", body: { category, message: text } });
      setSupportOpen(false);
      setMessage("");
      setCategory("general");
      showToast(t("support_sent"), "success");
    } catch {
      showToast(t("support_error"), "error");
    } finally {
      setSending(false);
    }
  };

  const faqs = [
    { q: t("faq1_q"), a: t("faq1_a") },
    { q: t("faq2_q"), a: t("faq2_a") },
    { q: t("faq3_q"), a: t("faq3_a") },
  ];
  const needle = query.trim().toLowerCase();
  const shown = faqs
    .map((item, index) => ({ ...item, index }))
    .filter((item) => !needle || `${item.q} ${item.a}`.toLowerCase().includes(needle));

  return (
    <View style={[styles.root, { backgroundColor: colors.surface }]} testID="help-screen">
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
            testID="help-back"
            onPress={() => router.back()}
            style={({ pressed }) => [styles.backButton, pressed && { opacity: 0.85 }]}
            accessibilityRole="button"
            accessibilityLabel={t("back_to_account")}
          >
            <Ionicons name={isRTL ? "arrow-forward" : "arrow-back"} size={19} color={colors.onSurface} />
          </Pressable>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[styles.eyebrow, txtAlign(isRTL)]}>{t("support_eyebrow").toUpperCase()}</Text>
            <Text style={[styles.title, txtAlign(isRTL)]}>{t("help_center")}</Text>
          </View>
        </View>

        {/* Search */}
        <View style={styles.searchWrap}>
          <Ionicons name="search" size={17} color={colors.muted} />
          <TextInput
            testID="help-search"
            value={query}
            onChangeText={setQuery}
            placeholder={t("search_help")}
            placeholderTextColor={colors.muted}
            style={[styles.searchInput, txtAlign(isRTL)]}
          />
        </View>

        {/* FAQ */}
        <View style={{ gap: spacing.xs }}>
          <Text style={[styles.sectionTitle, txtAlign(isRTL)]}>{t("faqs")}</Text>

          {shown.map((item) => {
            const expanded = open === item.index;
            return (
              <View key={item.index} style={styles.faqCard}>
                <Pressable
                  testID={`help-faq-${item.index}`}
                  onPress={() => setOpen(expanded ? -1 : item.index)}
                  style={[styles.faqToggle, row(isRTL)]}
                  accessibilityRole="button"
                  accessibilityState={{ expanded }}
                >
                  <Text style={[styles.faqQuestion, { flex: 1 }]}>{item.q}</Text>
                  <Ionicons
                    name={expanded ? "chevron-up" : "chevron-down"}
                    size={16}
                    color={colors.muted}
                  />
                </Pressable>
                {expanded ? <Text style={[styles.faqAnswer, txtAlign(isRTL)]}>{item.a}</Text> : null}
              </View>
            );
          })}

          {shown.length === 0 ? (
            <View style={styles.faqCard}>
              <Text style={styles.faqAnswer}>{t("no_results")}</Text>
            </View>
          ) : null}
        </View>

        {/* Troubleshooting */}
        <View style={{ gap: spacing.xs }}>
          <Text style={[styles.sectionTitle, txtAlign(isRTL)]}>{t("troubleshooting")}</Text>

          {[
            {
              icon: "mic-outline",
              title: t("ts_voice_title"),
              sub: t("ts_voice_sub"),
              body: t("ts_voice_body"),
              testID: "help-ts-voice",
            },
            {
              icon: "sync-outline",
              title: t("ts_sync_title"),
              sub: t("ts_sync_sub"),
              body: t("ts_sync_body"),
              testID: "help-ts-sync",
            },
          ].map((item) => {
            const expanded = openTrouble === item.testID;
            return (
              <View key={item.testID} style={styles.rowCard}>
                <Pressable
                  testID={item.testID}
                  onPress={() => setOpenTrouble(expanded ? "" : item.testID)}
                  style={[styles.rowToggle, row(isRTL)]}
                  accessibilityRole="button"
                  accessibilityState={{ expanded }}
                >
                  <View style={[styles.rowLeft, row(isRTL)]}>
                    <View style={styles.rowIcon}>
                      <Ionicons name={item.icon as any} size={17} color={colors.brandPrimary} />
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={[styles.rowTitle, txtAlign(isRTL)]}>{item.title}</Text>
                      <Text style={[styles.rowSub, txtAlign(isRTL)]}>{item.sub}</Text>
                    </View>
                  </View>
                  <Ionicons
                    name={expanded ? "chevron-up" : isRTL ? "chevron-back" : "chevron-forward"}
                    size={16}
                    color={colors.muted}
                  />
                </Pressable>
                {expanded ? (
                  <Text style={[styles.rowBody, txtAlign(isRTL)]} testID={`${item.testID}-body`}>
                    {item.body}
                  </Text>
                ) : null}
              </View>
            );
          })}
        </View>

        {/* Contact */}
        <View style={styles.contactCard}>
          <Text style={styles.contactEyebrow}>{t("need_help").toUpperCase()}</Text>
          <Text style={[styles.contactTitle, txtAlign(isRTL)]}>{t("contact_support")}</Text>
          <Text style={[styles.contactSub, txtAlign(isRTL)]}>{t("contact_sub")}</Text>
          <Pressable
            testID="help-send-support"
            onPress={() => setSupportOpen(true)}
            style={({ pressed }) => [styles.contactButton, row(isRTL), pressed && { opacity: 0.9 }]}
            accessibilityRole="button"
          >
            <Ionicons name="chatbubbles-outline" size={15} color={colors.onBrandPrimary} />
            <Text style={styles.contactButtonText}>{t("send_support")}</Text>
          </Pressable>
        </View>
      </ScrollView>

      {/* Support request */}
      <Modal
        visible={supportOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setSupportOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard} testID="help-support-modal">
            <Text style={[styles.modalTitle, txtAlign(isRTL)]}>{t("support_form_title")}</Text>

            <Text style={[styles.fieldLabel, txtAlign(isRTL)]}>{t("support_category")}</Text>
            <View style={[styles.categoryWrap, row(isRTL)]}>
              {categories.map((item) => {
                const on = category === item.key;
                return (
                  <Pressable
                    key={item.key}
                    testID={`support-category-${item.key}`}
                    onPress={() => setCategory(item.key)}
                    style={[styles.categoryChip, on && { backgroundColor: colors.brandPrimary }]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                  >
                    <Text style={[styles.categoryText, on && { color: colors.onBrandPrimary }]}>
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={[styles.fieldLabel, txtAlign(isRTL)]}>{t("support_message")}</Text>
            <TextInput
              testID="support-message"
              value={message}
              onChangeText={setMessage}
              placeholder={t("support_message_ph")}
              placeholderTextColor={colors.muted}
              multiline
              maxLength={2000}
              style={[styles.messageInput, txtAlign(isRTL)]}
            />

            <View style={[styles.modalActions, row(isRTL)]}>
              <Pressable
                testID="support-cancel"
                onPress={() => setSupportOpen(false)}
                style={({ pressed }) => [styles.cancelButton, pressed && { opacity: 0.9 }]}
                accessibilityRole="button"
              >
                <Text style={styles.cancelText}>{t("support_close")}</Text>
              </Pressable>
              <Pressable
                testID="support-submit"
                onPress={sendSupport}
                style={({ pressed }) => [styles.submitButton, pressed && { opacity: 0.9 }]}
                accessibilityRole="button"
              >
                <Text style={styles.submitText}>{sending ? t("saving") : t("support_send")}</Text>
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

  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    height: 46,
    borderRadius: radius.pill,
    backgroundColor: colors.card,
    shadowColor: colors.shadow,
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  searchInput: { flex: 1, fontSize: 13, color: colors.onSurface, outlineStyle: "none" } as any,

  sectionTitle: { fontSize: 15, fontWeight: "700", color: colors.onSurface },

  faqCard: {
    backgroundColor: colors.card,
    borderRadius: radius.xxl,
    padding: spacing.md,
    gap: spacing.xs,
    shadowColor: colors.shadow,
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  faqToggle: { alignItems: "center", gap: spacing.sm },
  faqQuestion: { fontSize: 13, fontWeight: "700", color: colors.onSurface },
  faqAnswer: { fontSize: 12, color: colors.muted, lineHeight: 18 },

  rowCard: {
    backgroundColor: colors.card,
    borderRadius: radius.xxl,
    padding: spacing.md,
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    shadowColor: colors.shadow,
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  rowToggle: { alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  rowBody: { fontSize: 12, color: colors.muted, lineHeight: 18, marginTop: spacing.xs },
  rowLeft: { alignItems: "center", gap: spacing.md, flex: 1, minWidth: 0 },
  rowIcon: {
    width: 38,
    height: 38,
    borderRadius: radius.md,
    backgroundColor: colors.brandTertiary,
    alignItems: "center",
    justifyContent: "center",
  },
  rowTitle: { fontSize: 13, fontWeight: "700", color: colors.onSurface },
  rowSub: { fontSize: 11, color: colors.muted, marginTop: 1 },

  contactCard: {
    backgroundColor: colors.focalButton,
    borderRadius: radius.xxl,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  contactEyebrow: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.8,
    color: colors.onFocalButton,
    opacity: 0.75,
  },
  contactTitle: { fontSize: 22, fontWeight: "500", lineHeight: 28, color: colors.onFocalButton },
  contactSub: { fontSize: 12, lineHeight: 18, color: colors.onFocalButton, opacity: 0.85 },
  contactButton: {
    height: 42,
    borderRadius: radius.pill,
    backgroundColor: colors.brandPrimary,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: spacing.xs,
  },
  contactButtonText: { fontSize: 12, fontWeight: "700", color: colors.onBrandPrimary },

  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(19,20,17,0.55)",
    justifyContent: "center",
    padding: spacing.lg + spacing.xs,
  },
  modalCard: {
    backgroundColor: colors.card,
    borderRadius: radius.xxl,
    padding: spacing.xl,
    gap: spacing.sm,
  },
  modalTitle: { fontSize: 20, fontWeight: "600", color: colors.onSurface, lineHeight: 26 },
  fieldLabel: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.6,
    color: colors.muted,
    textTransform: "uppercase",
    marginTop: spacing.xs,
  },
  categoryWrap: { flexWrap: "wrap", gap: spacing.xs },
  categoryChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceSecondary,
  },
  categoryText: { fontSize: 11, fontWeight: "700", color: colors.onSurface },
  messageInput: {
    minHeight: 100,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceSecondary,
    padding: spacing.md,
    fontSize: 13,
    color: colors.onSurface,
    textAlignVertical: "top",
    outlineStyle: "none",
  } as any,
  modalActions: { gap: spacing.sm, marginTop: spacing.sm },
  cancelButton: {
    flex: 1,
    height: 42,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelText: { fontSize: 12, fontWeight: "700", color: colors.onSurface },
  submitButton: {
    flex: 2,
    height: 42,
    borderRadius: radius.pill,
    backgroundColor: colors.brandPrimary,
    alignItems: "center",
    justifyContent: "center",
  },
  submitText: { fontSize: 12, fontWeight: "700", color: colors.onBrandPrimary },
} as const));
