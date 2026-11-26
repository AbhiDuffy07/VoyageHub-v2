import { CircleAlert } from 'lucide-react-native';
import type { ComponentRef, Ref } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { useTheme } from '../theme/useTheme';
import { Text } from './Text';

interface TextFieldProps extends Omit<TextInputProps, 'style' | 'accessibilityLabel' | 'placeholderTextColor'> {
  /** Shown above the field and used as its accessibility label. */
  label: string;
  /** Plain words about what is wrong and what to do. Shown with an icon, never colour alone. */
  error?: string | null;
  /** React 19 passes ref as a prop; Explore uses it to put the keyboard up. */
  ref?: Ref<ComponentRef<typeof TextInput>>;
}

// DESIGN.md search-field / input: pill, 48dp tall.
const HEIGHT = 48;
const ICON_SIZE = 16;

export function TextField({ label, error, ref, ...inputProps }: TextFieldProps) {
  const { colors, rounded, spacing, typography } = useTheme();
  // The visible label is hidden from screen readers: the input already carries it, and reading it twice is noise.
  return (
    <View style={{ gap: spacing[1] }}>
      <Text variant="labelMedium" color="onSurfaceVariant" importantForAccessibility="no">
        {label}
      </Text>
      <TextInput
        ref={ref}
        accessibilityLabel={label}
        placeholderTextColor={colors.onSurfaceVariant}
        {...inputProps}
        style={[
          typography.bodyLarge,
          styles.input,
          {
            color: colors.onSurface,
            backgroundColor: colors.surfaceContainerHigh,
            borderRadius: rounded.pill,
            paddingHorizontal: spacing[4],
          },
        ]}
      />
      {error ? (
        <View accessible accessibilityRole="alert" style={[styles.error, { gap: spacing[1] }]}>
          <CircleAlert size={ICON_SIZE} color={colors.error} />
          <Text variant="bodySmall" color="error">
            {error}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  input: { minHeight: HEIGHT },
  error: { flexDirection: 'row', alignItems: 'center' },
});
