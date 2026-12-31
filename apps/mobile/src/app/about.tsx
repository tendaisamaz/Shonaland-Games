import { Linking, StyleSheet, Text, View } from 'react-native';
import { AppScreen } from '@/components/AppScreen';
import { LexiconUpdateCard } from '@/components/LexiconUpdateCard';
import { Button, Card, Tile } from '@/components/ui';
import { SAMPLE_TILESET_POINTS } from '@/constants/alphabet';
import { APP_VERSION, BUNDLED_LEXICON } from '@/constants/lexicon';
import { ATTRIBUTION_TEXT } from '@/data/attribution';
import { colors, fonts, radii, spacing } from '@/theme/theme';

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
        <View style={styles.brandRow}>
          <View style={styles.brandTiles}>
            <View style={[styles.tileWrap, styles.tileFront]}>
              <Tile unit="S" points={SAMPLE_TILESET_POINTS.s} size={52} />
            </View>
            <View style={[styles.tileWrap, styles.tileBack]}>
              <Tile unit="W" points={SAMPLE_TILESET_POINTS.w} size={52} />
            </View>
          </View>
          <View style={styles.brandText}>
            <Text style={styles.brandName}>Shona</Text>
            <Text style={styles.brandSub}>WORD WARS</Text>
          </View>
        </View>
        <Text style={styles.tagline}>A warm, original tile game for learning everyday Shona words.</Text>
        <View style={styles.versionPill}>
          <Text style={styles.versionText}>App version {APP_VERSION}</Text>
        </View>
      </Card>

      <LexiconUpdateCard />

      <Card>
        <Text style={styles.sectionLabel}>App details</Text>
        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>App version</Text>
          <Text style={styles.detailValue}>{APP_VERSION}</Text>
        </View>
        <View style={[styles.detailRow, styles.detailDivider]}>
          <Text style={styles.detailLabel}>Word list version</Text>
          <Text style={styles.detailValue}>{BUNDLED_LEXICON.version}</Text>
        </View>
        <View style={[styles.detailRow, styles.detailDivider]}>
          <Text style={styles.detailLabel}>Tile set version</Text>
          <Text style={styles.detailValue}>{BUNDLED_LEXICON.tileSetVersion}</Text>
        </View>
        <Text style={styles.privacyNote}>
          Guest play works offline and needs no account. This build stores games, settings and learned words only on this
          device.
        </Text>
      </Card>

      <Card>
        <Text style={styles.sectionLabel}>Licences and data</Text>
        <View style={styles.licencePill}>
          <Text style={styles.licencePillText}>{BUNDLED_LEXICON.licence}</Text>
        </View>
        <Text style={styles.attributionIntro}>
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
        <Text style={styles.sectionLabel}>Learn more Shona</Text>
        <Text style={styles.bodyText}>
          Shonaland builds tools for learning Shona. Visit the project on GitHub to read more and see other Shonaland work.
        </Text>
        <Button
          label="Learn more Shona"
          size="sm"
          onPress={() => {
            void Linking.openURL(SHONALAND_URL);
          }}
          style={styles.crossPromoButton}
        />
        <Text style={styles.deepLinkNote}>
          Deep link scheme: shonowordwars:// — links open this app when it is installed.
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
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  brandTiles: {
    width: 92,
    height: 58,
    marginRight: spacing.md,
  },
  tileWrap: {
    position: 'absolute',
  },
  tileFront: {
    left: 2,
    top: 3,
    transform: [{ rotate: '-6deg' }],
    zIndex: 2,
  },
  tileBack: {
    left: 38,
    top: 5,
    transform: [{ rotate: '6deg' }],
  },
  brandText: {
    alignItems: 'flex-start',
  },
  brandName: {
    fontFamily: fonts.display,
    color: colors.zambezi,
    fontSize: 24,
    lineHeight: 28,
  },
  brandSub: {
    fontFamily: fonts.body,
    color: colors.terracotta,
    fontSize: 12,
    lineHeight: 15,
    letterSpacing: 2.4,
    textTransform: 'uppercase',
  },
  tagline: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 19,
    color: colors.inkSoft,
    textAlign: 'center',
    marginTop: spacing.md,
    maxWidth: 300,
  },
  versionPill: {
    marginTop: spacing.md,
    backgroundColor: colors.zambeziSoft,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.lg,
    paddingVertical: 5,
  },
  versionText: {
    fontFamily: fonts.body,
    color: colors.zambeziDeep,
    fontSize: 12,
    lineHeight: 16,
  },
  sectionLabel: {
    fontFamily: fonts.display,
    color: colors.zambezi,
    fontSize: 20,
    lineHeight: 24,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    marginBottom: spacing.sm,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 7,
    gap: spacing.md,
  },
  detailDivider: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.md,
  },
  detailLabel: {
    flex: 1,
    fontFamily: fonts.body,
    color: colors.inkSoft,
    fontSize: 15,
    lineHeight: 22,
  },
  detailValue: {
    fontFamily: fonts.mono,
    color: colors.ink,
    fontSize: 12,
    lineHeight: 16,
  },
  privacyNote: {
    fontFamily: fonts.body,
    color: colors.muted,
    fontSize: 12,
    lineHeight: 17,
    marginTop: spacing.sm,
  },
  licencePill: {
    alignSelf: 'flex-start',
    backgroundColor: colors.marigoldSoft,
    borderWidth: 1,
    borderColor: colors.tileBorder,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
  },
  licencePillText: {
    fontFamily: fonts.body,
    color: colors.onMarigold,
    fontSize: 12,
    lineHeight: 16,
  },
  attributionIntro: {
    fontFamily: fonts.body,
    color: colors.inkSoft,
    fontSize: 13,
    lineHeight: 19,
    marginTop: spacing.sm,
  },
  attributionBox: {
    marginTop: spacing.sm,
    backgroundColor: colors.surfaceLow,
    borderRadius: radii.tiny + 6,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  attributionText: {
    fontFamily: fonts.body,
    color: colors.inkSoft,
    fontSize: 12,
    lineHeight: 17,
  },
  attributionButton: {
    marginTop: spacing.md,
  },
  bodyText: {
    fontFamily: fonts.body,
    color: colors.inkSoft,
    fontSize: 15,
    lineHeight: 22,
  },
  crossPromoButton: {
    marginTop: spacing.md,
    alignSelf: 'flex-start',
  },
  deepLinkNote: {
    fontFamily: fonts.body,
    color: colors.muted,
    fontSize: 12,
    lineHeight: 16,
    marginTop: spacing.sm,
  },
});
