import { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { AppScreen } from '@/components/AppScreen';
import { BottomTabs } from '@/components/BottomTabs';
import { Button, Card, Tile } from '@/components/ui';
import { TILESET } from '@/engine/lexicon';
import { loadVocabulary, type VocabularyEntry } from '@/lib/vocabulary';
import { colors, radii, spacing, type as typography } from '@/theme/theme';

type Filter = 'All' | 'Played' | 'Mastered' | 'Favourites';
const FILTERS: Filter[] = ['All', 'Played', 'Mastered', 'Favourites'];

/** S-22 Learn: searchable list of words met in games. */
export default function LearnScreen() {
  const router = useRouter();
  const [vocabulary, setVocabulary] = useState<VocabularyEntry[]>([]);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('All');
  const [loaded, setLoaded] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      loadVocabulary()
        .then((entries) => {
          if (!active) return;
          setVocabulary(entries);
          setLoaded(true);
        })
        .catch(() => {
          if (active) setLoaded(true);
        });
      return () => {
        active = false;
      };
    }, []),
  );

  const { visible, counts } = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const matchSearch = (entry: VocabularyEntry) =>
      !needle ||
      entry.word.toLowerCase().includes(needle) ||
      (entry.definitionEnglish ?? '').toLowerCase().includes(needle) ||
      (entry.partOfSpeech ?? '').toLowerCase().includes(needle);
    return {
      counts: {
        All: vocabulary.length,
        Played: vocabulary.filter((entry) => entry.playCount > 0).length,
        Mastered: vocabulary.filter((entry) => entry.mastered).length,
        Favourites: vocabulary.filter((entry) => entry.favourite).length,
      } as Record<Filter, number>,
      visible: vocabulary
        .filter((entry) => {
          if (filter === 'Played' && entry.playCount <= 0) return false;
          if (filter === 'Mastered' && !entry.mastered) return false;
          if (filter === 'Favourites' && !entry.favourite) return false;
          return matchSearch(entry);
        })
        .sort((a, b) => {
          if (a.favourite !== b.favourite) return a.favourite ? -1 : 1;
          return b.lastPlayedAt - a.lastPlayedAt;
        }),
    };
  }, [vocabulary, query, filter]);

  const clearFilters = () => {
    setQuery('');
    setFilter('All');
  };

  return (
    <AppScreen
      title="Learn"
      subtitle={`${vocabulary.length} word${vocabulary.length === 1 ? '' : 's'} in your vocabulary`}
      showBack={false}
      tabs={<BottomTabs active="learn" />}
    >
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder="Search words"
        placeholderTextColor={colors.muted}
        style={styles.search}
        accessibilityLabel="Search words"
        returnKeyType="search"
        autoCapitalize="none"
        autoCorrect={false}
      />
      <View style={styles.filters}>
        {FILTERS.map((item) => {
          const active = item === filter;
          const count = counts[item];
          return (
            <Pressable
              key={item}
              onPress={() => setFilter(item)}
              accessibilityRole="button"
              accessibilityLabel={`${item} filter, ${count} words`}
              accessibilityState={{ selected: active }}
              style={[styles.filterChip, active && styles.filterActive]}
            >
              <Text style={[styles.filterText, active && styles.filterTextActive]}>
                {item} · {count}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {!loaded ? (
        <Card>
          <Text style={typography.small}>Loading your words…</Text>
        </Card>
      ) : vocabulary.length === 0 ? (
        <Card style={styles.emptyCard}>
          <View style={styles.emptyTiles}>
            <Tile unit="a" points={TILESET.points.a} size={46} />
            <Tile unit="i" points={TILESET.points.i} size={46} />
            <Tile unit="ch" points={TILESET.points.ch} size={46} />
          </View>
          <Text style={[typography.heading, styles.emptyTitle]}>Play a game to start collecting words.</Text>
          <Text style={[typography.small, styles.emptyText]}>
            Every word you build is saved here. Mark words as mastered or favourite as you learn them.
          </Text>
        </Card>
      ) : visible.length === 0 ? (
        <Card style={styles.emptyCard}>
          <Text style={[typography.heading, styles.emptyTitle]}>No words match this view.</Text>
          <Text style={[typography.small, styles.emptyText]}>Try a different search or clear the filter.</Text>
          <Button label="Clear search and filter" variant="secondary" size="sm" fullWidth={false} onPress={clearFilters} />
        </Card>
      ) : (
        <View style={styles.list}>
          {visible.map((entry) => {
            const firstToken = entry.tokens[0] ?? entry.word.slice(0, 1);
            return (
              <Pressable
                key={entry.wordKey}
                onPress={() => router.push(`/word/${encodeURIComponent(entry.word)}`)}
                accessibilityRole="button"
                accessibilityLabel={`${entry.word}. ${entry.definitionEnglish ?? 'No English meaning yet.'}`}
                style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
              >
                <Tile unit={firstToken} points={TILESET.points[firstToken] ?? 0} size={42} />
                <View style={styles.rowText}>
                  <View style={styles.rowTitleLine}>
                    <Text style={styles.word}>{entry.word}</Text>
                    {entry.mastered ? (
                      <Text style={styles.badgeMastered} accessibilityLabel="Mastered">
                        ✓ Mastered
                      </Text>
                    ) : null}
                    {entry.favourite ? (
                      <Text style={styles.badgeFav} accessibilityLabel="Favourite">
                        ★
                      </Text>
                    ) : null}
                  </View>
                  <Text style={[typography.small, styles.gloss]} numberOfLines={2}>
                    {entry.definitionEnglish ?? 'No English meaning in this draft word list yet.'}
                  </Text>
                  <Text style={typography.caption}>
                    {entry.playCount > 0
                      ? `Played ${entry.playCount} time${entry.playCount === 1 ? '' : 's'}`
                      : 'Added by hand'}
                    {entry.partOfSpeech ? ` · ${entry.partOfSpeech}` : ''}
                  </Text>
                </View>
                <Text style={styles.chevron}>›</Text>
              </Pressable>
            );
          })}
        </View>
      )}

      <Button
        label="Suggest a word"
        variant="secondary"
        onPress={() => router.push('/suggest')}
        style={styles.suggestButton}
      />
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  search: {
    height: 48,
    borderRadius: radii.button,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.lg,
    color: colors.ink,
    fontSize: 16,
  },
  filters: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  filterChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    minHeight: 44,
    justifyContent: 'center',
  },
  filterActive: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  filterText: {
    fontSize: 12,
    fontWeight: '800',
    color: colors.inkSoft,
  },
  filterTextActive: {
    color: colors.white,
  },
  list: {
    gap: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.75)',
    padding: spacing.md,
    minHeight: 70,
  },
  rowPressed: {
    opacity: 0.82,
    transform: [{ scale: 0.99 }],
  },
  rowText: {
    flex: 1,
    marginLeft: spacing.md,
    minWidth: 0,
  },
  rowTitleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  word: {
    color: colors.ink,
    fontSize: 18,
    lineHeight: 23,
    fontWeight: '900',
  },
  badgeMastered: {
    color: colors.accentDark,
    backgroundColor: colors.accentSoft,
    borderRadius: radii.pill,
    paddingHorizontal: 7,
    paddingVertical: 2,
    fontSize: 10,
    fontWeight: '900',
    overflow: 'hidden',
  },
  badgeFav: {
    color: '#9A6508',
    fontSize: 15,
    fontWeight: '900',
  },
  gloss: {
    marginTop: 2,
  },
  chevron: {
    color: colors.muted,
    fontSize: 25,
    lineHeight: 27,
    fontWeight: '700',
    marginLeft: spacing.xs,
  },
  emptyCard: {
    alignItems: 'center',
    paddingVertical: spacing.xxl,
  },
  emptyTiles: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  emptyTitle: {
    textAlign: 'center',
    marginBottom: spacing.sm,
  },
  emptyText: {
    textAlign: 'center',
    marginBottom: spacing.lg,
    maxWidth: 300,
  },
  suggestButton: {
    marginTop: spacing.xs,
  },
});
