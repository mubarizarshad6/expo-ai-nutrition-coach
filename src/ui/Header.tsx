import { router } from 'expo-router';
import { ChevronLeft, X } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Press } from '@/ui/Press';
import { T } from '@/ui/Text';
import { color, gutter, space } from '@/theme/tokens';

/** Top bar for pushed and modal screens: back or close on the left, an optional action on the right. */
export function Header({
  title,
  modal,
  right,
  inset = true,
}: {
  title?: string;
  modal?: boolean;
  right?: React.ReactNode;
  inset?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const Icon = modal ? X : ChevronLeft;
  return (
    <View style={[styles.bar, { paddingTop: (inset ? insets.top : 0) + space.sm }]}>
      <Press
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        style={styles.button}
        accessibilityLabel={modal ? 'Close' : 'Back'}
        testID="header-back"
      >
        <Icon size={modal ? 22 : 26} color={color.ink} strokeWidth={2} />
      </Press>
      <T weight="bold" style={styles.title} numberOfLines={1}>
        {title}
      </T>
      <View style={styles.right}>{right}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: gutter - space.sm,
    paddingBottom: space.sm,
    backgroundColor: color.surface,
  },
  button: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, textAlign: 'center' },
  right: { minWidth: 44, alignItems: 'flex-end' },
});
