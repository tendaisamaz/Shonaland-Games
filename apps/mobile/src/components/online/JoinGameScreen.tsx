import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AppScreen } from '@/components/AppScreen';
import { Button, Card } from '@/components/ui';
import { joinOnlineGame, previewOnlineGame, type InvitePreview } from '@/lib/online';
import {
  OFFLINE_ACTION_COPY,
  isValidInviteCode,
  normaliseInviteCode,
  onlineErrorCopy,
} from '@/lib/online-core';
import { colors, fonts, radii, spacing } from '@/theme/theme';

interface JoinGameScreenProps {
  initialCode?: string;
  autoPreview?: boolean;
}

function hostName(preview: InvitePreview): string {
  const host = preview.players.find((player) => player.is_host) ?? preview.players[0];
  return host?.display_name ?? 'Host';
}

/** S-10 Join with Code: enter or arrive with a code, preview the host and seats, then join. */
export function JoinGameScreen({ initialCode, autoPreview = false }: JoinGameScreenProps) {
  const router = useRouter();
  const initial = normaliseInviteCode(initialCode ?? '');
  const [code, setCode] = useState(initial);
  const [name, setName] = useState('');
  const [preview, setPreview] = useState<InvitePreview | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const autoRan = useRef(false);

  const findGame = async (rawCode = code) => {
    if (previewing || joining) return;
    const clean = normaliseInviteCode(rawCode);
    setCode(clean);
    if (!isValidInviteCode(clean)) {
      setError('Enter the 6-character code.');
      setPreview(null);
      return;
    }
    setError(null);
    setPreviewing(true);
    const result = await previewOnlineGame(clean);
    setPreviewing(false);
    if (!result.ok) {
      setPreview(null);
      setError(result.offline ? OFFLINE_ACTION_COPY : onlineErrorCopy(result.error));
      return;
    }
    setPreview(result.data);
  };

  useEffect(() => {
    if (!autoPreview || autoRan.current) return;
    autoRan.current = true;
    if (isValidInviteCode(initial)) void findGame(initial);
    else setError('Enter the 6-character code.');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openGame = (gameId: string, status: string) => {
    if (status === 'active' || status === 'finished') {
      router.replace({ pathname: '/game', params: { gameId } });
    } else {
      router.replace({ pathname: '/lobby', params: { gameId } });
    }
  };

  const joinGame = async () => {
    if (!preview || joining || previewing) return;
    if (preview.joined) {
      openGame(preview.game.id, preview.game.status);
      return;
    }
    setJoining(true);
    setError(null);
    const trimmed = name.trim();
    const result = await joinOnlineGame(preview.game.invite_code, trimmed.length > 0 ? trimmed : undefined);
    setJoining(false);
    if (!result.ok) {
      setError(result.offline ? OFFLINE_ACTION_COPY : onlineErrorCopy(result.error));
      return;
    }
    openGame(result.data.game.id, result.data.game.status);
  };

  const seatsFilled = preview?.players.length ?? 0;

  return (
    <AppScreen title="Join with Code" subtitle="Enter a friend's code" contentStyle={styles.content}>
      <Card>
        <Text style={styles.cardLabel}>6-character code</Text>
        <TextInput
          value={code}
          onChangeText={(value) => {
            setCode(normaliseInviteCode(value));
            setError(null);
          }}
          placeholder="ABCDEF"
          placeholderTextColor={colors.inkSoft}
          style={styles.codeInput}
          accessibilityLabel="Invite code"
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={6}
          returnKeyType="search"
          onSubmitEditing={() => void findGame()}
        />
        <Button
          label={previewing ? 'Looking for game…' : preview ? 'Check another code' : 'Find game'}
          variant={preview ? 'secondary' : 'primary'}
          disabled={previewing || joining}
          onPress={() => void findGame()}
          style={styles.findButton}
        />
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </Card>

      {preview ? (
        <Card>
          <Text style={styles.cardLabel}>Game preview</Text>
          <Text style={styles.title}>Host: {hostName(preview)}</Text>
          <Text style={styles.detail}>
            {seatsFilled} of {preview.game.seat_count} seats filled
          </Text>
          <View style={styles.seatList}>
            {Array.from({ length: preview.game.seat_count }, (_, index) => index + 1).map((seat) => {
              const player = preview.players.find((item) => item.seat === seat);
              return (
                <View key={seat} style={styles.seatRow}>
                  <View style={[styles.seatDot, player ? styles.seatDotOn : styles.seatDotOff]}>
                    <Text style={[styles.seatDotText, player ? styles.seatDotTextOn : styles.seatDotTextOff]}>
                      {seat}
                    </Text>
                  </View>
                  <Text style={styles.seatName}>
                    {player ? `${player.display_name}${player.is_host ? ' (Host)' : ''}` : 'Open seat'}
                  </Text>
                </View>
              );
            })}
          </View>
          <Text style={styles.note}>
            Boosts: {preview.game.show_boosts === false ? 'Off' : 'On'}. Word check before submit:{' '}
            {preview.game.show_validity === false ? 'Off' : 'On'}.
          </Text>

          {!preview.joined ? (
            <>
              <Text style={styles.nameLabel}>Your name</Text>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="Player"
                placeholderTextColor={colors.inkSoft}
                style={styles.nameInput}
                accessibilityLabel="Your name"
                autoCorrect={false}
                maxLength={24}
                returnKeyType="done"
              />
              <Text style={styles.note}>Leave it blank to use your saved name or "Player".</Text>
            </>
          ) : null}

          <Button
            label={
              preview.joined
                ? preview.game.status === 'lobby'
                  ? 'Open lobby'
                  : 'Open game'
                : joining
                  ? 'Joining…'
                  : 'Join game'
            }
            variant="amber"
            size="lg"
            disabled={joining || previewing}
            onPress={() => void joinGame()}
            style={styles.joinButton}
          />
        </Card>
      ) : null}

      <Text style={styles.footNote}>
        A friend opens this link to land on this screen with the code filled in.
      </Text>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingBottom: spacing.xl,
    gap: spacing.md,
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
  codeInput: {
    backgroundColor: colors.surfaceLow,
    borderRadius: radii.card,
    borderWidth: 2,
    borderColor: colors.border,
    paddingHorizontal: spacing.lg,
    minHeight: 58,
    color: colors.ink,
    fontFamily: fonts.mono,
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: 8,
    textAlign: 'center',
    textTransform: 'uppercase',
  },
  findButton: {
    marginTop: spacing.md,
  },
  title: {
    fontFamily: fonts.display,
    color: colors.ink,
    fontSize: 24,
    lineHeight: 28,
  },
  detail: {
    fontFamily: fonts.body,
    color: colors.inkSoft,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 2,
  },
  seatList: {
    marginTop: spacing.md,
    gap: spacing.sm,
  },
  seatRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  seatDot: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  seatDotOn: {
    backgroundColor: colors.zambezi,
  },
  seatDotOff: {
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.outline,
  },
  seatDotText: {
    fontFamily: fonts.display,
    fontSize: 15,
    lineHeight: 18,
  },
  seatDotTextOn: {
    color: colors.onZambezi,
  },
  seatDotTextOff: {
    color: colors.inkSoft,
  },
  seatName: {
    fontFamily: fonts.body,
    color: colors.ink,
    fontSize: 15,
    lineHeight: 20,
  },
  note: {
    fontFamily: fonts.body,
    color: colors.inkSoft,
    fontSize: 13,
    lineHeight: 18,
    marginTop: spacing.sm,
  },
  nameLabel: {
    fontFamily: fonts.body,
    color: colors.zambezi,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    marginTop: spacing.md,
  },
  nameInput: {
    marginTop: spacing.sm,
    backgroundColor: colors.surfaceLow,
    borderRadius: radii.pill,
    borderWidth: 2,
    borderColor: colors.border,
    paddingHorizontal: spacing.lg,
    minHeight: 46,
    color: colors.ink,
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 21,
  },
  joinButton: {
    marginTop: spacing.md,
  },
  error: {
    fontFamily: fonts.body,
    color: colors.terracotta,
    fontSize: 13,
    lineHeight: 18,
    marginTop: spacing.sm,
  },
  footNote: {
    fontFamily: fonts.body,
    color: colors.inkSoft,
    fontSize: 12,
    lineHeight: 17,
    textAlign: 'center',
    paddingHorizontal: spacing.md,
  },
});
