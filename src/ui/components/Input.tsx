import { type ComponentRef, type ReactNode, type Ref, useState } from "react";
import { StyleSheet, TextInput, type TextInputProps, View } from "react-native";

import { useTheme } from "../theme";
import { fontFamily, radius, space, typeRamp } from "../tokens";
import { Text } from "./Text";

export type InputProps = TextInputProps & {
  label?: string;
  /** Shown under the field in red; also turns the border red. */
  error?: string | null;
  hint?: string;
  /** Shown inside the field on the right, e.g. a show-password button. */
  trailing?: ReactNode;
  ref?: Ref<ComponentRef<typeof TextInput>>;
};

export function Input({
  label,
  error,
  hint,
  trailing,
  style,
  onFocus,
  onBlur,
  editable = true,
  ref,
  ...rest
}: InputProps) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  const borderColor = error
    ? colors.borderError
    : focused
      ? colors.focusRing
      : colors.borderDefault;

  return (
    <View style={styles.field}>
      {label ? (
        <Text variant="body2" weight="medium">
          {label}
        </Text>
      ) : null}
      <View style={styles.row}>
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          placeholderTextColor={colors.textPlaceholder}
          selectionColor={colors.focusRing}
          editable={editable}
          {...rest}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[
            styles.input,
            typeRamp.body,
            {
              fontFamily: fontFamily.regular,
              color: editable ? colors.textPrimary : colors.textTertiary,
              backgroundColor: editable
                ? colors.backgroundPrimary
                : colors.backgroundSecondary,
              borderColor,
              borderWidth: focused || error ? 1.5 : 1,
            },
            trailing ? styles.withTrailing : null,
            style,
          ]}
        />
        {trailing ? <View style={styles.trailing}>{trailing}</View> : null}
      </View>
      {error ? (
        <Text variant="caption1" tone="error">
          {error}
        </Text>
      ) : hint ? (
        <Text variant="caption1" tone="secondary">
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: space(1.5), alignSelf: "stretch" },
  row: { justifyContent: "center" },
  input: {
    height: 44,
    borderRadius: radius.xl,
    paddingHorizontal: space(3),
  },
  withTrailing: { paddingRight: 44 },
  trailing: {
    position: "absolute",
    right: 0,
    top: 0,
    bottom: 0,
    width: 44,
    alignItems: "center",
    justifyContent: "center",
  },
});
