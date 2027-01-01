import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, Share, StyleSheet, Text, View } from 'react-native';
import * as Linking from 'expo-linking';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { AppScreen } from '@/components/AppScreen';
import { Button, Card, Sheet } from '@/components/ui';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { cancelOnlineGame, loadOnlineLobby, startOnlineGame, type OnlineLobby } from '@/lib/online';
import { syncPushToken } from '@/lib/push';
import {
  OFFLINE_ACTION_COPY,
  inviteExpiryText,
  inviteShareLink,
  isOnlineGameId,
  onlineErrorCopy,
} from '@/lib/online-core';
import { colors, fonts, radii, spacing } from '@/theme/theme';

function joinLinkFor(code: string): string {
  try {
    const url = Linking.createURL(`/join/${code}`);
    if (/^https?:\/\//i.test(url)) return url;
  } catch {
    // Fall back to the app scheme link below.
  }
  return inviteShareLink(code);
}

/** S-09 Invite & Lobby: code, share link, joined seats, host Start and Cancel, 72-hour expiry. */
export default function LobbyScreen() {
  const router = useRouter();
  const online = useOnlineStatus();
  const params = useLocalSearchParams<{ gameId?: string }>();
  const gameId = isOnlineGameId(params.gameId) ? params.gameId : null;

  const [lobby, setLobby] = useState<OnlineLobby | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const leavingRef = useRef(false);

  const goToGame = (id: string) => {
    if (leavingRef.current) return;
    leavingRef.current = true;
    router.replace({ pathname: '/game', params: { gameId: id } });
  };

  const load = async (showLoading = false) => {
    if (!gameId) return;
    if (showLoading) setLoading(true);
    const result = await loadOnlineLobby(gameId);
    if (!result.ok) {
      if (showLoading) {
        setLoading(false);
        setError(result.offline ? OFFLINE_ACTION_COPY : onlineErrorCopy(result.error));
      }
      return;
    }
    const next = result.data;
    if (next.game.status === 'active' || next.game.status === 'finished') {
      goToGame(next.game.id);
      return;
    }
    setLobby(next);
    setError(null);
    setLoading(false);
  };

  useEffect(() => {
    if (!gameId) {
      setLoading(false);
      setError(onlineErrorCopy('INVALID_REQUEST'));
      return;
    }
    void load(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameId]);

  // Live lobby: poll while the lobby is open so joined players and the start show up.
  useEffect(() => {
    if (!gameId || !lobby || lobby.game.status !== 'lobby' || !online) return;
    const timer = setInterval(() => {
      if (leavingRef.current || starting || cancelling) return;
      void load(false);
    }, 3000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameId, lobby?.game.status, online, starting, cancelling]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 4000);
    return () => clearTimeout(timer);
  }, [notice]);

  // Save this phone's push token once the player has an online account.
  useEffect(() => {
    if (lobby?.myUserId) void syncPushToken();
  }, [lobby?.myUserId]);

  const code = lobby?.game.invite_code ?? '';
  const link = useMemo(() => (code ? joinLinkFor(code) : ''), [code]);
  const expiry = lobby ? inviteExpiryText(lobby.game.invite_expires_at) : '';
  const players = lobby?.players ?? [];
  const isHost = Boolean(lobby && lobby.game.host_id && lobby.game.host_id === lobby.myUserId);
  const canStart = isHost && players.length >= 2 && lobby?.game.status === 'lobby';

  const shareInvite = async () => {
    if (!code) return;
    const message = `Join my game of Shona Word Wars.\nCode: ${code}\n${link}`;
    try {
      await Share.share({ message, title: 'Shona Word Wars invite' });
    } catch {
      setNotice('Could not open Share. Copy the link above to share it.');
    }
  };

  const startGame = async () => {
    if (!gameId || starting || cancelling || !canStart) return;
    setStarting(true);
    setActionError(null);
    const result = await startOnlineGame(gameId);
    setStarting(false);
    if (!result.ok) {
      setActionError(result.offline ? OFFLINE_ACTION_COPY : onlineErrorCopy(result.error));
      return;
    }
    goToGame(result.data.game.id);
  };

  const cancelGame = async () => {
    setConfirmCancel(false);
    if (!gameId || cancelling || starting) return;
    setCancelling(true);
    setActionError(null);
    const result = await cancelOnlineGame(gameId);
    setCancelling(false);
    if (!result.ok) {
      setActionError(result.offline ? OFFLINE_ACTION_COPY : onlineErrorCopy(result.error));
      return;
    }
    leavingRef.current = true;
    router.replace('/play');
  };

  if (loading) {
    return (
      <AppScreen title="Lobby" contentStyle={styles.center}>
        <Text style={styles.loadingText}>Loading lobby…</Text>
      </AppScreen>
    );
  }

  if (error || !lobby) {
    return (
      <AppScreen title="Lobby" contentStyle={styles.center}>
        <Card>
          <Text style={styles.errorTitle}>Could not open the lobby</Text>
          <Text style={styles.note}>{error ?? 'Something went wrong. Try again.'}</Text>
          <View style={styles.errorActions}>
            <Button label="Try again" onPress={() => void load(true)} />
            <Button label="Back to New Game" variant="secondary" onPress={() => router.replace('/play')} />
          </View>
        </Card>
      </AppScreen>
    );
  }

  if (lobby.game.status === 'cancelled' || lobby.game.status === 'expired') {
    const ended = lobby.game.status === 'cancelled' ? 'This invite was cancelled.' : 'This invite has expired.';
    return (
      <AppScreen title="Lobby" contentStyle={styles.center}>
        <Card>
          <Text style={styles.errorTitle}>{lobby.game.status === 'cancelled' ? 'Game cancelled' : 'Invite expired'}</Text>
          <Text style={styles.note}>{ended} The code no longer works.</Text>
          <View style={styles.errorActions}>
            <Button label="Back to New Game" onPress={() => router.replace('/play')} />
          </View>
        </Card>
      </AppScreen>
    );
  }

  return (
    <AppScreen title="Lobby" subtitle="Invite friends with your code">
      <Card>
        <Text style={styles.cardLabel}>Invite code</Text>
        <Text selectable style={styles.code} accessibilityLabel={`Invite code ${code}`}>
          {code}
        </Text>
        <Text selectable style={styles.link} numberOfLines={2}>
          {link}
        </Text>
        <Button label="Share invite" iconName="share" variant="amber" onPress={() => void shareInvite()} style={styles.shareButton} />
        <Text style={styles.note}>Friends open the link, or tap Join with Code in New Game and type the code.</Text>
        {expiry ? <Text style={styles.expiry}>{expiry}</Text> : null}
      </Card>

      <Card>
        <Text style={styles.cardLabel}>
          Players · {players.length} of {lobby.game.seat_count}
        </Text>
        <View style={styles.seatList}>
          {Array.from({ length: lobby.game.seat_count }, (_, index) => index + 1).map((seat) => {
            const player = players.find((item) => item.seat === seat);
            const isYou = player?.user_id === lobby.myUserId;
            const isSeatHost = player?.user_id === lobby.game.host_id;
            return (
              <View key={seat} style={styles.seatRow}>
                <View style={[styles.seatAvatar, player ? styles.seatAvatarOn : styles.seatAvatarOff]}>
                  <Text style={[styles.seatAvatarText, player ? styles.seatAvatarTextOn : styles.seatAvatarTextOff]}>
                    {player ? player.display_name.slice(0, 1).toUpperCase() : seat}
                  </Text>
                </View>
                <View style={styles.seatText}>
                  <Text style={styles.seatName} numberOfLines={1}>
                    {player ? player.display_name : 'Open seat'}
                  </Text>
                  <Text style={styles.seatDetail}>
                    {player ? [isYou ? 'You' : null, isSeatHost ? 'Host' : null].filter(Boolean).join(' · ') || 'Player' : 'Waiting for a player'}
                  </Text>
                </View>
              </View>
            );
          })}
        </View>
        <Text style={styles.note}>
          Boosts: {lobby.game.show_boosts === false ? 'Off' : 'On'}. Word check before submit:{' '}
          {lobby.game.show_validity === false ? 'Off' : 'On'}. The host chose these when making the game. They cannot
          change after the start.
        </Text>
      </Card>

      {isHost ? (
        <Card>
          <Text style={styles.cardLabel}>Host controls</Text>
          <Button
            label={starting ? 'Starting…' : 'Start game'}
            iconName="play_arrow"
            size="lg"
            disabled={!canStart || starting || cancelling}
            onPress={() => void startGame()}
          />
          <Text style={styles.note}>
            {players.length < 2
              ? 'At least 2 players are needed. The game also starts by itself when every seat is full.'
              : 'You can start now, or wait for more players. The game also starts by itself when every seat is full.'}
          </Text>
          <Button
            label={cancelling ? 'Cancelling…' : 'Cancel game'}
            variant="secondary"
            disabled={starting || cancelling}
            onPress={() => setConfirmCancel(true)}
            style={styles.cancelButton}
          />
        </Card>
      ) : (
        <Card>
          <Text style={styles.cardLabel}>Waiting for the host</Text>
          <Text style={styles.note}>
            The host can start the game now. The game also starts by itself when every seat is full.
          </Text>
          <Button
            label="Leave lobby"
            variant="secondary"
            onPress={() => router.replace('/play')}
            style={styles.cancelButton}
          />
        </Card>
      )}

      {actionError ? <Text style={styles.errorText}>{actionError}</Text> : null}
      {notice ? <Text style={styles.noticeText}>{notice}</Text> : null}
      {!online ? <Text style={styles.noticeText}>{OFFLINE_ACTION_COPY}</Text> : null}

      <Sheet
        visible={confirmCancel}
        onClose={() => setConfirmCancel(false)}
        title="Cancel this game?"
        subtitle="The invite code will stop working."
        footer={<Button label="Keep lobby" variant="ghost" onPress={() => setConfirmCancel(false)} />}
      >
        <Text style={styles.sheetText}>
          Other players will not be able to join. You can make a new game at any time.
        </Text>
        <Button label="Yes, cancel game" variant="danger" onPress={() => void cancelGame()} />
      </Sheet>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  center: {
    paddingBottom: spacing.xl,
  },
  loadingText: {
    fontFamily: fonts.body,
    color: colors.inkSoft,
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
    paddingVertical: spacing.xxl,
  },
  cardLabel: {
    fontFamily: fonts.body,
    color: colors.zambezi,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    marginBottom: spacing.sm,
  },
  code: {
    fontFamily: fonts.mono,
    color: colors.ink,
    fontSize: 40,
    lineHeight: 46,
    letterSpacing: 10,
    textAlign: 'center',
    marginTop: spacing.xs,
  },
  link: {
    fontFamily: fonts.body,
    color: colors.zambezi,
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
    marginTop: spacing.sm,
  },
  shareButton: {
    marginTop: spacing.md,
  },
  note: {
    fontFamily: fonts.body,
    color: colors.inkSoft,
    fontSize: 13,
    lineHeight: 18,
    marginTop: spacing.sm,
  },
  expiry: {
    fontFamily: fonts.body,
    color: colors.marigoldDeep,
    fontSize: 13,
    lineHeight: 18,
    marginTop: spacing.sm,
    textAlign: 'center',
  },
  seatList: {
    gap: spacing.sm,
  },
  seatRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  seatAvatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  seatAvatarOn: {
    backgroundColor: colors.zambezi,
  },
  seatAvatarOff: {
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.outline,
  },
  seatAvatarText: {
    fontFamily: fonts.display,
    fontSize: 20,
    lineHeight: 24,
  },
  seatAvatarTextOn: {
    color: colors.onZambezi,
  },
  seatAvatarTextOff: {
    color: colors.inkSoft,
  },
  seatText: {
    flex: 1,
    minWidth: 0,
  },
  seatName: {
    fontFamily: fonts.body,
    color: colors.ink,
    fontSize: 16,
    lineHeight: 21,
  },
  seatDetail: {
    fontFamily: fonts.body,
    color: colors.inkSoft,
    fontSize: 12,
    lineHeight: 16,
    marginTop: 1,
  },
  cancelButton: {
    marginTop: spacing.md,
  },
  errorTitle: {
    fontFamily: fonts.display,
    color: colors.ink,
    fontSize: 24,
    lineHeight: 28,
  },
  errorActions: {
    marginTop: spacing.md,
    gap: spacing.sm,
  },
  errorText: {
    fontFamily: fonts.body,
    color: colors.terracotta,
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
  },
  noticeText: {
    fontFamily: fonts.body,
    color: colors.inkSoft,
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
  },
  sheetText: {
    fontFamily: fonts.body,
    color: colors.ink,
    fontSize: 15,
    lineHeight: 22,
    marginBottom: spacing.md,
  },
});
