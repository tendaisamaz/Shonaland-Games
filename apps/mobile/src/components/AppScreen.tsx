import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FeltBackground } from './FeltBackground';
import { colors, layout, spacing } from '@/theme/theme';

export interface AppScreenProps {
  title?: string;
  subtitle?: string;
  showBack?: boolean;
  right?: ReactNode;
  children: ReactNode;
  scroll?: boolean;
  footer?: ReactNode;
  tabs?: ReactNode;
  light?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
}

/** Shared green header + felt screen scaffold with a centered title and safe-area footer. */
export function AppScreen({
  title,
  subtitle,
  showBack = true,
  right,
  children,
  scroll = true,
  footer,
  tabs,
  light = false,
  contentStyle,
}: AppScreenProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const goBack = () => {
    const canGoBack = (router as { canGoBack?: () => boolean }).canGoBack?.() ?? false;
    if (canGoBack) router.back();
    else router.replace('/home');
  };

  const content = scroll ? (
    <ScrollView
      style={styles.flex}
      contentContainerStyle={[styles.scrollContent, { paddingBottom: spacing.xxl }, contentStyle]}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      {children}
    </ScrollView>
  ) : (
    <View style={[styles.flex, styles.staticContent, contentStyle]}>{children}</View>
  );

  return (
    <View style={[styles.root, light && styles.rootLight]}>
      <FeltBackground />
      {title || showBack || right ? (
        <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
          {showBack ? (
            <Pressable onPress={goBack} accessibilityRole="button" accessibilityLabel="Go back" hitSlop={10} style={styles.back}>
              <Text style={styles.backGlyph}>‹</Text>
            </Pressable>
          ) : (
            <View style={styles.slot} />
          )}
          <View style={styles.titleWrap}>
            {title ? <Text style={styles.title}>{title}</Text> : null}
            {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
          </View>
          <View style={styles.slot}>{right}</View>
        </View>
      ) : null}
      {content}
      {footer ? (
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>{footer}</View>
      ) : null}
      {tabs}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.felt,
  },
  rootLight: {
    backgroundColor: colors.page,
  },
  flex: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.md,
    backgroundColor: colors.feltDark,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.16)',
    boxShadow: '0 4px 10px rgba(9, 47, 34, 0.18)',
  },
  back: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  backGlyph: {
    fontSize: 29,
    lineHeight: 31,
    fontWeight: '700',
    color: colors.white,
    marginTop: -2,
  },
  slot: {
    width: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleWrap: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: spacing.xs,
    minWidth: 0,
  },
  title: {
    color: colors.white,
    fontSize: 22,
    lineHeight: 26,
    fontWeight: '900',
    letterSpacing: 0.7,
    textTransform: 'uppercase',
    textAlign: 'center',
  },
  subtitle: {
    color: 'rgba(255,255,255,0.84)',
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
    textAlign: 'center',
    marginTop: 2,
  },
  scrollContent: {
    paddingHorizontal: layout.screenPadding,
    paddingTop: spacing.lg,
    gap: spacing.lg,
  },
  staticContent: {
    paddingHorizontal: layout.screenPadding,
    paddingTop: spacing.lg,
  },
  footer: {
    paddingHorizontal: layout.screenPadding,
    paddingTop: spacing.sm,
  },
});
