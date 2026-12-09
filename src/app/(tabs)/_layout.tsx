import { LinearGradient } from 'expo-linear-gradient';
import { Redirect, router } from 'expo-router';
import { Tabs, type BottomTabBarProps } from 'expo-router/tabs';
import { CalendarDays, ChartColumn, House, MessageCircle, ScanLine } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useApp } from '@/data/store';
import { Press } from '@/ui/Press';
import { color, space, wash } from '@/theme/tokens';

const ICONS = { index: House, progress: ChartColumn, plan: CalendarDays, coach: MessageCircle } as const;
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
      style={[styles.tab, focused && styles.tabOn]}
      scaleTo={0.9}
    >
      <Icon size={20} color={focused ? color.onInk : color.inkSoft} strokeWidth={focused ? 2.2 : 1.9} />
    </Press>
  );
}

/** A floating pill: four destinations and, in the middle, a pastel orb for the action people come for. */
function TabBar({ state, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const routes = state.routes as { key: string; name: keyof typeof ICONS }[];
  const render = (r: (typeof routes)[number]) => (
    <TabButton key={r.key} name={r.name} focused={state.index === routes.indexOf(r)} onPress={() => navigateToTab(r.key)} />
  );
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { paddingBottom: Math.max(insets.bottom, space.md) }]}>
      <View style={styles.bar}>
        {routes.slice(0, 2).map(render)}
        <Press testID="tab-scan" onPress={() => router.push('/scan')} accessibilityLabel="Scan a meal" haptic scaleTo={0.9}>
          <LinearGradient colors={wash.today} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.orb}>
            <ScanLine size={22} color={color.ink} strokeWidth={2.2} />
          </LinearGradient>
        </Press>
        {routes.slice(2).map(render)}
      </View>
    </View>
  );
}

export default function TabsLayout() {
  const onboarded = useApp((s) => s.onboarded);
  if (!onboarded) return <Redirect href="/onboarding" />;
  return (
    <Tabs tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: color.ground } }}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="progress" />
      <Tabs.Screen name="plan" />
      <Tabs.Screen name="coach" />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center' },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    padding: 6,
    borderRadius: 999,
    backgroundColor: color.surface,
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  tab: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  tabOn: { backgroundColor: color.primary },
  orb: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', marginHorizontal: 4 },
});
