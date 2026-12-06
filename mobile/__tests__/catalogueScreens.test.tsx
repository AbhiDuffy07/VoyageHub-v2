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

  test('the map view shows the same places on a labelled map preview, with a card to open the city', async () => {
    mockCatalogue({ ...INDEX, ...JAIPUR });
    const user = userEvent.setup();
    await render(<App />);
    await user.press(tab('Explore'));

    await user.press(await screen.findByRole('tab', { name: 'Map' }));

    expect(screen.getByRole('tab', { name: 'Map' })).toBeSelected();
    expect(screen.getByText('Map preview')).toBeOnTheScreen();
    await user.press(within(screen.getByTestId('map-place-card')).getByRole('button', { name: 'Open Jaipur' }));
    expect(await screen.findByRole('header', { name: 'Jaipur' })).toBeOnTheScreen();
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
  const tabButton = (name: string) => screen.getByRole('tab', { name });

  // Home and Explore load the 12 featured city files up front (about 163 KB); other cities load when opened.
  test('shows the hero, the info bar and the summary, with its credit', async () => {
    await openCity(JAIPUR);

    expect(await screen.findByRole('header', { name: 'Jaipur' })).toBeOnTheScreen();
    expect(screen.getByLabelText('Photo of Jagat Shiromani Temple')).toBeOnTheScreen();
    expect(screen.getByText(/capital and largest city/)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Read more' })).toBeOnTheScreen();
    expect(screen.getByText('Based on Wikipedia · CC BY-SA 4.0')).toBeOnTheScreen();
    expect(tabButton('Overview')).toBeSelected();
  });

  test('one place count everywhere: info bar, gallery tile and the "All" chip', async () => {
    const user = await openCity(JAIPUR);

    expect(await screen.findByText('2 places')).toBeOnTheScreen(); // info bar
    await user.press(screen.getByRole('button', { name: 'All 2 places' })); // gallery tile opens Attractions

    expect(tabButton('Attractions')).toBeSelected();
    const all = screen.getByRole('button', { name: 'All' });
    expect(all).toBeSelected();
    expect(within(all).getByText('2')).toBeOnTheScreen();
  });

  test('shows square units as people read them, the first two sentences, and "Read more" opens the full text', async () => {
    const summary = { ...jaipur.summary, text: 'One covers 467 km2. Two is short. Three is hidden.' };
    const user = await openCity({ 'v1/cities/jaipur.json': { status: 200, body: { ...jaipur, summary } } });

    expect(await screen.findByText('One covers 467 km². Two is short.')).toBeOnTheScreen();
    expect(screen.queryByText(/Three is hidden/)).not.toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Read more' }));
    expect(screen.getByText('One covers 467 km². Two is short. Three is hidden.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Show less' })).toBeOnTheScreen();
  });

  test('has no "Read more" when the whole summary is already shown', async () => {
    const summary = { ...jaipur.summary, text: 'Only one short sentence.' };
    await openCity({ 'v1/cities/jaipur.json': { status: 200, body: { ...jaipur, summary } } });

    expect(await screen.findByText('Only one short sentence.')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Read more' })).not.toBeOnTheScreen();
  });

  test('never shows ready-made plans or prices', async () => {
    await openCity(JAIPUR);
    await screen.findByRole('header', { name: 'Jaipur' });

    expect(screen.queryByText('Afternoon around Hawa Mahal')).not.toBeOnTheScreen();
    expect(screen.queryByText(/approximately/)).not.toBeOnTheScreen();
    expect(screen.queryByText(/Ready-made plans|Approximate prices/)).not.toBeOnTheScreen();
  });

  test('keeps getting around, compact, when the catalogue has it', async () => {
    await openCity(JAIPUR);

    expect(await screen.findByRole('header', { name: 'Getting around' })).toBeOnTheScreen();
    expect(screen.getByText(/By RTDC bus/)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Uber' })).toBeOnTheScreen();
  });

  test('leaves getting around out when there is none', async () => {
    const none = { ...jaipur, getting_around: { excerpt: null, ride_apps: null } };
    await openCity({ 'v1/cities/jaipur.json': { status: 200, body: none } });
    await screen.findByRole('header', { name: 'Jaipur' });

    expect(screen.queryByRole('header', { name: 'Getting around' })).not.toBeOnTheScreen();
  });

  test('Attractions: chips with real counts, and a grid where every photo has its credit and heart', async () => {
    const user = await openCity(JAIPUR);
    await user.press(await screen.findByRole('tab', { name: 'Attractions' }));

    const forts = screen.getByRole('button', { name: 'Forts & palaces' });
    expect(within(forts).getByText('1')).toBeOnTheScreen();
    for (const name of ['Amber Fort', 'Dalaram Bagh']) {
      expect(screen.getByRole('button', { name: `Photo credit for ${name}` })).toBeOnTheScreen();
      expect(screen.getByRole('button', { name: `Save ${name}` })).toBeOnTheScreen();
    }

    await user.press(forts);
    expect(screen.queryByRole('button', { name: 'Save Dalaram Bagh' })).not.toBeOnTheScreen();
  });

  test("reads the catalogue's own category when the file has one", async () => {
    const raw = JSON.parse(JSON.stringify(jaipur));
    raw.places[1].category = 'parks_gardens';
    const user = await openCity({ 'v1/cities/jaipur.json': { status: 200, body: raw } });
    await user.press(await screen.findByRole('tab', { name: 'Attractions' }));

    expect(screen.getByRole('button', { name: 'Parks & gardens' })).toBeOnTheScreen();
  });

  test('a photo credit opens its source page', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    const user = await openCity(JAIPUR);
    await user.press(await screen.findByRole('tab', { name: 'Attractions' }));

    await user.press(screen.getByRole('button', { name: 'Photo credit for Amber Fort' }));
    await user.press(await screen.findByRole('button', { name: 'View on Wikimedia Commons' }));

    expect(openURL).toHaveBeenCalledWith('https://commons.wikimedia.org/wiki/File:Jaipur_03-2016_04_Amber_Fort.jpg');
    openURL.mockRestore();
  });

  test('Map: real places on a labelled map preview; a pin selects its place', async () => {
    const user = await openCity(JAIPUR);
    await user.press(await screen.findByRole('tab', { name: 'Map' }));
    const map = screen.getByTestId('map-preview');
    await act(async () => {
      map.props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 360, height: 440 } } });
    });

    expect(within(map).getByText('Map preview')).toBeOnTheScreen();
    await user.press(within(map).getByRole('button', { name: 'Dalaram Bagh' }));

    expect(within(map).getByRole('button', { name: 'Dalaram Bagh' })).toBeSelected();
    expect(within(screen.getByTestId('map-place-card')).getByText('Dalaram Bagh')).toBeOnTheScreen();
  });

  test('"Plan a trip here" opens the planner with the city filled in', async () => {
    const user = await openCity(JAIPUR);

    await user.press(await screen.findByRole('button', { name: 'Plan a trip here' }));

    expect(await screen.findByText('Step 2 of 5')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Change' })).toBeOnTheScreen();
  });

  test('a browse-only city says AI plans are not ready instead of opening an empty planner', async () => {
    await openCity({ 'v1/cities/jaipur.json': { status: 200, body: { ...jaipur, tier: 'browse_only' } } });

    expect(await screen.findByRole('button', { name: 'AI plans not ready for this city yet' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Plan a trip here' })).toBeNull();
  });

  test('has a heart on its hero that, signed out, opens sign-in', async () => {
    const user = await openCity(JAIPUR);

    await user.press(await screen.findByRole('button', { name: 'Save Jaipur to favourites' }));

    expect(await screen.findByTestId('screen-login')).toBeOnTheScreen();
  });

  test('a city the pipeline has not finished checking says so, and Back is still there', async () => {
    await openCity({ 'v1/cities/jaipur.json': { status: 200, body: { ...jaipur, tier: 'not_ready' } } });

    expect(await screen.findByText('Not enough checked info yet for this city.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Back' })).toBeOnTheScreen();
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

    expect(await screen.findByRole('header', { name: 'Jaipur' })).toBeOnTheScreen();
  });
});
