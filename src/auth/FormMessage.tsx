import { StyleSheet, View } from "react-native";

import { radius, space, Text, useTheme } from "@/ui";

/** A message about the whole form: an error from the API, or a confirmation. */
export function FormMessage({
  tone,
  children,
}: {
  tone: "error" | "success";
  children: string;
}) {
  const { colors } = useTheme();
  const error = tone === "error";
  return (
    <View
      accessibilityRole={error ? "alert" : "text"}
      accessibilityLiveRegion="polite"
      style={[
        styles.box,
        {
          backgroundColor: error
            ? colors.backgroundSecondary
            : colors.chipBackground,
          borderColor: error ? colors.borderError : "transparent",
        },
      ]}
    >
      <Text
        variant="body2"
        style={{ color: error ? colors.textError : colors.chipText }}
      >
        {children}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    borderRadius: radius.xl,
    borderWidth: 1,
    paddingHorizontal: space(3),
    paddingVertical: space(2.5),
  },
});
