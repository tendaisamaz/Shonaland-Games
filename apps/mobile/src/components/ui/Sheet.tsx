import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronRibbon } from '@/components/ChevronRibbon';
import { Icon } from './Icon';
import { colors, fonts, layout, radii, shadows, spacing } from '@/theme/theme';

export interface SheetProps {
  visible?: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
  scroll?: boolean;
}

/**
 * Bottom sheet with a teal header, chevron strip, round close button
 * and a warm soapstone body.
 */
export function Sheet({ visible = true, onClose, title, subtitle, children, footer, scroll = true }: SheetProps) {
  const insets = useSafeAreaInsets();
  const bottomPad = Math.max(insets.bottom, 16);
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.root}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close sheet" />
        <View style={[styles.panel, shadows.raised]}>
          <View style={styles.header}>
            <View style={styles.handle} />
            <View style={styles.headerRow}>
              <View style={styles.slot} />
              <View style={styles.headerText}>
                {title ? <Text style={styles.title}>{title}</Text> : null}
                {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
              </View>
              <Pressable
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel="Close"
                hitSlop={8}
                style={styles.close}
              >
                <Icon name="close" size={20} color={colors.onZambezi} />
              </Pressable>
            </View>
            <ChevronRibbon style={styles.ribbon} height={10} opacity={0.34} />
          </View>
          {scroll ? (
            <ScrollView
              style={styles.body}
              contentContainerStyle={[styles.bodyContent, { paddingBottom: footer ? spacing.sm : bottomPad }]}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {children}
            </ScrollView>
          ) : (
            <View
              style={[
                styles.body,
                styles.bodyContent,
                { paddingBottom: footer ? spacing.sm : bottomPad },
              ]}
            >
              {children}
            </View>
          )}
          {footer ? <View style={[styles.footer, { paddingBottom: bottomPad }]}>{footer}</View> : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
    backgroundColor: colors.overlay,
  },
  panel: {
    width: '100%',
    maxWidth: layout.maxAppWidth,
    maxHeight: '91%',
    backgroundColor: colors.page,
    borderTopLeftRadius: radii.sheet,
    borderTopRightRadius: radii.sheet,
    borderTopWidth: 2,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  header: {
    backgroundColor: colors.zambezi,
    paddingTop: spacing.md,
    paddingBottom: spacing.lg + 4,
    paddingHorizontal: spacing.lg,
    position: 'relative',
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.zambeziSoft,
    opacity: 0.6,
    marginBottom: spacing.sm,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  slot: {
    width: 40,
  },
  headerText: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontFamily: fonts.display,
    color: colors.onZambezi,
    fontSize: 26,
    lineHeight: 30,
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
    marginTop: 3,
  },
  close: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.zambeziDeep,
    borderWidth: 1.5,
    borderColor: colors.inversePrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ribbon: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  body: {
    flexGrow: 0,
    backgroundColor: colors.page,
  },
  bodyContent: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
  },
  footer: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    backgroundColor: colors.page,
  },
});
