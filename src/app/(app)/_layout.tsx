import { Stack } from "expo-router";

import { useTheme } from "@/ui";
import { WorkspaceProvider } from "@/workspace";

export default function SignedInLayout() {
  const { colors } = useTheme();
  return (
    <WorkspaceProvider>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.backgroundFull },
        }}
      />
    </WorkspaceProvider>
  );
}
