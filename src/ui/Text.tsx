import { Text, type TextProps, type TextStyle } from 'react-native';

import { color, font, type } from '@/theme/tokens';

type Variant = keyof typeof type;
type Weight = 'regular' | 'medium' | 'semibold' | 'bold' | 'heavy' | 'black';
type Tone = 'ink' | 'soft' | 'faint' | 'onInk' | 'over' | 'onTrack' | 'protein' | 'carbs' | 'fat' | 'caution';

const toneColor: Record<Tone, string> = {
  ink: color.ink,
  soft: color.inkSoft,
  faint: color.inkFaint,
  onInk: color.onInk,
  over: color.over,
  onTrack: color.onTrack,
  protein: color.protein,
  carbs: color.carbs,
  fat: color.fat,
  caution: color.caution,
};

export interface TProps extends TextProps {
  variant?: Variant;
  weight?: Weight;
  tone?: Tone;
  /** Tabular figures, for numbers that update or line up in columns. */
  numeric?: boolean;
  align?: TextStyle['textAlign'];
}

/** Libre Franklin, the face of the printed nutrition label, for everything read as data. */
export function T({ variant = 'body', weight = 'regular', tone = 'ink', numeric, align, style, ...rest }: TProps) {
  return (
    <Text
      {...rest}
      style={[
        type[variant],
        { fontFamily: font[weight], color: toneColor[tone], textAlign: align },
        numeric && { fontVariant: ['tabular-nums'] },
        variant === 'hero' || variant === 'display' ? { letterSpacing: -1.5 } : variant === 'headline' ? { letterSpacing: -0.6 } : null,
        style,
      ]}
    />
  );
}

/** Newsreader, reserved for the coach's voice so advice reads differently from numbers. */
export function Voice({ style, italic, ...rest }: TextProps & { italic?: boolean }) {
  return (
    <Text
      {...rest}
      style={[{ fontFamily: italic ? font.voiceItalic : font.voice, fontSize: 18, lineHeight: 26, color: color.ink }, style]}
    />
  );
}
