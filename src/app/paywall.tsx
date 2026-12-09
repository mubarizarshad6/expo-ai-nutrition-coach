import { router } from 'expo-router';
import { Check, Minus } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Linking, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useApp } from '@/data/store';
import { DAILY_LIMITS } from '@/domain/quota';
import { billing, PurchaseCancelled, type Offer } from '@/services/billing';
import { Button } from '@/ui/Button';
import { Header } from '@/ui/Header';
import { Press } from '@/ui/Press';
import { Skeleton } from '@/ui/Skeleton';
import { T } from '@/ui/Text';
import { color, gutter, radius, space } from '@/theme/tokens';

const ROWS: { label: string; free: string | boolean; pro: string | boolean }[] = [
  { label: 'Photo scans', free: `${DAILY_LIMITS.free.scan} a day`, pro: 'Unlimited' },
  { label: 'Coach replies', free: `${DAILY_LIMITS.free.coach} a day`, pro: 'Unlimited' },
  { label: '7-day meal plans', free: false, pro: true },
  { label: 'Shopping lists', free: false, pro: true },
  { label: 'Barcode and text logging', free: true, pro: true },
  { label: 'Weight trend and reminders', free: true, pro: true },
];

function Cell({ value, strong }: { value: string | boolean; strong?: boolean }) {
  if (value === true) return <Check size={18} color={color.ink} strokeWidth={2.6} />;
  if (value === false) return <Minus size={18} color={color.inkFaint} />;
  return (
    <T variant="caption" weight={strong ? 'bold' : 'regular'} tone={strong ? 'ink' : 'soft'} align="center">
      {value}
    </T>
  );
}

/**
 * The amount you are charged is always the largest price on the screen. A monthly equivalent is shown
 * only as secondary text, and the trial terms say exactly when billing starts and how to cancel.
 */
export default function Paywall() {
  const insets = useSafeAreaInsets();
  const tier = useApp((s) => s.tier);
  const [offers, setOffers] = useState<Offer[] | null>(null);
  const [selected, setSelected] = useState<Offer['id']>('annual');
  const [busy, setBusy] = useState<'buy' | 'restore' | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    billing
      .offers()
      .then(setOffers)
      .catch(() => setError('Prices could not be loaded. Check your connection.'));
  }, []);

  const offer = offers?.find((o) => o.id === selected);
  const terms = offer
    ? offer.trialDays
      ? `Free for ${offer.trialDays} days, then ${offer.billed} per ${offer.period}. Cancel at least 24 hours before the trial ends and you won’t be charged.`
      : `${offer.billed} per ${offer.period}, renews automatically. Cancel any time in your App Store or Google Play subscriptions.`
    : '';

  const buy = async () => {
    if (!offer) return;
    setBusy('buy');
    setError(null);
    try {
      await billing.purchase(offer.id);
      router.back();
    } catch (e) {
      if (!(e instanceof PurchaseCancelled)) setError(e instanceof Error ? e.message : 'The purchase didn’t go through.');
    } finally {
      setBusy(null);
    }
  };

  if (tier === 'pro') {
    return (
      <View style={{ flex: 1, backgroundColor: color.surface }}>
        <Header modal inset={false} />
        <View style={[styles.pad, { gap: space.md, marginTop: space.xl }]}>
          <T variant="headline" weight="heavy">
            You’re on Plateful Pro
          </T>
          <T tone="soft">
            Unlimited scans, coach replies and weekly meal plans. Manage or cancel your subscription in your App Store or Google Play
            account.
          </T>
        </View>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: color.surface }}>
      <Header
        modal
        inset={false}
        right={
          <Press
            onPress={async () => {
              setBusy('restore');
              const plan = await billing.restore().catch(() => null);
              setBusy(null);
              if (plan === 'pro') router.back();
              else setError('No active subscription was found for this account.');
            }}
            accessibilityLabel="Restore purchases"
            style={{ paddingHorizontal: space.sm, height: 44, justifyContent: 'center' }}
          >
            <T variant="caption" weight="semibold">
              {busy === 'restore' ? 'Restoring…' : 'Restore'}
            </T>
          </Press>
        }
      />
      <ScrollView contentContainerStyle={{ paddingBottom: space.xl }}>
        <View style={[styles.pad, { gap: space.sm }]}>
          <T variant="headline" weight="heavy">
            Plateful Pro
          </T>
          <T tone="soft">Scan every meal, ask the coach anything, and get a week of meals planned around your numbers.</T>
        </View>

        <View style={[styles.pad, styles.table]}>
          <View style={styles.tableHead}>
            <View style={{ flex: 1 }} />
            <T variant="caption" weight="bold" tone="soft" style={styles.col} align="center">
              Free
            </T>
            <T variant="caption" weight="heavy" style={styles.col} align="center">
              Pro
            </T>
          </View>
          {ROWS.map((r) => (
            <View key={r.label} style={styles.tableRow}>
              <T variant="caption" weight="medium" style={{ flex: 1 }}>
                {r.label}
              </T>
              <View style={styles.col}>
                <Cell value={r.free} />
              </View>
              <View style={styles.col}>
                <Cell value={r.pro} strong />
              </View>
            </View>
          ))}
        </View>

        <View style={[styles.pad, { gap: space.sm, marginTop: space.xl }]}>
          {offers === null && !error
            ? [0, 1].map((i) => <Skeleton key={i} height={72} radius={radius.control} />)
            : offers?.map((o) => {
                const on = o.id === selected;
                return (
                  <Press
                    key={o.id}
                    onPress={() => setSelected(o.id)}
                    style={[styles.offer, on && styles.offerOn]}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    testID={`offer-${o.id}`}
                    scaleTo={0.99}
                  >
                    <View style={[styles.radio, on && styles.radioOn]}>{on ? <View style={styles.radioDot} /> : null}</View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <T weight="bold">{o.title}</T>
                      <T variant="caption" tone="soft">
                        {o.trialDays ? `${o.trialDays}-day free trial` : 'No trial'}
                        {o.perMonth ? `, works out to ${o.perMonth} a month` : ''}
                      </T>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <T variant="title" weight="heavy" numeric>
                        {o.billed}
                      </T>
                      <T variant="micro" tone="soft">
                        per {o.period}
                      </T>
                    </View>
                  </Press>
                );
              })}
        </View>
        {error ? (
          <T variant="caption" tone="over" style={[styles.pad, { marginTop: space.md }]}>
            {error}
          </T>
        ) : null}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + space.md }]}>
        <Button
          label={
            offer?.trialDays
              ? `Start ${offer.trialDays}-day free trial`
              : `Subscribe for ${offer?.billed ?? ''} a ${offer?.period ?? 'month'}`
          }
          onPress={buy}
          loading={busy === 'buy'}
          disabled={!offer || !billing.canPurchase}
          testID="subscribe"
        />
        <T variant="micro" tone="soft" align="center">
          {billing.canPurchase ? terms : 'Subscriptions are available in the iOS and Android apps.'}
        </T>
        <View style={styles.links}>
          <Press
            onPress={() => void Linking.openURL('https://github.com/mubarizarshad6/expo-ai-nutrition-coach/blob/main/PRIVACY.md')}
            accessibilityRole="link"
          >
            <T variant="micro" weight="semibold" style={{ textDecorationLine: 'underline' }}>
              Privacy
            </T>
          </Press>
          <Press
            onPress={() => void Linking.openURL('https://www.apple.com/legal/internet-services/itunes/dev/stdeula/')}
            accessibilityRole="link"
          >
            <T variant="micro" weight="semibold" style={{ textDecorationLine: 'underline' }}>
              Terms of use
            </T>
          </Press>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: gutter },
  table: { marginTop: space.xl },
  tableHead: { flexDirection: 'row', paddingBottom: space.sm, borderBottomWidth: 1, borderBottomColor: color.rule },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: color.rule,
  },
  col: { width: 84, alignItems: 'center' },
  offer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: color.rule,
  },
  offerOn: { borderColor: color.primary, borderWidth: 2, backgroundColor: color.primaryTint },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: color.inkFaint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOn: { borderColor: color.primary, borderWidth: 2 },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: color.primary },
  footer: {
    paddingHorizontal: gutter,
    paddingTop: space.md,
    gap: space.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: color.rule,
  },
  links: { flexDirection: 'row', justifyContent: 'center', gap: space.xl },
});
