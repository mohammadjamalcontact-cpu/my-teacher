// Socratic AI tutor chat — persistent conversations, SSE streaming replies.
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Modal, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import type { ScrollViewInstance } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";

import { api, streamTutorMessage } from "@/src/api";
import { Chip, PrimaryButton } from "@/src/components/ui";
import { row, txtAlign, useI18n } from "@/src/i18n";
import { usesNativeTabs } from "@/src/navigation";
import { makeStyles, radius, spacing, useTheme } from "@/src/theme";

type Chat = { chat_id: string; title: string; updated_at: string };
type Message = { message_id: string; role: "user" | "assistant"; text: string };

export default function TutorScreen() {
  const { t, lang, isRTL } = useI18n();
  const { colors } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const bottomChrome = usesNativeTabs ? insets.bottom : 0;

  const [chatId, setChatId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [streamText, setStreamText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [showHistory, setShowHistory] = useState(false);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const turn = useRef(0);
  const lastSent = useRef<{ chatId: string; text: string } | null>(null);

  const chats = useQuery<{ chats: Chat[] }>({ queryKey: ["tutor", "chats"], queryFn: () => api("/tutor/chats") });
  const messages = useQuery<{ messages: Message[] }>({
    queryKey: ["tutor", "messages", chatId],
    queryFn: () => api(`/tutor/chats/${chatId}/messages`),
    enabled: !!chatId,
  });

  // Open the most recent chat on first load (conversation history is persistent).
  useEffect(() => {
    if (!chatId && chats.data?.chats.length) setChatId(chats.data.chats[0].chat_id);
  }, [chats.data, chatId]);

  useEffect(() => {
    const to = setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
    return () => clearTimeout(to);
  }, [streamText, messages.data, sending]);

  const createChat = useMutation({
    mutationFn: async () => {
      const chat = await api<Chat>("/tutor/chats", { method: "POST", body: {} });
      return chat;
    },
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
    lastSent.current = { chatId: id, text };
    const myTurn = ++turn.current;
    setSending(true);
    setDraft("");
    setStreamText("");
    await streamTutorMessage(id, text, lang, {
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
    });
  };

  const msgs = messages.data?.messages ?? [];
  const lastUserMessage = [...msgs].reverse().find((message) => message.role === "user")?.text;
  const retryMessage =
    (lastSent.current?.chatId === chatId ? lastSent.current.text : undefined) ??
    lastUserMessage ??
    "";
  const align = (role: string) => (role === "user" ? "flex-end" : "flex-start");

  return (
    <View style={[styles.root, { backgroundColor: colors.surfaceSecondary }]} testID="tutor-screen">
      {/* Header */}
      <View style={[styles.header, { paddingTop: insets.top + 8, backgroundColor: colors.surface }]}>
        <View style={[styles.headerRow, row(isRTL)]}>
          <View style={{ flex: 1 }}>
            <View style={[row(isRTL), { alignItems: "center", gap: spacing.sm }]}>
              <View style={styles.tutorAvatar}>
                <Ionicons name="sparkles" size={16} color={colors.onBrandPrimary} />
              </View>
              <Text style={[styles.title, txtAlign(isRTL)]}>{t("tutor_title")}</Text>
            </View>
            <View style={[styles.badge, row(isRTL), { alignSelf: "flex-start", marginTop: 6 }]}>
              <Ionicons name="school" size={10} color={colors.onBrandTertiary} />
              <Text style={styles.badgeText}>{t("tutor_badge")}</Text>
            </View>
          </View>
          <Pressable
            testID="tutor-history-button"
            onPress={() => setShowHistory(true)}
            style={styles.iconButton}
            accessibilityRole="button"
          >
            <Ionicons name="time" size={20} color={colors.onSurface} />
          </Pressable>
          <Pressable
            testID="tutor-new-chat-button"
            onPress={() => createChat.mutate()}
            style={styles.iconButton}
            accessibilityRole="button"
          >
            <Ionicons name="add" size={22} color={colors.onBrandPrimary} />
          </Pressable>
        </View>
      </View>

      {/* Messages */}
      <KeyboardAvoidingView behavior="translate-with-padding" style={{ flex: 1 }}>
        <ScrollView ref={scrollRef} contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.md, gap: spacing.md }}>
          {msgs.length === 0 && !streamText ? (
            <View style={styles.greeting} testID="tutor-empty">
              <View style={[styles.greetingAvatar, { backgroundColor: colors.brandTertiary }]}>
                <Ionicons name="sparkles" size={26} color={colors.brandPrimary} />
              </View>
              <Text style={[styles.greetingTitle, txtAlign(isRTL)]}>{t("tutor_greeting_title")}</Text>
              <Text style={[styles.greetingBody, txtAlign(isRTL)]}>{t("tutor_greeting_body")}</Text>
              <View style={[styles.suggestions, row(isRTL)]}>
                {["suggestion_1", "suggestion_2", "suggestion_3", "suggestion_4"].map((k) => (
                  <Chip key={k} label={t(k)} testID={`tutor-suggestion-${k}`} onPress={() => send(t(k))} />
                ))}
              </View>
            </View>
          ) : null}

          {msgs.map((m) => (
            <View key={m.message_id} style={[styles.bubbleRow, { alignSelf: align(m.role) }]} testID={`tutor-message-${m.role}`}>
              <Text style={[styles.bubbleText, { color: m.role === "user" ? colors.onBrandPrimary : colors.onSurface, textAlign: isRTL ? "right" : "left", writingDirection: isRTL ? "rtl" : "ltr" }]}>
                {m.text}
              </Text>
            </View>
          ))}

          {streamText ? (
            <View style={[styles.bubbleRow, { alignSelf: "flex-start" }]} testID="tutor-message-streaming">
              <Text style={[styles.bubbleText, { color: colors.onSurface, textAlign: isRTL ? "right" : "left", writingDirection: isRTL ? "rtl" : "ltr" }]}>
                {streamText}
              </Text>
            </View>
          ) : null}

          {sending && !streamText ? (
            <View style={[styles.bubbleRow, { alignSelf: "flex-start" }]} testID="tutor-typing">
              <Text style={[styles.bubbleText, { color: colors.muted }]}>{t("thinking")}</Text>
            </View>
          ) : null}

          {error ? (
            <View style={styles.errorBox} testID="tutor-error">
              <Ionicons name="alert-circle" size={16} color={colors.onError} />
              <Text style={styles.errorText}>{error}</Text>
              <Pressable
                testID="tutor-resend-button"
                onPress={() => {
                  if (retryMessage) void send(retryMessage);
                }}
                style={styles.resendButton}
                accessibilityRole="button"
              >
                <Text style={styles.resendText}>{t("resend")}</Text>
              </Pressable>
            </View>
          ) : null}
        </ScrollView>

        {/* Input bar */}
        <View style={[styles.inputBar, { backgroundColor: colors.surface, paddingBottom: Math.max(spacing.md, insets.bottom) }]}>
          <TextInput
            testID="tutor-input"
            style={styles.input}
            value={draft}
            onChangeText={setDraft}
            placeholder={t("type_message")}
            placeholderTextColor={colors.muted}
            multiline
          />
          <Pressable
            testID="tutor-send-button"
            onPress={() => send(draft)}
            disabled={sending || !draft.trim()}
            style={[styles.sendButton, (!draft.trim() || sending) && { backgroundColor: colors.surfaceTertiary }]}
            accessibilityRole="button"
          >
            <Ionicons name={isRTL ? "arrow-back" : "arrow-forward"} size={18} color={!draft.trim() || sending ? colors.muted : colors.onBrandPrimary} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>

      {/* History modal */}
      <Modal visible={showHistory} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { backgroundColor: colors.surface, paddingBottom: insets.bottom + spacing.lg }]}>
            <View style={[styles.modalHeader, row(isRTL)]}>
              <Text style={[styles.modalTitle, txtAlign(isRTL)]}>{t("history")}</Text>
              <Pressable testID="tutor-history-close" onPress={() => setShowHistory(false)} hitSlop={12}>
                <Ionicons name="close" size={22} color={colors.onSurface} />
              </Pressable>
            </View>
            {(chats.data?.chats.length ?? 0) === 0 ? (
              <Text style={[styles.noChats, txtAlign(isRTL)]}>{t("no_chats")}</Text>
            ) : (
              <ScrollView contentContainerStyle={{ gap: spacing.sm, paddingTop: spacing.md }}>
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
                      <Text style={[styles.chatTitle, txtAlign(isRTL)]} numberOfLines={1}>
                        {c.title}
                      </Text>
                      <Text style={styles.chatDate}>{new Date(c.updated_at).toLocaleDateString()}</Text>
                    </Pressable>
                    <Pressable
                      testID={`tutor-delete-chat-${c.chat_id}`}
                      onPress={() => deleteChat.mutate(c.chat_id)}
                      hitSlop={8}
                      style={styles.deleteButton}
                    >
                      <Ionicons name="trash-outline" size={18} color={colors.error} />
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
  header: { paddingHorizontal: spacing.lg, paddingBottom: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.divider },
  headerRow: { alignItems: "center", gap: spacing.sm },
  tutorAvatar: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.brandPrimary, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 19, fontWeight: "800", color: colors.onSurface, flex: 1 },
  badge: {
    backgroundColor: colors.brandTertiary,
    borderRadius: radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
    gap: 4,
    alignSelf: "flex-start",
  },
  badgeText: { color: colors.onBrandTertiary, fontSize: 10, fontWeight: "700" },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surfaceTertiary,
    alignItems: "center",
    justifyContent: "center",
  },
  greeting: { alignItems: "center", paddingTop: spacing.xxxl, gap: spacing.sm },
  greetingAvatar: { width: 64, height: 64, borderRadius: 32, alignItems: "center", justifyContent: "center" },
  greetingTitle: { fontSize: 20, fontWeight: "800", color: colors.onSurface, textAlign: "center" },
  greetingBody: { fontSize: 14, color: colors.muted, textAlign: "center", lineHeight: 20, paddingHorizontal: spacing.lg },
  suggestions: { flexWrap: "wrap", gap: spacing.sm, justifyContent: "center", marginTop: spacing.sm },
  bubbleRow: {
    maxWidth: "85%",
    borderRadius: radius.md,
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.md + 2,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.divider,
  },
  bubbleText: { fontSize: 15, lineHeight: 22 },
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
  inputBar: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 110,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceTertiary,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 12,
    color: colors.onSurface,
    fontSize: 15,
    textAlignVertical: "center",
  },
  sendButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.brandPrimary,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 0,
  },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(31,28,24,0.4)", justifyContent: "flex-end" },
  modalSheet: {
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    padding: spacing.lg,
    maxHeight: "75%",
  },
  modalHeader: { alignItems: "center", justifyContent: "space-between" },
  modalTitle: { fontSize: 18, fontWeight: "800", color: colors.onSurface },
  noChats: { color: colors.muted, paddingTop: spacing.xl, textAlign: "center" },
  chatRow: { alignItems: "center", backgroundColor: colors.surfaceSecondary, borderRadius: radius.sm, padding: spacing.md, gap: spacing.sm },
  chatTitle: { fontSize: 14, fontWeight: "700", color: colors.onSurface, flex: 1 },
  chatDate: { fontSize: 11, color: colors.muted, marginTop: 2 },
  deleteButton: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
} as const));
