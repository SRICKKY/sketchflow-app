import { ApiError } from "./http";

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** The error for a response that doesn't have the expected shape. */
export const invalidResponse = (service: string) =>
  new ApiError(
    `The ${service} service returned invalid data. Please try again.`,
    502,
  );
