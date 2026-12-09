import { Redirect, router } from 'expo-router';
import { Tabs, type BottomTabBarProps } from 'expo-router/tabs';
import { CalendarDays, LineChart, MessageCircle, ScanLine, Sun } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useApp } from '@/data/store';
import { Press } from '@/ui/Press';
import { T } from '@/ui/Text';
import { color, space } from '@/theme/tokens';

const ICONS = { index: Sun, progress: LineChart, plan: CalendarDays, coach: MessageCircle } as const;
const LABELS = { index: 'Today', progress: 'Progress', plan: 'Plan', coach: 'Coach' } as const;

function TabButton({ name, focused, onPress }: { name: keyof typeof ICONS; focused: boolean; onPress: () => void }) {
  const Icon = ICONS[name];
  return (
    <Press
      testID={`tab-${name}`}
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={LABELS[name]}
      style={styles.tab}
      scaleTo={0.92}
    >
      <Icon size={22} color={focused ? color.ink : color.inkFaint} strokeWidth={focused ? 2.3 : 1.8} />
      <T variant="micro" weight={focused ? 'bold' : 'medium'} tone={focused ? 'ink' : 'faint'}>
        {LABELS[name]}
      </T>
    </Press>
  );
}

/** Four destinations and, in the middle, the action people come for: scanning a meal. */
function TabBar({ state, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const routes = state.routes as { key: string; name: keyof typeof ICONS }[];
  const render = (r: (typeof routes)[number]) => {
    const index = routes.indexOf(r);
    return <TabButton key={r.key} name={r.name} focused={state.index === index} onPress={() => navigateToTab(r.key)} />;
  };
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, space.sm) }]}>
      {routes.slice(0, 2).map(render)}
      <View style={styles.scanSlot}>
        <Press
          testID="tab-scan"
          onPress={() => router.push('/scan')}
          accessibilityLabel="Scan a meal"
          haptic
          style={styles.scan}
          scaleTo={0.92}
        >
          <ScanLine size={26} color={color.onInk} strokeWidth={2.2} />
        </Press>
      </View>
      {routes.slice(2).map(render)}
    </View>
  );
}

export default function TabsLayout() {
  const onboarded = useApp((s) => s.onboarded);
  if (!onboarded) return <Redirect href="/onboarding" />;
  return (
    <Tabs tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: color.surface } }}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="progress" />
      <Tabs.Screen name="plan" />
      <Tabs.Screen name="coach" />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: color.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: color.rule,
    paddingTop: space.sm,
  },
  tab: { flex: 1, alignItems: 'center', gap: 3, paddingVertical: space.xs },
  scanSlot: { width: 76, alignItems: 'center' },
  scan: {
    width: 60,
    height: 60,
    marginTop: -22,
    borderRadius: 30,
    backgroundColor: color.ink,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 4,
    borderColor: color.surface,
    shadowColor: color.ink,
    shadowOpacity: 0.28,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
});
