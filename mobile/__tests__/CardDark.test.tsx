import { render, screen } from '@testing-library/react-native';
import { Card } from '../src/components/Card';
import { colors } from '../src/theme/tokens.generated';

jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({ __esModule: true, default: () => 'dark' }));

describe('Card in dark mode', () => {
  test('has a hairline outline-variant border instead of a shadow', async () => {
    await render(<Card testID="card" />);

    expect(screen.getByTestId('card')).toHaveStyle({ borderWidth: 1, borderColor: colors.dark.outlineVariant });
  });
});
