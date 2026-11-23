import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';
import { config } from '../config';
import { supabase } from './supabase';

/** Sends the signed-in user's access token to the backend (which verifies it on every user endpoint). */
export async function prepareAuthHeaders(headers: Headers): Promise<Headers> {
  const { data } = await supabase.auth.getSession();
  if (data.session) {
    headers.set('Authorization', `Bearer ${data.session.access_token}`);
  }
  return headers;
}

/** One RTK Query API for the backend; features add endpoints with api.injectEndpoints. */
export const api = createApi({
  baseQuery: fetchBaseQuery({ baseUrl: config.apiBaseUrl, prepareHeaders: prepareAuthHeaders }),
  endpoints: () => ({}),
});
