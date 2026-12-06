import { useMemo, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import { CatalogueImage } from '../../components/CatalogueImage';
import { GlassView } from '../../components/GlassView';
import { IconInfoCircle, strokeFor } from '../../components/icons';
import { Text } from '../../components/Text';
import { elevation } from '../../theme/elevation';
import { useTheme } from '../../theme/useTheme';
import { layoutMap, layoutRoute, nextInCluster, SELECTED_LABEL, type Located, type Marker } from './mapLayout';
import { RouteLayer } from './RouteLayer';
import type { ShowcasePlace } from './showcasePlaces';

interface MapPreviewProps {
  places: ShowcasePlace[];
  selectedKey: string | null;
  /** A pin selects its place; a count bubble selects its first place, which then stands out on its own. */
  onSelect: (key: string) => void;
  /** Give it a height, or flex in a column: the map measures itself. */
  style?: StyleProp<ViewStyle>;
  /** A day's stops in order: drawn as a route with numbered pins instead of the photo pins. */
  route?: Located[];
  /** With `route`: how many legs are drawn so far, and which pins (see RouteLayer). */
  drawn?: number;
  routePins?: 'numbered' | 'progress';
  /** Replaces "Map preview" in the badge; it always starts with "Map preview". */
  label?: string;
  /** Sits at the bottom right, such as "Open map". */
  action?: ReactNode;
}

// DESIGN.md "Explore: map mode": 52 dp photo pins and bubbles, 68 dp selected pin with a lime ring inside an ink ring.
const PIN = 52;
const SELECTED = 68;
const RING = 3;
const POINTER = 10;
const LABEL_ICON = 16;
// The layout keeps other markers out of this label's way, so both read the same numbers.
const LABEL_WIDTH = SELECTED_LABEL.width;
// Height of the bottom strip that holds the badge and action pill: route stops are laid out above it.
const BADGE_STRIP = 56;
// Fixed-size chrome: its words grow with the user's font size only so far (like the tab bar), so they never overlap.
const CHROME_TEXT_GROWTH = 1.3;

function PinMarker({ marker, selected, onSelect }: { marker: Extract<Marker<ShowcasePlace>, { kind: 'pin' }>; selected: boolean; onSelect: () => void }) {
  const { colors, rounded, spacing, scheme } = useTheme();
  const size = selected ? SELECTED : PIN;
  const { item } = marker;
  return (
    <View pointerEvents="box-none" style={[styles.marker, selected && styles.front, { left: marker.x - size / 2, top: marker.y - size / 2 }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={item.name}
        accessibilityState={{ selected }}
        onPress={onSelect}
        style={[
          { width: size, height: size, borderRadius: rounded.md + RING, borderWidth: RING, borderColor: selected ? colors.onAccent : colors.mapPin, backgroundColor: colors.mapPin },
          elevation(scheme, 2),
        ]}
      >
        <View style={[styles.fill, styles.clip, { borderRadius: rounded.md }, selected && [styles.ring, { borderColor: colors.accent }]]}>
          <CatalogueImage photo={item.photo} fill />
        </View>
      </Pressable>
      <View style={[styles.pointer, { backgroundColor: selected ? colors.onAccent : colors.mapPin }]} />
      {selected ? (
        // Absolute and centred under the pin, so a long name never moves the pin off its real point.
        <View pointerEvents="none" style={[styles.labelSlot, { top: size / 2 + SELECTED_LABEL.top, left: (size - LABEL_WIDTH) / 2 }]}>
          <View style={[{ borderRadius: rounded.pill, backgroundColor: colors.surfaceContainerLowest, paddingHorizontal: spacing[3], paddingVertical: spacing[1] }, elevation(scheme, 1)]}>
            <Text variant="titleSmall" numberOfLines={1}>
              {item.name}
            </Text>
          </View>
        </View>
      ) : null}
    </View>
  );
}

function ClusterMarker({ marker, onSelect }: { marker: Extract<Marker<ShowcasePlace>, { kind: 'cluster' }>; onSelect: () => void }) {
  const { colors, rounded, scheme } = useTheme();
  const names = marker.items.map(item => item.name).join(', ');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${marker.items.length} places here: ${names}`}
      onPress={onSelect}
      style={[
        styles.marker,
        styles.centre,
        { left: marker.x - PIN / 2, top: marker.y - PIN / 2, width: PIN, height: PIN, borderRadius: rounded.pill, borderWidth: RING, borderColor: colors.mapPin, backgroundColor: colors.navActive },
        elevation(scheme, 2),
      ]}
    >
      <Text variant="titleMedium" color="onNavActive" style={styles.tabular}>
        {marker.items.length}
      </Text>
    </Pressable>
  );
}

/**
 * A static map of real places (DESIGN.md "Map"): a plain tint with photo pins at their real coordinates, and count
 * bubbles where pins would overlap. No roads or rivers are drawn: we have only the places' coordinates, and a
 * made-up street plan would look like a real map. Always labelled "Map preview" until a map provider is chosen.
 */
export function MapPreview({ places, selectedKey, onSelect, style, route, drawn, routePins, label, action }: MapPreviewProps) {
  const { colors, rounded, spacing } = useTheme();
  const [size, setSize] = useState({ width: 0, height: 0 });
  const layout = useMemo(() => layoutMap(route ? [] : places, size, selectedKey), [route, places, size, selectedKey]);
  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setSize(old => (old.width === width && old.height === height ? old : { width, height }));
  };
  const routeSize = useMemo(() => ({ width: size.width, height: Math.max(size.height - BADGE_STRIP, 0) }), [size]);
  const shownItems: Located[] = route ?? places;
  const routeOffMap = useMemo(() => (route ? layoutRoute(route, routeSize).offMap : 0), [route, routeSize]);
  const offMap = route ? routeOffMap : layout.offMap;
  const pinned = shownItems.length - offMap - shownItems.filter(p => p.lat === null || p.long === null).length;
  const noun = route ? ['stop', 'stops'] : ['place', 'places'];

  return (
    <View
      testID="map-preview"
      onLayout={onLayout}
      accessibilityLabel={`Map preview with ${pinned} ${pinned === 1 ? noun[0] : noun[1]}`}
      style={[styles.clip, { backgroundColor: colors.map, borderRadius: rounded.card }, style]}
    >
      {route && routeSize.width > 0 && routeSize.height > 0 ? <RouteLayer stops={route} size={routeSize} drawn={drawn} pins={routePins} /> : null}
      {size.width > 0 && size.height > 0
        ? layout.markers.map(marker =>
            marker.kind === 'pin' ? (
              <PinMarker key={marker.item.key} marker={marker} selected={marker.item.key === selectedKey} onSelect={() => onSelect(marker.item.key)} />
            ) : (
              <ClusterMarker key={marker.items.map(i => i.key).join('|')} marker={marker} onSelect={() => onSelect(nextInCluster(marker.items, places, selectedKey))} />
            ),
          )
        : null}
      <GlassView radius="pill" style={[styles.badge, { left: spacing[3], bottom: spacing[3], paddingHorizontal: spacing[3], paddingVertical: spacing[2], gap: spacing[2] }]}>
        <IconInfoCircle size={LABEL_ICON} strokeWidth={strokeFor(LABEL_ICON)} color={colors.onGlass} />
        <Text variant="labelLarge" color="onGlass" numberOfLines={1} maxFontSizeMultiplier={CHROME_TEXT_GROWTH}>
          {label ?? (offMap > 0 ? `Map preview · ${offMap} further out` : 'Map preview')}
        </Text>
      </GlassView>
      {action ? <View style={[styles.action, { right: spacing[3], bottom: spacing[3] }]}>{action}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  clip: { overflow: 'hidden' },
  centre: { alignItems: 'center', justifyContent: 'center' },
  marker: { position: 'absolute', alignItems: 'center' },
  front: { zIndex: 2 },
  ring: { borderWidth: RING },
  pointer: { width: POINTER, height: POINTER, marginTop: -POINTER / 2 - RING, transform: [{ rotate: '45deg' }], zIndex: -1 },
  labelSlot: { position: 'absolute', width: LABEL_WIDTH, alignItems: 'center' },
  badge: { position: 'absolute', flexDirection: 'row', alignItems: 'center' },
  action: { position: 'absolute' },
  tabular: { fontVariant: ['tabular-nums'] },
});
