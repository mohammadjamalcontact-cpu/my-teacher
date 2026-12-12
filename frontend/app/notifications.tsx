// Notifications Center: grouped Today / Earlier list from the real backend
// feed. Tabs (All / Unread / Study) filter the list; Mark read saves on the
// server and clears the unread dots. A tap on a row marks it read.
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { useRouter } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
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

type Filter = "all" | "unread" | "study";

function timeLabel(iso: string, t: (k: string) => string, langKey: string): string {
  const date = new Date(iso);
  const diff = Date.now() - date.getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return t("just_now");
  if (mins < 60) return `${mins}${t("tm_min")}`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}${t("tm_hour")}`;
  const locale = langKey === "ar" ? "ar" : "en";
  return date.toLocaleDateString(locale, { day: "numeric", month: "short" });
}

const STUDY_TYPES = new Set(["lesson", "quiz", "tutor"]);

export default function NotificationsScreen() {
  const { t, lang, isRTL } = useI18n();
  const { colors } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [filter, setFilter] = useState<Filter>("all");
  const [localRead, setLocalRead] = useState<Record<string, boolean>>({});

  const notifs = useQuery<{ notifications: Notification[] }>({
    queryKey: ["notifications", "list"],
    queryFn: () => api("/notifications"),
  });

  const markRead = useMutation({
    mutationFn: (ids: string[]) =>
      api("/notifications/read", { method: "POST", body: { notif_ids: ids } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["notifications"] }),
  });

  const all = useMemo(() => {
    const list = notifs.data?.notifications ?? [];
    return list.map((n) => ({ ...n, read: n.read || !!localRead[n.notif_id] }));
  }, [notifs.data, localRead]);

  const unreadCount = all.filter((n) => !n.read).length;

  const shown = all.filter((n) => {
    if (filter === "unread") return !n.read;
    if (filter === "study") return STUDY_TYPES.has(n.type);
    return true;
  });

  const isToday = (iso: string) => new Date(iso).toDateString() === new Date().toDateString();
  const todayGroup = shown.filter((n) => isToday(n.created_at));
  const earlierGroup = shown.filter((n) => !isToday(n.created_at));

  const tapRead = (n: Notification) => {
    if (n.read) return;
    setLocalRead((prev) => ({ ...prev, [n.notif_id]: true }));
    markRead.mutate([n.notif_id]);
  };

  const markAll = () => {
    const ids = all.filter((n) => !n.read).map((n) => n.notif_id);
    if (!ids.length) return;
    setLocalRead((prev) => ({ ...prev, ...Object.fromEntries(ids.map((id) => [id, true])) }));
    markRead.mutate(ids);
  };

  const iconFor = (type: string) =>
    type === "lesson"
      ? "book"
      : type === "quiz"
        ? "checkbox"
        : type === "tutor"
          ? "sparkles"
          : type === "streak"
            ? "flame"
            : "notifications";

  const renderCard = (n: Notification) => {
    const title = lang === "ar" && n.title_ar ? n.title_ar : n.title_en;
    const body = lang === "ar" && n.body_ar ? n.body_ar : n.body_en;
    const study = STUDY_TYPES.has(n.type);
    return (
      <Pressable
        key={n.notif_id}
        testID={`notification-${n.notif_id}`}
        onPress={() => tapRead(n)}
        style={({ pressed }) => [styles.card, pressed && { opacity: 0.9 }]}
        accessibilityRole="button"
      >
        <View
          style={[
            styles.iconCircle,
            study
              ? { backgroundColor: colors.brandTertiary }
              : { backgroundColor: colors.surfaceSecondary },
          ]}
        >
          <Ionicons
            name={iconFor(n.type) as any}
            size={18}
            color={study ? colors.onBrandTertiary : colors.onSurface}
          />
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <View style={[row(isRTL), { alignItems: "center", gap: spacing.sm }]}>
            <Text style={[styles.cardTitle, txtAlign(isRTL)]} numberOfLines={2}>
              {title}
            </Text>
            {!n.read ? (
              <View style={styles.unreadDot} testID={`notification-unread-${n.notif_id}`} />
            ) : null}
          </View>
          {body ? (
            <Text style={[styles.cardBody, txtAlign(isRTL)]} numberOfLines={3}>
              {body}
            </Text>
          ) : null}
          <Text style={[styles.cardTime, txtAlign(isRTL)]}>{timeLabel(n.created_at, t, lang)}</Text>
        </View>
      </Pressable>
    );
  };

  const tabs: { key: Filter; label: string; testID: string }[] = [
    { key: "all", label: t("all_count"), testID: "notifications-tab-all" },
    { key: "unread", label: `${t("unread_label")} (${unreadCount})`, testID: "notifications-tab-unread" },
    { key: "study", label: t("study_label"), testID: "notifications-tab-study" },
  ];

  return (
    <View style={[styles.root, { backgroundColor: colors.surface }]} testID="notifications-screen">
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
              testID="notifications-back"
              onPress={() => router.back()}
              style={({ pressed }) => [styles.roundButton, pressed && { opacity: 0.85 }]}
              accessibilityRole="button"
              accessibilityLabel={t("back_to_home")}
            >
              <Ionicons name={isRTL ? "arrow-forward" : "arrow-back"} size={19} color={colors.onSurface} />
            </Pressable>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.eyebrow, txtAlign(isRTL)]}>{t("inbox_eyebrow").toUpperCase()}</Text>
              <Text style={[styles.title, txtAlign(isRTL)]}>{t("notifications_title")}</Text>
            </View>
          </View>

          <Pressable
            testID="notifications-mark-all"
            onPress={markAll}
            style={({ pressed }) => [styles.markButton, pressed && { opacity: 0.85 }]}
            accessibilityRole="button"
          >
            <Text style={styles.markButtonText}>{t("mark_read")}</Text>
          </Pressable>
        </View>

        {/* Filter tabs */}
        <View style={[styles.tabsBar, row(isRTL)]}>
          {tabs.map((tab) => {
            const on = filter === tab.key;
            return (
              <Pressable
                key={tab.key}
                testID={tab.testID}
                onPress={() => setFilter(tab.key)}
                style={[styles.tab, on ? styles.tabOn : styles.tabOff]}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
              >
                <Text style={[styles.tabText, on ? styles.tabTextOn : styles.tabTextOff]}>{tab.label}</Text>
              </Pressable>
            );
          })}
        </View>

        {notifs.isLoading ? (
          <View style={{ gap: spacing.sm }}>
            <SkeletonCard height={84} />
            <SkeletonCard height={84} />
          </View>
        ) : notifs.isError ? (
          <ErrorState message={t("error_generic")} onRetry={() => notifs.refetch()} testID="notifications-error" />
        ) : all.length === 0 ? (
          <EmptyState
            icon="notifications-off"
            title={t("notif_empty_title")}
            message={t("notif_empty_body")}
            testID="notifications-empty"
          />
        ) : shown.length === 0 ? (
          <EmptyState
            icon="notifications-off"
            title={t("notif_empty_title")}
            message={t("notif_empty_body")}
            testID="notifications-empty-filter"
          />
        ) : (
          <>
            {todayGroup.length ? (
              <View style={{ gap: spacing.xs }}>
                <Text style={[styles.groupLabel, txtAlign(isRTL)]}>{t("today_label").toUpperCase()}</Text>
                <View style={{ gap: spacing.sm }}>{todayGroup.map(renderCard)}</View>
              </View>
            ) : null}

            {earlierGroup.length ? (
              <View style={{ gap: spacing.xs }}>
                <Text style={[styles.groupLabel, txtAlign(isRTL)]}>{t("earlier_label").toUpperCase()}</Text>
                <View style={{ gap: spacing.sm }}>{earlierGroup.map(renderCard)}</View>
              </View>
            ) : null}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  root: { flex: 1 },

  header: { alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  headerLeft: { alignItems: "center", gap: spacing.md, flex: 1, minWidth: 0 },
  roundButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.card,
    alignItems: "center",
    justifyContent: "center",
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
  markButton: {
    backgroundColor: colors.card,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
    shadowColor: colors.shadow,
    shadowOpacity: 0.06,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  markButtonText: { fontSize: 11, fontWeight: "700", color: colors.brandPrimary },

  tabsBar: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.pill,
    padding: spacing.xs,
    gap: spacing.xs,
  },
  tab: { flex: 1, paddingVertical: spacing.sm, borderRadius: radius.pill, alignItems: "center" },
  tabOn: {
    backgroundColor: colors.card,
    shadowColor: colors.shadow,
    shadowOpacity: 0.08,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  tabOff: { backgroundColor: "transparent" },
  tabText: { fontSize: 11, fontWeight: "700" },
  tabTextOn: { color: colors.onSurface },
  tabTextOff: { color: colors.muted },

  groupLabel: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.8,
    textTransform: "uppercase",
    color: colors.muted,
  },

  card: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: colors.card,
    borderRadius: radius.xxl,
    padding: spacing.md,
    gap: spacing.md,
    shadowColor: colors.shadow,
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  cardTitle: { flex: 1, fontSize: 13, fontWeight: "700", color: colors.onSurface, lineHeight: 18 },
  unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.brandPrimary, flexShrink: 0 },
  cardBody: { fontSize: 12, color: colors.muted, lineHeight: 18 },
  cardTime: { fontSize: 11, color: colors.muted, marginTop: 1 },
} as const));
