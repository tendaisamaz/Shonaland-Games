import { StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { AppScreen } from '@/components/AppScreen';
import { Button, Card } from '@/components/ui';
import { colors, spacing, type as typography } from '@/theme/theme';

/** S-23 Word Detail shell. Definition, POS and practice toggles arrive in Phase 8. */
export default function WordDetailScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ word?: string }>();
  const raw = params.word ?? 'chikoro';
  const word = decodeURIComponent(String(raw));

  return (
    <AppScreen title="Word detail">
      <Card style={styles.wordCard}>
        <Text style={styles.word}>{word}</Text>
        <Text style={[typography.label, styles.label]}>English meaning</Text>
        <Text style={typography.bodySoft}>
          Definition, part of speech and an example sentence appear here once the learning loop is built in Phase 8.
        </Text>
      </Card>

      <Card>
        <Text style={[typography.label, styles.label]}>Tokens</Text>
        <Text style={typography.bodySoft}>Token breakdown and audio (when available) arrive in Phase 8.</Text>
      </Card>

      <Button label="Suggest an edit" variant="secondary" onPress={() => router.push(`/suggest?word=${encodeURIComponent(word)}`)} />
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  wordCard: {
    paddingVertical: spacing.xl,
  },
  word: {
    fontSize: 34,
    lineHeight: 40,
    fontWeight: '900',
    color: colors.ink,
    marginBottom: spacing.lg,
  },
  label: {
    marginBottom: spacing.xs,
  },
});
