import { createApi, fetchBaseQuery, type BaseQueryFn, type FetchArgs, type FetchBaseQueryError } from '@reduxjs/toolkit/query/react';
import { config } from '../config';
import { supabase } from './supabase';

// api-contract.md §5: plan calls get 60 s (the backend stops calling AI after 55 s); everything else 15 s.
const DEFAULT_TIMEOUT_MS = 15_000;
export const PLAN_TIMEOUT_MS = 60_000;

/** A failed backend call, in one shape for every screen. `code` is the contract's error code (§4). */
export interface BackendError {
  /** The HTTP status, or why there was none ('FETCH_ERROR': no connection; 'TIMEOUT_ERROR'). */
  status: number | 'FETCH_ERROR' | 'TIMEOUT_ERROR';
  code: string;
  /** The server's message (safe to show), or ours when there was no server answer. */
  message: string;
  /** Seconds, from a 429's Retry-After header. */
  retryAfter: number | null;
}

/** Sends the signed-in user's access token to the backend (which verifies it on every user endpoint). */
export async function prepareAuthHeaders(headers: Headers): Promise<Headers> {
  const { data } = await supabase.auth.getSession();
  if (data.session) {
    headers.set('Authorization', `Bearer ${data.session.access_token}`);
  }
  return headers;
}

const rawBaseQuery = fetchBaseQuery({ baseUrl: config.apiBaseUrl, prepareHeaders: prepareAuthHeaders, timeout: DEFAULT_TIMEOUT_MS });

type Envelope = { data: unknown; error: { code?: unknown; message?: unknown } | null };

function isEnvelope(body: unknown): body is Envelope {
  return typeof body === 'object' && body !== null && 'data' in body && 'error' in body;
}

const INTERNAL = (status: BackendError['status']): BackendError => ({
  status,
  code: 'internal_error',
  message: '',
  retryAfter: null,
});

function retryAfterSeconds(response: Response | undefined): number | null {
  const seconds = Number(response?.headers.get('Retry-After'));
  return Number.isFinite(seconds) && seconds > 0 ? seconds : null;
}

function toBackendError(error: FetchBaseQueryError, response: Response | undefined, cancelled: boolean): BackendError {
  if (error.status === 'FETCH_ERROR') {
    // React Native's fetch (whatwg-fetch) rejects every abort as "AbortError", so RTK can't tell its timeout
    // from no connection. An abort the caller didn't ask for can only be the timeout.
    const aborted = /AbortError|TimeoutError/.test(error.error);
    if (aborted && cancelled) {
      return { status: 'FETCH_ERROR', code: 'aborted', message: '', retryAfter: null };
    }
    if (aborted) {
      return { status: 'TIMEOUT_ERROR', code: 'timeout', message: '', retryAfter: null };
    }
    return { status: 'FETCH_ERROR', code: 'network_error', message: '', retryAfter: null };
  }
  if (error.status === 'TIMEOUT_ERROR') {
    return { status: 'TIMEOUT_ERROR', code: 'timeout', message: '', retryAfter: null };
  }
  if (typeof error.status !== 'number') {
    // PARSING_ERROR (an HTML error page) or CUSTOM_ERROR: not our envelope.
    return INTERNAL('originalStatus' in error ? error.originalStatus : 500);
  }
  const body = error.data;
  if (!isEnvelope(body) || !body.error || typeof body.error.code !== 'string') {
    return INTERNAL(error.status);
  }
  return {
    status: error.status,
    code: body.error.code,
    message: typeof body.error.message === 'string' ? body.error.message : '',
    retryAfter: retryAfterSeconds(response),
  };
}

/** The backend's `{data, error}` envelope, unwrapped: screens get the data, or one BackendError. */
export const backendBaseQuery: BaseQueryFn<string | FetchArgs, unknown, BackendError> = async (args, queryApi, extra) => {
  const result = await rawBaseQuery(args, queryApi, extra);
  if (result.error) {
    return { error: toBackendError(result.error, result.meta?.response, queryApi.signal.aborted) };
  }
  if (!isEnvelope(result.data)) {
    return { error: INTERNAL(result.meta?.response?.status ?? 500) }; // never treat a stray body as data
  }
  return { data: result.data.data };
};

/** One RTK Query API for the backend; features add endpoints with api.injectEndpoints. */
export const api = createApi({
  baseQuery: backendBaseQuery,
  tagTypes: ['Trips', 'Favourites', 'FavouritePlaces'],
  endpoints: () => ({}),
});
