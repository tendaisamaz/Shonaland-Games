import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button, Sheet, Tile } from '@/components/ui';
import { getGloss, tokeniseWord, TILESET } from '@/engine/lexicon';
import { addVocabularyWord } from '@/lib/vocabulary';
import { colors, radii, shadows, spacing, type as typography } from '@/theme/theme';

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
        <View style={styles.wordRow}>
          {tokens.map((unit, index) => (
            <Tile
              key={`${unit}-${index}`}
              unit={unit}
              points={TILESET.points[unit] ?? 0}
              size={38}
              blank={play.words[0]?.text.toLowerCase().includes(unit) === false}
            />
          ))}
        </View>
      ) : null}
      <View style={styles.wordHeader}>
        <Text style={styles.word}>{mainWord || 'Word'}</Text>
        <View style={styles.points}>
          <Text style={styles.pointsText}>+{play.score}</Text>
        </View>
      </View>
      <Text style={[typography.body, styles.gloss]}>
        {gloss?.definitionEnglish ?? 'No English meaning in this draft word list yet.'}
      </Text>
      {gloss?.partOfSpeech ? <Text style={[typography.caption, styles.pos]}>{gloss.partOfSpeech}</Text> : null}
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
          <Text style={[typography.label, styles.chipsLabel]}>Other words formed</Text>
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
      <Text style={[typography.caption, styles.note]}>
        This card stays until you tap {nextLabel}. It folds to a mini bar after 6 seconds.
      </Text>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  wordRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
    marginBottom: spacing.md,
  },
  wordHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  word: {
    flex: 1,
    fontSize: 30,
    lineHeight: 36,
    fontWeight: '900',
    color: colors.ink,
    paddingRight: spacing.sm,
  },
  points: {
    backgroundColor: colors.surface,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
    borderWidth: 1.5,
    borderColor: 'rgba(29,106,75,0.24)',
  },
  pointsText: {
    color: colors.accent,
    fontWeight: '900',
    fontSize: 15,
  },
  gloss: {
    fontWeight: '700',
    marginTop: spacing.xs,
  },
  pos: {
    marginTop: 2,
    fontStyle: 'italic',
  },
  detailLink: {
    alignSelf: 'flex-start',
    marginTop: spacing.sm,
    paddingVertical: 4,
  },
  detailLinkText: {
    color: colors.accentDark,
    fontWeight: '800',
    fontSize: 13,
  },
  chipsLabel: {
    marginTop: spacing.md,
    marginBottom: spacing.xs,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  chip: {
    backgroundColor: colors.surface,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: '#BEDCCE',
  },
  chipText: {
    color: colors.inkSoft,
    fontSize: 12,
    fontWeight: '700',
  },
  note: {
    marginTop: spacing.md,
  },
  footer: {
    gap: spacing.xs,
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
    borderRadius: radii.button,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.9)',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  miniText: {
    flex: 1,
    minWidth: 0,
    paddingRight: spacing.sm,
  },
  miniWord: {
    color: colors.ink,
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '900',
  },
  miniDetail: {
    color: colors.inkSoft,
    fontSize: 11,
    lineHeight: 15,
    fontWeight: '700',
  },
  miniLink: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
  },
  miniLinkText: {
    color: colors.accentDark,
    fontSize: 12,
    fontWeight: '900',
  },
  miniNext: {
    paddingHorizontal: spacing.md,
    minHeight: 40,
  },
});
