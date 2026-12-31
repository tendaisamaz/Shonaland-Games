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
import { colors, fonts, spacing, type as typography } from '@/theme/theme';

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
      <Card style={styles.wordCard} elevated={false}>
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
                size={46}
                accessibilityLabel={`${unit} tile, ${TILESET.points[unit] ?? 0} points`}
              />
            ))}
          </View>
        ) : null}

        <View style={styles.field}>
          <Text style={styles.label}>English meaning</Text>
          {definition ? (
            <Text style={styles.value}>{definition}</Text>
          ) : (
            <Text style={[styles.value, styles.missing]}>No English meaning in this draft word list yet.</Text>
          )}
        </View>

        {partOfSpeech ? (
          <View style={styles.field}>
            <Text style={styles.label}>Part of speech</Text>
            <Text style={styles.value}>{partOfSpeech}</Text>
          </View>
        ) : null}

        {exampleSentence ? (
          <View style={styles.field}>
            <Text style={styles.label}>Example</Text>
            <Text style={styles.value}>{exampleSentence}</Text>
          </View>
        ) : null}

        {audioRef ? (
          <View style={styles.field}>
            <Text style={styles.label}>Audio</Text>
            <Text style={typography.small}>
              Audio reference: {audioRef}. Audio clips are not bundled in this build yet.
            </Text>
          </View>
        ) : null}
      </Card>

      {loaded && entry ? (
        <Card style={styles.softCard} elevated={false}>
          <Text style={styles.sectionHeading}>Your progress</Text>
          <View style={styles.toggleRow}>
            <View style={styles.toggleText}>
              <Text style={styles.toggleTitle}>Mastered</Text>
              <Text style={typography.caption}>I can use this word with confidence</Text>
            </View>
            <Switch
              value={entry.mastered}
              onValueChange={(value) => void toggle('mastered', value)}
              disabled={saving}
              trackColor={{ false: '#BFAE94', true: colors.zambezi }}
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
              trackColor={{ false: '#BFAE94', true: colors.zambezi }}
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
        <Card style={styles.softCard} elevated={false}>
          <Text style={styles.notSavedTitle}>This word is not in your vocabulary yet.</Text>
          <Text style={styles.notSavedText}>
            Add it to keep track of it, mark it as mastered, or make it a favourite.
          </Text>
          <Button label="Add to vocabulary" onPress={() => void addToVocabulary()} disabled={saving} />
        </Card>
      ) : null}

      <Card style={styles.reviewCard} elevated={false}>
        <Text style={styles.sectionHeading}>Help improve the word list</Text>
        <Text style={styles.reviewText}>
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
    gap: spacing.md,
  },
  word: {
    fontFamily: fonts.display,
    fontSize: 34,
    lineHeight: 38,
    color: colors.zambezi,
  },
  tokenRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs + 2,
  },
  field: {
    gap: 2,
  },
  label: {
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 15,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    color: colors.inkSoft,
  },
  value: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 22,
    color: colors.ink,
  },
  missing: {
    fontStyle: 'italic',
  },
  sectionHeading: {
    fontFamily: fonts.display,
    fontSize: 20,
    lineHeight: 24,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: colors.zambezi,
  },
  softCard: {
    backgroundColor: colors.surfaceLow,
    gap: spacing.sm,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    minHeight: 56,
  },
  lastToggle: {
    marginBottom: spacing.xs,
  },
  toggleText: {
    flex: 1,
    paddingRight: spacing.sm,
  },
  toggleTitle: {
    color: colors.ink,
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 20,
  },
  notSavedTitle: {
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 22,
    color: colors.ink,
  },
  notSavedText: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 19,
    color: colors.inkSoft,
    marginBottom: spacing.xs,
  },
  reviewCard: {
    gap: spacing.sm,
  },
  reviewText: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 19,
    color: colors.inkSoft,
  },
});
