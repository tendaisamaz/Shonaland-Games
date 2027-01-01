import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Icon, Sheet } from '@/components/ui';
import { OverlayBackground } from '@/components/OverlayBackground';
import { ECONOMY, boostCost } from '../../../../packages/engine/src/economy.ts';
import { totalNgoda, useWallet } from '@/lib/wallet';
import { colors, fonts, radii, shadows, spacing, type as typography } from '@/theme/theme';

function BoostRow({
  icon,
  iconBackground,
  label,
  detail,
  pill,
  pillBackground,
  pillColor,
  onPress,
  last = false,
}: {
  icon: ReactNode;
  iconBackground: string;
  label: string;
  detail: string;
  pill: string;
  pillBackground: string;
  pillColor: string;
  onPress: () => void;
  last?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}. ${detail}. ${pill}`}
      style={({ pressed }) => [styles.option, shadows.card, last && styles.last, pressed && styles.pressed]}
    >
      <View style={[styles.iconCircle, { backgroundColor: iconBackground }]}>
        <View style={styles.iconGlyph}>{icon}</View>
      </View>
      <View style={styles.optionText}>
        <Text style={styles.optionTitle}>{label}</Text>
        <Text style={styles.optionDetail}>{detail}</Text>
      </View>
      <View style={[styles.pill, { backgroundColor: pillBackground }]}>
        <Text style={[styles.pillText, { color: pillColor }]}>{pill}</Text>
      </View>
    </Pressable>
  );
}

/** S-17 Boosts: the four boosts and the local token balance. Use boosts in a practice game. */
export default function BoostsScreen() {
  const router = useRouter();
  const wallet = useWallet();
  const balance = wallet ? totalNgoda(wallet) : 0;
  return (
    <OverlayBackground>
      <Sheet
        onClose={() => router.back()}
        title="Boosts"
        subtitle="Hints and extras, equal for every player"
        footer={
          <Text style={styles.note}>
            Tap the boost buttons above the board on your turn. Boosts are on by default; the game host can
            turn them off. Your first try of Hint, Quick Word, Word Spy and Swap a Tile is free. After that,
            each use costs Ngoda.
          </Text>
        }
      >
        <View style={styles.balanceRow}>
          <View style={styles.balancePill}>
            <Icon name="diamond" size={18} color={colors.zambeziDeep} filled />
            <Text style={styles.balanceText}>{wallet ? balance : '…'} {ECONOMY.currencyName}</Text>
          </View>
          <Text style={styles.freeHint}>Earned Ngoda cap: {ECONOMY.earnedCap}</Text>
        </View>
        <BoostRow
          icon={<Text style={styles.hintGlyph}>?</Text>}
          iconBackground={colors.zambeziSoft}
          label="Hint"
          detail={`Reveal a word and its gloss. Show where costs ${boostCost('SHOW_WHERE')} Ngoda`}
          pill={`${boostCost('HINT')} Ngoda`}
          pillBackground={colors.zambeziSoft}
          pillColor={colors.zambeziDeep}
          onPress={() => router.push('/wallet')}
        />
        <BoostRow
          icon={<Icon name="star" size={22} color={colors.marigoldDeep} filled />}
          iconBackground={colors.marigoldSoft}
          label="Quick Word"
          detail="Highlight a word you can play. You decide"
          pill={`${boostCost('QUICK_WORD')} Ngoda`}
          pillBackground={colors.zambeziSoft}
          pillColor={colors.zambeziDeep}
          onPress={() => router.push('/wallet')}
        />
        <BoostRow
          icon={<Icon name="visibility" size={22} color={colors.matobo} />}
          iconBackground={colors.matoboSoft}
          label="Word Spy"
          detail="Peek at up to 3 opponent tiles"
          pill={`${boostCost('WORD_SPY')} Ngoda`}
          pillBackground={colors.zambeziSoft}
          pillColor={colors.zambeziDeep}
          onPress={() => router.push('/wallet')}
        />
        <BoostRow
          icon={<Icon name="swap_horiz" size={22} color={colors.terracottaDeep} />}
          iconBackground={colors.terracottaSoft}
          label="Swap a Tile"
          detail="Exchange one rack tile without ending the turn"
          pill={`${boostCost('SWAP_TILE')} Ngoda`}
          pillBackground={colors.zambeziSoft}
          pillColor={colors.zambeziDeep}
          onPress={() => router.push('/wallet')}
          last
        />
      </Sheet>
    </OverlayBackground>
  );
}

const styles = StyleSheet.create({
  balanceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  balancePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.marigoldSoft,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: colors.tileBorder,
  },
  balanceText: {
    fontFamily: fonts.body,
    color: colors.onMarigold,
    fontSize: 12,
    lineHeight: 16,
  },
  freeHint: {
    fontFamily: fonts.body,
    color: colors.zambezi,
    fontSize: 12,
    lineHeight: 16,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 2,
    borderColor: colors.border,
    borderBottomWidth: 4,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  last: {
    marginBottom: 0,
  },
  pressed: {
    transform: [{ translateY: 2 }],
    borderBottomWidth: 2,
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  iconGlyph: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  hintGlyph: {
    fontFamily: fonts.display,
    color: colors.zambeziDeep,
    fontSize: 22,
    lineHeight: 24,
  },
  optionText: {
    flex: 1,
    minWidth: 0,
    paddingRight: spacing.sm,
  },
  optionTitle: {
    fontFamily: fonts.body,
    color: colors.ink,
    fontSize: 16,
    lineHeight: 22,
  },
  optionDetail: {
    fontFamily: fonts.body,
    color: colors.inkSoft,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 2,
  },
  pill: {
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  pillText: {
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 16,
  },
  note: {
    ...typography.bodyMd,
    color: colors.inkSoft,
    textAlign: 'center',
    paddingTop: spacing.xs,
  },
});
