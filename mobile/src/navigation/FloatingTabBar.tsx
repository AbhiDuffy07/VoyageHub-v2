import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useEffect, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { IconHome2, IconPlaneDeparture, IconRoute, IconUserCircle, IconWorld, strokeFor, type AppIcon } from '../components/icons';
import { Text } from '../components/Text';
import { elevation } from '../theme/elevation';
import { useTheme } from '../theme/useTheme';
import { activePillLayout, BAR_HEIGHT, IDLE_WIDTH, RING_SIZE, tabBarBottom } from './tabBarLayout';

const PLACES: Record<string, AppIcon> = { Home: IconHome2, Explore: IconWorld, Trips: IconPlaneDeparture, Profile: IconUserCircle };
const PLAN = 'Plan';
const PLAN_LABEL = 'Plan with AI';

// DESIGN.md Navigation bar: a floating 68dp pill, 20dp from the screen edges and 28dp from the bottom; the AI button is 64dp,
// raised 20dp, on a 6dp ring in the page colour.
const TAB_HEIGHT = 48;
// An idle tab is 40dp wide (IDLE_WIDTH) so a labelled pill fits beside it; hitSlop restores the 48dp target.
const IDLE_HIT_SLOP = { top: 0, bottom: 0, left: 4, right: 4 };
// Tab labels grow with the user's font size only a little, so they always fit beside the raised button.
const LABEL_MAX_SCALE = 1.1;
const LABEL_MIN_FIT_SCALE = 0.8;
const ICON_SIZE = 22;
const FAB_SIZE = 64;
const FAB_RAISE = 20;
const FAB_RING = 6;
const FAB_ICON_SIZE = 28;
const DARK_BORDER = 1;
const PRESSED_SCALE = 0.94;

function useKeyboardOpen(): boolean {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setOpen(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return open;
}

/** The bottom bar: four places around a raised "Plan with AI" button. The active place is a pill with its label. */
export function FloatingTabBar({ state, navigation }: BottomTabBarProps) {
  const { colors, rounded, spacing, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const keyboardOpen = useKeyboardOpen();
  const { width: windowWidth } = useWindowDimensions();
  const pill = activePillLayout(windowWidth);

  function press(name: string, key: string, params: object | undefined, focused: boolean) {
    const event = navigation.emit({ type: 'tabPress', target: key, canPreventDefault: true });
    if (!focused && !event.defaultPrevented) {
      navigation.navigate(name, params);
    }
  }

  function renderPlace(index: number) {
    const route = state.routes[index];
    const focused = state.index === index;
    const Icon = PLACES[route.name];
    if (!Icon) {
      return null; // a tab this bar has no icon for is left out rather than crashing the whole bar
    }
    const tint = focused ? colors.onNavActive : colors.onNav;
    return (
      <Pressable
        key={route.key}
        accessibilityRole="button"
        accessibilityLabel={route.name}
        accessibilityState={{ selected: focused }}
        hitSlop={IDLE_HIT_SLOP}
        onPress={() => press(route.name, route.key, route.params, focused)}
        style={[
          styles.place,
          { height: TAB_HEIGHT, borderRadius: rounded.pill },
          focused
            ? { backgroundColor: colors.navActive, maxWidth: pill.maxWidth, paddingLeft: spacing[3], paddingRight: pill.showLabel ? spacing[2] : spacing[3], gap: spacing[1] }
            : styles.placeIdle,
        ]}
      >
        <Icon size={ICON_SIZE} strokeWidth={strokeFor(ICON_SIZE)} color={tint} />
        {focused && pill.showLabel ? (
          <Text
            variant="labelLarge"
            color="onNavActive"
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={LABEL_MIN_FIT_SCALE}
            maxFontSizeMultiplier={LABEL_MAX_SCALE}
            style={styles.label}
          >
            {route.name}
          </Text>
        ) : null}
      </Pressable>
    );
  }

  const planIndex = state.routes.findIndex(route => route.name === PLAN);
  const plan = state.routes[planIndex];
  if (keyboardOpen || !plan) {
    return null; // typing: the bar would float over the results (Explore search). No Plan route: nothing to build around.
  }
  const left = state.routes.slice(0, planIndex).map((_, index) => renderPlace(index));
  const right = state.routes.slice(planIndex + 1).map((_, offset) => renderPlace(planIndex + 1 + offset));

  return (
    <View
      pointerEvents="box-none"
      style={[styles.wrap, { left: spacing.gutter, right: spacing.gutter, bottom: tabBarBottom(insets.bottom) }]}
    >
      <View
        style={[
          styles.bar,
          {
            height: BAR_HEIGHT,
            borderRadius: rounded.pill,
            backgroundColor: colors.navBar,
            paddingHorizontal: spacing[1],
          },
          elevation(scheme, 2),
          scheme === 'dark' && { borderWidth: DARK_BORDER, borderColor: colors.outlineVariant },
        ]}
      >
        <View style={styles.group}>{left}</View>
        <View style={{ width: RING_SIZE }} />
        <View style={styles.group}>{right}</View>
      </View>
      <View pointerEvents="box-none" style={[styles.fabSlot, { top: -FAB_RAISE - FAB_RING }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={PLAN_LABEL}
          onPress={() => press(plan.name, plan.key, plan.params, false)}
          style={({ pressed }) => [
            styles.ring,
            { backgroundColor: colors.surface, borderRadius: rounded.pill },
            elevation(scheme, 2),
            pressed && { transform: [{ scale: PRESSED_SCALE }] },
          ]}
        >
          <View style={[styles.fab, { backgroundColor: colors.aiFab, borderRadius: rounded.pill }]}>
            <IconRoute size={FAB_ICON_SIZE} strokeWidth={strokeFor(FAB_ICON_SIZE)} color={colors.onAiFab} />
          </View>
        </Pressable>
      </View>
      <Text pointerEvents="none" variant="labelSmall" color="onNav" maxFontSizeMultiplier={LABEL_MAX_SCALE} style={[styles.caption, { bottom: spacing[1] }]}>
        {PLAN_LABEL}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute' },
  bar: { flexDirection: 'row', alignItems: 'center' },
  group: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around' },
  place: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  placeIdle: { width: IDLE_WIDTH },
  label: { flexShrink: 1 },
  fabSlot: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  ring: { width: RING_SIZE, height: RING_SIZE, alignItems: 'center', justifyContent: 'center' },
  fab: { width: FAB_SIZE, height: FAB_SIZE, alignItems: 'center', justifyContent: 'center' },
  caption: { position: 'absolute', left: 0, right: 0, textAlign: 'center' },
});
