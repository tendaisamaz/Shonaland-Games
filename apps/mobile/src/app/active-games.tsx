import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { AppScreen } from '@/components/AppScreen';
import { OfflineBanner } from '@/components/OfflineBanner';
import { Button, Card, Icon } from '@/components/ui';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { listOnlineGames } from '@/lib/online';
import {
  OFFLINE_ACTION_COPY,
  onlineErrorCopy,
  onlineGameScoreLine,
  onlineGameTitle,
  splitOnlineGames,
  turnBadgeLabel,
  type OnlineGameSummary,
} from '@/lib/online-core';
import { colors, fonts, radii, spacing } from '@/theme/theme';

function GameCard({ game, onPress }: { game: OnlineGameSummary; onPress: () => void }) {
  const label = turnBadgeLabel(game);
  const yourTurn = game.status === 'active' && game.my_turn;
  const detail =
    game.status === 'lobby'
      ? `Lobby · ${game.players.length} of ${game.seat_count} joined`
      : `Turn ${game.turn_number} · ${onlineGameScoreLine(game)}`;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${onlineGameTitle(game)}. ${detail}. ${label}`}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={styles.cardTop}>
        <Text style={styles.cardTitle} numberOfLines={1}>
          {onlineGameTitle(game)}
        </Text>
        <View style={[styles.badge, yourTurn ? styles.badgeYourTurn : game.status === 'lobby' ? styles.badgeLobby : styles.badgeWaiting]}>
          <Text style={[styles.badgeText, yourTurn ? styles.badgeTextYourTurn : null]}>{label}</Text>
        </View>
      </View>
      <Text style={styles.cardDetail} numberOfLines={2}>
        {detail}
      </Text>
      <View style={styles.cardFooter}>
        <Text style={styles.cardHint}>{game.status === 'lobby' ? 'Open lobby' : 'Open game'}</Text>
        <View style={styles.chevron}>
          <Icon name="chevron_right" size={18} color={colors.onMarigold} />
        </View>
      </View>
    </Pressable>
  );
}

/** S-06 Active Games: online lobbies and active games, with pull to refresh and turn badges. */
export default function ActiveGamesScreen() {
  const router = useRouter();
  const online = useOnlineStatus();
  const [games, setGames] = useState<OnlineGameSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (mode: 'first' | 'refresh' | 'silent' = 'silent') => {
    if (mode === 'first') setLoading(true);
    if (mode === 'refresh') setRefreshing(true);
    const result = await listOnlineGames();
    if (result.ok) {
      setGames(result.data);
      setError(null);
    } else if (mode !== 'silent') {
      setError(result.offline ? OFFLINE_ACTION_COPY : onlineErrorCopy(result.error));
    }
    setLoading(false);
    if (mode === 'refresh') setRefreshing(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load('silent');
      return undefined;
    }, [load]),
  );

  const sections = splitOnlineGames(games);
  const ordered = [...sections.yourTurn, ...sections.waiting, ...sections.lobbies];
  const openGame = (game: OnlineGameSummary) => {
    if (game.status === 'lobby') router.push({ pathname: '/lobby', params: { gameId: game.id } });
    else router.push({ pathname: '/game', params: { gameId: game.id } });
  };

  return (
    <AppScreen title="Active Games" subtitle="Online games" scroll={false} contentStyle={styles.content}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void load('refresh')}
            tintColor={colors.zambezi}
            colors={[colors.zambezi]}
          />
        }
      >
        {!online ? <OfflineBanner /> : null}

        {loading ? (
          <Card>
            <Text style={styles.note}>Loading your games…</Text>
          </Card>
        ) : error && ordered.length === 0 ? (
          <Card style={styles.centerCard}>
            <Text style={styles.emptyTitle}>Could not load your games</Text>
            <Text style={styles.note}>{error}</Text>
            <Button label="Try again" onPress={() => void load('first')} style={styles.actionButton} />
          </Card>
        ) : ordered.length === 0 ? (
          <Card style={styles.centerCard}>
            <View style={styles.iconWrap}>
              <Icon name="public" size={26} color={colors.zambeziDeep} />
            </View>
            <Text style={styles.emptyTitle}>No online games yet</Text>
            <Text style={styles.note}>
              Start a friend game or join with a code. Your open lobbies and games in play show here.
            </Text>
            <Button label="New Game" onPress={() => router.push('/play')} style={styles.actionButton} />
            <Button label="Back to Home" variant="secondary" onPress={() => router.replace('/home')} style={styles.actionButton} />
          </Card>
        ) : (
          <>
            {error ? <Text style={styles.errorText}>{error}</Text> : null}
            {ordered.map((game) => (
              <GameCard key={game.id} game={game} onPress={() => openGame(game)} />
            ))}
            <Text style={styles.refreshHint}>Pull down to refresh.</Text>
            <Button label="Back to Home" variant="secondary" onPress={() => router.replace('/home')} />
          </>
        )}
      </ScrollView>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: 0,
    paddingBottom: 0,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: spacing.md,
  },
  centerCard: {
    alignItems: 'center',
    borderRadius: 28,
    paddingVertical: spacing.xxl,
    paddingHorizontal: spacing.lg,
  },
  iconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.zambeziSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  emptyTitle: {
    fontFamily: fonts.display,
    color: colors.ink,
    fontSize: 24,
    lineHeight: 28,
    textAlign: 'center',
    marginBottom: spacing.sm,
  },
  note: {
    fontFamily: fonts.body,
    color: colors.inkSoft,
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
  },
  actionButton: {
    alignSelf: 'stretch',
    marginTop: spacing.md,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 2,
    borderColor: colors.border,
    borderBottomWidth: 4,
    padding: spacing.md,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  cardTitle: {
    flex: 1,
    fontFamily: fonts.body,
    color: colors.ink,
    fontSize: 16,
    lineHeight: 22,
  },
  cardDetail: {
    fontFamily: fonts.body,
    color: colors.inkSoft,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 3,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.sm,
  },
  cardHint: {
    fontFamily: fonts.body,
    color: colors.zambezi,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.3,
    textTransform: 'uppercase',
  },
  chevron: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.marigold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    borderRadius: radii.pill,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 4,
    borderWidth: 1.5,
  },
  badgeYourTurn: {
    backgroundColor: colors.marigold,
    borderColor: colors.marigoldDeep,
  },
  badgeWaiting: {
    backgroundColor: colors.zambeziSoft,
    borderColor: colors.border,
  },
  badgeLobby: {
    backgroundColor: colors.surfaceLow,
    borderColor: colors.border,
  },
  badgeText: {
    fontFamily: fonts.body,
    color: colors.zambeziDeep,
    fontSize: 12,
    lineHeight: 15,
    letterSpacing: 0.3,
  },
  badgeTextYourTurn: {
    color: colors.onMarigold,
  },
  refreshHint: {
    fontFamily: fonts.body,
    color: colors.inkSoft,
    fontSize: 12,
    lineHeight: 16,
    textAlign: 'center',
    marginTop: spacing.xs,
  },
  errorText: {
    fontFamily: fonts.body,
    color: colors.terracotta,
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.9,
    transform: [{ translateY: 1 }],
  },
});
