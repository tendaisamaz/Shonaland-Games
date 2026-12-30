import { useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AppScreen } from '@/components/AppScreen';
import { ListRow } from '@/components/ListRow';
import { LexiconUpdateCard } from '@/components/LexiconUpdateCard';
import { Card } from '@/components/ui';
import { colors, spacing } from '@/theme/theme';

function SwitchRow({
  title,
  detail,
  value,
  onValueChange,
}: {
  title: string;
  detail?: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
}) {
  return (
    <View style={styles.switchRow}>
      <View style={styles.switchText}>
        <Text style={styles.switchTitle}>{title}</Text>
        {detail ? <Text style={styles.switchDetail}>{detail}</Text> : null}
      </View>
      <Switch
        value={value}
        onValueChange={onValueChange}
        trackColor={{ false: '#A9C4B8', true: colors.accent }}
        thumbColor={colors.surface}
        accessibilityLabel={title}
      />
    </View>
  );
}

/** S-26 Settings shell. Version display and update check are live; the rest stores in a later phase. */
export default function SettingsScreen() {
  const router = useRouter();
  const [sound, setSound] = useState(true);
  const [haptics, setHaptics] = useState(true);
  const [quickPass, setQuickPass] = useState(false);

  return (
    <AppScreen title="Settings" subtitle="Play options and word list">
      <Card>
        <Text style={styles.sectionLabel}>Play</Text>
        <SwitchRow title="Sound effects" detail="Short clicks and drops" value={sound} onValueChange={setSound} />
        <SwitchRow title="Haptics" detail="Light taps on place and submit" value={haptics} onValueChange={setHaptics} />
        <SwitchRow
          title="Quick pass mode"
          detail="Skip the handoff screen between players"
          value={quickPass}
          onValueChange={setQuickPass}
        />
      </Card>

      <LexiconUpdateCard />

      <Card style={styles.linksCard}>
        <ListRow icon="?" title="How to Play" detail="One-minute tour" onPress={() => router.push('/how-to-play')} />
        <ListRow icon="✦" title="Wallet" detail="Tokens and earn rules" onPress={() => router.push('/wallet')} />
        <ListRow
          icon="◉"
          title="Ad privacy choices"
          detail="Consent choices before video ads"
          onPress={() => router.push('/consent')}
        />
        <ListRow icon="i" title="About / Licences" detail="Versions, attribution and Shonaland" onPress={() => router.push('/about')} last />
      </Card>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  sectionLabel: {
    color: colors.accentDark,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '900',
    letterSpacing: 0.9,
    textTransform: 'uppercase',
    marginBottom: spacing.xs,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    minHeight: 54,
  },
  switchText: {
    flex: 1,
    paddingRight: spacing.md,
  },
  switchTitle: {
    color: colors.ink,
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '800',
  },
  switchDetail: {
    color: colors.inkSoft,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
    marginTop: 2,
  },
  linksCard: {
    paddingVertical: spacing.xs,
  },
});
