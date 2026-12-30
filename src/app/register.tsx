import { type ComponentRef, useRef, useState } from "react";
import type { TextInput } from "react-native";

import { register, userFacingErrorMessage } from "@/api";
import {
  AuthLayout,
  emailError,
  FormMessage,
  OAuthButtons,
  newPasswordError,
  TextLink,
  useSession,
} from "@/auth";
import { Button, Input, PasswordInput } from "@/ui";

export default function Register() {
  const { completeSignIn } = useSession();
  const emailRef = useRef<ComponentRef<typeof TextInput>>(null);
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);
  const [name, setName] = useState("");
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
      password: newPasswordError(password) ?? undefined,
    };
    setFieldError(errors);
    setFormError(null);
    if (errors.email || errors.password) return;
    setBusy(true);
    try {
      await completeSignIn(
        await register({
          name: name.trim() || undefined,
          email: email.trim(),
          password,
        }),
      );
    } catch (error) {
      setFormError(
        userFacingErrorMessage(
          error,
          "We couldn't create your account. Please try again.",
        ),
      );
      setBusy(false);
    }
  }

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Draw diagrams and plans with your team."
      footer={
        <TextLink href="/sign-in" label="Already have an account? Sign in" />
      }
    >
      <OAuthButtons mode="register" onError={setFormError} />
      {formError ? <FormMessage tone="error">{formError}</FormMessage> : null}
      <Input
        label="Name (optional)"
        placeholder="Ada Lovelace"
        value={name}
        onChangeText={setName}
        autoComplete="name"
        textContentType="name"
        returnKeyType="next"
        onSubmitEditing={() => emailRef.current?.focus()}
        submitBehavior="submit"
      />
      <Input
        ref={emailRef}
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
        hint="At least 8 characters."
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="go"
        onSubmitEditing={submit}
      />
      <Button label="Create account" onPress={submit} loading={busy} />
    </AuthLayout>
  );
}
