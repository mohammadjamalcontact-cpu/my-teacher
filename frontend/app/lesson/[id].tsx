// Lesson detail: book reader, video player or presentation pager.
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import type { ScrollViewInstance } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Image } from "expo-image";
import { VideoView, useVideoPlayer } from "expo-video";

import { api } from "@/src/api";
import { PrimaryButton, ProgressBar, SkeletonCard } from "@/src/components/ui";
import { row, txtAlign, useI18n } from "@/src/i18n";
import { useToast } from "@/src/toast";
import { makeStyles, radius, spacing, useTheme } from "@/src/theme";

type Page = { title_en: string; title_ar: string; body_en: string; body_ar: string };
type Lesson = {
  lesson_id: string;
  type: string;
  level: string;
  subject: string;
  title_en: string;
  title_ar: string;
  description_en: string;
  description_ar: string;
  thumbnail_url: string;
  video_url?: string | null;
  book_pages: Page[];
  slides: Page[];
  related_quiz_id: string | null;
  completed: boolean;
};

function LessonVideoPlayer({ videoUrl, label }: { videoUrl: string; label: string }) {
  const styles = useStyles();
  const player = useVideoPlayer(videoUrl, (p) => {
    p.loop = false;
  });

  return (
    <View style={styles.videoWrap} testID="lesson-video">
      <VideoView player={player} style={styles.video} contentFit="contain" />
      <PrimaryButton
        label={label}
        icon="play"
        variant="secondary"
        testID="lesson-video-play"
        onPress={() => player.play()}
      />
    </View>
  );
}

export default function LessonScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, lang, isRTL } = useI18n();
  const { colors } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { width } = useWindowDimensions();
  const slideRef = useRef<ScrollViewInstance>(null);

  const [pageIndex, setPageIndex] = useState(0);
  const [slideIndex, setSlideIndex] = useState(0);

  const lesson = useQuery<Lesson>({
    queryKey: ["lesson", id],
    queryFn: () => api(`/lessons/${id}`),
    enabled: !!id,
  });

  const complete = useMutation({
    mutationFn: () => api("/progress/lesson-complete", { method: "POST", body: { lesson_id: id } }),
    onSuccess: (res: any) => {
      queryClient.invalidateQueries({ queryKey: ["progress"] });
      queryClient.invalidateQueries({ queryKey: ["lesson", id] });
      toast(`${t("completed_label")} · +${res.points_earned} ${t("points_earned")}`, "success");
    },
    onError: () => toast(t("error_generic"), "error"),
  });

  const pages: Page[] = useMemo(() => lesson.data?.book_pages ?? [], [lesson.data]);
  const slides: Page[] = useMemo(() => lesson.data?.slides ?? [], [lesson.data]);
  const pick = (p: Page) => (lang === "ar" && (p.title_ar || p.body_ar) ? { title: p.title_ar || p.title_en, body: p.body_ar || p.body_en } : { title: p.title_en, body: p.body_en });

  if (lesson.isLoading) {
    return (
      <View style={[styles.root, { backgroundColor: colors.surface, paddingTop: insets.top + spacing.xl, padding: spacing.lg, gap: spacing.md }]}>
        <SkeletonCard height={160} />
        <SkeletonCard height={220} />
      </View>
    );
  }
  if (lesson.isError || !lesson.data) {
    return (
      <View style={[styles.root, { backgroundColor: colors.surface, paddingTop: insets.top + spacing.xl }]}>
        <Text style={[styles.errorText, txtAlign(isRTL)]}>{t("error_generic")}</Text>
        <PrimaryButton label={t("retry")} variant="outline" onPress={() => lesson.refetch()} style={{ marginHorizontal: spacing.lg }} />
      </View>
    );
  }

  const data = lesson.data;
  const ltitle = lang === "ar" && data.title_ar ? data.title_ar : data.title_en;
  const completed = data.completed || complete.isSuccess;

  return (
    <View style={[styles.root, { backgroundColor: colors.surface }]} testID="lesson-screen">
      {/* Sticky header */}
      <View style={[styles.header, { paddingTop: insets.top + 8, backgroundColor: colors.surface }]}>
        <Pressable testID="lesson-back-button" onPress={() => router.back()} hitSlop={8} style={styles.backButton}>
          <Ionicons name={isRTL ? "chevron-forward" : "chevron-back"} size={24} color={colors.onSurface} />
        </Pressable>
        <Text style={[styles.headerTitle, txtAlign(isRTL)]} numberOfLines={1}>
          {ltitle}
        </Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxxl }}>
        <Image source={{ uri: data.thumbnail_url }} style={styles.hero} contentFit="cover" />
        <View style={{ padding: spacing.lg, gap: spacing.md }}>
          <View style={[row(isRTL), { gap: spacing.sm, alignItems: "center" }]}>
            <View style={styles.typeBadge}>
              <Text style={styles.typeBadgeText}>{t(data.type === "video" ? "videos" : data.type === "presentation" ? "presentations" : "books")}</Text>
            </View>
            <View style={[styles.typeBadge, { backgroundColor: colors.brandTertiary }]}>
              <Text style={[styles.typeBadgeText, { color: colors.onBrandTertiary }]}>{t(data.level)}</Text>
            </View>
            <View style={[styles.typeBadge, { backgroundColor: colors.surfaceTertiary }]}>
              <Text style={[styles.typeBadgeText, { color: colors.onSurfaceTertiary }]}>{data.subject}</Text>
            </View>
          </View>
          <Text style={[styles.title, txtAlign(isRTL)]}>{ltitle}</Text>
          <Text style={[styles.desc, txtAlign(isRTL)]}>{lang === "ar" && data.description_ar ? data.description_ar : data.description_en}</Text>

          {/* Book reader */}
          {data.type === "book" && pages.length > 0 ? (
            <View style={styles.readerCard}>
              <View style={[row(isRTL), { justifyContent: "space-between", alignItems: "center" }]}>
                <Text style={[styles.pageCounter, txtAlign(isRTL)]}>
                  {t("page")} {pageIndex + 1} {t("of")} {pages.length}
                </Text>
                <View style={{ width: 90 }}>
                  <ProgressBar progress={((pageIndex + 1) / pages.length) * 100} height={6} />
                </View>
              </View>
              <Text style={[styles.pageTitle, txtAlign(isRTL)]}>{pick(pages[pageIndex]).title}</Text>
              <Text style={[styles.pageBody, txtAlign(isRTL)]}>{pick(pages[pageIndex]).body}</Text>
              <View style={[row(isRTL), { gap: spacing.sm, marginTop: spacing.md }]}>
                <PrimaryButton
                  label={isRTL ? "›" : "‹"}
                  variant="outline"
                  testID="lesson-prev-page"
                  onPress={() => setPageIndex((i) => Math.max(0, i - 1))}
                  disabled={pageIndex === 0}
                  style={{ minWidth: 56, flex: 0, width: 56 }}
                />
                {pageIndex < pages.length - 1 ? (
                  <PrimaryButton
                    label={`${t("next")} ${isRTL ? "‹" : "›"}`}
                    testID="lesson-next-page"
                    onPress={() => setPageIndex((i) => Math.min(pages.length - 1, i + 1))}
                    style={{ flex: 1 }}
                  />
                ) : (
                  <View style={{ flex: 1 }} />
                )}
              </View>
            </View>
          ) : null}

          {/* Video player */}
          {data.type === "video" && data.video_url ? (
            <LessonVideoPlayer videoUrl={data.video_url} label={t("watch_video")} />
          ) : null}

          {/* Presentation pager */}
          {data.type === "presentation" && slides.length > 0 ? (
            <View style={{ gap: spacing.sm }}>
              <ScrollView
                ref={slideRef}
                horizontal
                pagingEnabled
                showsHorizontalScrollIndicator={false}
                onMomentumScrollEnd={(e) => setSlideIndex(Math.round(e.nativeEvent.contentOffset.x / width))}
              >
                {slides.map((s, i) => {
                  const c = pick(s);
                  return (
                    <View key={i} style={[styles.slideCard, { width: width - spacing.lg * 2 }]}>
                      <Text style={[styles.slideKicker, txtAlign(isRTL)]}>
                        {t("slide")} {i + 1} {t("of")} {slides.length}
                      </Text>
                      <Text style={[styles.slideTitle, txtAlign(isRTL)]}>{c.title}</Text>
                      <Text style={[styles.pageBody, txtAlign(isRTL)]}>{c.body}</Text>
                    </View>
                  );
                })}
              </ScrollView>
              <View style={[styles.dots, row(isRTL)]}>
                {slides.map((_, i) => (
                  <View key={i} style={[styles.dot, i === slideIndex && styles.dotActive]} />
                ))}
              </View>
              <View style={[row(isRTL), { gap: spacing.sm }]}>
                <PrimaryButton
                  label={isRTL ? "›" : "‹"}
                  variant="outline"
                  testID="lesson-prev-slide"
                  onPress={() => {
                    const next = Math.max(0, slideIndex - 1);
                    setSlideIndex(next);
                    slideRef.current?.scrollTo({ x: next * (width - spacing.lg * 2), animated: true });
                  }}
                  disabled={slideIndex === 0}
                  style={{ width: 56, flex: 0 }}
                />
                <PrimaryButton
                  label={`${t("next")} ${isRTL ? "‹" : "›"}`}
                  testID="lesson-next-slide"
                  onPress={() => {
                    const next = Math.min(slides.length - 1, slideIndex + 1);
                    setSlideIndex(next);
                    slideRef.current?.scrollTo({ x: next * (width - spacing.lg * 2), animated: true });
                  }}
                  disabled={slideIndex === slides.length - 1}
                  style={{ flex: 1 }}
                />
              </View>
            </View>
          ) : null}

          {/* Quiz CTA */}
          {data.related_quiz_id ? (
            <PrimaryButton
              label={t("take_quiz")}
              icon="checkbox"
              variant="secondary"
              testID="lesson-take-quiz"
              onPress={() => router.push(`/quiz/${data.related_quiz_id}`)}
            />
          ) : null}
        </View>
      </ScrollView>

      {/* Sticky complete bar */}
      <View style={[styles.completeBar, { backgroundColor: colors.surface, paddingBottom: insets.bottom + spacing.md }]}>
        {completed ? (
          <View style={[styles.completedChip, row(isRTL)]} testID="lesson-completed-badge">
            <Ionicons name="checkmark-circle" size={18} color={colors.onSuccess} />
            <Text style={styles.completedText}>{t("completed_label")}</Text>
          </View>
        ) : (
          <PrimaryButton
            label={t("mark_complete")}
            icon="checkmark"
            testID="lesson-complete-button"
            onPress={() => complete.mutate()}
            loading={complete.isPending}
          />
        )}
      </View>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  root: { flex: 1 },
  header: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.lg, paddingBottom: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.divider },
  backButton: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surfaceTertiary, alignItems: "center", justifyContent: "center" },
  headerTitle: { flex: 1, fontSize: 16, fontWeight: "800", color: colors.onSurface, textAlign: "center" },
  headerSpacer: { width: 40 },
  hero: { width: "100%", height: 150 },
  typeBadge: { backgroundColor: colors.brandSecondary, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 },
  typeBadgeText: { color: colors.onBrandSecondary, fontSize: 11, fontWeight: "700" },
  title: { fontSize: 22, fontWeight: "800", color: colors.onSurface },
  desc: { fontSize: 14, color: colors.muted, lineHeight: 20 },
  readerCard: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.divider,
    padding: spacing.md,
    gap: spacing.sm,
  },
  pageCounter: { fontSize: 12, color: colors.muted, fontWeight: "700" },
  pageTitle: { fontSize: 17, fontWeight: "800", color: colors.onSurface },
  pageBody: { fontSize: 15, lineHeight: 24, color: colors.onSurfaceSecondary },
  videoWrap: { gap: spacing.sm },
  video: { width: "100%", height: 200, borderRadius: radius.md, backgroundColor: colors.surfaceInverse },
  slideCard: {
    backgroundColor: colors.brandTertiary,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.md,
    minHeight: 240,
    justifyContent: "center",
  },
  slideKicker: { fontSize: 12, fontWeight: "700", color: colors.brandPrimary, textTransform: "uppercase" },
  slideTitle: { fontSize: 20, fontWeight: "800", color: colors.onSurface },
  dots: { justifyContent: "center", gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.surfaceTertiary },
  dotActive: { backgroundColor: colors.brandPrimary, width: 20 },
  completeBar: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: spacing.lg, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.divider },
  completedChip: { height: 50, borderRadius: radius.md, backgroundColor: colors.success, alignItems: "center", justifyContent: "center", gap: spacing.sm },
  completedText: { color: colors.onSuccess, fontWeight: "700", fontSize: 15 },
  errorText: { color: colors.error, fontSize: 15, textAlign: "center", padding: spacing.lg, marginBottom: spacing.md },
} as const));
