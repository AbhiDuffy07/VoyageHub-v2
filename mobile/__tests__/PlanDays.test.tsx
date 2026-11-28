import { render, screen, userEvent, within } from '@testing-library/react-native';
import { PlanDays } from '../src/features/trips/PlanDays';
import type { PlanBlock, PlanDay } from '../src/services/backendTypes';

jest.mock('../src/services/openLink', () => ({ openLink: jest.fn() }));

const credit = { author: 'A. Writer', licence: 'CC BY-SA 4.0', licence_url: null, attribution: 'Photo: A. Writer, CC BY-SA 4.0', source_url: 'https://commons.example/a' };

const block = (overrides: Partial<PlanBlock> = {}): PlanBlock => ({
  id: 'b1',
  slot: 'morning',
  title: 'Amber Fort morning',
  intro: 'Start early to beat the heat.',
  minutes: 150,
  walk_km: 1.2,
  day_trip: false,
  note: null,
  note_from_ai: false,
  stops: [{ name: 'Amber Fort', lat: 26.98, long: 75.85, minutes_min: 90, minutes_max: 120, photo: null }],
  ...overrides,
});

const day = (overrides: Partial<PlanDay> = {}): PlanDay => ({
  day: 1,
  title: 'Forts and old streets',
  title_from_ai: false,
  free_day: false,
  minutes: 150,
  blocks: [block()],
  cost: null,
  date: null,
  ...overrides,
});

const sides = {
  resident: { currency: 'INR', low_minor: 120000, high_minor: 220000, complete: true },
  foreigner: { currency: 'INR', low_minor: 300000, high_minor: 500000, complete: true },
};

function renderDays(days: PlanDay[], provider = 'groq') {
  return render(<PlanDays days={days} disclaimer="Costs are approximate catalogue estimates." credits={[credit]} provider={provider} />);
}

describe('PlanDays', () => {
  test('shows day 1 first; tapping a tab shows that day', async () => {
    await renderDays([day(), day({ day: 2, title: 'Markets and sunset', blocks: [block({ id: 'b2', title: 'Bapu Bazaar' })] })]);

    expect(screen.getByText('Forts and old streets')).toBeOnTheScreen();
    expect(screen.queryByText('Markets and sunset')).toBeNull();

    await userEvent.setup().press(screen.getByRole('tab', { name: 'Day 2' }));

    expect(screen.getByText('Markets and sunset')).toBeOnTheScreen();
    expect(screen.getByText('Bapu Bazaar')).toBeOnTheScreen();
  });

  test('a dated trip puts the weekday date on each tab', async () => {
    await renderDays([day({ date: '2026-03-12' })]);

    expect(screen.getByRole('tab', { name: 'Day 1, Thu 12 Mar' })).toBeOnTheScreen();
  });

  test('tags only AI text as an AI suggestion', async () => {
    await renderDays([day({ title_from_ai: true, blocks: [block({ note: 'Go before 9 am.', note_from_ai: true }), block({ id: 'b2', note: 'Closed Mondays.', note_from_ai: false })] })]);

    expect(screen.getAllByText('AI suggestion')).toHaveLength(2); // the day title and the AI note, not the catalogue note
    expect(screen.getByText('Go before 9 am.')).toBeOnTheScreen();
    expect(screen.getByText('Closed Mondays.')).toBeOnTheScreen();
  });

  test('a catalogue day shows no AI tag at all', async () => {
    await renderDays([day()], 'rules');

    expect(screen.queryByText('AI suggestion')).toBeNull();
  });

  test('a rules plan says it was made from checked catalogue plans, and an AI plan does not', async () => {
    const { unmount } = await renderDays([day()], 'rules');
    expect(screen.getByText('Made from checked catalogue plans (AI not used)')).toBeOnTheScreen();
    await unmount();

    await renderDays([day()], 'groq');
    expect(screen.queryByText(/AI not used/)).toBeNull();
  });

  test('shows approximate costs for residents and foreign visitors as ranges', async () => {
    await renderDays([day({ cost: { label: 'estimate', ...sides } })]);

    expect(screen.getByText('Residents')).toBeOnTheScreen();
    expect(screen.getByText('Foreign visitors')).toBeOnTheScreen();
    expect(screen.getByText('₹1,200')).toBeOnTheScreen();
    expect(screen.getByText('₹2,200')).toBeOnTheScreen();
    expect(screen.getByText('₹5,000')).toBeOnTheScreen();
  });

  test('a missing side says "Cost not available", never zero', async () => {
    await renderDays([day({ cost: { label: 'estimate', resident: sides.resident, foreigner: null } })]);

    expect(screen.getByText('Cost not available')).toBeOnTheScreen();
    expect(screen.queryByText('₹0')).toBeNull();
  });

  test('an incomplete estimate says it may be incomplete', async () => {
    await renderDays([day({ cost: { label: 'estimate', resident: { ...sides.resident, complete: false }, foreigner: sides.foreigner } })]);

    expect(screen.getAllByText('May be incomplete')).toHaveLength(1);
  });

  test('a day with no cost data at all says so', async () => {
    await renderDays([day({ cost: null })]);

    expect(screen.getByText('Cost not available for this day')).toBeOnTheScreen();
  });

  test('a free day shows its title and says nothing is planned', async () => {
    await renderDays([day({ title: 'Free day', free_day: true, blocks: [], minutes: 0 })]);

    expect(screen.getByText('Free day')).toBeOnTheScreen();
    expect(screen.getByText('Nothing planned. This day is yours.')).toBeOnTheScreen();
  });

  test('numbers the stops that have a location and flags those that do not', async () => {
    await renderDays([
      day({
        blocks: [
          block({
            stops: [
              { name: 'Amber Fort', lat: 26.98, long: 75.85, minutes_min: 90, minutes_max: 120, photo: null },
              { name: 'Hidden stepwell', lat: null, long: null, minutes_min: null, minutes_max: null, photo: null },
              { name: 'Jal Mahal', lat: 26.95, long: 75.84, minutes_min: 30, minutes_max: 30, photo: null },
            ],
          }),
        ],
      }),
    ]);

    const [amber, stepwell, jalMahal] = screen.getAllByTestId('stop-ring');
    expect(within(amber).getByText('1')).toBeOnTheScreen();
    expect(within(stepwell).queryByText(/\d/)).toBeNull();
    expect(within(jalMahal).getByText('2')).toBeOnTheScreen(); // the second located stop, not the third
    expect(screen.getByLabelText('No location yet')).toBeOnTheScreen();
    expect(screen.getByText('1 stop has no location yet.')).toBeOnTheScreen();
    expect(screen.getByText('90–120 min')).toBeOnTheScreen();
    expect(screen.getByText('30 min')).toBeOnTheScreen();
  });

  test('shows the slot and duration of each block', async () => {
    await renderDays([day()]);

    expect(screen.getByText('Morning · 2 h 30 min')).toBeOnTheScreen();
  });

  test('ends with the disclaimer and every credit', async () => {
    await renderDays([day()]);

    expect(screen.getByText('Costs are approximate catalogue estimates.')).toBeOnTheScreen();
    expect(screen.getByText('Photo: A. Writer, CC BY-SA 4.0')).toBeOnTheScreen();
  });
});
