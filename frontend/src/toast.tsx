// Lightweight toast system mounted high in the tree (above the tab bar).
import { Animated, StyleSheet, Text, View } from "react-native";
import { createContext, useCallback, useContext, useRef, useState, type PropsWithChildren } from "react";

import { useTheme, makeStyles } from "@/src/theme";

type ToastType = "success" | "error" | "info";
type ToastFn = (message: string, type?: ToastType) => void;

const ToastContext = createContext<ToastFn>(() => {});

export function ToastProvider({ children }: PropsWithChildren) {
  const { colors } = useTheme();
  const styles = useStyles();
  const [toast, setToast] = useState<{ message: string; type: ToastType; id: number } | null>(null);
  const opacity = useRef(new Animated.Value(0)).current;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback<ToastFn>((message, type = "info") => {
    if (timer.current) clearTimeout(timer.current);
    setToast({ message, type, id: Date.now() });
    Animated.timing(opacity, { toValue: 1, duration: 180, useNativeDriver: true }).start();
    timer.current = setTimeout(() => {
      Animated.timing(opacity, { toValue: 0, duration: 220, useNativeDriver: true }).start(() => setToast(null));
    }, 2600);
  }, [opacity]);

  const bg = toast?.type === "success" ? colors.success : toast?.type === "error" ? colors.error : colors.surfaceInverse;
  const fg =
    toast?.type === "success" ? colors.onSuccess : toast?.type === "error" ? colors.onError : colors.onSurfaceInverse;

  return (
    <ToastContext.Provider value={showToast}>
      {children}
      {toast ? (
        <Animated.View
          pointerEvents="none"
          testID="toast"
          style={[styles.toast, { backgroundColor: bg, opacity, top: 8 }]}
        >
          <Text style={[styles.text, { color: fg }]}>{toast.message}</Text>
        </Animated.View>
      ) : null}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastFn {
  return useContext(ToastContext);
}

const useStyles = makeStyles((colors) => ({
  toast: {
    position: "absolute",
    left: 16,
    right: 16,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
    shadowColor: "#000",
    shadowOpacity: 0.15,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  text: { fontSize: 14, fontWeight: "600", textAlign: "center" },
} as const));
