import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AppScreen } from '@/components/AppScreen';
import { BottomTabs } from '@/components/BottomTabs';
import { ListRow } from '@/components/ListRow';
import { LexiconUpdateCard } from '@/components/LexiconUpdateCard';
import { Card } from '@/components/ui';
import { useAuthSession } from '@/lib/auth';
import { updateSettings, useSettings } from '@/lib/settings';
import { colors, fonts, spacing } from '@/theme/theme';

function Toggle({
  value,
  onValueChange,
  label,
  hint,
}: {
  value: boolean;
  onValueChange: (value: boolean) => void;
  label: string;
  hint?: string;
}) {
  return (
    <Pressable
      onPress={() => onValueChange(!value)}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ checked: value }}
      hitSlop={6}
      style={[styles.track, value ? styles.trackOn : styles.trackOff]}
    >
      <View style={[styles.thumb, value ? styles.thumbOn : styles.thumbOff]} />
    </Pressable>
  );
}

function SwitchRow({
  title,
  detail,
  value,
  onValueChange,
  first = false,
}: {
  title: string;
  detail?: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  first?: boolean;
}) {
  return (
    <View style={[styles.switchRow, !first && styles.switchRowDivider]}>
      <View style={styles.switchText}>
        <Text style={styles.switchTitle}>{title}</Text>
        {detail ? <Text style={styles.switchDetail}>{detail}</Text> : null}
      </View>
      <Toggle value={value} onValueChange={onValueChange} label={title} hint={detail} />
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
          first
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

      {session?.user.is_anonymous ? (
        <Card>
          <Text style={styles.sectionLabel}>Guest account</Text>
          <Text style={styles.guestText}>
            You play online as a guest. If you delete the app or lose this phone, your online games and progress are
            gone. Add an email to keep them.
          </Text>
        </Card>
      ) : null}

      <Card style={styles.linksCard}>
        <ListRow iconName="help" title="How to Play" detail="One-minute tour" onPress={() => router.push('/how-to-play')} />
        <ListRow
          iconName="cloud"
          title="Your account"
          detail={session ? `Signed in as ${session.user.email ?? 'your account'}` : 'Sign in or sign up with email, or play as guest'}
          onPress={() => router.push('/sign-in')}
        />
        <ListRow
          iconName="info"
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
    fontFamily: fonts.display,
    color: colors.zambezi,
    fontSize: 20,
    lineHeight: 24,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    marginBottom: spacing.xs,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    minHeight: 54,
  },
  switchRowDivider: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.md,
    marginTop: 2,
  },
  switchText: {
    flex: 1,
    paddingRight: spacing.md,
  },
  switchTitle: {
    fontFamily: fonts.body,
    color: colors.ink,
    fontSize: 16,
    lineHeight: 22,
  },
  switchDetail: {
    fontFamily: fonts.body,
    color: colors.inkSoft,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 2,
  },
  track: {
    width: 56,
    height: 32,
    borderRadius: 16,
    borderWidth: 2,
    paddingHorizontal: 3,
    justifyContent: 'center',
  },
  trackOn: {
    backgroundColor: colors.zambezi,
    borderColor: colors.zambeziDeep,
    alignItems: 'flex-end',
  },
  trackOff: {
    backgroundColor: colors.surfaceHigh,
    borderColor: colors.border,
    alignItems: 'flex-start',
  },
  thumb: {
    width: 20,
    height: 20,
    borderRadius: 10,
  },
  thumbOn: {
    backgroundColor: colors.marigold,
  },
  thumbOff: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  linksCard: {
    paddingVertical: spacing.xs,
  },
  guestText: {
    fontFamily: fonts.body,
    color: colors.inkSoft,
    fontSize: 13,
    lineHeight: 19,
  },
});
