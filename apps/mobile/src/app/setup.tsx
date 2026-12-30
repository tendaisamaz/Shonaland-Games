import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { AppScreen } from '@/components/AppScreen';
import { Button, Card } from '@/components/ui';
import { colors, radii, spacing, type as typography } from '@/theme/theme';

/** S-07 Local Game Setup shell. Player editing and start-game wiring arrive in Phase 6. */
export default function SetupScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ mode?: string }>();
  const isBot = params.mode === 'bot';
  const [playerCount, setPlayerCount] = useState(2);

  return (
    <AppScreen
      title={isBot ? 'Play vs Bot' : 'Pass & Play'}
      subtitle="Local game setup"
    >
      <Card>
        <Text style={typography.label}>Players</Text>
        <View style={styles.countRow}>
          {[2, 3, 4].map((count) => {
            const active = count === playerCount;
            return (
              <Pressable
                key={count}
                onPress={() => setPlayerCount(count)}
                accessibilityRole="button"
                accessibilityLabel={`${count} players`}
                accessibilityState={{ selected: active }}
                style={[styles.countButton, active && styles.countActive]}
              >
                <Text style={[styles.countNumber, active && styles.countNumberActive]}>{count}</Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.players}>
          {Array.from({ length: playerCount }, (_, index) => (
            <View key={index} style={styles.playerRow}>
              <View style={styles.playerDot} />
              <View style={styles.playerText}>
                <Text style={[typography.body, styles.playerName]}>
                  {index === 0 ? 'Player 1 (you)' : index === 1 && isBot ? 'Bot' : `Player ${index + 1}`}
                </Text>
                <Text style={typography.caption}>
                  {index === 1 && isBot ? 'Medium difficulty · arrives in Phase 9' : 'Name and bot settings arrive next'}
                </Text>
              </View>
            </View>
          ))}
        </View>
      </Card>

      <Card style={styles.noteCard}>
        <Text style={[typography.body, styles.noteTitle]}>Game shell only</Text>
        <Text style={typography.small}>
          The setup controls and the playable board loop arrive in Phase 6. Open the board screen to see the visual
          system with sample tiles.
        </Text>
      </Card>

      <View style={styles.actions}>
        <Button label="Preview the board" onPress={() => router.push('/game')} />
        <Button label="Back to modes" variant="secondary" onPress={() => router.back()} />
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  countRow: {
    flexDirection: 'row',
    marginTop: spacing.sm,
    marginBottom: spacing.lg,
  },
  countButton: {
    width: 54,
    height: 48,
    borderRadius: radii.button,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.sm,
  },
  countActive: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  countNumber: {
    fontSize: 19,
    fontWeight: '800',
    color: colors.inkSoft,
  },
  countNumberActive: {
    color: colors.white,
  },
  players: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.sm,
  },
  playerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm,
  },
  playerDot: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.accentSoft,
    borderWidth: 2,
    borderColor: colors.surface,
    marginRight: spacing.md,
  },
  playerText: {
    flex: 1,
  },
  playerName: {
    fontWeight: '700',
  },
  noteCard: {
    backgroundColor: colors.surfaceAlt,
  },
  noteTitle: {
    fontWeight: '800',
    marginBottom: spacing.xs,
  },
  actions: {
    gap: spacing.sm,
  },
});
