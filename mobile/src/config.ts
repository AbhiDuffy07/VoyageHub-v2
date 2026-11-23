// Build config lives in mobile/env.json (gitignored; copy env.example.json). Metro bundles the file,
// so a changed value needs a new build. All values are public by design (the Supabase key is the
// publishable one, the Google value is a client ID, not a secret); real secrets never come into the app (CLAUDE.md).
const REQUIRED_KEYS = ['API_BASE_URL', 'CATALOGUE_BASE_URL', 'SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY'] as const;

export interface AppConfig {
  apiBaseUrl: string;
  catalogueBaseUrl: string;
  supabaseUrl: string;
  supabasePublishableKey: string;
  /** Google OAuth "Web application" client ID. Optional: null turns Google sign-in off. */
  googleWebClientId: string | null;
}

/** Validates the raw env.json content and names every missing value at once. */
export function readConfig(raw: unknown): AppConfig {
  if (typeof raw !== 'object' || raw === null) {
    throw new Error('mobile/env.json must be a JSON object. Copy env.example.json to env.json and fill it in.');
  }
  const values = raw as Record<string, unknown>;
  const missing = REQUIRED_KEYS.filter(key => typeof values[key] !== 'string' || values[key].trim() === '');
  if (missing.length > 0) {
    throw new Error(`mobile/env.json is missing: ${missing.join(', ')}. See env.example.json.`);
  }
  const text = (key: (typeof REQUIRED_KEYS)[number]) => (values[key] as string).trim();
  const googleWebClientId = typeof values.GOOGLE_WEB_CLIENT_ID === 'string' ? values.GOOGLE_WEB_CLIENT_ID.trim() : '';
  return {
    apiBaseUrl: text('API_BASE_URL'),
    catalogueBaseUrl: text('CATALOGUE_BASE_URL'),
    supabaseUrl: text('SUPABASE_URL'),
    supabasePublishableKey: text('SUPABASE_PUBLISHABLE_KEY'),
    googleWebClientId: googleWebClientId || null,
  };
}

// `require` (not `import`) so type-check and lint still pass on a fresh clone before env.json exists.
export const config = readConfig(require('../env.json'));
