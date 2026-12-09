import { Minus, Plus, Trash2 } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';

import { resizeItem } from '@/domain/nutrition';
import type { Confidence, FoodItem } from '@/domain/types';
import { Press } from '@/ui/Press';
import { listLayout } from '@/ui/motion';
import { T } from '@/ui/Text';
import { color, space } from '@/theme/tokens';

const CONF: Record<Confidence, string> = { high: '', medium: 'Check portion', low: 'Unsure' };

/** One food on the plate, with a portion stepper. Stepping below zero removes it. */
export function ItemRow({ item, onChange, onRemove }: { item: FoodItem; onChange: (i: FoodItem) => void; onRemove: () => void }) {
  const step = item.grams >= 100 ? 10 : item.grams >= 30 ? 5 : 1;
  return (
    <Animated.View
      entering={FadeIn.duration(200)}
      exiting={FadeOut.duration(150)}
      layout={listLayout}
      style={styles.item}
      testID={`item-${item.name}`}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <T weight="semibold" numberOfLines={1}>
          {item.name}
        </T>
        <T variant="caption" tone="soft" numeric numberOfLines={1}>
          {item.portion === `${item.grams} g` ? `${item.grams} g` : `${item.portion}, ${item.grams} g`}
          {item.inferred || CONF[item.confidence] ? (
            <T variant="caption" weight="bold" tone="caution">
              {'   '}
              {item.inferred ? 'Added by you' : CONF[item.confidence]}
            </T>
          ) : null}
        </T>
      </View>
      <View style={styles.stepper}>
        <Press
          onPress={() => (item.grams - step <= 0 ? onRemove() : onChange(resizeItem(item, item.grams - step)))}
          style={styles.stepBtn}
          accessibilityLabel={`Less ${item.name}`}
          hitSlop={6}
        >
          {item.grams - step <= 0 ? <Trash2 size={15} color={color.ink} /> : <Minus size={15} color={color.ink} />}
        </Press>
        <T numeric weight="heavy" align="right" style={{ width: 48 }}>
          {item.macros.kcal}
        </T>
        <Press
          onPress={() => onChange(resizeItem(item, item.grams + step))}
          style={styles.stepBtn}
          accessibilityLabel={`More ${item.name}`}
          hitSlop={6}
        >
          <Plus size={15} color={color.ink} />
        </Press>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: color.rule,
  },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  stepBtn: { width: 32, height: 32, borderRadius: 16, backgroundColor: color.ground, alignItems: 'center', justifyContent: 'center' },
});
