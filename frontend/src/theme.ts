// Design tokens for this app. Light theme (Tactile / Playful Light personality).
//
// Keys match the "color" block of /app/design_guidelines.json. Components build
// their sheets with makeStyles() and read useTheme().colors for color props.
//
// How the names work: a plain key is a background, and its `on` partner is the
// text or icon color that sits on top of it. Always use them as a pair.
//   <View style={{ backgroundColor: colors.brandPrimary }}>
//     <Text style={{ color: colors.onBrandPrimary }}>Continue</Text>
//   </View>

import { useMemo } from "react";
import { Appearance, StyleSheet, useColorScheme } from "react-native";

export type ColorScheme = "light" | "dark";

const light = {
  // Surfaces: warm cream canvas down to small fills.
  surface: "#FFFDF9",
  onSurface: "#1F1C18",
  surfaceSecondary: "#F5EFEB",
  onSurfaceSecondary: "#3A3530",
  surfaceTertiary: "#EAE3DD",
  onSurfaceTertiary: "#524A43",
  surfaceInverse: "#26221D",
  onSurfaceInverse: "#FFFDF9",
  muted: "#7A7067",

  // Brand: terracotta identity + botanical accent.
  brand: "#E06A3B",
  onBrand: "#FFFDF9",
  brandPrimary: "#E06A3B",
  onBrandPrimary: "#FFFDF9",
  brandSecondary: "#3A8678",
  onBrandSecondary: "#FFFDF9",
  brandTertiary: "#FCEEE7",
  onBrandTertiary: "#E06A3B",

  // Status: semantic only.
  success: "#3A8678",
  onSuccess: "#FFFDF9",
  warning: "#E89B27",
  onWarning: "#FFFDF9",
  error: "#D9534F",
  onError: "#FFFDF9",
  info: "#2B7A78",
  onInfo: "#FFFDF9",

  // Lines
  border: "#E5DDD4",
  borderStrong: "#C2B5A8",
  divider: "#EFEAE3",
};

export type ThemeColors = typeof light;

export const defaultScheme = "light" satisfies ColorScheme;

export const themes: { light: ThemeColors; dark?: ThemeColors } = { light };

// In-app theme toggle, only after `dark` exists in `themes`.
export function setColorScheme(scheme: ColorScheme | null) {
  Appearance.setColorScheme?.(scheme ?? "unspecified");
}

setColorScheme?.(themes.dark ? null : defaultScheme);

export function useTheme(): { scheme: ColorScheme; colors: ThemeColors } {
  const system = useColorScheme();
  const scheme: ColorScheme = (system === "light" || system === "dark") && themes[system] ? system : defaultScheme;
  return { scheme, colors: themes[scheme] ?? themes.light };
}

// Themed StyleSheet: returns a hook that builds the sheet from the active
// scheme's colors and memoizes it until the scheme changes.
export function makeStyles<T extends object>(
  factory: (colors: ThemeColors) => T,
): () => T {
  return function useStyles(): T {
    const { colors } = useTheme();
    return useMemo(() => factory(colors) as T, [colors]);
  };
}

// 8pt-friendly spacing + radius tokens from design_guidelines.json, so sheets
// never hardcode magic numbers.
export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 } as const;
export const radius = { sm: 8, md: 14, lg: 22, pill: 999 } as const;
