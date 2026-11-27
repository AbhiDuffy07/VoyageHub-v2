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

async function openCity(routes: CatalogueRoutes) {
  mockCatalogue({ ...INDEX, ...routes });
  const user = userEvent.setup();
  await render(<App />);
  await user.press(await screen.findByRole('button', { name: /^Jaipur/ }));
  return user;
}

describe('Home', () => {
  test('lists cities from the catalogue after a loading skeleton', async () => {
    let answer: (response: Response) => void = () => {};
    globalThis.fetch = jest.fn(() => new Promise<Response>(resolve => (answer = resolve))) as unknown as typeof fetch;
    await render(<App />);

    expect(screen.getByTestId('cities-loading', { includeHiddenElements: true })).toBeOnTheScreen();

    await act(async () => {
      answer(new Response(JSON.stringify(index), { status: 200, headers: { 'content-type': 'application/json' } }));
    });
    expect(await screen.findByRole('button', { name: /^Agra, India/ })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: /^Kochi/ })).toBeOnTheScreen();
  });

  test('explains a failed load in plain words and loads again on "Try again"', async () => {
    mockCatalogue({ 'v1/index.json': { status: 500 } });
    const user = userEvent.setup();
    await render(<App />);

    expect(await screen.findByText(/Couldn't load the cities/)).toBeOnTheScreen();

    mockCatalogue(INDEX);
    await user.press(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('button', { name: /^Agra/ })).toBeOnTheScreen();
  });

  test('the search box opens Explore', async () => {
    mockCatalogue(INDEX);
    const user = userEvent.setup();
    await render(<App />);

    await user.press(screen.getByRole('search', { name: 'Search cities' }));

    expect(tab('Explore')).toBeSelected();
  });
});

describe('Explore', () => {
  test('filters cities by name and counts the results', async () => {
    mockCatalogue(INDEX);
    const user = userEvent.setup();
    await render(<App />);
    await user.press(tab('Explore'));

    await user.type(await screen.findByLabelText('Search cities'), 'jai');

    expect(screen.getByText('1 city')).toBeOnTheScreen();
    const results = screen.getByTestId('explore-results');
    expect(within(results).getByRole('button', { name: /^Jaipur/ })).toBeOnTheScreen();
    expect(within(results).queryByRole('button', { name: /^Agra/ })).not.toBeOnTheScreen();
  });

  test('says plainly when a city is not in the catalogue', async () => {
    mockCatalogue(INDEX);
    const user = userEvent.setup();
    await render(<App />);
    await user.press(tab('Explore'));

    await user.type(await screen.findByLabelText('Search cities'), 'Atlantis');

    expect(screen.getByText('No checked info for "Atlantis" yet.')).toBeOnTheScreen();
  });
});

describe('City', () => {
  test('fetches the city only when it is opened, and shows every section with its credits', async () => {
    const fetchMock = mockCatalogue({ ...INDEX, 'v1/cities/jaipur.json': { status: 200, body: jaipur } });
    const user = userEvent.setup();
    await render(<App />);
    await screen.findByRole('button', { name: /^Jaipur/ });
    expect(fetchMock).toHaveBeenCalledTimes(1); // only the index so far

    await user.press(screen.getByRole('button', { name: /^Jaipur/ }));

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
