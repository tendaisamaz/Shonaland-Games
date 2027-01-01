import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AppScreen } from '@/components/AppScreen';
import { Button, Card, Icon } from '@/components/ui';
import { useWallet, WALLET_CAP } from '@/lib/wallet';
import { colors, fonts, radii, spacing, type as typography } from '@/theme/theme';

const EARN_RULES = [
  { title: 'Welcome gift', detail: '3 tokens when you start' },
  { title: 'Daily game', detail: '1 token for the first finished game each day' },
  { title: 'Learning', detail: '1 token per 10 words you add to your vocabulary, up to 3 a day' },
];

/** S-28 Wallet: local token balance and ways to earn tokens. */
export default function WalletScreen() {
  const router = useRouter();
  const wallet = useWallet();
  const tokens = wallet?.tokens ?? 0;
  return (
    <AppScreen title="Wallet" subtitle="Tokens for helpful boosts">
      <View style={styles.balanceCard}>
        <View style={styles.balanceIcon}>
          <Icon name="star" size={24} color={colors.marigoldDeep} filled />
        </View>
        <Text style={styles.balance}>{wallet ? tokens : '…'}</Text>
        <Text style={styles.balanceLabel}>tokens</Text>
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

      <View style={styles.buyCard}>
        <Text style={styles.buyTitle}>How boosts work</Text>
        <Text style={typography.bodyMd}>
          Your first try of each boost is free. After that, every boost costs 1 token. You hold up to {WALLET_CAP}{' '}
          tokens. Buying tokens with money is not ready yet. For now, all tokens are earned by playing and learning.
        </Text>
        <Button
          label="See the boosts"
          onPress={() => router.push('/boosts')}
          style={styles.button}
        />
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
    backgroundColor: colors.marigoldSoft,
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
