import { useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AppScreen } from '@/components/AppScreen';
import { Button, Card } from '@/components/ui';
import { colors, spacing, type as typography } from '@/theme/theme';

/** S-36 Ad Consent shell. Google UMP wiring arrives with ads in Phase 10. */
export default function ConsentScreen() {
  const router = useRouter();
  const [personalised, setPersonalised] = useState(false);
  const [diagnostics, setDiagnostics] = useState(false);

  const row = (title: string, detail: string, value: boolean, onChange: (next: boolean) => void) => (
    <View style={styles.row}>
      <View style={styles.textWrap}>
        <Text style={[typography.body, styles.rowTitle]}>{title}</Text>
        <Text style={typography.small}>{detail}</Text>
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ false: '#A9C4B8', true: colors.accent }}
        thumbColor={colors.surface}
        accessibilityLabel={title}
      />
    </View>
  );

  return (
    <AppScreen title="Ad privacy" subtitle="Your choices before any video ad">
      <Card>
        <Text style={typography.bodySoft}>
          Shona Word Wars shows optional rewarded videos only when you choose a boost that offers one. You can always
          use tokens instead. No videos play in local play unless you ask for one.
        </Text>
      </Card>

      <Card>
        {row(
          'Personalised ads',
          'Off by default. Turn on to allow ads based on your interests.',
          personalised,
          setPersonalised,
        )}
        {row(
          'Diagnostics',
          'Help improve the app with anonymous crash and usage data.',
          diagnostics,
          setDiagnostics,
        )}
      </Card>

      <Button label="Save choices" onPress={() => router.back()} />
      <Text style={[typography.caption, styles.note]}>
        This screen is a shell. Full consent settings and the Google UMP flow arrive with ads in Phase 10.
      </Text>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    minHeight: 56,
  },
  textWrap: {
    flex: 1,
    paddingRight: spacing.md,
  },
  rowTitle: {
    fontWeight: '700',
  },
  note: {
    textAlign: 'center',
    color: 'rgba(255,255,255,0.84)',
    fontWeight: '600',
  },
});
