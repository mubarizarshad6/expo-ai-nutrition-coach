/**
 * Plateful design tokens. See docs/DESIGN.md for the reasoning behind each choice.
 * Colors come from produce (aubergine, beet, saffron, olive), not a health-app template.
 */
export const color = {
  ink: '#2B1830', // aubergine: text, primary actions, the label's heavy rules
  inkSoft: '#6E6472', // plum gray: secondary text
  inkFaint: '#A39CA6', // placeholders, disabled
  rule: '#E3E0E4', // hairlines
  surface: '#FFFFFF',
  ground: '#F2F1EE', // grouped background
  sunk: '#E9E7E3', // tracks, skeletons
  protein: '#B3365B', // beet
  carbs: '#D99A1E', // saffron
  fat: '#6F7F2A', // olive
  over: '#B3365B',
  onTrack: '#5E6E1E',
  highlight: '#D99A1E',
  water: '#4C7A99',
  caution: '#8A5D00', // saffron darkened for text: 5.6:1 on white
  proteinTint: '#F6E3E9',
  carbsTint: '#FBF0D9',
  fatTint: '#EEF0DF',
  scrim: 'rgba(43, 24, 48, 0.55)',
  // Macro colors lifted for use on the aubergine hero card.
  proteinOnInk: '#F07FA0',
  carbsOnInk: '#F5BE4F',
  fatOnInk: '#B7CB5A',
  inkRaised: '#3D2843',
  onInk: '#FFFFFF',
} as const;

export const font = {
  regular: 'LibreFranklin_400Regular',
  medium: 'LibreFranklin_500Medium',
  semibold: 'LibreFranklin_600SemiBold',
  bold: 'LibreFranklin_700Bold',
  heavy: 'LibreFranklin_800ExtraBold',
  black: 'LibreFranklin_900Black',
  voice: 'Newsreader_400Regular',
  voiceItalic: 'Newsreader_400Regular_Italic',
  voiceMedium: 'Newsreader_500Medium',
} as const;

/** Type scale in points. Body is 15 on 22. */
export const type = {
  micro: { fontSize: 12, lineHeight: 16 },
  caption: { fontSize: 13, lineHeight: 18 },
  body: { fontSize: 15, lineHeight: 22 },
  bodyLarge: { fontSize: 17, lineHeight: 24 },
  title: { fontSize: 20, lineHeight: 26 },
  headline: { fontSize: 28, lineHeight: 32 },
  display: { fontSize: 44, lineHeight: 46 },
  hero: { fontSize: 64, lineHeight: 64 },
} as const;

export const space = { xxs: 2, xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28, xxxl: 40 } as const;

/** No single radius: each shape answers to what it holds. */
export const radius = { photo: 14, sheet: 24, control: 12, pill: 999, label: 0, card: 22, hero: 28 } as const;

export const macroColor = { protein: color.protein, carbs: color.carbs, fat: color.fat } as const;
export const macroTint = { protein: color.proteinTint, carbs: color.carbsTint, fat: color.fatTint } as const;

export const hairline = 1;
export const gutter = space.xl;
