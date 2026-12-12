// Design tokens for this app. Two themes: light (warm sand) and dark (charcoal
// night). The active one follows the system colour scheme.
//
// Keys match the "color" block of /app/design_guidelines.json. Components build
// their sheets with makeStyles() and read useTheme().colors for color props.
//
// How the names work: a plain key is a background, and its `on` partner is the
// text or icon color that sits on top of it. Always use them as a pair.
//   <View style={{ backgroundColor: colors.card }}>
//     <Text style={{ color: colors.onSurface }}>Continue</Text>
//   </View>
//
// `card` is the raised sheet that holds content. `surfaceSecondary` and
// `surfaceTertiary` are quieter fills for chips and inner blocks.
// `focalButton` is the strong ink button: dark in light mode, light grey in dark
// mode, so it reads as "the main action" in both.
//
// Rules of thumb kept by both palettes: body text is at least 4.5:1 against its
// own surface, and `muted` is still readable on surface, card and
// surfaceSecondary. When you add a token, add it to BOTH palettes.

import { useEffect, useMemo, useState } from "react";
import { Appearance, useColorScheme } from "react-native";

export type ColorScheme = "light" | "dark";

const light = {
  // Surfaces: warm sand canvas, white cards, quiet container fills.
  surface: "#FBF9F4",
  onSurface: "#1B1C19",
  surfaceSecondary: "#F5F3EE",
  onSurfaceSecondary: "#494740",
  surfaceTertiary: "#EAE8E3",
  onSurfaceTertiary: "#494740",
  surfaceInverse: "#30312E",
  onSurfaceInverse: "#F2F1EC",
  card: "#FFFFFF",
  muted: "#494740",
  shadow: "#1B1C19",

  // Brand: ember orange identity.
  brand: "#A23F00",
  onBrand: "#FFFFFF",
  brandPrimary: "#A23F00",
  onBrandPrimary: "#FFFFFF",
  brandSecondary: "#BA4901",
  onBrandSecondary: "#FFECE6",
  brandTertiary: "#FCEADC",
  onBrandTertiary: "#8F3700",

  // Strong ink action (Start now).
  focalButton: "#1F1E1C",
  onFocalButton: "#F5F3EE",

  // Status: semantic only.
  success: "#2F7A6D",
  onSuccess: "#FFFFFF",
  warning: "#8F5A00",
  onWarning: "#FFFFFF",
  error: "#B3261E",
  onError: "#FFFFFF",
  info: "#1D5F5C",
  onInfo: "#FFFFFF",

  // Lines
  border: "#E7E2D8",
  borderStrong: "#CBC6BD",
  divider: "#EFEBE2",
};

// Dark: charcoal night. The ember accent turns light so it stays readable on
// the dark sheet, and its `on` colour turns dark so a filled badge keeps a
// strong contrast in both directions.
const dark: ThemeColors = {
  surface: "#131411",
  onSurface: "#E4E2DD",
  surfaceSecondary: "#1F201D",
  onSurfaceSecondary: "#CBC6BD",
  surfaceTertiary: "#2A2A27",
  onSurfaceTertiary: "#CBC6BD",
  surfaceInverse: "#E4E2DD",
  onSurfaceInverse: "#30312E",
  card: "#1B1C19",
  muted: "#CBC6BD",
  shadow: "#000000",

  brand: "#FFB595",
  onBrand: "#581E00",
  brandPrimary: "#FFB595",
  onBrandPrimary: "#581E00",
  brandSecondary: "#BA4901",
  onBrandSecondary: "#FFECE6",
  brandTertiary: "#3A2116",
  onBrandTertiary: "#FFB595",

  focalButton: "#353532",
  onFocalButton: "#E4E2DD",

  success: "#4EA394",
  onSuccess: "#08130F",
  warning: "#E9A93F",
  onWarning: "#241704",
  error: "#FFB4AB",
  onError: "#690005",
  info: "#57A8A5",
  onInfo: "#07130F",

  border: "#494740",
  borderStrong: "#605D57",
  divider: "#2A2A27",
};

export type ThemeColors = typeof light;

export const defaultScheme = "light" satisfies ColorScheme;

export const themes: { light: ThemeColors; dark?: ThemeColors } = { light, dark };

// In-app theme override. null follows the device setting.
let override: ColorScheme | null = null;
// Appearance & Accessibility: larger reading font (scales every text size
// through makeStyles) and reduced animations (shortens fade/slide motion).
let largeFont = false;
let reducedMotion = false;
export type ThemeMode = ColorScheme | "system";

let themeMode: ThemeMode | null = null;
const listeners = new Set<() => void>();

function applyThemeMode() {
  override = themeMode === "system" ? null : themeMode;
  setColorScheme(override);
}

export function getThemeMode(): ThemeMode {
  return themeMode ?? "system";
}

export function setThemeMode(mode: ThemeMode | null) {
  themeMode = mode;
  applyThemeMode();
}

export function getLargeFont(): boolean {
  return largeFont;
}

export function setLargeFont(value: boolean) {
  if (largeFont === value) return;
  largeFont = value;
  listeners.forEach((notify) => notify());
}

export function getReducedMotion(): boolean {
  return reducedMotion;
}

export function setReducedMotion(value: boolean) {
  if (reducedMotion === value) return;
  reducedMotion = value;
  listeners.forEach((notify) => notify());
}

// Multiply every fontSize in a style sheet when larger reading text is on.
function scaleFonts<T>(sheet: T): T {
  if (!sheet || typeof sheet !== "object") return sheet;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(sheet as Record<string, unknown>)) {
    if (value && typeof value === "object") {
      const inner = value as Record<string, unknown>;
      const fs = inner.fontSize;
      out[key] = typeof fs === "number" ? { ...inner, fontSize: Math.round(fs * 1.18 * 10) / 10, lineHeight: typeof inner.lineHeight === "number" ? Math.round(inner.lineHeight * 1.18 * 10) / 10 : inner.lineHeight } : value;
    } else {
      out[key] = value;
    }
  }
  return out as T;
}export function setColorScheme(scheme: ColorScheme | null) {
  override = scheme;
  try {
    Appearance.setColorScheme?.(scheme ?? "unspecified");
  } catch {}
  listeners.forEach((notify) => notify());
}

// Follow the device: app.json sets userInterfaceStyle "automatic".
setColorScheme?.(null);

export function useTheme(): { scheme: ColorScheme; colors: ThemeColors } {
  const system = useColorScheme();
  const [, bump] = useState(0);

  useEffect(() => {
    const notify = () => bump((n) => n + 1);
    listeners.add(notify);
    return () => {
      listeners.delete(notify);
    };
  }, []);

  const picked: string | null | undefined = override ?? system;
  const scheme: ColorScheme = picked === "light" || picked === "dark" ? picked : defaultScheme;
  return { scheme, colors: themes[scheme] ?? themes.light };
}

export function makeStyles<T extends object>(
  factory: (colors: ThemeColors) => T,
): () => T {
  return function useStyles(): T {
    const { colors } = useTheme();
    return useMemo(() => scaleFonts(factory(colors) as T), [colors, largeFont]);
  };
}

// Shared animation preset for fade/slide motion across the app. When reduced
// motion is on, animations become instant and loops never start.
export const ANIM = {
  get fade() { return reducedMotion ? 0 : 260; },
  get slide() { return reducedMotion ? 0 : 300; },
};

// 8pt-friendly spacing + radius tokens from design_guidelines.json, so sheets
// never hardcode magic numbers.
export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 } as const;
export const radius = { sm: 8, md: 14, lg: 20, xl: 24, xxl: 32, pill: 999 } as const;
