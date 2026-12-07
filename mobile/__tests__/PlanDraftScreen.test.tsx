import { act, cleanup, fireEvent, render, screen, userEvent, waitFor } from '@testing-library/react-native';
import { Provider } from 'react-redux';
import { PlanDraftScreen } from '../src/features/planner/PlanDraftScreen';
import type { PlanDraftRequest } from '../src/services/backendTypes';
import type { PlanSettings } from '../src/navigation/types';
import { makeAppStore, mockApp, teardownAppStores } from '../testing/appHarness';
import { fail, ok } from '../testing/backendFetch';
import { draftFixture } from '../testing/planFixtures';
import index from './fixtures/index.json';

const navigation = { navigate: jest.fn(), replace: jest.fn(), goBack: jest.fn() };
const CATALOGUE = { 'v1/index.json': { status: 200, body: index } };
const request: PlanDraftRequest = { city: 'jaipur', days: 2, pace: 'standard', interests: ['food'] };
const settings: PlanSettings = { travellers: 2, budgetMinor: 2500000, currency: 'INR', startDate: null };

async function renderDraft(backend: Parameters<typeof mockApp>[0], overrides: { settings?: PlanSettings } = {}) {
  const mock = mockApp(backend, CATALOGUE);
  const store = makeAppStore(true);
  await render(
    <Provider store={store}>
      <PlanDraftScreen
        navigation={navigation as never}
        route={{ key: 'd', name: 'PlanDraft', params: { request, cityTitle: 'Jaipur', settings: overrides.settings ?? settings } }}
      />
    </Provider>,
  );
  return mock;
}

const draftRequests = (mock: { requests: () => Request[] }) => mock.requests().filter(r => r.url.endsWith('/v1/plans/draft'));
const saveRequests = (mock: { requests: () => Request[] }) => mock.requests().filter(r => r.method === 'POST' && r.url.endsWith('/v1/plans'));

beforeEach(() => {
  Object.values(navigation).forEach(fn => fn.mockReset());
});

afterEach(async () => {
  await cleanup();
});
afterAll(teardownAppStores);

describe('PlanDraftScreen: generating', () => {
  test('asks for the draft once, with only the four planning inputs', async () => {
    const mock = await renderDraft({ 'POST /v1/plans/draft': ok(draftFixture()) });

    await screen.findByText('Day 1 · Forts and old streets');

    expect(draftRequests(mock)).toHaveLength(1);
    expect(await draftRequests(mock)[0].json()).toEqual(request);
  });

  test('while waiting, says what is being drafted, the steps, and offers "Stop drafting"', async () => {
    await renderDraft({ 'POST /v1/plans/draft': () => new Promise(() => {}) });

    expect(await screen.findByText('Drafting your 2 days in Jaipur')).toBeOnTheScreen();
    expect(screen.getByLabelText('Now: Looking through Jaipur places')).toBeOnTheScreen();
    expect(screen.getByLabelText('Next: Matching your interests: food')).toBeOnTheScreen();
    // The budget figure is the user's own, with Indian grouping.
    expect(screen.getByLabelText('Next: Adding prices to compare with your ₹25,000 for 2 people')).toBeOnTheScreen();
    expect(screen.getByText('Leaving this screen stops the draft. Nothing is saved until you tap Save trip.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Stop drafting' })).toBeOnTheScreen();
  });

  test('"Stop drafting" stops the request and goes back without showing an error', async () => {
    let aborted = false;
    await renderDraft({
      'POST /v1/plans/draft': r =>
        new Promise((_resolve, reject) =>
          r.signal.addEventListener('abort', () => {
            aborted = true;
            reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
          }),
        ),
    });

    await userEvent.setup().press(await screen.findByRole('button', { name: 'Stop drafting' }));

    await waitFor(() => expect(aborted).toBe(true));
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('PlanDraftScreen: errors', () => {
  test.each([
    ['plan_limit_reached', 429, "You've reached today's plan limit."],
    ['rate_limited', 429, 'Too many requests. Wait a moment and try again.'],
    ['plan_invalid', 502, 'We could not build a reliable plan. Try again.'],
    ['ai_unavailable', 503, 'Plan generation is not available right now. Try again later.'],
    ['destination_not_available', 422, 'Not in VoyageHub yet.'],
  ])('%s shows the contract copy, and "Try again" sends exactly one more request', async (code, status, copy) => {
    const mock = await renderDraft({ 'POST /v1/plans/draft': fail(status, code) });

    expect(await screen.findByText(copy)).toBeOnTheScreen();
    expect(draftRequests(mock)).toHaveLength(1);

    await userEvent.setup().press(screen.getByRole('button', { name: 'Try again' }));

    await waitFor(() => expect(draftRequests(mock)).toHaveLength(2));
    await screen.findByText(copy);
    expect(draftRequests(mock)).toHaveLength(2);
  });

  test.each([
    ['the request times out (React Native reports it as AbortError)', () => { throw Object.assign(new Error('Aborted'), { name: 'AbortError' }); }, 'This is taking too long. Try again.'],
    ['the connection is lost', () => { throw new TypeError('Network request failed'); }, 'No connection. Check your internet and try again.'],
  ])('when %s, the screen stays and offers "Try again" (never a silent exit)', async (_name, route, copy) => {
    await renderDraft({ 'POST /v1/plans/draft': route });

    expect(await screen.findByText(copy)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeOnTheScreen();
    expect(navigation.goBack).not.toHaveBeenCalled();
    expect(navigation.navigate).not.toHaveBeenCalled();
  });

  test('an HTML error page from a proxy (a 502 that is not our envelope) is an error with "Try again", not a blank exit', async () => {
    await renderDraft({ 'POST /v1/plans/draft': { status: 502, rawBody: '<html>Bad gateway</html>' } });

    expect(await screen.findByText('Something went wrong. Try again.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeOnTheScreen();
  });

  test('an ended session offers sign-in instead of a retry', async () => {
    await renderDraft({ 'POST /v1/plans/draft': fail(401, 'unauthorized') });

    expect(await screen.findByText('Your session has ended. Sign in again.')).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByRole('button', { name: 'Sign in' }));

    expect(navigation.navigate).toHaveBeenCalledWith('Login');
  });
});

describe('PlanDraftScreen: the draft', () => {
  test('shows the trip header with the settings, the timeline and Save trip', async () => {
    await renderDraft({ 'POST /v1/plans/draft': ok(draftFixture()) });

    expect(await screen.findByText('Jaipur: 2 days')).toBeOnTheScreen();
    expect(screen.getByLabelText('2 days · no dates yet')).toBeOnTheScreen();
    expect(screen.getByLabelText('2 travellers')).toBeOnTheScreen();
    expect(screen.getByText('₹25,000')).toBeOnTheScreen();
    expect(screen.getByText('Day 1 · Forts and old streets')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Save trip' })).toBeOnTheScreen();
  });

  test('a start date puts dates on the header and on each day tab', async () => {
    await renderDraft({ 'POST /v1/plans/draft': ok(draftFixture()) }, { settings: { ...settings, startDate: '2099-03-12' } });

    expect(await screen.findByLabelText('Dates: 12–13 Mar 2099')).toBeOnTheScreen();
    expect(screen.getByRole('tab', { name: 'Day 2, Fri 13 Mar' })).toBeOnTheScreen();
  });
});

describe('PlanDraftScreen: saving', () => {
  test('sends only the choices and the settings with an Idempotency-Key, then opens the trip', async () => {
    const mock = await renderDraft({
      'POST /v1/plans/draft': ok(draftFixture()),
      'POST /v1/plans': ok({ trip_id: 'trip-9' }, 201),
    });

    await userEvent.setup().press(await screen.findByRole('button', { name: 'Save trip' }));

    await waitFor(() => expect(navigation.replace).toHaveBeenCalledWith('Trip', { tripId: 'trip-9' }));
    const [saved] = saveRequests(mock);
    expect(saved.headers.get('idempotency-key')).toMatch(/^[0-9a-f-]{36}$/);
    expect(await saved.json()).toEqual({
      city: 'jaipur',
      days: 2,
      pace: 'standard',
      interests: ['food'],
      plan: {
        days: [
          { title: 'Forts and old streets', blocks: [{ id: 'jaipur-amber-am', note: 'Go before 9 am.' }] },
          { title: null, blocks: [{ id: 'b2', note: null }] },
        ],
      },
      generated_by: { provider: 'groq', prompt_version: 'v3' },
      travellers: 2,
      budget_minor: 2500000,
      budget_currency: 'INR',
    });
  });

  test('two taps in the same instant send one save', async () => {
    let answer: (r: ReturnType<typeof ok>) => void = () => {};
    const mock = await renderDraft({
      'POST /v1/plans/draft': ok(draftFixture()),
      'POST /v1/plans': () => new Promise(resolve => (answer = resolve)),
    });
    const save = await screen.findByRole('button', { name: 'Save trip' });

    // Both taps inside one act: the second lands before the first has re-rendered the button as busy.
    await act(async () => {
      fireEvent.press(save);
      fireEvent.press(save);
    });

    await waitFor(() => expect(saveRequests(mock)).toHaveLength(1));
    answer(ok({ trip_id: 'once' }, 201));
    await waitFor(() => expect(navigation.replace).toHaveBeenCalledWith('Trip', { tripId: 'once' }));
    expect(saveRequests(mock)).toHaveLength(1);
  });

  test('a trip with a start date sends it as a calendar day', async () => {
    const mock = await renderDraft(
      { 'POST /v1/plans/draft': ok(draftFixture()), 'POST /v1/plans': ok({ trip_id: 't' }, 201) },
      { settings: { ...settings, startDate: '2099-03-12' } },
    );

    await userEvent.setup().press(await screen.findByRole('button', { name: 'Save trip' }));

    await waitFor(() => expect(saveRequests(mock)).toHaveLength(1));
    expect((await saveRequests(mock)[0].json()).start_date).toBe('2099-03-12');
  });

  test('a retry after a failed save reuses the same Idempotency-Key, so nothing is saved twice', async () => {
    let calls = 0;
    const mock = await renderDraft({
      'POST /v1/plans/draft': ok(draftFixture()),
      'POST /v1/plans': () => (++calls === 1 ? fail(503, 'service_unavailable') : ok({ trip_id: 't2' }, 201)),
    });
    const user = userEvent.setup();

    await user.press(await screen.findByRole('button', { name: 'Save trip' }));
    expect(await screen.findByText('This is not available right now. Try again later.')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Save trip' }));

    await waitFor(() => expect(navigation.replace).toHaveBeenCalledWith('Trip', { tripId: 't2' }));
    const keys = saveRequests(mock).map(r => r.headers.get('idempotency-key'));
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBe(keys[1]);
  });

  test.each([
    ['plan_rejected', 422, 'This plan no longer matches the catalogue. Make a new draft.'],
    ['trip_limit_reached', 409, 'Delete some trips to save a new one.'],
  ])('%s shows the contract copy and stays on the draft', async (code, status, copy) => {
    await renderDraft({ 'POST /v1/plans/draft': ok(draftFixture()), 'POST /v1/plans': fail(status, code) });

    await userEvent.setup().press(await screen.findByRole('button', { name: 'Save trip' }));

    expect(await screen.findByText(copy)).toBeOnTheScreen();
    expect(navigation.replace).not.toHaveBeenCalled();
  });
});
