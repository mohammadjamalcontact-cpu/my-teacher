// Pronunciation practice: pick a phrase, record, get an AI score + feedback.
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Animated, Easing, Linking, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AudioModule, RecordingPresets, setAudioModeAsync, useAudioRecorder } from "expo-audio";

import { api, API_URL, getToken } from "@/src/api";
import { EmptyState, PrimaryButton, SkeletonCard } from "@/src/components/ui";
import { row, txtAlign, useI18n } from "@/src/i18n";
import { useToast } from "@/src/toast";
import { uploadForm } from "@/src/utils/upload";
import { makeStyles, radius, spacing, useTheme } from "@/src/theme";

type Phrase = {
  phrase_id: string;
  text_en: string;
  text_ar: string;
  lang: string;
  level: string;
  hint_en: string;
  hint_ar: string;
  best_score: number;
};

type AttemptResult = {
  score: number;
  transcript: string;
  word_scores: { word: string; correct: boolean }[];
  feedback: string;
  points_earned: number;
};

export default function PronunciationScreen() {
  const { t, lang, isRTL } = useI18n();
  const { colors } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const toast = useToast();

  const [selected, setSelected] = useState<Phrase | null>(null);
  const [phase, setPhase] = useState<"idle" | "recording" | "processing" | "result">("idle");
  const [result, setResult] = useState<AttemptResult | null>(null);
  const [micDenied, setMicDenied] = useState(false);
  const [canAskAgain, setCanAskAgain] = useState(true);
  const pulse = useRef(new Animated.Value(1)).current;

  const phrases = useQuery<{ phrases: Phrase[] }>({
    queryKey: ["phrases"],
    queryFn: () => api("/pronunciation/phrases"),
  });

  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);

  useEffect(() => {
    if (phase === "recording") {
      const loop = Animated.loop(
        Animated.sequence([
          Animated.timing(pulse, { toValue: 1.18, duration: 500, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
          Animated.timing(pulse, { toValue: 1, duration: 500, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        ]),
      );
      loop.start();
      return () => loop.stop();
    }
    pulse.setValue(1);
  }, [phase, pulse]);

  const startRecording = async () => {
    try {
      let permission = await AudioModule.requestRecordingPermissionsAsync();
      if (!permission.granted) {
        const check = await AudioModule.getRecordingPermissionsAsync();
        setMicDenied(!check.granted);
        setCanAskAgain(check.canAskAgain !== false);
        if (!check.granted) return;
        permission = check;
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      setPhase("recording");
    } catch {
      setMicDenied(true);
      toast(t("error_generic"), "error");
    }
  };

  const stopRecording = async () => {
    if (!selected) return;
    try {
      await recorder.stop();
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      setPhase("processing");
      const token = await getToken();
      const res = await uploadForm(`${API_URL}/pronunciation/attempt`, {
        method: "POST",
        fields: { phrase_id: selected.phrase_id, lang: selected.lang },
        files: { audio: { uri: (recorder as any).uri, name: "recording.m4a", mimeType: "audio/m4a" } },
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      const data = await res.json();
      if (!res.ok) {
        toast(data?.detail ?? t("error_generic"), "error");
        setPhase("idle");
        return;
      }
      setResult(data);
      setPhase("result");
      if (data.points_earned > 0) toast(`+${data.points_earned} ${t("points_earned")}`, "success");
    } catch {
      toast(t("error_generic"), "error");
      setPhase("idle");
    }
  };

  const phraseText = (p: Phrase) => (p.lang === "ar" ? p.text_ar || p.text_en : p.text_en);
  const hintText = (p: Phrase) => (p.lang === "ar" ? p.hint_ar || p.hint_en : p.hint_en || p.hint_ar);
  const targetLang = (p: Phrase | null) => (p ? (p.lang === "ar" ? "rtl" : "ltr") : "ltr");

  const reset = () => {
    setResult(null);
    setPhase("idle");
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.surface }]} testID="pronunciation-screen">
      {/* Header */}
      <View style={[styles.header, { paddingTop: insets.top + 8, backgroundColor: colors.surface }]}>
        <Text style={[styles.title, txtAlign(isRTL)]}>{t("pronunciation_title")}</Text>
        <Text style={[styles.subtitle, txtAlign(isRTL)]}>{t("pronunciation_sub")}</Text>
      </View>

      {micDenied ? (
        <View style={[styles.deniedCard, { marginTop: spacing.lg }]} testID="pronunciation-mic-denied">
          <Ionicons name="mic-off" size={28} color={colors.error} />
          <Text style={styles.deniedTitle}>{t("mic_denied_title")}</Text>
          <Text style={[styles.deniedBody, txtAlign(isRTL)]}>{t("mic_denied_body")}</Text>
          {!canAskAgain ? (
            <View style={{ marginTop: spacing.md, minWidth: 180 }}>
              <PrimaryButton label={t("open_settings")} variant="danger" testID="pronunciation-open-settings" onPress={() => Linking.openSettings()} />
            </View>
          ) : null}
        </View>
      ) : null}

      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: insets.bottom + spacing.xl, gap: spacing.lg }}>
        {/* Practice card */}
        {selected && phase !== "result" ? (
          <View style={styles.practiceCard}>
            <Text style={[styles.practiceKicker, txtAlign(isRTL)]}>{t("tap_record")}</Text>
            <Text style={[styles.practiceText, { writingDirection: targetLang(selected) as any }]}>{phraseText(selected)}</Text>
            {hintText(selected) ? <Text style={[styles.hintText, txtAlign(isRTL)]}>💡 {hintText(selected)}</Text> : null}

            <Pressable
              testID="pronunciation-record-button"
              onPress={phase === "recording" ? stopRecording : startRecording}
              style={[styles.recordButton, phase === "recording" && { backgroundColor: colors.error }]}
            >
              <Animated.View style={{ transform: [{ scale: phase === "recording" ? pulse : 1 }] }}>
                <Ionicons name="mic" size={30} color={colors.onBrandPrimary} />
              </Animated.View>
            </Pressable>
            <Text style={styles.recordLabel} testID="pronunciation-record-state">
              {phase === "recording" ? t("recording_now") : phase === "processing" ? t("processing") : t("tap_record")}
            </Text>
            {phase === "processing" ? <Text style={styles.processingText}>…</Text> : null}
          </View>
        ) : null}

        {/* Result card */}
        {phase === "result" && result ? (
          <View style={styles.resultCard} testID="pronunciation-result">
            <View style={[styles.scoreRing, { backgroundColor: result.score >= 70 ? colors.success : result.score >= 40 ? colors.warning : colors.error }]} testID="pronunciation-score">
              <Text
                style={[
                  styles.scoreText,
                  { color: result.score >= 70 ? colors.onSuccess : result.score >= 40 ? colors.onWarning : colors.onError },
                ]}
              >
                {result.score}%
              </Text>
            </View>
            <View style={styles.transcriptBox}>
              <Text style={[styles.transcriptLabel, txtAlign(isRTL)]}>{t("we_heard")}</Text>
              <Text style={[styles.transcriptText, { writingDirection: targetLang(selected) as any }]}>“{result.transcript}”</Text>
            </View>
            <View style={[styles.wordsWrap, row(isRTL)]}>
              {result.word_scores.map((w, i) => (
                <View key={i} style={[styles.wordChip, { backgroundColor: w.correct ? colors.success : colors.error }]}>
                  <Text style={[styles.wordText, { color: w.correct ? colors.onSuccess : colors.onError }]}>{w.word}</Text>
                </View>
              ))}
            </View>
            <View style={styles.feedbackBox} testID="pronunciation-feedback">
              <Text style={[styles.feedbackTitle, txtAlign(isRTL)]}>{t("feedback_title")}</Text>
              <Text style={[styles.feedbackText, txtAlign(isRTL)]}>{result.feedback}</Text>
            </View>
            <View style={[row(isRTL), { gap: spacing.sm }]}>
              <PrimaryButton label={t("try_again")} variant="outline" testID="pronunciation-try-again" onPress={reset} style={{ flex: 1 }} />
              <PrimaryButton
                label={t("next_phrase")}
                testID="pronunciation-next-phrase"
                onPress={() => {
                  reset();
                  setSelected(null);
                }}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        ) : null}

        {/* Phrase list */}
        <View style={{ gap: spacing.sm }}>
          <Text style={[styles.listTitle, txtAlign(isRTL)]}>{t("pick_phrase")}</Text>
          {phrases.isLoading ? (
            <>
              <SkeletonCard height={72} />
              <SkeletonCard height={72} />
              <SkeletonCard height={72} />
            </>
          ) : (phrases.data?.phrases.length ?? 0) === 0 ? (
            <EmptyState icon="mic" title={t("pronunciation_title")} message={t("pronunciation_sub")} testID="pronunciation-empty" />
          ) : (
            phrases.data?.phrases.map((p) => (
              <Pressable
                key={p.phrase_id}
                testID={`pronunciation-phrase-${p.phrase_id}`}
                onPress={() => {
                  reset();
                  setSelected(p);
                }}
                style={[styles.phraseRow, selected?.phrase_id === p.phrase_id && { borderColor: colors.brandPrimary, backgroundColor: colors.brandTertiary }]}
              >
                <View style={[styles.phraseIcon, { backgroundColor: p.lang === "ar" ? colors.brandTertiary : colors.surfaceTertiary }]}>
                  <Text style={styles.phraseLang}>{p.lang === "ar" ? "ع" : "EN"}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.phraseTextSmall, { writingDirection: p.lang === "ar" ? ("rtl" as const) : ("ltr" as const) }]} numberOfLines={2}>
                    {phraseText(p)}
                  </Text>
                  <Text style={styles.phraseMeta}>{t(p.level)}{p.best_score ? ` · ${t("best_score")}: ${p.best_score}%` : ""}</Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={colors.muted} />
              </Pressable>
            ))
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  root: { flex: 1 },
  header: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.divider, gap: 4 },
  title: { fontSize: 24, fontWeight: "800", color: colors.onSurface },
  subtitle: { fontSize: 13, color: colors.muted, lineHeight: 18 },
  practiceCard: {
    backgroundColor: colors.brandTertiary,
    borderRadius: radius.lg,
    padding: spacing.xl,
    alignItems: "center",
    gap: spacing.md,
  },
  practiceKicker: { fontSize: 12, fontWeight: "600", color: colors.onBrandTertiary },
  practiceText: { fontSize: 24, fontWeight: "800", color: colors.onSurface, textAlign: "center", lineHeight: 34 },
  hintText: { fontSize: 13, color: colors.onBrandTertiary, textAlign: "center" },
  recordButton: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: colors.brandPrimary,
    alignItems: "center",
    justifyContent: "center",
    marginTop: spacing.xs,
  },
  recordLabel: { fontSize: 13, color: colors.muted, fontWeight: "600", textAlign: "center" },
  processingText: { color: colors.brandPrimary },
  resultCard: { backgroundColor: colors.surfaceSecondary, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.divider, padding: spacing.lg, alignItems: "center", gap: spacing.md },
  scoreRing: { width: 84, height: 84, borderRadius: 42, alignItems: "center", justifyContent: "center" },
  scoreText: { fontSize: 24, fontWeight: "800" },
  transcriptBox: { alignSelf: "stretch", backgroundColor: colors.surface, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.divider, padding: spacing.md, gap: 4 },
  transcriptLabel: { fontSize: 11, fontWeight: "700", color: colors.muted, textTransform: "uppercase" },
  transcriptText: { fontSize: 15, color: colors.onSurface, fontWeight: "600" },
  wordsWrap: { flexWrap: "wrap", gap: 6, justifyContent: "center" },
  wordChip: { borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 },
  wordText: { fontSize: 12, fontWeight: "700" },
  feedbackBox: { alignSelf: "stretch", backgroundColor: colors.surface, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.divider, padding: spacing.md, gap: 4 },
  feedbackTitle: { fontSize: 11, fontWeight: "700", color: colors.muted, textTransform: "uppercase" },
  feedbackText: { fontSize: 14, color: colors.onSurface, lineHeight: 20 },
  listTitle: { fontSize: 16, fontWeight: "800", color: colors.onSurface },
  phraseRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, backgroundColor: colors.surfaceSecondary, borderRadius: radius.md, borderWidth: 1, borderColor: colors.divider, padding: spacing.md },
  phraseIcon: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  phraseLang: { fontSize: 13, fontWeight: "800", color: colors.onSurface },
  phraseTextSmall: { fontSize: 14, fontWeight: "600", color: colors.onSurface },
  phraseMeta: { fontSize: 12, color: colors.muted, marginTop: 2 },
  deniedCard: { marginHorizontal: spacing.lg, backgroundColor: colors.surfaceSecondary, borderRadius: radius.md, borderWidth: 1, borderColor: colors.error, padding: spacing.lg, alignItems: "center", gap: spacing.sm },
  deniedTitle: { color: colors.onSurface, fontWeight: "800", fontSize: 16 },
  deniedBody: { color: colors.muted, fontSize: 13, textAlign: "center" },
} as const));
