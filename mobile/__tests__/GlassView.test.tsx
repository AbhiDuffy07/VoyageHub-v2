import { render, screen } from '@testing-library/react-native';
import { GlassView } from '../src/components/GlassView';
import { Text } from '../src/components/Text';
import { colors, rounded } from '../src/theme/tokens.generated';

describe('GlassView', () => {
  test('shows its children', async () => {
    await render(
      <GlassView testID="glass">
        <Text>Eiffel Tower</Text>
      </GlassView>,
    );

    expect(screen.getByText('Eiffel Tower')).toBeOnTheScreen();
  });

  test('light glass uses the glass token and the card radius by default', async () => {
    await render(<GlassView testID="glass" />);

    expect(screen.getByTestId('glass')).toHaveStyle({ backgroundColor: colors.light.glass, borderRadius: rounded.card });
  });

  test('ink glass uses the glass-ink token (the City info bar, the onboarding panel)', async () => {
    await render(<GlassView testID="glass" tone="ink" />);

    expect(screen.getByTestId('glass')).toHaveStyle({ backgroundColor: colors.light.glassInk });
  });
});
