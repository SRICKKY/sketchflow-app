import { useState } from "react";

import { requestPasswordReset, userFacingErrorMessage } from "@/api";
import { AuthLayout, emailError, FormMessage, TextLink } from "@/auth";
import { Button, Input } from "@/ui";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit() {
    const error = emailError(email);
    setFieldError(error);
    setFormError(null);
    if (error) return;
    setBusy(true);
    try {
      await requestPasswordReset(email.trim());
      setSent(true);
    } catch (failure) {
      setFormError(
        userFacingErrorMessage(
          failure,
          "We couldn't send the email. Please try again.",
        ),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout
      title="Reset your password"
      subtitle="We'll email you a link to choose a new password."
      footer={<TextLink href="/sign-in" label="Back to sign in" />}
    >
      {sent ? (
        <FormMessage tone="success">
          {`If an account uses ${email.trim()}, a reset link is on its way. Open it to choose a new password, then sign in here.`}
        </FormMessage>
      ) : (
        <>
          {formError ? (
            <FormMessage tone="error">{formError}</FormMessage>
          ) : null}
          <Input
            label="Email"
            placeholder="you@company.com"
            value={email}
            onChangeText={(text) => {
              setEmail(text);
              setFieldError(null);
            }}
            error={fieldError}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            textContentType="username"
            returnKeyType="send"
            onSubmitEditing={submit}
          />
          <Button label="Send reset link" onPress={submit} loading={busy} />
        </>
      )}
    </AuthLayout>
  );
}
