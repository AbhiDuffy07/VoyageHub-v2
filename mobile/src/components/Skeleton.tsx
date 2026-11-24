import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, type DimensionValue } from 'react-native';
import { useTheme } from '../theme/useTheme';

interface SkeletonProps {
  width?: DimensionValue;
  height: number;
  testID?: string;
}

const PULSE_LOW = 0.5;
const PULSE_MS = 800;

/** null until the system setting has been read, so nothing animates before we know it is allowed. */
function useReduceMotion(): boolean | null {
  const [reduce, setReduce] = useState<boolean | null>(null);
  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then(enabled => active && setReduce(enabled))
      // If the setting can't be read, stay still: the safe choice for people who need less motion.
      .catch(() => active && setReduce(true));
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);
  return reduce;
}

/** A block shaped like the final content, in surface-container. Pulses unless the user has reduced motion on. */
export function Skeleton({ width = '100%', height, testID }: SkeletonProps) {
  const { colors, rounded } = useTheme();
  const reduceMotion = useReduceMotion();
  const opacity = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (reduceMotion !== false) {
      opacity.setValue(1);
      return undefined;
    }
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: PULSE_LOW, duration: PULSE_MS, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 1, duration: PULSE_MS, useNativeDriver: true }),
      ]),
    );
    pulse.start();
    return () => pulse.stop();
  }, [reduceMotion, opacity]);

  return (
    <Animated.View
      testID={testID}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={{ width, height, borderRadius: rounded.md, backgroundColor: colors.surfaceContainer, opacity }}
    />
  );
}
