import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AppScreen } from '@/components/AppScreen';
import { Button, Card } from '@/components/ui';
import { colors, radii, spacing, type as typography } from '@/theme/theme';

/** S-03 Sign In / Save Your Games placeholder. Online accounts arrive in v1.1. */
export default function SignInScreen() {
  const router = useRouter();
  return (
    <AppScreen title="Save your games" subtitle="Online accounts and cloud saving">
      <Card>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>v1.1</Text>
        </View>
        <Text style={[typography.heading, styles.title]}>Accounts arrive in v1.1</Text>
        <Text style={[typography.bodySoft, styles.text]}>
          Sign-in and cloud saving for online games are not ready yet. You do not need an account to play Pass &amp; Play or
          vs Bot. Local games, settings and learned words stay on this device.
        </Text>
        <Text style={[typography.small, styles.text]}>
          When online friend games are added, you can sign in with Apple, Google or email to keep those games after a
          reinstall.
        </Text>
      </Card>

      <View style={styles.actions}>
        <Button label="Back to Home" variant="secondary" onPress={() => router.replace('/home')} />
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: colors.accentSoft,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 4,
    marginBottom: spacing.sm,
  },
  badgeText: {
    color: colors.accentDark,
    fontSize: 12,
    fontWeight: '900',
  },
  title: {
    marginBottom: spacing.sm,
  },
  text: {
    marginBottom: spacing.sm,
  },
  actions: {
    gap: spacing.sm,
  },
});
