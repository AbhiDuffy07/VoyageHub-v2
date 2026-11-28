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

describe('Button v2 variants', () => {
  test('accent is lime with ink text, 48dp tall', async () => {
    await render(<Button label="Next" variant="accent" onPress={jest.fn()} />);

    expect(screen.getByRole('button', { name: 'Next' })).toHaveStyle({ backgroundColor: colors.light.accent, minHeight: 48 });
  });

  test('primary is 56dp tall; tonal is 44dp with a hit area that reaches 48dp', async () => {
    await render(
      <>
        <Button label="Main" onPress={jest.fn()} />
        <Button label="Second" variant="tonal" onPress={jest.fn()} />
      </>,
    );

    expect(screen.getByRole('button', { name: 'Main' })).toHaveStyle({ minHeight: 56 });
    expect(screen.getByRole('button', { name: 'Second' })).toHaveStyle({ minHeight: 44 });
    expect(screen.getByRole('button', { name: 'Second' }).props.hitSlop).toEqual({ top: 2, bottom: 2, left: 0, right: 0 });
  });
});
