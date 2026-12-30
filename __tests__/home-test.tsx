import { render, screen } from "@testing-library/react-native";

import ComponentPreview from "@/app/index";

describe("Component preview", () => {
  it("shows the logo and the buttons", async () => {
    await render(<ComponentPreview />);
    expect(screen.getByText("SketchFlow")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Create board" })).toBeTruthy();
  });
});
