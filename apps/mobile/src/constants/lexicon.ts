/** App shell constants. Values match the current Phase 3 draft manifest. */
export const APP_VERSION = '1.0.0';
export const BUNDLED_LEXICON = {
  version: '0.1.0-draft',
  tileSetVersion: '0.1.0-draft',
  wordCount: 116777,
  licence: 'DRAFT: pending licence review',
  manifestUrl: 'https://example.invalid/shona-lexicon/manifest.json',
  attributionUrl:
    'https://github.com/tendaisamaz/Shonaland-Games/blob/main/tools/lexicon-pipeline/ATTRIBUTION.md',
} as const;

export const INITIAL_TOKENS = 3;
export const LEARNED_WORDS = 0;
export const SAMPLE_PLAYER_NAME = 'Tendai';
