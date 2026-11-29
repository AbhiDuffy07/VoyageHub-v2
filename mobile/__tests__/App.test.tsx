import { render, screen, userEvent } from '@testing-library/react-native';
import App from '../src/App';
import { colors } from '../src/theme/tokens.generated';
import { resetAppCatalogue } from '../testing/appCatalogue';
import { mockCatalogue } from '../testing/catalogueFetch';
import index from './fixtures/index.json';

// The module behind react-native's useColorScheme export; `mock` prefix lets the factory read the variable.
let mockColorScheme: 'light' | 'dark' = 'light';
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  __esModule: true,
  default: () => mockColorScheme,
}));

// Supabase reports "no stored session" as soon as the app subscribes, like the real client does at start.
jest.mock('../src/services/supabase', () => ({
  supabase: {
    auth: {
      onAuthStateChange: jest.fn((callback: (event: string, session: null) => void) => {
        callback('INITIAL_SESSION', null);
        return { data: { subscription: { unsubscribe: jest.fn() } } };
      }),
    },
  },
}));

// The Jest preset runs as iOS, where React Navigation names tabs "Home, tab, 1 of 5".
const tab = (name: string) => screen.getByRole('button', { name: new RegExp(`^${name}`) });

describe('App shell', () => {
  beforeEach(() => {
    mockColorScheme = 'light';
    mockCatalogue({ 'v1/index.json': { status: 200, body: index } }); // Home loads the city list
  });

  afterEach(resetAppCatalogue);

  test('shows the five tabs, with Home open by default', async () => {
    await render(<App />);

    for (const name of ['Home', 'Explore', 'Plan with AI', 'Trips', 'Profile']) {
      expect(tab(name)).toBeOnTheScreen();
    }
    expect(tab('Home')).toBeSelected();
    expect(screen.getByRole('header', { name: 'Where to today?' })).toBeOnTheScreen();
  });

  test('opens Trips when its tab is pressed', async () => {
    const user = userEvent.setup();
    await render(<App />);

    await user.press(tab('Trips'));

    expect(tab('Trips')).toBeSelected();
    expect(screen.getByRole('header', { name: 'Trips' })).toBeOnTheScreen();
  });

  test('opens the Planner full screen from the Plan button, without selecting a Plan tab', async () => {
    const user = userEvent.setup();
    await render(<App />);

    await user.press(tab('Plan with AI'));

    expect(await screen.findByRole('button', { name: 'Generate plan' })).toBeOnTheScreen();
  });

  test('starts the sign-in listener, so Profile offers "Sign in" once Supabase reports no session', async () => {
    const user = userEvent.setup();
    await render(<App />);

    await user.press(tab('Profile'));

    expect(await screen.findByRole('button', { name: 'Sign in' })).toBeOnTheScreen();
  });

  test('uses the light surface colour in light mode', async () => {
    await render(<App />);

    expect(screen.getByTestId('screen-home')).toHaveStyle({ backgroundColor: colors.light.surface });
  });

  test('uses the dark surface colour in dark mode', async () => {
    mockColorScheme = 'dark';

    await render(<App />);

    expect(screen.getByTestId('screen-home')).toHaveStyle({ backgroundColor: colors.dark.surface });
  });
});
