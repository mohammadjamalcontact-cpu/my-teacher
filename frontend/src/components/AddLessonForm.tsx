import { useState } from "react";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Chip, Field, PrimaryButton } from "@/src/components/ui";
import { row, txtAlign, useI18n } from "@/src/i18n";
import { makeStyles, spacing, useTheme } from "@/src/theme";

export type LessonFormValues = {
  type: string;
  level: string;
  subject: string;
  title_en: string;
  title_ar: string;
  description_en: string;
  description_ar: string;
  video_url: string;
  body_en: string;
  body_ar: string;
};

type Props = {
  title: string;
  testIDPrefix: string;
  formTestID?: string;
  initialValues?: Partial<LessonFormValues>;
  onCancel: () => void;
  onSave: (form: LessonFormValues) => Promise<void>;
  onSaved: () => void;
};

const EMPTY_FORM: LessonFormValues = {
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
};

export function AddLessonForm({ title, testIDPrefix, formTestID, initialValues, onCancel, onSave, onSaved }: Props) {
  const { t, isRTL } = useI18n();
  const { colors } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState<LessonFormValues>({ ...EMPTY_FORM, ...initialValues });
  const set = (key: keyof LessonFormValues) => (value: string) => setForm((current) => ({ ...current, [key]: value }));

  const save = async () => {
    if (!form.title_en.trim() || !form.subject.trim()) {
      setError(t("error_generic"));
      return;
    }
    setSaving(true);
    setError("");
    try {
      await onSave(form);
      setForm({ ...EMPTY_FORM });
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : t("error_generic"));
    } finally {
      setSaving(false);
    }
  };

  const hint = form.type === "presentation" ? t("hint_slides") : t("hint_book");
  const testID = (name: string) => `${testIDPrefix}-${name}`;

  return (
    <KeyboardAwareScrollView
      contentContainerStyle={{ paddingTop: insets.top + spacing.md, paddingHorizontal: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.md }}
      bottomOffset={24}
      testID={formTestID ?? `${testIDPrefix}-form`}
    >
      <Text style={[styles.title, txtAlign(isRTL)]}>{title}</Text>

      <View style={{ gap: spacing.sm }}>
        <Text style={[styles.sectionLabel, txtAlign(isRTL)]}>{t("f_type")}</Text>
        <View style={[row(isRTL), { gap: spacing.sm }]}>
          {["book", "video", "presentation"].map((type) => (
            <Chip
              key={type}
              label={t(type === "book" ? "books" : type === "video" ? "videos" : "presentations")}
              selected={form.type === type}
              testID={testID(`type-${type}`)}
              onPress={() => set("type")(type)}
            />
          ))}
        </View>
        <Text style={[styles.sectionLabel, txtAlign(isRTL)]}>{t("f_level")}</Text>
        <View style={[row(isRTL), { gap: spacing.sm }]}>
          {["school", "university"].map((level) => (
            <Chip
              key={level}
              label={t(level)}
              selected={form.level === level}
              testID={testID(`level-${level}`)}
              onPress={() => set("level")(level)}
            />
          ))}
        </View>
      </View>

      <Field label={t("f_subject")} testID={testID("subject")} value={form.subject} onChangeText={set("subject")} placeholder="Math" />
      <Field label={t("f_title_en")} testID={testID("title-en")} value={form.title_en} onChangeText={set("title_en")} />
      <Field label={t("f_title_ar")} testID={testID("title-ar")} value={form.title_ar} onChangeText={set("title_ar")} />
      <Field label={t("f_desc_en")} testID={testID("desc-en")} value={form.description_en} onChangeText={set("description_en")} multiline />
      <Field label={t("f_desc_ar")} testID={testID("desc-ar")} value={form.description_ar} onChangeText={set("description_ar")} multiline />
      {form.type === "video" ? (
        <Field
          label={t("f_video_url")}
          testID={testID("video-url")}
          value={form.video_url}
          onChangeText={set("video_url")}
          placeholder="https://…mp4"
          autoCapitalize="none"
        />
      ) : (
        <>
          <Field label={t("f_body_en")} testID={testID("body-en")} value={form.body_en} onChangeText={set("body_en")} multiline />
          <Text style={[styles.hint, txtAlign(isRTL)]}>{hint}</Text>
          <Field label={t("f_body_ar")} testID={testID("body-ar")} value={form.body_ar} onChangeText={set("body_ar")} multiline />
        </>
      )}

      {error ? <Text style={[styles.error, txtAlign(isRTL)]} testID={testID("error")}>{error}</Text> : null}

      <View style={[row(isRTL), { gap: spacing.sm }]}>
        <PrimaryButton label={t("cancel")} variant="outline" onPress={onCancel} testID={testID("cancel")} style={{ flex: 1 }} />
        <PrimaryButton label={t("save")} onPress={save} loading={saving} testID={testID("save")} style={{ flex: 1 }} />
      </View>
    </KeyboardAwareScrollView>
  );
}

const useStyles = makeStyles((colors) => ({
  title: { fontSize: 24, fontWeight: "800", color: colors.onSurface },
  sectionLabel: { fontSize: 14, fontWeight: "700", color: colors.onSurfaceSecondary },
  hint: { fontSize: 12, color: colors.muted, lineHeight: 17 },
  error: { color: colors.error, fontSize: 13 },
} as const));
