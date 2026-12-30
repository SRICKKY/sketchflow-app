import { fireEvent, render, screen } from "@testing-library/react-native";

import { Button, initials, Input, PasswordInput, SegmentedControl } from "@/ui";

describe("Button", () => {
  it("calls onPress", async () => {
    const onPress = jest.fn();
    await render(<Button label="Create board" onPress={onPress} />);
    await fireEvent.press(screen.getByRole("button", { name: "Create board" }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("ignores presses while loading", async () => {
    const onPress = jest.fn();
    await render(<Button label="Save" loading onPress={onPress} />);
    await fireEvent.press(screen.getByRole("button", { name: "Save" }));
    expect(onPress).not.toHaveBeenCalled();
  });
});

describe("Input", () => {
  it("shows the error message", async () => {
    await render(<Input label="Email" error="Enter a valid email." />);
    expect(screen.getByText("Enter a valid email.")).toBeTruthy();
  });
});

describe("PasswordInput", () => {
  it("shows and hides the password", async () => {
    await render(<PasswordInput label="Password" value="secret" />);
    const field = screen.getByLabelText("Password");
    expect(field.props.secureTextEntry).toBe(true);
    await fireEvent.press(
      screen.getByRole("button", { name: "Show password" }),
    );
    expect(screen.getByLabelText("Password").props.secureTextEntry).toBe(false);
    await fireEvent.press(
      screen.getByRole("button", { name: "Hide password" }),
    );
    expect(screen.getByLabelText("Password").props.secureTextEntry).toBe(true);
  });
});

describe("SegmentedControl", () => {
  it("reports the chosen segment", async () => {
    const onChange = jest.fn();
    await render(
      <SegmentedControl
        value="grid"
        onChange={onChange}
        segments={[
          { value: "grid", label: "Grid" },
          { value: "list", label: "List" },
        ]}
      />,
    );
    await fireEvent.press(screen.getByRole("tab", { name: "List" }));
    expect(onChange).toHaveBeenCalledWith("list");
  });
});

describe("initials", () => {
  it.each([
    ["Ada Lovelace", "AL"],
    ["grace", "G"],
    ["  Alan  Mathison Turing ", "AT"],
    ["", "?"],
  ])("%s → %s", (name, expected) => {
    expect(initials(name)).toBe(expected);
  });
});
