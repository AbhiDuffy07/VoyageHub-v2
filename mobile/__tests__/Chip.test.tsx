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

  test('unselected: stone fill, announced as not selected', async () => {
    await render(<Chip label="Beaches" selected={false} onPress={jest.fn()} />);

    const chip = screen.getByRole('button', { name: 'Beaches' });
    expect(chip).not.toBeSelected();
    expect(chip).toHaveStyle({ backgroundColor: colors.light.surfaceContainerHigh });
  });

  test('selected: primary fill, announced as selected', async () => {
    await render(<Chip label="Beaches" selected onPress={jest.fn()} />);

    const chip = screen.getByRole('button', { name: 'Beaches' });
    expect(chip).toBeSelected();
    expect(chip).toHaveStyle({ backgroundColor: colors.light.primary });
  });

  test('is 36dp tall with a hit area that reaches 48dp', async () => {
    await render(<Chip label="Beaches" selected={false} onPress={jest.fn()} />);

    const chip = screen.getByRole('button', { name: 'Beaches' });
    expect(chip).toHaveStyle({ minHeight: 36, minWidth: 48 });
    expect(chip.props.hitSlop).toEqual({ top: 6, bottom: 6, left: 0, right: 0 });
  });
});
