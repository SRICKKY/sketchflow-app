import { fireEvent, render, screen } from "@testing-library/react-native";

import { Bell } from "lucide-react-native";

import {
  Button,
  IconButton,
  initials,
  Input,
  PasswordInput,
  PromptDialog,
  SegmentedControl,
} from "@/ui";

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

describe("PromptDialog", () => {
  it("submits the trimmed text and shows a failure", async () => {
    const onSubmit = jest
      .fn<Promise<void>, [string]>()
      .mockRejectedValueOnce(new Error("Board names must be 1-80 characters."))
      .mockResolvedValueOnce();
    await render(
      <PromptDialog
        visible
        title="Rename board"
        label="Name"
        initialValue="Roadmap"
        confirmLabel="Rename"
        onCancel={jest.fn()}
        onSubmit={onSubmit}
      />,
    );
    await fireEvent.press(screen.getByRole("button", { name: "Rename" }));
    expect(onSubmit).toHaveBeenLastCalledWith("Roadmap");
    expect(
      await screen.findByText("Board names must be 1-80 characters."),
    ).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText("Name"), "Plan");
    expect(
      screen.queryByText("Board names must be 1-80 characters."),
    ).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Rename" }));
    expect(onSubmit).toHaveBeenLastCalledWith("Plan");
  });
});

describe("IconButton", () => {
  it("is labelled and shows a capped badge", async () => {
    await render(
      <IconButton icon={Bell} accessibilityLabel="Notifications" badge={120} />,
    );
    expect(screen.getByRole("button", { name: "Notifications" })).toBeTruthy();
    expect(screen.getByText("99+")).toBeTruthy();
  });
});
