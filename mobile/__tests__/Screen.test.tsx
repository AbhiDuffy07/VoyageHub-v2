import { render, screen } from '@testing-library/react-native';
import { Screen } from '../src/components/Screen';
import { spacing } from '../src/theme/tokens.generated';

describe('Screen', () => {
  test('uses the 20dp gutter all round by default', async () => {
    await render(<Screen testID="screen" />);

    expect(screen.getByTestId('screen')).toHaveStyle({ padding: spacing.gutter, paddingBottom: spacing.gutter });
  });

  test('a tab screen ends with nav-clearance, so its last item clears the floating nav bar', async () => {
    await render(<Screen testID="screen" clearNav />);

    expect(screen.getByTestId('screen')).toHaveStyle({ paddingBottom: spacing.navClearance });
  });
});
