// Add Glossary Term: full bilingual term form. Saves into the same device
// store as My Glossary (glossary_<user_id>), plus custom categories and
// collections. The AI Fill button asks the real tutor to fill the form.
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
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
  exEn?: string;
  exAr?: string;
  category: string;
  source: "mine";
  learned?: boolean;
  createdAt?: string;
  phonetic?: string;
  pos?: string;
  collection?: string;
  note?: string;
};

type Lesson = { subject: string };

const POS_KEYS = ["gadd_pos_noun", "gadd_pos_verb", "gadd_pos_adj", "gadd_pos_legal", "gadd_pos_idiom"] as const;
const POS_EN = ["Noun", "Verb", "Adjective", "Legal Phrase", "Idiom"];

export default function GlossaryAddScreen() {
  const { t, lang, isRTL } = useI18n();
  const { colors } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { user } = useAuth();

  const userId = user?.user_id ?? "guest";
  const termsKey = `glossary_${userId}`;
  const catsKey = `glossary_custom_categories_${userId}`;
  const colsKey = `glossary_collections_${userId}`;

  const [loaded, setLoaded] = useState(false);
  const [en, setEn] = useState("");
  const [ar, setAr] = useState("");
  const [phonetic, setPhonetic] = useState("");
  const [posIdx, setPosIdx] = useState(0);
  const [customCats, setCustomCats] = useState<string[]>([]);
  const [category, setCategory] = useState("");
  const [newCatOpen, setNewCatOpen] = useState(false);
  const [newCat, setNewCat] = useState("");
  const [collections, setCollections] = useState<string[]>([]);
  const [collection, setCollection] = useState("");
  const [newColOpen, setNewColOpen] = useState(false);
  const [newCol, setNewCol] = useState("");
  const [definition, setDefinition] = useState("");
  const [exEn, setExEn] = useState("");
  const [exAr, setExAr] = useState("");
  const [status, setStatus] = useState<"review" | "learned">("review");
  const [note, setNote] = useState("");
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const [aiBusy, setAiBusy] = useState(false);

  const lessons = useQuery<{ lessons: Lesson[] }>({
    queryKey: ["lessons", "all"],
    queryFn: () => api("/lessons?q=&level=&type=&subject="),
  });

  const subjectCats = useMemo(() => {
    const set = new Set<string>();
    for (const lesson of lessons.data?.lessons ?? []) if (lesson.subject) set.add(lesson.subject);
    return Array.from(set);
  }, [lessons.data]);

  const allCats = useMemo(
    () => Array.from(new Set([...customCats, ...subjectCats])),
    [customCats, subjectCats],
  );

  useEffect(() => {
    Promise.all([
      storage.getItem<string>(catsKey, ""),
      storage.getItem<string>(colsKey, ""),
      storage.getItem<string>(termsKey, ""),
    ]).then(([catsRaw, colsRaw, termsRaw]) => {
      let cats: string[] = [];
      let cols: string[] = [];
      let terms: Term[] = [];
      try {
        const c = catsRaw ? JSON.parse(catsRaw) : [];
        if (Array.isArray(c)) cats = c.filter((x: any) => typeof x === "string");
      } catch {}
      try {
        const c = colsRaw ? JSON.parse(colsRaw) : [];
        if (Array.isArray(c)) cols = c.filter((x: any) => typeof x === "string");
      } catch {}
      try {
        const tm = termsRaw ? JSON.parse(termsRaw) : [];
        if (Array.isArray(tm)) terms = tm;
      } catch {}
      const mineCats = Array.from(new Set(terms.map((x) => x?.category).filter(Boolean) as string[]));
      const mineCols = Array.from(new Set(terms.map((x) => x?.collection).filter(Boolean) as string[]));
      setCustomCats(Array.from(new Set([...cats, ...mineCats])));
      setCollections(Array.from(new Set([...cols, ...mineCols])));
      setLoaded(true);
    });
  }, [catsKey, colsKey, termsKey]);

  useEffect(() => {
    if (!category && allCats.length) setCategory(allCats[0]);
  }, [allCats, category]);

  useEffect(() => {
    if (!collection && collections.length) setCollection(collections[0]);
  }, [collections, collection]);

  const saveNewCategory = () => {
    const name = newCat.trim();
    if (!name) return;
    setCustomCats((prev) => (prev.includes(name) ? prev : [name, ...prev]));
    setCategory(name);
    setNewCat("");
    setNewCatOpen(false);
  };

  const saveNewCollection = () => {
    const name = newCol.trim();
    if (!name) return;
    setCollections((prev) => (prev.includes(name) ? prev : [name, ...prev]));
    setCollection(name);
    setNewCol("");
    setNewColOpen(false);
  };

  useEffect(() => {
    if (loaded) storage.setItem(catsKey, JSON.stringify(customCats));
  }, [customCats, loaded, catsKey]);

  useEffect(() => {
    if (loaded) storage.setItem(colsKey, JSON.stringify(collections));
  }, [collections, loaded, colsKey]);

  const saveTerm = async () => {
    const enVal = en.trim();
    const arVal = ar.trim();
    if (!enVal || !arVal) {
      setError(t("gadd_needed"));
      setSaved(false);
      return;
    }
    setError("");
    const term: Term = {
      id: `my_${Date.now()}`,
      en: enVal,
      ar: arVal,
      defEn: definition.trim() || enVal,
      exEn: exEn.trim() || undefined,
      exAr: exAr.trim() || undefined,
      category: category || t("subject_general"),
      source: "mine",
      learned: status === "learned",
      createdAt: new Date().toISOString(),
      phonetic: phonetic.trim() || undefined,
      pos: POS_EN[posIdx],
      collection: collection || undefined,
      note: note.trim() || undefined,
    };
    // Save on the server first, so the term survives a new phone. The device
    // copy is a cache for the list screen.
    try {
      await api("/glossary/terms", {
        method: "POST",
        body: {
          en: term.en,
          ar: term.ar,
          definition_en: term.defEn,
          definition_ar: "",
          example_en: term.exEn ?? "",
          example_ar: term.exAr ?? "",
          category: term.category,
          collection: term.collection ?? "",
          phonetic: term.phonetic ?? "",
          part_of_speech: term.pos ?? "",
          note: term.note ?? "",
          learned: term.learned ?? false,
        },
      });
    } catch {
      setError(t("error_connection"));
      setSaved(false);
      return;
    }
    let existing: Term[] = [];
    const raw = await storage.getItem<string>(termsKey, "");
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) existing = parsed;
      } catch {}
    }
    await storage.setItem(termsKey, JSON.stringify([term, ...existing]));
    setSaved(true);
  };

  const aiFill = async () => {
    if (aiBusy) return;
    const topic = en.trim() || "Force Majeure";
    setAiBusy(true);
    setError("");
    try {
      const chat = await api<{ chat_id: string }>("/tutor/chats", { method: "POST", body: {} });
      let acc = "";
      await streamTutorMessage(
        chat.chat_id,
        `Fill a glossary form for the term "${topic}" (Arabic translation, phonetic pronunciation, part of speech, short English definition, one example sentence in English and its Arabic translation, and one short translation note). Answer ONLY with JSON in this exact shape: {"ar":"","phonetic":"","pos":"Noun","defEn":"","exEn":"","exAr":"","note":""}`,
        lang,
        {
          onDelta: (delta) => {
            acc += delta;
          },
          onDone: (text) => {
            const rawText = text || acc;
            try {
              const start = rawText.indexOf("{");
              const end = rawText.lastIndexOf("}");
              if (start < 0 || end < 0) throw new Error("no json");
              const data = JSON.parse(rawText.slice(start, end + 1));
              if (typeof data.ar === "string" && data.ar) setAr(data.ar);
              if (typeof data.phonetic === "string") setPhonetic(data.phonetic);
              if (typeof data.pos === "string") {
                const i = POS_EN.findIndex((p) => p.toLowerCase() === String(data.pos).toLowerCase());
                if (i >= 0) setPosIdx(i);
              }
              if (typeof data.defEn === "string") setDefinition(data.defEn);
              if (typeof data.exEn === "string") setExEn(data.exEn);
              if (typeof data.exAr === "string") setExAr(data.exAr);
              if (typeof data.note === "string") setNote(data.note);
            } catch {
              setError(t("gadd_ai_error"));
            }
            setAiBusy(false);
          },
          onError: () => {
            setError(t("gadd_ai_error"));
            setAiBusy(false);
          },
        },
        `${t("gadd_title")}, ${t("mode_translate")}`,
      );
    } catch {
      setError(t("gadd_ai_error"));
      setAiBusy(false);
    }
  };

  const renderLabel = (text: string, rtl: boolean) => (
    <Text style={[styles.fieldLabel, txtAlign(rtl)]}>{text}</Text>
  );

  return (
    <View style={[styles.root, { backgroundColor: colors.surface }]} testID="glossary-add-screen">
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
              testID="glossary-add-back"
              onPress={() => router.back()}
              style={({ pressed }) => [styles.roundButton, pressed && { opacity: 0.85 }]}
              accessibilityRole="button"
              accessibilityLabel={t("my_glossary")}
            >
              <Ionicons name={isRTL ? "arrow-forward" : "arrow-back"} size={19} color={colors.onSurface} />
            </Pressable>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.eyebrow, txtAlign(isRTL)]}>{t("gadd_eyebrow")}</Text>
              <Text style={[styles.title, txtAlign(isRTL)]}>{t("gadd_title")}</Text>
            </View>
          </View>
          <Pressable
            testID="glossary-ai-fill"
            onPress={aiFill}
            style={({ pressed }) => [styles.aiButton, row(true), pressed && { opacity: 0.9 }]}
            accessibilityRole="button"
          >
            <Ionicons name="sparkles" size={14} color={colors.onFocalButton} />
            <Text style={styles.aiButtonText}>{aiBusy ? t("thinking") : t("gadd_ai_fill")}</Text>
          </Pressable>
        </View>

        {/* Word & Translation */}
        <View style={styles.card}>
          <View style={[styles.cardHead, row(isRTL)]}>
            <Text style={[styles.cardTitle, txtAlign(isRTL)]}>{t("gadd_word_section")}</Text>
            <Text style={styles.cardSide}>EN ↔ AR</Text>
          </View>

          <View style={styles.field}>
            {renderLabel(t("gadd_en_label"), isRTL)}
            <TextInput
              testID="glossary-add-en"
              value={en}
              onChangeText={(v) => { setEn(v); setSaved(false); }}
              placeholder={t("gadd_en_ph")}
              placeholderTextColor={colors.muted}
              style={[styles.input, txtAlign(isRTL)]}
            />
          </View>

          <View style={styles.field}>
            {renderLabel(t("gadd_ar_label"), isRTL)}
            <TextInput
              testID="glossary-add-ar"
              value={ar}
              onChangeText={(v) => { setAr(v); setSaved(false); }}
              placeholder={t("gadd_ar_ph")}
              placeholderTextColor={colors.muted}
              style={[styles.input, txtAlign(true)]}
            />
          </View>

          <View style={[styles.halfRow, row(isRTL)]}>
            <View style={[styles.field, { flex: 1 }]}>
              {renderLabel(t("gadd_phonetic"), isRTL)}
              <TextInput
                testID="glossary-add-phonetic"
                value={phonetic}
                onChangeText={setPhonetic}
                placeholder={t("gadd_phonetic_ph")}
                placeholderTextColor={colors.muted}
                style={[styles.input, txtAlign(isRTL)]}
              />
            </View>
            <View style={[styles.field, { flex: 1 }]}>
              {renderLabel(t("gadd_pos"), isRTL)}
              <View style={[styles.selectRow, row(isRTL)]}>
                {POS_KEYS.map((key, i) => {
                  const on = posIdx === i;
                  return (
                    <Pressable
                      key={key}
                      testID={`glossary-add-pos-${i}`}
                      onPress={() => setPosIdx(i)}
                      style={[styles.posChip, on && { backgroundColor: colors.focalButton }]}
                      accessibilityRole="button"
                      accessibilityState={{ selected: on }}
                    >
                      <Text style={[styles.posChipText, { color: on ? colors.onFocalButton : colors.onSurface }]}>
                        {t(key)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </View>
        </View>

        {/* Category & Collection */}
        <View style={styles.card}>
          <Text style={[styles.cardTitle, txtAlign(isRTL)]}>{t("gadd_cat_section")}</Text>

          <View style={styles.field}>
            {renderLabel(t("gadd_subject_cat"), isRTL)}
            <View style={[styles.chipWrap, row(isRTL)]}>
              {allCats.map((cat) => {
                const on = category === cat;
                return (
                  <Pressable
                    key={cat}
                    testID={`glossary-add-cat-${cat}`}
                    onPress={() => setCategory(cat)}
                    style={[styles.chip, on && { backgroundColor: colors.brandPrimary }]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                  >
                    <Text style={[styles.chipText, { color: on ? colors.onBrandPrimary : colors.onSurface }]}>{cat}</Text>
                  </Pressable>
                );
              })}
              <Pressable
                testID="glossary-add-new-cat-toggle"
                onPress={() => setNewCatOpen((v) => !v)}
                style={({ pressed }) => [styles.newChip, row(true), pressed && { opacity: 0.9 }]}
                accessibilityRole="button"
              >
                <Ionicons name="add" size={12} color={colors.brandPrimary} />
                <Text style={styles.newChipText}>{t("gadd_new_cat")}</Text>
              </Pressable>
            </View>
            {newCatOpen ? (
              <View style={[styles.inlineRow, row(isRTL)]}>
                <TextInput
                  testID="glossary-add-new-cat-input"
                  value={newCat}
                  onChangeText={setNewCat}
                  placeholder={t("gadd_new_cat_ph")}
                  placeholderTextColor={colors.muted}
                  style={[styles.inlineInput, txtAlign(isRTL)]}
                />
                <Pressable
                  testID="glossary-add-new-cat-save"
                  onPress={saveNewCategory}
                  style={({ pressed }) => [styles.createButton, pressed && { opacity: 0.9 }]}
                  accessibilityRole="button"
                >
                  <Text style={styles.createButtonText}>{t("gadd_create")}</Text>
                </Pressable>
              </View>
            ) : null}
          </View>

          <View style={styles.field}>
            <View style={[styles.labelRow, row(isRTL)]}>
              {renderLabel(t("gadd_collection_label"), isRTL)}
              <Pressable
                testID="glossary-add-new-col-toggle"
                onPress={() => setNewColOpen((v) => !v)}
                style={({ pressed }) => [styles.textButton, row(true), pressed && { opacity: 0.85 }]}
                accessibilityRole="button"
              >
                <Ionicons name="add" size={12} color={colors.brandPrimary} />
                <Text style={styles.textButtonText}>{t("gadd_new_col")}</Text>
              </Pressable>
            </View>
            <View style={[styles.chipWrap, row(isRTL)]}>
              {collections.length === 0 ? (
                <Text style={styles.mutedText}>{t("gadd_new_col_ph")}</Text>
              ) : (
                collections.map((col) => {
                  const on = collection === col;
                  return (
                    <Pressable
                      key={col}
                      testID={`glossary-add-col-${col}`}
                      onPress={() => setCollection(col)}
                      style={[styles.chip, on && { backgroundColor: colors.focalButton }]}
                      accessibilityRole="button"
                      accessibilityState={{ selected: on }}
                    >
                      <Text style={[styles.chipText, { color: on ? colors.onFocalButton : colors.onSurface }]}>{col}</Text>
                    </Pressable>
                  );
                })
              )}
            </View>
            {newColOpen ? (
              <View style={[styles.inlineRow, row(isRTL)]}>
                <TextInput
                  testID="glossary-add-new-col-input"
                  value={newCol}
                  onChangeText={setNewCol}
                  placeholder={t("gadd_new_col_ph")}
                  placeholderTextColor={colors.muted}
                  style={[styles.inlineInput, txtAlign(isRTL)]}
                />
                <Pressable
                  testID="glossary-add-new-col-save"
                  onPress={saveNewCollection}
                  style={({ pressed }) => [styles.createButton, pressed && { opacity: 0.9 }]}
                  accessibilityRole="button"
                >
                  <Text style={styles.createButtonText}>{t("gadd_create")}</Text>
                </Pressable>
              </View>
            ) : null}
          </View>
        </View>

        {/* Definition & Context */}
        <View style={styles.card}>
          <Text style={[styles.cardTitle, txtAlign(isRTL)]}>{t("gadd_def_section")}</Text>

          <View style={styles.field}>
            {renderLabel(t("gl_definition"), isRTL)}
            <TextInput
              testID="glossary-add-def"
              value={definition}
              onChangeText={setDefinition}
              placeholder={t("gadd_def_ph")}
              placeholderTextColor={colors.muted}
              multiline
              style={[styles.input, styles.inputMulti, txtAlign(isRTL)]}
            />
          </View>

          <View style={styles.field}>
            {renderLabel(t("gadd_ex_en_label"), isRTL)}
            <TextInput
              testID="glossary-add-ex-en"
              value={exEn}
              onChangeText={setExEn}
              placeholder={t("gadd_ex_en_ph")}
              placeholderTextColor={colors.muted}
              multiline
              style={[styles.input, styles.inputMulti, txtAlign(isRTL)]}
            />
          </View>

          <View style={styles.field}>
            {renderLabel(t("gadd_ex_ar_label"), isRTL)}
            <TextInput
              testID="glossary-add-ex-ar"
              value={exAr}
              onChangeText={setExAr}
              placeholder={t("gadd_ex_ar_ph")}
              placeholderTextColor={colors.muted}
              multiline
              style={[styles.input, styles.inputMulti, txtAlign(true)]}
            />
          </View>
        </View>

        {/* Study status & note */}
        <View style={styles.card}>
          <View style={[styles.statusRow, row(isRTL)]}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.statusTitle, txtAlign(isRTL)]}>{t("gadd_status_section")}</Text>
              <Text style={[styles.statusSub, txtAlign(isRTL)]}>{t("gadd_status_sub")}</Text>
            </View>
            <View style={[styles.chipWrap, row(isRTL)]}>
              <Pressable
                testID="glossary-add-status-review"
                onPress={() => setStatus("review")}
                style={[styles.statusChip, status === "review" && { backgroundColor: colors.focalButton }]}
                accessibilityRole="button"
                accessibilityState={{ selected: status === "review" }}
              >
                <Text style={[styles.statusChipText, { color: status === "review" ? colors.onFocalButton : colors.onSurface }]}>
                  {t("gl_to_review")}
                </Text>
              </Pressable>
              <Pressable
                testID="glossary-add-status-learned"
                onPress={() => setStatus("learned")}
                style={[styles.statusChip, status === "learned" && { backgroundColor: colors.focalButton }]}
                accessibilityRole="button"
                accessibilityState={{ selected: status === "learned" }}
              >
                <Text style={[styles.statusChipText, { color: status === "learned" ? colors.onFocalButton : colors.onSurface }]}>
                  {t("gl_learned")}
                </Text>
              </Pressable>
            </View>
          </View>

          <View style={styles.field}>
            {renderLabel(t("gadd_note_label"), isRTL)}
            <TextInput
              testID="glossary-add-note"
              value={note}
              onChangeText={setNote}
              placeholder={t("gadd_note_ph")}
              placeholderTextColor={colors.muted}
              style={[styles.input, txtAlign(isRTL)]}
            />
          </View>
        </View>

        {/* Feedback */}
        {error ? (
          <View style={styles.errorBanner} testID="glossary-add-error">
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        {saved ? (
          <View style={[styles.savedBanner, row(isRTL)]} testID="glossary-add-saved">
            <View style={[styles.savedLeft, row(isRTL)]}>
              <Ionicons name="checkmark-circle" size={17} color={colors.brandPrimary} />
              <Text style={styles.savedText}>{t("gadd_saved_banner")}</Text>
            </View>
            <Pressable
              testID="glossary-add-view"
              onPress={() => router.push("/glossary")}
              accessibilityRole="button"
            >
              <Text style={styles.savedLink}>{t("gadd_view")}</Text>
            </Pressable>
          </View>
        ) : null}

        {/* Save */}
        <Pressable
          testID="glossary-add-save"
          onPress={saveTerm}
          style={({ pressed }) => [styles.saveButton, row(true), pressed && { opacity: 0.92 }]}
          accessibilityRole="button"
        >
          <Ionicons name="bookmark-outline" size={16} color={colors.onBrandPrimary} />
          <Text style={styles.saveButtonText}>{t("gadd_save_cta")}</Text>
        </Pressable>
      </ScrollView>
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
  aiButton: {
    height: 36,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.focalButton,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    flexShrink: 0,
  },
  aiButtonText: { fontSize: 11, fontWeight: "700", color: colors.onFocalButton },

  card: {
    backgroundColor: colors.card,
    borderRadius: radius.xxl,
    padding: spacing.lg,
    gap: spacing.md,
    shadowColor: colors.shadow,
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 5 },
    elevation: 2,
  },
  cardHead: { alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  cardTitle: { fontSize: 16, fontWeight: "700", color: colors.onSurface },
  cardSide: { fontSize: 11, fontWeight: "700", color: colors.brandPrimary, flexShrink: 0 },

  field: { gap: 4 },
  fieldLabel: { fontSize: 11, fontWeight: "700", color: colors.muted, lineHeight: 15 },
  input: {
    height: 44,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceSecondary,
    paddingHorizontal: spacing.md,
    fontSize: 14,
    color: colors.onSurface,
    outlineStyle: "none",
  } as any,
  inputMulti: { height: 72, paddingTop: spacing.sm, textAlignVertical: "top" },

  halfRow: { alignItems: "flex-start", gap: spacing.sm },
  selectRow: { flexWrap: "wrap", gap: spacing.xs },
  posChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceSecondary,
    flexShrink: 0,
  },
  posChipText: { fontSize: 11, fontWeight: "700" },

  chipWrap: { flexWrap: "wrap", gap: spacing.xs, alignItems: "center" },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceSecondary,
    flexShrink: 0,
  },
  chipText: { fontSize: 11, fontWeight: "700", color: colors.onSurface },
  newChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceTertiary,
    alignItems: "center",
    gap: 2,
    flexShrink: 0,
  },
  newChipText: { fontSize: 11, fontWeight: "700", color: colors.brandPrimary },
  labelRow: { alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  textButton: { alignItems: "center", gap: 2, flexShrink: 0 },
  textButtonText: { fontSize: 11, fontWeight: "700", color: colors.brandPrimary },
  mutedText: { fontSize: 12, color: colors.muted },

  inlineRow: { alignItems: "center", gap: spacing.xs, marginTop: spacing.xs },
  inlineInput: {
    flex: 1,
    minWidth: 0,
    height: 42,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceSecondary,
    paddingHorizontal: spacing.md,
    fontSize: 13,
    color: colors.onSurface,
    outlineStyle: "none",
  } as any,
  createButton: {
    height: 42,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    backgroundColor: colors.focalButton,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  createButtonText: { fontSize: 12, fontWeight: "700", color: colors.onFocalButton },

  statusRow: { alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  statusTitle: { fontSize: 14, fontWeight: "700", color: colors.onSurface },
  statusSub: { fontSize: 12, color: colors.muted, marginTop: 1 },
  statusChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceSecondary,
    flexShrink: 0,
  },
  statusChipText: { fontSize: 11, fontWeight: "700" },

  errorBanner: {
    backgroundColor: colors.surfaceTertiary,
    borderRadius: radius.xxl,
    padding: spacing.md,
  },
  errorText: { fontSize: 12, fontWeight: "700", color: colors.brandPrimary },
  savedBanner: {
    backgroundColor: colors.focalButton,
    borderRadius: radius.xxl,
    padding: spacing.md,
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  savedLeft: { alignItems: "center", gap: spacing.xs, flex: 1, minWidth: 0 },
  savedText: { fontSize: 13, fontWeight: "700", color: colors.onFocalButton },
  savedLink: { fontSize: 11, fontWeight: "700", color: colors.brandPrimary, textDecorationLine: "underline" },

  saveButton: {
    height: 52,
    borderRadius: radius.pill,
    backgroundColor: colors.brandPrimary,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    shadowColor: colors.shadow,
    shadowOpacity: 0.18,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },
  saveButtonText: { fontSize: 14, fontWeight: "700", color: colors.onBrandPrimary },
} as const));
