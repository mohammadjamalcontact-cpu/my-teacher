// Socratic AI tutor chat. Subject, teaching mode and level are sent to the
// tutor as session settings; replies stream in.
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Modal, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";

import { api, streamTutorMessage } from "@/src/api";
import { useAuth } from "@/src/auth";
import { Avatar } from "@/src/components/Avatar";
import { row, txtAlign, useI18n } from "@/src/i18n";
import { usesNativeTabs } from "@/src/navigation";
import { makeStyles, radius, spacing, useTheme } from "@/src/theme";
import { useToast } from "@/src/toast";

type Chat = { chat_id: string; title: string; updated_at: string };
type Message = { message_id: string; role: "user" | "assistant"; text: string };

const MODES = ["mode_explain", "mode_quiz", "mode_flashcard", "mode_practice", "mode_summarize", "mode_translate"];
const LEVELS = ["level_beginner", "level_intermediate", "level_advanced"];
const SUBJECTS = ["subject_general", "Math", "Science", "Arabic", "English", "Computer Science", "Economics"];
const SHORTCUTS = ["quick_explain", "quick_solve", "quick_test", "quick_translate", "quick_plan"];
const PROMPTS: Record<string, string> = {
  quick_explain: "prompt_explain",
  quick_solve: "prompt_solve",
  quick_test: "prompt_test",
  quick_translate: "prompt_translate",
  quick_plan: "prompt_plan",
};

export default function TutorScreen() {
  const { t, lang, isRTL } = useI18n();
  const { colors } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const showToast = useToast();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const bottomChrome = usesNativeTabs ? insets.bottom : 0;

  const [chatId, setChatId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [streamText, setStreamText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [showHistory, setShowHistory] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [subject, setSubject] = useState(t("subject_general"));
  const [mode, setMode] = useState("mode_explain");
  const [levelIdx, setLevelIdx] = useState(1);
  const turn = useRef(0);

  const chats = useQuery<{ chats: Chat[] }>({ queryKey: ["tutor", "chats"], queryFn: () => api("/tutor/chats") });
  const messages = useQuery<{ messages: Message[] }>({
    queryKey: ["tutor", "messages", chatId],
    queryFn: () => api(`/tutor/chats/${chatId}/messages`),
    enabled: !!chatId,
  });

  useEffect(() => {
    if (!chatId && chats.data?.chats.length) setChatId(chats.data.chats[0].chat_id);
  }, [chats.data, chatId]);

  const createChat = useMutation({
    mutationFn: async () => api<Chat>("/tutor/chats", { method: "POST", body: {} }),
    onSuccess: (chat) => {
      queryClient.invalidateQueries({ queryKey: ["tutor", "chats"] });
      setChatId(chat.chat_id);
      setShowHistory(false);
    },
  });

  const deleteChat = useMutation({
    mutationFn: (id: string) => api(`/tutor/chats/${id}`, { method: "DELETE" }),
    onSuccess: (_d, id) => {
      queryClient.invalidateQueries({ queryKey: ["tutor", "chats"] });
      if (chatId === id) setChatId(null);
    },
  });

  const send = async (rawText: string) => {
    const text = rawText.trim();
    if (!text || sending) return;
    setError("");
    let id = chatId;
    if (!id) {
      const chat = await api<Chat>("/tutor/chats", { method: "POST", body: {} });
      id = chat.chat_id;
      setChatId(id);
      queryClient.invalidateQueries({ queryKey: ["tutor", "chats"] });
    }
    const myTurn = ++turn.current;
    setSending(true);
    setDraft("");
    setStreamText("");
    const context = `${subject} subject, ${t(mode)} teaching mode, ${t(LEVELS[levelIdx])} level`;
    await streamTutorMessage(
      id,
      text,
      lang,
      {
        onDelta: (delta) => {
          if (myTurn !== turn.current) return;
          setStreamText((prev) => prev + delta);
        },
        onDone: () => {
          if (myTurn !== turn.current) return;
          setStreamText("");
          setSending(false);
          queryClient.invalidateQueries({ queryKey: ["tutor", "messages", id] });
          queryClient.invalidateQueries({ queryKey: ["tutor", "chats"] });
        },
        onError: (message) => {
          if (myTurn !== turn.current) return;
          setStreamText("");
          setSending(false);
          setError(message || t("error_reply"));
          queryClient.invalidateQueries({ queryKey: ["tutor", "messages", id] });
        },
      },
      context,
    );
  };

  const msgs = messages.data?.messages ?? [];
  const isEmpty = msgs.length === 0 && !streamText && !sending;

  const chip = (
    key: string,
    label: string,
    on: boolean,
    onPress: () => void,
    testID: string,
    tone: "ink" | "brand" = "ink",
  ) => (
    <Pressable
      key={key}
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      style={({ pressed }) => [
        styles.chip,
        tone === "ink" ? on && styles.chipInk : on && styles.chipBrand,
        pressed && { opacity: 0.85 },
      ]}
    >
      <Text
        style={[
          styles.chipText,
          on && { color: tone === "ink" ? colors.onFocalButton : colors.onBrandPrimary },
          tone === "brand" && on && { color: colors.onBrandPrimary },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );

  return (
    <View style={[styles.root, { backgroundColor: colors.surface }]} testID="tutor-screen">
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + spacing.lg,
          paddingBottom: bottomChrome + spacing.xl,
          paddingHorizontal: spacing.lg + spacing.xs,
          gap: spacing.lg,
        }}
      >
        {/* Header */}
        <View style={[styles.headerRow, row(isRTL)]}>
          <View style={[styles.identity, row(isRTL)]}>
            <Avatar style={styles.avatar} label={t("role_student")} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.eyebrow, txtAlign(isRTL)]}>{t("app_name")}</Text>
              <Text style={[styles.headline, txtAlign(isRTL)]} numberOfLines={1}>
                {t("tutor_title")}
              </Text>
              <Text style={[styles.greeting, txtAlign(isRTL)]} numberOfLines={1}>
                {t(user?.level ?? "school")}
              </Text>
            </View>
          </View>

          <View style={[styles.headerActions, row(isRTL)]}>
            <Pressable
              testID="tutor-history-button"
              onPress={() => setShowHistory(true)}
              style={({ pressed }) => [styles.iconButton, pressed && { opacity: 0.85 }]}
              accessibilityRole="button"
              accessibilityLabel={t("history")}
            >
              <Ionicons name="time-outline" size={20} color={colors.onSurface} />
            </Pressable>
            <Pressable
              testID="tutor-profile-button"
              onPress={() => setShowProfile(true)}
              style={({ pressed }) => [styles.iconButton, pressed && { opacity: 0.85 }]}
              accessibilityRole="button"
              accessibilityLabel={t("learning_profile")}
            >
              <Ionicons name="options-outline" size={20} color={colors.onSurface} />
            </Pressable>
          </View>
        </View>

        {/* Welcome card */}
        <View style={styles.card}>
          <View style={[styles.cardHeaderRow, row(isRTL)]}>
            <View style={styles.contextPill}>
              <Text style={styles.contextPillText} numberOfLines={1}>
                {subject} • {t(LEVELS[levelIdx])}
              </Text>
            </View>
            <Text style={styles.langPair}>AR / EN</Text>
          </View>

          <Text style={[styles.welcomeTitle, txtAlign(isRTL)]}>
            {t("tutor_hello")}, {user?.name ?? ""}! {t("tutor_question")}
          </Text>
          <Text style={[styles.welcomeSub, txtAlign(isRTL)]}>{t("tutor_welcome_sub")}</Text>

          <Text style={[styles.fieldLabel, txtAlign(isRTL)]}>{t("subject_label")}</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: spacing.xs, paddingHorizontal: 1 }}
            style={{ flexGrow: 0 }}
          >
            {SUBJECTS.map((s) => {
              const label = s.startsWith("subject_") ? t(s) : s;
              return chip(label, label, subject === label, () => setSubject(label), `tutor-subject-${label}`);
            })}
          </ScrollView>

          <Text style={[styles.fieldLabel, txtAlign(isRTL)]}>{t("teaching_mode")}</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: spacing.xs, paddingHorizontal: 1 }}
            style={{ flexGrow: 0 }}
          >
            {MODES.map((m) => chip(m, t(m), mode === m, () => setMode(m), `tutor-mode-${m}`, "brand"))}
          </ScrollView>
        </View>

        {/* Quick shortcuts */}
        <View style={{ gap: spacing.xs }}>
          <Text style={[styles.sectionTitle, txtAlign(isRTL)]}>{t("quick_shortcuts")}</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: spacing.xs, paddingHorizontal: 1 }}
            style={{ flexGrow: 0 }}
          >
            {SHORTCUTS.map((k) => (
              <Pressable
                key={k}
                testID={`tutor-shortcut-${k}`}
                onPress={() => send(t(PROMPTS[k]))}
                style={({ pressed }) => [styles.shortcut, pressed && { opacity: 0.85 }]}
                accessibilityRole="button"
              >
                <Text style={styles.shortcutText}>{t(k)}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>

        {/* Chat card */}
        <View style={styles.card}>
          <View style={[styles.chatTop, row(isRTL)]}>
            <View style={[styles.chatContextRow, row(isRTL)]}>
              <View style={styles.dot} />
              <Text style={styles.chatContext} numberOfLines={1}>
                {subject} • {t(mode)}
              </Text>
            </View>

            <View style={[styles.chatTopActions, row(isRTL)]}>
              <Pressable
                testID="tutor-level-toggle"
                onPress={() => setLevelIdx((i) => (i + 1) % LEVELS.length)}
                style={({ pressed }) => [styles.levelChip, pressed && { opacity: 0.85 }]}
                accessibilityRole="button"
                accessibilityLabel={t("difficulty_label")}
              >
                <Text style={styles.levelChipText}>{t(LEVELS[levelIdx])}</Text>
              </Pressable>
              <Pressable
                testID="tutor-new-chat-button"
                onPress={() => createChat.mutate()}
                style={({ pressed }) => [styles.smallIconButton, pressed && { opacity: 0.85 }]}
                accessibilityRole="button"
                accessibilityLabel={t("new_chat")}
              >
                <Ionicons name="refresh" size={15} color={colors.onSurfaceSecondary} />
              </Pressable>
            </View>
          </View>

          {/* Thread */}
          <View style={{ gap: spacing.md }}>
            {isEmpty ? (
              <View style={styles.emptyState} testID="tutor-empty">
                <Ionicons name="sparkles" size={18} color={colors.brandPrimary} />
                <Text style={styles.emptyTitle}>{t("session_ready")}</Text>
                <Text style={styles.emptyBody}>{t("session_ready_sub")}</Text>
              </View>
            ) : null}

            {msgs.map((m) => (
              <View
                key={m.message_id}
                testID={`tutor-message-${m.role}`}
                style={m.role === "user" ? { alignItems: isRTL ? "flex-start" : "flex-end" } : undefined}
              >
                {m.role === "user" ? (
                  <View style={styles.userBubble}>
                    <Text style={[styles.bubbleText, { color: colors.onFocalButton }]}>{m.text}</Text>
                  </View>
                ) : (
                  <View style={styles.aiBubble}>
                    <Text style={styles.aiMeta}>
                      {t("app_name")} • {t(mode)}
                    </Text>
                    <Text style={[styles.bubbleText, { color: colors.onSurface }]}>{m.text}</Text>
                  </View>
                )}
              </View>
            ))}

            {streamText ? (
              <View style={styles.aiBubble} testID="tutor-message-streaming">
                <Text style={styles.aiMeta}>
                  {t("app_name")} • {t(mode)}
                </Text>
                <Text style={[styles.bubbleText, { color: colors.onSurface }]}>{streamText}</Text>
              </View>
            ) : null}

            {sending && !streamText ? (
              <Text style={styles.thinking} testID="tutor-typing">
                {t("thinking")}
              </Text>
            ) : null}

            {error ? (
              <View style={styles.errorBox} testID="tutor-error">
                <Ionicons name="alert-circle" size={16} color={colors.onError} />
                <Text style={styles.errorText}>{error}</Text>
                <Pressable testID="tutor-resend-button" onPress={() => setError("")} style={styles.resendButton}>
                  <Text style={styles.resendText}>{t("resend")}</Text>
                </Pressable>
              </View>
            ) : null}
          </View>

          {/* Tools */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: spacing.xs, paddingHorizontal: 1 }}
            style={{ flexGrow: 0 }}
          >
                        <Pressable style={styles.tool} onPress={() => router.push("/glossary")} testID="tutor-tool-glossary">
              <Ionicons name="book-outline" size={12} color={colors.brandPrimary} />
              <Text style={styles.toolText}>{t("my_dictionary")}</Text>
            </Pressable>
            <Pressable style={styles.tool} onPress={() => showToast(t("not_ready"), "info")}>
              <Ionicons name="create-outline" size={12} color={colors.muted} />
              <Text style={styles.toolText}>{t("my_notes")}</Text>
            </Pressable>
            <Pressable style={styles.tool} onPress={() => router.push("/quizzes")} testID="tutor-tool-practice">
              <Ionicons name="help-circle-outline" size={12} color={colors.muted} />
              <Text style={styles.toolText}>{t("practice_label")}</Text>
            </Pressable>
            <Pressable style={styles.tool} onPress={() => router.push("/library")} testID="tutor-tool-saved">
              <Ionicons name="bookmark-outline" size={12} color={colors.muted} />
              <Text style={styles.toolText}>{t("saved_lessons")}</Text>
            </Pressable>
          </ScrollView>

          {/* Composer */}
          <View style={[styles.composer, row(isRTL)]}>
            <Pressable
              onPress={() => showToast(t("not_ready"), "info")}
              style={styles.composerIcon}
              accessibilityRole="button"
              accessibilityLabel={t("not_ready")}
            >
              <Ionicons name="attach" size={18} color={colors.muted} />
            </Pressable>
            <Pressable
              onPress={() => showToast(t("not_ready"), "info")}
              style={styles.composerIcon}
              accessibilityRole="button"
              accessibilityLabel={t("not_ready")}
            >
              <Ionicons name="image-outline" size={18} color={colors.muted} />
            </Pressable>

            <TextInput
              testID="tutor-input"
              value={draft}
              onChangeText={setDraft}
              placeholder={t("type_message")}
              placeholderTextColor={colors.muted}
              style={[styles.input, txtAlign(isRTL)]}
              onSubmitEditing={() => send(draft)}
            />

            <Pressable
              onPress={() => showToast(t("not_ready"), "info")}
              style={styles.composerIcon}
              accessibilityRole="button"
              accessibilityLabel={t("not_ready")}
            >
              <Ionicons name="mic-outline" size={18} color={colors.muted} />
            </Pressable>

            <Pressable
              testID="tutor-send-button"
              onPress={() => send(draft)}
              disabled={sending || !draft.trim()}
              style={[styles.sendButton, (!draft.trim() || sending) && { backgroundColor: colors.surfaceTertiary }]}
              accessibilityRole="button"
              accessibilityLabel={t("send")}
            >
              <Ionicons
                name="arrow-up"
                size={16}
                color={!draft.trim() || sending ? colors.muted : colors.onFocalButton}
              />
            </Pressable>
          </View>

          {/* Voice-to-voice */}
          <Pressable
            testID="tutor-voice-button"
            onPress={() => router.push("/voice-tutor")}
            style={({ pressed }) => [styles.voiceBar, row(isRTL), pressed && { opacity: 0.9 }]}
            accessibilityRole="button"
          >
            <View style={[styles.voiceLeft, row(isRTL)]}>
              <Ionicons name="stats-chart" size={16} color={colors.onBrandPrimary} />
              <Text style={styles.voiceText} numberOfLines={1}>
                {t("talk_to_ai")}
              </Text>
            </View>
            <View style={styles.voiceBadge}>
              <Text style={styles.voiceBadgeText}>{t("live_pair")}</Text>
            </View>
          </Pressable>
        </View>
      </ScrollView>

      {/* Learning profile */}
      <Modal visible={showProfile} transparent animationType="fade" onRequestClose={() => setShowProfile(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={[styles.cardHeaderRow, row(isRTL)]}>
              <Text style={styles.modalTitle}>{t("learning_profile")}</Text>
              <Pressable
                testID="tutor-profile-close"
                onPress={() => setShowProfile(false)}
                style={styles.closeButton}
                accessibilityRole="button"
                accessibilityLabel={t("cancel")}
              >
                <Ionicons name="close" size={18} color={colors.onSurface} />
              </Pressable>
            </View>

            {[
              { k: "track_label", v: t(user?.level ?? "school") },
              { k: "subject_label", v: subject },
              { k: "languages_label", v: "Arabic + English" },
              { k: "objective_label", v: t(mode) },
            ].map((r) => (
              <View key={r.k} style={[styles.profileRow, row(isRTL)]}>
                <Text style={styles.profileKey}>{t(r.k)}</Text>
                <Text style={styles.profileValue} numberOfLines={1}>
                  {r.v}
                </Text>
              </View>
            ))}
          </View>
        </View>
      </Modal>

      {/* History */}
      <Modal visible={showHistory} transparent animationType="fade" onRequestClose={() => setShowHistory(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={[styles.cardHeaderRow, row(isRTL)]}>
              <Text style={styles.modalTitle}>{t("history")}</Text>
              <Pressable
                testID="tutor-history-close"
                onPress={() => setShowHistory(false)}
                style={styles.closeButton}
                accessibilityRole="button"
                accessibilityLabel={t("cancel")}
              >
                <Ionicons name="close" size={18} color={colors.onSurface} />
              </Pressable>
            </View>

            {(chats.data?.chats.length ?? 0) === 0 ? (
              <Text style={styles.noChats}>{t("no_chats")}</Text>
            ) : (
              <ScrollView contentContainerStyle={{ gap: spacing.xs }} style={{ maxHeight: 320 }}>
                {chats.data?.chats.map((c) => (
                  <View key={c.chat_id} style={[styles.chatRow, row(isRTL)]}>
                    <Pressable
                      testID={`tutor-open-chat-${c.chat_id}`}
                      onPress={() => {
                        setChatId(c.chat_id);
                        setShowHistory(false);
                      }}
                      style={{ flex: 1 }}
                    >
                      <Text style={styles.chatTitle} numberOfLines={1}>
                        {c.title}
                      </Text>
                      <Text style={styles.chatDate}>{new Date(c.updated_at).toLocaleDateString()}</Text>
                    </Pressable>
                    <Pressable
                      testID={`tutor-delete-chat-${c.chat_id}`}
                      onPress={() => deleteChat.mutate(c.chat_id)}
                      hitSlop={8}
                      style={styles.deleteButton}
                      accessibilityRole="button"
                      accessibilityLabel={t("delete_chat")}
                    >
                      <Ionicons name="trash-outline" size={16} color={colors.error} />
                    </Pressable>
                  </View>
                ))}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  root: { flex: 1 },

  headerRow: { alignItems: "center", gap: spacing.sm },
  identity: { alignItems: "center", gap: spacing.md, flex: 1, minWidth: 0 },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surfaceTertiary,
    borderWidth: 1,
    borderColor: colors.border,
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    color: colors.brandPrimary,
  },
  headline: { fontSize: 25, fontWeight: "700", color: colors.onSurface, lineHeight: 30 },
  greeting: { fontSize: 12, color: colors.muted, marginTop: 1 },
  headerActions: { alignItems: "center", gap: spacing.xs },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.card,
    alignItems: "center",
    justifyContent: "center",
  },

  card: {
    backgroundColor: colors.card,
    borderRadius: radius.xxl,
    padding: spacing.lg,
    gap: spacing.md,
    shadowColor: colors.shadow,
    shadowOpacity: 0.07,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 12 },
    elevation: 3,
  },
  cardHeaderRow: { alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  contextPill: {
    flexShrink: 1,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  contextPillText: { fontSize: 11, fontWeight: "700", color: colors.onSurfaceSecondary },
  langPair: { fontSize: 11, fontWeight: "700", color: colors.brandPrimary },
  welcomeTitle: { fontSize: 22, lineHeight: 28, fontWeight: "700", color: colors.onSurface },
  welcomeSub: { fontSize: 12, color: colors.muted, lineHeight: 17 },
  fieldLabel: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    color: colors.muted,
  },

  chip: {
    flexShrink: 0,
    height: 30,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
  },
  chipInk: { backgroundColor: colors.focalButton },
  chipBrand: { backgroundColor: colors.brandPrimary },
  chipText: { fontSize: 12, fontWeight: "700", color: colors.onSurface },

  sectionTitle: { fontSize: 14, fontWeight: "700", color: colors.onSurface },
  shortcut: {
    flexShrink: 0,
    height: 30,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.card,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: colors.shadow,
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  shortcutText: { fontSize: 11, fontWeight: "700", color: colors.onSurface },

  chatTop: {
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingBottom: spacing.sm,
  },
  chatContextRow: { alignItems: "center", gap: spacing.xs, flexShrink: 1 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.brandPrimary },
  chatContext: { fontSize: 12, fontWeight: "700", color: colors.onSurface },
  chatTopActions: { alignItems: "center", gap: spacing.xs },
  levelChip: {
    height: 26,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
  },
  levelChipText: { fontSize: 11, fontWeight: "700", color: colors.onSurface },
  smallIconButton: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
  },

  emptyState: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.lg,
    padding: spacing.lg,
    alignItems: "center",
    gap: spacing.xs,
  },
  emptyTitle: { fontSize: 14, fontWeight: "600", color: colors.onSurface, textAlign: "center" },
  emptyBody: { fontSize: 12, color: colors.muted, textAlign: "center", lineHeight: 17 },

  userBubble: {
    maxWidth: "85%",
    backgroundColor: colors.focalButton,
    borderRadius: radius.lg,
    borderBottomRightRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  aiBubble: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.lg,
    borderTopLeftRadius: radius.sm,
    padding: spacing.md,
    gap: spacing.xs,
  },
  aiMeta: { fontSize: 11, fontWeight: "700", color: colors.brandPrimary },
  bubbleText: { fontSize: 14, lineHeight: 20 },
  thinking: { fontSize: 13, color: colors.muted },
  errorBox: {
    backgroundColor: colors.error,
    borderRadius: radius.sm,
    padding: spacing.md,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  errorText: { color: colors.onError, fontSize: 13, fontWeight: "600", flex: 1 },
  resendButton: { backgroundColor: "rgba(255,255,255,0.2)", borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 6 },
  resendText: { color: colors.onError, fontWeight: "700", fontSize: 12 },

  tool: {
    flexShrink: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: spacing.sm,
    height: 26,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceSecondary,
  },
  toolText: { fontSize: 11, fontWeight: "700", color: colors.onSurface },

  composer: {
    alignItems: "center",
    gap: spacing.xs,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.pill,
    padding: spacing.xs,
  },
  composerIcon: { width: 32, height: 32, alignItems: "center", justifyContent: "center" },
  input: {
    flex: 1,
    minWidth: 0,
    height: 34,
    paddingHorizontal: 4,
    color: colors.onSurface,
    fontSize: 13,
    outlineStyle: "none",
  } as any,
  sendButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.focalButton,
    alignItems: "center",
    justifyContent: "center",
  },

  voiceBar: {
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    backgroundColor: colors.brandPrimary,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  voiceLeft: { alignItems: "center", gap: spacing.sm, flexShrink: 1 },
  voiceText: { fontSize: 12, fontWeight: "700", color: colors.onBrandPrimary },
  voiceBadge: {
    backgroundColor: colors.card,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  voiceBadgeText: { fontSize: 10, fontWeight: "700", color: colors.brandPrimary },

  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(19,20,17,0.55)",
    justifyContent: "center",
    padding: spacing.lg + spacing.xs,
  },
  modalCard: { backgroundColor: colors.card, borderRadius: radius.xxl, padding: spacing.xl, gap: spacing.sm },
  modalTitle: { fontSize: 20, fontWeight: "700", color: colors.onSurface },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
  },
  profileRow: {
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  profileKey: { fontSize: 12, color: colors.muted },
  profileValue: { fontSize: 12, fontWeight: "700", color: colors.onSurface, flexShrink: 1 },
  noChats: { fontSize: 13, color: colors.muted, paddingVertical: spacing.lg, textAlign: "center" },
  chatRow: {
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  chatTitle: { fontSize: 14, fontWeight: "700", color: colors.onSurface },
  chatDate: { fontSize: 11, color: colors.muted, marginTop: 2 },
  deleteButton: { width: 32, height: 32, alignItems: "center", justifyContent: "center" },
} as const));
