import { StyleSheet, Switch, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AppScreen } from '@/components/AppScreen';
import { BottomTabs } from '@/components/BottomTabs';
import { ListRow } from '@/components/ListRow';
import { LexiconUpdateCard } from '@/components/LexiconUpdateCard';
import { Card } from '@/components/ui';
import { useAuthSession } from '@/lib/auth';
import { updateSettings, useSettings } from '@/lib/settings';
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
      <View style={styles.switchTouch}>
        <Switch
          value={value}
          onValueChange={onValueChange}
          trackColor={{ false: '#A9C4B8', true: colors.accent }}
          thumbColor={colors.surface}
          accessibilityLabel={title}
          accessibilityHint={detail}
        />
      </View>
    </View>
  );
}

/** S-26 Settings: play options persist on this device. */
export default function SettingsScreen() {
  const router = useRouter();
  const settings = useSettings();
  const { session } = useAuthSession();

  return (
    <AppScreen title="Settings" subtitle="Play options and word list" showBack={false} tabs={<BottomTabs active="settings" />}>
      <Card>
        <Text style={styles.sectionLabel}>Play</Text>
        <SwitchRow
          title="Sound effects"
          detail="Short tones for place, submit and errors (web preview in this build)"
          value={settings.soundEffects}
          onValueChange={(value) => void updateSettings({ soundEffects: value })}
        />
        <SwitchRow
          title="Haptics"
          detail="Light taps on place and submit (phones)"
          value={settings.haptics}
          onValueChange={(value) => void updateSettings({ haptics: value })}
        />
        <SwitchRow
          title="Quick pass mode"
          detail="Skip the handoff screen and continue after the post-play card"
          value={settings.quickPass}
          onValueChange={(value) => void updateSettings({ quickPass: value })}
        />
        <SwitchRow
          title="Score preview"
          detail="Show points for the current placement before you submit. Off by default."
          value={settings.scorePreview}
          onValueChange={(value) => void updateSettings({ scorePreview: value })}
        />
      </Card>

      <LexiconUpdateCard />

      <Card style={styles.linksCard}>
        <ListRow icon="?" title="How to Play" detail="One-minute tour" onPress={() => router.push('/how-to-play')} />
        <ListRow
          icon="☁"
          title="Your account"
          detail={session ? `Signed in as ${session.user.email ?? 'your account'}` : 'Sign in or sign up with email, or play as guest'}
          onPress={() => router.push('/sign-in')}
        />
        <ListRow
          icon="i"
          title="About / Licences"
          detail="Versions, attribution and Shonaland"
          onPress={() => router.push('/about')}
          last
        />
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
  switchTouch: {
    minWidth: 56,
    minHeight: 44,
    alignItems: 'flex-end',
    justifyContent: 'center',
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
