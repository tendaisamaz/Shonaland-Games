import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AppScreen } from '@/components/AppScreen';
import { OfflineBanner } from '@/components/OfflineBanner';
import { Button, Card } from '@/components/ui';
import { spacing, type as typography } from '@/theme/theme';

/** S-32 Offline Banner state. */
export default function OfflineScreen() {
  const router = useRouter();
  return (
    <AppScreen title="Offline" subtitle="S-32 banner state" scroll={false} contentStyle={styles.content}>
      <OfflineBanner />
      <View style={styles.body}>
        <Card>
          <Text style={[typography.body, styles.title]}>Local play still works.</Text>
          <Text style={typography.small}>
            Online games, word-list updates and video ads need a connection. Your saved game and the bundled word list
            stay on the device.
          </Text>
        </Card>
        <Button label="Back" variant="secondary" onPress={() => router.back()} />
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: 0,
  },
  body: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.lg,
    gap: spacing.lg,
  },
  title: {
    fontWeight: '800',
    marginBottom: spacing.xs,
  },
});
