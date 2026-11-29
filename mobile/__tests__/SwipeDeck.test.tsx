import { act, render, screen, userEvent } from '@testing-library/react-native';
import { Provider } from 'react-redux';
import * as Reanimated from 'react-native-reanimated';
import { SwipeDeck } from '../src/features/explore/SwipeDeck';
import type { ShowcasePlace } from '../src/features/catalogue/showcasePlaces';
import type { Photo } from '../src/services/catalogue/types';
import { makeAppStore, teardownAppStores } from '../testing/appHarness';

jest.mock('../src/services/supabase', () => ({ supabase: { auth: { getSession: jest.fn() } } }));
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: jest.fn() }),
}));

const photo: Photo = {
  thumb_url: 'https://upload.wikimedia.org/x.jpg',
  width: 4000,
  height: 3000,
  caption: null,
  credit: { author: 'A', licence: 'CC0', licence_url: null, attribution: 'A', source_url: 'https://commons.wikimedia.org/wiki/File:X.jpg' },
};

const place = (key: string, name: string): ShowcasePlace => ({
  key,
  name,
  category: 'landmarks', secondaryCategory: null,
  citySlug: 'paris',
  cityTitle: 'Paris',
  countryName: 'France',
  lat: 1,
  long: 1,
  photo,
  wikidataQid: null,
  cardWorthy: true,
});

const places = [place('see:a', 'Eiffel Tower'), place('see:b', 'Louvre'), place('see:c', 'Orsay')];

/** Holds every animation open until the test lets it finish, like a real 220 ms fly-out. */
function holdAnimations() {
  const pending: ((done: boolean) => void)[] = [];
  jest.spyOn(Reanimated, 'withTiming').mockImplementation(((toValue: number, _config: unknown, callback?: (done: boolean) => void) => {
    if (callback) {
      pending.push(callback);
    }
    return toValue;
  }) as never);
  return () => pending.splice(0).forEach(finish => finish(true));
}

async function renderDeck() {
  await render(
    <Provider store={makeAppStore(false)}>
      <SwipeDeck places={places} deckKey="all" />
    </Provider>,
  );
}

afterEach(() => jest.restoreAllMocks());
afterAll(teardownAppStores);

describe('SwipeDeck', () => {
  test('a second press while the card is still leaving is ignored: one press, one card', async () => {
    const finishAnimations = holdAnimations();
    await renderDeck();
    const user = userEvent.setup();

    await user.press(screen.getByRole('button', { name: 'Skip Eiffel Tower' }));
    await user.press(screen.getByRole('button', { name: 'Skip Eiffel Tower' })); // still flying out
    expect(screen.getByText('1 of 3')).toBeOnTheScreen();

    await act(async () => finishAnimations());
    expect(screen.getByText('2 of 3')).toBeOnTheScreen();
  });

  test('once the card has gone, the next press works again', async () => {
    const finishAnimations = holdAnimations();
    await renderDeck();
    const user = userEvent.setup();

    await user.press(screen.getByRole('button', { name: 'Skip Eiffel Tower' }));
    await act(async () => finishAnimations());
    await user.press(screen.getByRole('button', { name: 'Skip Louvre' }));
    await act(async () => finishAnimations());

    expect(screen.getByText('3 of 3')).toBeOnTheScreen();
  });
});
