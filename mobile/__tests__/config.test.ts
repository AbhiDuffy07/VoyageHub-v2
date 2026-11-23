import { readConfig } from '../src/config';

const valid = {
  API_BASE_URL: 'http://10.0.2.2:8000',
  CATALOGUE_BASE_URL: 'https://example.pages.dev',
  SUPABASE_URL: 'https://abc.supabase.co',
  SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_x',
};

describe('readConfig', () => {
  test('returns the four values under camelCase names', () => {
    expect(readConfig(valid)).toEqual({
      apiBaseUrl: 'http://10.0.2.2:8000',
      catalogueBaseUrl: 'https://example.pages.dev',
      supabaseUrl: 'https://abc.supabase.co',
      supabasePublishableKey: 'sb_publishable_x',
    });
  });

  test('names every missing or empty value in one error', () => {
    const raw = { ...valid, SUPABASE_URL: '', SUPABASE_PUBLISHABLE_KEY: undefined };

    expect(() => readConfig(raw)).toThrow(/SUPABASE_URL.*SUPABASE_PUBLISHABLE_KEY/);
  });

  test('rejects a file that is not an object', () => {
    expect(() => readConfig(null)).toThrow(/env\.json/);
  });
});
