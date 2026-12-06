import { cleanup, render, screen, userEvent, within } from '@testing-library/react-native';
import { Provider } from 'react-redux';
import { PlanDays } from '../src/features/trips/PlanDays';
import type { PlanBlock, PlanDay } from '../src/services/backendTypes';
import { openLink } from '../src/services/openLink';
import { makeAppStore, mockApp, teardownAppStores } from '../testing/appHarness';
import { fail, ok, type BackendRoute } from '../testing/backendFetch';
import jaipur from './fixtures/city-jaipur.json';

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
  stops: [
    { name: 'Amber Fort', lat: 26.985, long: 75.851, minutes_min: 90, minutes_max: 120, photo: null },
    { name: 'Jal Mahal', lat: 26.953, long: 75.846, minutes_min: 30, minutes_max: 30, photo: null },
  ],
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

const WEATHER = {
  days: [{ date: '2099-03-12', mode: 'typical', temp_max_c: 31.6, temp_min_c: 17.2, condition: 'clear' }],
  attribution: { text: 'Weather data by Open-Meteo.com', url: 'https://open-meteo.com/', licence: 'CC BY 4.0', licence_url: 'https://creativecommons.org/licenses/by/4.0/', note: 'Typical values are averages.' },
};
const WEATHER_ROUTE = 'GET /v1/weather?lat=26.9850&lon=75.8510&dates=2099-03-12';

async function renderDays(days: PlanDay[], { provider = 'groq', backend = {} as Record<string, BackendRoute>, saved = [] as string[] } = {}) {
  const mock = mockApp(
    { 'GET /v1/favourite-places': ok({ places: saved.map(key => ({ city_slug: 'jaipur', place_key: key, wikidata_qid: null, place_name: key, created_at: '2026-11-01T10:00:00Z' })) }), ...backend },
    { 'v1/cities/jaipur.json': { status: 200, body: jaipur } },
  );
  await render(
    <Provider store={makeAppStore(true)}>
      <PlanDays
        days={days}
        disclaimer="Costs are approximate catalogue estimates."
        credits={[credit]}
        provider={provider}
        citySlug="jaipur"
        countryIso="IN"
        travellers={2}
        budgetMinor={2500000}
        budgetCurrency="INR"
      />
    </Provider>,
  );
  return mock;
}

afterEach(async () => {
  await cleanup();
});
afterAll(teardownAppStores);

describe('PlanDays', () => {
  test('shows day 1 first; tapping a tab shows that day', async () => {
    await renderDays([day(), day({ day: 2, title: 'Markets and sunset', blocks: [block({ id: 'b2', title: 'Bapu Bazaar' })] })]);

    expect(screen.getByText('Day 1 · Forts and old streets')).toBeOnTheScreen();
    expect(screen.queryByText('Day 2 · Markets and sunset')).toBeNull();

    await userEvent.setup().press(screen.getByRole('tab', { name: 'Day 2' }));

    expect(screen.getByText('Day 2 · Markets and sunset')).toBeOnTheScreen();
    expect(screen.getByText('Morning · Bapu Bazaar')).toBeOnTheScreen();
  });

  test('the day summary counts stops and the walk from coordinates', async () => {
    await renderDays([day()]);

    // About 3.6 km apart in a straight line: × 1.3 is more than a walk, so no "on foot" distance.
    expect(screen.getByText('2 stops')).toBeOnTheScreen();
    expect(screen.getByText(/km apart, too far to walk/)).toBeOnTheScreen();
  });

  test('every stop of an AI plan is an AI suggestion, unless the user saved that place', async () => {
    await renderDays([day()], { saved: ['see:amber-fort'] });

    expect(await screen.findByLabelText('From your saved places')).toBeOnTheScreen();
    expect(screen.getAllByLabelText('AI suggestion')).toHaveLength(1); // Jal Mahal only
  });

  test('a catalogue (rules) plan shows no AI tag at all, and says AI was not used', async () => {
    await renderDays([day({ title_from_ai: false })], { provider: 'rules' });

    expect(screen.queryByLabelText('AI suggestion')).toBeNull();
    expect(screen.getByText('Made from checked catalogue plans (AI not used)')).toBeOnTheScreen();
  });

  test('an AI note keeps its tag; a catalogue note has none', async () => {
    await renderDays([day({ blocks: [block({ note: 'Go before 9 am.', note_from_ai: true, stops: [] }), block({ id: 'b2', note: 'Closed Mondays.', stops: [] })] })], {
      provider: 'rules',
    });

    expect(screen.getAllByLabelText('AI suggestion')).toHaveLength(1);
    expect(screen.getByText('Closed Mondays.')).toBeOnTheScreen();
  });

  test('a dated trip gets a weather chip, the caption and the linked Open-Meteo credit', async () => {
    await renderDays([day({ date: '2099-03-12' })], { backend: { [WEATHER_ROUTE]: ok(WEATHER) } });

    expect(await screen.findByText('Typical weather for these dates (average of past years)')).toBeOnTheScreen();
    expect(screen.getByRole('tab', { name: 'Day 1, Thu 12 Mar, typical: Clear, high 32°, low 17°' })).toBeOnTheScreen();

    await userEvent.setup().press(screen.getByRole('link', { name: 'Weather data by Open-Meteo.com, opens the website' }));
    expect(openLink).toHaveBeenCalledWith('https://open-meteo.com/');
  });

  test('when the weather fails there is no chip and no caption, and the plan still shows', async () => {
    await renderDays([day({ date: '2099-03-12' })], { backend: { [WEATHER_ROUTE]: fail(502, 'upstream_unavailable') } });

    expect(screen.getByText('Day 1 · Forts and old streets')).toBeOnTheScreen();
    expect(screen.queryByText(/Typical weather/)).toBeNull();
    expect(screen.queryByTestId('weather-2099-03-12')).toBeNull();
  });

  test('an undated trip asks for no weather', async () => {
    const mock = await renderDays([day()]);

    await screen.findByText('Day 1 · Forts and old streets');
    expect(mock.requests().filter(r => r.url.includes('/v1/weather'))).toHaveLength(0);
  });

  test('the route map links out to walking directions', async () => {
    await renderDays([day()]);

    await userEvent.setup().press(screen.getByRole('link', { name: 'Open map: walking directions in Google Maps' }));

    expect(openLink).toHaveBeenCalledWith(expect.stringMatching(/^https:\/\/www\.google\.com\/maps\/dir\/\?api=1&origin=26\.985,75\.851&destination=26\.953,75\.846/));
  });

  test('a free day says nothing is planned', async () => {
    await renderDays([day({ title: 'Free day', free_day: true, blocks: [], minutes: 0 })]);

    expect(screen.getByText('Nothing planned. This day is yours.')).toBeOnTheScreen();
  });

  test('numbers the stops that have a location, flags those that do not, and shows the time at each', async () => {
    await renderDays([
      day({
        blocks: [
          block({
            stops: [
              { name: 'Amber Fort', lat: 26.985, long: 75.851, minutes_min: 90, minutes_max: 120, photo: null },
              { name: 'Hidden stepwell', lat: null, long: null, minutes_min: null, minutes_max: null, photo: null },
              { name: 'Jal Mahal', lat: 26.953, long: 75.846, minutes_min: 30, minutes_max: 30, photo: null },
            ],
          }),
        ],
      }),
    ]);

    const [amber, stepwell, jalMahal] = screen.getAllByTestId('stop-ring');
    expect(within(amber).getByText('1')).toBeOnTheScreen();
    expect(within(stepwell).queryByText(/\d/)).toBeNull();
    expect(within(jalMahal).getByText('2')).toBeOnTheScreen(); // the second located stop, not the third
    expect(screen.getByText(/1 without a location/)).toBeOnTheScreen();
    expect(screen.getByText(/90–120 min/)).toBeOnTheScreen();
  });

  test('ends with the budget card, the disclaimer and every credit', async () => {
    await renderDays([day()]);

    expect(screen.getByTestId('budget-card')).toBeOnTheScreen();
    expect(screen.getByText('Costs are approximate catalogue estimates.')).toBeOnTheScreen();
    expect(screen.getByText('Photo: A. Writer, CC BY-SA 4.0')).toBeOnTheScreen();
  });
});
