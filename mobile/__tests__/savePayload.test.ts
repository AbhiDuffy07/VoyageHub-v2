import { newIdempotencyKey, toSavedPlan } from '../src/features/planner/savePayload';
import type { PlanDay } from '../src/services/backendTypes';

const block = (id: string, note: string | null, noteFromAi: boolean) => ({
  id,
  slot: 'morning',
  title: 'Old city walk',
  intro: 'Catalogue intro',
  minutes: 120,
  walk_km: 1.2,
  day_trip: false,
  note,
  note_from_ai: noteFromAi,
  stops: [],
});

const day = (overrides: Partial<PlanDay>): PlanDay => ({
  day: 1,
  title: 'Day title',
  title_from_ai: false,
  free_day: false,
  minutes: 120,
  blocks: [],
  cost: null,
  ...overrides,
});

describe('toSavedPlan', () => {
  test('sends only block ids and AI text, never catalogue facts', () => {
    const saved = toSavedPlan([day({ title: 'Forts and food', title_from_ai: true, blocks: [block('b1', 'Go early', true)] })]);

    expect(saved).toEqual({ days: [{ title: 'Forts and food', blocks: [{ id: 'b1', note: 'Go early' }] }] });
  });

  test('a catalogue title or note is not sent: the server rebuilds it', () => {
    const saved = toSavedPlan([day({ title: 'Jaipur day 1', title_from_ai: false, blocks: [block('b1', 'Catalogue note', false)] })]);

    expect(saved.days[0]).toEqual({ title: null, blocks: [{ id: 'b1', note: null }] });
  });

  test('keeps day order and a free day with no blocks', () => {
    const saved = toSavedPlan([day({ day: 1, blocks: [block('a', null, false)] }), day({ day: 2, free_day: true })]);

    expect(saved.days.map(d => d.blocks.length)).toEqual([1, 0]);
  });
});

describe('newIdempotencyKey', () => {
  test('is a UUID v4 and differs each time', () => {
    const first = newIdempotencyKey();

    expect(first).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(newIdempotencyKey()).not.toBe(first);
  });
});
