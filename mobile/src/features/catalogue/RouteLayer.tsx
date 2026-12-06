import { useEffect, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Polyline } from 'react-native-svg';
import { Text } from '../../components/Text';
import { elevation } from '../../theme/elevation';
import { useReduceMotion } from '../../theme/useReduceMotion';
import { useTheme } from '../../theme/useTheme';
import { layoutRoute, type Located } from './mapLayout';

const AnimatedPolyline = Animated.createAnimatedComponent(Polyline);

interface RouteLayerProps {
  stops: Located[];
  size: { width: number; height: number };
  /** How many legs are drawn (default: all). Raising it draws the next legs (DESIGN.md "route-draw"). */
  drawn?: number;
  /** numbered: the Trip's stop pins. progress: Generating's dots (done, now, still to come). */
  pins?: 'numbered' | 'progress';
}

// DESIGN.md Motion: route-draw is 900 ms, ease-in-out. Reduced motion: no drawing, the line just appears.
const DRAW_MS = 900;
const LINE = 4;
// The number sits in a fixed circle: it grows with the user's font size only a little.
const PIN_TEXT_GROWTH = 1.2;
const CASING = 8;
const PIN = 28;
const DOT = 16;
const RING = 3;
const HALO = 12;

const legLength = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(b.x - a.x, b.y - a.y);

/**
 * The day's route on the map preview. Pins sit nudged apart so numbers never overlap, and the line joins the pins:
 * joining the exact spots left stubs between pins that were nudged (seen on the emulator).
 */
export function RouteLayer({ stops, size, drawn, pins = 'numbered' }: RouteLayerProps) {
  const { colors, scheme } = useTheme();
  const reduceMotion = useReduceMotion();
  const layout = useMemo(() => layoutRoute(stops, size), [stops, size]);
  const points = layout.stops;
  const lengths = points.slice(1).reduce<number[]>((acc, p, i) => [...acc, acc[acc.length - 1] + legLength(points[i], p)], [0]);
  const total = lengths[lengths.length - 1] ?? 0;
  const legs = Math.min(drawn ?? points.length - 1, Math.max(points.length - 1, 0));
  const target = lengths[legs] ?? 0;

  // Start empty until the setting is known (null), so the first draw animates from nothing; reduced motion jumps.
  const shown = useSharedValue(reduceMotion === true ? target : 0);
  useEffect(() => {
    if (reduceMotion === null) {
      return;
    }
    shown.value = reduceMotion ? target : withTiming(target, { duration: DRAW_MS, easing: Easing.inOut(Easing.cubic) });
  }, [shown, target, reduceMotion]);
  // The dash is the whole line; sliding its offset reveals it from the first stop on.
  const dash = useAnimatedProps(() => ({ strokeDashoffset: total - shown.value }));

  const line = points.map(p => `${p.x},${p.y}`).join(' ');
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {points.length > 1 ? (
        <Svg width={size.width} height={size.height}>
          <AnimatedPolyline
            points={line}
            fill="none"
            stroke={colors.mapRouteCasing}
            strokeWidth={CASING}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={[total, total]}
            animatedProps={dash}
          />
          <AnimatedPolyline
            testID="route-line"
            points={line}
            fill="none"
            stroke={colors.mapRoute}
            strokeWidth={LINE}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={[total, total]}
            animatedProps={dash}
          />
        </Svg>
      ) : null}
      {points.map((p, index) =>
        pins === 'numbered' ? (
          <View
            key={`${p.item.key}-${index}`}
            testID="route-stop"
            style={[
              styles.pin,
              { left: p.x - PIN / 2, top: p.y - PIN / 2, width: PIN, height: PIN, borderWidth: RING, borderColor: colors.mapRoute, backgroundColor: colors.mapPin },
              elevation(scheme, 1),
            ]}
          >
            <Text variant="labelMedium" color="onMapPin" style={styles.tabular} maxFontSizeMultiplier={PIN_TEXT_GROWTH}>
              {index + 1}
            </Text>
          </View>
        ) : (
          <ProgressDot key={`${p.item.key}-${index}`} x={p.x} y={p.y} state={index < legs ? 'done' : index === legs ? 'now' : 'todo'} />
        ),
      )}
    </View>
  );
}

function ProgressDot({ x, y, state }: { x: number; y: number; state: 'done' | 'now' | 'todo' }) {
  const { colors } = useTheme();
  if (state === 'now') {
    // Lime with an ink ring and centre, so it reads without the lime (DESIGN.md Lime Rule), inside a soft halo.
    const size = DOT + HALO;
    return (
      <View style={[styles.pin, { left: x - size / 2, top: y - size / 2, width: size, height: size, backgroundColor: colors.accentContainer }]}>
        <View style={[styles.pin, styles.static, { width: DOT + RING * 2, height: DOT + RING * 2, borderWidth: RING, borderColor: colors.mapRoute, backgroundColor: colors.accent }]} />
      </View>
    );
  }
  const filled = state === 'done';
  return (
    <View
      style={[
        styles.pin,
        { left: x - DOT / 2, top: y - DOT / 2, width: DOT, height: DOT, borderWidth: RING, borderColor: colors.mapRoute, backgroundColor: filled ? colors.mapRoute : colors.mapPin },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  pin: { position: 'absolute', borderRadius: PIN, alignItems: 'center', justifyContent: 'center' },
  static: { position: 'relative' },
  tabular: { fontVariant: ['tabular-nums'] },
});
