/* In-memory AsyncStorage for tests (the package ships no Jest mock). */
jest.mock('@react-native-async-storage/async-storage', () => {
  const store = new Map<string, string>();
  return {
    __esModule: true,
    default: {
      getItem: jest.fn(async (k: string) => store.get(k) ?? null),
      setItem: jest.fn(async (k: string, v: string) => void store.set(k, v)),
      removeItem: jest.fn(async (k: string) => void store.delete(k)),
      clear: jest.fn(async () => store.clear()),
    },
  };
});

/*
 * A small Reanimated stand-in: animated components render as plain views and every animation
 * lands on its final value at once. Reanimated 4's own mock needs a native worklets runtime.
 */
jest.mock('react-native-reanimated', () => {
  const { View, Text, ScrollView } = require('react-native');
  const chain: Record<string, unknown> = {};
  const layout = new Proxy(chain, { get: () => () => layout });
  const ease = () => (t: number) => t;
  const Animated = {
    View,
    Text,
    ScrollView,
    createAnimatedComponent: (c: unknown) => c,
  };
  return {
    __esModule: true,
    default: Animated,
    ...Animated,
    useSharedValue: (v: unknown) => ({
      value: v,
      set(n: unknown) {
        this.value = n;
      },
      get() {
        return this.value;
      },
    }),
    useAnimatedStyle: () => ({}),
    useAnimatedReaction: () => undefined,
    useReducedMotion: () => true,
    withTiming: (v: unknown) => v,
    withRepeat: (v: unknown) => v,
    runOnJS: (f: unknown) => f,
    Easing: { out: ease, inOut: ease, cubic: (t: number) => t, quad: (t: number) => t },
    FadeIn: layout,
    FadeOut: layout,
    FadeInDown: layout,
    LinearTransition: layout,
  };
});
