import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AppScreen } from '@/components/AppScreen';
import { ChevronRibbon } from '@/components/ChevronRibbon';
import { Button, Card } from '@/components/ui';
import { createOnlineGame } from '@/lib/online';
import { OFFLINE_ACTION_COPY, onlineErrorCopy } from '@/lib/online-core';
import { colors, fonts, radii, spacing } from '@/theme/theme';

const SEAT_OPTIONS: Array<{ seats: number; label: string; detail: string }> = [
  { seats: 2, label: '2 seats', detail: 'You and 1 friend' },
  { seats: 3, label: '3 seats', detail: 'You and 2 friends' },
  { seats: 4, label: '4 seats', detail: 'You and 3 friends' },
];

function Band({ label, tone }: { label: string; tone: string }) {
  return (
    <View style={[styles.band, { backgroundColor: tone }]}>
      <Text style={styles.bandText}>{label}</Text>
      <ChevronRibbon style={styles.bandRibbon} height={9} opacity={0.34} />
    </View>
  );
}

/** S-08 Online Game Setup: choose seats and create a lobby, then share the code. */
export default function OnlineSetupScreen() {
  const router = useRouter();
  const [seats, setSeats] = useState(2);
  const [showValidity, setShowValidity] = useState(true);
  const [boostsOn, setBoostsOn] = useState(true);
  const [name, setName] = useState('');
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const createGame = async () => {
    if (creating) return;
    setCreating(true);
    setError(null);
    const trimmed = name.trim();
    const result = await createOnlineGame(seats, trimmed.length > 0 ? trimmed : undefined, showValidity, boostsOn);
    if (!result.ok) {
      setError(result.offline ? OFFLINE_ACTION_COPY : onlineErrorCopy(result.error));
      setCreating(false);
      return;
    }
    setCreating(false);
    router.replace({ pathname: '/lobby', params: { gameId: result.data.game.id } });
  };

  const selected = SEAT_OPTIONS.find((option) => option.seats === seats) ?? SEAT_OPTIONS[0];

  return (
    <AppScreen
      title="Friend Game"
      subtitle="Play online with a code"
      contentStyle={styles.content}
      footer={
        <View style={styles.dock}>
          <Text style={styles.footerHint}>{selected.label} · {selected.detail}</Text>
          <Button
            label="Create game"
            variant="amber"
            size="lg"
            disabled={creating}
            onPress={() => void createGame()}
            style={styles.createButton}
          />
        </View>
      }
    >
      <Band label="Seats" tone={colors.zambezi} />
      <Card>
        <Text style={styles.cardLabel}>How many players?</Text>
        <View style={styles.seatRow}>
          {SEAT_OPTIONS.map((option) => {
            const active = seats === option.seats;
            return (
              <Pressable
                key={option.seats}
                onPress={() => setSeats(option.seats)}
                accessibilityRole="button"
                accessibilityLabel={option.label}
                accessibilityState={{ selected: active }}
                style={[styles.seatButton, active && styles.seatButtonActive]}
              >
                <Text style={[styles.seatNumber, active && styles.seatNumberActive]}>{option.seats}</Text>
                <Text style={[styles.seatCap, active && styles.seatCapActive]}>seats</Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={styles.note}>{selected.detail}. The game starts when every seat is full, or when you tap Start with at least 2 players.</Text>
      </Card>

      <Band label="Boosts" tone={colors.zambezi} />
      <Card>
        <Text style={styles.cardLabel}>Allow boosts in this game</Text>
        <View style={styles.seatRow}>
          {([true, false] as const).map((value) => {
            const active = boostsOn === value;
            return (
              <Pressable
                key={String(value)}
                onPress={() => setBoostsOn(value)}
                accessibilityRole="button"
                accessibilityLabel={value ? 'Boosts on' : 'Boosts off'}
                accessibilityState={{ selected: active }}
                style={[styles.seatButton, active && styles.seatButtonActive]}
              >
                <Text style={[styles.seatNumber, active && styles.seatNumberActive]}>{value ? 'On' : 'Off'}</Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={styles.note}>
          {boostsOn
            ? 'On: players can use Hint, Quick Word, Word Spy and Swap a Tile on their turn.'
            : 'Off: no player can use boosts in this game.'}{' '}
          This applies to every player and cannot change after the start.
        </Text>
      </Card>

      <Band label="Word Check" tone={colors.zambezi} />
      <Card>
        <Text style={styles.cardLabel}>Show word validity before submitting</Text>
        <View style={styles.seatRow}>
          {([true, false] as const).map((value) => {
            const active = showValidity === value;
            return (
              <Pressable
                key={String(value)}
                onPress={() => setShowValidity(value)}
                accessibilityRole="button"
                accessibilityLabel={value ? 'Word check on' : 'Word check off'}
                accessibilityState={{ selected: active }}
                style={[styles.seatButton, active && styles.seatButtonActive]}
              >
                <Text style={[styles.seatNumber, active && styles.seatNumberActive]}>{value ? 'On' : 'Off'}</Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={styles.note}>
          {showValidity
            ? 'On: players see points and green or red hints while they place tiles.'
            : 'Off: players see only the points while they place tiles. The word check runs on submit.'}{' '}
          This applies to every player and cannot change after the start.
        </Text>
      </Card>

      <Band label="Your Name" tone={colors.terracotta} />
      <Card>
        <Text style={styles.cardLabel}>Name other players will see</Text>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Player"
          placeholderTextColor={colors.inkSoft}
          style={styles.input}
          accessibilityLabel="Your name"
          autoCorrect={false}
          maxLength={24}
          returnKeyType="done"
        />
        <Text style={styles.note}>Leave it blank to use your saved name or "Player".</Text>
      </Card>

      <Card>
        <Text style={styles.cardLabel}>Online rules</Text>
        <Text style={styles.note}>Every player gets the same board, tile bag and boost uses.</Text>
        <Text style={styles.note}>
          Online play makes a guest account for you with no form. Add an email later to keep your games.
        </Text>
      </Card>

      {error ? <Text style={styles.error}>{error}</Text> : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: 0,
    paddingBottom: spacing.xl,
    gap: spacing.md,
  },
  band: {
    paddingVertical: spacing.sm,
    paddingBottom: spacing.sm + 4,
    alignItems: 'center',
    position: 'relative',
    overflow: 'hidden',
  },
  bandRibbon: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  bandText: {
    fontFamily: fonts.display,
    color: colors.onZambezi,
    fontSize: 20,
    lineHeight: 24,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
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
  seatRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  seatButton: {
    flex: 1,
    minHeight: 64,
    borderRadius: radii.card,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xs,
  },
  seatButtonActive: {
    backgroundColor: colors.zambezi,
    borderColor: colors.zambeziDeep,
  },
  seatNumber: {
    fontFamily: fonts.display,
    color: colors.ink,
    fontSize: 26,
    lineHeight: 30,
  },
  seatNumberActive: {
    color: colors.onZambezi,
  },
  seatCap: {
    fontFamily: fonts.body,
    color: colors.inkSoft,
    fontSize: 12,
    lineHeight: 15,
  },
  seatCapActive: {
    color: colors.zambeziSoft,
  },
  input: {
    backgroundColor: colors.surfaceLow,
    borderRadius: radii.pill,
    borderWidth: 2,
    borderColor: colors.border,
    paddingHorizontal: spacing.lg,
    minHeight: 48,
    color: colors.ink,
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 21,
  },
  note: {
    fontFamily: fonts.body,
    color: colors.inkSoft,
    fontSize: 13,
    lineHeight: 18,
    marginTop: spacing.sm,
  },
  error: {
    fontFamily: fonts.body,
    color: colors.terracotta,
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
    paddingHorizontal: spacing.lg,
  },
  dock: {
    backgroundColor: colors.surface,
    borderTopWidth: 2,
    borderTopColor: colors.border,
    marginHorizontal: -spacing.lg,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    alignItems: 'center',
    gap: spacing.sm,
  },
  footerHint: {
    fontFamily: fonts.body,
    color: colors.inkSoft,
    fontSize: 12,
    lineHeight: 16,
    textAlign: 'center',
  },
  createButton: {
    alignSelf: 'stretch',
  },
});
