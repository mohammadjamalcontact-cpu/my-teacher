import { Platform } from "react-native";

// iOS 26+ renders the liquid-glass NativeTabs; everyone else gets the classic
// JS tab bar. Shared by the tabs layout and every tab screen (bottom insets).
export const usesNativeTabs =
  Platform.OS === "ios" && parseInt(String(Platform.Version), 10) >= 26;
