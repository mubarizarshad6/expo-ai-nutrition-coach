import { CameraView, useCameraPermissions } from 'expo-camera';
import { Asset } from 'expo-asset';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { Barcode, Images, X, Zap, ZapOff } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Linking, Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useApp } from '@/data/store';
import { remainingQuota } from '@/domain/quota';
import { isDemo } from '@/lib/config';
import { useScan } from '@/services/scanSession';
import { Button } from '@/ui/Button';
import { MealPhoto } from '@/ui/nutrition';
import { Press } from '@/ui/Press';
import { T } from '@/ui/Text';
import { color, radius, space } from '@/theme/tokens';

/** Photos go to the model at 1024 px on the long side: enough detail, a fraction of the upload. */
async function prepare(uri: string): Promise<{ uri: string; base64?: string }> {
  const out = await manipulateAsync(uri, [{ resize: { width: 1024 } }], { compress: 0.7, format: SaveFormat.JPEG, base64: true });
  return { uri: out.uri, base64: out.base64 };
}

function Corners() {
  const c = { position: 'absolute' as const, width: 34, height: 34, borderColor: color.onInk };
  return (
    <View pointerEvents="none" style={styles.frame}>
      <View style={[c, { top: 0, left: 0, borderTopWidth: 3, borderLeftWidth: 3, borderTopLeftRadius: 12 }]} />
      <View style={[c, { top: 0, right: 0, borderTopWidth: 3, borderRightWidth: 3, borderTopRightRadius: 12 }]} />
      <View style={[c, { bottom: 0, left: 0, borderBottomWidth: 3, borderLeftWidth: 3, borderBottomLeftRadius: 12 }]} />
      <View style={[c, { bottom: 0, right: 0, borderBottomWidth: 3, borderRightWidth: 3, borderBottomRightRadius: 12 }]} />
    </View>
  );
}

export default function ScanScreen() {
  const insets = useSafeAreaInsets();
  const camera = useRef<CameraView>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [torch, setTorch] = useState(false);
  const [busy, setBusy] = useState(false);
  const startPhoto = useScan((s) => s.startPhoto);
  const tier = useApp((s) => s.tier);
  const scansLeft = remainingQuota(
    tier,
    'scan',
    useApp((s) => s.usedToday('scan')),
  );
  // The web build and demo mode use a sample plate instead of the camera.
  const simulated = Platform.OS === 'web' || isDemo;

  const go = (photo: string, base64?: string) => {
    startPhoto(photo, base64);
    router.replace('/review');
  };

  const capture = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (simulated) {
        const asset = Asset.fromModule(require('../../assets/demo/burger.jpg'));
        go(Platform.OS === 'web' ? 'demo:burger' : (asset.localUri ?? 'demo:burger'));
        return;
      }
      const shot = await camera.current?.takePictureAsync({ quality: 0.8, skipProcessing: false });
      if (!shot) return;
      const prepared = await prepare(shot.uri);
      go(prepared.uri, prepared.base64);
    } finally {
      setBusy(false);
    }
  };

  const pick = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9 });
    if (res.canceled || !res.assets[0]) return;
    const prepared = await prepare(res.assets[0].uri);
    go(prepared.uri, prepared.base64);
  };

  const needsPermission = !simulated && permission && !permission.granted;

  return (
    <View style={styles.root}>
      {simulated ? (
        <MealPhoto photo="demo:burger" style={StyleSheet.absoluteFill} testID="viewfinder" />
      ) : permission?.granted ? (
        <CameraView ref={camera} style={StyleSheet.absoluteFill} facing="back" enableTorch={torch} />
      ) : null}
      <View style={styles.dim} pointerEvents="none" />

      <View style={[styles.top, { paddingTop: insets.top + space.sm }]}>
        <Press onPress={() => router.back()} style={styles.round} accessibilityLabel="Close camera" testID="scan-close">
          <X size={22} color={color.onInk} />
        </Press>
        <View style={styles.modes}>
          <View style={[styles.mode, styles.modeOn]}>
            <T variant="caption" weight="bold">
              Meal
            </T>
          </View>
          <Press onPress={() => router.replace('/barcode')} style={styles.mode} accessibilityLabel="Switch to barcode">
            <T variant="caption" weight="semibold" tone="onInk">
              Barcode
            </T>
          </Press>
        </View>
        <Press
          onPress={() => setTorch((t) => !t)}
          style={styles.round}
          accessibilityLabel={torch ? 'Turn flash off' : 'Turn flash on'}
          disabled={simulated}
        >
          {torch ? <Zap size={20} color={color.onInk} /> : <ZapOff size={20} color={color.onInk} />}
        </Press>
      </View>

      {needsPermission ? (
        <View style={styles.permission}>
          <T variant="title" weight="heavy" tone="onInk">
            Camera access is off
          </T>
          <T tone="onInk" style={{ opacity: 0.85 }}>
            Plateful needs the camera to see your plate. Photos are used for the estimate and are not shared.
          </T>
          <Button
            label={permission?.canAskAgain ? 'Allow camera' : 'Open Settings'}
            kind="secondary"
            onPress={() => (permission?.canAskAgain ? void requestPermission() : void Linking.openSettings())}
          />
          <Button label="Choose a photo instead" kind="quiet" onPress={pick} style={{ alignSelf: 'center' }} />
        </View>
      ) : (
        <Corners />
      )}

      <View style={[styles.bottom, { paddingBottom: insets.bottom + space.lg }]}>
        <T variant="caption" weight="medium" tone="onInk" align="center" style={{ opacity: 0.9 }}>
          {scansLeft <= 3 && tier === 'free'
            ? `Fit the whole plate in the frame. ${scansLeft} free ${scansLeft === 1 ? 'scan' : 'scans'} left today.`
            : 'Fit the whole plate in the frame.'}
        </T>
        <View style={styles.controls}>
          <Press onPress={pick} style={styles.side} accessibilityLabel="Choose from library" testID="scan-library">
            <Images size={24} color={color.onInk} />
          </Press>
          <Press onPress={capture} style={styles.shutter} accessibilityLabel="Take photo" testID="shutter" haptic scaleTo={0.9}>
            <View style={styles.shutterInner} />
          </Press>
          <Press onPress={() => router.replace('/barcode')} style={styles.side} accessibilityLabel="Scan a barcode">
            <Barcode size={24} color={color.onInk} />
          </Press>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#111113' },
  dim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(17,17,19,0.18)' },
  top: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.lg,
  },
  round: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(17,17,19,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modes: { flexDirection: 'row', backgroundColor: 'rgba(17,17,19,0.45)', borderRadius: radius.pill, padding: 3 },
  mode: { paddingHorizontal: 16, height: 34, borderRadius: radius.pill, justifyContent: 'center' },
  modeOn: { backgroundColor: color.surface },
  frame: { position: 'absolute', top: '20%', left: '9%', right: '9%', aspectRatio: 1 },
  permission: { position: 'absolute', top: '24%', left: space.xxl, right: space.xxl, gap: space.md },
  bottom: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    gap: space.xl,
    paddingTop: space.xxl,
    backgroundColor: 'rgba(17,17,19,0.55)',
  },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around' },
  side: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  shutter: {
    width: 78,
    height: 78,
    borderRadius: 39,
    borderWidth: 4,
    borderColor: color.onInk,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterInner: { width: 62, height: 62, borderRadius: 31, backgroundColor: color.onInk },
});
