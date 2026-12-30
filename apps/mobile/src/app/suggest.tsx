import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { AppScreen } from '@/components/AppScreen';
import { Button, Card, Toast } from '@/components/ui';
import { colors, radii, spacing, type as typography } from '@/theme/theme';

/** S-24 Suggest a Word shell. Local save/upload arrives in Phase 8. */
export default function SuggestScreen() {
  const params = useLocalSearchParams<{ word?: string }>();
  const initial = params.word ? decodeURIComponent(String(params.word)) : '';
  const [word, setWord] = useState(initial);
  const [note, setNote] = useState('');
  const [saved, setSaved] = useState(false);

  return (
    <AppScreen title="Suggest a Word" subtitle="Help the word list grow">
      <Card>
        <Text style={[typography.label, styles.label]}>Word</Text>
        <TextInput
          value={word}
          onChangeText={(value) => {
            setWord(value);
            setSaved(false);
          }}
          placeholder="e.g. chikoro"
          placeholderTextColor={colors.muted}
          autoCapitalize="none"
          autoCorrect={false}
          style={styles.input}
          accessibilityLabel="Word to suggest"
        />

        <Text style={[typography.label, styles.label]}>Meaning note (optional)</Text>
        <TextInput
          value={note}
          onChangeText={setNote}
          placeholder="What does it mean?"
          placeholderTextColor={colors.muted}
          multiline
          textAlignVertical="top"
          style={[styles.input, styles.noteInput]}
          accessibilityLabel="Meaning note"
        />

        <Button
          label="Send suggestion"
          onPress={() => setSaved(true)}
          disabled={word.trim().length === 0}
          style={styles.send}
        />
        <Text style={[typography.caption, styles.hint]}>
          A suggestion never joins the live word list by itself. A curator reviews every word.
        </Text>
      </Card>

      {saved ? (
        <Toast
          message="Saved locally. Upload to curators comes in Phase 8."
          onDismiss={() => setSaved(false)}
        />
      ) : null}

      <View style={styles.spacer} />
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  label: {
    marginBottom: spacing.xs,
    marginTop: spacing.sm,
  },
  input: {
    minHeight: 48,
    borderRadius: radii.button,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontSize: 16,
    color: colors.ink,
  },
  noteInput: {
    minHeight: 96,
  },
  send: {
    marginTop: spacing.lg,
  },
  hint: {
    marginTop: spacing.sm,
  },
  spacer: {
    height: spacing.xl,
  },
});
