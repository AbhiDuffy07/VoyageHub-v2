import { ScrollView, StyleSheet } from 'react-native';
import { Chip } from '../../components/Chip';
import { IconCompass } from '../../components/icons';
import { useTheme } from '../../theme/useTheme';
import { CATEGORY_ICONS } from './categoryIcons';
import { CATEGORY_LABELS, type CategoryKey } from './interimCategory';

export type CategoryFilter = CategoryKey | 'all';

interface CategoryChipsProps {
  /** Only categories with real places (DESIGN.md: a chip shows only when real places exist). */
  categories: readonly CategoryKey[];
  selected: CategoryFilter;
  onSelect: (filter: CategoryFilter) => void;
  /** The real number of places behind the selected chip (Explore's deck size). Left out on Home. */
  selectedCount?: number;
}

/** "All" plus one chip per category, in one scrolling row. One chip is always selected. */
export function CategoryChips({ categories, selected, onSelect, selectedCount }: CategoryChipsProps) {
  const { spacing } = useTheme();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityLabel="Categories"
      style={styles.strip}
      contentContainerStyle={[styles.row, { gap: spacing[2], paddingHorizontal: spacing.gutter, paddingVertical: spacing[1] }]}
    >
      <Chip
        label="All"
        icon={IconCompass}
        selected={selected === 'all'}
        count={selected === 'all' ? selectedCount : undefined}
        onPress={() => onSelect('all')}
      />
      {categories.map(key => (
        <Chip
          key={key}
          label={CATEGORY_LABELS[key]}
          icon={CATEGORY_ICONS[key]}
          selected={selected === key}
          count={selected === key ? selectedCount : undefined}
          onPress={() => onSelect(key)}
        />
      ))}
    </ScrollView>
  );
}

// A horizontal ScrollView grows to fill a column; the strip must stay as tall as its chips.
const styles = StyleSheet.create({ row: { alignItems: 'center' }, strip: { flexGrow: 0 } });
