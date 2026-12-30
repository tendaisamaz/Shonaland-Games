import { Platform, type TextStyle, type ViewStyle } from 'react-native';

/** Shona Word Wars visual tokens: green felt, glossy cream tiles and bright premium squares. */
export const colors = {
  canvas: '#23624C',
  bg: '#3F8F6D',
  felt: '#3F8F6D',
  feltLight: '#63B47F',
  feltDark: '#225F48',

  page: '#DCE5F5',
  pageInk: '#243C6B',
  band: '#63B47F',
  tabCream: '#FFF6D4',
  surface: '#FFFFFF',
  surfaceAlt: '#EAF7F1',
  surfaceWarm: '#FFF4DD',
  sheetBody: '#DDEFE6',
  border: '#D4E8DE',

  ink: '#173D2E',
  inkSoft: '#36594B',
  muted: '#6D8C80',

  boardShell: '#B9E4E5',
  boardZone: '#CFEDEE',
  boardFrame: '#6B4A2F',
  boardCell: '#E8F1F5',
  boardCellAlt: '#E1ECF2',
  premiumDW: '#F27B5B',
  premiumTW: '#EA3379',
  premiumDL: '#8BCBEF',
  premiumTL: '#1C88AC',
  premiumCenter: '#F27C3C',
  premiumInk: '#FFFFFF',
  premiumCoolInk: '#256F98',

  tileFace: '#F7E6B4',
  tileEdge: '#CFAF6D',
  tileEdgeDark: '#B99457',
  tileInk: '#164A33',
  tileInkBlank: '#267253',

  accent: '#3E9B6C',
  accentPressed: '#2F7F56',
  accentDark: '#1D6A4B',
  accentSoft: '#E1F3E9',
  teal: '#2D9FB8',

  orange: '#F7941D',
  orangePressed: '#DD7A0A',
  orangeSoft: '#FFF0D4',
  warn: '#E58A1F',
  warnSoft: '#FFF1D6',
  danger: '#D64B3F',
  dangerPressed: '#B63B31',
  dangerSoft: '#FDE4E0',
  gold: '#F6B93B',
  white: '#FFFFFF',

  overlay: 'rgba(8, 35, 26, 0.62)',
  shadow: '#0E3324',
  toast: '#173D2E',
  toastText: '#F6FFF9',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 28,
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
  body: Platform.select({ ios: 'System', android: 'sans-serif', default: 'system-ui' }) ?? 'System',
  tile:
    Platform.select({
      ios: 'Avenir Next',
      android: 'sans-serif-condensed',
      default: 'system-ui',
    }) ?? 'System',
} as const;

export const type = {
  display: { fontSize: 32, lineHeight: 37, fontWeight: '900', letterSpacing: -0.6, color: colors.ink } satisfies TextStyle,
  title: { fontSize: 24, lineHeight: 29, fontWeight: '900', letterSpacing: -0.2, color: colors.ink } satisfies TextStyle,
  heading: { fontSize: 19, lineHeight: 24, fontWeight: '900', color: colors.ink } satisfies TextStyle,
  body: { fontSize: 16, lineHeight: 23, color: colors.ink } satisfies TextStyle,
  bodySoft: { fontSize: 15, lineHeight: 22, color: colors.inkSoft } satisfies TextStyle,
  small: { fontSize: 13, lineHeight: 18, color: colors.inkSoft } satisfies TextStyle,
  caption: { fontSize: 12, lineHeight: 16, color: colors.muted } satisfies TextStyle,
  label: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '900',
    letterSpacing: 0.9,
    color: colors.muted,
    textTransform: 'uppercase',
  } satisfies TextStyle,
  button: { fontSize: 17, lineHeight: 22, fontWeight: '900', letterSpacing: 0.2 } satisfies TextStyle,
  buttonSmall: { fontSize: 14, lineHeight: 18, fontWeight: '900' } satisfies TextStyle,
} as const;

export const shadows = {
  card: Platform.select<ViewStyle>({
    web: { boxShadow: '0 8px 20px rgba(9, 47, 34, 0.18)' },
    ios: { shadowColor: colors.shadow, shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.18, shadowRadius: 12 },
    android: { elevation: 4 },
    default: {},
  }) ?? {},
  tile: Platform.select<ViewStyle>({
    web: { boxShadow: '0 3px 0 rgba(146, 108, 55, 0.8), 0 5px 8px rgba(9, 47, 34, 0.28)' },
    ios: { shadowColor: colors.shadow, shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.25, shadowRadius: 4 },
    android: { elevation: 4 },
    default: {},
  }) ?? {},
  raised: Platform.select<ViewStyle>({
    web: { boxShadow: '0 6px 16px rgba(9, 47, 34, 0.24)' },
    ios: { shadowColor: colors.shadow, shadowOffset: { width: 0, height: 5 }, shadowOpacity: 0.22, shadowRadius: 10 },
    android: { elevation: 6 },
    default: {},
  }) ?? {},
  board: Platform.select<ViewStyle>({
    web: { boxShadow: '0 5px 12px rgba(9, 47, 34, 0.22)' },
    ios: { shadowColor: colors.shadow, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.2, shadowRadius: 8 },
    android: { elevation: 5 },
    default: {},
  }) ?? {},
  buttonGreen: Platform.select<ViewStyle>({
    web: { boxShadow: '0 4px 0 #256B49, 0 7px 12px rgba(9, 47, 34, 0.28)' },
    ios: { shadowColor: colors.shadow, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.28, shadowRadius: 5 },
    android: { elevation: 5 },
    default: {},
  }) ?? {},
  buttonOrange: Platform.select<ViewStyle>({
    web: { boxShadow: '0 4px 0 #C06408, 0 8px 14px rgba(9, 47, 34, 0.3)' },
    ios: { shadowColor: '#7A3D05', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 5 },
    android: { elevation: 6 },
    default: {},
  }) ?? {},
  buttonWhite: Platform.select<ViewStyle>({
    web: { boxShadow: '0 3px 0 rgba(21, 86, 60, 0.28), 0 5px 9px rgba(9, 47, 34, 0.18)' },
    ios: { shadowColor: colors.shadow, shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.22, shadowRadius: 4 },
    android: { elevation: 4 },
    default: {},
  }) ?? {},
  row: Platform.select<ViewStyle>({
    web: { boxShadow: '0 3px 0 rgba(23, 86, 62, 0.22), 0 4px 8px rgba(9, 47, 34, 0.12)' },
    ios: { shadowColor: colors.shadow, shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.18, shadowRadius: 4 },
    android: { elevation: 3 },
    default: {},
  }) ?? {},
} as const;

export const layout = {
  maxAppWidth: 520,
  minTouch: 44,
  screenPadding: 16,
} as const;

export const theme = { colors, spacing, radii, fonts, type, shadows, layout } as const;
