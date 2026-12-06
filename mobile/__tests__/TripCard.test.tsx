import { render, screen, userEvent } from '@testing-library/react-native';
import { TripCard } from '../src/features/trips/TripCard';
import type { Photo } from '../src/services/catalogue/types';
import type { TripSummary } from '../src/services/backendTypes';

const trip = (overrides: Partial<TripSummary> = {}): TripSummary => ({
  id: 't1',
  city_slug: 'jaipur',
  title: 'Jaipur: 3 days',
  days: 3,
  start_date: '2099-03-12',
  end_date: '2099-03-14',
  travellers: 2,
  budget_minor: 2500000,
  budget_currency: 'INR',
  pace: 'standard',
  created_at: '2026-11-27T10:00:00Z',
  ...overrides,
});

const hero: Photo = {
  thumb_url: 'https://thumb.example/j.jpg',
  width: 100,
  height: 100,
  caption: null,
  credit: { author: 'A', licence: 'CC BY-SA 4.0', licence_url: null, attribution: 'A, CC BY-SA 4.0', source_url: 'https://commons.example/j' },
};

describe('TripCard', () => {
  test('shows the title, the dates and the travellers, with a countdown tag', async () => {
    await render(<TripCard trip={trip()} hero={hero} onPress={jest.fn()} today="2099-03-01" />);

    expect(screen.getByText('Jaipur: 3 days')).toBeOnTheScreen();
    expect(screen.getByText('12–14 Mar 2099 · 2 travellers')).toBeOnTheScreen();
    expect(screen.getByText('In 11 days')).toBeOnTheScreen();
  });

  test('an undated trip shows its length instead of dates, and "No dates yet"', async () => {
    await render(<TripCard trip={trip({ start_date: null, end_date: null, days: 4 })} hero={hero} onPress={jest.fn()} />);

    expect(screen.getByText('4 days · 2 travellers')).toBeOnTheScreen();
    expect(screen.getByText('No dates yet')).toBeOnTheScreen();
  });

  test('says "1 traveller" and "1 day" in the singular', async () => {
    await render(<TripCard trip={trip({ start_date: null, end_date: null, days: 1, travellers: 1 })} hero={hero} onPress={jest.fn()} />);

    expect(screen.getByText('1 day · 1 traveller')).toBeOnTheScreen();
  });

  test('shows the city photo, or a placeholder when there is none', async () => {
    const { rerender } = await render(<TripCard trip={trip()} hero={hero} onPress={jest.fn()} />);
    expect(screen.getByTestId('catalogue-image')).toBeOnTheScreen();

    await rerender(<TripCard trip={trip()} hero={null} onPress={jest.fn()} />);
    expect(screen.queryByTestId('catalogue-image')).toBeNull();
    expect(screen.getByText('No photo yet')).toBeOnTheScreen();
  });

  test('is one button for a screen reader, with the budget in words', async () => {
    await render(<TripCard trip={trip()} hero={hero} onPress={jest.fn()} />);

    expect(screen.getByRole('button', { name: /^Jaipur: 3 days, 12–14 Mar 2099, 2 travellers, budget 25,000 Indian rupees/ })).toBeOnTheScreen();
  });

  test('tapping it calls onPress', async () => {
    const onPress = jest.fn();
    await render(<TripCard trip={trip()} hero={hero} onPress={onPress} />);

    await userEvent.setup().press(screen.getByRole('button', { name: /^Jaipur: 3 days/ }));

    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
