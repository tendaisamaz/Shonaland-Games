import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AppScreen } from '@/components/AppScreen';
import { Button, Card } from '@/components/ui';
import { colors, spacing, type as typography } from '@/theme/theme';

/** S-06 Active Games placeholder. Online play is planned for v1.1. */
export default function ActiveGamesScreen() {
  const router = useRouter();
  return (
    <AppScreen title="Active Games" subtitle="Online games">
      <Card style={styles.card}>
        <View style={styles.iconWrap}>
          <Text style={styles.icon}>◎</Text>
        </View>
        <Text style={[typography.heading, styles.title]}>No online games yet.</Text>
        <Text style={[typography.small, styles.text]}>
          Online friend games and active game lists arrive in v1.1. Local Pass & Play works without an account.
        </Text>
        <Button label="Back to Home" variant="secondary" size="sm" fullWidth={false} onPress={() => router.replace('/home')} />
      </Card>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  card: {
    alignItems: 'center',
    paddingVertical: spacing.xxl,
  },
  iconWrap: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  icon: {
    fontSize: 28,
    color: colors.accent,
    fontWeight: '900',
  },
  title: {
    marginBottom: spacing.sm,
    textAlign: 'center',
  },
  text: {
    textAlign: 'center',
    marginBottom: spacing.lg,
    maxWidth: 300,
  },
});
