import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button, Card } from '@/components/ui';
import { APP_VERSION, BUNDLED_LEXICON } from '@/constants/lexicon';
import { useLexiconUpdate } from '@/hooks/useLexiconUpdate';
import { colors, fonts, radii, spacing } from '@/theme/theme';

/** Shared word-list version block for Settings and About. */
export function LexiconUpdateCard() {
  const { state, checkNow } = useLexiconUpdate();
  const [installNote, setInstallNote] = useState('');

  const checking = state.status === 'checking';
  const messageColor =
    state.status === 'compatible' || state.status === 'up-to-date'
      ? colors.zambezi
      : state.status === 'breaking'
        ? colors.warn
        : state.status === 'error' || state.status === 'invalid'
          ? colors.danger
          : colors.muted;

  return (
    <Card>
      <Text style={styles.label}>Word list</Text>
      <View style={styles.row}>
        <Text style={styles.rowLabel}>Bundled version</Text>
        <Text style={styles.value}>{BUNDLED_LEXICON.version}</Text>
      </View>
      <View style={[styles.row, styles.divider]}>
        <Text style={styles.rowLabel}>Tile set</Text>
        <Text style={styles.value}>{BUNDLED_LEXICON.tileSetVersion}</Text>
      </View>
      <View style={[styles.row, styles.divider]}>
        <Text style={styles.rowLabel}>Words</Text>
        <Text style={styles.valueLarge}>{BUNDLED_LEXICON.wordCount.toLocaleString('en-US')}</Text>
      </View>
      <View style={[styles.row, styles.divider]}>
        <Text style={styles.rowLabel}>App version</Text>
        <Text style={styles.value}>{APP_VERSION}</Text>
      </View>

      <View style={styles.draftNote}>
        <Text style={styles.draftNoteText}>
          Draft word list: curator review and the v1 licence read are still pending.
        </Text>
      </View>

      <Button
        label={checking ? 'Checking…' : 'Check for updates'}
        variant="secondary"
        size="md"
        disabled={checking}
        onPress={() => {
          setInstallNote('');
          void checkNow();
        }}
        style={styles.button}
      />

      {state.message ? (
        <Text style={[styles.message, { color: messageColor }]}>{state.message}</Text>
      ) : null}

      {state.status === 'compatible' && state.availableVersion ? (
        <View style={styles.offer}>
          <Text style={styles.offerTitle}>Update available: {state.availableVersion}</Text>
          <Text style={styles.offerText}>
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
          {installNote ? <Text style={styles.installNote}>{installNote}</Text> : null}
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  label: {
    fontFamily: fonts.display,
    color: colors.zambezi,
    fontSize: 20,
    lineHeight: 24,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    marginBottom: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 7,
    gap: spacing.md,
  },
  divider: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.md,
  },
  rowLabel: {
    flex: 1,
    fontFamily: fonts.body,
    color: colors.inkSoft,
    fontSize: 15,
    lineHeight: 22,
  },
  value: {
    fontFamily: fonts.mono,
    color: colors.ink,
    fontSize: 12,
    lineHeight: 16,
  },
  valueLarge: {
    fontFamily: fonts.mono,
    color: colors.zambezi,
    fontSize: 20,
    lineHeight: 24,
  },
  draftNote: {
    marginTop: spacing.md,
    backgroundColor: colors.marigoldSoft,
    borderWidth: 1,
    borderColor: colors.tileBorder,
    borderRadius: radii.tiny + 4,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
  },
  draftNoteText: {
    fontFamily: fonts.body,
    color: colors.onMarigold,
    fontSize: 13,
    lineHeight: 19,
  },
  button: {
    marginTop: spacing.md,
  },
  message: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 19,
    marginTop: spacing.sm,
  },
  offer: {
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: radii.button,
    backgroundColor: colors.zambeziSoft,
    borderWidth: 2,
    borderColor: colors.inversePrimary,
  },
  offerTitle: {
    fontFamily: fonts.display,
    color: colors.zambeziDeep,
    fontSize: 19,
    lineHeight: 23,
    marginBottom: 2,
  },
  offerText: {
    fontFamily: fonts.body,
    color: colors.inkSoft,
    fontSize: 13,
    lineHeight: 19,
  },
  installNote: {
    fontFamily: fonts.body,
    color: colors.inkSoft,
    fontSize: 12,
    lineHeight: 16,
    marginTop: spacing.sm,
  },
});
