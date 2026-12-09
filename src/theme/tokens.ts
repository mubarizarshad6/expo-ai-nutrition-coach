/**
 * Plateful design tokens: light, calm and soft. See docs/DESIGN.md.
 * A grey-white ground, white cards, black pill actions, pastel macro colours and one pastel wash.
 */
export const color = {
  ink: '#151517', // text and primary pills: near black, softened
  inkSoft: '#6F6F76', // secondary text
  inkFaint: '#AEAEB4', // placeholders, disabled
  rule: '#EDEDF0', // hairlines and card borders
  surface: '#FFFFFF',
  ground: '#F3F3F5', // page background
  sunk: '#ECECEF', // tracks, grey bars, quiet controls
  primary: '#151517', // pill buttons: black on light, the way the reference does it
  primaryTint: '#EFEFF2',
  protein: '#6CC08E', // green
  carbs: '#EEC54E', // butter
  fat: '#86B4E6', // sky
  over: '#E8735F', // coral, for over budget
  onTrack: '#3E9A63',
  highlight: '#EEC54E',
  water: '#86B4E6',
  caution: '#9A6B00',
  proteinTint: '#E7F5EC',
  carbsTint: '#FCF4DC',
  fatTint: '#E8F1FB',
  overTint: '#FDECE8',
  scrim: 'rgba(21, 21, 23, 0.45)',
  onInk: '#FFFFFF',
  proteinOnInk: '#FFFFFF',
  carbsOnInk: '#FFFFFF',
  fatOnInk: '#FFFFFF',
  inkRaised: '#26262A',
} as const;

/** The pastel wash used behind headers, AI tips and today's bar. */
export const wash = {
  header: ['#F6DCE8', '#ECE3F7', '#DDF1E8'] as const,
  tip: ['#FBE1EA', '#EEE6FA', '#D8F2E7'] as const,
  ring: ['#6CC08E', '#EEC54E', '#86B4E6'] as const,
  today: ['#F6A6BF', '#EEC54E', '#6CC08E'] as const,
};

/** One family, Plus Jakarta Sans, never heavier than semibold. Large numbers are set medium. */
export const font = {
  regular: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semibold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_600SemiBold',
  heavy: 'PlusJakartaSans_600SemiBold',
  black: 'PlusJakartaSans_400Regular',
  voice: 'PlusJakartaSans_400Regular',
  voiceItalic: 'PlusJakartaSans_400Regular_Italic',
  voiceMedium: 'PlusJakartaSans_500Medium',
} as const;

/** Type scale in points. Body is 15 on 22. */
export const type = {
  micro: { fontSize: 12, lineHeight: 16 },
  caption: { fontSize: 13, lineHeight: 18 },
  body: { fontSize: 15, lineHeight: 22 },
  bodyLarge: { fontSize: 17, lineHeight: 24 },
  title: { fontSize: 19, lineHeight: 26 },
  headline: { fontSize: 26, lineHeight: 32 },
  display: { fontSize: 40, lineHeight: 46 },
  hero: { fontSize: 56, lineHeight: 62 },
} as const;

export const space = { xxs: 2, xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28, xxxl: 40 } as const;

export const radius = { photo: 18, sheet: 28, control: 14, pill: 999, label: 0, card: 24, hero: 28 } as const;

export const macroColor = { protein: color.protein, carbs: color.carbs, fat: color.fat } as const;
export const macroTint = { protein: color.proteinTint, carbs: color.carbsTint, fat: color.fatTint } as const;

export const hairline = 1;
export const gutter = space.xl;
