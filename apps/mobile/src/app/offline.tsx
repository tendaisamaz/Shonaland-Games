import { StyleSheet, Text } from 'react-native';
import { useRouter } from 'expo-router';
import { AppScreen } from '@/components/AppScreen';
import { OfflineBanner } from '@/components/OfflineBanner';
import { Button, Card } from '@/components/ui';
import { colors, fonts, spacing, type as typography } from '@/theme/theme';

/** S-32 Offline Banner state. */
export default function OfflineScreen() {
  const router = useRouter();
  return (
    <AppScreen title="Offline" subtitle="S-32 banner state">
      <OfflineBanner />
      <Card>
        <Text style={styles.title}>Local play still works.</Text>
        <Text style={typography.bodyMd}>
          Online games, word-list updates and video ads need a connection. Your saved game and the bundled word list
          stay on the device.
        </Text>
      </Card>
      <Button label="Back" variant="secondary" onPress={() => router.back()} />
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  title: {
    fontFamily: fonts.display,
    color: colors.ink,
    fontSize: 24,
    lineHeight: 28,
    marginBottom: spacing.sm,
  },
});
