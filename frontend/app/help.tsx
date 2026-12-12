// Help center: FAQ list with a search box, two troubleshooting topics and a
// contact card. The FAQ answers are the design copy; trouble topics and the
// support request have no backend yet.
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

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
            { icon: "mic-outline", title: t("ts_voice_title"), sub: t("ts_voice_sub"), testID: "help-ts-voice" },
            { icon: "sync-outline", title: t("ts_sync_title"), sub: t("ts_sync_sub"), testID: "help-ts-sync" },
          ].map((item) => (
            <Pressable
              key={item.testID}
              testID={item.testID}
              onPress={() => showToast(t("not_ready"), "info")}
              style={({ pressed }) => [styles.rowCard, row(isRTL), pressed && { opacity: 0.85 }]}
              accessibilityRole="button"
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
              <Ionicons name={isRTL ? "chevron-back" : "chevron-forward"} size={16} color={colors.muted} />
            </Pressable>
          ))}
        </View>

        {/* Contact */}
        <View style={styles.contactCard}>
          <Text style={styles.contactEyebrow}>{t("need_help").toUpperCase()}</Text>
          <Text style={[styles.contactTitle, txtAlign(isRTL)]}>{t("contact_support")}</Text>
          <Text style={[styles.contactSub, txtAlign(isRTL)]}>{t("contact_sub")}</Text>
          <Pressable
            testID="help-send-support"
            onPress={() => showToast(t("not_ready"), "info")}
            style={({ pressed }) => [styles.contactButton, row(isRTL), pressed && { opacity: 0.9 }]}
            accessibilityRole="button"
          >
            <Ionicons name="chatbubbles-outline" size={15} color={colors.onBrandPrimary} />
            <Text style={styles.contactButtonText}>{t("send_support")}</Text>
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
} as const));
