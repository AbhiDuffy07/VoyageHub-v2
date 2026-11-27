import { render, screen, userEvent } from '@testing-library/react-native';
import { Heart } from 'lucide-react-native';
import { IconButton } from '../src/components/IconButton';
import { colors } from '../src/theme/tokens.generated';

describe('IconButton', () => {
  test('is announced by its label and calls onPress', async () => {
    const onPress = jest.fn();
    const user = userEvent.setup();
    await render(<IconButton icon={Heart} label="Save to favourites" onPress={onPress} />);

    await user.press(screen.getByRole('button', { name: 'Save to favourites' }));

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  test('does nothing when disabled', async () => {
    const onPress = jest.fn();
    const user = userEvent.setup();
    await render(<IconButton icon={Heart} label="Save" onPress={onPress} disabled />);

    await user.press(screen.getByRole('button', { name: 'Save' }));

    expect(onPress).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  test('is a 48dp circle with no fill by default', async () => {
    await render(<IconButton icon={Heart} label="Save" onPress={jest.fn()} />);

    expect(screen.getByRole('button', { name: 'Save' })).toHaveStyle({ width: 48, height: 48, borderRadius: 999 });
  });

  test('when selected, is announced as selected and its icon is filled in the primary colour', async () => {
    await render(<IconButton icon={Heart} label="Saved to favourites" onPress={jest.fn()} selected />);

    const button = screen.getByRole('button', { name: 'Saved to favourites' });
    expect(button).toBeSelected();
    expect(button.children[0]).toHaveProp('fill', colors.light.primary); // the icon's svg
  });

  test('gets a scrim disc when it sits on a photo', async () => {
    await render(<IconButton icon={Heart} label="Save" onPress={jest.fn()} onPhoto />);

    expect(screen.getByRole('button', { name: 'Save' })).toHaveStyle({ backgroundColor: colors.light.scrim });
  });
});
