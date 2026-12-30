import { Linking, StyleSheet, Text, View } from 'react-native';
import { AppScreen } from '@/components/AppScreen';
import { LexiconUpdateCard } from '@/components/LexiconUpdateCard';
import { BrandMark } from '@/components/BrandMark';
import { Button, Card } from '@/components/ui';
import { APP_VERSION, BUNDLED_LEXICON } from '@/constants/lexicon';
import { colors, radii, spacing, type as typography } from '@/theme/theme';

/** S-27 About / Licences shell. */
export default function AboutScreen() {
  return (
    <AppScreen title="About" subtitle="Shona Word Wars">
      <Card style={styles.hero}>
        <BrandMark size={58} />
        <Text style={[typography.small, styles.tagline]}>
          A warm, original tile game for learning everyday Shona words.
        </Text>
        <View style={styles.versionPill}>
          <Text style={styles.versionText}>App version {APP_VERSION}</Text>
        </View>
      </Card>

      <LexiconUpdateCard />

      <Card>
        <Text style={[typography.label, styles.sectionLabel]}>Licences and data</Text>
        <Text style={typography.bodySoft}>
          Words come from open-licence sources: Kaikki / English Wiktionary, OPUS corpora, Shona Wikipedia, MADLAD-400,
          mC4 and Shona speech transcripts.
        </Text>
        <View style={styles.licencePill}>
          <Text style={styles.licencePillText}>{BUNDLED_LEXICON.licence}</Text>
        </View>
        <Text style={[typography.caption, styles.licenceNote]}>
          Full attribution text is kept in ATTRIBUTION.md in the project repository.
        </Text>
        <Button
          label="Open attribution"
          variant="secondary"
          size="sm"
          onPress={() => {
            void Linking.openURL(BUNDLED_LEXICON.attributionUrl);
          }}
          style={styles.attributionButton}
        />
      </Card>

      <Card>
        <Text style={[typography.label, styles.sectionLabel]}>Learn more Shona</Text>
        <Text style={typography.bodySoft}>
          More Shona language and culture from Shonaland is coming soon. This banner is a placeholder for the
          cross-promo link.
        </Text>
      </Card>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  hero: {
    alignItems: 'center',
    paddingVertical: spacing.xl,
    backgroundColor: colors.surface,
  },
  tagline: {
    textAlign: 'center',
    marginTop: spacing.md,
    maxWidth: 300,
    fontWeight: '600',
  },
  versionPill: {
    marginTop: spacing.md,
    backgroundColor: colors.accentSoft,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
  },
  versionText: {
    color: colors.accentDark,
    fontSize: 12,
    fontWeight: '900',
  },
  sectionLabel: {
    color: colors.accentDark,
    marginBottom: spacing.sm,
  },
  licencePill: {
    alignSelf: 'flex-start',
    marginTop: spacing.md,
    backgroundColor: colors.warnSoft,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
  },
  licencePillText: {
    color: '#7A4A12',
    fontSize: 12,
    fontWeight: '900',
  },
  licenceNote: {
    marginTop: spacing.sm,
  },
  attributionButton: {
    marginTop: spacing.md,
  },
});
