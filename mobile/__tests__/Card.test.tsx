import { render, screen } from '@testing-library/react-native';
import { Card } from '../src/components/Card';
import { Text } from '../src/components/Text';
import { colors, rounded, spacing } from '../src/theme/tokens.generated';

describe('Card', () => {
  test('shows its children', async () => {
    await render(
      <Card testID="card">
        <Text>Lisbon</Text>
      </Card>,
    );

    expect(screen.getByText('Lisbon')).toBeOnTheScreen();
  });

  test('uses the card tokens: coupon white, 20dp corners, 16dp padding, no border', async () => {
    await render(<Card testID="card" />);

    const card = screen.getByTestId('card');
    expect(card).toHaveStyle({
      backgroundColor: colors.light.surfaceContainerLowest,
      borderRadius: rounded.card,
      padding: spacing.cardPadding,
    });
    expect(card).not.toHaveStyle({ borderWidth: 1 });
  });
});
