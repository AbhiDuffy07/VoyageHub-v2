import { render, screen, userEvent } from '@testing-library/react-native';
import { SegmentedControl } from '../src/components/SegmentedControl';
import { colors, rounded } from '../src/theme/tokens.generated';

const options = [
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'past', label: 'Past' },
  { value: 'saved', label: 'Saved' },
];

describe('SegmentedControl', () => {
  test('shows every option and announces the chosen one as selected', async () => {
    await render(<SegmentedControl label="Trips" options={options} value="past" onChange={jest.fn()} />);

    expect(screen.getByRole('tab', { name: 'Past' })).toBeSelected();
    expect(screen.getByRole('tab', { name: 'Upcoming' })).not.toBeSelected();
    expect(screen.getByRole('tab', { name: 'Saved' })).not.toBeSelected();
  });

  test('tapping an option chooses it', async () => {
    const onChange = jest.fn();
    await render(<SegmentedControl label="Trips" options={options} value="upcoming" onChange={onChange} />);

    await userEvent.setup().press(screen.getByRole('tab', { name: 'Saved' }));

    expect(onChange).toHaveBeenCalledWith('saved');
  });

  test('is a pill, with the chosen option in primary and 48dp-tall targets', async () => {
    await render(<SegmentedControl label="Trips" options={options} value="upcoming" onChange={jest.fn()} />);

    // Looked up by label: the group itself is not an accessible stop, so each tab stays reachable on its own.
    expect(screen.getByLabelText('Trips')).toHaveStyle({ borderRadius: rounded.pill });
    const chosen = screen.getByRole('tab', { name: 'Upcoming' });
    expect(chosen).toHaveStyle({ backgroundColor: colors.light.primary, minHeight: 48 });
  });
});
