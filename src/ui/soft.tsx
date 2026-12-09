import { LinearGradient } from 'expo-linear-gradient';
import type { LucideIcon } from 'lucide-react-native';
import { Sparkles } from 'lucide-react-native';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, Stop, LinearGradient as SvgGradient } from 'react-native-svg';

import { Press } from '@/ui/Press';
import { T } from '@/ui/Text';
import { color, radius, space, wash } from '@/theme/tokens';

/** The faint pastel wash that sits behind the top of a screen and fades into the ground. */
export function HeaderWash({ height = 320 }: { height?: number }) {
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { height }]}>
      <LinearGradient colors={wash.header} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0.6 }} style={StyleSheet.absoluteFill} />
      <LinearGradient
        colors={['rgba(243,243,245,0)', color.ground]}
        start={{ x: 0, y: 0.2 }}
        end={{ x: 0, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
    </View>
  );
}

/** A round white icon button, for back, retake, settings. */
export function RoundButton({
  icon: Icon,
  onPress,
  label,
  testID,
  size = 40,
  style,
}: {
  icon: LucideIcon;
  onPress: () => void;
  label: string;
  testID?: string;
  size?: number;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Press
      onPress={onPress}
      accessibilityLabel={label}
      testID={testID}
      style={[styles.round, { width: size, height: size, borderRadius: size / 2 }, style]}
      scaleTo={0.92}
    >
      <Icon size={size * 0.45} color={color.ink} strokeWidth={2} />
    </Press>
  );
}

/** A tinted circle holding an icon, used inside stat pills and rows. */
export function IconDot({ icon: Icon, tint, ink, size = 34 }: { icon: LucideIcon; tint: string; ink: string; size?: number }) {
  return (
    <View
      style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: tint, alignItems: 'center', justifyContent: 'center' }}
    >
      <Icon size={size * 0.48} color={ink} strokeWidth={2} />
    </View>
  );
}

/** An AI tip: a pastel gradient pill with a sparkle, optionally with an action. */
export function TipBanner({
  text,
  action,
  onAction,
  testID,
  actionTestID,
}: {
  text: string;
  action?: string;
  onAction?: () => void;
  testID?: string;
  actionTestID?: string;
}) {
  return (
    <LinearGradient colors={wash.tip} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.tip} testID={testID}>
      <View style={styles.tipIcon}>
        <Sparkles size={15} color={color.ink} strokeWidth={2} />
      </View>
      <T variant="caption" weight="medium" style={{ flex: 1 }}>
        {text}
      </T>
      {action && onAction ? (
        <Press onPress={onAction} style={styles.tipAction} accessibilityLabel={action} testID={actionTestID}>
          <T variant="micro" weight="semibold" tone="onInk">
            {action}
          </T>
        </Press>
      ) : null}
    </LinearGradient>
  );
}

/** Black-selected segmented control, as in the reference. */
export function Segmented<K extends string>({
  options,
  value,
  onChange,
  testIDPrefix,
}: {
  options: { id: K; label: string }[];
  value: K;
  onChange: (k: K) => void;
  testIDPrefix?: string;
}) {
  return (
    <View style={styles.segment}>
      {options.map((o) => {
        const on = o.id === value;
        return (
          <Press
            key={o.id}
            onPress={() => onChange(o.id)}
            style={[styles.segmentItem, on && styles.segmentOn]}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            testID={testIDPrefix ? `${testIDPrefix}-${o.id}` : undefined}
            scaleTo={0.96}
          >
            <T variant="caption" weight="medium" tone={on ? 'onInk' : 'soft'}>
              {o.label}
            </T>
          </Press>
        );
      })}
    </View>
  );
}

/**
 * A ring drawn as short segments with gaps, coloured along a pastel gradient, with the unfilled
 * part in grey. The reference's signature ring.
 */
export function SegmentRing({
  size,
  stroke,
  value,
  segments = 30,
  track = color.sunk,
  children,
}: {
  size: number;
  stroke: number;
  value: number;
  segments?: number;
  track?: string;
  children?: React.ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const seg = c / segments;
  const gap = Math.min(seg * 0.5, 8);
  const filled = Math.round(Math.min(1, Math.max(0, value)) * segments);
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Defs>
          <SvgGradient id="segRing" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={wash.ring[0]} />
            <Stop offset="0.5" stopColor={wash.ring[1]} />
            <Stop offset="1" stopColor={wash.ring[2]} />
          </SvgGradient>
        </Defs>
        {Array.from({ length: segments }, (_, i) => (
          <Circle
            key={i}
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={i < filled ? 'url(#segRing)' : track}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${seg - gap} ${c - seg + gap}`}
            strokeDashoffset={-i * seg}
          />
        ))}
      </Svg>
      {children}
    </View>
  );
}

/** A donut of where calories come from: protein, carbs, fat. */
export function MacroDonut({
  size,
  stroke,
  parts,
  children,
}: {
  size: number;
  stroke: number;
  parts: { value: number; color: string }[];
  children?: React.ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const total = Math.max(
    1,
    parts.reduce((s, p) => s + p.value, 0),
  );
  const gap = 4;
  const offsets = parts.map((_, i) => parts.slice(0, i).reduce((a, p) => a + (p.value / total) * c, 0));
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        {parts.map((p, i) => {
          const len = (p.value / total) * c;
          return (
            <Circle
              key={i}
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke={p.color}
              strokeWidth={stroke}
              strokeDasharray={`${Math.max(0, len - gap)} ${c}`}
              strokeDashoffset={-offsets[i]!}
            />
          );
        })}
      </Svg>
      {children}
    </View>
  );
}

/** Space screens leave at the bottom so content clears the floating tab bar. */
export const TAB_BAR_SPACE = 120;

export const softCard = { backgroundColor: color.surface, borderRadius: radius.card, padding: space.lg } as const;

const styles = StyleSheet.create({
  round: {
    backgroundColor: color.surface,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  tip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.md,
    paddingHorizontal: space.md,
    borderRadius: radius.card,
  },
  tipIcon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(255,255,255,0.75)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tipAction: { height: 30, paddingHorizontal: 12, borderRadius: radius.pill, backgroundColor: color.primary, justifyContent: 'center' },
  segment: { flexDirection: 'row', alignSelf: 'center', backgroundColor: color.surface, borderRadius: radius.pill, padding: 4, gap: 2 },
  segmentItem: { paddingHorizontal: 18, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill },
  segmentOn: { backgroundColor: color.primary },
});
