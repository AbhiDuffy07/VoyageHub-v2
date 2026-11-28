import type { ReactNode } from 'react';
import { View } from 'react-native';
import { elevation } from '../theme/elevation';
import { useTheme } from '../theme/useTheme';

interface CardProps {
  children?: ReactNode;
  testID?: string;
}

// DESIGN.md Elevation: dark mode has no shadow at level 1; a 1dp hairline separates the card from the page instead.
const DARK_BORDER = 1;

/** DESIGN.md card: white (raised grey in dark), 24dp corners, 16dp padding, level 1. */
export function Card({ children, testID }: CardProps) {
  const { colors, rounded, spacing, scheme } = useTheme();
  return (
    <View
      testID={testID}
      style={[
        {
          backgroundColor: colors.surfaceContainerLowest,
          borderRadius: rounded.card,
          padding: spacing.cardPadding,
        },
        elevation(scheme, 1),
        scheme === 'dark' && { borderWidth: DARK_BORDER, borderColor: colors.outlineVariant },
      ]}
    >
      {children}
    </View>
  );
}
