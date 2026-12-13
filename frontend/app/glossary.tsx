// My Glossary: a personal bilingual term list saved on this device.
// Platform terms come from your real lessons (English title = term, Arabic
// title = translation, description = definition). You can also add your own
// terms. "Mark learned" and search work locally; the PDF export makes a real
// text list download on web.
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api, streamTutorMessage } from "@/src/api";
import { useAuth } from "@/src/auth";
import { row, txtAlign, useI18n } from "@/src/i18n";
import { makeStyles, radius, spacing, useTheme } from "@/src/theme";
import { storage } from "@/src/utils/storage";

type Term = {
  id: string;
  en: string;
  ar: string;
  defEn: string;
  defAr?: string;
  exEn?: string;
  exAr?: string;
  category: string;
  source: "platform" | "mine";
  learned?: boolean;
  lessonId?: string;
  createdAt?: string;
  phonetic?: string;
  pos?: string;
  collection?: string;
  note?: string;
};

type Lesson = {
  lesson_id: string;
  subject: string;
  title_en: string;
  title_ar: string;
  description_en: string;
  description_ar: string;
  completed?: boolean;
};

type ServerTerm = {
  term_id: string;
  en: string;
  ar: string;
  definition_en: string;
  definition_ar: string;
  example_en: string;
  example_ar: string;
  category: string;
  collection: string;
  phonetic: string;
  part_of_speech: string;
  note: string;
  learned: boolean;
  created_at?: string;
};

type Scope = "personal" | "platform";
type PdfScope = "all" | "category";

export default function GlossaryScreen() {
  const { t, lang, isRTL } = useI18n();
  const { colors } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { user } = useAuth();
  const params = useLocalSearchParams<{ subject?: string }>();
  const paramSubject = typeof params.subject === "string" ? params.subject : "";

  const storageKey = `glossary_${user?.user_id ?? "guest"}`;

  const [myTerms, setMyTerms] = useState<Term[]>([]);
  const [learnedIds, setLearnedIds] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [scope, setScope] = useState<Scope>(paramSubject ? "platform" : "personal");
  const [category, setCategory] = useState("all");
  const [query, setQuery] = useState("");
  const [active, setActive] = useState<Term | null>(null);
  const [aiText, setAiText] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);
  const [draftEn, setDraftEn] = useState("");
  const [draftAr, setDraftAr] = useState("");
  const [draftDef, setDraftDef] = useState("");
  const [draftCat, setDraftCat] = useState("");
  const [pdfOpen, setPdfOpen] = useState(false);
  const [pdfScope, setPdfScope] = useState<PdfScope>("all");
  const [pdfCat, setPdfCat] = useState("");
  const [pdfMsg, setPdfMsg] = useState("");

  const lessons = useQuery<{ lessons: Lesson[] }>({
    queryKey: ["lessons", "all"],
    queryFn: () => api("/lessons?q=&level=&type=&subject="),
  });

  // My terms live on the server, so they follow the student to a new phone.
  const serverTerms = useQuery<{ terms: ServerTerm[] }>({
    queryKey: ["glossary", "terms"],
    queryFn: () => api("/glossary/terms"),
  });

  useEffect(() => {
    if (!serverTerms.data) return;
    const mapped: Term[] = serverTerms.data.terms.map((term) => ({
      id: term.term_id,
      en: term.en,
      ar: term.ar,
      defEn: term.definition_en,
      defAr: term.definition_ar,
      exEn: term.example_en,
      exAr: term.example_ar,
      category: term.category,
      source: "mine" as const,
      learned: term.learned,
      lessonId: undefined,
      createdAt: term.created_at,
      phonetic: term.phonetic,
      pos: term.part_of_speech,
      collection: term.collection,
      note: term.note,
    }));
    // Keep a term that is only in the old device cache until it is uploaded.
    setMyTerms((prev) => {
      const names = new Set(mapped.map((t) => t.en.toLowerCase()));
      return [...mapped, ...prev.filter((t) => !names.has(t.en.toLowerCase()))];
    });
    setLoaded(true);
  }, [serverTerms.data]);

  const subjects = useMemo(() => {
    const set = new Set<string>();
    for (const lesson of lessons.data?.lessons ?? []) if (lesson.subject) set.add(lesson.subject);
    return Array.from(set);
  }, [lessons.data]);

  const platformTerms: Term[] = useMemo(
    () =>
      (lessons.data?.lessons ?? []).map((lesson) => ({
        id: `lesson_${lesson.lesson_id}`,
        en: lesson.title_en,
        ar: lesson.title_ar,
        defEn: lesson.description_en,
        defAr: lesson.description_ar,
        category: lesson.subject || t("subject_general"),
        source: "platform" as const,
        lessonId: lesson.lesson_id,
      })),
    [lessons.data, t],
  );

  const learnedKey = `glossary_learned_${user?.user_id ?? "guest"}`;

  useEffect(() => {
    Promise.all([
      storage.getItem<string>(storageKey, ""),
      storage.getItem<string>(learnedKey, ""),
    ]).then(([raw, learnedRaw]) => {
      if (raw) {
        try {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) setMyTerms(parsed);
        } catch {}
      }
      if (learnedRaw) {
        try {
          const parsed = JSON.parse(learnedRaw);
          if (Array.isArray(parsed)) setLearnedIds(parsed.filter((x: any) => typeof x === "string"));
        } catch {}
      }
      setLoaded(true);
    });
  }, [storageKey, learnedKey]);

  useEffect(() => {
    if (loaded) storage.setItem(storageKey, JSON.stringify(myTerms));
  }, [myTerms, loaded, storageKey]);

  useEffect(() => {
    if (loaded) storage.setItem(learnedKey, JSON.stringify(learnedIds));
  }, [learnedIds, loaded, learnedKey]);

  useEffect(() => {
    if (paramSubject) {
      setScope("platform");
      setCategory(paramSubject);
    }
  }, [paramSubject]);

  useEffect(() => {
    if (!draftCat && subjects.length) setDraftCat(subjects[0]);
  }, [subjects, draftCat]);

  const isLearned = (term: Term) => !!term.learned || learnedIds.includes(term.id);

  const visibleSource = scope === "personal" ? myTerms : platformTerms;
  const needle = query.trim().toLowerCase();
  const shown = visibleSource.filter((term) => {
    if (category !== "all" && term.category !== category) return false;
    if (!needle) return true;
    return `${term.en} ${term.ar} ${term.category} ${term.defEn} ${term.defAr ?? ""}`
      .toLowerCase()
      .includes(needle);
  });

  const allTerms = [...platformTerms, ...myTerms];
  const savedCount = loaded ? allTerms.length : 0;
  const learnedCount = allTerms.filter((term) => isLearned(term)).length;
  const reviewCount = Math.max(0, savedCount - learnedCount);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const term of visibleSource) if (term.category) set.add(term.category);
    return Array.from(set);
  }, [visibleSource]);

  const collectionLine = subjects
    .slice(0, 2)
    .map((s) => `${s} (${allTerms.filter((term) => term.category === s).length})`)
    .join(" · ");

  const toggleLearned = (id: string, currently: boolean) => {
    if (id.startsWith("trm_")) {
      // A server term keeps its state on the server too.
      api(`/glossary/terms/${id}`, {
        method: "PATCH",
        body: { learned: !currently },
      }).catch(() => {});
    }
    setLearnedIds((prev) =>
      currently ? prev.filter((x) => x !== id) : [...prev, id],
    );
    setMyTerms((prev) =>
      prev.map((term) => (term.id === id ? { ...term, learned: !currently } : term)),
    );
    if (active && active.id === id) setActive({ ...active, learned: !currently });
  };

  const createTerm = () => {
    const en = draftEn.trim();
    const ar = draftAr.trim();
    const def = draftDef.trim();
    if (!en || !ar) return;
    const term: Term = {
      id: `my_${Date.now()}`,
      en,
      ar,
      defEn: def || en,
      category: draftCat || t("subject_general"),
      source: "mine",
      learned: false,
      createdAt: new Date().toISOString(),
    };
    setMyTerms((prev) => [term, ...prev]);
    setDraftEn("");
    setDraftAr("");
    setDraftDef("");
    setComposerOpen(false);
    setScope("personal");
    setCategory("all");
  };

  const openTerm = (term: Term) => {
    setActive(term);
    setAiText("");
    setAiBusy(false);
  };

  const askAi = async (term: Term) => {
    if (aiBusy) return;
    setAiBusy(true);
    setAiText("");
    onTermAi(term);
  };

  const onTermAi = (term: Term) => {
    api<{ chat_id: string }>("/tutor/chats", { method: "POST", body: {} })
      .then(async (chat) => {
        let acc = "";
        await streamTutorMessage(
          chat.chat_id,
          `Explain the term "${term.en}" (${term.ar}) simply in ${lang === "ar" ? "Arabic" : "English"}.`,
          lang,
          {
            onDelta: (delta) => {
              acc += delta;
              setAiText(acc);
            },
            onDone: (text) => {
              setAiText(text || acc);
              setAiBusy(false);
            },
            onError: (message) => {
              setAiText(message || t("error_reply"));
              setAiBusy(false);
            },
          },
          `${term.category}, ${t("mode_translate")}`,
        );
      })
      .catch(() => {
        setAiText(t("error_reply"));
        setAiBusy(false);
      });
  };

  const exportPdf = () => {
    const list =
      pdfScope === "all"
        ? allTerms
        : allTerms.filter((term) => term.category === pdfCat);
    const heading =
      pdfScope === "all"
        ? `${t("my_glossary")} — ${t("gl_entire")}`
        : `${t("my_glossary")} — ${pdfCat || t("gl_one_cat")}`;
    const body =
      heading +
      "\n\n" +
      list
        .map(
          (term, i) =>
            `${i + 1}. ${term.en}\n   ${term.ar}\n   ${term.category} — ${term.defEn}`,
        )
        .join("\n\n") +
      "\n";

    if (typeof document !== "undefined") {
      const blob = new Blob([body], { type: "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "my-glossary.txt";
      a.click();
      URL.revokeObjectURL(url);
    }
    setPdfMsg(`${t("gl_pdf_ready")}: ${list.length} ${t("gl_terms")}`);
  };

  const subLine = (term: Term) =>
    lang === "ar" && term.ar ? `${term.ar} · ${term.category}` : `${term.ar} · ${term.category}`;

  return (
    <View style={[styles.root, { backgroundColor: colors.surface }]} testID="glossary-screen">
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
              testID="glossary-back"
              onPress={() => router.back()}
              style={({ pressed }) => [styles.roundButton, pressed && { opacity: 0.85 }]}
              accessibilityRole="button"
              accessibilityLabel={t("personal_details")}
            >
              <Ionicons name={isRTL ? "arrow-forward" : "arrow-back"} size={19} color={colors.onSurface} />
            </Pressable>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.eyebrow, txtAlign(isRTL)]}>{t("gl_eyebrow")}</Text>
              <Text style={[styles.title, txtAlign(isRTL)]}>{t("my_glossary")}</Text>
              <Text style={[styles.sub, txtAlign(isRTL)]}>{t("gl_sub")}</Text>
            </View>
          </View>

          <Pressable
            testID="glossary-add-toggle"
            onPress={() => router.push("/glossary-add")}
            style={({ pressed }) => [styles.addButton, row(true), pressed && { opacity: 0.9 }]}
            accessibilityRole="button"
          >
            <Ionicons name="add" size={14} color={colors.onBrandPrimary} />
            <Text style={styles.addButtonText}>{t("add_label")}</Text>
          </Pressable>
        </View>

        {/* Search */}
        <View style={styles.searchWrap}>
          <Ionicons name="search" size={17} color={colors.muted} />
          <TextInput
            testID="glossary-search"
            value={query}
            onChangeText={setQuery}
            placeholder={t("gl_search_ph")}
            placeholderTextColor={colors.muted}
            style={[styles.searchInput, txtAlign(isRTL)]}
          />
        </View>

        {/* Stats */}
        <View style={[styles.statsRow, row(isRTL)]}>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{loaded ? savedCount : "—"}</Text>
            <Text style={styles.statLabel}>{t("gl_saved_words")}</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={[styles.statValue, { color: colors.brandPrimary }]}>
              {loaded ? learnedCount : "—"}
            </Text>
            <Text style={styles.statLabel}>{t("gl_learned")}</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{loaded ? reviewCount : "—"}</Text>
            <Text style={styles.statLabel}>{t("gl_to_review")}</Text>
          </View>
        </View>

        {/* Scope switch */}
        <View style={[styles.scopeRow, row(isRTL)]}>
          <View style={[styles.scopeGroup, row(isRTL)]}>
            <Pressable
              testID="glossary-scope-personal"
              onPress={() => {
                setScope("personal");
                setCategory("all");
              }}
              style={[styles.scopeChip, scope === "personal" && { backgroundColor: colors.focalButton }]}
              accessibilityRole="button"
              accessibilityState={{ selected: scope === "personal" }}
            >
              <Text
                style={[
                  styles.scopeChipText,
                  { color: scope === "personal" ? colors.onFocalButton : colors.onSurface },
                ]}
              >
                {t("my_dictionary")}
              </Text>
            </Pressable>
            <Pressable
              testID="glossary-scope-platform"
              onPress={() => {
                setScope("platform");
                setCategory("all");
              }}
              style={[styles.scopeChip, scope === "platform" && { backgroundColor: colors.focalButton }]}
              accessibilityRole="button"
              accessibilityState={{ selected: scope === "platform" }}
            >
              <Text
                style={[
                  styles.scopeChipText,
                  { color: scope === "platform" ? colors.onFocalButton : colors.onSurface },
                ]}
              >
                {t("gl_platform")}
              </Text>
            </Pressable>
          </View>
          <Text style={styles.levelText}>{t(user?.level ?? "school")}</Text>
        </View>

        {/* Category chips */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.xs }}>
          <Pressable
            testID="glossary-cat-all"
            onPress={() => setCategory("all")}
            style={[styles.chip, category === "all" && { backgroundColor: colors.brandPrimary }]}
            accessibilityRole="button"
            accessibilityState={{ selected: category === "all" }}
          >
            <Text style={[styles.chipText, category === "all" && { color: colors.onBrandPrimary }]}>
              {t("all_count")}
            </Text>
          </Pressable>
          {categories.map((cat) => {
            const on = category === cat;
            return (
              <Pressable
                key={cat}
                testID={`glossary-cat-${cat}`}
                onPress={() => setCategory(cat)}
                style={[styles.chip, on && { backgroundColor: colors.brandPrimary }]}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
              >
                <Text style={[styles.chipText, on && { color: colors.onBrandPrimary }]}>{cat}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Collections + practice */}
        <View style={[styles.duoRow, row(isRTL)]}>
          <View style={styles.collectionCard}>
            <View style={styles.collectionIcon}>
              <Ionicons name="folder-outline" size={15} color={colors.brandPrimary} />
            </View>
            <View>
              <Text style={[styles.collectionTitle, txtAlign(isRTL)]}>{t("gl_collections")}</Text>
              <Text style={[styles.collectionSub, txtAlign(isRTL)]} numberOfLines={1}>
                {collectionLine || `${savedCount} ${t("gl_terms")}`}
              </Text>
            </View>
          </View>

          <Pressable
            testID="glossary-practice"
            onPress={() =>
              router.push(
                subjects[0]
                  ? { pathname: "/flashcards", params: { subject: subjects[0] } }
                  : "/flashcards",
              )}
            style={({ pressed }) => [styles.practiceCard, pressed && { opacity: 0.92 }]}
            accessibilityRole="button"
          >
            <View style={styles.practiceIcon}>
              <Ionicons name="albums-outline" size={15} color={colors.onFocalButton} />
            </View>
            <View>
              <Text style={styles.practiceTitle}>{t("gl_vocab_practice")}</Text>
              <Text style={styles.practiceSub}>
                {reviewCount} {t("gl_due")} · {t("gl_spaced")}
              </Text>
            </View>
          </Pressable>
        </View>

        {/* Export */}
        <Pressable
          testID="glossary-export-open"
          onPress={() => {
            setPdfOpen(true);
            setPdfMsg("");
            if (!pdfCat && subjects[0]) setPdfCat(subjects[0]);
          }}
          style={({ pressed }) => [styles.exportCard, row(isRTL), pressed && { opacity: 0.92 }]}
          accessibilityRole="button"
        >
          <View style={[styles.exportLeft, row(isRTL)]}>
            <View style={styles.exportIcon}>
              <Ionicons name="document-text-outline" size={18} color={colors.brandPrimary} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.exportTitle, txtAlign(isRTL)]}>{t("gl_export")}</Text>
              <Text style={[styles.exportSub, txtAlign(isRTL)]}>{t("gl_export_sub")}</Text>
            </View>
          </View>
          <View style={styles.pdfPill}>
            <Text style={styles.pdfPillText}>PDF</Text>
          </View>
        </Pressable>

        {/* List */}
        <View style={{ gap: spacing.sm }}>
          <View style={[styles.listHead, row(isRTL)]}>
            <Text style={[styles.listTitle, txtAlign(isRTL)]}>{t("gl_recent")}</Text>
            <Text style={styles.listHint}>{t("gl_tap_hint")}</Text>
          </View>

          {shown.map((term) => {
            const learned = isLearned(term);
            return (
              <Pressable
                key={term.id}
                testID={`glossary-term-${term.id}`}
                onPress={() => openTerm(term)}
                style={({ pressed }) => [styles.termCard, row(isRTL), pressed && { opacity: 0.9 }]}
                accessibilityRole="button"
              >
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[styles.termEn, txtAlign(isRTL)]} numberOfLines={1}>
                    {term.en}
                  </Text>
                  <Text style={[styles.termSub, txtAlign(isRTL)]} numberOfLines={1}>
                    {subLine(term)}
                    {learned ? ` · ${t("gl_learned")}` : ""}
                  </Text>
                </View>
                <Ionicons name={isRTL ? "chevron-back" : "chevron-forward"} size={16} color={colors.muted} />
              </Pressable>
            );
          })}

          {shown.length === 0 ? (
            <View style={styles.emptyCard}>
              <Ionicons name="book-outline" size={22} color={colors.muted} />
              <Text style={styles.emptyText}>
                {lessons.isLoading || !loaded ? t("loading") : t("gl_no_terms")}
              </Text>
            </View>
          ) : null}
        </View>
      </ScrollView>

      {/* Term detail */}
      <Modal visible={!!active} transparent animationType="fade" onRequestClose={() => setActive(null)}>
        <View style={styles.modalBackdrop}>
          {active ? (
            <View style={styles.modalCard} testID="glossary-term-modal">
              <View style={[styles.modalTop, row(isRTL)]}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[styles.modalCat, txtAlign(isRTL)]}>
                    {active.category}
                    {active.source === "platform" ? ` · ${t("gl_platform")}` : ""}
                  </Text>
                  <Text style={[styles.modalTitle, txtAlign(true)]} numberOfLines={2}>
                    {active.en}
                  </Text>
                </View>
                <Pressable
                  testID="glossary-term-close"
                  onPress={() => setActive(null)}
                  style={styles.closeButton}
                  accessibilityRole="button"
                  accessibilityLabel={t("gl_close")}
                >
                  <Ionicons name="close" size={17} color={colors.onSurface} />
                </Pressable>
              </View>

              <View style={styles.arBlock}>
                <Text style={[styles.arLabel, txtAlign(isRTL)]}>{t("arabic_translation")}</Text>
                <Text style={[styles.arWord, txtAlign(true)]}>{active.ar}</Text>
              </View>

              <View style={{ gap: 2 }}>
                <Text style={[styles.fieldLabel, txtAlign(isRTL)]}>{t("gl_definition")}</Text>
                <Text style={[styles.defText, txtAlign(isRTL)]}>
                  {lang === "ar" && active.defAr ? active.defAr : active.defEn}
                </Text>
              </View>

              {active.exEn ? (
                <View style={{ gap: 2 }}>
                  <Text style={[styles.fieldLabel, txtAlign(isRTL)]}>{t("gl_example")}</Text>
                  <Text style={[styles.defText, txtAlign(isRTL)]}>{active.exEn}</Text>
                  <Text style={[styles.defMuted, txtAlign(true)]}>{active.exAr}</Text>
                </View>
              ) : null}

              {active.phonetic || active.pos || active.collection || active.note ? (
                <View style={{ gap: 4 }}>
                  {active.phonetic ? (
                    <Text style={[styles.defMuted, txtAlign(isRTL)]}>
                      {`${t("gadd_phonetic")}: ${active.phonetic}`}
                    </Text>
                  ) : null}
                  {active.pos ? (
                    <Text style={[styles.defMuted, txtAlign(isRTL)]}>
                      {`${t("gadd_pos")}: ${active.pos}`}
                    </Text>
                  ) : null}
                  {active.collection ? (
                    <Text style={[styles.defMuted, txtAlign(isRTL)]}>
                      {`${t("gadd_collection_word")}: ${active.collection}`}
                    </Text>
                  ) : null}
                  {active.note ? (
                    <View style={{ gap: 2 }}>
                      <Text style={[styles.fieldLabel, txtAlign(isRTL)]}>{t("gadd_note_title")}</Text>
                      <Text style={[styles.defText, txtAlign(isRTL)]}>{active.note}</Text>
                    </View>
                  ) : null}
                </View>
              ) : null}

              {aiText ? (
                <View style={styles.aiBox}>
                  <Text style={[styles.aiLabel, txtAlign(isRTL)]}>{t("gl_ai_box")}</Text>
                  <Text style={[styles.aiText, txtAlign(isRTL)]}>{aiText}</Text>
                </View>
              ) : null}

              {active.lessonId ? (
                <Pressable
                  testID="glossary-open-lesson"
                  onPress={() => {
                    setActive(null);
                    router.push(`/lesson/${active.lessonId}`);
                  }}
                  style={({ pressed }) => [styles.lessonButton, pressed && { opacity: 0.9 }]}
                  accessibilityRole="button"
                >
                  <Text style={styles.lessonButtonText}>{t("continue_label")}</Text>
                </Pressable>
              ) : null}

              <View style={[styles.modalActions, row(isRTL)]}>
                <Pressable
                  testID="glossary-ask-ai"
                  onPress={() => askAi(active)}
                  style={({ pressed }) => [styles.askButton, row(isRTL), pressed && { opacity: 0.9 }]}
                  accessibilityRole="button"
                >
                  <Ionicons name="sparkles" size={13} color={colors.onSurface} />
                  <Text style={styles.askButtonText}>{t("gl_ask_ai")}</Text>
                </Pressable>
                <Pressable
                  testID="glossary-mark-learned"
                  onPress={() => toggleLearned(active.id, isLearned(active))}
                  style={({ pressed }) => [
                    styles.learnedButton,
                    row(isRTL),
                    isLearned(active) && { backgroundColor: colors.surfaceSecondary },
                    pressed && { opacity: 0.9 },
                  ]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isLearned(active) }}
                >
                  <Ionicons
                    name="checkmark"
                    size={13}
                    color={isLearned(active) ? colors.onSurface : colors.onBrandPrimary}
                  />
                  <Text
                    style={[
                      styles.learnedButtonText,
                      { color: isLearned(active) ? colors.onSurface : colors.onBrandPrimary },
                    ]}
                  >
                    {isLearned(active) ? t("gl_learned") : t("gl_mark_learned")}
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : null}
        </View>
      </Modal>

      {/* PDF export */}
      <Modal visible={pdfOpen} transparent animationType="fade" onRequestClose={() => setPdfOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard} testID="glossary-pdf-modal">
            <View style={[styles.modalTop, row(isRTL)]}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[styles.modalCat, txtAlign(isRTL)]}>{t("gl_pdf_eyebrow")}</Text>
                <Text style={[styles.modalTitle, txtAlign(isRTL)]}>{t("gl_pdf_title")}</Text>
              </View>
              <Pressable
                testID="glossary-pdf-close"
                onPress={() => setPdfOpen(false)}
                style={styles.closeButton}
                accessibilityRole="button"
                accessibilityLabel={t("gl_close")}
              >
                <Ionicons name="close" size={17} color={colors.onSurface} />
              </Pressable>
            </View>

            <View style={{ gap: spacing.xs }}>
              <Pressable
                testID="glossary-pdf-scope-all"
                onPress={() => {
                  setPdfScope("all");
                  setPdfMsg("");
                }}
                style={[
                  styles.pdfOption,
                  pdfScope === "all" ? { backgroundColor: colors.focalButton } : { backgroundColor: colors.surfaceSecondary },
                ]}
                accessibilityRole="button"
                accessibilityState={{ selected: pdfScope === "all" }}
              >
                <View>
                  <Text
                    style={[
                      styles.pdfOptionTitle,
                      { color: pdfScope === "all" ? colors.onFocalButton : colors.onSurface },
                    ]}
                  >
                    {t("gl_entire")}
                  </Text>
                  <Text
                    style={[
                      styles.pdfOptionSub,
                      { color: pdfScope === "all" ? colors.onFocalButton : colors.muted, opacity: pdfScope === "all" ? 0.85 : 1 },
                    ]}
                  >
                    {allTerms.length} {t("gl_terms")} · {t("gl_all_cats")}
                  </Text>
                </View>
                <Ionicons
                  name={pdfScope === "all" ? "checkmark-circle" : "ellipse-outline"}
                  size={18}
                  color={pdfScope === "all" ? colors.onFocalButton : colors.muted}
                />
              </Pressable>

              <Pressable
                testID="glossary-pdf-scope-cat"
                onPress={() => {
                  setPdfScope("category");
                  setPdfMsg("");
                }}
                style={[
                  styles.pdfOption,
                  pdfScope === "category" ? { backgroundColor: colors.focalButton } : { backgroundColor: colors.surfaceSecondary },
                ]}
                accessibilityRole="button"
                accessibilityState={{ selected: pdfScope === "category" }}
              >
                <View>
                  <Text
                    style={[
                      styles.pdfOptionTitle,
                      { color: pdfScope === "category" ? colors.onFocalButton : colors.onSurface },
                    ]}
                  >
                    {t("gl_one_cat")}
                  </Text>
                  <Text
                    style={[
                      styles.pdfOptionSub,
                      { color: pdfScope === "category" ? colors.onFocalButton : colors.muted, opacity: pdfScope === "category" ? 0.85 : 1 },
                    ]}
                  >
                    {t("gl_select_cat")}
                  </Text>
                </View>
                <Ionicons
                  name={pdfScope === "category" ? "checkmark-circle" : "ellipse-outline"}
                  size={18}
                  color={pdfScope === "category" ? colors.onFocalButton : colors.muted}
                />
              </Pressable>
            </View>

            {pdfScope === "category" ? (
              <View style={{ gap: spacing.xs }}>
                <Text style={[styles.fieldLabel, txtAlign(isRTL)]}>{t("gl_choose_cat")}</Text>
                <View style={[styles.pdfChips, row(isRTL)]}>
                  {subjects.map((subject) => {
                    const on = pdfCat === subject;
                    const count = allTerms.filter((term) => term.category === subject).length;
                    return (
                      <Pressable
                        key={subject}
                        testID={`glossary-pdf-cat-${subject}`}
                        onPress={() => {
                          setPdfCat(subject);
                          setPdfMsg("");
                        }}
                        style={[styles.smallChip, on && { backgroundColor: colors.brandPrimary }]}
                        accessibilityRole="button"
                        accessibilityState={{ selected: on }}
                      >
                        <Text style={[styles.smallChipText, on && { color: colors.onBrandPrimary }]}>
                          {subject} ({count})
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : null}

            {pdfMsg ? (
              <View style={styles.pdfStatus}>
                <Ionicons name="checkmark-circle" size={15} color={colors.brandPrimary} />
                <Text style={styles.pdfStatusText}>{pdfMsg}</Text>
              </View>
            ) : null}

            <Pressable
              testID="glossary-pdf-download"
              onPress={exportPdf}
              style={({ pressed }) => [styles.downloadButton, row(true), pressed && { opacity: 0.9 }]}
              accessibilityRole="button"
            >
              <Ionicons name="download-outline" size={14} color={colors.onBrandPrimary} />
              <Text style={styles.downloadButtonText}>{t("gl_download")}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  root: { flex: 1 },

  header: { alignItems: "flex-start", justifyContent: "space-between", gap: spacing.sm },
  headerLeft: { alignItems: "flex-start", gap: spacing.md, flex: 1, minWidth: 0 },
  roundButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.card,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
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
  addButton: {
    height: 36,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.brandPrimary,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    flexShrink: 0,
  },
  addButtonText: { fontSize: 11, fontWeight: "700", color: colors.onBrandPrimary },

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

  statsRow: { alignItems: "stretch", gap: spacing.sm },
  statCard: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: radius.xxl,
    padding: spacing.md,
    gap: 2,
    shadowColor: colors.shadow,
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 5 },
    elevation: 2,
  },
  statValue: { fontSize: 18, fontWeight: "700", color: colors.onSurface },
  statLabel: { fontSize: 11, color: colors.muted, lineHeight: 15 },

  scopeRow: { alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  scopeGroup: { gap: spacing.xs, flexShrink: 1, minWidth: 0 },
  scopeChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.card,
    flexShrink: 0,
  },
  scopeChipText: { fontSize: 11, fontWeight: "700" },
  levelText: { fontSize: 11, fontWeight: "700", color: colors.brandPrimary, flexShrink: 0 },

  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.card,
    flexShrink: 0,
  },
  chipText: { fontSize: 11, fontWeight: "700", color: colors.onSurface },
  smallChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceSecondary,
    flexShrink: 0,
  },
  smallChipText: { fontSize: 11, fontWeight: "700", color: colors.onSurface },

  duoRow: { alignItems: "stretch", gap: spacing.sm },
  collectionCard: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: radius.xxl,
    padding: spacing.md,
    gap: spacing.sm,
    shadowColor: colors.shadow,
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 5 },
    elevation: 2,
  },
  collectionIcon: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: colors.brandTertiary,
    alignItems: "center",
    justifyContent: "center",
  },
  collectionTitle: { fontSize: 13, fontWeight: "700", color: colors.onSurface },
  collectionSub: { fontSize: 11, color: colors.muted, marginTop: 1 },
  practiceCard: {
    flex: 1,
    backgroundColor: colors.focalButton,
    borderRadius: radius.xxl,
    padding: spacing.md,
    gap: spacing.sm,
    shadowColor: colors.shadow,
    shadowOpacity: 0.1,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },
  practiceIcon: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
  },
  practiceTitle: { fontSize: 13, fontWeight: "700", color: colors.onFocalButton },
  practiceSub: { fontSize: 11, color: colors.onFocalButton, opacity: 0.75, marginTop: 1 },
  exportCard: {
    backgroundColor: colors.card,
    borderRadius: radius.xxl,
    padding: spacing.md,
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    shadowColor: colors.shadow,
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 5 },
    elevation: 2,
  },
  exportLeft: { alignItems: "center", gap: spacing.md, flex: 1, minWidth: 0 },
  exportIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    backgroundColor: colors.brandTertiary,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  exportTitle: { fontSize: 13, fontWeight: "700", color: colors.onSurface },
  exportSub: { fontSize: 11, color: colors.muted, marginTop: 1 },
  pdfPill: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    flexShrink: 0,
  },
  pdfPillText: { fontSize: 11, fontWeight: "700", color: colors.onSurface },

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
  saveButton: {
    height: 42,
    borderRadius: radius.pill,
    backgroundColor: colors.brandPrimary,
    alignItems: "center",
    justifyContent: "center",
    marginTop: spacing.xs,
  },
  saveButtonText: { fontSize: 12, fontWeight: "700", color: colors.onBrandPrimary },

  listHead: { alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  listTitle: { fontSize: 15, fontWeight: "700", color: colors.onSurface },
  listHint: { fontSize: 11, fontWeight: "700", color: colors.brandPrimary, flexShrink: 0 },
  termCard: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: spacing.lg,
    alignItems: "center",
    gap: spacing.sm,
    shadowColor: colors.shadow,
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  termEn: { fontSize: 15, fontWeight: "700", color: colors.onSurface },
  termSub: { fontSize: 11, color: colors.muted, marginTop: 2 },
  emptyCard: {
    backgroundColor: colors.card,
    borderRadius: radius.xxl,
    padding: spacing.lg,
    alignItems: "center",
    gap: spacing.sm,
  },
  emptyText: { fontSize: 12, color: colors.muted, textAlign: "center" },

  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(19,20,17,0.55)",
    justifyContent: "center",
    padding: spacing.lg + spacing.xs,
  },
  modalCard: { backgroundColor: colors.card, borderRadius: radius.xxl, padding: spacing.xl, gap: spacing.sm },
  modalTop: { alignItems: "flex-start", justifyContent: "space-between", gap: spacing.sm },
  modalCat: { fontSize: 11, fontWeight: "700", letterSpacing: 0.8, textTransform: "uppercase", color: colors.brandPrimary },
  modalTitle: { fontSize: 22, fontWeight: "600", color: colors.onSurface, marginTop: 2, lineHeight: 28 },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  arBlock: { backgroundColor: colors.surfaceSecondary, borderRadius: radius.md, padding: spacing.md, gap: 2 },
  arLabel: { fontSize: 11, fontWeight: "700", color: colors.brandPrimary },
  arWord: { fontSize: 18, fontWeight: "700", color: colors.onSurface },
  defText: { fontSize: 12, color: colors.onSurface, lineHeight: 18 },
  defMuted: { fontSize: 12, color: colors.muted, lineHeight: 18 },
  aiBox: { backgroundColor: colors.brandTertiary, borderRadius: radius.md, padding: spacing.md, gap: 2 },
  aiLabel: { fontSize: 11, fontWeight: "700", color: colors.brandPrimary },
  aiText: { fontSize: 12, color: colors.onBrandTertiary, lineHeight: 18 },
  lessonButton: {
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
  },
  lessonButtonText: { fontSize: 12, fontWeight: "700", color: colors.onSurface },
  modalActions: { gap: spacing.sm },
  askButton: {
    flex: 1,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
  },
  askButtonText: { fontSize: 12, fontWeight: "700", color: colors.onSurface },
  learnedButton: {
    flex: 1,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.brandPrimary,
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
  },
  learnedButtonText: { fontSize: 12, fontWeight: "700", color: colors.onBrandPrimary },
  pdfOption: {
    borderRadius: radius.md,
    padding: spacing.md,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  pdfOptionTitle: { fontSize: 13, fontWeight: "700" },
  pdfOptionSub: { fontSize: 11, marginTop: 1 },
  pdfChips: { flexWrap: "wrap", gap: spacing.xs },
  pdfStatus: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    backgroundColor: colors.brandTertiary,
    borderRadius: radius.md,
    padding: spacing.sm,
  },
  pdfStatusText: { fontSize: 12, color: colors.onBrandTertiary, flex: 1 },
  pdfStatusTextFix: { fontSize: 12, color: colors.onBrandTertiary },
  downloadButton: {
    height: 42,
    borderRadius: radius.pill,
    backgroundColor: colors.brandPrimary,
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
  },
  downloadButtonText: { fontSize: 12, fontWeight: "700", color: colors.onBrandPrimary },
} as const));
