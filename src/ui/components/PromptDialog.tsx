import { type ComponentRef, useEffect, useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  type TextInput,
  View,
} from "react-native";

import { useTheme } from "../theme";
import { radius, space } from "../tokens";
import { Button } from "./Button";
import { Input } from "./Input";
import { Text } from "./Text";

export type PromptDialogProps = {
  visible: boolean;
  title: string;
  label: string;
  initialValue?: string;
  placeholder?: string;
  confirmLabel: string;
  maxLength?: number;
  /** Several lines, e.g. text on a board; Return adds a line. */
  multiline?: boolean;
  onCancel: () => void;
  /** Throw to keep the dialog open; the error's message is shown. */
  onSubmit: (value: string) => Promise<void>;
};

/** A small dialog that asks for one line of text, e.g. a board's name. */
export function PromptDialog(props: PromptDialogProps) {
  return (
    <Modal
      visible={props.visible}
      transparent
      animationType="fade"
      onRequestClose={props.onCancel}
      statusBarTranslucent
    >
      {/* Remounting the body resets its text each time the dialog opens. */}
      {props.visible ? <PromptBody {...props} /> : null}
    </Modal>
  );
}

function PromptBody({
  title,
  label,
  initialValue = "",
  placeholder,
  confirmLabel,
  maxLength,
  multiline = false,
  onCancel,
  onSubmit,
}: PromptDialogProps) {
  const { colors } = useTheme();
  const [value, setValue] = useState(initialValue);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  // The whole name starts selected so typing replaces it; once the user
  // types or moves the cursor, the field manages its own selection.
  const [selection, setSelection] = useState<
    { start: number; end: number } | undefined
  >(undefined);
  const edited = useRef(false);

  // Focus once the dialog is on screen; autoFocus inside a Modal is unreliable.
  useEffect(() => {
    const timer = setTimeout(() => input.current?.focus(), 100);
    return () => clearTimeout(timer);
  }, []);

  const submit = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await onSubmit(value);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.fill}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <Pressable
        style={[StyleSheet.absoluteFill, styles.backdrop]}
        onPress={onCancel}
        accessibilityRole="button"
        accessibilityLabel="Cancel"
      />
      <View
        style={[styles.card, { backgroundColor: colors.backgroundPrimary }]}
        accessibilityViewIsModal
      >
        <Text variant="title3" weight="semibold" accessibilityRole="header">
          {title}
        </Text>
        <Input
          label={label}
          value={value}
          selection={selection}
          onFocus={() => {
            if (!edited.current) setSelection({ start: 0, end: value.length });
          }}
          onChangeText={(text) => {
            edited.current = true;
            setSelection(undefined);
            setValue(text);
            setError(null);
          }}
          placeholder={placeholder}
          maxLength={maxLength}
          error={error}
          ref={input}
          multiline={multiline}
          style={multiline ? styles.multiline : undefined}
          returnKeyType={multiline ? "default" : "done"}
          onSubmitEditing={multiline ? undefined : submit}
        />
        <View style={styles.buttons}>
          <Button
            label="Cancel"
            variant="secondary"
            size="medium"
            onPress={onCancel}
          />
          <Button
            label={confirmLabel}
            size="medium"
            onPress={submit}
            loading={busy}
          />
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  multiline: {
    height: 120,
    paddingTop: 12,
    paddingBottom: 12,
    textAlignVertical: "top",
  },
  fill: { flex: 1, justifyContent: "center", padding: space(6) },
  backdrop: { backgroundColor: "rgba(0,0,0,0.35)" },
  card: {
    width: "100%",
    maxWidth: 400,
    alignSelf: "center",
    borderRadius: radius["2.5xl"],
    padding: space(5),
    gap: space(4),
  },
  buttons: { flexDirection: "row", justifyContent: "flex-end", gap: space(2) },
});
