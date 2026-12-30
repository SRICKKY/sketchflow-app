import { LogOut } from "lucide-react-native";
import { StyleSheet, View } from "react-native";

import { useSession, useUser } from "@/auth";
import { Avatar, Button, Logo, Screen, space, Text } from "@/ui";

/** The first signed-in screen. Phase 4 puts the board list here. */
export default function Home() {
  const user = useUser();
  const { signOut } = useSession();
  const name = user.name ?? user.email;

  return (
    <Screen>
      <Logo />
      <View style={styles.profile}>
        <Avatar name={name} imageUrl={user.image} size={48} />
        <View style={styles.flex}>
          <Text variant="headline" weight="semibold">
            {name}
          </Text>
          <Text tone="secondary">{user.email}</Text>
        </View>
      </View>
      <Text tone="secondary">Your boards will appear here.</Text>
      <Button
        label="Sign out"
        variant="secondary"
        icon={LogOut}
        onPress={signOut}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  profile: { flexDirection: "row", alignItems: "center", gap: space(3) },
  flex: { flex: 1 },
});
