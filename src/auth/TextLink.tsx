import { type Href, Link } from "expo-router";

import { Text } from "@/ui";

/** A link in the emerald accent, e.g. "Forgot password?". */
export function TextLink({ href, label }: { href: Href; label: string }) {
  return (
    <Link href={href} replace accessibilityRole="link">
      <Text weight="medium" tone="accent" style={{ paddingVertical: 6 }}>
        {label}
      </Text>
    </Link>
  );
}
