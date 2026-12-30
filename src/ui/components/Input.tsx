import { type ComponentRef, type Ref, useState } from "react";
import { StyleSheet, TextInput, type TextInputProps, View } from "react-native";

import { useTheme } from "../theme";
import { fontFamily, radius, space, typeRamp } from "../tokens";
import { Text } from "./Text";

export type InputProps = TextInputProps & {
  label?: string;
  /** Shown under the field in red; also turns the border red. */
  error?: string | null;
  hint?: string;
  ref?: Ref<ComponentRef<typeof TextInput>>;
};

export function Input({
  label,
  error,
  hint,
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
          style,
        ]}
      />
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
  input: {
    height: 44,
    borderRadius: radius.xl,
    paddingHorizontal: space(3),
  },
});
