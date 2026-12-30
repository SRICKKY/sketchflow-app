import { LayoutGrid, Plus, Trash2 } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import {
  Avatar,
  Button,
  Chip,
  Divider,
  Input,
  Logo,
  Screen,
  SegmentedControl,
  Skeleton,
  space,
  Text,
} from "@/ui";

/**
 * A preview of the base components. It stays the first screen until sign-in
 * (Phase 3) replaces it.
 */
export default function ComponentPreview() {
  const [view, setView] = useState<"grid" | "list">("grid");
  const [email, setEmail] = useState("");

  return (
    <Screen>
      <Logo size={32} />
      <Text tone="secondary">The components the app is built from.</Text>

      <Section title="Buttons">
        <Button label="Create board" icon={Plus} />
        <Button
          label="Browse templates"
          variant="secondary"
          icon={LayoutGrid}
        />
        <Button label="Invite people" variant="ghost" />
        <Button label="Delete board" variant="danger" icon={Trash2} />
        <View style={styles.row}>
          <Button label="Medium" size="medium" variant="secondary" />
          <Button label="Small" size="small" variant="secondary" />
          <Button label="Saving" size="medium" loading />
        </View>
        <Button label="Disabled" disabled />
      </Section>

      <Section title="Fields">
        <Input
          label="Email"
          placeholder="you@company.com"
          keyboardType="email-address"
          autoCapitalize="none"
          value={email}
          onChangeText={setEmail}
        />
        <Input
          label="Password"
          secureTextEntry
          value="short"
          error="Use at least 8 characters."
          readOnly
        />
      </Section>

      <Section title="Labels and people">
        <View style={styles.row}>
          <Chip label="Pro" />
          <Chip label="Free" tone="neutral" />
          <Chip label="Locked" tone="danger" />
        </View>
        <View style={styles.row}>
          <Avatar name="Ada Lovelace" />
          <Avatar name="Grace Hopper" />
          <Avatar name="Alan Turing" size={40} />
        </View>
      </Section>

      <Section title="Switching views">
        <SegmentedControl
          accessibilityLabel="Board layout"
          value={view}
          onChange={setView}
          segments={[
            { value: "grid", label: "Grid" },
            { value: "list", label: "List" },
          ]}
        />
      </Section>

      <Section title="Loading">
        <Skeleton height={120} radius={12} />
        <Skeleton width="60%" />
        <Skeleton width="40%" height={12} />
      </Section>
    </Screen>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.section}>
      <Divider />
      <Text variant="headline" weight="semibold">
        {title}
      </Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: space(3) },
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space(2),
    alignItems: "center",
  },
});
