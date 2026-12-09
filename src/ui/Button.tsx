import type { LucideIcon } from 'lucide-react-native';
import { ActivityIndicator, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { Press } from '@/ui/Press';
import { T } from '@/ui/Text';
import { color, radius, space } from '@/theme/tokens';

type Kind = 'primary' | 'secondary' | 'quiet';

export interface ButtonProps {
  label: string;
  onPress: () => void;
  kind?: Kind;
  icon?: LucideIcon;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  accessibilityHint?: string;
}

export function Button({ label, onPress, kind = 'primary', icon: Icon, loading, disabled, style, testID, accessibilityHint }: ButtonProps) {
  const inactive = disabled || loading;
  const fg = kind === 'primary' ? color.onInk : color.ink;
  return (
    <Press
      testID={testID}
      onPress={onPress}
      disabled={inactive}
      haptic={kind === 'primary'}
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      style={[styles.base, styles[kind], inactive && styles.inactive, style]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={styles.row}>
          {Icon ? <Icon size={18} color={fg} strokeWidth={2.2} /> : null}
          <T variant="bodyLarge" weight="semibold" style={{ color: fg }}>
            {label}
          </T>
        </View>
      )}
    </Press>
  );
}

const styles = StyleSheet.create({
  base: { minHeight: 52, borderRadius: radius.control, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.xl },
  primary: { backgroundColor: color.ink },
  secondary: { backgroundColor: color.surface, borderWidth: 1.5, borderColor: color.ink },
  quiet: { backgroundColor: 'transparent', minHeight: 44 },
  inactive: { opacity: 0.45 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
});
