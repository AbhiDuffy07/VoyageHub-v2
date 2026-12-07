import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { act, cleanup, fireEvent, render, screen, userEvent } from '@testing-library/react-native';
import { BackHandler } from 'react-native';
import { Provider } from 'react-redux';
import { PlannerScreen } from '../src/features/planner/PlannerScreen';
import { chooseHomeCurrency } from '../src/features/profile/preferences';
import { makeAppStore, mockApp, teardownAppStores } from '../testing/appHarness';
import jaipur from './fixtures/city-jaipur.json';
import index from './fixtures/index.json';

jest.mock('@react-native-community/datetimepicker', () => ({ DateTimePickerAndroid: { open: jest.fn(), dismiss: jest.fn() } }));

const open = DateTimePickerAndroid.open as jest.Mock;
const navigate = jest.fn();
const isFocused = jest.fn(() => true);

const browseOnlyKochi = { ...index, cities: index.cities.map(c => (c.slug === 'kochi' ? { ...c, tier: 'browse_only' } : c)) };
const CATALOGUE = { 'v1/index.json': { status: 200, body: browseOnlyKochi } };

async function renderPlanner({ signedIn = true, city, files = {}, homeCurrency }: { signedIn?: boolean; city?: string; files?: Record<string, { status: number; body: unknown }>; homeCurrency?: string } = {}) {
  mockApp({}, { ...CATALOGUE, ...files });
  const store = makeAppStore(signedIn);
  if (homeCurrency) {
    await chooseHomeCurrency(store.dispatch, homeCurrency);
  }
  await render(
    <Provider store={store}>
      <PlannerScreen navigation={{ navigate, isFocused } as never} route={{ key: 'p', name: 'Planner', params: city ? { city } : undefined }} />
    </Provider>,
  );
}

describe('PlannerScreen destination search', () => {
  test('says "No city found" when nothing matches, and never when something does or nothing is typed', async () => {
    await renderPlanner();
    const user = userEvent.setup();
    const field = await screen.findByLabelText('Destination');
    expect(screen.queryByText(/No city found/)).toBeNull();

    await user.type(field, 'Tokyo');
    expect(await screen.findByText('No city found for "Tokyo".')).toBeOnTheScreen();

    await user.clear(field);
    await user.type(field, 'jai');
    expect(await screen.findByRole('button', { name: /^Jaipur/ })).toBeOnTheScreen();
    expect(screen.queryByText(/No city found/)).toBeNull();
  });
});

async function chooseJaipur() {
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText('Destination'), 'jai');
  await user.press(await screen.findByRole('button', { name: /^Jaipur/ }));
  return user;
}

// The native switch reports a change event; RN's Switch turns it into onValueChange.
async function toggleDates(on: boolean) {
  const toggle = await screen.findByLabelText('I know my dates');
  await act(async () => {
    fireEvent(toggle, 'change', { nativeEvent: { value: on } });
  });
}

const next = (user: ReturnType<typeof userEvent.setup>) => user.press(screen.getByRole('button', { name: 'Continue' }));

/** From step 1 to the given step, with Jaipur chosen and, past step 4, a budget typed. */
async function goToStep(step: number, budget = '25000') {
  const user = await chooseJaipur();
  for (let current = 1; current < step; current++) {
    if (current === 4) {
      await user.type(screen.getByLabelText('Budget'), budget);
    }
    await next(user);
  }
  return user;
}

beforeEach(() => {
  // Not resetAllMocks: that would also wipe React Native's own AccessibilityInfo mock, which Skeleton reads.
  navigate.mockReset();
  isFocused.mockReset().mockReturnValue(true);
  open.mockReset();
});

afterEach(async () => {
  await cleanup();
});
afterAll(teardownAppStores);

describe('PlannerScreen', () => {
  test('starts at step 1 of 5 and offers only cities the app can plan', async () => {
    await renderPlanner();
    const user = userEvent.setup();

    expect(await screen.findByText('Step 1 of 5')).toBeOnTheScreen();
    await user.type(await screen.findByLabelText('Destination'), 'k');

    expect(screen.queryByRole('button', { name: /^Kochi/ })).toBeNull();
  });

  test('a city chosen elsewhere (the "Plan a trip here" button) is filled in, and the flow starts at step 2', async () => {
    await renderPlanner({ city: 'agra' });

    expect(await screen.findByText('Step 2 of 5')).toBeOnTheScreen();
    expect(screen.getByText(/^Agra/)).toBeOnTheScreen();
    expect(screen.getByText('How long is the trip?')).toBeOnTheScreen();
  });

  test('without a city, Continue says so and stays on step 1', async () => {
    await renderPlanner();

    await next(userEvent.setup());

    expect(await screen.findByText('Choose a city to plan.')).toBeOnTheScreen();
    expect(screen.getByText('Step 1 of 5')).toBeOnTheScreen();
  });

  test('without a budget, Continue says so and stays on step 4', async () => {
    await renderPlanner();
    const user = await goToStep(4);

    await next(user);

    expect(await screen.findByText('Enter your budget.')).toBeOnTheScreen();
    expect(screen.getByText('Step 4 of 5')).toBeOnTheScreen();
  });

  test('refuses a budget with too many decimals for its currency', async () => {
    await renderPlanner();
    const user = await goToStep(4);
    await user.type(screen.getByLabelText('Budget'), '10.999');

    await next(user);

    expect(await screen.findByText('Use at most 2 decimal places for INR.')).toBeOnTheScreen();
  });

  test('signed out: Generate opens sign-in and keeps the answers', async () => {
    await renderPlanner({ signedIn: false });
    const user = await goToStep(5);

    await user.press(screen.getByRole('button', { name: 'Generate plan' }));

    expect(navigate).toHaveBeenCalledWith('Login');
    expect(screen.getByText('Step 5 of 5')).toBeOnTheScreen();
  });

  test('signed in: opens the draft with the four planning inputs and the trip settings, as before', async () => {
    await renderPlanner();
    const user = await chooseJaipur();
    await next(user);
    await user.press(screen.getByRole('button', { name: 'More days' })); // 3 → 4
    await next(user);
    await user.press(screen.getByRole('button', { name: 'More travellers' })); // 1 → 2
    await next(user);
    await user.type(screen.getByLabelText('Budget'), '25,000');
    await next(user);
    await user.press(screen.getByRole('button', { name: 'Packed' }));
    await user.press(screen.getByRole('button', { name: 'Food' }));
    await user.press(screen.getByRole('button', { name: 'History' }));

    await user.press(screen.getByRole('button', { name: 'Generate plan' }));

    expect(navigate).toHaveBeenCalledWith('PlanDraft', {
      request: { city: 'jaipur', days: 4, pace: 'packed', interests: ['food', 'history'] },
      cityTitle: 'Jaipur',
      settings: { travellers: 2, budgetMinor: 2500000, currency: 'INR', startDate: null },
    });
  });

  test('the quick picks set the days', async () => {
    await renderPlanner({ city: 'agra' });
    const user = userEvent.setup();

    await user.press(await screen.findByRole('button', { name: 'A week · 7 days' }));

    expect(screen.getByRole('adjustable', { name: 'days' })).toHaveAccessibilityValue({ now: 7 });
  });

  test('keeps the typed currency: yen has no minor unit', async () => {
    await renderPlanner();
    const user = await goToStep(4);
    await user.press(screen.getByRole('button', { name: 'JPY' }));
    await user.type(screen.getByLabelText('Budget'), '50000');
    await next(user);

    await user.press(screen.getByRole('button', { name: 'Generate plan' }));

    expect(navigate).toHaveBeenCalledWith('PlanDraft', expect.objectContaining({ settings: expect.objectContaining({ budgetMinor: 50000, currency: 'JPY' }) }));
  });

  test('starts with the home currency from Profile', async () => {
    await renderPlanner({ homeCurrency: 'JPY' });
    const user = await goToStep(5, '50000');

    await user.press(screen.getByRole('button', { name: 'Generate plan' }));

    expect(navigate).toHaveBeenCalledWith('PlanDraft', expect.objectContaining({ settings: expect.objectContaining({ budgetMinor: 50000, currency: 'JPY' }) }));
  });

  test('allows at most six interests', async () => {
    await renderPlanner();
    const user = await goToStep(5);
    const names = ['History', 'Architecture', 'Spiritual', 'Food', 'Nature', 'Markets', 'Photography'];

    for (const name of names) {
      await user.press(screen.getByRole('button', { name }));
    }

    expect(screen.getByRole('button', { name: 'Markets' })).toBeSelected();
    expect(screen.getByRole('button', { name: 'Photography' })).not.toBeSelected();
    expect(screen.getByText('6 of 6 chosen')).toBeOnTheScreen();
  });

  test('"I know my dates" opens the system picker; the date shows as a range and is sent as a calendar day', async () => {
    open.mockImplementation(({ onChange }) => onChange({ type: 'set' }, new Date(2099, 2, 12)));
    await renderPlanner();
    const user = await goToStep(2);

    expect(screen.getByLabelText('I know my dates')).toHaveProp('value', false);
    await toggleDates(true);

    expect(screen.getByText('12–14 Mar 2099')).toBeOnTheScreen();
    expect(open).toHaveBeenCalledWith(expect.objectContaining({ maximumDate: new Date(2100, 11, 31), minimumDate: expect.any(Date) }));
    for (let step = 2; step < 5; step++) {
      if (step === 4) {
        await user.type(screen.getByLabelText('Budget'), '25000');
      }
      await next(user);
    }
    await user.press(screen.getByRole('button', { name: 'Generate plan' }));
    expect(navigate).toHaveBeenCalledWith('PlanDraft', expect.objectContaining({ settings: expect.objectContaining({ startDate: '2099-03-12' }) }));
  });

  test('switching "I know my dates" off clears the date', async () => {
    open.mockImplementation(({ onChange }) => onChange({ type: 'set' }, new Date(2099, 2, 12)));
    await renderPlanner({ city: 'agra' });
    await toggleDates(true);
    expect(screen.getByText('12–14 Mar 2099')).toBeOnTheScreen();

    await toggleDates(false);

    expect(screen.queryByText(/2099/)).toBeNull();
  });

  test('cancelling the picker changes nothing', async () => {
    open.mockImplementation(({ onChange }) => onChange({ type: 'dismissed' }, undefined));
    await renderPlanner({ city: 'agra' });

    await toggleDates(true);

    expect(screen.getByLabelText('I know my dates')).toHaveProp('value', false);
  });

  test('a city that cannot be planned, passed in from elsewhere, sends Continue back to step 1 with the error', async () => {
    await renderPlanner({ city: 'kochi' }); // browse-only in this index

    await next(userEvent.setup());

    expect(await screen.findByText('Choose a city to plan.')).toBeOnTheScreen();
    expect(screen.getByText('Step 1 of 5')).toBeOnTheScreen();
  });

  test('before the days are picked, says how many days the city has checked plans for', async () => {
    const two = [
      { ...jaipur.blocks[0], id: 'm1', slot: 'morning' },
      { ...jaipur.blocks[0], id: 'a1' },
      { ...jaipur.blocks[0], id: 'f1', slot: 'full_day' },
    ];
    await renderPlanner({ city: 'jaipur', files: { 'v1/cities/jaipur.json': { status: 200, body: { ...jaipur, blocks: two } } } });

    expect(await screen.findByText('This city has plans for up to 2 days. Longer trips get free days.')).toBeOnTheScreen();
  });

  test('no hint while the city file is not there', async () => {
    await renderPlanner({ city: 'jaipur', files: { 'v1/cities/jaipur.json': { status: 500, body: {} } } });

    expect(await screen.findByText('How long is the trip?')).toBeOnTheScreen();
    expect(screen.queryByText(/has plans for up to/)).toBeNull();
  });

  test('"Change" on the destination card goes back to step 1', async () => {
    await renderPlanner({ city: 'agra' });

    await userEvent.setup().press(await screen.findByRole('button', { name: 'Change' }));

    expect(screen.getByText('Step 1 of 5')).toBeOnTheScreen();
  });

  describe('Android Back', () => {
    // The newest listener is the planner's: RN calls listeners newest first.
    const pressBack = () => {
      const calls = (BackHandler.addEventListener as jest.Mock).mock.calls;
      return act(() => calls[calls.length - 1][1]());
    };

    beforeEach(() => {
      jest.spyOn(BackHandler, 'addEventListener');
    });
    afterEach(() => jest.restoreAllMocks());

    test('goes to the previous step', async () => {
      await renderPlanner();
      await goToStep(2);

      expect(await pressBack()).toBe(true);
      expect(screen.getByText('Step 1 of 5')).toBeOnTheScreen();
    });

    test('is left alone while another screen covers the planner (found on the emulator: Back on a saved trip did nothing)', async () => {
      await renderPlanner();
      await goToStep(3);
      isFocused.mockReturnValue(false);

      expect(await pressBack()).toBe(false);
      expect(screen.getByText('Step 3 of 5')).toBeOnTheScreen();
    });
  });
});
