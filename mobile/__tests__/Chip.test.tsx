import { render, screen, userEvent } from '@testing-library/react-native';
import { Chip } from '../src/components/Chip';
import { colors } from '../src/theme/tokens.generated';

describe('Chip', () => {
  test('calls onPress with its label as the name', async () => {
    const onPress = jest.fn();
    const user = userEvent.setup();
    await render(<Chip label="Beaches" selected={false} onPress={onPress} />);

    await user.press(screen.getByRole('button', { name: 'Beaches' }));

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  test('unselected: white card fill, announced as not selected', async () => {
    await render(<Chip label="Beaches" selected={false} onPress={jest.fn()} />);

    const chip = screen.getByRole('button', { name: 'Beaches' });
    expect(chip).not.toBeSelected();
    expect(chip).toHaveStyle({ backgroundColor: colors.light.surfaceContainerLowest });
  });

  test('selected: ink (nav-active) fill, announced as selected', async () => {
    await render(<Chip label="Beaches" selected onPress={jest.fn()} />);

    const chip = screen.getByRole('button', { name: 'Beaches' });
    expect(chip).toBeSelected();
    expect(chip).toHaveStyle({ backgroundColor: colors.light.navActive });
  });

  test('is 40dp tall with a hit area that reaches 48dp', async () => {
    await render(<Chip label="Beaches" selected={false} onPress={jest.fn()} />);

    const chip = screen.getByRole('button', { name: 'Beaches' });
    expect(chip).toHaveStyle({ minHeight: 40, minWidth: 48 });
    expect(chip.props.hitSlop).toEqual({ top: 4, bottom: 4, left: 0, right: 0 });
  });
});
