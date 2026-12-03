import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { useAuth } from "@/src/auth";
import { AddLessonForm, type LessonFormValues } from "@/src/components/AddLessonForm";
import { EmptyState, PrimaryButton, SkeletonCard } from "@/src/components/ui";
import { row, txtAlign, useI18n } from "@/src/i18n";
import { useToast } from "@/src/toast";
import { makeStyles, spacing, useTheme } from "@/src/theme";

type LessonPage = { title_en: string; title_ar: string; body_en: string; body_ar: string };
type TeacherLesson = {
  lesson_id: string;
  owner_id?: string | null;
  published: boolean;
  type: string;
  level: string;
  subject: string;
  title_en: string;
  title_ar: string;
  description_en: string;
  description_ar: string;
  video_url?: string | null;
  book_pages?: LessonPage[];
  slides?: LessonPage[];
};

function toFormValues(lesson: TeacherLesson): LessonFormValues {
  const content = lesson.type === "presentation" ? lesson.slides ?? [] : lesson.book_pages ?? [];
  const body = (language: "en" | "ar") =>
    content
      .map((page) => {
        const title = page[`title_${language}`];
        const text = page[`body_${language}`];
        return lesson.type === "presentation" ? [title, text].filter(Boolean).join("\n") : text || title;
      })
      .join(lesson.type === "presentation" ? "\n---\n" : "\n\n");

  return {
    type: lesson.type,
    level: lesson.level,
    subject: lesson.subject,
    title_en: lesson.title_en,
    title_ar: lesson.title_ar,
    description_en: lesson.description_en,
    description_ar: lesson.description_ar,
    video_url: lesson.video_url ?? "",
    body_en: body("en"),
    body_ar: body("ar"),
  };
}

export default function TeacherScreen() {
  const { t, isRTL, lang } = useI18n();
  const { user } = useAuth();
  const { colors } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<TeacherLesson | null>(null);

  const lessons = useQuery<{ lessons: TeacherLesson[] }>({
    queryKey: ["teacher", "lessons"],
    queryFn: () => api("/teacher/lessons"),
    enabled: user?.role === "teacher" || user?.role === "admin",
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["teacher", "lessons"] });
    queryClient.invalidateQueries({ queryKey: ["lessons"] });
  };

  const removeLesson = useMutation({
    mutationFn: (lessonId: string) => api(`/teacher/lessons/${lessonId}`, { method: "DELETE" }),
    onSuccess: () => {
      toast(t("deleted"), "success");
      invalidate();
    },
    onError: () => toast(t("error_generic"), "error"),
  });

  const openNewLesson = () => {
    setEditing(null);
    setShowForm(true);
  };

  if (user?.role !== "teacher" && user?.role !== "admin") {
    return (
      <View style={[styles.root, { backgroundColor: colors.surface, paddingTop: insets.top + spacing.xxxl }]}>
        <EmptyState icon="school" title={t("teacher_area")} message={t("error_generic")} testID="teacher-forbidden" />
      </View>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: colors.surface }]} testID="teacher-screen">
      <View style={{ paddingTop: insets.top + spacing.lg, paddingHorizontal: spacing.lg, gap: spacing.sm }}>
        <Text style={[styles.title, txtAlign(isRTL)]}>{t("teacher_title")}</Text>
        <Text style={[styles.subtitle, txtAlign(isRTL)]}>{t("teacher_subtitle")}</Text>
        <PrimaryButton
          label={t("add_lesson")}
          icon="add"
          onPress={openNewLesson}
          testID="teacher-add-lesson"
          style={{ marginTop: spacing.sm }}
        />
      </View>

      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: insets.bottom + spacing.xl, gap: spacing.md }}>
        {lessons.isLoading ? (
          <SkeletonCard height={88} />
        ) : lessons.isError ? (
          <EmptyState
            icon="cloud-offline"
            title={t("error_generic")}
            message={t("error_connection")}
            actionLabel={t("retry")}
            onAction={() => lessons.refetch()}
            testID="teacher-lessons-error"
          />
        ) : lessons.data?.lessons.length ? (
          lessons.data.lessons.map((lesson) => (
            <View key={lesson.lesson_id} style={[styles.lessonCard, { backgroundColor: colors.surfaceSecondary }]} testID={`teacher-lesson-${lesson.lesson_id}`}>
              <Text style={[styles.lessonTitle, txtAlign(isRTL)]}>
                {lang === "ar" && lesson.title_ar ? lesson.title_ar : lesson.title_en}
              </Text>
              <Text style={[styles.lessonMeta, txtAlign(isRTL)]}>{lesson.type} · {lesson.level} · {lesson.subject}</Text>
              <Text style={[styles.lessonStatus, txtAlign(isRTL)]}>
                {lesson.published ? t("published") : `${t("unpublished")} · ${t("teacher_pending_approval")}`}
              </Text>
              <View style={[row(isRTL), { gap: spacing.sm, marginTop: spacing.sm }]}>
                <PrimaryButton
                  label={t("edit_lesson")}
                  variant="outline"
                  testID={`teacher-edit-${lesson.lesson_id}`}
                  onPress={() => {
                    setEditing(lesson);
                    setShowForm(true);
                  }}
                  style={{ flex: 1 }}
                />
                <PrimaryButton
                  label={t("delete")}
                  variant="danger"
                  testID={`teacher-delete-${lesson.lesson_id}`}
                  onPress={() => removeLesson.mutate(lesson.lesson_id)}
                  loading={removeLesson.isPending}
                  style={{ flex: 1 }}
                />
              </View>
            </View>
          ))
        ) : (
          <EmptyState
            icon="book"
            title={t("teacher_title")}
            message={t("teacher_empty")}
            actionLabel={t("add_lesson")}
            onAction={openNewLesson}
            testID="teacher-lessons-empty"
          />
        )}
      </ScrollView>

      <Modal visible={showForm} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setShowForm(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1, backgroundColor: colors.surface }}>
          <AddLessonForm
            key={editing?.lesson_id ?? "new"}
            title={t(editing ? "edit_lesson" : "add_lesson")}
            testIDPrefix="teacher-form"
            initialValues={editing ? toFormValues(editing) : undefined}
            onCancel={() => setShowForm(false)}
            onSave={async (form) => {
              const path = editing ? `/teacher/lessons/${editing.lesson_id}` : "/teacher/lessons";
              await api(path, { method: editing ? "PATCH" : "POST", body: form });
            }}
            onSaved={() => {
              setShowForm(false);
              setEditing(null);
              toast(t("lesson_saved"), "success");
              invalidate();
            }}
          />
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  root: { flex: 1 },
  title: { fontSize: 24, fontWeight: "800", color: colors.onSurface },
  subtitle: { fontSize: 13, lineHeight: 19, color: colors.muted },
  lessonCard: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.divider,
    padding: spacing.md,
    gap: spacing.xs,
  },
  lessonTitle: { fontSize: 16, fontWeight: "800", color: colors.onSurface },
  lessonMeta: { fontSize: 12, color: colors.onSurfaceTertiary },
  lessonStatus: { fontSize: 12, fontWeight: "600", color: colors.onSurfaceSecondary },
} as const));
