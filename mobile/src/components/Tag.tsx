import type { AppIcon } from './icons';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '../theme/useTheme';
import { Text } from './Text';

interface TagProps {
  icon: AppIcon;
  /** Sentence case, never caps (DESIGN.md). Words plus an icon, so the source is never shown by colour alone. */
  label: string;
  /** ai: lime with ink (`ai-tag`), for AI content only. */
  tone?: 'neutral' | 'ai';
}

const ICON_SIZE = 14;

/** A small pill that says where something came from, such as "AI suggestion". */
export function Tag({ icon: Icon, label, tone = 'neutral' }: TagProps) {
  const { colors, rounded, spacing } = useTheme();
  const ai = tone === 'ai';
  return (
    <View
      testID="tag"
      accessible
      accessibilityLabel={label}
      style={[
        styles.row,
        {
          backgroundColor: ai ? colors.aiTag : colors.surfaceContainerHigh,
          borderRadius: rounded.pill,
          paddingHorizontal: spacing[2],
          paddingVertical: spacing[1],
          gap: spacing[1],
        },
      ]}
    >
      <Icon size={ICON_SIZE} color={ai ? colors.onAiTag : colors.onSurfaceVariant} />
      <Text variant="labelMedium" color={ai ? 'onAiTag' : 'onSurfaceVariant'}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start' } });
