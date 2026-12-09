import { StyleSheet, View, type ViewProps } from 'react-native';

import { color, radius, space } from '@/theme/tokens';

/** A white surface on the linen ground. Separation comes from the ground, not from shadows. */
export function Card({ style, tone = 'surface', ...rest }: ViewProps & { tone?: 'surface' | 'ink' }) {
  return <View {...rest} style={[styles.card, tone === 'ink' && styles.ink, style]} />;
}

const styles = StyleSheet.create({
  card: { backgroundColor: color.surface, borderRadius: radius.card, padding: space.lg },
  ink: { backgroundColor: color.primary, borderRadius: radius.hero, padding: space.xl },
});
