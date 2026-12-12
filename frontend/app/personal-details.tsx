// Personal details: identity header, library overview, personal shelf card,
// library list, language, calculator toggle, study level, more learning.
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { useRouter } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { useAuth } from "@/src/auth";
import { row, txtAlign, useI18n, type Lang } from "@/src/i18n";
import { makeStyles, radius, spacing, useTheme } from "@/src/theme";
import { useToast } from "@/src/toast";

type LibTab = "all" | "books" | "courses";

export default function PersonalDetailsScreen() {
  const { t, lang, setLang, isRTL } = useI18n();
  const { colors } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const queryClient = useQueryClient();
  const showToast = useToast();
  const { user, setUser, signOut } = useAuth();

  const [libTab, setLibTab] = useState<LibTab>("all");
  const [search, setSearch] = useState("");

  if (!user) return null;

  const updateLevel = async (level: "school" | "university") => {
    try {
      const fresh = await api("/users/me", { method: "PATCH", body: { level } });
      setUser(fresh as any);
      queryClient.invalidateQueries({ queryKey: ["progress"] });
    } catch {}
  };

  const changeLang = (l: Lang) => {
    setLang(l);
    queryClient.invalidateQueries({ queryKey: ["progress"] });
  };

  const Stat = ({ icon, value, label }: { icon: string; value: number; label: string }) => (
    <View style={styles.statCard}>
      <View style={styles.statIcon}>
        <Ionicons name={icon as any} size={15} color={colors.brandPrimary} />
      </View>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );

  const LinkRow = ({ icon, label, onPress, testID }: { icon: string; label: string; onPress: () => void; testID: string }) => (
    <Pressable
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [styles.rowCard, row(isRTL), pressed && { opacity: 0.85 }]}
      accessibilityRole="button"
    >
      <View style={[styles.rowLeft, row(isRTL)]}>
        <View style={styles.rowIcon}>
          <Ionicons name={icon as any} size={15} color={colors.brandPrimary} />
        </View>
        <Text style={styles.rowLabel}>{label}</Text>
      </View>
      <Ionicons name={isRTL ? "chevron-back" : "chevron-forward"} size={16} color={colors.muted} />
    </Pressable>
  );

  return (
    <View style={[styles.root, { backgroundColor: colors.surface }]} testID="personal-details-screen">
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
            testID="details-back"
            onPress={() => router.back()}
            style={({ pressed }) => [styles.backButton, pressed && { opacity: 0.85 }]}
            accessibilityRole="button"
            accessibilityLabel={t("back_to_profile")}
          >
            <Ionicons name={isRTL ? "arrow-forward" : "arrow-back"} size={19} color={colors.onSurface} />
          </Pressable>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[styles.eyebrow, txtAlign(isRTL)]}>{t("back_to_profile").toUpperCase()}</Text>
            <Text style={[styles.title, txtAlign(isRTL)]}>{t("personal_details")}</Text>
            <Text style={[styles.sub, txtAlign(isRTL)]}>{t("details_sub")}</Text>
          </View>
        </View>

        {/* Overview */}
        <View style={[styles.statsRow, row(isRTL)]}>
          <Stat icon="book-outline" value={0} label={t("books_uploaded")} />
          <Stat icon="school-outline" value={0} label={t("courses_created")} />
          <Stat icon="folder-open-outline" value={0} label={t("files_in_library")} />
        </View>

        {/* Shelf card */}
        <View style={styles.shelfCard}>
          <Text style={styles.shelfEyebrow}>{t("shelf_eyebrow").toUpperCase()}</Text>
          <Text style={[styles.shelfTitle, txtAlign(isRTL)]}>{t("shelf_title")}</Text>
          <Text style={[styles.shelfText, txtAlign(isRTL)]}>{t("shelf_text")}</Text>

          <View style={[styles.shelfButtons, row(isRTL)]}>
            <Pressable
              testID="details-upload-book"
              onPress={() => showToast(t("not_ready"), "info")}
              style={({ pressed }) => [styles.shelfPrimary, row(isRTL), pressed && { opacity: 0.9 }]}
              accessibilityRole="button"
            >
              <Ionicons name="cloud-upload-outline" size={14} color={colors.onBrandPrimary} />
              <Text style={styles.shelfPrimaryText}>{t("upload_book")}</Text>
            </Pressable>
            <Pressable
              testID="details-create-course"
              onPress={() => showToast(t("not_ready"), "info")}
              style={({ pressed }) => [styles.shelfSecondary, row(isRTL), pressed && { opacity: 0.9 }]}
              accessibilityRole="button"
            >
              <Ionicons name="add" size={14} color={colors.onSurface} />
              <Text style={styles.shelfSecondaryText}>{t("create_course")}</Text>
            </Pressable>
          </View>
        </View>

        {/* Library */}
        <View style={{ gap: spacing.sm }}>
          <View>
            <Text style={[styles.eyebrow, txtAlign(isRTL)]}>{t("collection_eyebrow").toUpperCase()}</Text>
            <Text style={[styles.libraryTitle, txtAlign(isRTL)]}>{t("personal_library")}</Text>
          </View>

          <View style={[styles.chipRow, row(isRTL)]}>
            {(
              [
                { key: "all", label: `${t("all_count")} 0` },
                { key: "books", label: `${t("books")} 0` },
                { key: "courses", label: `${t("courses_count")} 0` },
              ] as { key: LibTab; label: string }[]
            ).map((chip) => {
              const on = libTab === chip.key;
              return (
                <Pressable
                  key={chip.key}
                  testID={`details-tab-${chip.key}`}
                  onPress={() => setLibTab(chip.key)}
                  style={[styles.chip, on ? styles.chipOn : styles.chipOff]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                >
                  <Text style={[styles.chipText, { color: on ? colors.onFocalButton : colors.onSurface }]}>
                    {chip.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.searchWrap}>
            <Ionicons name="search" size={16} color={colors.muted} />
            <TextInput
              testID="details-search"
              value={search}
              onChangeText={setSearch}
              placeholder={t("search_library")}
              placeholderTextColor={colors.muted}
              style={[styles.searchInput, txtAlign(isRTL)]}
            />
          </View>

          <View style={styles.emptyCard}>
            <View style={styles.emptyIcon}>
              <Ionicons name="library-outline" size={22} color={colors.brandPrimary} />
            </View>
            <Text style={styles.emptyTitle}>{t("empty_library_title")}</Text>
            <Text style={styles.emptyText}>{t("empty_library_text")}</Text>

            <View style={[styles.emptyButtons, row(isRTL)]}>
              <Pressable
                testID="details-add-book"
                onPress={() => router.push("/all-lessons")}
                style={({ pressed }) => [styles.emptyPrimary, row(isRTL), pressed && { opacity: 0.9 }]}
                accessibilityRole="button"
              >
                <Text style={styles.emptyPrimaryText}>{t("add_book")}</Text>
                <Ionicons name={isRTL ? "chevron-back" : "chevron-forward"} size={13} color={colors.onBrandPrimary} />
              </Pressable>
              <Pressable
                testID="details-create-course-2"
                onPress={() => router.push("/library")}
                style={({ pressed }) => [styles.emptySecondary, row(isRTL), pressed && { opacity: 0.9 }]}
                accessibilityRole="button"
              >
                <Text style={styles.emptySecondaryText}>{t("create_course")}</Text>
                <Ionicons name={isRTL ? "chevron-back" : "chevron-forward"} size={13} color={colors.onSurface} />
              </Pressable>
            </View>
          </View>

          <Text style={[styles.note, txtAlign(isRTL)]}>{t("library_note")}</Text>
        </View>

        {/* Language */}
        <View style={styles.card}>
          <Text style={[styles.cardTitle, txtAlign(isRTL)]}>{t("language")}</Text>
          <View style={[styles.segRow, row(isRTL)]}>
            {(["en", "ar"] as Lang[]).map((l) => {
              const on = lang === l;
              return (
                <Pressable
                  key={l}
                  testID={`details-lang-${l}`}
                  onPress={() => changeLang(l)}
                  style={[styles.seg, on ? styles.segOn : styles.segOff]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                >
                  <Text style={[styles.segText, { color: on ? colors.onBrandPrimary : colors.onSurface }]}>
                    {l === "en" ? t("english") : t("arabic")}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Calculator */}
        <View style={[styles.card, row(isRTL)]}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[styles.cardTitle, txtAlign(isRTL)]}>{t("calculator")}</Text>
            <Text style={[styles.cardSub, txtAlign(isRTL)]}>{t("calculator_sub")}</Text>
          </View>
          <Pressable
            testID="details-calculator-toggle"
            onPress={() => showToast(t("not_ready"), "info")}
            style={styles.switchTrack}
            accessibilityRole="switch"
            accessibilityState={{ checked: false }}
          >
            <View style={styles.switchKnob} />
          </Pressable>
        </View>

        {/* Study level */}
        <View style={styles.card}>
          <Text style={[styles.cardTitle, txtAlign(isRTL)]}>{t("study_level")}</Text>
          <View style={[styles.segRow, row(isRTL)]}>
            {(["school", "university"] as const).map((lv) => {
              const on = user.level === lv;
              return (
                <Pressable
                  key={lv}
                  testID={`details-level-${lv}`}
                  onPress={() => updateLevel(lv)}
                  style={[styles.seg, on ? styles.segOn : styles.segOff]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                >
                  <Text style={[styles.segText, { color: on ? colors.onBrandPrimary : colors.onSurface }]}>
                    {t(lv)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* More learning */}
        <View style={{ gap: spacing.xs }}>
          <Text style={[styles.sectionLabel, txtAlign(isRTL)]}>{t("more_learning")}</Text>
          <LinkRow
            icon="book-outline"
            label={t("my_glossary")}
            onPress={() => router.push("/glossary")}
            testID="details-link-glossary"
          />
          <LinkRow icon="checkbox-outline" label={t("quizzes")} onPress={() => router.push("/practice")} testID="details-link-quizzes" />
          <LinkRow
            icon="mic-outline"
            label={t("pronunciation")}
            onPress={() => router.push("/pronunciation")}
            testID="details-link-pronunciation"
          />
          <LinkRow
            icon="notifications-outline"
            label={t("notifications")}
            onPress={() => router.push("/notifications")}
            testID="details-link-notifications"
          />
        </View>

        {/* Sign out */}
        <View style={{ gap: spacing.sm }}>
          <Pressable
            testID="details-signout"
            onPress={signOut}
            style={({ pressed }) => [styles.signOutButton, row(true), pressed && { opacity: 0.9 }]}
            accessibilityRole="button"
          >
            <Ionicons name="log-out-outline" size={18} color={colors.brandPrimary} />
            <Text style={styles.signOutText}>{t("sign_out")}</Text>
          </Pressable>
          {user.created_at ? (
            <Text style={[styles.memberSince, txtAlign(isRTL)]}>
              {t("member_since")} {new Date(user.created_at).toLocaleDateString()}
            </Text>
          ) : null}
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
  sub: { fontSize: 12, color: colors.muted, marginTop: 2, lineHeight: 17 },

  statsRow: { alignItems: "stretch", gap: spacing.sm },
  statCard: {
    flex: 1,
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
  statIcon: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: colors.brandTertiary,
    alignItems: "center",
    justifyContent: "center",
  },
  statValue: { fontSize: 18, fontWeight: "700", color: colors.onSurface, marginTop: 2 },
  statLabel: { fontSize: 11, color: colors.muted, lineHeight: 15 },

  shelfCard: {
    backgroundColor: colors.focalButton,
    borderRadius: radius.xxl,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  shelfEyebrow: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.8,
    color: colors.onFocalButton,
    opacity: 0.75,
  },
  shelfTitle: { fontSize: 22, fontWeight: "500", lineHeight: 28, color: colors.onFocalButton },
  shelfText: { fontSize: 12, lineHeight: 18, color: colors.onFocalButton, opacity: 0.85 },
  shelfButtons: { gap: spacing.sm, marginTop: spacing.xs },
  shelfPrimary: {
    flex: 1,
    height: 38,
    borderRadius: radius.pill,
    backgroundColor: colors.brandPrimary,
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
  },
  shelfPrimaryText: { fontSize: 12, fontWeight: "700", color: colors.onBrandPrimary },
  shelfSecondary: {
    flex: 1,
    height: 38,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
  },
  shelfSecondaryText: { fontSize: 12, fontWeight: "700", color: colors.onSurface },

  libraryTitle: { fontSize: 22, fontWeight: "600", color: colors.onSurface, marginTop: 2 },
  chipRow: { gap: spacing.xs },
  chip: { paddingHorizontal: spacing.md, paddingVertical: 6, borderRadius: radius.pill },
  chipOn: { backgroundColor: colors.focalButton },
  chipOff: {
    backgroundColor: colors.card,
    shadowColor: colors.shadow,
    shadowOpacity: 0.08,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  chipText: { fontSize: 12, fontWeight: "700" },

  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    height: 42,
    borderRadius: radius.pill,
    backgroundColor: colors.card,
    shadowColor: colors.shadow,
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  searchInput: { flex: 1, fontSize: 13, color: colors.onSurface, outlineStyle: "none" } as any,

  emptyCard: {
    backgroundColor: colors.card,
    borderRadius: radius.xxl,
    padding: spacing.lg,
    alignItems: "center",
    gap: spacing.sm,
    shadowColor: colors.shadow,
    shadowOpacity: 0.07,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 7 },
    elevation: 3,
  },
  emptyIcon: {
    width: 48,
    height: 48,
    borderRadius: radius.lg,
    backgroundColor: colors.brandTertiary,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyTitle: { fontSize: 15, fontWeight: "700", color: colors.onSurface, textAlign: "center" },
  emptyText: { fontSize: 12, color: colors.muted, textAlign: "center", lineHeight: 17 },
  emptyButtons: { alignSelf: "stretch", gap: spacing.sm, marginTop: spacing.xs },
  emptyPrimary: {
    flex: 1,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: colors.brandPrimary,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
  },
  emptyPrimaryText: { fontSize: 12, fontWeight: "700", color: colors.onBrandPrimary },
  emptySecondary: {
    flex: 1,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
  },
  emptySecondaryText: { fontSize: 12, fontWeight: "700", color: colors.onSurface },
  note: { fontSize: 11, color: colors.muted, lineHeight: 16 },

  card: {
    backgroundColor: colors.card,
    borderRadius: radius.xxl,
    padding: spacing.lg,
    gap: spacing.sm,
    shadowColor: colors.shadow,
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 5 },
    elevation: 2,
  },
  cardTitle: { fontSize: 13, fontWeight: "700", color: colors.onSurface },
  cardSub: { fontSize: 12, color: colors.muted, marginTop: 2, lineHeight: 17 },
  segRow: { gap: spacing.sm },
  seg: { flex: 1, height: 40, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  segOn: { backgroundColor: colors.brandPrimary },
  segOff: { backgroundColor: colors.surfaceSecondary },
  segText: { fontSize: 12, fontWeight: "700" },

  switchTrack: {
    width: 44,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.surfaceTertiary,
    justifyContent: "center",
    paddingHorizontal: 2,
  },
  switchKnob: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.card,
    alignSelf: "flex-start",
  },

  sectionLabel: { fontSize: 13, fontWeight: "700", color: colors.muted, paddingHorizontal: 2 },
  rowCard: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    shadowColor: colors.shadow,
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 5 },
    elevation: 2,
  },
  rowLeft: { alignItems: "center", gap: spacing.md, flex: 1, minWidth: 0 },
  rowIcon: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: colors.brandTertiary,
    alignItems: "center",
    justifyContent: "center",
  },
  rowLabel: { fontSize: 14, color: colors.onSurface, flexShrink: 1 },

  signOutButton: {
    height: 48,
    borderRadius: radius.xxl,
    backgroundColor: colors.card,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    shadowColor: colors.shadow,
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 5 },
    elevation: 2,
  },
  signOutText: { fontSize: 14, fontWeight: "700", color: colors.brandPrimary },
  memberSince: { fontSize: 11, color: colors.muted, textAlign: "center" },
} as const));
