import { render, screen, userEvent } from '@testing-library/react-native';
import { DayTabs, dayColourName } from '../src/components/DayTabs';
import { colors } from '../src/theme/tokens.generated';

const days = [
  { day: 1, date: '2026-03-12' },
  { day: 2, date: '2026-03-13' },
  { day: 8, date: '2026-03-19' },
];

describe('dayColourName', () => {
  test('goes through the seven colours in order, then reuses colour 1 for day 8', () => {
    expect([1, 2, 7, 8, 9, 14, 15].map(dayColourName)).toEqual([
      'dayLine1', 'dayLine2', 'dayLine7', 'dayLine1', 'dayLine2', 'dayLine7', 'dayLine1',
    ]);
  });
});

describe('DayTabs', () => {
  test('each tab shows "Day N" and the weekday date', async () => {
    await render(<DayTabs days={days} selected={1} onSelect={jest.fn()} />);

    expect(screen.getByText('Day 8')).toBeOnTheScreen();
    expect(screen.getByText('Thu 12 Mar')).toBeOnTheScreen();
  });

  test('a day with weather gets a chip with high and low, and says it to screen readers; others get none', async () => {
    const weather = new Map([['2026-03-12', { date: '2026-03-12', mode: 'typical' as const, temp_max_c: 12.4, temp_min_c: 4.6, condition: 'cloudy' as const }]]);
    await render(<DayTabs days={days} selected={1} onSelect={jest.fn()} weather={weather} />);

    expect(screen.getByTestId('weather-2026-03-12')).toBeOnTheScreen();
    expect(screen.getByText('12°')).toBeOnTheScreen();
    expect(screen.getByText('/5°')).toBeOnTheScreen();
    expect(screen.getByRole('tab', { name: 'Day 1, Thu 12 Mar, typical: Cloudy, high 12°, low 5°' })).toBeOnTheScreen();
    expect(screen.queryByTestId('weather-2026-03-13')).toBeNull();
  });

  test('the selected tab is navy and announced as selected', async () => {
    await render(<DayTabs days={days} selected={2} onSelect={jest.fn()} />);

    const selected = screen.getByRole('tab', { name: 'Day 2, Fri 13 Mar' });
    expect(selected).toBeSelected();
    expect(selected).toHaveStyle({ backgroundColor: colors.light.navActive });
    expect(screen.getByRole('tab', { name: 'Day 1, Thu 12 Mar' })).not.toBeSelected();
  });

  test('tapping a tab selects that day', async () => {
    const onSelect = jest.fn();
    await render(<DayTabs days={days} selected={1} onSelect={onSelect} />);

    await userEvent.setup().press(screen.getByRole('tab', { name: 'Day 8, Thu 19 Mar' }));

    expect(onSelect).toHaveBeenCalledWith(8);
  });

  test('an undated trip shows no date, only the day number', async () => {
    await render(<DayTabs days={[{ day: 1, date: null }]} selected={1} onSelect={jest.fn()} />);

    expect(screen.getByRole('tab', { name: 'Day 1' })).toBeOnTheScreen();
  });
});
