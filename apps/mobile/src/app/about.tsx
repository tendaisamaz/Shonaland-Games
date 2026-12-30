import { Linking, StyleSheet, Text, View } from 'react-native';
import { AppScreen } from '@/components/AppScreen';
import { LexiconUpdateCard } from '@/components/LexiconUpdateCard';
import { BrandMark } from '@/components/BrandMark';
import { Button, Card } from '@/components/ui';
import { APP_VERSION, BUNDLED_LEXICON } from '@/constants/lexicon';
import { ATTRIBUTION_TEXT } from '@/data/attribution';
import { colors, radii, spacing, type as typography } from '@/theme/theme';

const SHONALAND_URL = 'https://github.com/tendaisamaz/Shonaland-Games';

/** Only the public credit section belongs in the app. Internal notes stay in the repo file. */
const PUBLIC_ATTRIBUTION = (() => {
  const start = ATTRIBUTION_TEXT.indexOf('## Required credit text');
  const end = ATTRIBUTION_TEXT.indexOf('## Open items');
  if (start < 0) return ATTRIBUTION_TEXT.trim();
  const section = ATTRIBUTION_TEXT.slice(start, end > start ? end : undefined);
  return section.replace(/^## Required credit text[^\n]*\n+/, '').trim();
})();

/** S-27 About / Licences: versions, attribution text and Shonaland links. */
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
        <Text style={[typography.label, styles.sectionLabel]}>App details</Text>
        <View style={styles.detailRow}>
          <Text style={typography.bodySoft}>App version</Text>
          <Text style={styles.detailValue}>{APP_VERSION}</Text>
        </View>
        <View style={styles.detailRow}>
          <Text style={typography.bodySoft}>Word list version</Text>
          <Text style={styles.detailValue}>{BUNDLED_LEXICON.version}</Text>
        </View>
        <View style={styles.detailRow}>
          <Text style={typography.bodySoft}>Tile set version</Text>
          <Text style={styles.detailValue}>{BUNDLED_LEXICON.tileSetVersion}</Text>
        </View>
        <Text style={[typography.caption, styles.privacyNote]}>
          Guest play works offline and needs no account. This build stores games, settings and learned words only on this
          device.
        </Text>
      </Card>

      <Card>
        <Text style={[typography.label, styles.sectionLabel]}>Licences and data</Text>
        <View style={styles.licencePill}>
          <Text style={styles.licencePillText}>{BUNDLED_LEXICON.licence}</Text>
        </View>
        <Text style={[typography.small, styles.attributionIntro]}>
          The draft word list uses open-licence sources. Required credits are shown below. Open items and review
          notes stay in the repository, not in the app.
        </Text>
        <View style={styles.attributionBox}>
          <Text selectable style={styles.attributionText}>
            {PUBLIC_ATTRIBUTION}
          </Text>
        </View>
        <Button
          label="Open attribution online"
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
          Shonaland builds tools for learning Shona. Visit the project on GitHub to read more and see other Shonaland work.
        </Text>
        <Button
          label="Learn more Shona"
          variant="amber"
          size="sm"
          onPress={() => {
            void Linking.openURL(SHONALAND_URL);
          }}
          style={styles.crossPromoButton}
        />
        <Text style={[typography.caption, styles.deepLinkNote]}>
          Deep link scheme: shonawordwars:// — links open this app when it is installed.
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
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 5,
  },
  detailValue: {
    color: colors.ink,
    fontWeight: '900',
    fontSize: 14,
  },
  privacyNote: {
    marginTop: spacing.sm,
  },
  licencePill: {
    alignSelf: 'flex-start',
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
  attributionIntro: {
    marginTop: spacing.sm,
  },
  attributionBox: {
    marginTop: spacing.sm,
    backgroundColor: colors.surfaceAlt,
    borderRadius: radii.tiny + 3,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  attributionText: {
    color: colors.inkSoft,
    fontSize: 11,
    lineHeight: 16,
    fontWeight: '600',
  },
  attributionButton: {
    marginTop: spacing.md,
  },
  crossPromoButton: {
    marginTop: spacing.md,
    alignSelf: 'flex-start',
  },
  deepLinkNote: {
    marginTop: spacing.sm,
  },
});
