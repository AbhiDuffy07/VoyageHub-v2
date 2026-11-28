import type { PlanBlock, PlanDay, PlanDraft, TripDetail } from '../src/services/backendTypes';

export const block = (overrides: Partial<PlanBlock> = {}): PlanBlock => ({
  id: 'jaipur-amber-am',
  slot: 'morning',
  title: 'Amber Fort morning',
  intro: 'Start early to beat the heat.',
  minutes: 150,
  walk_km: 1.2,
  day_trip: false,
  note: 'Go before 9 am.',
  note_from_ai: true,
  stops: [{ name: 'Amber Fort', lat: 26.98, long: 75.85, minutes_min: 90, minutes_max: 120, photo: null }],
  ...overrides,
});

export const planDay = (overrides: Partial<PlanDay> = {}): PlanDay => ({
  day: 1,
  title: 'Forts and old streets',
  title_from_ai: true,
  free_day: false,
  minutes: 150,
  blocks: [block()],
  cost: null,
  ...overrides,
});

export const credit = {
  author: 'A. Writer',
  licence: 'CC BY-SA 4.0', licence_url: null,
  attribution: 'Photo: A. Writer, CC BY-SA 4.0',
  source_url: 'https://commons.example/a',
};

export const draftFixture = (overrides: Partial<PlanDraft> = {}): PlanDraft => ({
  city: { slug: 'jaipur', title: 'Jaipur', version: 'v1', timezone: 'Asia/Kolkata', hero: null },
  days: [planDay(), planDay({ day: 2, title: 'Markets', title_from_ai: false, blocks: [block({ id: 'b2', note: null, note_from_ai: false })] })],
  disclaimer: 'Costs are approximate catalogue estimates.',
  credits: [credit],
  // The real draft also carries fallback_reason (null when the AI answered), which Save must not send back.
  generated_by: { provider: 'groq', prompt_version: 'v3', fallback_reason: null },
  ...overrides,
});

export const tripFixture = (overrides: Partial<TripDetail['trip']> = {}, days: PlanDay[] = [planDay({ date: '2099-03-12' })]): TripDetail => ({
  trip: {
    id: 'trip-1',
    city_slug: 'jaipur',
    title: 'Jaipur: 3 days',
    days: 3,
    start_date: '2099-03-12',
    end_date: '2099-03-14',
    travellers: 2,
    budget_minor: 2500000,
    budget_currency: 'INR',
    pace: 'standard',
    created_at: '2026-11-27T10:00:00Z',
    interests: ['food'],
    origin_code: null,
    catalogue_version: 'v1',
    generated_by: { provider: 'groq', prompt_version: 'v3' },
    ...overrides,
  },
  days,
  disclaimer: 'Costs are approximate catalogue estimates.',
  credits: [credit],
});
