import { router, useLocalSearchParams } from 'expo-router';
import { Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTargets } from '@/data/hooks';
import { useApp } from '@/data/store';
import { mealTotal, SLOT_LABEL } from '@/domain/nutrition';
import type { Confidence, MealSource } from '@/domain/types';
import { Button } from '@/ui/Button';
import { Header } from '@/ui/Header';
import { ItemRow } from '@/ui/ItemRow';
import { MealPhoto, NutritionPanel } from '@/ui/nutrition';
import { T } from '@/ui/Text';
import { color, gutter, radius, space } from '@/theme/tokens';

const SOURCE: Record<MealSource, string> = {
  photo: 'Estimated from a photo',
  text: 'Estimated from your description',
  barcode: 'From the product label',
  plan: 'From a coach suggestion',
};

export default function MealDetail() {
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const meal = useApp((s) => s.meals.find((m) => m.id === id));
  const { saveMeal, deleteMeal } = useApp();
  const targets = useTargets();
  const [confirming, setConfirming] = useState(false);

  if (!meal) {
    return (
      <View style={{ flex: 1, backgroundColor: color.surface }}>
        <Header />
        <View style={{ padding: gutter, gap: space.md }}>
          <T variant="title" weight="heavy">
            This meal was deleted
          </T>
          <Button label="Back to today" kind="secondary" onPress={() => router.replace('/')} />
        </View>
      </View>
    );
  }

  const totals = mealTotal(meal);
  const confidence: Confidence = meal.items.some((i) => i.confidence === 'low')
    ? 'low'
    : meal.items.some((i) => i.confidence === 'medium')
      ? 'medium'
      : 'high';
  const when = new Date(meal.loggedAt);

  return (
    <View style={{ flex: 1, backgroundColor: color.ground }}>
      <Header title={SLOT_LABEL[meal.slot]} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: gutter, paddingBottom: insets.bottom + space.xxxl, gap: space.lg }}>
        {meal.photo ? <MealPhoto photo={meal.photo} style={styles.photo} /> : null}
        <View style={{ gap: space.xs }}>
          <T variant="headline" weight="heavy">
            {meal.title}
          </T>
          <T tone="soft">
            {when.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })} at{' '}
            {when.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}. {SOURCE[meal.source]}.
          </T>
        </View>
        <NutritionPanel
          title={meal.source === 'barcode' ? 'Nutrition facts' : 'Nutrition estimate'}
          totals={totals}
          targets={targets}
          confidence={confidence}
          note="Adjust any portion below; your day updates as you go."
        />
        <View style={styles.card}>
          <T weight="bold" style={{ marginBottom: space.sm }}>
            On the plate
          </T>
          {meal.items.map((item) => (
            <ItemRow
              key={item.id}
              item={item}
              onChange={(next) => saveMeal({ ...meal, items: meal.items.map((i) => (i.id === item.id ? next : i)) })}
              onRemove={() => saveMeal({ ...meal, items: meal.items.filter((i) => i.id !== item.id) })}
            />
          ))}
        </View>
        {confirming ? (
          <View style={styles.confirm}>
            <T weight="semibold">Delete this meal from your log?</T>
            <View style={{ flexDirection: 'row', gap: space.sm }}>
              <Button
                label="Delete meal"
                style={{ flex: 1, backgroundColor: color.over }}
                onPress={() => {
                  deleteMeal(meal.id);
                  router.back();
                }}
                testID="confirm-delete"
              />
              <Button label="Keep it" kind="secondary" style={{ flex: 1 }} onPress={() => setConfirming(false)} />
            </View>
          </View>
        ) : (
          <Button label="Delete meal" icon={Trash2} kind="quiet" onPress={() => setConfirming(true)} testID="delete-meal" />
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  photo: { width: '100%', aspectRatio: 4 / 3, borderRadius: radius.photo },
  card: { backgroundColor: color.surface, borderRadius: radius.card, padding: space.lg, paddingBottom: space.sm },
  confirm: { gap: space.md, padding: space.lg, borderRadius: radius.control, backgroundColor: color.proteinTint },
});
