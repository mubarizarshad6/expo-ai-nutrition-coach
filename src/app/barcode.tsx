import { CameraView, useCameraPermissions } from 'expo-camera';
import { router } from 'expo-router';
import { Minus, Plus, ScanLine, X } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Linking, Platform, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import Svg, { Rect } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { isDemo } from '@/lib/config';
import { newId } from '@/lib/id';
import { FoodNotFound, lookupBarcode, SAMPLE_FOOD, servingItem, type PackagedFood } from '@/services/foods';
import { useScan } from '@/services/scanSession';
import { Button } from '@/ui/Button';
import { Press } from '@/ui/Press';
import { T } from '@/ui/Text';
import { color, gutter, radius, space } from '@/theme/tokens';

/** A drawn EAN-13 for the web build and demo mode, so the frame has something to read. */
function SampleBarcode() {
  const bars = [
    1, 0, 1, 1, 0, 0, 1, 0, 1, 1, 1, 0, 1, 0, 0, 1, 1, 0, 1, 0, 1, 1, 0, 0, 1, 0, 1, 0, 1, 1, 0, 1, 1, 0, 0, 1, 0, 1, 1, 1, 0, 1, 0, 0, 1,
    1, 0, 1, 0, 1,
  ];
  return (
    <View style={styles.sampleCode}>
      <Svg width={220} height={80} viewBox={`0 0 ${bars.length * 2} 40`} preserveAspectRatio="none">
        {bars.map((b, i) => (b ? <Rect key={i} x={i * 2} y={0} width={i % 7 === 0 ? 2 : 1.4} height={40} fill={color.ink} /> : null))}
      </Svg>
    </View>
  );
}

type State =
  | { kind: 'scanning' }
  | { kind: 'looking'; code: string }
  | { kind: 'found'; food: PackagedFood }
  | { kind: 'missing'; message: string }
  | { kind: 'error' };

export default function BarcodeScreen() {
  const insets = useSafeAreaInsets();
  const [permission, requestPermission] = useCameraPermissions();
  const [state, setState] = useState<State>({ kind: 'scanning' });
  const [servings, setServings] = useState(1);
  const handled = useRef(false);
  const startManual = useScan((s) => s.startManual);
  const simulated = Platform.OS === 'web' || isDemo;

  const onCode = async (code: string) => {
    if (handled.current) return;
    handled.current = true;
    setState({ kind: 'looking', code });
    try {
      const food = simulated ? await new Promise<PackagedFood>((r) => setTimeout(() => r(SAMPLE_FOOD), 700)) : await lookupBarcode(code);
      setServings(1);
      setState({ kind: 'found', food });
    } catch (e) {
      setState(e instanceof FoodNotFound ? { kind: 'missing', message: e.message } : { kind: 'error' });
    }
  };

  const again = () => {
    handled.current = false;
    setState({ kind: 'scanning' });
  };

  const review = (food: PackagedFood) => {
    startManual('barcode', food.name, [servingItem(food, servings, newId())]);
    router.replace('/review');
  };

  return (
    <View style={styles.root}>
      {!simulated && permission?.granted && state.kind === 'scanning' ? (
        <CameraView
          style={StyleSheet.absoluteFill}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e'] }}
          onBarcodeScanned={({ data }) => void onCode(data)}
        />
      ) : null}

      <View style={[styles.top, { paddingTop: insets.top + space.sm }]}>
        <Press onPress={() => router.back()} style={styles.round} accessibilityLabel="Close">
          <X size={22} color={color.onInk} />
        </Press>
        <View style={styles.modes}>
          <Press onPress={() => router.replace('/scan')} style={styles.mode} accessibilityLabel="Switch to meal photo">
            <T variant="caption" weight="semibold" tone="onInk">
              Meal
            </T>
          </Press>
          <View style={[styles.mode, styles.modeOn]}>
            <T variant="caption" weight="bold">
              Barcode
            </T>
          </View>
        </View>
        <View style={{ width: 44 }} />
      </View>

      <View style={styles.window} pointerEvents="none">
        {simulated && state.kind === 'scanning' ? <SampleBarcode /> : null}
        <View style={styles.laser} />
      </View>

      <View style={[styles.sheet, { paddingBottom: insets.bottom + space.lg }]}>
        {!simulated && permission && !permission.granted ? (
          <View style={{ gap: space.md }}>
            <T variant="title" weight="heavy">
              Camera access is off
            </T>
            <T tone="soft">Allow the camera to read barcodes on packaged food.</T>
            <Button
              label={permission.canAskAgain ? 'Allow camera' : 'Open Settings'}
              onPress={() => (permission.canAskAgain ? void requestPermission() : void Linking.openSettings())}
            />
          </View>
        ) : state.kind === 'scanning' ? (
          <View style={{ gap: space.md }}>
            <T weight="semibold" align="center">
              Line the barcode up inside the frame
            </T>
            {simulated ? (
              <Button
                label="Use a sample barcode"
                icon={ScanLine}
                kind="secondary"
                onPress={() => void onCode(SAMPLE_FOOD.barcode)}
                testID="sample-barcode"
              />
            ) : null}
          </View>
        ) : state.kind === 'looking' ? (
          <T weight="semibold" align="center" accessibilityLiveRegion="polite">
            Looking up {state.code}…
          </T>
        ) : state.kind === 'found' ? (
          <Animated.View entering={FadeInDown.duration(220)} style={{ gap: space.md }} testID="barcode-found">
            <View>
              <T variant="title" weight="heavy">
                {state.food.name}
              </T>
              <T variant="caption" tone="soft">
                {state.food.brand ? `${state.food.brand}, ` : ''}per serving: {state.food.servingLabel}
              </T>
            </View>
            {(() => {
              const item = servingItem(state.food, servings, 'preview');
              return (
                <View style={styles.facts}>
                  {(
                    [
                      ['kcal', item.macros.kcal],
                      ['protein', `${item.macros.protein} g`],
                      ['carbs', `${item.macros.carbs} g`],
                      ['fat', `${item.macros.fat} g`],
                    ] as const
                  ).map(([label, v]) => (
                    <View key={label} style={styles.fact}>
                      <T variant="title" weight="heavy" numeric>
                        {v}
                      </T>
                      <T variant="micro" tone="soft">
                        {label}
                      </T>
                    </View>
                  ))}
                </View>
              );
            })()}
            <View style={styles.servings}>
              <T weight="semibold">Servings</T>
              <View style={styles.stepper}>
                <Press
                  onPress={() => setServings((s) => Math.max(0.5, s - 0.5))}
                  style={styles.stepBtn}
                  accessibilityLabel="Fewer servings"
                >
                  <Minus size={16} color={color.ink} />
                </Press>
                <T weight="heavy" numeric style={{ width: 36 }} align="center">
                  {servings}
                </T>
                <Press onPress={() => setServings((s) => Math.min(10, s + 0.5))} style={styles.stepBtn} accessibilityLabel="More servings">
                  <Plus size={16} color={color.ink} />
                </Press>
              </View>
            </View>
            <Button label="Review and log" onPress={() => review(state.food)} testID="barcode-review" />
            <T variant="micro" tone="faint">
              Nutrition from Open Food Facts, the open food database.
            </T>
          </Animated.View>
        ) : (
          <View style={{ gap: space.md }}>
            <T variant="title" weight="heavy">
              {state.kind === 'missing' ? 'Product not found' : 'Lookup didn’t work'}
            </T>
            <T tone="soft">
              {state.kind === 'missing' ? `${state.message} Try a photo or describe it instead.` : 'Check your connection and scan again.'}
            </T>
            <View style={{ flexDirection: 'row', gap: space.sm }}>
              <Button label="Scan again" onPress={again} style={{ flex: 1 }} />
              <Button label="Describe it" kind="secondary" onPress={() => router.replace('/describe')} style={{ flex: 1 }} />
            </View>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#1A0F1D' },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.lg },
  round: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modes: { flexDirection: 'row', backgroundColor: 'rgba(255,255,255,0.14)', borderRadius: radius.pill, padding: 3 },
  mode: { paddingHorizontal: 16, height: 34, borderRadius: radius.pill, justifyContent: 'center' },
  modeOn: { backgroundColor: color.surface },
  window: {
    marginTop: '18%',
    marginHorizontal: '10%',
    height: 150,
    borderRadius: 16,
    borderWidth: 3,
    borderColor: color.onInk,
    justifyContent: 'center',
  },
  sampleCode: {
    position: 'absolute',
    alignSelf: 'center',
    backgroundColor: color.surface,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 6,
  },
  laser: { height: 2, marginHorizontal: space.lg, backgroundColor: color.highlight },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: color.surface,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    padding: gutter,
    paddingTop: space.xl,
  },
  facts: { flexDirection: 'row', borderTopWidth: 1.5, borderBottomWidth: 1.5, borderColor: color.ink },
  fact: { flex: 1, paddingVertical: space.md, alignItems: 'center' },
  servings: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  stepBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: color.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
