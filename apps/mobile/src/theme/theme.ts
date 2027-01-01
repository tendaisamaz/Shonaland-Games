import { Platform, type TextStyle, type ViewStyle } from 'react-native';

/**
 * Shona Word Wars "Zambezi & Msasa" visual tokens: soapstone cream grounds,
 * Zambezi teal, marigold, Msasa terracotta and Matobo indigo with carved cream tiles.
 */
export const colors = {
  // Core palette
  zambezi: '#0F5C5E',
  onZambezi: '#FFFFFF',
  zambeziDeep: '#003738',
  zambeziSoft: '#D7F2F2',
  inversePrimary: '#8CD3D4',
  marigold: '#FFB703',
  onMarigold: '#2A1700',
  marigoldDeep: '#C98200',
  marigoldSoft: '#FFF1D0',
  terracotta: '#C84B31',
  onTerracotta: '#FFFFFF',
  terracottaDeep: '#891E07',
  terracottaSoft: '#FFE2DB',
  matobo: '#4338CA',
  onMatobo: '#FFFFFF',
  matoboSoft: '#E0E7FF',

  // Word feedback
  success: '#1E9E56',
  successDeep: '#0E6B38',
  successSoft: '#E3F6E8',
  lastMove: '#FFE38A',
  lastMoveBorder: '#D9A514',

  // Soapstone surfaces and ink
  page: '#FAF6F0',
  pageInk: '#1D2432',
  surface: '#FFFFFF',
  surfaceLow: '#F5EFE4',
  surfaceContainer: '#EFE6D8',
  surfaceHigh: '#E8DFD1',
  surfaceHighest: '#DFD3C2',
  surfaceAlt: '#F5EFE4',
  surfaceWarm: '#FFF1D0',
  sheetBody: '#FAF6F0',
  border: '#D4C6B2',
  outline: '#727D7D',
  ink: '#1D2432',
  inkSoft: '#4F5866',
  muted: '#727D7D',

  // Named roles used by existing screens
  canvas: '#003738',
  bg: '#FAF6F0',
  felt: '#FAF6F0',
  feltLight: '#F5EFE4',
  feltDark: '#0F5C5E',
  band: '#0F5C5E',
  tabCream: '#FFF1D0',
  accent: '#0F5C5E',
  accentPressed: '#0B4A4C',
  accentDark: '#003738',
  accentSoft: '#D7F2F2',
  teal: '#0F5C5E',
  orange: '#FFB703',
  orangePressed: '#E5A400',
  orangeSoft: '#FFF1D0',
  gold: '#FFB703',
  warn: '#C98200',
  warnSoft: '#FFF1D0',
  danger: '#A83836',
  dangerPressed: '#8A2C2A',
  dangerSoft: '#FFDAD7',
  white: '#FFFFFF',

  // Carved tiles
  tileFace: '#FFF6E5',
  tileBorder: '#DFC393',
  tileLip: '#BA9255',
  tileEdge: '#DFC393',
  tileEdgeDark: '#BA9255',
  tileInk: '#1D2432',
  tileInkBlank: '#0F5C5E',

  // Board
  boardShell: '#FFFFFF',
  boardZone: '#F5EFE4',
  boardFrame: '#DFC393',
  boardCell: '#FFFFFF',
  boardCellAlt: '#FAF6F0',
  premiumDW: '#FFB703',
  premiumTW: '#C84B31',
  premiumDL: '#0F5C5E',
  premiumTL: '#4338CA',
  premiumCenter: '#FFB703',
  premiumInk: '#FFFFFF',
  premiumCoolInk: '#FFFFFF',

  // Overlays
  overlay: 'rgba(0, 55, 56, 0.62)',
  shadow: '#003738',
  toast: '#1D2432',
  toastText: '#FAF6F0',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  section: 32,
  xxxl: 36,
} as const;

export const radii = {
  tile: 8,
  tiny: 6,
  button: 18,
  card: 20,
  sheet: 28,
  pill: 999,
} as const;

export const fonts = {
  display: 'Boogaloo',
  heading: 'Boogaloo',
  body: 'Capriola',
  label: 'Capriola',
  mono: 'SplineSansMono',
  tile: 'Boogaloo',
  icon: 'MaterialSymbols',
  iconFilled: 'MaterialSymbolsFilled',
} as const;

/** Font files loaded once in the root layout with expo-font. */
export const fontAssets = {
  Boogaloo: require('../../assets/fonts/Boogaloo-Regular.ttf'),
  Capriola: require('../../assets/fonts/Capriola-Regular.ttf'),
  SplineSansMono: require('../../assets/fonts/SplineSansMono-SemiBold.ttf'),
  MaterialSymbols: require('../../assets/fonts/MaterialSymbols.ttf'),
  MaterialSymbolsFilled: require('../../assets/fonts/MaterialSymbolsFilled.ttf'),
} as const;

export const type = {
  // Zambezi & Msasa type scale
  displayLg: {
    fontFamily: fonts.display,
    fontSize: 42,
    lineHeight: 46,
    letterSpacing: 0.5,
    color: colors.ink,
  } satisfies TextStyle,
  displayMobile: {
    fontFamily: fonts.display,
    fontSize: 32,
    lineHeight: 36,
    letterSpacing: 0.25,
    color: colors.ink,
  } satisfies TextStyle,
  headlineLg: {
    fontFamily: fonts.display,
    fontSize: 30,
    lineHeight: 34,
    letterSpacing: 0.25,
    color: colors.ink,
  } satisfies TextStyle,
  headlineMd: {
    fontFamily: fonts.display,
    fontSize: 24,
    lineHeight: 28,
    letterSpacing: 0.2,
    color: colors.ink,
  } satisfies TextStyle,
  headlineSm: {
    fontFamily: fonts.display,
    fontSize: 20,
    lineHeight: 24,
    color: colors.ink,
  } satisfies TextStyle,
  titleLg: { fontFamily: fonts.body, fontSize: 16, lineHeight: 22, color: colors.ink } satisfies TextStyle,
  titleMd: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.ink } satisfies TextStyle,
  bodyLg: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: colors.ink } satisfies TextStyle,
  bodyMd: { fontFamily: fonts.body, fontSize: 13, lineHeight: 19, color: colors.inkSoft } satisfies TextStyle,
  labelLg: { fontFamily: fonts.body, fontSize: 15, lineHeight: 20, letterSpacing: 0.2, color: colors.ink } satisfies TextStyle,
  labelMd: { fontFamily: fonts.body, fontSize: 12, lineHeight: 16, letterSpacing: 0.2, color: colors.inkSoft } satisfies TextStyle,
  labelSm: {
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 14,
    letterSpacing: 0.2,
    color: colors.inkSoft,
  } satisfies TextStyle,
  monoLg: { fontFamily: fonts.mono, fontSize: 20, lineHeight: 24, color: colors.ink } satisfies TextStyle,
  monoSm: { fontFamily: fonts.mono, fontSize: 12, lineHeight: 14, color: colors.inkSoft } satisfies TextStyle,

  // Older names kept so every screen keeps working while it is restyled
  display: {
    fontFamily: fonts.display,
    fontSize: 36,
    lineHeight: 40,
    letterSpacing: 0.4,
    color: colors.ink,
  } satisfies TextStyle,
  title: { fontFamily: fonts.display, fontSize: 28, lineHeight: 32, color: colors.ink } satisfies TextStyle,
  heading: { fontFamily: fonts.display, fontSize: 21, lineHeight: 25, color: colors.ink } satisfies TextStyle,
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: colors.ink } satisfies TextStyle,
  bodySoft: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: colors.inkSoft } satisfies TextStyle,
  small: { fontFamily: fonts.body, fontSize: 13, lineHeight: 19, color: colors.inkSoft } satisfies TextStyle,
  caption: { fontFamily: fonts.body, fontSize: 12, lineHeight: 16, color: colors.muted } satisfies TextStyle,
  label: {
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.2,
    color: colors.muted,
  } satisfies TextStyle,
  button: { fontFamily: fonts.display, fontSize: 20, lineHeight: 24, letterSpacing: 0.3 } satisfies TextStyle,
  buttonSmall: { fontFamily: fonts.display, fontSize: 16, lineHeight: 20, letterSpacing: 0.2 } satisfies TextStyle,
} as const;

export const shadows = {
  card: Platform.select<ViewStyle>({
    web: { boxShadow: '0 2px 8px rgba(29, 36, 50, 0.08)' },
    ios: { shadowColor: colors.shadow, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 6 },
    android: { elevation: 2 },
    default: {},
  }) ?? {},
  tile: Platform.select<ViewStyle>({
    web: { boxShadow: '0 2px 3px rgba(29, 36, 50, 0.2)' },
    ios: { shadowColor: colors.shadow, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.2, shadowRadius: 3 },
    android: { elevation: 2 },
    default: {},
  }) ?? {},
  raised: Platform.select<ViewStyle>({
    web: { boxShadow: '0 4px 12px rgba(29, 36, 50, 0.12)' },
    ios: { shadowColor: colors.shadow, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.14, shadowRadius: 8 },
    android: { elevation: 4 },
    default: {},
  }) ?? {},
  board: Platform.select<ViewStyle>({
    web: { boxShadow: '0 2px 8px rgba(29, 36, 50, 0.08)' },
    ios: { shadowColor: colors.shadow, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 6 },
    android: { elevation: 2 },
    default: {},
  }) ?? {},
  buttonGreen: Platform.select<ViewStyle>({
    web: { boxShadow: '0 3px 0 #0B4A4C' },
    ios: { shadowColor: colors.shadow, shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.25, shadowRadius: 3 },
    android: { elevation: 3 },
    default: {},
  }) ?? {},
  buttonOrange: Platform.select<ViewStyle>({
    web: { boxShadow: '0 3px 0 #C98200' },
    ios: { shadowColor: colors.marigoldDeep, shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.3, shadowRadius: 3 },
    android: { elevation: 3 },
    default: {},
  }) ?? {},
  buttonWhite: Platform.select<ViewStyle>({
    web: { boxShadow: '0 2px 0 rgba(212, 198, 178, 0.9)' },
    ios: { shadowColor: colors.shadow, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.12, shadowRadius: 3 },
    android: { elevation: 2 },
    default: {},
  }) ?? {},
  row: Platform.select<ViewStyle>({
    web: { boxShadow: '0 2px 0 rgba(212, 198, 178, 0.9), 0 2px 5px rgba(29, 36, 50, 0.06)' },
    ios: { shadowColor: colors.shadow, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 4 },
    android: { elevation: 2 },
    default: {},
  }) ?? {},
} as const;

export const layout = {
  maxAppWidth: 520,
  minTouch: 44,
  screenPadding: 16,
  pageMargin: 16,
} as const;

export const theme = { colors, spacing, radii, fonts, fontAssets, type, shadows, layout } as const;
