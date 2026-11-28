import { render, screen, userEvent } from '@testing-library/react-native';
import { PhotoCard } from '../src/components/PhotoCard';
import type { Photo } from '../src/services/catalogue/types';

jest.mock('../src/services/openLink', () => ({ openLink: jest.fn() }));

const photo: Photo = {
  thumb_url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/X.jpg/1280px-X.jpg',
  width: 4000,
  height: 3000,
  caption: null,
  credit: {
    author: 'Benh LIEU SONG',
    licence: 'CC BY-SA 4.0', licence_url: null,
    attribution: 'Benh LIEU SONG, CC BY-SA 4.0, via Wikimedia Commons',
    source_url: 'https://commons.wikimedia.org/wiki/File:X.jpg',
  },
};

describe('PhotoCard', () => {
  test('shows the name and the place on a glass label, and opens when pressed', async () => {
    const onPress = jest.fn();
    await render(<PhotoCard photo={photo} title="Eiffel Tower" subtitle="Paris, France" onPress={onPress} />);

    expect(screen.getByText('Eiffel Tower')).toBeOnTheScreen();
    expect(screen.getByText('Paris, France')).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByRole('button', { name: 'Eiffel Tower, Paris, France' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  test('the (i) button opens the photo credit, and does not open the card', async () => {
    const onPress = jest.fn();
    await render(<PhotoCard photo={photo} title="Eiffel Tower" subtitle="Paris, France" onPress={onPress} />);

    await userEvent.setup().press(screen.getByRole('button', { name: 'Photo credit for Eiffel Tower' }));

    expect(screen.getByText('Photo by Benh LIEU SONG')).toBeOnTheScreen();
    expect(onPress).not.toHaveBeenCalled();
  });

  test('a card without a photo has no (i) button, because there is nothing to credit', async () => {
    await render(<PhotoCard photo={null} title="Taj Mahal" subtitle="Agra, India" onPress={jest.fn()} />);

    expect(screen.queryByRole('button', { name: 'Photo credit for Taj Mahal' })).not.toBeOnTheScreen();
    expect(screen.getByText('Taj Mahal')).toBeOnTheScreen();
  });

  test('shows a heart only when it is given a handler, and calls it', async () => {
    const onToggle = jest.fn();
    await render(
      <PhotoCard photo={photo} title="Eiffel Tower" subtitle="Paris, France" onPress={jest.fn()} favourite={false} onToggleFavourite={onToggle} />,
    );

    await userEvent.setup().press(screen.getByRole('button', { name: 'Save Eiffel Tower to favourites' }));

    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  test('a saved card says so', async () => {
    await render(
      <PhotoCard photo={photo} title="Eiffel Tower" subtitle="Paris, France" onPress={jest.fn()} favourite onToggleFavourite={jest.fn()} />,
    );

    expect(screen.getByRole('button', { name: 'Remove Eiffel Tower from favourites' })).toBeSelected();
  });

  test('no heart when there is no handler', async () => {
    await render(<PhotoCard photo={photo} title="Eiffel Tower" subtitle="Paris, France" onPress={jest.fn()} />);

    expect(screen.queryByRole('button', { name: /favourites/ })).not.toBeOnTheScreen();
  });
});
