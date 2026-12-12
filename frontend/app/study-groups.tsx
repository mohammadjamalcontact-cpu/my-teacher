// Study groups: one group per real subject, plus groups you create on this
// device. Join / Joined is a local toggle saved on the device — the server
// has no group members, so no member is ever faked.
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { useAuth } from "@/src/auth";
import { row, txtAlign, useI18n } from "@/src/i18n";
import { makeStyles, radius, spacing, useTheme } from "@/src/theme";
import { storage } from "@/src/utils/storage";

type Lesson = { subject: string; title_en: string; title_ar: string };

type StoredGroup = { id: string; name: string; topic: string; joined: boolean };

export default function StudyGroupsScreen() {
  const { t, lang, isRTL } = useI18n();
  const { colors } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { user } = useAuth();

  const storageKey = `study_groups_${user?.user_id ?? "guest"}`;

  const [savedGroups, setSavedGroups] = useState<StoredGroup[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);
  const [draftName, setDraftName] = useState("");
  const [draftTopic, setDraftTopic] = useState("");

  const lessons = useQuery<{ lessons: Lesson[] }>({
    queryKey: ["lessons", "all"],
    queryFn: () => api("/lessons?q=&level=&type=&subject="),
  });

  const subjects = useMemo(() => {
    const set = new Set<string>();
    for (const lesson of lessons.data?.lessons ?? []) if (lesson.subject) set.add(lesson.subject);
    return Array.from(set);
  }, [lessons.data]);

  // A subject group highlights its first lesson in the current language.
  const highlights = useMemo(() => {
    const map = new Map<string, string>();
    for (const lesson of lessons.data?.lessons ?? []) {
      if (!lesson.subject || map.has(lesson.subject)) continue;
      map.set(lesson.subject, lang === "ar" && lesson.title_ar ? lesson.title_ar : lesson.title_en);
    }
    return map;
  }, [lessons.data, lang]);

  useEffect(() => {
    storage.getItem<string>(storageKey, "").then((raw) => {
      if (raw) {
        try {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) setSavedGroups(parsed);
        } catch {}
      }
      setLoaded(true);
    });
  }, [storageKey]);

  useEffect(() => {
    if (loaded) storage.setItem(storageKey, JSON.stringify(savedGroups));
  }, [savedGroups, loaded, storageKey]);

  useEffect(() => {
    if (!draftTopic && subjects.length) setDraftTopic(subjects[0]);
  }, [subjects, draftTopic]);

  const toggleSaved = (id: string) =>
    setSavedGroups((prev) => prev.map((g) => (g.id === id ? { ...g, joined: !g.joined } : g)));

  const createGroup = () => {
    const name = draftName.trim();
    if (!name) return;
    const group: StoredGroup = {
      id: `grp_${Date.now()}`,
      name,
      topic: draftTopic || t("study_groups"),
      joined: true,
    };
    setSavedGroups((prev) => [group, ...prev]);
    setDraftName("");
    setComposerOpen(false);
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.surface }]} testID="study-groups-screen">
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
              testID="study-groups-back"
              onPress={() => router.back()}
              style={({ pressed }) => [styles.roundButton, pressed && { opacity: 0.85 }]}
              accessibilityRole="button"
              accessibilityLabel={t("community")}
            >
              <Ionicons name={isRTL ? "arrow-forward" : "arrow-back"} size={19} color={colors.onSurface} />
            </Pressable>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.eyebrow, txtAlign(isRTL)]}>{t("peers_eyebrow")}</Text>
              <Text style={[styles.title, txtAlign(isRTL)]}>{t("study_groups")}</Text>
            </View>
          </View>

          <Pressable
            testID="study-groups-create-toggle"
            onPress={() => setComposerOpen((v) => !v)}
            style={({ pressed }) => [styles.createButton, row(true), pressed && { opacity: 0.9 }]}
            accessibilityRole="button"
          >
            <Ionicons name="add" size={14} color={colors.onBrandPrimary} />
            <Text style={styles.createButtonText}>{t("create_label")}</Text>
          </Pressable>
        </View>

        {/* Live banner: your joined groups */}
        <View style={[styles.banner, row(isRTL)]}>
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Text style={[styles.bannerEyebrow, txtAlign(isRTL)]}>{t("live_today").toUpperCase()}</Text>
            <Text style={[styles.bannerTitle, txtAlign(isRTL)]} numberOfLines={2}>
              {savedGroups[0]?.name ?? subjects[0] ?? t("study_groups")}
            </Text>
            <Text style={[styles.bannerSub, txtAlign(isRTL)]}>
              {savedGroups[0]
                ? `${savedGroups[0].topic} · 1 ${t("members_word")}`
                : subjects[0]
                  ? `${highlights.get(subjects[0]) ?? ""}`
                  : "—"}
            </Text>
          </View>
          <View style={styles.bannerIcon}>
            <Ionicons name="people" size={20} color={colors.onSurfaceInverse} />
          </View>
        </View>

        {/* Composer */}
        {composerOpen ? (
          <View style={styles.composer}>
            <Text style={styles.composerTitle}>{t("create_group")}</Text>
            <TextInput
              testID="study-group-name-input"
              value={draftName}
              onChangeText={setDraftName}
              placeholder={t("group_name_ph")}
              placeholderTextColor={colors.muted}
              style={[styles.input, txtAlign(isRTL)]}
            />
            <Text style={styles.fieldLabel}>{t("subject_label")}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.xs }}>
              {subjects.map((subject) => {
                const on = draftTopic === subject;
                return (
                  <Pressable
                    key={subject}
                    testID={`study-group-topic-${subject}`}
                    onPress={() => setDraftTopic(subject)}
                    style={[styles.smallChip, on && { backgroundColor: colors.brandPrimary }]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                  >
                    <Text style={[styles.smallChipText, on && { color: colors.onBrandPrimary }]}>{subject}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            <Pressable
              testID="study-group-create"
              onPress={createGroup}
              style={({ pressed }) => [styles.saveButton, pressed && { opacity: 0.9 }]}
              accessibilityRole="button"
            >
              <Text style={styles.saveButtonText}>{t("create_group_btn")}</Text>
            </Pressable>
          </View>
        ) : null}

        {/* Groups list */}
        <View style={{ gap: spacing.sm }}>
          <Text style={[styles.sectionTitle, txtAlign(isRTL)]}>{t("your_recommended")}</Text>

          <View style={{ gap: spacing.xs }}>
            {savedGroups.map((group) => (
              <View key={group.id} style={[styles.groupRow, row(isRTL)]}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[styles.groupName, txtAlign(isRTL)]} numberOfLines={1}>
                    {group.name}
                  </Text>
                  <Text style={[styles.groupMeta, txtAlign(isRTL)]} numberOfLines={1}>
                    {group.topic} · 1 {t("members_word")} ·{" "}
                    {group.joined ? t("joined_label") : t("join_label")}
                  </Text>
                </View>
                <Pressable
                  testID={`study-group-join-${group.id}`}
                  onPress={() => toggleSaved(group.id)}
                  style={[
                    styles.joinButton,
                    group.joined
                      ? { backgroundColor: colors.surfaceSecondary }
                      : { backgroundColor: colors.brandPrimary },
                  ]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: group.joined }}
                >
                  <Text
                    style={[
                      styles.joinButtonText,
                      { color: group.joined ? colors.onSurface : colors.onBrandPrimary },
                    ]}
                  >
                    {group.joined ? t("joined_label") : t("join_label")}
                  </Text>
                </Pressable>
              </View>
            ))}

            {subjects.map((subject) => (
              <View key={subject} style={[styles.groupRow, row(isRTL)]}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[styles.groupName, txtAlign(isRTL)]} numberOfLines={1}>
                    {subject}
                  </Text>
                  <Text style={[styles.groupMeta, txtAlign(isRTL)]} numberOfLines={1}>
                    {highlights.get(subject)} ·{" "}
                    {(lessons.data?.lessons ?? []).filter((l) => l.subject === subject).length}{" "}
                    {t("lessons_word")}
                  </Text>
                </View>
                <Pressable
                  testID={`study-group-open-${subject}`}
                  onPress={() => router.push(`/course?subject=${encodeURIComponent(subject)}`)}
                  style={[styles.joinButton, { backgroundColor: colors.brandPrimary }]}
                  accessibilityRole="button"
                >
                  <Text style={[styles.joinButtonText, { color: colors.onBrandPrimary }]}>{t("course")}</Text>
                </Pressable>
              </View>
            ))}

            {savedGroups.length === 0 && subjects.length === 0 ? (
              <View style={styles.emptyCard}>
                <Ionicons name="people-outline" size={22} color={colors.muted} />
                <Text style={styles.emptyText}>{lessons.isLoading ? t("loading") : t("no_groups")}</Text>
              </View>
            ) : null}
          </View>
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
  createButton: {
    height: 36,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.brandPrimary,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
  },
  createButtonText: { fontSize: 11, fontWeight: "700", color: colors.onBrandPrimary },

  banner: {
    backgroundColor: colors.focalButton,
    borderRadius: radius.xxl,
    padding: spacing.lg,
    alignItems: "center",
    gap: spacing.md,
    shadowColor: colors.shadow,
    shadowOpacity: 0.18,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 4,
  },
  bannerEyebrow: { fontSize: 11, fontWeight: "700", letterSpacing: 0.8, textTransform: "uppercase", color: colors.brandPrimary },
  bannerTitle: { fontSize: 22, fontWeight: "600", color: colors.onFocalButton, lineHeight: 28 },
  bannerSub: { fontSize: 12, color: colors.onFocalButton, opacity: 0.8 },
  bannerIcon: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },

  composer: {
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
  composerTitle: { fontSize: 13, fontWeight: "700", color: colors.onSurface },
  fieldLabel: { fontSize: 10, fontWeight: "700", letterSpacing: 0.6, color: colors.muted, textTransform: "uppercase" },
  input: {
    height: 40,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceSecondary,
    paddingHorizontal: spacing.md,
    fontSize: 12,
    color: colors.onSurface,
    outlineStyle: "none",
  } as any,
  smallChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceSecondary,
  },
  smallChipText: { fontSize: 11, fontWeight: "700", color: colors.onSurface },
  saveButton: {
    height: 42,
    borderRadius: radius.pill,
    backgroundColor: colors.brandPrimary,
    alignItems: "center",
    justifyContent: "center",
    marginTop: spacing.xs,
  },
  saveButtonText: { fontSize: 12, fontWeight: "700", color: colors.onBrandPrimary },

  sectionTitle: { fontSize: 15, fontWeight: "700", color: colors.onSurface },
  groupRow: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: spacing.md,
    alignItems: "center",
    gap: spacing.sm,
    shadowColor: colors.shadow,
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  groupName: { fontSize: 13, fontWeight: "700", color: colors.onSurface },
  groupMeta: { fontSize: 11, color: colors.muted, marginTop: 1 },
  joinButton: {
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
    borderRadius: radius.pill,
    flexShrink: 0,
  },
  joinButtonText: { fontSize: 11, fontWeight: "700" },

  emptyCard: {
    backgroundColor: colors.card,
    borderRadius: radius.xxl,
    padding: spacing.lg,
    alignItems: "center",
    gap: spacing.sm,
  },
  emptyText: { fontSize: 12, color: colors.muted, textAlign: "center" },
} as const));
