import { useEffect, useRef, type ComponentRef } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Chip } from '../../components/Chip';
import { IconCompass } from '../../components/icons';
import type { CategoryKey } from '../../services/catalogue/categories';
import { useTheme } from '../../theme/useTheme';
import { CATEGORY_ICONS, CATEGORY_LABELS } from './categoryDisplay';

export type CategoryFilter = CategoryKey | 'all';

// Long enough for one layout pass after a selection change.
const SETTLE_MS = 100;

interface CategoryChipsProps {
  /** Only categories with real places (DESIGN.md: a chip shows only when real places exist). */
  categories: readonly CategoryKey[];
  selected: CategoryFilter;
  onSelect: (filter: CategoryFilter) => void;
  /** The real number of places behind the selected chip (Explore's deck size). Left out on Home. */
  selectedCount?: number;
  /** A real count on every chip (City's Attractions, where the whole city is loaded). Wins over selectedCount. */
  counts?: ReadonlyMap<CategoryFilter, number>;
}

/** "All" plus one chip per category, in one scrolling row. One chip is always selected, and kept in view. */
export function CategoryChips({ categories, selected, onSelect, selectedCount, counts }: CategoryChipsProps) {
  const { spacing } = useTheme();
  const strip = useRef<ComponentRef<typeof ScrollView>>(null);
  const offsets = useRef(new Map<CategoryFilter, number>());

  // A chip chosen from elsewhere (Home's "See all") may sit off-screen: bring it in, with a gutter before it.
  // Read its position after the row has re-laid out: moving the count from one chip to another shifts it.
  useEffect(() => {
    const timer = setTimeout(() => {
      const x = offsets.current.get(selected);
      if (x !== undefined) {
        strip.current?.scrollTo({ x: Math.max(0, x - spacing.gutter), animated: true });
      }
    }, SETTLE_MS);
    return () => clearTimeout(timer);
  }, [selected, spacing.gutter]);

  const chip = (key: CategoryFilter, label: string, icon: typeof IconCompass) => (
    <View key={key} onLayout={event => offsets.current.set(key, event.nativeEvent.layout.x)}>
      <Chip
        label={label}
        icon={icon}
        selected={selected === key}
        count={counts ? counts.get(key) : selected === key ? selectedCount : undefined}
        onPress={() => onSelect(key)}
      />
    </View>
  );

  return (
    <ScrollView
      ref={strip}
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityLabel="Categories"
      style={styles.strip}
      contentContainerStyle={[styles.row, { gap: spacing[2], paddingHorizontal: spacing.gutter, paddingVertical: spacing[1] }]}
    >
      {chip('all', 'All', IconCompass)}
      {categories.map(key => chip(key, CATEGORY_LABELS[key], CATEGORY_ICONS[key]))}
    </ScrollView>
  );
}

// A horizontal ScrollView grows to fill a column; the strip must stay as tall as its chips.
const styles = StyleSheet.create({ row: { alignItems: 'center' }, strip: { flexGrow: 0 } });
