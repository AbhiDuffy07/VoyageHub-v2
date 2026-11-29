import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/** The system "remove animations" setting. null until it has been read, so nothing animates before we know it is allowed. */
export function useReduceMotion(): boolean | null {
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
