import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, TextInput, View } from 'react-native';

import { useScan } from '@/services/scanSession';
import { Button } from '@/ui/Button';
import { Header } from '@/ui/Header';
import { Press } from '@/ui/Press';
import { T } from '@/ui/Text';
import { color, font, gutter, radius, space } from '@/theme/tokens';

const EXAMPLES = ['Two eggs on sourdough with butter', 'Chipotle chicken burrito bowl, no rice', 'A tall oat latte and a banana'];

/** Logging by description: for meals already eaten, or food that photographs badly. */
export default function Describe() {
  const [text, setText] = useState('');
  const startText = useScan((s) => s.startText);
  const submit = () => {
    if (!text.trim()) return;
    startText(text.trim());
    router.replace('/review');
  };
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: color.surface }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Header modal inset={false} title="Describe a meal" />
      <View style={styles.body}>
        <T tone="soft">Say what was on the plate and roughly how much. Brands and cooking methods help.</T>
        <TextInput
          testID="describe-input"
          value={text}
          onChangeText={setText}
          placeholder="For example: grilled salmon, a cup of rice and some broccoli"
          placeholderTextColor={color.inkFaint}
          multiline
          autoFocus
          maxLength={400}
          style={styles.input}
          accessibilityLabel="What did you eat?"
        />
        <View style={{ gap: space.sm }}>
          {EXAMPLES.map((e) => (
            <Press key={e} onPress={() => setText(e)} style={styles.example} accessibilityLabel={`Use example: ${e}`}>
              <T variant="caption">{e}</T>
            </Press>
          ))}
        </View>
      </View>
      <View style={styles.footer}>
        <Button label="Estimate nutrition" onPress={submit} disabled={!text.trim()} testID="describe-submit" />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1, paddingHorizontal: gutter, gap: space.lg, paddingTop: space.sm },
  input: {
    minHeight: 130,
    borderWidth: 1.5,
    borderColor: color.ink,
    borderRadius: radius.control,
    padding: space.lg,
    fontFamily: font.regular,
    fontSize: 17,
    lineHeight: 24,
    color: color.ink,
    textAlignVertical: 'top',
  },
  example: { alignSelf: 'flex-start', paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: color.ground },
  footer: { padding: gutter, paddingBottom: space.xxl },
});
