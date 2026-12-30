import { useCallback, useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { AppScreen } from '@/components/AppScreen';
import { Button, Card, Tile } from '@/components/ui';
import { normaliseWord } from '../../../../../packages/core/src/alphabet.ts';
import { TILESET } from '@/engine/lexicon';
import { getGloss, tokeniseWord } from '@/lib/lexicon-bridge';
import {
  addVocabularyWord,
  getVocabularyEntry,
  updateVocabularyEntry,
  type VocabularyEntry,
} from '@/lib/vocabulary';
import { colors, radii, spacing, type as typography } from '@/theme/theme';

function safeWord(raw: string | undefined): string {
  if (!raw) return '';
  try {
    return normaliseWord(decodeURIComponent(String(raw)));
  } catch {
    return normaliseWord(String(raw));
  }
}

function formatDate(timestamp: number): string {
  try {
    return new Date(timestamp).toLocaleDateString();
  } catch {
    return '';
  }
}

/** S-23 Word Detail: tokens, meaning, mastered and favourite toggles. */
export default function WordDetailScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ word?: string }>();
  const word = safeWord(params.word);
  const [entry, setEntry] = useState<VocabularyEntry | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);

  const gloss = getGloss(word);
  const tokens = entry?.tokens ?? tokeniseWord(word) ?? [];
  const definition = entry?.definitionEnglish ?? gloss?.definitionEnglish;
  const partOfSpeech = entry?.partOfSpeech ?? gloss?.partOfSpeech;
  const exampleSentence = entry?.exampleSentence ?? gloss?.exampleSentence;
  const audioRef = entry?.audioRef ?? gloss?.audioRef;

  useFocusEffect(
    useCallback(() => {
      let active = true;
      if (!word) {
        setEntry(null);
        setLoaded(true);
        return () => {
          active = false;
        };
      }
      getVocabularyEntry(word)
        .then((found) => {
          if (!active) return;
          setEntry(found);
          setLoaded(true);
        })
        .catch(() => {
          if (active) setLoaded(true);
        });
      return () => {
        active = false;
      };
    }, [word]),
  );

  const toggle = async (field: 'mastered' | 'favourite', value: boolean) => {
    if (!word || saving) return;
    setSaving(true);
    try {
      if (!entry) {
        await addVocabularyWord(word);
      }
      const updated = await updateVocabularyEntry(word, { [field]: value });
      if (updated) setEntry(updated);
    } finally {
      setSaving(false);
    }
  };

  const addToVocabulary = async () => {
    if (!word || saving) return;
    setSaving(true);
    try {
      const updated = await addVocabularyWord(word);
      if (updated) setEntry(updated);
    } finally {
      setSaving(false);
    }
  };

  if (!word) {
    return (
      <AppScreen title="Word detail">
        <Card>
          <Text style={typography.small}>No word was chosen.</Text>
        </Card>
        <Button label="Back to Learn" variant="secondary" onPress={() => router.replace('/learn')} />
      </AppScreen>
    );
  }

  return (
    <AppScreen title="Word detail" subtitle="From your vocabulary">
      <Card style={styles.wordCard}>
        <Text style={styles.word} accessibilityRole="header">
          {word}
        </Text>
        {tokens.length > 0 ? (
          <View style={styles.tokenRow} accessibilityLabel={`Tokens: ${tokens.join(', ')}`}>
            {tokens.map((unit, index) => (
              <Tile
                key={`${unit}-${index}`}
                unit={unit}
                points={TILESET.points[unit] ?? 0}
                size={40}
                accessibilityLabel={`${unit} tile, ${TILESET.points[unit] ?? 0} points`}
              />
            ))}
          </View>
        ) : null}

        <Text style={[typography.label, styles.label]}>English meaning</Text>
        {definition ? (
          <Text style={typography.bodySoft}>{definition}</Text>
        ) : (
          <Text style={[typography.bodySoft, styles.missing]}>
            No English meaning in this draft word list yet.
          </Text>
        )}

        {partOfSpeech ? (
          <>
            <Text style={[typography.label, styles.label]}>Part of speech</Text>
            <Text style={typography.bodySoft}>{partOfSpeech}</Text>
          </>
        ) : null}

        {exampleSentence ? (
          <>
            <Text style={[typography.label, styles.label]}>Example</Text>
            <Text style={typography.bodySoft}>{exampleSentence}</Text>
          </>
        ) : null}

        {audioRef ? (
          <>
            <Text style={[typography.label, styles.label]}>Audio</Text>
            <Text style={typography.small}>
              Audio reference: {audioRef}. Audio clips are not bundled in this build yet.
            </Text>
          </>
        ) : null}
      </Card>

      {loaded && entry ? (
        <Card>
          <Text style={[typography.label, styles.label]}>Your progress</Text>
          <View style={styles.toggleRow}>
            <View style={styles.toggleText}>
              <Text style={styles.toggleTitle}>Mastered</Text>
              <Text style={typography.caption}>I can use this word with confidence</Text>
            </View>
            <Switch
              value={entry.mastered}
              onValueChange={(value) => void toggle('mastered', value)}
              disabled={saving}
              trackColor={{ false: '#A9C4B8', true: colors.accent }}
              thumbColor={colors.surface}
              accessibilityLabel="Mastered"
            />
          </View>
          <View style={[styles.toggleRow, styles.lastToggle]}>
            <View style={styles.toggleText}>
              <Text style={styles.toggleTitle}>Favourite</Text>
              <Text style={typography.caption}>Keep this word near the top of your list</Text>
            </View>
            <Switch
              value={entry.favourite}
              onValueChange={(value) => void toggle('favourite', value)}
              disabled={saving}
              trackColor={{ false: '#A9C4B8', true: colors.accent }}
              thumbColor={colors.surface}
              accessibilityLabel="Favourite"
            />
          </View>
          <Text style={typography.caption}>
            {entry.playCount > 0
              ? `Played ${entry.playCount} time${entry.playCount === 1 ? '' : 's'} · Last played ${formatDate(entry.lastPlayedAt)}`
              : `Added by hand · Saved ${formatDate(entry.firstPlayedAt)}`}
          </Text>
        </Card>
      ) : loaded ? (
        <Card style={styles.notSavedCard}>
          <Text style={[typography.body, styles.notSavedTitle]}>This word is not in your vocabulary yet.</Text>
          <Text style={[typography.small, styles.notSavedText]}>
            Add it to keep track of it, mark it as mastered, or make it a favourite.
          </Text>
          <Button label="Add to vocabulary" onPress={() => void addToVocabulary()} disabled={saving} />
        </Card>
      ) : null}

      <Card style={styles.reviewCard}>
        <Text style={[typography.label, styles.label]}>Help improve the word list</Text>
        <Text style={[typography.small, styles.reviewText]}>
          Missing meaning or a better example? Send a note to the curator review list.
        </Text>
        <Button
          label="Suggest an edit"
          variant="secondary"
          onPress={() => router.push(`/suggest?word=${encodeURIComponent(word)}`)}
        />
      </Card>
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
    marginBottom: spacing.md,
  },
  tokenRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: spacing.md,
  },
  label: {
    marginTop: spacing.md,
    marginBottom: spacing.xs,
  },
  missing: {
    fontStyle: 'italic',
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    minHeight: 54,
  },
  lastToggle: {
    marginBottom: spacing.sm,
  },
  toggleText: {
    flex: 1,
    paddingRight: spacing.sm,
  },
  toggleTitle: {
    color: colors.ink,
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '800',
  },
  notSavedCard: {
    backgroundColor: colors.accentSoft,
    borderColor: 'rgba(29,106,75,0.16)',
    gap: spacing.xs,
  },
  notSavedTitle: {
    fontWeight: '800',
  },
  notSavedText: {
    marginBottom: spacing.sm,
  },
  reviewCard: {
    backgroundColor: colors.surfaceAlt,
    gap: spacing.xs,
  },
  reviewText: {
    marginBottom: spacing.sm,
  },
});
