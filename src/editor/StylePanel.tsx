import { Pressable, StyleSheet, View } from "react-native";

import type { FontFamily } from "@/canvas/scene";
import { radius, SegmentedControl, Sheet, space, Text, useTheme } from "@/ui";

import {
  type DrawStyle,
  FILL_COLORS,
  STROKE_COLORS,
  type StrokeStyle,
  TRANSPARENT,
} from "./elements";

interface StylePanelProps {
  visible: boolean;
  onClose: () => void;
  /** What the panel shows as chosen: the selection's style or the defaults. */
  style: DrawStyle;
  /** What the selection is, to show only settings that apply. */
  hasShapes: boolean;
  hasText: boolean;
  onChange: (style: Partial<DrawStyle>) => void;
}

const COLOR_NAMES: Record<string, string> = {
  "#1e1e1e": "Black",
  "#c92a2a": "Red",
  "#2b8a3e": "Green",
  "#1864ab": "Blue",
  "#d9480f": "Orange",
  transparent: "No fill",
  "#ffc9c9": "Light red",
  "#b2f2bb": "Light green",
  "#a5d8ff": "Light blue",
  "#ffec99": "Light yellow",
};

function Swatches({
  colors: options,
  value,
  onChange,
  label,
}: {
  colors: readonly string[];
  value: string;
  onChange: (color: string) => void;
  label: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.swatches} accessibilityLabel={label}>
      {options.map((color) => {
        const chosen = color.toLowerCase() === value.toLowerCase();
        return (
          <Pressable
            key={color}
            accessibilityRole="button"
            accessibilityLabel={COLOR_NAMES[color] ?? color}
            accessibilityState={{ selected: chosen }}
            onPress={() => onChange(color)}
            style={[
              styles.swatchRing,
              { borderColor: chosen ? colors.accent : "transparent" },
            ]}
          >
            <View
              style={[
                styles.swatch,
                {
                  backgroundColor:
                    color === TRANSPARENT ? colors.backgroundFull : color,
                  borderColor: colors.borderDefault,
                },
              ]}
            >
              {color === TRANSPARENT ? (
                <View
                  style={[styles.slash, { backgroundColor: colors.danger }]}
                />
              ) : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

function Row({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.section}>
      <Text variant="caption1" weight="semibold" tone="secondary">
        {title}
      </Text>
      {children}
    </View>
  );
}

/** Colours, line and text settings for the selection or for new elements. */
export function StylePanel({
  visible,
  onClose,
  style,
  hasShapes,
  hasText,
  onChange,
}: StylePanelProps) {
  return (
    <Sheet visible={visible} onClose={onClose} title="Style">
      <View style={styles.body}>
        <Row title="Stroke">
          <Swatches
            label="Stroke colour"
            colors={STROKE_COLORS}
            value={style.strokeColor}
            onChange={(strokeColor) => onChange({ strokeColor })}
          />
        </Row>
        {hasShapes ? (
          <>
            <Row title="Fill">
              <Swatches
                label="Fill colour"
                colors={FILL_COLORS}
                value={style.backgroundColor}
                onChange={(backgroundColor) =>
                  onChange({
                    backgroundColor,
                    fillStyle:
                      backgroundColor === TRANSPARENT
                        ? style.fillStyle
                        : "solid",
                  })
                }
              />
            </Row>
            <Row title="Stroke width">
              <SegmentedControl
                accessibilityLabel="Stroke width"
                segments={[
                  { value: "1", label: "Thin" },
                  { value: "2", label: "Bold" },
                  { value: "4", label: "Extra bold" },
                ]}
                value={String(style.strokeWidth)}
                onChange={(value) => onChange({ strokeWidth: Number(value) })}
              />
            </Row>
            <Row title="Stroke style">
              <SegmentedControl<StrokeStyle>
                accessibilityLabel="Stroke style"
                segments={[
                  { value: "solid", label: "Solid" },
                  { value: "dashed", label: "Dashed" },
                  { value: "dotted", label: "Dotted" },
                ]}
                value={style.strokeStyle}
                onChange={(strokeStyle) => onChange({ strokeStyle })}
              />
            </Row>
            <Row title="Sloppiness">
              <SegmentedControl
                accessibilityLabel="Sloppiness"
                segments={[
                  { value: "0", label: "Neat" },
                  { value: "1", label: "Sketchy" },
                  { value: "2", label: "Rough" },
                ]}
                value={String(Math.min(2, Math.round(style.roughness)))}
                onChange={(value) => onChange({ roughness: Number(value) })}
              />
            </Row>
          </>
        ) : null}
        {hasText ? (
          <>
            <Row title="Font">
              <SegmentedControl<FontFamily>
                accessibilityLabel="Font"
                segments={[
                  { value: "sketch", label: "Hand" },
                  { value: "sans", label: "Sans" },
                  { value: "serif", label: "Serif" },
                  { value: "mono", label: "Mono" },
                ]}
                value={style.fontFamily}
                onChange={(fontFamily) => onChange({ fontFamily })}
              />
            </Row>
            <Row title="Text size">
              <SegmentedControl
                accessibilityLabel="Text size"
                segments={[
                  { value: "16", label: "S" },
                  { value: "20", label: "M" },
                  { value: "28", label: "L" },
                  { value: "36", label: "XL" },
                ]}
                value={String(style.fontSize)}
                onChange={(value) => onChange({ fontSize: Number(value) })}
              />
            </Row>
          </>
        ) : null}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: space(4), paddingBottom: space(2) },
  section: { gap: space(2) },
  swatches: { flexDirection: "row", gap: space(2) },
  swatchRing: {
    borderWidth: 2,
    borderRadius: radius.full,
    padding: 2,
  },
  swatch: {
    width: 32,
    height: 32,
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  slash: { width: 2, height: 40, transform: [{ rotate: "45deg" }] },
});
