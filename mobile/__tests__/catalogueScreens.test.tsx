import { act, render, screen, userEvent, within } from '@testing-library/react-native';
import { Linking } from 'react-native';
import App from '../src/App';
import { resetAppCatalogue } from '../testing/appCatalogue';
import { mockCatalogue, type CatalogueRoutes } from '../testing/catalogueFetch';
import jaipur from './fixtures/city-jaipur.json';
import index from './fixtures/index.json';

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

const INDEX = { 'v1/index.json': { status: 200, body: index } };
const tab = (name: string) => screen.getByRole('button', { name: new RegExp(`^${name}`) });

// The app store is shared by every test: each one starts with an empty catalogue cache.
afterEach(resetAppCatalogue);

// The featured cities Home and Explore load: Jaipur is the only one the fixtures publish (the rest answer 404).
const JAIPUR = { 'v1/cities/jaipur.json': { status: 200, body: jaipur } };

async function openSearch(routes: CatalogueRoutes = {}) {
  mockCatalogue({ ...INDEX, ...routes });
  const user = userEvent.setup();
  await render(<App />);
  await user.press(tab('Explore'));
  await user.press(await screen.findByRole('button', { name: 'Search cities and places' }));
  return user;
}

async function openCity(routes: CatalogueRoutes) {
  const user = await openSearch(routes);
  await user.press(within(await screen.findByTestId('explore-results')).getByRole('button', { name: /^Jaipur/ }));
  return user;
}

describe('Home', () => {
  test('shows real places from the featured cities after a loading skeleton', async () => {
    // Every request waits until the test lets them all through, so the skeleton can be seen first.
    const serve = mockCatalogue({ ...INDEX, ...JAIPUR });
    const held: (() => void)[] = [];
    globalThis.fetch = jest.fn(
      (input: RequestInfo | URL) => new Promise<Response>(resolve => held.push(() => resolve(serve(input)))),
    ) as unknown as typeof fetch;
    await render(<App />);

    expect(screen.getByTestId('home-loading', { includeHiddenElements: true })).toBeOnTheScreen();

    await act(async () => {
      held.forEach(release => release());
    });
    expect(await screen.findByRole('button', { name: /^Amber Fort, Jaipur/ })).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Forts & palaces' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Save Amber Fort' })).toBeOnTheScreen();
  });

  test('explains a failed load in plain words and loads again on "Try again"', async () => {
    mockCatalogue({});
    const user = userEvent.setup();
    await render(<App />);

    expect(await screen.findByText(/Couldn't load places/)).toBeOnTheScreen();

    mockCatalogue({ ...INDEX, ...JAIPUR });
    await user.press(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('button', { name: /^Amber Fort/ })).toBeOnTheScreen();
  });

  test('a city card shows the one real place count', async () => {
    mockCatalogue({ ...INDEX, ...JAIPUR });
    await render(<App />);

    // The fixture city has no country name, so the card shows only the count.
    expect(await screen.findByRole('button', { name: 'Jaipur, 2 places' })).toBeOnTheScreen();
  });

  test('without a location, "Near you" says it is showing an example city', async () => {
    mockCatalogue({ ...INDEX, ...JAIPUR });
    await render(<App />);

    expect(await screen.findByText('Showing Mysore as an example')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Use my location' })).toBeOnTheScreen();
  });

  test('the search box opens search on Explore', async () => {
    mockCatalogue({ ...INDEX, ...JAIPUR });
    const user = userEvent.setup();
    await render(<App />);

    await user.press(screen.getByRole('search', { name: 'Search cities and places' }));

    expect(tab('Explore')).toBeSelected();
    expect(await screen.findByLabelText('Search cities and places')).toBeOnTheScreen();
  });

  test('a row\'s "See all" opens that category on Explore', async () => {
    mockCatalogue({ ...INDEX, ...JAIPUR });
    const user = userEvent.setup();
    await render(<App />);

    await user.press(await screen.findByRole('button', { name: 'See all: Forts & palaces' }));

    expect(tab('Explore')).toBeSelected();
    expect(await screen.findByRole('button', { name: 'Forts & palaces' })).toBeSelected();
    expect(screen.getByText('1 of 1')).toBeOnTheScreen();
  });
});

describe('Explore', () => {
  test('shows one real place at a time; skip moves on, and the end says so', async () => {
    mockCatalogue({ ...INDEX, ...JAIPUR });
    const user = userEvent.setup();
    await render(<App />);
    await user.press(tab('Explore'));

    expect(await screen.findByText('1 of 2')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: /^Skip / }));
    expect(screen.getByText('2 of 2')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: /^Skip / }));

    expect(screen.getByText("You've seen all 2 places")).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Start again' }));
    expect(screen.getByText('1 of 2')).toBeOnTheScreen();
  });

  test('saving while signed out opens sign-in', async () => {
    mockCatalogue({ ...INDEX, ...JAIPUR });
    const user = userEvent.setup();
    await render(<App />);
    await user.press(tab('Explore'));

    await user.press(await screen.findByRole('button', { name: /^Save .* and show the next place$/ }));

    expect(await screen.findByTestId('screen-login')).toBeOnTheScreen();
  });

  test('the map view is shown as coming soon, not as a dead button', async () => {
    mockCatalogue({ ...INDEX, ...JAIPUR });
    await render(<App />);
    await userEvent.setup().press(tab('Explore'));

    expect(await screen.findByRole('tab', { name: 'Map, coming soon' })).toBeDisabled();
  });

  test('search filters cities by name and counts them, and finds loaded places too', async () => {
    const user = await openSearch(JAIPUR);

    await user.type(await screen.findByLabelText('Search cities and places'), 'jai');

    expect(screen.getByText('1 city')).toBeOnTheScreen();
    const results = screen.getByTestId('explore-results');
    expect(within(results).getByRole('button', { name: /^Jaipur/ })).toBeOnTheScreen();
    expect(within(results).queryByRole('button', { name: /^Agra/ })).not.toBeOnTheScreen();

    await user.clear(screen.getByLabelText('Search cities and places'));
    await user.type(screen.getByLabelText('Search cities and places'), 'amber');
    expect(within(screen.getByTestId('explore-results')).getByRole('button', { name: /^Amber Fort, Jaipur/ })).toBeOnTheScreen();
  });

  test('says plainly when a city is not in the catalogue', async () => {
    const user = await openSearch(JAIPUR);

    await user.type(await screen.findByLabelText('Search cities and places'), 'Atlantis');

    expect(screen.getByText('No checked info for "Atlantis" yet.')).toBeOnTheScreen();
  });
});

describe('City', () => {
  // Home and Explore load the 12 featured city files up front (about 163 KB); other cities load when opened.
  test('shows every section of a city, with its credits', async () => {
    await openCity(JAIPUR);

    expect(await screen.findByText(/capital and largest city/)).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Jaipur' })).toBeOnTheScreen();
    expect(screen.getByText(/Photo of Jagat Shiromani Temple/)).toBeOnTheScreen();
    expect(screen.getByText('Amber Fort')).toBeOnTheScreen();
    expect(screen.getByText('Afternoon around Hawa Mahal')).toBeOnTheScreen();
    expect(screen.getByText('Sights · Foreign visitors')).toBeOnTheScreen();
    expect(screen.getByText('approximately ₹100–₹200')).toBeOnTheScreen();
    expect(screen.getByText(/Check on the official site/)).toBeOnTheScreen();
    expect(screen.getByText(/By RTDC bus/)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Uber' })).toBeOnTheScreen();
    expect(screen.getByText('Availability varies by city.')).toBeOnTheScreen();
  });

  test('has a heart in its header that, signed out, opens sign-in', async () => {
    const user = await openCity({ 'v1/cities/jaipur.json': { status: 200, body: jaipur } });

    await user.press(await screen.findByRole('button', { name: 'Save Jaipur to favourites' }));

    expect(await screen.findByTestId('screen-login')).toBeOnTheScreen();
  });

  test('a credit opens its source page', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    const user = await openCity({ 'v1/cities/jaipur.json': { status: 200, body: jaipur } });

    await user.press(await screen.findByRole('link', { name: /Amber Fort.*Opens the source page/ }));

    expect(openURL).toHaveBeenCalledWith('https://commons.wikimedia.org/wiki/File:Jaipur_03-2016_04_Amber_Fort.jpg');
    openURL.mockRestore();
  });

  test('says when a section has no data instead of hiding it', async () => {
    const empty = { ...jaipur, price_bands: [], blocks: [] };
    await openCity({ 'v1/cities/jaipur.json': { status: 200, body: empty } });

    expect(await screen.findByText('No price info yet.')).toBeOnTheScreen();
    expect(screen.getByText('No ready-made plans yet.')).toBeOnTheScreen();
  });

  test('a single-price band reads as one amount, not "X to X"', async () => {
    const one = { ...jaipur, price_bands: [{ ...jaipur.price_bands[0], low_minor: 5000, high_minor: 5000 }] };
    await openCity({ 'v1/cities/jaipur.json': { status: 200, body: one } });

    expect(await screen.findByText('approximately ₹50')).toBeOnTheScreen();
    expect(screen.getByLabelText(/^approximately /).props.accessibilityLabel).not.toMatch(/ to /);
  });

  test('a city the pipeline has not finished checking says so', async () => {
    await openCity({ 'v1/cities/jaipur.json': { status: 200, body: { ...jaipur, tier: 'not_ready' } } });

    expect(await screen.findByText('Not enough checked info yet for this city.')).toBeOnTheScreen();
  });

  test('a city file that is not published says the same, not "error"', async () => {
    await openCity({}); // the mock answers 404

    expect(await screen.findByText('Not enough checked info yet for this city.')).toBeOnTheScreen();
  });

  test('a failed load offers "Try again"', async () => {
    const user = await openCity({ 'v1/cities/jaipur.json': { status: 503 } });

    expect(await screen.findByText(/Couldn't load this city/)).toBeOnTheScreen();

    mockCatalogue({ ...INDEX, 'v1/cities/jaipur.json': { status: 200, body: jaipur } });
    await user.press(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('Amber Fort')).toBeOnTheScreen();
  });
});
