// Personal info: photo row and the editable fields of the signed-in account.
// Name, phone, country and city, and date of birth save to the server. The
// email is the sign-in name, so it is shown but not editable here.
import { Ionicons } from "@react-native-vector-icons/ionicons";
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { API_URL, api, getToken } from "@/src/api";
import { useAuth, type AuthUser } from "@/src/auth";
import { Avatar } from "@/src/components/Avatar";
import { row, txtAlign, useI18n } from "@/src/i18n";
import { makeStyles, radius, spacing, useTheme } from "@/src/theme";
import { useToast } from "@/src/toast";
import { uploadForm } from "@/src/utils/upload";

type AccountUser = {
  name: string;
  email: string;
  phone?: string;
  location?: string;
  birthday?: string;
};

export default function PersonalInfoScreen() {
  const { t, isRTL } = useI18n();
  const { colors } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const showToast = useToast();
  const { user, setUser } = useAuth();

  const me = user as unknown as AccountUser | null;
  const [name, setName] = useState(me?.name ?? "");
  const [phone, setPhone] = useState(me?.phone ?? "");
  const [location, setLocation] = useState(me?.location ?? "");
  const [birthday, setBirthday] = useState(me?.birthday ?? "");
  const [saving, setSaving] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);

  if (!user) return null;

  // Pick a photo, send it to the server, and show it on every screen.
  const changePhoto = async () => {
    if (photoBusy) return;
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        showToast(t("photo_permission"), "error");
        return;
      }
      const picked = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.6,
      });
      if (picked.canceled || !picked.assets?.length) return;
      const asset = picked.assets[0];

      setPhotoBusy(true);
      const token = await getToken();
      const res = await uploadForm(`${API_URL}/users/me/avatar`, {
        headers: { Authorization: `Bearer ${token}` },
        files: {
          image: {
            uri: asset.uri,
            name: asset.fileName || "photo.jpg",
            mimeType: asset.mimeType || "image/jpeg",
          },
        },
      });
      if (res.status === 413) {
        showToast(t("photo_too_large"), "error");
        return;
      }
      if (res.status === 400) {
        showToast(t("photo_wrong_type"), "error");
        return;
      }
      if (!res.ok) {
        showToast(t("error_generic"), "error");
        return;
      }
      setUser((await res.json()) as AuthUser);
      showToast(t("photo_updated"), "success");
    } catch {
      showToast(t("error_generic"), "error");
    } finally {
      setPhotoBusy(false);
    }
  };

  const removePhoto = async () => {
    if (photoBusy) return;
    setPhotoBusy(true);
    try {
      const fresh = await api("/users/me/avatar", { method: "DELETE" });
      setUser(fresh as AuthUser);
      showToast(t("photo_removed"), "success");
    } catch {
      showToast(t("error_generic"), "error");
    } finally {
      setPhotoBusy(false);
    }
  };

  const save = async () => {
    if (!name.trim() || saving) return;
    setSaving(true);
    try {
      const fresh = await api("/users/me", {
        method: "PATCH",
        body: {
          name: name.trim(),
          phone: phone.trim(),
          location: location.trim(),
          birthday: birthday.trim(),
        },
      });
      setUser(fresh as any);
      showToast(t("saved_label"), "success");
    } catch {
      showToast(t("error_generic"), "error");
    } finally {
      setSaving(false);
    }
  };

  const Field = ({
    label,
    value,
    onChangeText,
    placeholder,
    testID,
    keyboardType,
    editable = true,
  }: {
    label: string;
    value: string;
    onChangeText?: (v: string) => void;
    placeholder?: string;
    testID: string;
    keyboardType?: "default" | "phone-pad" | "email-address";
    editable?: boolean;
  }) => (
    <View style={{ gap: 3 }}>
      <Text style={[styles.fieldLabel, txtAlign(isRTL)]}>{label}</Text>
      <TextInput
        testID={testID}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        editable={editable}
        keyboardType={keyboardType}
        style={[styles.input, txtAlign(isRTL), !editable && styles.inputLocked]}
      />
    </View>
  );

  return (
    <View style={[styles.root, { backgroundColor: colors.surface }]} testID="personal-info-screen">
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
          <Pressable
            testID="info-back"
            onPress={() => router.back()}
            style={({ pressed }) => [styles.backButton, pressed && { opacity: 0.85 }]}
            accessibilityRole="button"
            accessibilityLabel={t("back_to_account")}
          >
            <Ionicons name={isRTL ? "arrow-forward" : "arrow-back"} size={19} color={colors.onSurface} />
          </Pressable>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[styles.eyebrow, txtAlign(isRTL)]}>{t("back_to_account").toUpperCase()}</Text>
            <Text style={[styles.title, txtAlign(isRTL)]}>{t("personal_info")}</Text>
          </View>
        </View>

        {/* Photo */}
        <View style={[styles.card, styles.photoCard, row(isRTL)]}>
          <Avatar style={styles.avatar} label={t("profile_picture")} testID="info-avatar" />
          <View style={{ gap: spacing.xs }}>
            <Text style={[styles.photoTitle, txtAlign(isRTL)]}>{t("profile_picture")}</Text>
            <Pressable
              testID="info-change-photo"
              onPress={changePhoto}
              disabled={photoBusy}
              style={({ pressed }) => [styles.photoButton, (pressed || photoBusy) && { opacity: 0.7 }]}
              accessibilityRole="button"
            >
              <Text style={styles.photoButtonText}>
                {photoBusy ? t("photo_uploading") : t("change_photo")}
              </Text>
            </Pressable>
            {user.avatar_url ? (
              <Pressable
                testID="info-remove-photo"
                onPress={removePhoto}
                disabled={photoBusy}
                style={({ pressed }) => [styles.photoButton, (pressed || photoBusy) && { opacity: 0.7 }]}
                accessibilityRole="button"
              >
                <Text style={styles.photoButtonText}>{t("remove_photo")}</Text>
              </Pressable>
            ) : null}
          </View>
        </View>

        {/* Fields */}
        <View style={[styles.card, { gap: spacing.md }]}>
          <Field label={t("full_name")} value={name} onChangeText={setName} testID="info-name" />
          <Field
            label={t("email_address")}
            value={me?.email ?? ""}
            testID="info-email"
            keyboardType="email-address"
            editable={false}
          />
          <Text style={[styles.hint, txtAlign(isRTL)]}>{t("email_locked")}</Text>
          <Field
            label={t("phone_optional")}
            value={phone}
            onChangeText={setPhone}
            placeholder="+962 7X XXX XXXX"
            keyboardType="phone-pad"
            testID="info-phone"
          />
          <Field
            label={t("country_city")}
            value={location}
            onChangeText={setLocation}
            placeholder="Amman, Jordan"
            testID="info-location"
          />
          <Field
            label={t("dob_optional")}
            value={birthday}
            onChangeText={setBirthday}
            placeholder="DD/MM/YYYY"
            testID="info-birthday"
          />

          <Pressable
            testID="info-save"
            onPress={save}
            style={({ pressed }) => [styles.saveButton, pressed && { opacity: 0.9 }]}
            accessibilityRole="button"
          >
            <Text style={styles.saveButtonText}>{saving ? t("saving") : t("save_personal_info")}</Text>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  root: { flex: 1 },

  header: { alignItems: "flex-start", gap: spacing.md },
  backButton: {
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

  card: {
    backgroundColor: colors.card,
    borderRadius: radius.xxl,
    padding: spacing.lg,
    shadowColor: colors.shadow,
    shadowOpacity: 0.07,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
  },
  photoCard: { alignItems: "center", gap: spacing.md },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.surfaceTertiary,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  photoTitle: { fontSize: 13, fontWeight: "700", color: colors.onSurface },
  photoButton: {
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceSecondary,
    alignSelf: "flex-start",
  },
  photoButtonText: { fontSize: 11, fontWeight: "700", color: colors.onSurface },

  fieldLabel: { fontSize: 11, fontWeight: "700", color: colors.muted, letterSpacing: 0.3 },
  input: {
    height: 42,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceSecondary,
    paddingHorizontal: spacing.md,
    fontSize: 14,
    color: colors.onSurface,
    outlineStyle: "none",
  } as any,
  inputLocked: { color: colors.muted },
  hint: { fontSize: 11, color: colors.muted, marginTop: -4 },

  saveButton: {
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.brandPrimary,
    alignItems: "center",
    justifyContent: "center",
    marginTop: spacing.xs,
  },
  saveButtonText: { fontSize: 12, fontWeight: "700", color: colors.onBrandPrimary },
} as const));
