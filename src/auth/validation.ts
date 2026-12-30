/** Checks before sending, with the API's own rules and wording. */

export function emailError(email: string): string | null {
  const trimmed = email.trim();
  if (!trimmed || !trimmed.includes("@") || /\s/.test(trimmed)) {
    return "Enter a valid email address.";
  }
  return null;
}

export function newPasswordError(password: string): string | null {
  if (password.length < 8) return "Password must be at least 8 characters.";
  return null;
}
