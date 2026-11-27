import { render, screen, userEvent } from '@testing-library/react-native';
import { Button } from '../src/components/Button';
import { colors } from '../src/theme/tokens.generated';

describe('Button', () => {
  test('shows its label as a button and calls onPress when pressed', async () => {
    const onPress = jest.fn();
    const user = userEvent.setup();
    await render(<Button label="Send code" onPress={onPress} />);

    await user.press(screen.getByRole('button', { name: 'Send code' }));

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  test('does nothing when disabled, and says it is disabled', async () => {
    const onPress = jest.fn();
    const user = userEvent.setup();
    await render(<Button label="Send code" onPress={onPress} disabled />);

    await user.press(screen.getByRole('button', { name: 'Send code' }));

    expect(onPress).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Send code' })).toBeDisabled();
  });

  test('ignores presses while loading, and is announced as busy', async () => {
    const onPress = jest.fn();
    const user = userEvent.setup();
    await render(<Button label="Send code" onPress={onPress} loading />);

    await user.press(screen.getByRole('button', { name: 'Send code' }));

    expect(onPress).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Send code' })).toBeBusy();
  });

  test('primary uses the primary colour token', async () => {
    await render(<Button label="Go" onPress={jest.fn()} />);

    expect(screen.getByRole('button', { name: 'Go' })).toHaveStyle({ backgroundColor: colors.light.primary });
  });

  test('tonal uses the primary-container colour token', async () => {
    await render(<Button label="Go" variant="tonal" onPress={jest.fn()} />);

    expect(screen.getByRole('button', { name: 'Go' })).toHaveStyle({ backgroundColor: colors.light.primaryContainer });
  });

  test('danger uses the error colour token, for actions that destroy data', async () => {
    await render(<Button label="Delete my account" variant="danger" onPress={jest.fn()} />);

    expect(screen.getByRole('button', { name: 'Delete my account' })).toHaveStyle({ backgroundColor: colors.light.error });
  });
});
