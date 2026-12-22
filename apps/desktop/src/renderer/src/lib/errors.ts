interface ValidationError extends Error {
  issues: { path: (string | number)[]; message: string }[];
}

function isValidationError(error: unknown): error is ValidationError {
  return error instanceof Error && error.name === 'ZodError' && Array.isArray((error as Partial<ValidationError>).issues);
}

export interface UserError {
  title: string;
  detail: string;
}

/**
 * Turns anything thrown by the API boundary into something safe to show.
 * Messages that come back over IPC are kept as collapsible technical detail only.
 */
export function toUserError(error: unknown): UserError {
  // Contract validation errors are Zod errors; detect them structurally so the renderer needs no direct zod import.
  if (isValidationError(error)) {
    return { title: 'The data was not in the expected format', detail: error.issues.map((i) => `${i.path.join('.') || 'value'}: ${i.message}`).join('\n') };
  }
  if (error instanceof Error) return { title: 'Something went wrong', detail: error.message };
  return { title: 'Something went wrong', detail: String(error) };
}

export function toError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error));
}
