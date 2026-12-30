import { type ComponentRef, useRef, useState } from "react";
import type { TextInput } from "react-native";

import { signIn, userFacingErrorMessage } from "@/api";
import {
  AuthLayout,
  emailError,
  FormMessage,
  OAuthButtons,
  TextLink,
  useSession,
} from "@/auth";
import { Button, Input, PasswordInput } from "@/ui";

export default function SignIn() {
  const { completeSignIn } = useSession();
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fieldError, setFieldError] = useState<{
    email?: string;
    password?: string;
  }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    const errors = {
      email: emailError(email) ?? undefined,
      password: password ? undefined : "Enter your password.",
    };
    setFieldError(errors);
    setFormError(null);
    if (errors.email || errors.password) return;
    setBusy(true);
    try {
      await completeSignIn(await signIn(email.trim(), password));
    } catch (error) {
      setFormError(
        userFacingErrorMessage(error, "Sign-in didn't work. Please try again."),
      );
      setBusy(false);
    }
  }

  return (
    <AuthLayout
      title="Sign in to SketchFlow"
      subtitle="Open your boards and keep drawing."
      footer={
        <>
          <TextLink href="/forgot-password" label="Forgot password?" />
          <TextLink
            href="/register"
            label="New to SketchFlow? Create an account"
          />
        </>
      }
    >
      <OAuthButtons mode="login" onError={setFormError} />
      {formError ? <FormMessage tone="error">{formError}</FormMessage> : null}
      <Input
        label="Email"
        placeholder="you@company.com"
        value={email}
        onChangeText={(text) => {
          setEmail(text);
          setFieldError((errors) => ({ ...errors, email: undefined }));
        }}
        error={fieldError.email}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        textContentType="username"
        returnKeyType="next"
        onSubmitEditing={() => passwordRef.current?.focus()}
        submitBehavior="submit"
      />
      <PasswordInput
        ref={passwordRef}
        label="Password"
        value={password}
        onChangeText={(text) => {
          setPassword(text);
          setFieldError((errors) => ({ ...errors, password: undefined }));
        }}
        error={fieldError.password}
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="go"
        onSubmitEditing={submit}
      />
      <Button label="Sign in" onPress={submit} loading={busy} />
    </AuthLayout>
  );
}
