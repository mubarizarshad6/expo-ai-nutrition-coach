import { router } from 'expo-router';
import { Minus, Plus } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useApp } from '@/data/store';
import { dayKey } from '@/domain/progress';
import { now } from '@/lib/clock';
import { Button } from '@/ui/Button';
import { Press } from '@/ui/Press';
import { T } from '@/ui/Text';
import { color, gutter, space } from '@/theme/tokens';

const LB = 2.20462;

export default function WeighIn() {
  const { weighIns, profile, addWeighIn } = useApp();
  const imperial = profile?.units === 'imperial';
  const today = dayKey(now());
  const existing = weighIns.find((w) => w.date === today);
  const last = existing?.kg ?? weighIns[weighIns.length - 1]?.kg ?? profile?.weightKg ?? 70;
  const [value, setValue] = useState(Math.round((imperial ? last * LB : last) * 10) / 10);
  const step = (d: number) => setValue((v) => Math.max(20, Math.round((v + d) * 10) / 10));

  return (
    <View style={styles.root}>
      <T variant="title" weight="heavy">
        {existing ? 'Update today’s weigh-in' : 'Morning weigh-in'}
      </T>
      <T variant="caption" tone="soft">
        Weigh at the same time each day, ideally after waking. Single days bounce; the trend is what counts.
      </T>
      <View style={styles.stepper}>
        <Press
          onPress={() => step(-0.1)}
          onLongPress={() => step(-1)}
          style={styles.round}
          accessibilityLabel="Decrease by 0.1"
          testID="weigh-minus"
        >
          <Minus size={22} color={color.ink} />
        </Press>
        <View style={{ alignItems: 'center' }}>
          <T variant="hero" weight="black" numeric testID="weigh-value">
            {value.toFixed(1)}
          </T>
          <T tone="soft">{imperial ? 'lb' : 'kg'}</T>
        </View>
        <Press
          onPress={() => step(0.1)}
          onLongPress={() => step(1)}
          style={styles.round}
          accessibilityLabel="Increase by 0.1"
          testID="weigh-plus"
        >
          <Plus size={22} color={color.ink} />
        </Press>
      </View>
      <T variant="micro" tone="faint" align="center">
        Hold a button to move by 1 {imperial ? 'lb' : 'kg'}.
      </T>
      <Button
        label="Save weigh-in"
        testID="save-weigh-in"
        onPress={() => {
          addWeighIn(imperial ? value / LB : value);
          router.back();
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.surface, padding: gutter, paddingTop: space.xxl, gap: space.md },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginVertical: space.lg },
  round: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 1.5,
    borderColor: color.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
