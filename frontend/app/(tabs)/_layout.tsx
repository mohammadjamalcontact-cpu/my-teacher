import { NativeTabs } from "expo-router/unstable-native-tabs";
import { Tabs } from "expo-router";
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { Platform } from "react-native";

import { usesNativeTabs } from "@/src/navigation";
import { useI18n } from "@/src/i18n";
import { useTheme } from "@/src/theme";

function IconFor({ route, color, size }: { route: string; color: string; size: number }) {
  const name =
    route === "index" ? "home" : route === "library" ? "book" : route === "tutor" ? "chatbubbles" : "person";
  return <Ionicons name={name as any} size={size} color={color} />;
}

export default function TabsLayout() {
  const { colors } = useTheme();
  const { t } = useI18n();

  if (usesNativeTabs) {
    return (
      <NativeTabs>
        <NativeTabs.Trigger name="index">
          <NativeTabs.Trigger.Icon sf="house.fill" />
          <NativeTabs.Trigger.Label>{t("tab_home")}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="library">
          <NativeTabs.Trigger.Icon sf="book.fill" />
          <NativeTabs.Trigger.Label>{t("tab_library")}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="tutor">
          <NativeTabs.Trigger.Icon sf="sparkles" />
          <NativeTabs.Trigger.Label>{t("tab_tutor")}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="profile">
          <NativeTabs.Trigger.Icon sf="person.fill" />
          <NativeTabs.Trigger.Label>{t("tab_profile")}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
      </NativeTabs>
    );
  }

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.brandPrimary,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: {
          ...(Platform.OS === "web" ? { height: 64 } : {}),
          backgroundColor: colors.surface,
          borderTopColor: colors.divider,
        },
        tabBarItemStyle: { alignSelf: "center" },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t("tab_home"),
          tabBarIcon: ({ color, size }) => <IconFor route="index" color={color as string} size={size} />,
        }}
      />
      <Tabs.Screen
        name="library"
        options={{
          title: t("tab_library"),
          tabBarIcon: ({ color, size }) => <IconFor route="library" color={color as string} size={size} />,
        }}
      />
      <Tabs.Screen
        name="tutor"
        options={{
          title: t("tab_tutor"),
          tabBarIcon: ({ color, size }) => <IconFor route="tutor" color={color as string} size={size} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: t("tab_profile"),
          tabBarIcon: ({ color, size }) => <IconFor route="profile" color={color as string} size={size} />,
        }}
      />
    </Tabs>
  );
}
