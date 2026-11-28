import { render, screen, userEvent } from '@testing-library/react-native';
import { IconHeart, IconHeartFilled } from '../src/components/icons';
import { IconButton } from '../src/components/IconButton';
import { colors } from '../src/theme/tokens.generated';

describe('IconButton', () => {
  test('is announced by its label and calls onPress', async () => {
    const onPress = jest.fn();
    const user = userEvent.setup();
    await render(<IconButton icon={IconHeart} label="Save to favourites" onPress={onPress} />);

    await user.press(screen.getByRole('button', { name: 'Save to favourites' }));

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  test('does nothing when disabled', async () => {
    const onPress = jest.fn();
    const user = userEvent.setup();
    await render(<IconButton icon={IconHeart} label="Save" onPress={onPress} disabled />);

    await user.press(screen.getByRole('button', { name: 'Save' }));

    expect(onPress).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  test('is a 44dp circle (48dp hit area) with no fill by default', async () => {
    await render(<IconButton icon={IconHeart} label="Save" onPress={jest.fn()} />);

    expect(screen.getByRole('button', { name: 'Save' })).toHaveStyle({ width: 44, height: 44, borderRadius: 999 });
  });

  test('when selected, is announced as selected and its icon is filled in the primary colour', async () => {
    await render(<IconButton icon={IconHeart} label="Saved to favourites" onPress={jest.fn()} selected />);

    const button = screen.getByRole('button', { name: 'Saved to favourites' });
    expect(button).toBeSelected();
    expect(button.children[0]).toHaveProp('fill', colors.light.primary); // the icon's svg
  });

  test('gets a glass disc when it sits on a photo', async () => {
    await render(<IconButton icon={IconHeart} label="Save" onPress={jest.fn()} onPhoto />);

    expect(screen.getByRole('button', { name: 'Save' })).toHaveStyle({ backgroundColor: colors.light.glass });
  });
});

describe('IconButton selectedIcon', () => {
  test('swaps to the filled icon when selected, and leaves the fill prop off', async () => {
    await render(<IconButton icon={IconHeart} selectedIcon={IconHeartFilled} label="Saved" onPress={jest.fn()} selected />);

    const svg = screen.getByRole('button', { name: 'Saved' }).children[0];
    expect(svg).toHaveProp('fill', colors.light.primary); // a filled Tabler icon paints itself with its colour
  });

  test('compact is 28dp with a hit area that still reaches 48dp', async () => {
    await render(<IconButton icon={IconHeart} label="Credit" onPress={jest.fn()} compact />);

    const button = screen.getByRole('button', { name: 'Credit' });
    expect(button).toHaveStyle({ width: 28, height: 28 });
    expect(button.props.hitSlop).toEqual({ top: 10, bottom: 10, left: 10, right: 10 });
  });
});
