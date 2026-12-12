// Voice tutor session screen. The session runs on the AI tutor chat: ask with
// the mic button (a question sheet, with the keyboard mic for dictation), the
// tutor replies in the live transcript.
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Animated, Modal, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";

import { api, streamTutorMessage } from "@/src/api";
import { row, txtAlign, useI18n } from "@/src/i18n";
import { makeStyles, radius, spacing, useTheme } from "@/src/theme";
import { useToast } from "@/src/toast";

type Chat = { chat_id: string; title: string; updated_at: string };
type Message = { message_id: string; role: "user" | "assistant"; text: string };
type VoiceState = "idle" | "listening" | "thinking" | "speaking";

const VOICES = ["Layla", "Tariq", "Noor"];
const SPEEDS = ["speed_slow", "speed_normal", "speed_fast"];

export default function VoiceTutorScreen() {
  const { t, lang, isRTL } = useI18n();
  const { colors } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const showToast = useToast();
  const queryClient = useQueryClient();

  const [chatId, setChatId] = useState<string | null>(null);
  const [voiceState, setVoiceState] = useState<VoiceState>("idle");
  const [seconds, setSeconds] = useState(0);
  const [muted, setMuted] = useState(false);
  const [speechLang, setSpeechLang] = useState<"auto" | "ar" | "en">("auto");
  const [speed, setSpeed] = useState("speed_normal");
  const [voice, setVoice] = useState(VOICES[0]);
  const [saveTranscript, setSaveTranscript] = useState(true);
  const [askOpen, setAskOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [streamText, setStreamText] = useState("");
  const pulse = useRef(new Animated.Value(0)).current;
  const turn = useRef(0);

  const messages = useQuery<{ messages: Message[] }>({
    queryKey: ["tutor", "messages", chatId],
    queryFn: () => api(`/tutor/chats/${chatId}/messages`),
    enabled: !!chatId,
  });

  useEffect(() => {
    const id = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (voiceState === "thinking" || voiceState === "speaking") {
      const loop = Animated.loop(
        Animated.sequence([
          Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
          Animated.timing(pulse, { toValue: 0, duration: 700, useNativeDriver: true }),
        ]),
      );
      loop.start();
      return () => loop.stop();
    }
    pulse.setValue(0);
    return undefined;
  }, [voiceState, pulse]);

  const clock = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
  const scale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.06] });

  const send = async (rawText: string) => {
    const text = rawText.trim();
    if (!text || sending) return;
    setAskOpen(false);
    setDraft("");
    setVoiceState("thinking");
    setSending(true);
    setStreamText("");

    let id = chatId;
    if (!id) {
      const chat = await api<Chat>("/tutor/chats", { method: "POST", body: {} });
      id = chat.chat_id;
      setChatId(id);
      queryClient.invalidateQueries({ queryKey: ["tutor", "chats"] });
    }

    const myTurn = ++turn.current;
    const replyLang = speechLang === "auto" ? lang : speechLang;
    await streamTutorMessage(
      id,
      text,
      replyLang,
      {
        onDelta: (delta) => {
          if (myTurn !== turn.current) return;
          setStreamText((prev) => prev + delta);
        },
        onDone: () => {
          if (myTurn !== turn.current) return;
          setStreamText("");
          setSending(false);
          setVoiceState("speaking");
          queryClient.invalidateQueries({ queryKey: ["tutor", "messages", id] });
        },
        onError: (message) => {
          if (myTurn !== turn.current) return;
          setStreamText("");
          setSending(false);
          setVoiceState("idle");
          queryClient.invalidateQueries({ queryKey: ["tutor", "messages", id] });
          showToast(message || t("error_reply"), "error");
        },
      },
      `Voice session, ${t("voice_personal_tutor")}`,
    );
  };

  // One action for the mic and the orb: open the question sheet. A reply in
  // progress is interrupted by the new question.
  const onMic = () => {
    setVoiceState("listening");
    setAskOpen(true);
  };

  const statusTitle =
    voiceState === "listening"
      ? t("state_listening")
      : voiceState === "thinking"
        ? t("state_thinking")
        : voiceState === "speaking"
          ? t("state_speaking")
          : t("state_idle_title");

  const statusSub =
    voiceState === "listening"
      ? t("voice_listen_sub")
      : voiceState === "thinking"
        ? t("voice_thinking_sub")
        : voiceState === "speaking"
          ? t("voice_speaking_sub")
          : t("voice_idle_sub");

  const msgs = messages.data?.messages ?? [];
  const lastLines = msgs.slice(-6);

  const optionChip = (key: string, label: string, on: boolean, onPress: () => void, testID: string) => (
    <Pressable
      key={key}
      testID={testID}
      onPress={onPress}
      style={[styles.optionChip, on && styles.optionChipOn]}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
    >
      <Text style={[styles.optionChipText, on && { color: colors.onBrandPrimary }]}>{label}</Text>
    </Pressable>
  );

  return (
    <View style={[styles.root, { backgroundColor: colors.surface }]} testID="voice-tutor-screen">
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: "space-between",
          gap: spacing.lg,
          paddingTop: insets.top + spacing.lg,
          paddingBottom: insets.bottom + spacing.lg,
          paddingHorizontal: spacing.lg + spacing.xs,
        }}
      >
        {/* Top bar */}
        <View style={[styles.headerRow, row(isRTL)]}>
          <Pressable
            testID="voice-minimize"
            onPress={() => router.back()}
            style={({ pressed }) => [styles.headerButton, pressed && { opacity: 0.85 }]}
            accessibilityRole="button"
            accessibilityLabel={t("tab_tutor")}
          >
            <Ionicons name="chevron-down" size={20} color={colors.onSurface} />
          </Pressable>

          <View style={styles.headerCenter}>
            <Text style={styles.eyebrow}>{t("voice_brand")}</Text>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {t("voice_personal_tutor")}
            </Text>
            <View style={[styles.sessionRow, row(isRTL)]}>
              <View style={styles.dot} />
              <Text style={styles.sessionText}>
                {t("voice_session_active")} · {clock}
              </Text>
            </View>
          </View>

          <View style={[styles.headerActions, row(isRTL)]}>
            <Pressable
              testID="voice-settings-button"
              onPress={() => setSettingsOpen(true)}
              style={({ pressed }) => [styles.headerButton, pressed && { opacity: 0.85 }]}
              accessibilityRole="button"
              accessibilityLabel={t("voice_settings")}
            >
              <Ionicons name="options-outline" size={20} color={colors.onSurface} />
            </Pressable>
            <Pressable
              testID="voice-close"
              onPress={() => router.back()}
              style={({ pressed }) => [styles.headerButton, pressed && { opacity: 0.85 }]}
              accessibilityRole="button"
              accessibilityLabel={t("end_label")}
            >
              <Ionicons name="close" size={20} color={colors.onSurface} />
            </Pressable>
          </View>
        </View>

        {/* Orb and status */}
        <View style={styles.main}>
          <Pressable testID="voice-orb" onPress={onMic} accessibilityRole="button" accessibilityLabel={statusTitle}>
            <Animated.View style={[styles.orbWrap, { transform: [{ scale }] }]}>
              <View style={styles.orbRing} />
              <View style={styles.orbCore}>
                <Ionicons
                  name={voiceState === "thinking" ? "sparkles" : "stats-chart"}
                  size={56}
                  color={colors.onBrandPrimary}
                />
              </View>
            </Animated.View>
          </Pressable>

          <Text style={styles.statusTitle}>{statusTitle}</Text>
          <Text style={styles.statusSub}>{statusSub}</Text>

          {/* Live transcript */}
          <View style={styles.transcriptCard}>
            <View style={[styles.transcriptTop, row(isRTL)]}>
              <Text style={styles.transcriptLabel}>{t("live_transcript")}</Text>
              <Pressable
                testID="voice-simpler"
                onPress={() => send(t("simpler_prompt"))}
                style={({ pressed }) => [styles.smallPill, pressed && { opacity: 0.85 }]}
                accessibilityRole="button"
              >
                <Text style={styles.smallPillText}>{t("explain_simpler")}</Text>
              </Pressable>
            </View>

            <View style={{ gap: spacing.xs }}>
              {lastLines.length === 0 && !streamText ? (
                <Text style={styles.transcriptEmpty}>{t("answer_here")}</Text>
              ) : null}

              {lastLines.map((m) => (
                <Text key={m.message_id} style={styles.transcriptLine}>
                  <Text
                    style={[
                      styles.transcriptWho,
                      { color: m.role === "user" ? colors.brandPrimary : colors.onSurface },
                    ]}
                  >
                    {m.role === "user" ? t("you_label") : t("app_name")}:
                  </Text>{" "}
                  {m.text}
                </Text>
              ))}

              {streamText ? (
                <Text style={styles.transcriptLine}>
                  <Text style={[styles.transcriptWho, { color: colors.onSurface }]}>{t("app_name")}:</Text>{" "}
                  {streamText}
                </Text>
              ) : null}

              {sending && !streamText ? <Text style={styles.transcriptEmpty}>{t("thinking")}</Text> : null}
            </View>
          </View>
        </View>

        {/* Controls */}
        <View style={styles.footer}>
          <View style={[styles.controlsRow, row(isRTL)]}>
            <Pressable
              testID="voice-mute"
              onPress={() => {
                const next = !muted;
                setMuted(next);
                setVoiceState(next ? "idle" : "listening");
              }}
              style={[styles.roundButton, muted && { backgroundColor: colors.brandPrimary }]}
              accessibilityRole="button"
              accessibilityState={{ selected: muted }}
              accessibilityLabel={t("mute_label")}
            >
              <Ionicons
                name={muted ? "mic-off" : "mic-outline"}
                size={20}
                color={muted ? colors.onBrandPrimary : colors.onSurface}
              />
            </Pressable>

            <Pressable
              testID="voice-camera"
              onPress={() => showToast(t("not_ready"), "info")}
              style={styles.roundButton}
              accessibilityRole="button"
              accessibilityLabel={t("live_camera")}
            >
              <Ionicons name="videocam-outline" size={20} color={colors.onSurface} />
            </Pressable>

            <Pressable
              testID="voice-mic"
              onPress={onMic}
              style={({ pressed }) => [styles.micButton, pressed && { opacity: 0.9 }]}
              accessibilityRole="button"
              accessibilityLabel={t("mic_label")}
            >
              <Ionicons name="mic" size={28} color={colors.onBrandPrimary} />
            </Pressable>

            <Pressable
              testID="voice-end"
              onPress={() => router.back()}
              style={[styles.roundButton, { backgroundColor: colors.error }]}
              accessibilityRole="button"
              accessibilityLabel={t("end_label")}
            >
              <Ionicons name="close" size={20} color={colors.onError} />
            </Pressable>
          </View>

          <Text style={styles.controlsHint}>
            {t("mute_label")} · {t("live_camera")} · {t("mic_label")} · {t("end_label")}
          </Text>
        </View>
      </ScrollView>

      {/* Ask a question */}
      <Modal visible={askOpen} transparent animationType="fade" onRequestClose={() => setAskOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={[styles.modalHeader, row(isRTL)]}>
              <Text style={styles.modalTitle}>{t("your_question")}</Text>
              <Pressable
                testID="voice-ask-close"
                onPress={() => {
                  setAskOpen(false);
                  setVoiceState("idle");
                }}
                style={styles.closeButton}
                accessibilityRole="button"
                accessibilityLabel={t("cancel")}
              >
                <Ionicons name="close" size={18} color={colors.onSurface} />
              </Pressable>
            </View>

            <Text style={styles.modalHint}>{t("voice_input_hint")}</Text>

            <TextInput
              testID="voice-ask-input"
              value={draft}
              onChangeText={setDraft}
              placeholder={t("type_message")}
              placeholderTextColor={colors.muted}
              style={[styles.modalInput, txtAlign(isRTL)]}
              multiline
              autoFocus
            />

            <Pressable
              testID="voice-ask-send"
              onPress={() => send(draft)}
              style={({ pressed }) => [styles.sendButton, pressed && { opacity: 0.9 }]}
              accessibilityRole="button"
            >
              <Text style={styles.sendButtonText}>{t("send")}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Settings */}
      <Modal visible={settingsOpen} transparent animationType="fade" onRequestClose={() => setSettingsOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={[styles.modalHeader, row(isRTL)]}>
              <Text style={styles.modalTitle}>{t("voice_settings")}</Text>
              <Pressable
                testID="voice-settings-close"
                onPress={() => setSettingsOpen(false)}
                style={styles.closeButton}
                accessibilityRole="button"
                accessibilityLabel={t("cancel")}
              >
                <Ionicons name="close" size={18} color={colors.onSurface} />
              </Pressable>
            </View>

            <Text style={styles.fieldLabel}>{t("conversation_language")}</Text>
            <View style={[styles.optionsRow, row(isRTL)]}>
              {optionChip("auto", t("auto_ar_en"), speechLang === "auto", () => setSpeechLang("auto"), "voice-lang-auto")}
              {optionChip("ar", t("arabic"), speechLang === "ar", () => setSpeechLang("ar"), "voice-lang-ar")}
              {optionChip("en", t("english"), speechLang === "en", () => setSpeechLang("en"), "voice-lang-en")}
            </View>

            <Text style={styles.fieldLabel}>{t("ai_voice")}</Text>
            <View style={[styles.optionsRow, row(isRTL)]}>
              {VOICES.map((v) =>
                optionChip(v, v, voice === v, () => {
                  setVoice(v);
                  showToast(t("not_ready"), "info");
                }, `voice-name-${v}`),
              )}
            </View>

            <Text style={styles.fieldLabel}>{t("speaking_speed")}</Text>
            <View style={[styles.optionsRow, row(isRTL)]}>
              {SPEEDS.map((s) =>
                optionChip(s, t(s), speed === s, () => {
                  setSpeed(s);
                  showToast(t("not_ready"), "info");
                }, `voice-speed-${s}`),
              )}
            </View>

            <Pressable
              onPress={() => setSaveTranscript((v) => !v)}
              style={[styles.saveRow, row(isRTL)]}
              accessibilityRole="switch"
              accessibilityState={{ checked: saveTranscript }}
            >
              <Text style={styles.saveText}>{t("save_transcript")}</Text>
              <Ionicons
                name={saveTranscript ? "checkbox" : "square-outline"}
                size={20}
                color={saveTranscript ? colors.brandPrimary : colors.muted}
              />
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  root: { flex: 1 },

  headerRow: { alignItems: "center", gap: spacing.sm },
  headerButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
  },
  headerCenter: { flex: 1, alignItems: "center", minWidth: 0 },
  eyebrow: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    color: colors.brandPrimary,
  },
  headerTitle: { fontSize: 15, fontWeight: "700", color: colors.onSurface, marginTop: 2 },
  sessionRow: { alignItems: "center", gap: 4, marginTop: 2 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.brandPrimary },
  sessionText: { fontSize: 11, color: colors.muted },
  headerActions: { alignItems: "center", gap: spacing.xs },

  main: { alignItems: "center", justifyContent: "center", gap: spacing.md, flex: 1 },
  orbWrap: { width: 216, height: 216, alignItems: "center", justifyContent: "center" },
  orbRing: {
    position: "absolute",
    width: 210,
    height: 210,
    borderRadius: 105,
    borderWidth: 1,
    borderColor: colors.brandPrimary,
    opacity: 0.4,
  },
  orbCore: {
    width: 192,
    height: 192,
    borderRadius: 96,
    backgroundColor: colors.brandPrimary,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: colors.brandPrimary,
    shadowOpacity: 0.35,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 10 },
    elevation: 8,
  },
  statusTitle: { fontSize: 24, fontWeight: "700", color: colors.onSurface, textAlign: "center", marginTop: spacing.xs },
  statusSub: { fontSize: 13, color: colors.muted, textAlign: "center", lineHeight: 19 },

  transcriptCard: {
    width: "100%",
    backgroundColor: colors.card,
    borderRadius: radius.xxl,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  transcriptTop: { alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  transcriptLabel: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    color: colors.brandPrimary,
  },
  smallPill: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceSecondary,
  },
  smallPillText: { fontSize: 11, fontWeight: "700", color: colors.onSurface },
  transcriptLine: { fontSize: 13, lineHeight: 19, color: colors.onSurface },
  transcriptWho: { fontSize: 11, fontWeight: "700" },
  transcriptEmpty: { fontSize: 12, color: colors.muted },

  footer: { alignItems: "center", gap: spacing.sm },
  controlsRow: { alignItems: "center", justifyContent: "center", gap: spacing.lg },
  roundButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
  },
  micButton: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.brandPrimary,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: colors.shadow,
    shadowOpacity: 0.2,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 5,
  },
  controlsHint: { fontSize: 11, color: colors.muted, textAlign: "center" },

  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(19,20,17,0.55)",
    justifyContent: "center",
    padding: spacing.lg + spacing.xs,
  },
  modalCard: { backgroundColor: colors.card, borderRadius: radius.xxl, padding: spacing.xl, gap: spacing.sm },
  modalHeader: { alignItems: "center", justifyContent: "space-between" },
  modalTitle: { fontSize: 20, fontWeight: "700", color: colors.onSurface },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
  },
  modalHint: { fontSize: 12, color: colors.muted, lineHeight: 17 },
  modalInput: {
    minHeight: 76,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    padding: spacing.md,
    color: colors.onSurface,
    fontSize: 14,
    outlineStyle: "none",
  } as any,
  sendButton: {
    height: 46,
    borderRadius: radius.pill,
    backgroundColor: colors.focalButton,
    alignItems: "center",
    justifyContent: "center",
    marginTop: spacing.xs,
  },
  sendButtonText: { fontSize: 14, fontWeight: "700", color: colors.onFocalButton },

  fieldLabel: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    color: colors.muted,
    marginTop: spacing.xs,
  },
  optionsRow: { gap: spacing.xs, flexWrap: "wrap" },
  optionChip: {
    height: 30,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
  },
  optionChipOn: { backgroundColor: colors.brandPrimary },
  optionChipText: { fontSize: 12, fontWeight: "700", color: colors.onSurface },
  saveRow: {
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  saveText: { fontSize: 13, color: colors.onSurface },
} as const));
