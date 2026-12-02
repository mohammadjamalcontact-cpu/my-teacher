// Notifications feed: lessons, quizzes, tutor news; marks everything read.
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { EmptyState, ErrorState, SkeletonCard } from "@/src/components/ui";
import { row, txtAlign, useI18n } from "@/src/i18n";
import { makeStyles, radius, spacing, useTheme } from "@/src/theme";

type Notification = {
  notif_id: string;
  type: string;
  title_en: string;
  title_ar: string;
  body_en: string;
  body_ar: string;
  read: boolean;
  created_at: string;
};

function timeAgo(iso: string, t: (k: string) => string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "…";
  if (mins < 60) return `${mins}${t("tm_min")}`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}${t("tm_hour")}`;
  return `${Math.floor(hours / 24)}${t("tm_day")}`;
}

export default function NotificationsScreen() {
  const { t, lang, isRTL } = useI18n();
  const { colors } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();

  const notifs = useQuery<{ notifications: Notification[] }>({
    queryKey: ["notifications", "list"],
    queryFn: () => api("/notifications"),
  });

  const markRead = useMutation({
    mutationFn: () => api("/notifications/read", { method: "POST", body: { notif_ids: [] } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });

  useEffect(() => {
    if (notifs.data?.notifications.some((n) => !n.read)) markRead.mutate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notifs.data]);

  const icon = (type: string) =>
    type === "lesson" ? "book" : type === "quiz" ? "checkbox" : type === "tutor" ? "sparkles" : "notifications";

  return (
    <View style={[styles.root, { backgroundColor: colors.surface }]} testID="notifications-screen">
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <Text style={[styles.title, txtAlign(isRTL)]}>{t("notifications_title")}</Text>
      </View>

      {notifs.isLoading ? (
        <View style={{ padding: spacing.lg, gap: spacing.md }}>
          <SkeletonCard height={72} />
          <SkeletonCard height={72} />
        </View>
      ) : notifs.isError ? (
        <ErrorState message={t("error_generic")} onRetry={() => notifs.refetch()} testID="notifications-error" />
      ) : (notifs.data?.notifications.length ?? 0) === 0 ? (
        <EmptyState icon="notifications-off" title={t("notif_empty_title")} message={t("notif_empty_body")} testID="notifications-empty" />
      ) : (
        <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: insets.bottom + spacing.xl, gap: spacing.sm }}>
          {notifs.data?.notifications.map((n) => {
            const title = lang === "ar" && n.title_ar ? n.title_ar : n.title_en;
            const body = lang === "ar" && n.body_ar ? n.body_ar : n.body_en;
            return (
              <View key={n.notif_id} style={[styles.row, !n.read && styles.rowUnread]} testID={`notification-${n.notif_id}`}>
                <View style={[styles.iconBox, !n.read && { backgroundColor: colors.brandTertiary }]}>
                  <Ionicons name={icon(n.type) as any} size={18} color={n.read ? colors.muted : colors.brandPrimary} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[styles.rowTitle, txtAlign(isRTL)]}>{title}</Text>
                  {body ? <Text style={[styles.rowBody, txtAlign(isRTL)]}>{body}</Text> : null}
                  <Text style={styles.rowTime}>{timeAgo(n.created_at, t)}</Text>
                </View>
                {!n.read ? <View style={styles.unreadDot} testID={`notification-unread-${n.notif_id}`} /> : null}
              </View>
            );
          })}
        </ScrollView>
      )}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  root: { flex: 1 },
  header: { paddingHorizontal: spacing.lg, paddingBottom: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.divider },
  title: { fontSize: 24, fontWeight: "800", color: colors.onSurface },
  row: {
    flexDirection: "row",
    gap: spacing.md,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.divider,
    padding: spacing.md,
    alignItems: "flex-start",
  },
  rowUnread: { borderColor: colors.brandPrimary, backgroundColor: colors.brandTertiary },
  iconBox: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.surfaceTertiary, alignItems: "center", justifyContent: "center" },
  rowTitle: { fontSize: 14, fontWeight: "700", color: colors.onSurface },
  rowBody: { fontSize: 13, color: colors.onSurfaceSecondary, lineHeight: 18 },
  rowTime: { fontSize: 11, color: colors.muted, marginTop: 2 },
  unreadDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.brandPrimary, marginTop: 4 },
} as const));
