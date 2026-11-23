import { render, screen, userEvent } from '@testing-library/react-native';
import { ErrorState } from '../src/components/ErrorState';
import { colors } from '../src/theme/tokens.generated';

describe('ErrorState', () => {
  test('shows the message as an alert in the error colour', async () => {
    await render(<ErrorState message="We couldn't load your trips. Check your connection." onRetry={jest.fn()} />);

    expect(screen.getByRole('alert')).toBeOnTheScreen();
    expect(screen.getByText("We couldn't load your trips. Check your connection.")).toHaveStyle({ color: colors.light.error });
  });

  test('retries when the button is pressed', async () => {
    const onRetry = jest.fn();
    const user = userEvent.setup();
    await render(<ErrorState message="Something went wrong." onRetry={onRetry} />);

    await user.press(screen.getByRole('button', { name: 'Try again' }));

    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  test('the retry label can be changed', async () => {
    await render(<ErrorState message="Offline." onRetry={jest.fn()} retryLabel="Reload" />);

    expect(screen.getByRole('button', { name: 'Reload' })).toBeOnTheScreen();
  });
});
