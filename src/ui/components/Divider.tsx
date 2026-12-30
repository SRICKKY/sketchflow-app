import { StyleSheet, View } from "react-native";

import { useTheme } from "../theme";

export function Divider({ vertical = false }: { vertical?: boolean }) {
  const { colors } = useTheme();
  return (
    <View
      style={
        vertical
          ? {
              width: StyleSheet.hairlineWidth,
              alignSelf: "stretch",
              backgroundColor: colors.separator,
            }
          : {
              height: StyleSheet.hairlineWidth,
              alignSelf: "stretch",
              backgroundColor: colors.separator,
            }
      }
    />
  );
}
