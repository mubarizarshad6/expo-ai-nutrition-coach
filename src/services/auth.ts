import * as AppleAuthentication from 'expo-apple-authentication';
import { Platform } from 'react-native';

import { config } from '@/lib/config';
import { supabase } from '@/lib/supabase';

/**
 * Native sign-in that hands the provider's ID token to Supabase. No browser redirect,
 * no client secret in the app.
 */
export async function signInWithApple(): Promise<void> {
  const credential = await AppleAuthentication.signInAsync({
    requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME, AppleAuthentication.AppleAuthenticationScope.EMAIL],
  });
  if (!credential.identityToken) throw new Error('Apple did not return an identity token.');
  const { error } = await supabase().auth.signInWithIdToken({ provider: 'apple', token: credential.identityToken });
  if (error) throw error;
}

export async function signInWithGoogle(): Promise<void> {
  const { GoogleSignin } = await import('@react-native-google-signin/google-signin');
  GoogleSignin.configure({ webClientId: config.googleWebClientId, iosClientId: config.googleIosClientId || undefined });
  await GoogleSignin.hasPlayServices();
  const result = await GoogleSignin.signIn();
  if (result.type !== 'success' || !result.data.idToken) throw new Error('Google sign-in was cancelled.');
  const { error } = await supabase().auth.signInWithIdToken({ provider: 'google', token: result.data.idToken });
  if (error) throw error;
}

export const appleAvailable = () => (Platform.OS === 'ios' ? AppleAuthentication.isAvailableAsync() : Promise.resolve(false));

export async function signOut() {
  await supabase().auth.signOut();
}

/** Deletes the account and every row it owns (see delete_my_account in the migration). */
export async function deleteAccount() {
  const { error } = await supabase().rpc('delete_my_account');
  if (error) throw error;
  await supabase().auth.signOut();
}
