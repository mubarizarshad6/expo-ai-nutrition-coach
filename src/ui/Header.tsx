import { router } from 'expo-router';
import { ChevronLeft, X } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { RoundButton } from '@/ui/soft';
import { T } from '@/ui/Text';
import { gutter, space } from '@/theme/tokens';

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
      <RoundButton
        icon={Icon}
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        label={modal ? 'Close' : 'Back'}
        testID="header-back"
      />
      <T weight="medium" style={styles.title} numberOfLines={1}>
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
    backgroundColor: 'transparent',
  },
  title: { flex: 1, textAlign: 'center' },
  right: { minWidth: 44, alignItems: 'flex-end' },
});
