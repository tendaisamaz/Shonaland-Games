import { useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AppScreen } from '@/components/AppScreen';
import { Button, Card } from '@/components/ui';
import { colors, fonts, spacing, type as typography } from '@/theme/theme';

/** S-36 Ad Consent shell. Google UMP wiring arrives with ads in Phase 10. */
export default function ConsentScreen() {
  const router = useRouter();
  const [personalised, setPersonalised] = useState(false);
  const [diagnostics, setDiagnostics] = useState(false);

  const row = (
    title: string,
    detail: string,
    value: boolean,
    onChange: (next: boolean) => void,
    divided = false,
  ) => (
    <View style={[styles.row, divided && styles.rowDivided]}>
      <View style={styles.textWrap}>
        <Text style={styles.rowTitle}>{title}</Text>
        <Text style={typography.bodyMd}>{detail}</Text>
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ false: colors.surfaceHighest, true: colors.zambezi }}
        thumbColor={colors.surface}
        accessibilityLabel={title}
      />
    </View>
  );

  return (
    <AppScreen title="Ad privacy" subtitle="Your choices before any video ad">
      <Card>
        <Text style={typography.bodyLg}>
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
          true,
        )}
      </Card>

      <Button label="Save choices" onPress={() => router.back()} />
      <Text style={styles.note}>
        This screen is a shell. Full consent settings and the Google UMP flow arrive with ads in Phase 10.
      </Text>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    minHeight: 56,
  },
  rowDivided: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.md,
  },
  textWrap: {
    flex: 1,
  },
  rowTitle: {
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 22,
    color: colors.ink,
    marginBottom: 2,
  },
  note: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 19,
    color: colors.inkSoft,
    textAlign: 'center',
    paddingHorizontal: spacing.md,
  },
});
