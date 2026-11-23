import type { ReactNode } from 'react';
import { View } from 'react-native';
import { elevation } from '../theme/elevation';
import { useTheme } from '../theme/useTheme';

interface CardProps {
  children?: ReactNode;
  testID?: string;
}

/** DESIGN.md card: coupon-white fill, 20dp corners, 16dp padding, level 1, never a border. */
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
      ]}
    >
      {children}
    </View>
  );
}
