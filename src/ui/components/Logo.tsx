import { StyleSheet, View } from "react-native";
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from "react-native-svg";

import { space } from "../tokens";
import { Text } from "./Text";

/** The SketchFlow mark, the same SVG as sketchflow-ui/public/favicon.svg. */
export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      accessibilityLabel="SketchFlow"
    >
      <Defs>
        <LinearGradient
          id="sf-logo"
          x1="0"
          y1="0"
          x2="28"
          y2="28"
          gradientUnits="userSpaceOnUse"
        >
          <Stop offset="0" stopColor="#34d399" />
          <Stop offset="1" stopColor="#059669" />
        </LinearGradient>
      </Defs>
      <Rect width="28" height="28" rx="8" fill="url(#sf-logo)" />
      <Path
        d="M7.5 18.5c2.2-6.5 5-10 6.8-10 1.4 0 1.6 3.2 3.2 3.2 1.5 0 2.4-2.2 3.5-2.2M8 20.5h12"
        stroke="#000"
        strokeWidth={2}
        strokeLinecap="round"
        fill="none"
      />
    </Svg>
  );
}

/** The mark with the "SketchFlow" wordmark beside it. */
export function Logo({ size = 28 }: { size?: number }) {
  return (
    <View style={styles.row}>
      <LogoMark size={size} />
      <Text variant={size >= 32 ? "title1" : "title3"} weight="semibold">
        SketchFlow
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: space(2) },
});
