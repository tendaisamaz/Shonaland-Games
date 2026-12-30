export interface AlphabetGroup {
  label: string;
  units: string[];
}

// Candidate 49-unit alphabet (spec §2.2). Used for the Blank Picker shell.
export const ALPHABET_GROUPS: AlphabetGroup[] = [
  { label: 'Vowels', units: ['a', 'e', 'i', 'o', 'u'] },
  {
    label: 'Consonants',
    units: ['b', 'd', 'f', 'g', 'h', 'j', 'k', 'm', 'n', 'p', 'r', 's', 't', 'v', 'w', 'y', 'z'],
  },
  {
    label: 'Digraphs',
    units: ['bh', 'bv', 'ch', 'dh', 'dy', 'dz', 'mb', 'mh', 'nd', 'ng', 'nh', 'nj', 'ny', 'nz', 'pf', 'rw', 'sh', 'sv', 'ts', 'ty', 'vh', 'zh', 'zv'],
  },
  { label: 'Trigraphs', units: ['dzv', 'nzv', 'tsv'] },
  { label: "Special", units: ["n'"] },
];

// Tile points from the bundled draft tile set (`src/data/tileset.json`).
// Screens should read live game points from TILESET; this copy is for static art and examples.
export const SAMPLE_TILESET_POINTS: Record<string, number> = {
  a: 1, b: 3, d: 3, e: 1, f: 4, g: 3, h: 3, i: 1, j: 6, k: 1, m: 2, n: 2, o: 1, p: 2, r: 1, s: 2, t: 2, u: 1, v: 2, w: 2, y: 2, z: 4,
  bh: 4, bv: 4, ch: 3, dh: 6, dy: 6, dz: 3, mb: 3, mh: 6, nd: 3, ng: 3, nh: 4, nj: 6, ny: 4, nz: 4, pf: 6, rw: 4, sh: 4, sv: 6, ts: 4, ty: 6, vh: 6, zh: 6, zv: 3,
  dzv: 6, nzv: 6, tsv: 6, "n'": 8,
};
