import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { render, screen, userEvent } from '@testing-library/react-native';
import { FloatingTabBar } from '../src/navigation/FloatingTabBar';
import { colors } from '../src/theme/tokens.generated';

const NAMES = ['Home', 'Explore', 'Plan', 'Trips', 'Profile'] as const;

function props(index: number, defaultPrevented = false) {
  const routes = NAMES.map(name => ({ key: `${name}-key`, name }));
  const navigation = {
    emit: jest.fn(() => ({ defaultPrevented })),
    navigate: jest.fn(),
  };
  const descriptors = Object.fromEntries(routes.map(route => [route.key, { options: {} }]));
  const barProps = { state: { routes, index }, descriptors, navigation, insets: { top: 0, bottom: 0, left: 0, right: 0 } };
  return { barProps: barProps as unknown as BottomTabBarProps, navigation };
}

describe('FloatingTabBar', () => {
  test('has five buttons: four places and the raised "Plan with AI" button', async () => {
    const { barProps } = props(0);
    await render(<FloatingTabBar {...barProps} />);

    for (const name of ['Home', 'Explore', 'Plan with AI', 'Trips', 'Profile']) {
      expect(screen.getByRole('button', { name })).toBeOnTheScreen();
    }
  });

  test('only the active place shows its label, as an ink pill; the others are icon-only', async () => {
    const { barProps } = props(3);
    await render(<FloatingTabBar {...barProps} />);

    expect(screen.getByRole('button', { name: 'Trips' })).toBeSelected();
    expect(screen.getByRole('button', { name: 'Trips' })).toHaveStyle({ backgroundColor: colors.light.navActive });
    expect(screen.getByText('Trips')).toBeOnTheScreen();
    expect(screen.queryByText('Home')).not.toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Home' })).not.toBeSelected();
  });

  test('the Plan button always shows its caption, and is never the selected place', async () => {
    const { barProps } = props(0);
    await render(<FloatingTabBar {...barProps} />);

    expect(screen.getByText('Plan with AI')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Plan with AI' })).not.toBeSelected();
  });

  test('pressing an inactive place goes there', async () => {
    const { barProps, navigation } = props(0);
    await render(<FloatingTabBar {...barProps} />);

    await userEvent.setup().press(screen.getByRole('button', { name: 'Explore' }));

    expect(navigation.emit).toHaveBeenCalledWith({ type: 'tabPress', target: 'Explore-key', canPreventDefault: true });
    expect(navigation.navigate).toHaveBeenCalledWith('Explore', undefined);
  });

  test('a press the app cancels (the Plan button opens the Planner instead) does not navigate', async () => {
    const { barProps, navigation } = props(0, true);
    await render(<FloatingTabBar {...barProps} />);

    await userEvent.setup().press(screen.getByRole('button', { name: 'Plan with AI' }));

    expect(navigation.emit).toHaveBeenCalledTimes(1);
    expect(navigation.navigate).not.toHaveBeenCalled();
  });

  test('pressing the place that is already open does nothing', async () => {
    const { barProps, navigation } = props(0);
    await render(<FloatingTabBar {...barProps} />);

    await userEvent.setup().press(screen.getByRole('button', { name: 'Home' }));

    expect(navigation.navigate).not.toHaveBeenCalled();
  });
});

describe('FloatingTabBar keyboard and unknown tabs', () => {
  test('hides while the keyboard is open (Explore search), and returns when it closes', async () => {
    const { Keyboard } = require('react-native');
    const { act } = require('@testing-library/react-native');
    const handlers: Record<string, () => void> = {};
    jest.spyOn(Keyboard, 'addListener').mockImplementation(((event: string, handler: () => void) => {
      handlers[event] = handler;
      return { remove: jest.fn() };
    }) as never);
    const { barProps } = props(1);
    await render(<FloatingTabBar {...barProps} />);

    await act(async () => handlers.keyboardDidShow());
    expect(screen.queryByRole('button', { name: 'Plan with AI' })).not.toBeOnTheScreen();

    await act(async () => handlers.keyboardDidHide());
    expect(screen.getByRole('button', { name: 'Plan with AI' })).toBeOnTheScreen();
    jest.restoreAllMocks();
  });

  test('a tab it has no icon for is left out instead of crashing the bar', async () => {
    const { barProps } = props(0);
    const extra = { key: 'Extra-key', name: 'Extra' };
    const withExtra = {
      ...barProps,
      state: { ...barProps.state, routes: [...barProps.state.routes, extra] },
      descriptors: { ...barProps.descriptors, [extra.key]: { options: {} } },
    } as unknown as BottomTabBarProps;

    await render(<FloatingTabBar {...withExtra} />);

    expect(screen.getByRole('button', { name: 'Plan with AI' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Extra' })).not.toBeOnTheScreen();
  });
});

describe('FloatingTabBar active pill', () => {
  test('is constrained so it ends before the raised button, and its label fits on one line', async () => {
    const { barProps } = props(1);
    await render(<FloatingTabBar {...barProps} />);

    const pill = screen.getByRole('button', { name: 'Explore' });
    expect(pill).toHaveStyle({ maxWidth: expect.any(Number) });
    const label = screen.getByText('Explore');
    expect(label.props).toMatchObject({ numberOfLines: 1, adjustsFontSizeToFit: true, maxFontSizeMultiplier: 1.1 });
  });
});
