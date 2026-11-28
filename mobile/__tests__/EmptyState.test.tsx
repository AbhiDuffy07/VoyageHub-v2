import { render, screen, userEvent } from '@testing-library/react-native';
import { IconMap } from '../src/components/icons';
import { EmptyState } from '../src/components/EmptyState';

describe('EmptyState', () => {
  test('says what goes here and offers one action', async () => {
    const onAction = jest.fn();
    const user = userEvent.setup();
    await render(<EmptyState icon={IconMap} message="Your saved trips will show up here." actionLabel="Plan a trip" onAction={onAction} />);

    expect(screen.getByText('Your saved trips will show up here.')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Plan a trip' }));

    expect(onAction).toHaveBeenCalledTimes(1);
  });

  test('shows no button when there is no action', async () => {
    await render(<EmptyState icon={IconMap} message="Nothing here yet." />);

    expect(screen.queryByRole('button')).not.toBeOnTheScreen();
  });
});
