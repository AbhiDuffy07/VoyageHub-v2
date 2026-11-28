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
  test('each tab shows DAY, a big numeral and the weekday date', async () => {
    await render(<DayTabs days={days} selected={1} onSelect={jest.fn()} />);

    expect(screen.getAllByText('DAY')).toHaveLength(3);
    expect(screen.getByText('Thu 12 Mar')).toBeOnTheScreen();
    expect(screen.getByText('8')).toBeOnTheScreen();
  });

  test('day 8 reuses colour 1 and still shows its number', async () => {
    await render(<DayTabs days={days} selected={1} onSelect={jest.fn()} />);

    expect(screen.getByTestId('day-dot-8')).toHaveStyle({ backgroundColor: colors.light.dayLine1 });
    expect(screen.getByTestId('day-dot-1')).toHaveStyle({ backgroundColor: colors.light.dayLine1 });
    expect(screen.getByTestId('day-dot-2')).toHaveStyle({ backgroundColor: colors.light.dayLine2 });
  });

  test('the selected tab is navy and announced as selected', async () => {
    await render(<DayTabs days={days} selected={2} onSelect={jest.fn()} />);

    const selected = screen.getByRole('tab', { name: 'Day 2, Fri 13 Mar' });
    expect(selected).toBeSelected();
    expect(selected).toHaveStyle({ backgroundColor: colors.light.headerBand });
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
