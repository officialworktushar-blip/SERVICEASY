export type ErrorDetailField = 'message' | 'code' | 'details' | 'hint' | 'statusCode' | 'name';

type ErrorLike = {
  message?: unknown;
  code?: unknown;
  details?: unknown;
  hint?: unknown;
  statusCode?: unknown;
  name?: unknown;
};

function hasErrorField(error: unknown, field: ErrorDetailField): error is ErrorLike {
  return typeof error === 'object' && error !== null && field in error;
}

export function errorFieldValue(error: unknown, field: ErrorDetailField): string | null {
  if (!hasErrorField(error, field)) return null;
  const value = error[field];
  if (value === undefined || value === null) return null;
  return String(value);
}
