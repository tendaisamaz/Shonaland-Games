import { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { AppScreen } from '@/components/AppScreen';
import { Button, Card, Toast } from '@/components/ui';
import {
  loadSuggestions,
  saveSuggestion,
  uploadPendingSuggestions,
  type WordSuggestion,
} from '@/lib/suggestions';
import { colors, fonts, radii, spacing, type as typography } from '@/theme/theme';

function initialWord(raw: string | undefined): string {
  if (!raw) return '';
  try {
    return decodeURIComponent(String(raw));
  } catch {
    return String(raw);
  }
}

/** S-24 Suggest a Word: save locally; curator upload endpoint is not connected yet. */
export default function SuggestScreen() {
  const params = useLocalSearchParams<{ word?: string }>();
  const [word, setWord] = useState(initialWord(params.word));
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [pending, setPending] = useState(0);
  const [recent, setRecent] = useState<WordSuggestion[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  const refresh = async () => {
    const [entries, upload] = await Promise.all([loadSuggestions(), uploadPendingSuggestions()]);
    setPending(upload.pending);
    setRecent(entries.slice(0, 3));
    return upload;
  };

  useEffect(() => {
    void refresh().catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 5500);
    return () => clearTimeout(timer);
  }, [toast]);

  const handleSend = async () => {
    if (!word.trim() || saving) return;
    setSaving(true);
    try {
      await saveSuggestion(word, note);
      const upload = await refresh();
      setToast(
        `Saved locally. ${upload.pending} suggestion${upload.pending === 1 ? '' : 's'} wait for a curator. Upload is not connected yet.`,
      );
      setNote('');
    } catch {
      setToast('Could not save the suggestion on this device. Try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppScreen title="Suggest a Word" subtitle="Help the word list grow">
      <Card style={styles.formCard} elevated={false}>
        <View style={styles.field}>
          <Text style={styles.label}>Word</Text>
          <TextInput
            value={word}
            onChangeText={setWord}
            placeholder="e.g. chikoro"
            placeholderTextColor={colors.inkSoft}
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.input}
            accessibilityLabel="Word to suggest"
          />
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>Meaning note (optional)</Text>
          <TextInput
            value={note}
            onChangeText={setNote}
            placeholder="What does it mean?"
            placeholderTextColor={colors.inkSoft}
            multiline
            textAlignVertical="top"
            style={[styles.input, styles.noteInput]}
            accessibilityLabel="Meaning note"
          />
        </View>

        <Button
          label={saving ? 'Saving…' : 'Send suggestion'}
          size="lg"
          onPress={() => void handleSend()}
          disabled={word.trim().length === 0 || saving}
        />
        <Text style={styles.hint}>
          A suggestion never joins the live word list by itself. A curator reviews every word.
        </Text>
      </Card>

      <Card style={styles.pendingCard} elevated={false}>
        <Text style={styles.sectionHeading}>Saved on this device</Text>
        <Text style={typography.bodyMd}>
          {pending === 0
            ? 'No suggestions saved yet.'
            : `${pending} suggestion${pending === 1 ? '' : 's'} waiting to upload. The curator endpoint is not connected in this build, so nothing has been sent yet.`}
        </Text>
        {recent.length > 0 ? (
          <View style={styles.recentList}>
            {recent.map((entry) => (
              <View key={entry.id} style={styles.recentRow}>
                <Text style={styles.recentWord}>{entry.word}</Text>
                <Text style={[typography.caption, styles.recentStatus]} numberOfLines={1}>
                  {entry.note ? `${entry.note} · ` : ''}pending upload
                </Text>
              </View>
            ))}
          </View>
        ) : null}
      </Card>

      {toast ? <Toast kind="success" message={toast} onDismiss={() => setToast(null)} /> : null}
      <View style={styles.spacer} />
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  formCard: {
    gap: spacing.md,
  },
  field: {
    gap: spacing.xs,
  },
  label: {
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 15,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    color: colors.inkSoft,
  },
  input: {
    minHeight: 48,
    borderRadius: radii.card - 4,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surfaceLow,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 22,
    color: colors.ink,
  },
  noteInput: {
    minHeight: 96,
  },
  hint: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 19,
    color: colors.inkSoft,
  },
  pendingCard: {
    backgroundColor: colors.surfaceLow,
    gap: spacing.xs,
  },
  sectionHeading: {
    fontFamily: fonts.display,
    fontSize: 20,
    lineHeight: 24,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: colors.zambezi,
  },
  recentList: {
    marginTop: spacing.sm,
    gap: spacing.xs,
  },
  recentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingVertical: 6,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  recentWord: {
    color: colors.ink,
    fontFamily: fonts.display,
    fontSize: 17,
    lineHeight: 21,
  },
  recentStatus: {
    flex: 1,
    textAlign: 'right',
  },
  spacer: {
    height: spacing.xl,
  },
});
