import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { cleanup, render, screen, userEvent } from '@testing-library/react-native';
import { Provider } from 'react-redux';
import { PlannerScreen } from '../src/features/planner/PlannerScreen';
import { makeAppStore, mockApp, teardownAppStores } from '../testing/appHarness';
import index from './fixtures/index.json';

jest.mock('@react-native-community/datetimepicker', () => ({ DateTimePickerAndroid: { open: jest.fn(), dismiss: jest.fn() } }));

const open = DateTimePickerAndroid.open as jest.Mock;
const navigate = jest.fn();

const browseOnlyKochi = { ...index, cities: index.cities.map(c => (c.slug === 'kochi' ? { ...c, tier: 'browse_only' } : c)) };
const CATALOGUE = { 'v1/index.json': { status: 200, body: browseOnlyKochi } };

async function renderPlanner({ signedIn = true, city }: { signedIn?: boolean; city?: string } = {}) {
  mockApp({}, CATALOGUE);
  const store = makeAppStore(signedIn);
  await render(
    <Provider store={store}>
      <PlannerScreen navigation={{ navigate } as never} route={{ key: 'p', name: 'Planner', params: city ? { city } : undefined }} />
    </Provider>,
  );
}

async function chooseJaipur() {
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText('Destination'), 'jai');
  await user.press(await screen.findByRole('button', { name: /^Jaipur/ }));
  return user;
}

beforeEach(() => {
  // Not resetAllMocks: that would also wipe React Native's own AccessibilityInfo mock, which Skeleton reads.
  navigate.mockReset();
  open.mockReset();
});

afterEach(async () => {
  await cleanup();
});
afterAll(teardownAppStores);

describe('PlannerScreen', () => {
  test('offers only cities the app can plan', async () => {
    await renderPlanner();
    const user = userEvent.setup();

    await user.type(await screen.findByLabelText('Destination'), 'k');

    expect(screen.queryByRole('button', { name: /^Kochi/ })).toBeNull();
  });

  test('a city chosen elsewhere (the "Plan a trip here" button) is already filled in', async () => {
    await renderPlanner({ city: 'agra' });

    expect(await screen.findByText('Agra')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Change destination' })).toBeOnTheScreen();
  });

  test('without a city, Generate says so and goes nowhere', async () => {
    await renderPlanner();

    await userEvent.setup().press(await screen.findByRole('button', { name: 'Generate plan' }));

    expect(await screen.findByText('Choose a city to plan.')).toBeOnTheScreen();
    expect(navigate).not.toHaveBeenCalled();
  });

  test('without a budget, Generate says so and goes nowhere', async () => {
    await renderPlanner();
    const user = await chooseJaipur();

    await user.press(screen.getByRole('button', { name: 'Generate plan' }));

    expect(await screen.findByText('Enter your budget.')).toBeOnTheScreen();
    expect(navigate).not.toHaveBeenCalled();
  });

  test('refuses a budget with too many decimals for its currency', async () => {
    await renderPlanner();
    const user = await chooseJaipur();
    await user.type(screen.getByLabelText('Budget'), '10.999');

    await user.press(screen.getByRole('button', { name: 'Generate plan' }));

    expect(await screen.findByText('Use at most 2 decimal places for INR.')).toBeOnTheScreen();
  });

  test('signed out: Generate opens sign-in and keeps what was typed', async () => {
    await renderPlanner({ signedIn: false });
    const user = await chooseJaipur();
    await user.type(screen.getByLabelText('Budget'), '25000');

    await user.press(screen.getByRole('button', { name: 'Generate plan' }));

    expect(navigate).toHaveBeenCalledWith('Login');
    expect(screen.getByLabelText('Budget').props.value).toBe('25000');
  });

  test('signed in: opens the draft with the four planning inputs and the trip settings', async () => {
    await renderPlanner();
    const user = await chooseJaipur();
    await user.press(screen.getByRole('button', { name: 'More days' })); // 3 → 4
    await user.press(screen.getByRole('button', { name: 'Packed' }));
    await user.press(screen.getByRole('button', { name: 'Food' }));
    await user.press(screen.getByRole('button', { name: 'History' }));
    await user.press(screen.getByRole('button', { name: 'More travellers' })); // 1 → 2
    await user.type(screen.getByLabelText('Budget'), '25,000');

    await user.press(screen.getByRole('button', { name: 'Generate plan' }));

    expect(navigate).toHaveBeenCalledWith('PlanDraft', {
      request: { city: 'jaipur', days: 4, pace: 'packed', interests: ['food', 'history'] },
      cityTitle: 'Jaipur',
      settings: { travellers: 2, budgetMinor: 2500000, currency: 'INR', startDate: null },
    });
  });

  test('keeps the typed currency: yen has no minor unit', async () => {
    await renderPlanner();
    const user = await chooseJaipur();
    await user.press(screen.getByRole('button', { name: 'JPY' }));
    await user.type(screen.getByLabelText('Budget'), '50000');

    await user.press(screen.getByRole('button', { name: 'Generate plan' }));

    expect(navigate).toHaveBeenCalledWith('PlanDraft', expect.objectContaining({ settings: expect.objectContaining({ budgetMinor: 50000, currency: 'JPY' }) }));
  });

  test('allows at most six interests', async () => {
    await renderPlanner();
    const user = userEvent.setup();
    const names = ['History', 'Architecture', 'Spiritual', 'Food', 'Nature', 'Markets', 'Photography'];

    await screen.findByRole('button', { name: 'History' });
    for (const name of names) {
      await user.press(screen.getByRole('button', { name }));
    }

    expect(screen.getByRole('button', { name: 'Markets' })).toBeSelected();
    expect(screen.getByRole('button', { name: 'Photography' })).not.toBeSelected();
    expect(screen.getByText('6 of 6 chosen')).toBeOnTheScreen();
  });

  test('a start date is picked with the system picker, shown as a date range, and sent as a calendar day', async () => {
    open.mockImplementation(({ onChange }) => onChange({ type: 'set' }, new Date(2099, 2, 12)));
    await renderPlanner();
    const user = await chooseJaipur();
    await user.type(screen.getByLabelText('Budget'), '25000');

    expect(screen.getByRole('button', { name: 'Not sure yet' })).toBeSelected();
    await user.press(screen.getByRole('button', { name: 'Pick a date' }));

    expect(screen.getByText('12–14 Mar 2099')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Generate plan' }));
    expect(navigate).toHaveBeenCalledWith('PlanDraft', expect.objectContaining({ settings: expect.objectContaining({ startDate: '2099-03-12' }) }));
  });

  test('the picker only offers dates the server accepts: today to the end of 2100', async () => {
    await renderPlanner();

    await userEvent.setup().press(await screen.findByRole('button', { name: 'Pick a date' }));

    expect(open).toHaveBeenCalledWith(expect.objectContaining({ maximumDate: new Date(2100, 11, 31), minimumDate: expect.any(Date) }));
  });

  test('"Not sure yet" clears a picked date', async () => {
    open.mockImplementation(({ onChange }) => onChange({ type: 'set' }, new Date(2099, 2, 12)));
    await renderPlanner();
    const user = userEvent.setup();
    await user.press(await screen.findByRole('button', { name: 'Pick a date' }));

    await user.press(screen.getByRole('button', { name: 'Not sure yet' }));

    expect(screen.queryByText(/2099/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Not sure yet' })).toBeSelected();
  });

  test('cancelling the picker changes nothing', async () => {
    open.mockImplementation(({ onChange }) => onChange({ type: 'dismissed' }, undefined));
    await renderPlanner();

    await userEvent.setup().press(await screen.findByRole('button', { name: 'Pick a date' }));

    expect(screen.getByRole('button', { name: 'Not sure yet' })).toBeSelected();
  });
});
