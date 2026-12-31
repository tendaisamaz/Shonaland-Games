import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button, Sheet, Tile } from '@/components/ui';
import { getGloss, tokeniseWord, TILESET } from '@/engine/lexicon';
import { addVocabularyWord } from '@/lib/vocabulary';
import { colors, fonts, radii, shadows, spacing, type as typography } from '@/theme/theme';

export interface PostPlayWord {
  text: string;
  axis: 'H' | 'V';
}

export interface PostPlayData {
  playerName: string;
  isBot: boolean;
  words: PostPlayWord[];
  score: number;
  bingo: boolean;
  finished: boolean;
}

interface PostPlayCardProps {
  play: PostPlayData;
  nextLabel: string;
  onNext: () => void;
  onAddWord?: (word: string) => void;
}

/** S-16 Post-Play Card: expanded sheet, then a mini bar after 6 seconds. */
export function PostPlayCard({ play, nextLabel, onNext, onAddWord }: PostPlayCardProps) {
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(play.isBot);
  const [added, setAdded] = useState(false);
  const mainWord = play.words[0]?.text ?? '';
  const gloss = getGloss(mainWord);
  const tokens = tokeniseWord(mainWord) ?? [];
  const crossWords = play.words.slice(1);

  useEffect(() => {
    const timer = setTimeout(() => setCollapsed(true), 6000);
    return () => clearTimeout(timer);
  }, []);

  const handleAdd = () => {
    setAdded(true);
    onAddWord?.(mainWord);
    if (!onAddWord && mainWord) void addVocabularyWord(mainWord);
  };

  if (collapsed) {
    return (
      <View style={[styles.miniBar, shadows.card]} accessibilityRole="summary">
        <View style={styles.miniText}>
          <Text style={styles.miniWord} numberOfLines={1}>
            {mainWord || 'Play'}
          </Text>
          <Text style={styles.miniDetail} numberOfLines={1}>
            {play.playerName} +{play.score}
            {play.bingo ? ' · Bingo!' : ''}
          </Text>
        </View>
        <Pressable
          onPress={() => setCollapsed(false)}
          accessibilityRole="button"
          accessibilityLabel="Show post-play details"
          style={styles.miniLink}
        >
          <Text style={styles.miniLinkText}>Details</Text>
        </Pressable>
        <Button label={nextLabel} size="sm" fullWidth={false} onPress={onNext} style={styles.miniNext} />
      </View>
    );
  }

  return (
    <Sheet
      onClose={onNext}
      title={play.isBot ? `${play.playerName} played` : 'Nice play!'}
      subtitle={`${play.playerName} · +${play.score} points${play.bingo ? ' · Bingo +50' : ''}`}
      footer={
        <View style={styles.footer}>
          {!play.isBot ? (
            <Button
              label={added ? '✓ In your vocabulary' : 'Add to vocabulary'}
              variant="secondary"
              onPress={handleAdd}
            />
          ) : null}
          <Button label={nextLabel} onPress={onNext} />
          <Button label="Hide to mini bar" variant="ghost" size="sm" onPress={() => setCollapsed(true)} />
        </View>
      }
    >
      {tokens.length > 0 ? (
        <View style={styles.wordRow} accessibilityLabel={`Played word ${mainWord}`}>
          {tokens.map((unit, index) => (
            <Tile
              key={`${unit}-${index}`}
              unit={unit}
              points={TILESET.points[unit] ?? 0}
              size={44}
              blank={play.words[0]?.text.toLowerCase().includes(unit) === false}
            />
          ))}
        </View>
      ) : null}

      <View style={styles.wordHeader}>
        <View style={styles.wordText}>
          <Text style={styles.word}>{mainWord || 'Word'}</Text>
          <Text style={styles.gloss}>
            {gloss?.definitionEnglish ?? 'No English meaning in this draft word list yet.'}
          </Text>
          {gloss?.partOfSpeech ? <Text style={styles.pos}>{gloss.partOfSpeech}</Text> : null}
        </View>
        <View style={styles.points}>
          <Text style={styles.pointsText}>+{play.score}</Text>
        </View>
      </View>

      {play.bingo ? (
        <View style={styles.savedRow}>
          <Text style={styles.savedBadge}>Bingo +50</Text>
        </View>
      ) : null}

      {mainWord ? (
        <Pressable
          onPress={() => router.push(`/word/${encodeURIComponent(mainWord)}`)}
          accessibilityRole="button"
          accessibilityLabel={`Open word detail for ${mainWord}`}
          style={styles.detailLink}
        >
          <Text style={styles.detailLinkText}>Open word detail ›</Text>
        </Pressable>
      ) : null}

      {crossWords.length > 0 ? (
        <>
          <Text style={styles.chipsLabel}>Other words formed</Text>
          <View style={styles.chips}>
            {crossWords.map((word, index) => {
              const chipGloss = getGloss(word.text);
              return (
                <Pressable
                  key={`${word.text}-${index}`}
                  onPress={() => router.push(`/word/${encodeURIComponent(word.text)}`)}
                  accessibilityRole="button"
                  accessibilityLabel={`${word.text}${chipGloss?.definitionEnglish ? `, ${chipGloss.definitionEnglish}` : ''}`}
                  style={styles.chip}
                >
                  <Text style={styles.chipText}>
                    {word.text}
                    {chipGloss?.definitionEnglish ? ` · ${chipGloss.definitionEnglish}` : ''}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </>
      ) : null}

      <View style={styles.noteCard}>
        <Text style={styles.note}>
          This card stays until you tap {nextLabel}. It folds to a mini bar after 6 seconds.
        </Text>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  wordRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    marginBottom: spacing.lg,
  },
  wordHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  wordText: {
    flex: 1,
    minWidth: 0,
  },
  word: {
    fontFamily: fonts.display,
    fontSize: 30,
    lineHeight: 34,
    color: colors.zambezi,
  },
  gloss: {
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 22,
    color: colors.ink,
    marginTop: 2,
  },
  pos: {
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 16,
    color: colors.muted,
    fontStyle: 'italic',
    marginTop: 2,
  },
  points: {
    backgroundColor: colors.marigoldSoft,
    borderRadius: 999,
    paddingHorizontal: spacing.lg,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: colors.tileBorder,
  },
  pointsText: {
    fontFamily: fonts.mono,
    color: colors.onMarigold,
    fontSize: 20,
    lineHeight: 24,
  },
  savedRow: {
    flexDirection: 'row',
    marginTop: spacing.sm,
  },
  savedBadge: {
    fontFamily: fonts.body,
    color: colors.zambeziDeep,
    backgroundColor: colors.zambeziSoft,
    borderRadius: 999,
    paddingHorizontal: spacing.md,
    paddingVertical: 4,
    fontSize: 12,
    lineHeight: 14,
    overflow: 'hidden',
  },
  detailLink: {
    alignSelf: 'flex-start',
    marginTop: spacing.sm,
    paddingVertical: 4,
  },
  detailLinkText: {
    fontFamily: fonts.body,
    color: colors.zambezi,
    fontSize: 13,
    lineHeight: 18,
  },
  chipsLabel: {
    ...typography.label,
    color: colors.muted,
    marginTop: spacing.md,
    marginBottom: spacing.xs,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  chip: {
    backgroundColor: colors.marigoldSoft,
    borderRadius: 999,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: colors.tileBorder,
  },
  chipText: {
    fontFamily: fonts.body,
    color: colors.onMarigold,
    fontSize: 12,
    lineHeight: 16,
  },
  noteCard: {
    marginTop: spacing.md,
    backgroundColor: colors.surfaceLow,
    borderRadius: radii.card,
    borderWidth: 1.5,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  note: {
    ...typography.caption,
    color: colors.inkSoft,
  },
  footer: {
    gap: spacing.sm,
  },
  miniBar: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    bottom: 128,
    zIndex: 75,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 2,
    borderColor: colors.border,
    borderBottomWidth: 4,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  miniText: {
    flex: 1,
    minWidth: 0,
    paddingRight: spacing.sm,
  },
  miniWord: {
    fontFamily: fonts.display,
    color: colors.zambezi,
    fontSize: 20,
    lineHeight: 24,
  },
  miniDetail: {
    fontFamily: fonts.body,
    color: colors.inkSoft,
    fontSize: 12,
    lineHeight: 16,
  },
  miniLink: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
  },
  miniLinkText: {
    fontFamily: fonts.body,
    color: colors.zambezi,
    fontSize: 12,
    lineHeight: 16,
  },
  miniNext: {
    paddingHorizontal: spacing.md,
    minHeight: 40,
  },
});
