import { render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Animated } from 'react-native';
import { Skeleton } from '../src/components/Skeleton';
import { colors } from '../src/theme/tokens.generated';

function reduceMotion(enabled: boolean) {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(enabled);
}

afterEach(() => jest.restoreAllMocks());

describe('Skeleton', () => {
  test('is a block in the surface-container colour, hidden from screen readers', async () => {
    reduceMotion(true);
    await render(<Skeleton testID="sk" width={120} height={20} />);

    // Hidden from screen readers on purpose, so the query must include hidden elements.
    const block = screen.getByTestId('sk', { includeHiddenElements: true });
    expect(block).toHaveStyle({ width: 120, height: 20, backgroundColor: colors.light.surfaceContainer });
    expect(block.props.importantForAccessibility).toBe('no-hide-descendants');
  });

  test('pulses when motion is allowed', async () => {
    reduceMotion(false);
    const loop = jest.spyOn(Animated, 'loop');

    await render(<Skeleton width={120} height={20} />);

    expect(loop).toHaveBeenCalled();
  });

  test('stays still when the user has reduced motion on', async () => {
    reduceMotion(true);
    const loop = jest.spyOn(Animated, 'loop');

    await render(<Skeleton width={120} height={20} />);

    expect(loop).not.toHaveBeenCalled();
  });
});
