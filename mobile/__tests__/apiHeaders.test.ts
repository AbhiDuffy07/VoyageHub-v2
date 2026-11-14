import { prepareAuthHeaders } from '../src/services/api';
import { supabase } from '../src/services/supabase';

jest.mock('../src/services/supabase', () => ({
  supabase: { auth: { getSession: jest.fn() } },
}));

const getSession = supabase.auth.getSession as unknown as jest.Mock;

describe('prepareAuthHeaders', () => {
  test('adds the access token as a Bearer header when signed in', async () => {
    getSession.mockResolvedValue({ data: { session: { access_token: 'tok' } } });

    const headers = await prepareAuthHeaders(new Headers());

    expect(headers.get('Authorization')).toBe('Bearer tok');
  });

  test('sends no Authorization header when signed out', async () => {
    getSession.mockResolvedValue({ data: { session: null } });

    const headers = await prepareAuthHeaders(new Headers());

    expect(headers.has('Authorization')).toBe(false);
  });
});
