import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button, Card } from '@/components/ui';
import { APP_VERSION, BUNDLED_LEXICON } from '@/constants/lexicon';
import { useLexiconUpdate } from '@/hooks/useLexiconUpdate';
import { colors, radii, spacing, type as typography } from '@/theme/theme';

/** Shared word-list version block for Settings and About. */
export function LexiconUpdateCard() {
  const { state, checkNow } = useLexiconUpdate();
  const [installNote, setInstallNote] = useState('');

  const checking = state.status === 'checking';
  const messageColor =
    state.status === 'compatible' || state.status === 'up-to-date'
      ? colors.accentDark
      : state.status === 'breaking'
        ? colors.warn
        : state.status === 'error' || state.status === 'invalid'
          ? colors.danger
          : colors.muted;

  return (
    <Card>
      <Text style={styles.label}>Word list</Text>
      <View style={styles.row}>
        <Text style={typography.bodySoft}>Bundled version</Text>
        <Text style={styles.value}>{BUNDLED_LEXICON.version}</Text>
      </View>
      <View style={styles.row}>
        <Text style={typography.bodySoft}>Tile set</Text>
        <Text style={styles.value}>{BUNDLED_LEXICON.tileSetVersion}</Text>
      </View>
      <View style={styles.row}>
        <Text style={typography.bodySoft}>Words</Text>
        <Text style={styles.value}>{BUNDLED_LEXICON.wordCount.toLocaleString('en-US')}</Text>
      </View>
      <View style={styles.row}>
        <Text style={typography.bodySoft}>App version</Text>
        <Text style={styles.value}>{APP_VERSION}</Text>
      </View>

      <Text style={[typography.caption, styles.draftNote]}>
        Draft word list: curator review and the v1 licence read are still pending.
      </Text>

      <Button
        label={checking ? 'Checking…' : 'Check for updates'}
        variant="secondary"
        size="sm"
        disabled={checking}
        onPress={() => {
          setInstallNote('');
          void checkNow();
        }}
        style={styles.button}
      />

      {state.message ? (
        <Text style={[typography.small, styles.message, { color: messageColor }]}>{state.message}</Text>
      ) : null}

      {state.status === 'compatible' && state.availableVersion ? (
        <View style={styles.offer}>
          <Text style={[typography.body, styles.offerTitle]}>Update available: {state.availableVersion}</Text>
          <Text style={[typography.small, styles.offerText]}>
            This is a compatible word-list update. The tile set stays the same.
          </Text>
          <Button
            label="Update word list"
            size="sm"
            onPress={() =>
              setInstallNote('Download will connect when the mobile lexicon store adapter is added.')
            }
            style={styles.button}
          />
          {installNote ? <Text style={[typography.caption, styles.installNote]}>{installNote}</Text> : null}
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  label: {
    color: colors.accentDark,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '900',
    letterSpacing: 0.9,
    textTransform: 'uppercase',
    marginBottom: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 5,
  },
  value: {
    color: colors.ink,
    fontWeight: '900',
    fontSize: 14,
  },
  draftNote: {
    marginTop: spacing.sm,
    backgroundColor: colors.warnSoft,
    color: '#7A4A12',
    fontWeight: '700',
    borderRadius: radii.tiny,
    paddingHorizontal: spacing.sm,
    paddingVertical: 7,
    overflow: 'hidden',
  },
  button: {
    marginTop: spacing.md,
  },
  message: {
    marginTop: spacing.sm,
    fontWeight: '800',
  },
  offer: {
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: radii.button,
    backgroundColor: colors.accentSoft,
    borderWidth: 1.5,
    borderColor: 'rgba(29,106,75,0.18)',
  },
  offerTitle: {
    fontWeight: '900',
    marginBottom: 2,
  },
  offerText: {
    marginBottom: 2,
    fontWeight: '600',
  },
  installNote: {
    marginTop: spacing.sm,
  },
});
