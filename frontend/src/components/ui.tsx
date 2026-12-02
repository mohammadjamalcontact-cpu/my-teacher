// Shared UI atoms: chips, progress, buttons, empty/error states, form fields.
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { Pressable, StyleSheet, Text, TextInput, View, type TextInputProps, type ViewStyle } from "react-native";
import { type PropsWithChildren } from "react";

import { makeStyles, radius, spacing, useTheme } from "@/src/theme";
import { useI18n, txtAlign } from "@/src/i18n";

// ---------------------------------------------------------------- Chip
export function Chip({
  label,
  selected,
  onPress,
  testID,
  icon,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  testID?: string;
  icon?: string;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [
        {
          flexShrink: 0,
          flexDirection: "row",
          alignItems: "center",
          gap: spacing.xs,
          height: 36,
          paddingHorizontal: 14,
          borderRadius: radius.pill,
          backgroundColor: selected ? colors.brandPrimary : colors.surfaceTertiary,
          borderWidth: 1,
          borderColor: selected ? colors.brandPrimary : colors.border,
          opacity: pressed ? 0.8 : 1,
        },
      ]}
    >
      {icon ? <Ionicons name={icon as any} size={14} color={selected ? colors.onBrandPrimary : colors.onSurfaceTertiary} /> : null}
      <Text
        style={{
          color: selected ? colors.onBrandPrimary : colors.onSurfaceTertiary,
          fontSize: 13,
          fontWeight: selected ? "700" : "500",
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

// ------------------------------------------------------- ProgressBar
export function ProgressBar({ progress, height = 8, color }: { progress: number; height?: number; color?: string }) {
  const { colors } = useTheme();
  const pct = Math.max(0, Math.min(100, progress));
  return (
    <View style={{ height, borderRadius: height / 2, backgroundColor: colors.surfaceTertiary, overflow: "hidden" }}>
      <View style={{ width: `${pct}%`, height, borderRadius: height / 2, backgroundColor: color ?? colors.brandPrimary }} />
    </View>
  );
}

// ------------------------------------------------------- PrimaryButton
export function PrimaryButton({
  label,
  onPress,
  loading,
  disabled,
  testID,
  variant = "primary",
  icon,
  style,
}: {
  label: string;
  onPress?: () => void;
  loading?: boolean;
  disabled?: boolean;
  testID?: string;
  variant?: "primary" | "secondary" | "outline" | "danger";
  icon?: string;
  style?: ViewStyle;
}) {
  const { colors } = useTheme();
  const bg =
    variant === "primary"
      ? colors.brandPrimary
      : variant === "secondary"
        ? colors.brandSecondary
        : variant === "danger"
          ? colors.error
          : "transparent";
  const fg = variant === "outline" ? colors.brandPrimary : colors.onBrandPrimary;
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      style={({ pressed }) => [
        {
          height: 50,
          borderRadius: radius.md,
          backgroundColor: bg,
          borderWidth: variant === "outline" ? 1.5 : 0,
          borderColor: colors.brandPrimary,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: spacing.sm,
          opacity: disabled ? 0.5 : pressed ? 0.85 : 1,
        },
        style,
      ]}
    >
      {loading ? (
        <Text style={{ color: fg, fontWeight: "700", fontSize: 15 }}>…</Text>
      ) : (
        <>
          {icon ? <Ionicons name={icon as any} size={18} color={fg} /> : null}
          <Text style={{ color: fg, fontWeight: "700", fontSize: 15 }}>{label}</Text>
        </>
      )}
    </Pressable>
  );
}

// ------------------------------------------------------- Empty / Error states
export function EmptyState({
  icon,
  title,
  message,
  actionLabel,
  onAction,
  testID,
}: {
  icon: string;
  title: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  testID?: string;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.stateBox} testID={testID}>
      <View style={[styles.stateIcon, { backgroundColor: colors.brandTertiary }]}>
        <Ionicons name={icon as any} size={28} color={colors.brandPrimary} />
      </View>
      <Text style={[styles.stateTitle, txtAlign(useI18n().isRTL)]}>{title}</Text>
      <Text style={[styles.stateMessage, txtAlign(useI18n().isRTL)]}>{message}</Text>
      {actionLabel && onAction ? (
        <View style={{ marginTop: spacing.md, minWidth: 180 }}>
          <PrimaryButton label={actionLabel} onPress={onAction} testID={`${testID}-action`} variant="secondary" />
        </View>
      ) : null}
    </View>
  );
}

export function ErrorState({ message, onRetry, testID }: { message: string; onRetry: () => void; testID?: string }) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.stateBox} testID={testID}>
      <View style={[styles.stateIcon, { backgroundColor: colors.brandTertiary }]}>
        <Ionicons name="cloud-offline" size={28} color={colors.error} />
      </View>
      <Text style={styles.stateTitle}>{message}</Text>
      <View style={{ marginTop: spacing.md, minWidth: 180 }}>
        <PrimaryButton label={useI18n().t("retry")} onPress={onRetry} testID={`${testID}-retry`} variant="outline" />
      </View>
    </View>
  );
}

// ------------------------------------------------------- Field (labeled input)
export function Field({ label, testID, ...inputProps }: { label: string; testID?: string } & TextInputProps) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ color: colors.onSurfaceSecondary, fontSize: 13, fontWeight: "600" }}>{label}</Text>
      <TextInput
        testID={testID}
        placeholderTextColor={colors.muted}
        style={{
          height: 48,
          borderRadius: radius.md,
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: colors.surface,
          paddingHorizontal: 14,
          color: colors.onSurface,
          fontSize: 15,
        }}
        {...inputProps}
      />
    </View>
  );
}

// ------------------------------------------------------- Skeleton rows
export function SkeletonCard({ height = 96 }: { height?: number }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        height,
        borderRadius: radius.md,
        backgroundColor: colors.surfaceSecondary,
        borderWidth: 1,
        borderColor: colors.divider,
      }}
    />
  );
}

const useStyles = makeStyles((colors) => ({
  stateBox: {
    alignItems: "center",
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
  },
  stateIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.xs,
  },
  stateTitle: { color: colors.onSurface, fontSize: 17, fontWeight: "700", textAlign: "center" },
  stateMessage: { color: colors.muted, fontSize: 14, textAlign: "center", lineHeight: 20 },
} as const));
