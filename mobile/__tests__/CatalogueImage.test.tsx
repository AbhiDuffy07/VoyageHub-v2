import { fireEvent, render, screen } from '@testing-library/react-native';
import { CatalogueImage, PHOTO_USER_AGENT } from '../src/components/CatalogueImage';
import type { Photo } from '../src/services/catalogue/types';

const photo: Photo = {
  thumb_url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/X.jpg/1280px-X.jpg',
  width: 4000,
  height: 3000,
  caption: null,
  credit: { author: 'A', licence: 'CC BY-SA 4.0', licence_url: null, attribution: 'A, CC BY-SA 4.0, via Wikimedia Commons', source_url: 'https://commons.wikimedia.org/wiki/File:X.jpg' },
};

describe('CatalogueImage', () => {
  test('asks Wikimedia for the photo with a descriptive User-Agent (the default agent gets 403)', async () => {
    await render(<CatalogueImage photo={photo} aspectRatio={1.5} />);

    expect(screen.getByTestId('catalogue-image').props.source).toEqual({
      uri: photo.thumb_url,
      headers: { 'User-Agent': PHOTO_USER_AGENT },
    });
    expect(PHOTO_USER_AGENT).toMatch(/^VoyageHub\/\S+ \(.*https:\/\//);
  });

  test('shows "Photo unavailable" when the photo fails, never another photo', async () => {
    await render(<CatalogueImage photo={photo} aspectRatio={1.5} />);

    await fireEvent(screen.getByTestId('catalogue-image'), 'error');

    expect(screen.getByText('Photo unavailable')).toBeOnTheScreen();
    expect(screen.queryByTestId('catalogue-image')).not.toBeOnTheScreen();
  });

  test('tries a new photo again after an earlier one failed', async () => {
    await render(<CatalogueImage photo={photo} aspectRatio={1.5} />);
    await fireEvent(screen.getByTestId('catalogue-image'), 'error');

    await screen.rerender(<CatalogueImage photo={{ ...photo, thumb_url: `${photo.thumb_url}?v=2` }} aspectRatio={1.5} />);

    expect(screen.getByTestId('catalogue-image')).toBeOnTheScreen();
  });

  test('says "No photo yet" when there is no photo', async () => {
    await render(<CatalogueImage photo={null} aspectRatio={1.5} />);

    expect(screen.getByText('No photo yet')).toBeOnTheScreen();
  });
});
