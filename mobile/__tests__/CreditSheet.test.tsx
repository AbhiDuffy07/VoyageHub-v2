import { render, screen, userEvent } from '@testing-library/react-native';
import { CreditSheet } from '../src/components/CreditSheet';
import type { Photo } from '../src/services/catalogue/types';
import { openLink } from '../src/services/openLink';

jest.mock('../src/services/openLink', () => ({ openLink: jest.fn() }));

const photo: Photo = {
  thumb_url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/X.jpg/1280px-X.jpg',
  width: 4000,
  height: 3000,
  caption: null,
  credit: {
    author: 'Benh LIEU SONG',
    licence: 'CC BY-SA 4.0',
    licence_url: 'https://creativecommons.org/licenses/by-sa/4.0/',
    attribution: 'Benh LIEU SONG, CC BY-SA 4.0, via Wikimedia Commons',
    source_url: 'https://commons.wikimedia.org/wiki/File:X.jpg',
  },
};

describe('CreditSheet', () => {
  beforeEach(() => jest.mocked(openLink).mockClear());

  test('shows nothing while closed', async () => {
    await render(<CreditSheet visible={false} onClose={jest.fn()} photo={photo} name="Eiffel Tower" />);

    expect(screen.queryByText('Eiffel Tower')).not.toBeOnTheScreen();
  });

  test('names the place, the author, the licence and the source', async () => {
    await render(<CreditSheet visible onClose={jest.fn()} photo={photo} name="Eiffel Tower" />);

    expect(screen.getByText('Eiffel Tower')).toBeOnTheScreen();
    expect(screen.getByText('Photo by Benh LIEU SONG')).toBeOnTheScreen();
    expect(screen.getByText('CC BY-SA 4.0')).toBeOnTheScreen();
    expect(screen.getByText('Wikimedia Commons')).toBeOnTheScreen();
  });

  test('the licence is a link to the licence text when the catalogue has one', async () => {
    await render(<CreditSheet visible onClose={jest.fn()} photo={photo} name="Eiffel Tower" />);

    await userEvent.setup().press(screen.getByRole('link', { name: 'CC BY-SA 4.0. Opens the licence text.' }));

    expect(openLink).toHaveBeenCalledWith('https://creativecommons.org/licenses/by-sa/4.0/');
  });

  test('public domain has no licence link: the name is plain text', async () => {
    const publicDomain = { ...photo, credit: { ...photo.credit, licence: 'Public domain', licence_url: null } };
    await render(<CreditSheet visible onClose={jest.fn()} photo={publicDomain} name="Eiffel Tower" />);

    expect(screen.getByText('Public domain')).toBeOnTheScreen();
    expect(screen.queryByRole('link')).not.toBeOnTheScreen();
  });

  test('falls back to the full attribution when the author is unknown', async () => {
    const anonymous = { ...photo, credit: { ...photo.credit, author: null } };
    await render(<CreditSheet visible onClose={jest.fn()} photo={anonymous} name="Eiffel Tower" />);

    expect(screen.getByText(photo.credit.attribution)).toBeOnTheScreen();
  });

  test('"View on Wikimedia Commons" opens the source page', async () => {
    await render(<CreditSheet visible onClose={jest.fn()} photo={photo} name="Eiffel Tower" />);

    await userEvent.setup().press(screen.getByRole('button', { name: 'View on Wikimedia Commons' }));

    expect(openLink).toHaveBeenCalledWith(photo.credit.source_url);
  });

  test('Close calls onClose', async () => {
    const onClose = jest.fn();
    await render(<CreditSheet visible onClose={onClose} photo={photo} name="Eiffel Tower" />);

    await userEvent.setup().press(screen.getByRole('button', { name: 'Close' }));

    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
