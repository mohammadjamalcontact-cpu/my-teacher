// My notes: write, search, filter and delete study notes. Notes live on this
// device, one list per account. The categories are the real lesson subjects.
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

type Note = { id: string; title: string; body: string; category: string; created_at: string };
type Lesson = { subject: string };

export default function NotesScreen() {
  const { t, lang, isRTL } = useI18n();
  const { colors } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { user } = useAuth();

  const storageKey = `notes_${user?.user_id ?? "guest"}`;

  const [notes, setNotes] = useState<Note[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [draftTitle, setDraftTitle] = useState("");
  const [draftBody, setDraftBody] = useState("");
  const [draftCategory, setDraftCategory] = useState("");

  const lessons = useQuery<{ lessons: Lesson[] }>({
    queryKey: ["lessons", "subjects"],
    queryFn: () => api("/lessons?q=&level=&type=&subject="),
  });

  const subjects = useMemo(() => {
    const set = new Set<string>();
    for (const lesson of lessons.data?.lessons ?? []) if (lesson.subject) set.add(lesson.subject);
    return Array.from(set);
  }, [lessons.data]);

  useEffect(() => {
    storage.getItem<string>(storageKey, "").then((raw) => {
      if (raw) {
        try {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) setNotes(parsed);
        } catch {}
      }
      setLoaded(true);
    });
  }, [storageKey]);

  useEffect(() => {
    if (loaded) storage.setItem(storageKey, JSON.stringify(notes));
  }, [notes, loaded, storageKey]);

  useEffect(() => {
    if (!draftCategory && subjects.length) setDraftCategory(subjects[0]);
  }, [subjects, draftCategory]);

  const usedCategories = Array.from(new Set(notes.map((n) => n.category)));
  const chips = ["all", ...usedCategories];

  const needle = query.trim().toLowerCase();
  const shown = notes.filter((n) => {
    if (category !== "all" && n.category !== category) return false;
    if (!needle) return true;
    return `${n.title} ${n.body} ${n.category}`.toLowerCase().includes(needle);
  });

  const saveNote = () => {
    const title = draftTitle.trim();
    const body = draftBody.trim();
    if (!title || !body) return;
    const note: Note = {
      id: `note_${Date.now()}`,
      title,
      body,
      category: draftCategory || t("notes"),
      created_at: new Date().toISOString(),
    };
    setNotes((prev) => [note, ...prev]);
    setDraftTitle("");
    setDraftBody("");
    setComposerOpen(false);
    setCategory("all");
  };

  const removeNote = (id: string) => setNotes((prev) => prev.filter((n) => n.id !== id));

  const when = (iso: string) => {
    const date = new Date(iso);
    const today = new Date();
    const sameDay = date.toDateString() === today.toDateString();
    const locale = lang === "ar" ? "ar" : "en";
    if (sameDay) return `${t("today_label")}, ${date.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" })}`;
    return date.toLocaleDateString(locale, { day: "numeric", month: "short" });
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.surface }]} testID="notes-screen">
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
              testID="notes-back"
              onPress={() => router.back()}
              style={({ pressed }) => [styles.roundButton, pressed && { opacity: 0.85 }]}
              accessibilityRole="button"
              accessibilityLabel={t("back_to_library")}
            >
              <Ionicons name={isRTL ? "arrow-forward" : "arrow-back"} size={19} color={colors.onSurface} />
            </Pressable>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.eyebrow, txtAlign(isRTL)]}>{t("notes_workspace").toUpperCase()}</Text>
              <Text style={[styles.title, txtAlign(isRTL)]}>{t("my_notes")}</Text>
            </View>
          </View>

          <Pressable
            testID="notes-new-toggle"
            onPress={() => setComposerOpen((v) => !v)}
            style={({ pressed }) => [styles.newButton, row(true), pressed && { opacity: 0.9 }]}
            accessibilityRole="button"
          >
            <Ionicons name="create-outline" size={14} color={colors.onBrandPrimary} />
            <Text style={styles.newButtonText}>{t("new_label")}</Text>
          </Pressable>
        </View>

        {/* Search */}
        <View style={styles.searchWrap}>
          <Ionicons name="search" size={17} color={colors.muted} />
          <TextInput
            testID="notes-search"
            value={query}
            onChangeText={setQuery}
            placeholder={t("search_notes")}
            placeholderTextColor={colors.muted}
            style={[styles.searchInput, txtAlign(isRTL)]}
          />
        </View>

        {/* Category chips */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.xs }}>
          {chips.map((key) => {
            const on = category === key;
            const count = key === "all" ? notes.length : notes.filter((n) => n.category === key).length;
            return (
              <Pressable
                key={key}
                testID={`notes-chip-${key}`}
                onPress={() => setCategory(key)}
                style={[styles.chip, on ? { backgroundColor: colors.focalButton } : { backgroundColor: colors.card }]}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
              >
                <Text style={[styles.chipText, { color: on ? colors.onFocalButton : colors.onSurface }]}>
                  {key === "all" ? `${t("all_count")} (${count})` : key}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Composer */}
        {composerOpen ? (
          <View style={styles.composer}>
            <Text style={styles.composerTitle}>{t("create_note")}</Text>
            <TextInput
              testID="notes-title-input"
              value={draftTitle}
              onChangeText={setDraftTitle}
              placeholder={t("note_title_ph")}
              placeholderTextColor={colors.muted}
              style={[styles.input, txtAlign(isRTL)]}
            />
            <TextInput
              testID="notes-body-input"
              value={draftBody}
              onChangeText={setDraftBody}
              placeholder={t("note_body_ph")}
              placeholderTextColor={colors.muted}
              multiline
              style={[styles.input, styles.inputMulti, txtAlign(isRTL)]}
            />

            <Text style={styles.fieldLabel}>{t("note_category")}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.xs }}>
              {subjects.map((subject) => {
                const on = draftCategory === subject;
                return (
                  <Pressable
                    key={subject}
                    testID={`notes-category-${subject}`}
                    onPress={() => setDraftCategory(subject)}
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
              testID="notes-save"
              onPress={saveNote}
              style={({ pressed }) => [styles.saveButton, pressed && { opacity: 0.9 }]}
              accessibilityRole="button"
            >
              <Text style={styles.saveButtonText}>{t("save_note")}</Text>
            </Pressable>
          </View>
        ) : null}

        {/* Notes */}
        <View style={{ gap: spacing.sm }}>
          {shown.map((note) => (
            <View key={note.id} style={styles.noteCard}>
              <View style={[styles.noteTop, row(isRTL)]}>
                <View style={styles.noteBadge}>
                  <Text style={styles.noteBadgeText}>{note.category}</Text>
                </View>
                <View style={[styles.noteTopRight, row(isRTL)]}>
                  <Text style={styles.noteWhen}>{when(note.created_at)}</Text>
                  <Pressable
                    testID={`notes-delete-${note.id}`}
                    onPress={() => removeNote(note.id)}
                    style={styles.deleteButton}
                    accessibilityRole="button"
                    accessibilityLabel={t("delete_note")}
                  >
                    <Ionicons name="trash-outline" size={14} color={colors.muted} />
                  </Pressable>
                </View>
              </View>
              <Text style={[styles.noteTitle, txtAlign(isRTL)]}>{note.title}</Text>
              <Text style={[styles.noteBody, txtAlign(isRTL)]}>{note.body}</Text>
            </View>
          ))}

          {shown.length === 0 ? (
            <View style={styles.emptyCard}>
              <Ionicons name="document-text-outline" size={22} color={colors.muted} />
              <Text style={styles.emptyText}>{t("no_notes")}</Text>
            </View>
          ) : null}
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
  newButton: {
    height: 36,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.brandPrimary,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
  },
  newButtonText: { fontSize: 11, fontWeight: "700", color: colors.onBrandPrimary },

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

  chip: { paddingHorizontal: spacing.md, paddingVertical: 6, borderRadius: radius.pill },
  chipText: { fontSize: 11, fontWeight: "700" },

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
  inputMulti: { height: 72, paddingTop: spacing.sm, textAlignVertical: "top" },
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

  noteCard: {
    backgroundColor: colors.card,
    borderRadius: radius.xxl,
    padding: spacing.lg,
    gap: spacing.xs,
    shadowColor: colors.shadow,
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  noteTop: { alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  noteBadge: {
    backgroundColor: colors.brandTertiary,
    borderRadius: radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  noteBadgeText: { fontSize: 11, fontWeight: "700", color: colors.onBrandTertiary },
  noteTopRight: { alignItems: "center", gap: spacing.sm },
  noteWhen: { fontSize: 11, color: colors.muted },
  deleteButton: { padding: 2 },
  noteTitle: { fontSize: 15, fontWeight: "700", color: colors.onSurface, marginTop: 2 },
  noteBody: { fontSize: 12, color: colors.muted, lineHeight: 18 },

  emptyCard: {
    backgroundColor: colors.card,
    borderRadius: radius.xxl,
    padding: spacing.lg,
    alignItems: "center",
    gap: spacing.sm,
  },
  emptyText: { fontSize: 12, color: colors.muted, textAlign: "center" },
} as const));
