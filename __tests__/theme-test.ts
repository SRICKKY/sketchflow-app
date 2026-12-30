import { darkColors, lightColors } from "@/ui";

describe("theme", () => {
  it("defines the same colour names for light and dark", () => {
    expect(Object.keys(darkColors).sort()).toEqual(
      Object.keys(lightColors).sort(),
    );
  });

  it("uses the emerald accent for primary actions", () => {
    expect(lightColors.accent).toBe("#059669");
  });
});
