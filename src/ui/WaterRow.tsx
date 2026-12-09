import * as Haptics from 'expo-haptics';
import { Minus, Plus } from 'lucide-react-native';
import { Platform, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Press } from '@/ui/Press';
import { color } from '@/theme/tokens';

/** A tapered glass. Filled glasses are drawn with water, empty ones as an outline. */
function Glass({ full }: { full: boolean }) {
  return (
    <Svg width={19} height={24} viewBox="0 0 22 28">
      {full ? <Path d="M4.6 9 H17.4 L15.9 25.2 a1.6 1.6 0 0 1 -1.6 1.4 H7.7 a1.6 1.6 0 0 1 -1.6 -1.4 Z" fill={color.water} /> : null}
      <Path
        d="M2 1.5 H20 L16.9 25.3 a2 2 0 0 1 -2 1.7 H7.1 a2 2 0 0 1 -2 -1.7 Z"
        stroke={full ? color.water : color.inkFaint}
        strokeWidth={1.6}
        fill="none"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function WaterRow({ glasses, target, onChange }: { glasses: number; target: number; onChange: (n: number) => void }) {
  const cells = Math.max(target, glasses);
  const tick = () => Platform.OS !== 'web' && void Haptics.selectionAsync();
  return (
    <View style={styles.row}>
      <View style={styles.glasses}>
        {Array.from({ length: cells }, (_, i) => (
          <Press
            key={i}
            testID={`glass-${i + 1}`}
            onPress={() => {
              tick();
              onChange(i + 1 === glasses ? i : i + 1);
            }}
            accessibilityLabel={`Set water to ${i + 1} glasses`}
            hitSlop={4}
          >
            <Glass full={i < glasses} />
          </Press>
        ))}
      </View>
      <View style={styles.steppers}>
        <Press onPress={() => onChange(glasses - 1)} disabled={glasses === 0} style={styles.step} accessibilityLabel="Remove a glass">
          <Minus size={16} color={color.ink} />
        </Press>
        <Press
          onPress={() => {
            tick();
            onChange(glasses + 1);
          }}
          style={[styles.step, styles.stepInk]}
          accessibilityLabel="Add a glass"
          testID="water-add"
        >
          <Plus size={16} color={color.onInk} />
        </Press>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  glasses: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, flex: 1 },
  steppers: { flexDirection: 'row', gap: 8 },
  step: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: color.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepInk: { backgroundColor: color.ink },
});
