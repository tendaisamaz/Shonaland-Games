import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AppScreen } from '@/components/AppScreen';
import { colors, radii, shadows, spacing, type as typography } from '@/theme/theme';

interface ModeCardProps {
  glyph: string;
  title: string;
  detail: string;
  onPress?: () => void;
  badge?: string;
}

function ModeCard({ glyph, title, detail, onPress, badge }: ModeCardProps) {
  const content = (
    <>
      <View style={styles.cardIcon}>
        <Text style={styles.cardGlyph}>{glyph}</Text>
      </View>
      <View style={styles.cardText}>
        <View style={styles.cardTitleRow}>
          <Text style={typography.heading}>{title}</Text>
          {badge ? <Text style={styles.badge}>{badge}</Text> : null}
        </View>
        <Text style={[typography.small, styles.cardDetail]}>{detail}</Text>
      </View>
      {onPress ? <Text style={styles.chevron}>›</Text> : null}
    </>
  );

  if (!onPress) {
    return <View style={[styles.card, styles.disabledCard]}>{content}</View>;
  }
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${detail}`}
      style={({ pressed }) => [styles.card, shadows.card, pressed && styles.pressed]}
    >
      {content}
    </Pressable>
  );
}

/** S-05 Play Mode Select: local modes work now; online modes wait for v1.1. */
export default function PlayScreen() {
  const router = useRouter();
  return (
    <AppScreen title="Choose a game" subtitle="Pick how you want to play today.">
      <ModeCard
        glyph="♟"
        title="Pass & Play"
        detail="2–4 players, one device. The full local game loop arrives in Phase 6."
        badge="Local"
        onPress={() => router.push('/setup')}
      />
      <ModeCard
        glyph="✦"
        title="vs Bot"
        detail="Practice against a friendly computer rival. Bot play arrives in Phase 9."
        badge="Local"
        onPress={() => router.push('/setup?mode=bot')}
      />
      <View style={styles.footerNote}>
        <Text style={[typography.caption, styles.footerNoteText]}>
          Friend Game, Join with Code and Active Games are online modes. They arrive in a later version.
        </Text>
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    minHeight: 92,
  },
  disabledCard: {
    opacity: 0.55,
  },
  pressed: {
    transform: [{ scale: 0.985 }],
    opacity: 0.9,
  },
  cardIcon: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  cardGlyph: {
    fontSize: 24,
    color: colors.accent,
    fontWeight: '900',
  },
  cardText: {
    flex: 1,
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 3,
  },
  badge: {
    marginLeft: spacing.sm,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
    color: colors.accent,
    backgroundColor: colors.accentSoft,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: radii.pill,
    overflow: 'hidden',
  },
  cardDetail: {
    lineHeight: 19,
  },
  chevron: {
    fontSize: 28,
    color: colors.muted,
    marginLeft: spacing.sm,
  },
  footerNote: {
    paddingHorizontal: spacing.sm,
  },
  footerNoteText: {
    color: 'rgba(255,255,255,0.86)',
    fontWeight: '600',
  },
});
