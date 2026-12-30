import { Eye, EyeOff } from "lucide-react-native";
import { useState } from "react";
import { Pressable } from "react-native";

import { useTheme } from "../theme";
import { Input, type InputProps } from "./Input";

/** A password field with a button that shows or hides what was typed. */
export function PasswordInput(
  props: Omit<InputProps, "secureTextEntry" | "trailing">,
) {
  const { colors } = useTheme();
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;
  return (
    <Input
      {...props}
      secureTextEntry={!visible}
      trailing={
        <Pressable
          onPress={() => setVisible((v) => !v)}
          accessibilityRole="button"
          accessibilityLabel={visible ? "Hide password" : "Show password"}
          hitSlop={8}
          style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1, padding: 4 })}
        >
          <Icon size={18} color={colors.textSecondary} />
        </Pressable>
      }
    />
  );
}
