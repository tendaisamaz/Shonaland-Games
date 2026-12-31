import { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { AppScreen } from '@/components/AppScreen';
import { BottomTabs } from '@/components/BottomTabs';
import { Button, Card, Icon, Tile } from '@/components/ui';
import { TILESET } from '@/engine/lexicon';
import { loadVocabulary, type VocabularyEntry } from '@/lib/vocabulary';
import { colors, fonts, radii, spacing, type as typography } from '@/theme/theme';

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
      <View style={styles.searchWrap}>
        <Icon name="search" size={20} color={colors.inkSoft} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search words"
          placeholderTextColor={colors.inkSoft}
          style={styles.search}
          accessibilityLabel="Search words"
          returnKeyType="search"
          autoCapitalize="none"
          autoCorrect={false}
        />
      </View>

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
        <Card style={styles.emptyCard} elevated={false}>
          <View style={styles.emptyTiles}>
            <View style={{ transform: [{ rotate: '-5deg' }] }}>
              <Tile unit="a" points={TILESET.points.a} size={54} />
            </View>
            <View style={{ transform: [{ rotate: '0deg' }] }}>
              <Tile unit="i" points={TILESET.points.i} size={54} />
            </View>
            <View style={{ transform: [{ rotate: '5deg' }] }}>
              <Tile unit="ch" points={TILESET.points.ch} size={54} />
            </View>
          </View>
          <Text style={styles.emptyTitle}>Play a game to start collecting words.</Text>
          <Text style={styles.emptyText}>
            Every word you build is saved here. Mark words as mastered or favourite as you learn them.
          </Text>
        </Card>
      ) : visible.length === 0 ? (
        <Card style={styles.emptyCard} elevated={false}>
          <Text style={styles.emptyTitle}>No words match this view.</Text>
          <Text style={styles.emptyText}>Try a different search or clear the filter.</Text>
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
                <Tile unit={firstToken} points={TILESET.points[firstToken] ?? 0} size={44} />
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
                  <Text style={styles.gloss} numberOfLines={2}>
                    {entry.definitionEnglish ?? 'No English meaning in this draft word list yet.'}
                  </Text>
                  <Text style={typography.caption}>
                    {entry.playCount > 0
                      ? `Played ${entry.playCount} time${entry.playCount === 1 ? '' : 's'}`
                      : 'Added by hand'}
                    {entry.partOfSpeech ? ` · ${entry.partOfSpeech}` : ''}
                  </Text>
                </View>
                <Icon name="chevron_right" size={22} color={colors.zambezi} />
              </Pressable>
            );
          })}
        </View>
      )}

      <Button
        label="Suggest a word"
        iconName="lightbulb"
        variant="secondary"
        onPress={() => router.push('/suggest')}
        style={styles.suggestButton}
      />
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 48,
    borderRadius: radii.pill,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.lg,
  },
  search: {
    flex: 1,
    minHeight: 44,
    color: colors.ink,
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 22,
  },
  filters: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  filterChip: {
    minHeight: 42,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.border,
    borderBottomWidth: 4,
    justifyContent: 'center',
  },
  filterActive: {
    backgroundColor: colors.zambezi,
    borderColor: colors.zambeziDeep,
  },
  filterText: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 17,
    color: colors.ink,
  },
  filterTextActive: {
    color: colors.onZambezi,
  },
  list: {
    gap: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 2,
    borderColor: colors.border,
    borderBottomWidth: 4,
    padding: spacing.md,
    minHeight: 74,
  },
  rowPressed: {
    opacity: 0.88,
    transform: [{ translateY: 1 }],
  },
  rowText: {
    flex: 1,
    marginLeft: spacing.md,
    marginRight: spacing.xs,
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
    fontFamily: fonts.display,
    fontSize: 21,
    lineHeight: 25,
  },
  badgeMastered: {
    color: colors.zambeziDeep,
    backgroundColor: colors.zambeziSoft,
    borderRadius: radii.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
    fontFamily: fonts.body,
    fontSize: 10,
    lineHeight: 14,
    overflow: 'hidden',
  },
  badgeFav: {
    color: colors.marigoldDeep,
    fontSize: 15,
    lineHeight: 18,
  },
  gloss: {
    marginTop: 2,
    color: colors.inkSoft,
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 19,
  },
  emptyCard: {
    alignItems: 'center',
    paddingVertical: spacing.xxl,
    paddingHorizontal: spacing.xl,
    gap: spacing.md,
    backgroundColor: colors.surface,
  },
  emptyTiles: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.xs,
  },
  emptyTitle: {
    fontFamily: fonts.display,
    fontSize: 24,
    lineHeight: 28,
    color: colors.ink,
    textAlign: 'center',
  },
  emptyText: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 19,
    color: colors.inkSoft,
    textAlign: 'center',
    maxWidth: 300,
  },
  suggestButton: {
    marginTop: spacing.xs,
  },
});
