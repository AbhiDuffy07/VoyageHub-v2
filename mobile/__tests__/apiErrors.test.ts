import { errorMessage, isAborted, isUnauthorized } from '../src/services/apiErrors';
import type { BackendError } from '../src/services/api';

const error = (code: string, status: BackendError['status'] = 400, message = 'Server words.'): BackendError => ({
  status,
  code,
  message,
  retryAfter: null,
});

describe('errorMessage', () => {
  test("uses the app's own words for a code the contract lists", () => {
    expect(errorMessage(error('plan_limit_reached', 429))).toBe("You've reached today's plan limit.");
    expect(errorMessage(error('trip_limit_reached', 409))).toBe('Delete some trips to save a new one.');
    expect(errorMessage(error('plan_rejected', 422))).toBe('This plan no longer matches the catalogue. Make a new draft.');
  });

  test("says plainly when there's no connection or the request took too long", () => {
    expect(errorMessage(error('network_error', 'FETCH_ERROR'))).toBe('No connection. Check your internet and try again.');
    expect(errorMessage(error('timeout', 'TIMEOUT_ERROR'))).toBe('This is taking too long. Try again.');
  });

  test("falls back to the server's message for a code the app has no words for", () => {
    expect(errorMessage(error('something_new', 400, 'A safe server message.'))).toBe('A safe server message.');
  });

  test('never shows an empty message', () => {
    expect(errorMessage(error('something_new', 500, ''))).toBe('Something went wrong. Try again.');
    expect(errorMessage(undefined)).toBe('Something went wrong. Try again.');
  });

  test("gives the general message for an error that isn't from the backend, never its raw text", () => {
    expect(errorMessage({ name: 'Error', message: 'internal stack detail' })).toBe('Something went wrong. Try again.');
  });
});

describe('isAborted', () => {
  test('is true for a request the caller cancelled, false for real failures', () => {
    expect(isAborted({ name: 'AbortError', message: 'Aborted' })).toBe(true);
    expect(isAborted({ status: 503, code: 'service_unavailable', message: '', retryAfter: null })).toBe(false);
    expect(isAborted({ name: 'Error', message: 'boom' })).toBe(false);
    expect(isAborted(undefined)).toBe(false);
  });
});

describe('isUnauthorized', () => {
  test('is true only for a 401', () => {
    expect(isUnauthorized(error('unauthorized', 401))).toBe(true);
    expect(isUnauthorized(error('not_found', 404))).toBe(false);
    expect(isUnauthorized(undefined)).toBe(false);
  });
});
