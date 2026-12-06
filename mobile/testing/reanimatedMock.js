/* global jest */
// A small stand-in for react-native-reanimated in Jest. The library's own mock (4.7.1) still runs its native
// initializer under the React Native Jest preset and throws ("setCSSEventHandler is not available in
// JSReanimated"). Only what the app uses is here: animations finish at once and call their callback, so a
// swipe's "done" step runs in tests exactly as it does after the animation on a device.
const { useRef } = require('react');
const { View, Text, Image, ScrollView } = require('react-native');

const finish = (toValue, _config, callback) => {
  callback?.(true);
  return toValue;
};

function interpolate(value, input, output) {
  for (let i = 0; i < input.length - 1; i++) {
    if (value <= input[i + 1] || i === input.length - 2) {
      const share = (value - input[i]) / (input[i + 1] - input[i]);
      return output[i] + share * (output[i + 1] - output[i]);
    }
  }
  return output[0];
}

const Animated = { View, Text, Image, ScrollView, createAnimatedComponent: component => component };

module.exports = {
  __esModule: true,
  default: Animated,
  ...Animated,
  // The same object for the component's whole life, as in Reanimated (effects may depend on it).
  useSharedValue: initial => useRef({ value: initial }).current,
  useAnimatedStyle: worklet => worklet(),
  useAnimatedProps: worklet => worklet(),
  Easing: { inOut: easing => easing, out: easing => easing, cubic: t => t, quad: t => t },
  withRepeat: value => value,
  withSequence: (...values) => values[values.length - 1],
  withTiming: finish,
  withSpring: finish,
  interpolate,
  runOnJS: fn => fn,
  useReducedMotion: () => false,
  cancelAnimation: jest.fn(),
};
