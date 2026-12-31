import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AppScreen } from '@/components/AppScreen';
import { Button, Card, Icon } from '@/components/ui';
import { colors, fonts, spacing } from '@/theme/theme';

/** S-06 Active Games placeholder. Online play is planned for v1.1. */
export default function ActiveGamesScreen() {
  const router = useRouter();
  return (
    <AppScreen title="Active Games" subtitle="Online games">
      <Card style={styles.card}>
        <View style={styles.iconWrap}>
          <Icon name="public" size={26} color={colors.zambeziDeep} />
        </View>
        <Text style={styles.title}>No online games yet.</Text>
        <Text style={styles.text}>
          Online friend games and active game lists arrive in v1.1. Local Pass &amp; Play works without an account.
        </Text>
        <Button label="Back to Home" onPress={() => router.replace('/home')} style={styles.button} />
      </Card>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  card: {
    alignItems: 'center',
    borderRadius: 28,
    paddingVertical: spacing.xxl,
    paddingHorizontal: spacing.lg,
  },
  iconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.zambeziSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  title: {
    fontFamily: fonts.display,
    color: colors.ink,
    fontSize: 24,
    lineHeight: 28,
    textAlign: 'center',
    marginBottom: spacing.sm,
  },
  text: {
    fontFamily: fonts.body,
    color: colors.inkSoft,
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    marginBottom: spacing.lg,
    maxWidth: 300,
  },
  button: {
    width: '100%',
    maxWidth: 280,
  },
});
