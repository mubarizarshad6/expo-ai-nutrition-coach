import * as AppleAuthentication from 'expo-apple-authentication';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { config } from '@/lib/config';
import { appleAvailable, signInWithApple, signInWithGoogle } from '@/services/auth';
import { Button } from '@/ui/Button';
import { Header } from '@/ui/Header';
import { T } from '@/ui/Text';
import { color, gutter, radius, space } from '@/theme/tokens';

export default function SignIn() {
  const [apple, setApple] = useState(false);
  const [busy, setBusy] = useState<'apple' | 'google' | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    void appleAvailable().then(setApple);
  }, []);

  const run = async (which: 'apple' | 'google') => {
    setBusy(which);
    setError(null);
    try {
      await (which === 'apple' ? signInWithApple() : signInWithGoogle());
      router.back();
    } catch (e) {
      const code = (e as { code?: string }).code;
      if (code !== 'ERR_REQUEST_CANCELED' && code !== 'SIGN_IN_CANCELLED')
        setError(e instanceof Error ? e.message : 'Sign-in didn’t work. Try again.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: color.surface }}>
      <Header modal inset={false} />
      <View style={styles.body}>
        <T variant="headline" weight="heavy">
          Keep your log in sync
        </T>
        <T tone="soft">Sign in to back up your meals and weigh-ins and use them on another phone. Plateful never posts anything for you.</T>
        {config.mode === 'demo' ? (
          <T variant="caption" tone="caution">
            This build runs in demo mode without a server, so sign-in is turned off.
          </T>
        ) : (
          <View style={{ gap: space.md, marginTop: space.lg }}>
            {apple ? (
              <AppleAuthentication.AppleAuthenticationButton
                buttonType={AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN}
                buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
                cornerRadius={radius.control}
                style={{ height: 52 }}
                onPress={() => void run('apple')}
              />
            ) : null}
            {Platform.OS !== 'web' ? (
              <Button label="Continue with Google" kind="secondary" loading={busy === 'google'} onPress={() => void run('google')} />
            ) : null}
          </View>
        )}
        {error ? (
          <T variant="caption" tone="over">
            {error}
          </T>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { padding: gutter, gap: space.md },
});
