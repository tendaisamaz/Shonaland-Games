import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronRibbon } from './ChevronRibbon';
import { FeltBackground } from './FeltBackground';
import { Icon } from './ui/Icon';
import { colors, fonts, layout, spacing } from '@/theme/theme';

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

/** Shared teal header with chevron strip, soapstone body and safe-area footer. */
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
        <View style={[styles.header, { paddingTop: insets.top + spacing.md }]}>
          <View style={styles.headerRow}>
            {showBack ? (
              <Pressable onPress={goBack} accessibilityRole="button" accessibilityLabel="Go back" hitSlop={8} style={styles.back}>
                <Icon name="arrow_back_ios_new" size={17} color={colors.onZambezi} />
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
          <ChevronRibbon style={styles.ribbon} height={10} opacity={0.34} />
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
    backgroundColor: colors.page,
  },
  rootLight: {
    backgroundColor: colors.page,
  },
  flex: {
    flex: 1,
  },
  header: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg + 4,
    backgroundColor: colors.zambezi,
    position: 'relative',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  back: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.zambeziDeep,
    borderWidth: 2,
    borderColor: colors.inversePrimary,
    alignItems: 'center',
    justifyContent: 'center',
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
    fontFamily: fonts.display,
    color: colors.onZambezi,
    fontSize: 25,
    lineHeight: 29,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    textAlign: 'center',
  },
  subtitle: {
    fontFamily: fonts.body,
    color: colors.zambeziSoft,
    fontSize: 12,
    lineHeight: 16,
    textAlign: 'center',
    marginTop: 2,
  },
  ribbon: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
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
