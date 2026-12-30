import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AppScreen } from '@/components/AppScreen';
import { Button, Card, Tile } from '@/components/ui';
import { colors, radii, spacing, type as typography } from '@/theme/theme';

const FILTERS = ['All', 'Played', 'Mastered', 'Favourites'];

/** S-22 Learn shell. Vocabulary storage and search wiring arrive in Phase 8. */
export default function LearnScreen() {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('All');

  return (
    <AppScreen title="Learn" subtitle="Words you meet in your games">
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder="Search words"
        placeholderTextColor={colors.muted}
        style={styles.search}
        accessibilityLabel="Search words"
        returnKeyType="search"
      />
      <View style={styles.filters}>
        {FILTERS.map((item) => {
          const active = item === filter;
          return (
            <Pressable
              key={item}
              onPress={() => setFilter(item)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              style={[styles.filterChip, active && styles.filterActive]}
            >
              <Text style={[styles.filterText, active && styles.filterTextActive]}>{item}</Text>
            </Pressable>
          );
        })}
      </View>

      <Card style={styles.emptyCard}>
        <View style={styles.emptyTiles}>
          <Tile unit="a" points={1} size={46} />
          <Tile unit="i" points={1} size={46} />
          <Tile unit="ch" points={3} size={46} />
        </View>
        <Text style={[typography.heading, styles.emptyTitle]}>Play a game to start collecting words.</Text>
        <Text style={[typography.small, styles.emptyText]}>
          Words you build will appear here with their meaning. Mark words as mastered or favourite as you learn.
        </Text>
        <Button
          label="Suggest a word"
          variant="secondary"
          size="sm"
          fullWidth={false}
          onPress={() => router.push('/suggest')}
        />
      </Card>

      <Text style={styles.footerNote}>
        Shown filter: {filter}. The full word list arrives in Phase 8.
      </Text>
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
  },
  filterActive: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  filterText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.inkSoft,
  },
  filterTextActive: {
    color: colors.white,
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
  footerNote: {
    color: 'rgba(255,255,255,0.86)',
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
    textAlign: 'center',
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
});
