// Admin dashboard: platform stats, user management, content management and
// broadcast notifications. Admin role required (enforced server-side too).
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { useRouter } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Switch, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";

import { api } from "@/src/api";
import { useAuth } from "@/src/auth";
import { Chip, EmptyState, Field, PrimaryButton, SkeletonCard } from "@/src/components/ui";
import { row, txtAlign, useI18n } from "@/src/i18n";
import { useToast } from "@/src/toast";
import { makeStyles, radius, spacing, useTheme } from "@/src/theme";

type Stats = { students: number; admins: number; lessons: number; quizzes_completed: number; avg_quiz_score: number; tutor_chats: number };
type AdminUser = { user_id: string; name: string; email: string; role: string; level: string; points: number; streak_count: number; banned: boolean };
type AdminLesson = { lesson_id: string; type: string; level: string; subject: string; title_en: string; title_ar: string; published: boolean };

type Tab = "users" | "content" | "broadcast";

export default function AdminScreen() {
  const { t, isRTL } = useI18n();
  const { colors } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const [tab, setTab] = useState<Tab>("users");
  const [showAdd, setShowAdd] = useState(false);

  const stats = useQuery<Stats>({ queryKey: ["admin", "stats"], queryFn: () => api("/admin/stats") });
  const router = useRouter();
  const users = useQuery<{ users: AdminUser[] }>({ queryKey: ["admin", "users"], queryFn: () => api("/admin/users") });
  const lessons = useQuery<{ lessons: AdminLesson[] }>({ queryKey: ["admin", "lessons"], queryFn: () => api("/admin/lessons") });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["admin"] });
    queryClient.invalidateQueries({ queryKey: ["lessons"] });
  };

  const updateUser = useMutation({
    mutationFn: ({ user_id, ...body }: { user_id: string; role?: string; banned?: boolean }) =>
      api(`/admin/users/${user_id}`, { method: "PATCH", body }),
    onSuccess: () => invalidate(),
    onError: (e: any) => toast(e?.message ?? t("error_generic"), "error"),
  });

  const patchLesson = useMutation({
    mutationFn: ({ lesson_id, published }: { lesson_id: string; published: boolean }) =>
      api(`/admin/lessons/${lesson_id}`, { method: "PATCH", body: { published } }),
    onSuccess: () => invalidate(),
    onError: () => toast(t("error_generic"), "error"),
  });

  const deleteLesson = useMutation({
    mutationFn: (lesson_id: string) => api(`/admin/lessons/${lesson_id}`, { method: "DELETE" }),
    onSuccess: () => {
      toast(t("deleted"), "success");
      invalidate();
    },
    onError: () => toast(t("error_generic"), "error"),
  });

  if (user?.role !== "admin") {    return (
      <View style={[styles.root, { backgroundColor: colors.surface, paddingTop: insets.top + spacing.xxxl, paddingHorizontal: spacing.lg }]}>
        <EmptyState icon="shield" title={t("admin_title")} message={t("error_generic")} testID="admin-forbidden" />
        <PrimaryButton label={t("cancel")} variant="outline" onPress={() => router.back()} testID="admin-forbidden-back" />
      </View>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: colors.surface }]} testID="admin-screen">
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <Text style={[styles.title, txtAlign(isRTL)]}>{t("admin_title")}</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }} style={{ flexGrow: 0, marginTop: spacing.md }}>
          {(["users", "content", "broadcast"] as Tab[]).map((k) => (
            <Chip key={k} label={t(`tab_${k}`)} selected={tab === k} testID={`admin-tab-${k}`} onPress={() => setTab(k)} />
          ))}
        </ScrollView>
      </View>

      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: insets.bottom + spacing.xl, gap: spacing.md }}>
        {/* Stats */}
        {stats.isLoading ? (
          <SkeletonCard height={110} />
        ) : (
          <View style={[styles.statsGrid]} testID="admin-stats">
            {[
              { icon: "people", label: t("stat_students"), value: (stats.data?.students ?? 0) + (stats.data?.admins ?? 0) },
              { icon: "book", label: t("stat_lessons"), value: stats.data?.lessons ?? 0 },
              { icon: "checkbox", label: t("stat_quizzes"), value: stats.data?.quizzes_completed ?? 0 },
              { icon: "stats-chart", label: t("stat_avg"), value: `${stats.data?.avg_quiz_score ?? 0}%` },
              { icon: "sparkles", label: t("stat_chats"), value: stats.data?.tutor_chats ?? 0 },
            ].map((s, i) => (
              <View key={i} style={styles.statCard}>
                <Ionicons name={s.icon as any} size={18} color={colors.brandPrimary} />
                <Text style={styles.statValue} testID={`admin-stat-${i}`}>{s.value}</Text>
                <Text style={styles.statLabel}>{s.label}</Text>
              </View>
            ))}
          </View>
        )}

        {/* Users */}
        {tab === "users" ? (
          users.isLoading ? (
            <SkeletonCard height={72} />
          ) : (
            <View style={{ gap: spacing.sm }}>
              {users.data?.users.map((u) => (
                <View key={u.user_id} style={styles.userCard} testID={`admin-user-${u.user_id}`}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.userName, txtAlign(isRTL)]}>
                      {u.name} {u.banned ? `· ${t("suspended")}` : ""}
                    </Text>
                    <Text style={styles.userEmail}>{u.email}</Text>
                    <Text style={styles.userMeta}>
                      {t(u.role)} · {t(u.level)} · {u.points} {t("points")}
                    </Text>
                  </View>
                  <View style={{ gap: spacing.sm }}>
                    <PrimaryButton
                      label={u.role === "admin" ? t("make_student") : t("make_admin")}
                      variant="outline"
                      testID={`admin-user-role-${u.user_id}`}
                      onPress={() => updateUser.mutate({ user_id: u.user_id, role: u.role === "admin" ? "student" : "admin" })}
                      style={{ minHeight: 36, height: 36, paddingHorizontal: 12 }}
                    />
                    <PrimaryButton
                      label={u.banned ? t("unban") : t("ban")}
                      variant={u.banned ? "secondary" : "danger"}
                      testID={`admin-user-ban-${u.user_id}`}
                      onPress={() => updateUser.mutate({ user_id: u.user_id, banned: !u.banned })}
                      style={{ minHeight: 36, height: 36, paddingHorizontal: 12 }}
                    />
                  </View>
                </View>
              ))}
            </View>
          )
        ) : null}

        {/* Content */}
        {tab === "content" ? (
          <View style={{ gap: spacing.md }}>
            <PrimaryButton label={t("add_lesson")} icon="add" testID="admin-add-lesson" onPress={() => setShowAdd(true)} />
            {lessons.isLoading ? (
              <SkeletonCard height={72} />
            ) : (
              lessons.data?.lessons.map((l) => (
                <View key={l.lesson_id} style={styles.userCard} testID={`admin-lesson-${l.lesson_id}`}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.userName, txtAlign(isRTL)]} numberOfLines={1}>
                      {l.title_en}
                    </Text>
                    <Text style={styles.userMeta}>
                      {l.type} · {l.level} · {l.subject} · {l.published ? t("published") : t("unpublished")}
                    </Text>
                  </View>
                  <View style={{ alignItems: "flex-end", gap: spacing.sm }}>
                    <Switch
                      value={l.published}
                      onValueChange={(v) => patchLesson.mutate({ lesson_id: l.lesson_id, published: v })}
                      trackColor={{ true: colors.brandPrimary }}
                      testID={`admin-lesson-publish-${l.lesson_id}`}
                    />
                    <Pressable testID={`admin-lesson-delete-${l.lesson_id}`} onPress={() => deleteLesson.mutate(l.lesson_id)} hitSlop={8}>
                      <Ionicons name="trash-outline" size={18} color={colors.error} />
                    </Pressable>
                  </View>
                </View>
              ))
            )}
          </View>
        ) : null}

        {/* Broadcast */}
        {tab === "broadcast" ? <BroadcastForm onSent={() => { toast(t("notif_sent"), "success"); invalidate(); }} /> : null}
      </ScrollView>

      {/* Add lesson modal */}
      <Modal visible={showAdd} animationType="slide" presentationStyle="pageSheet">
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1, backgroundColor: colors.surface }}>
          <AddLessonForm
            onCancel={() => setShowAdd(false)}
            onSaved={() => {
              setShowAdd(false);
              toast(t("lesson_created"), "success");
              invalidate();
            }}
          />
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

function BroadcastForm({ onSent }: { onSent: () => void }) {
  const { t, isRTL } = useI18n();
  const styles = useStyles();
  const [titleEn, setTitleEn] = useState("");
  const [titleAr, setTitleAr] = useState("");
  const [bodyEn, setBodyEn] = useState("");
  const [bodyAr, setBodyAr] = useState("");
  const [saving, setSaving] = useState(false);

  const send = async () => {
    if (!titleEn.trim() || !titleAr.trim()) return;
    setSaving(true);
    try {
      await api("/admin/notifications", { method: "POST", body: { title_en: titleEn, title_ar: titleAr, body_en: bodyEn, body_ar: bodyAr } });
      setTitleEn("");
      setTitleAr("");
      setBodyEn("");
      setBodyAr("");
      onSent();
    } catch {
      // surfaced via parent toast on next action; keep simple
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={{ gap: spacing.md }} testID="admin-broadcast-form">
      <Text style={[styles.sectionLabel, txtAlign(isRTL)]}>{t("tab_broadcast")}</Text>
      <Text style={[styles.hint, txtAlign(isRTL)]}>{t("broadcast_hint")}</Text>
      <Field label={t("f_title_en")} testID="broadcast-title-en" value={titleEn} onChangeText={setTitleEn} />
      <Field label={t("f_title_ar")} testID="broadcast-title-ar" value={titleAr} onChangeText={setTitleAr} />
      <Field label={t("f_desc_en")} testID="broadcast-body-en" value={bodyEn} onChangeText={setBodyEn} multiline />
      <Field label={t("f_desc_ar")} testID="broadcast-body-ar" value={bodyAr} onChangeText={setBodyAr} multiline />
      <PrimaryButton label={t("send_notif")} icon="send" onPress={send} loading={saving} testID="broadcast-send-button" />
    </View>
  );
}

function AddLessonForm({ onCancel, onSaved }: { onCancel: () => void; onSaved: () => void }) {
  const { t, isRTL } = useI18n();
  const { colors } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    type: "book",
    level: "school",
    subject: "",
    title_en: "",
    title_ar: "",
    description_en: "",
    description_ar: "",
    video_url: "",
    body_en: "",
    body_ar: "",
  });
  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  const save = async () => {
    if (!form.title_en.trim() || !form.subject.trim()) {
      setError(t("error_generic"));
      return;
    }
    setSaving(true);
    setError("");
    try {
      await api("/admin/lessons", { method: "POST", body: form });
      onSaved();
    } catch (e: any) {
      setError(e?.message ?? t("error_generic"));
    } finally {
      setSaving(false);
    }
  };

  const hint = form.type === "presentation" ? t("hint_slides") : t("hint_book");

  return (
    <KeyboardAwareScrollView
      contentContainerStyle={{ paddingTop: insets.top + spacing.md, paddingHorizontal: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.md }}
      bottomOffset={24}
      testID="admin-add-lesson-form"
    >
      <Text style={[styles.title, txtAlign(isRTL)]}>{t("add_lesson")}</Text>

      <View style={{ gap: spacing.sm }}>
        <Text style={[styles.sectionLabel, txtAlign(isRTL)]}>{t("f_type")}</Text>
        <View style={[row(isRTL), { gap: spacing.sm }]}>
          {["book", "video", "presentation"].map((ty) => (
            <Chip key={ty} label={t(ty === "book" ? "books" : ty === "video" ? "videos" : "presentations")} selected={form.type === ty} testID={`admin-form-type-${ty}`} onPress={() => set("type")(ty)} />
          ))}
        </View>
        <Text style={[styles.sectionLabel, txtAlign(isRTL)]}>{t("f_level")}</Text>
        <View style={[row(isRTL), { gap: spacing.sm }]}>
          {["school", "university"].map((lv) => (
            <Chip key={lv} label={t(lv)} selected={form.level === lv} testID={`admin-form-level-${lv}`} onPress={() => set("level")(lv)} />
          ))}
        </View>
      </View>

      <Field label={t("f_subject")} testID="admin-form-subject" value={form.subject} onChangeText={set("subject")} placeholder="Math" />
      <Field label={t("f_title_en")} testID="admin-form-title-en" value={form.title_en} onChangeText={set("title_en")} />
      <Field label={t("f_title_ar")} testID="admin-form-title-ar" value={form.title_ar} onChangeText={set("title_ar")} />
      <Field label={t("f_desc_en")} testID="admin-form-desc-en" value={form.description_en} onChangeText={set("description_en")} multiline />
      <Field label={t("f_desc_ar")} testID="admin-form-desc-ar" value={form.description_ar} onChangeText={set("description_ar")} multiline />
      {form.type === "video" ? <Field label={t("f_video_url")} testID="admin-form-video-url" value={form.video_url} onChangeText={set("video_url")} placeholder="https://…mp4" autoCapitalize="none" /> : null}
      {form.type !== "video" ? (
        <>
          <Field label={t("f_body_en")} testID="admin-form-body-en" value={form.body_en} onChangeText={set("body_en")} multiline />
          <Text style={[styles.hint, txtAlign(isRTL)]}>{hint}</Text>
          <Field label={t("f_body_ar")} testID="admin-form-body-ar" value={form.body_ar} onChangeText={set("body_ar")} multiline />
        </>
      ) : null}

      {error ? <Text style={{ color: colors.error, fontSize: 13 }} testID="admin-form-error">{error}</Text> : null}

      <View style={[row(isRTL), { gap: spacing.sm }]}>
        <PrimaryButton label={t("cancel")} variant="outline" onPress={onCancel} testID="admin-form-cancel" style={{ flex: 1 }} />
        <PrimaryButton label={t("save")} onPress={save} loading={saving} testID="admin-form-save" style={{ flex: 1 }} />
      </View>
    </KeyboardAwareScrollView>
  );
}

const useStyles = makeStyles((colors) => ({
  root: { flex: 1 },
  header: { paddingHorizontal: spacing.lg, paddingBottom: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.divider },
  title: { fontSize: 24, fontWeight: "800", color: colors.onSurface },
  statsGrid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  statCard: {
    flexGrow: 1,
    flexBasis: "30%",
    minWidth: 140,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.divider,
    padding: spacing.md,
    gap: 4,
  },
  statValue: { fontSize: 22, fontWeight: "800", color: colors.onSurface },
  statLabel: { fontSize: 11, fontWeight: "600", color: colors.muted },
  userCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.divider,
    padding: spacing.md,
  },
  userName: { fontSize: 14, fontWeight: "800", color: colors.onSurface },
  userEmail: { fontSize: 12, color: colors.muted },
  userMeta: { fontSize: 11, color: colors.onSurfaceTertiary, marginTop: 2 },
  sectionLabel: { fontSize: 14, fontWeight: "700", color: colors.onSurfaceSecondary },
  hint: { fontSize: 12, color: colors.muted, lineHeight: 17 },
} as const));
