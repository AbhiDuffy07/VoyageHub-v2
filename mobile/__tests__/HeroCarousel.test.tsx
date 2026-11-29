import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';
import { Provider } from 'react-redux';
import { HeroCarousel } from '../src/features/home/HeroCarousel';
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

function hero(key: string, name: string): ShowcasePlace {
  return { key, name, category: 'landmarks', secondaryCategory: null, citySlug: 'paris', cityTitle: 'Paris', countryName: 'France', lat: 1, long: 1, photo, wikidataQid: null, cardWorthy: true };
}

const heroes = [hero('see:a', 'Eiffel Tower'), hero('see:b', 'Louvre')];

async function renderCarousel(onIndexChange: jest.Mock) {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  await render(
    <Provider store={makeAppStore(false)}>
      <HeroCarousel heroes={heroes} index={0} onIndexChange={onIndexChange} immersive={false} />
    </Provider>,
  );
  await act(async () => {}); // the reduce-motion setting has been read
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});
afterAll(teardownAppStores);

describe('HeroCarousel', () => {
  test('moves to the next sight after 6 seconds', async () => {
    const onIndexChange = jest.fn();
    await renderCarousel(onIndexChange);

    await act(async () => {
      jest.advanceTimersByTime(6100);
    });

    expect(onIndexChange).toHaveBeenCalledWith(1);
  });

  test('a finger on the hero (a tap on its heart, say) pauses the rotation until it lifts', async () => {
    const onIndexChange = jest.fn();
    await renderCarousel(onIndexChange);

    await fireEvent(screen.getByTestId('home-hero-area'), 'touchStart');
    await act(async () => {
      jest.advanceTimersByTime(10_000);
    });
    expect(onIndexChange).not.toHaveBeenCalled();

    await fireEvent(screen.getByTestId('home-hero-area'), 'touchEnd');
    await act(async () => {
      jest.advanceTimersByTime(6100);
    });
    expect(onIndexChange).toHaveBeenCalledWith(1);
  });
});
