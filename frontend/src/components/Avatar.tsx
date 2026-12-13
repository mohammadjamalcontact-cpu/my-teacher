// Profile picture. Shows the photo the student saved on the server; an empty
// circle when there is none. Every screen uses this, so one upload shows everywhere.
import { Image, View, type ImageStyle, type StyleProp, type ViewStyle } from "react-native";

import { absoluteUrl } from "@/src/api";
import { useAuth } from "@/src/auth";

export function Avatar({
  style,
  label,
  testID,
}: {
  style?: StyleProp<ViewStyle>;
  label?: string;
  testID?: string;
}) {
  const { user } = useAuth();
  const uri = user?.avatar_url ? absoluteUrl(user.avatar_url) : null;

  if (!uri) {
    return <View style={style} accessibilityLabel={label} testID={testID} />;
  }
  return (
    <Image
      source={{ uri }}
      style={style as StyleProp<ImageStyle>}
      accessibilityLabel={label}
      testID={testID}
    />
  );
}
