import { useEffect, useState } from "react";
import { AccessibilityInfo, Animated, type DimensionValue } from "react-native";

import { useTheme } from "../theme";
import { radius as radii } from "../tokens";

export type SkeletonProps = {
  width?: DimensionValue;
  height?: number;
  radius?: number;
};

/** A placeholder block that pulses while content loads. */
export function Skeleton({
  width = "100%",
  height = 16,
  radius = radii.lg,
}: SkeletonProps) {
  const { colors } = useTheme();
  const opacity = useState(() => new Animated.Value(1))[0];

  useEffect(() => {
    let loop: Animated.CompositeAnimation | null = null;
    let cancelled = false;
    AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (reduce || cancelled) return;
      loop = Animated.loop(
        Animated.sequence([
          Animated.timing(opacity, {
            toValue: 0.5,
            duration: 700,
            useNativeDriver: true,
          }),
          Animated.timing(opacity, {
            toValue: 1,
            duration: 700,
            useNativeDriver: true,
          }),
        ]),
      );
      loop.start();
    });
    return () => {
      cancelled = true;
      loop?.stop();
    };
  }, [opacity]);

  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width,
        height,
        borderRadius: radius,
        backgroundColor: colors.skeleton,
        opacity,
      }}
    />
  );
}
