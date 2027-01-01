import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AppScreen } from '@/components/AppScreen';
import { Button, Card, Icon } from '@/components/ui';
import { ECONOMY, boostCost } from '../../../../packages/engine/src/economy.ts';
import { markNgodaIntroSeenOnce, totalNgoda, useWallet } from '@/lib/wallet';
import { colors, fonts, radii, spacing, type as typography } from '@/theme/theme';

const EARN_RULES = [
  { title: 'Welcome gift', detail: `${ECONOMY.welcomeGift} Ngoda when you start` },
  { title: 'Daily game', detail: `${ECONOMY.dailyGameReward} Ngoda for the first finished game each day` },
  {
    title: 'New words',
    detail: `${ECONOMY.learningMaxPerDay} Ngoda for ${ECONOMY.learningWordsPerReward} new words you add, once a day`,
  },
  {
    title: 'Watch a video',
    detail: `${ECONOMY.ads.rewardPerVideo} Ngoda per video, up to ${ECONOMY.ads.maxPerDay} a day. Coming soon`,
  },
];

const BOOST_PRICES = [
  { label: 'Hint', detail: `${boostCost('HINT')} Ngoda` },
  { label: 'Show where', detail: `${boostCost('SHOW_WHERE')} Ngoda` },
  { label: 'Word Spy', detail: `${boostCost('WORD_SPY')} Ngoda` },
  { label: 'Swap a Tile', detail: `${boostCost('SWAP_TILE')} Ngoda` },
  { label: 'Quick Word', detail: `${boostCost('QUICK_WORD')} Ngoda` },
];

/** S-28 Wallet: local Ngoda balance and ways to earn Ngoda. */
export default function WalletScreen() {
  const router = useRouter();
  const wallet = useWallet();
  const balance = wallet ? totalNgoda(wallet) : 0;
  const firstTime = wallet !== null && !wallet.ngodaIntroSeen;

  useEffect(() => {
    if (firstTime) void markNgodaIntroSeenOnce().catch(() => undefined);
  }, [firstTime]);

  return (
    <AppScreen title="Wallet" subtitle="Ngoda: diamonds for helpful boosts">
      <View style={styles.balanceCard}>
        <View style={styles.balanceIcon}>
          <Icon name="diamond" size={26} color={colors.zambeziDeep} filled />
        </View>
        <Text style={styles.balance}>{wallet ? balance : '…'}</Text>
        <Text style={styles.balanceLabel}>{firstTime ? ECONOMY.currencyLabel : ECONOMY.currencyName}</Text>
      </View>

      <Card>
        <Text style={styles.sectionLabel}>Ways to earn</Text>
        {EARN_RULES.map((rule, index) => (
          <View key={rule.title} style={styles.ruleRow}>
            <View style={styles.ruleDot} />
            <View style={[styles.ruleText, index < EARN_RULES.length - 1 && styles.ruleDivider]}>
              <Text style={styles.ruleTitle}>{rule.title}</Text>
              <Text style={typography.bodyMd}>{rule.detail}</Text>
            </View>
          </View>
        ))}
      </Card>

      <Card>
        <Text style={styles.sectionLabel}>Boost prices</Text>
        {BOOST_PRICES.map((item, index) => (
          <View key={item.label} style={styles.priceRow}>
            <Text style={[typography.bodyMd, index < BOOST_PRICES.length - 1 && styles.priceDivider]}>
              {item.label}
            </Text>
            <Text style={[typography.bodyMd, index < BOOST_PRICES.length - 1 && styles.priceDivider]}>
              {item.detail}
            </Text>
          </View>
        ))}
        <Text style={[typography.caption, styles.note]}>
          Your first try of Hint, Quick Word, Word Spy and Swap a Tile is free. Show where has no free try.
        </Text>
      </Card>

      <View style={styles.buyCard}>
        <Text style={styles.buyTitle}>How Ngoda work</Text>
        <Text style={typography.bodyMd}>
          Ngoda are diamonds. You earn up to {ECONOMY.earnedCap} earned Ngoda. Bought Ngoda is kept separate and has
          no cap. Buying Ngoda with money is not ready yet. For now, all Ngoda are earned by playing, learning and
          soon by watching videos.
        </Text>
        <Button label="See the boosts" onPress={() => router.push('/boosts')} style={styles.button} />
        <Button
          label="Back to Home"
          variant="secondary"
          onPress={() => router.replace('/home')}
          style={styles.secondaryButton}
        />
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  balanceCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: 28,
    borderWidth: 2,
    borderColor: colors.border,
    paddingVertical: spacing.xxl,
    paddingHorizontal: spacing.lg,
  },
  balanceIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.zambeziSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  balance: {
    fontFamily: fonts.display,
    fontSize: 42,
    lineHeight: 46,
    color: colors.zambezi,
  },
  balanceLabel: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 22,
    color: colors.inkSoft,
  },
  sectionLabel: {
    fontFamily: fonts.display,
    fontSize: 20,
    lineHeight: 24,
    color: colors.zambezi,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    marginBottom: spacing.sm,
  },
  ruleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  ruleDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.marigold,
    marginTop: 6,
  },
  ruleText: {
    flex: 1,
    paddingBottom: spacing.md,
    marginBottom: spacing.md,
  },
  ruleDivider: {
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  ruleTitle: {
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 22,
    color: colors.ink,
    marginBottom: 2,
  },
  priceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  priceDivider: {
    paddingBottom: spacing.xs,
    marginBottom: spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  note: {
    marginTop: spacing.sm,
    color: colors.inkSoft,
  },
  buyCard: {
    backgroundColor: colors.surfaceLow,
    borderRadius: radii.card,
    borderWidth: 2,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  buyTitle: {
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 22,
    color: colors.ink,
  },
  button: {
    marginTop: spacing.md,
  },
  secondaryButton: {
    marginTop: spacing.sm,
  },
});
