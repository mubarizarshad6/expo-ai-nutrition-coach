import { router } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Linking, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTargets } from '@/data/hooks';
import { useApp } from '@/data/store';
import { formatKcal } from '@/domain/nutrition';
import { config } from '@/lib/config';
import { supabase } from '@/lib/supabase';
import { deleteAccount, signOut } from '@/services/auth';
import { ensurePermission, formatTime, syncReminders } from '@/services/reminders';
import { Button } from '@/ui/Button';
import { Header } from '@/ui/Header';
import { Press } from '@/ui/Press';
import { T } from '@/ui/Text';
import { color, gutter, radius, space } from '@/theme/tokens';

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.group}>
      <T weight="heavy" style={styles.groupTitle}>
        {title}
      </T>
      {children}
    </View>
  );
}

function Row({ label, value, onPress, testID }: { label: string; value?: string; onPress?: () => void; testID?: string }) {
  const body = (
    <>
      <T style={{ flex: 1 }}>{label}</T>
      {value ? (
        <T tone="soft" numeric>
          {value}
        </T>
      ) : null}
      {onPress ? <ChevronRight size={18} color={color.inkFaint} /> : null}
    </>
  );
  return onPress ? (
    <Press onPress={onPress} style={styles.row} scaleTo={0.99} testID={testID} accessibilityLabel={value ? `${label}, ${value}` : label}>
      {body}
    </Press>
  ) : (
    <View style={styles.row}>{body}</View>
  );
}

const GOAL = { lose: 'Lose', maintain: 'Maintain', gain: 'Gain' } as const;

export default function Settings() {
  const insets = useSafeAreaInsets();
  const { profile, tier, reminders, setReminder, updateProfile, demo, loadDemo, reset } = useApp();
  const targets = useTargets();
  const [email, setEmail] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (config.mode === 'supabase')
      void supabase()
        .auth.getUser()
        .then(({ data }) => setEmail(data.user?.email ?? null));
  }, []);

  useEffect(() => {
    void syncReminders(reminders).catch(() => undefined);
  }, [reminders]);

  const toggle = async (id: (typeof reminders)[number]['id'], on: boolean) => {
    if (on && !(await ensurePermission())) {
      setNotice('Notifications are off for Plateful. Turn them on in your phone’s Settings to get reminders.');
    }
    setReminder(id, { enabled: on });
  };

  const rate = profile ? Math.abs(profile.weeklyRateKg) : 0;

  return (
    <View style={{ flex: 1, backgroundColor: color.surface }}>
      <Header title="Settings" />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + space.xxxl }}>
        <Group title="Goals">
          <Row
            label="Goal"
            value={profile ? (profile.goal === 'maintain' ? 'Maintain weight' : `${GOAL[profile.goal]} ${rate} kg a week`) : '—'}
            onPress={() => router.push('/onboarding?edit=1')}
            testID="edit-goals"
          />
          <Row label="Daily calories" value={`${formatKcal(targets.kcal)} kcal`} />
          <Row label="Protein, carbs, fat" value={`${targets.protein} / ${targets.carbs} / ${targets.fat} g`} />
          {targets.flooredAtSafeMinimum ? (
            <T variant="caption" tone="caution" style={styles.note}>
              Your target is held at the safe minimum. Losing faster than this isn’t offered.
            </T>
          ) : null}
          <View style={styles.row}>
            <T style={{ flex: 1 }}>Units</T>
            <View style={styles.segment}>
              {(['metric', 'imperial'] as const).map((u) => (
                <Press
                  key={u}
                  onPress={() => updateProfile({ units: u })}
                  style={[styles.segmentItem, profile?.units === u && styles.segmentOn]}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: profile?.units === u }}
                >
                  <T variant="caption" weight="bold" tone={profile?.units === u ? 'onInk' : 'ink'}>
                    {u === 'metric' ? 'kg, cm' : 'lb, ft'}
                  </T>
                </Press>
              ))}
            </View>
          </View>
        </Group>

        <Group title="Reminders">
          {reminders.map((r) => (
            <View key={r.id} style={styles.row}>
              <View style={{ flex: 1 }}>
                <T>{r.label}</T>
                <T variant="caption" tone="soft">
                  {formatTime(r.hour, r.minute)}
                </T>
              </View>
              <Switch
                value={r.enabled}
                onValueChange={(on) => void toggle(r.id, on)}
                trackColor={{ true: color.primary, false: color.sunk }}
                thumbColor={color.surface}
                {...({ activeThumbColor: color.surface } as object)}
                accessibilityLabel={`${r.label} at ${formatTime(r.hour, r.minute)}`}
                testID={`reminder-${r.id}`}
              />
            </View>
          ))}
          {notice ? (
            <Press onPress={() => void Linking.openSettings()} style={styles.note}>
              <T variant="caption" tone="caution">
                {notice}
              </T>
            </Press>
          ) : null}
        </Group>

        <Group title="Subscription">
          <Row label="Plan" value={tier === 'pro' ? 'Pro' : 'Free'} onPress={() => router.push('/paywall')} testID="settings-plan" />
        </Group>

        <Group title="Account">
          {config.mode === 'demo' ? (
            <>
              <T variant="caption" tone="soft" style={styles.note}>
                Demo mode: everything stays on this phone and the coach uses sample answers. Add a Supabase project to sync and use real AI.
              </T>
              <Row label={demo ? 'Reload the sample month' : 'Load a sample month'} onPress={loadDemo} />
              <Row
                label="Start fresh"
                onPress={() => {
                  reset();
                  router.replace('/onboarding');
                }}
              />
            </>
          ) : email ? (
            <>
              <Row label="Signed in as" value={email} />
              <Row label="Sign out" onPress={() => void signOut().then(() => setEmail(null))} />
              {confirmDelete ? (
                <View style={[styles.note, { gap: space.sm }]}>
                  <T variant="caption">
                    This permanently deletes your account, meals, photos and weigh-ins. Cancel any subscription in your store account first.
                  </T>
                  <Button
                    label="Delete my account"
                    style={{ backgroundColor: color.over }}
                    onPress={() =>
                      void deleteAccount()
                        .then(() => {
                          reset();
                          router.replace('/onboarding');
                        })
                        .catch(() => setNotice('The account could not be deleted. Check your connection and try again.'))
                    }
                  />
                </View>
              ) : (
                <Row label="Delete account" onPress={() => setConfirmDelete(true)} />
              )}
            </>
          ) : (
            <Row label="Sign in to sync" onPress={() => router.push('/sign-in')} />
          )}
        </Group>

        <Group title="About">
          <Row
            label="Privacy"
            onPress={() => void Linking.openURL('https://github.com/mubarizarshad6/expo-ai-nutrition-coach/blob/main/PRIVACY.md')}
          />
          <T variant="caption" tone="soft" style={styles.note}>
            Plateful gives general nutrition guidance from estimates. It is not medical advice. If you are pregnant, under 18, or managing a
            health condition, talk to a clinician before changing how you eat.
          </T>
        </Group>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  group: { marginTop: space.xl, paddingHorizontal: gutter },
  groupTitle: { paddingBottom: space.xs, borderBottomWidth: 1, borderBottomColor: color.rule },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 52,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: color.rule,
  },
  note: { paddingVertical: space.md },
  segment: { flexDirection: 'row', backgroundColor: color.ground, borderRadius: radius.control, padding: 3 },
  segmentItem: { paddingHorizontal: 12, height: 32, justifyContent: 'center', borderRadius: 9 },
  segmentOn: { backgroundColor: color.primary },
});
