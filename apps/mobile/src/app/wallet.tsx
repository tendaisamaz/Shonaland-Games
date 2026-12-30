import { StyleSheet, Text, View } from 'react-native';
import { AppScreen } from '@/components/AppScreen';
import { Button, Card } from '@/components/ui';
import { INITIAL_TOKENS } from '@/constants/lexicon';
import { colors, radii, spacing, type as typography } from '@/theme/theme';
import { useRouter } from 'expo-router';

const EARN_RULES = [
  { title: 'Welcome gift', detail: '3 tokens when you start' },
  { title: 'Daily game', detail: '1 token for playing a game each day' },
  { title: 'Learning', detail: 'Earn tokens as you add words to your vocabulary' },
];

/** S-28 Wallet shell. Real token ledger arrives in Phase 10. */
export default function WalletScreen() {
  const router = useRouter();
  return (
    <AppScreen title="Wallet" subtitle="Tokens for helpful boosts">
      <Card style={styles.balanceCard}>
        <Text style={styles.balanceStar}>✦</Text>
        <Text style={styles.balance}>{INITIAL_TOKENS}</Text>
        <Text style={[typography.bodySoft, styles.balanceLabel]}>tokens</Text>
      </Card>

      <Card>
        <Text style={[typography.label, styles.sectionLabel]}>Ways to earn</Text>
        {EARN_RULES.map((rule, index) => (
          <View key={rule.title} style={[styles.ruleRow, index === EARN_RULES.length - 1 && styles.lastRow]}>
            <View style={styles.ruleDot} />
            <View style={styles.ruleText}>
              <Text style={[typography.body, styles.ruleTitle]}>{rule.title}</Text>
              <Text style={typography.small}>{rule.detail}</Text>
            </View>
          </View>
        ))}
      </Card>

      <Card style={styles.buyCard}>
        <Text style={[typography.body, styles.buyTitle]}>Buy tokens</Text>
        <Text style={typography.small}>
          Token packs arrive in v1.1. For now, all tokens are earned by playing and learning.
        </Text>
        <Button
          label="Back to Home"
          variant="secondary"
          size="sm"
          onPress={() => router.replace('/home')}
          style={styles.button}
        />
      </Card>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  balanceCard: {
    alignItems: 'center',
    backgroundColor: colors.accentSoft,
    borderColor: 'rgba(29,106,75,0.14)',
    paddingVertical: spacing.xxl,
  },
  balanceStar: {
    fontSize: 30,
    color: colors.gold,
    marginBottom: spacing.xs,
  },
  balance: {
    fontSize: 42,
    lineHeight: 47,
    fontWeight: '900',
    color: colors.accent,
  },
  balanceLabel: {
    marginTop: 2,
  },
  sectionLabel: {
    marginBottom: spacing.sm,
  },
  ruleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  lastRow: {
    borderBottomWidth: 0,
  },
  ruleDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.gold,
    marginTop: 6,
    marginRight: spacing.md,
  },
  ruleText: {
    flex: 1,
  },
  ruleTitle: {
    fontWeight: '700',
  },
  buyCard: {
    backgroundColor: colors.surfaceAlt,
  },
  buyTitle: {
    fontWeight: '800',
    marginBottom: spacing.xs,
  },
  button: {
    marginTop: spacing.md,
  },
});
