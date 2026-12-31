import { StyleSheet, Text } from 'react-native';
import { useRouter } from 'expo-router';
import { OptionButton, Sheet } from '@/components/ui';
import { OverlayBackground } from '@/components/OverlayBackground';
import { colors, fonts, spacing } from '@/theme/theme';

/** S-14 Pause Menu shell with large white option rows. */
export default function PauseScreen() {
  const router = useRouter();
  return (
    <OverlayBackground>
      <Sheet
        onClose={() => router.back()}
        title="Paused"
        subtitle="Pass & Play · Turn 3 · 2 players"
        footer={<Text style={styles.note}>The playable turn loop arrives in Phase 6.</Text>}
      >
        <OptionButton icon="▶" label="Resume" onPress={() => router.back()} />
        <OptionButton
          icon="◎"
          label="Tiles Remaining"
          detail="62 tiles in the bag"
          onPress={() => router.push('/tiles-remaining')}
        />
        <OptionButton icon="⇄" label="Exchange tiles" onPress={() => router.push('/exchange')} />
        <OptionButton icon="?" label="How to Play" onPress={() => router.push('/how-to-play')} />
        <OptionButton icon="⚙" label="Settings" onPress={() => router.push('/settings')} />
        <OptionButton
          icon="✕"
          label="Abandon game"
          destructive
          onPress={() => router.replace('/home')}
          style={styles.last}
        />
      </Sheet>
    </OverlayBackground>
  );
}

const styles = StyleSheet.create({
  last: {
    marginBottom: 0,
  },
  note: {
    fontFamily: fonts.body,
    color: colors.inkSoft,
    fontSize: 12,
    lineHeight: 17,
    textAlign: 'center',
    paddingTop: spacing.xs,
  },
});
