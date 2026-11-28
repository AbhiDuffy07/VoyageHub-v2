import type { BackendError } from './api';

const FALLBACK = 'Something went wrong. Try again.';

// The screen copy from api-contract.md §4, plus the two failures that have no server answer.
const MESSAGES: Record<string, string> = {
  network_error: 'No connection. Check your internet and try again.',
  timeout: 'This is taking too long. Try again.',
  unauthorized: 'Your session has ended. Sign in again.',
  forbidden: "You can't do that on this trip.",
  not_found: 'This trip no longer exists.',
  generation_in_progress: "We're still building your last plan.",
  trip_limit_reached: 'Delete some trips to save a new one.',
  plan_rejected: 'This plan no longer matches the catalogue. Make a new draft.',
  destination_not_available: 'Not in VoyageHub yet.',
  plan_limit_reached: "You've reached today's plan limit.",
  rate_limited: 'Too many requests. Wait a moment and try again.',
  plan_invalid: 'We could not build a reliable plan. Try again.',
  ai_unavailable: 'Plan generation is not available right now. Try again later.',
  catalogue_unavailable: "The catalogue can't be read right now. Try again later.",
  account_delete_unconfirmed: "We couldn't confirm the deletion. Sign in again to check.",
  account_delete_failed: 'Nothing was deleted. Try again.',
  service_unavailable: 'This is not available right now. Try again later.',
};

/** A mutation's error is a BackendError, or RTK's SerializedError when something threw in the app. */
export function isBackendError(error: unknown): error is BackendError {
  return typeof error === 'object' && error !== null && 'code' in error && 'status' in error && 'retryAfter' in error;
}

/** Words for a failed backend call: the app's own copy for known codes, else the server's safe message. */
export function errorMessage(error: unknown): string {
  if (!isBackendError(error)) {
    return FALLBACK; // never an app error's raw text
  }
  return MESSAGES[error.code] ?? (error.message || FALLBACK);
}

export function errorCode(error: unknown): string | null {
  return isBackendError(error) ? error.code : null;
}

/** A call the screen cancelled itself (RTK's `.abort()`): not a failure, so nothing is shown for it. */
export function isAborted(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'name' in error && error.name === 'AbortError';
}

export function isUnauthorized(error: unknown): boolean {
  return isBackendError(error) && error.status === 401;
}
