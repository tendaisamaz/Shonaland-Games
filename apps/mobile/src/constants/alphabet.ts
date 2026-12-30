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

export const SAMPLE_TILESET_POINTS: Record<string, number> = {
  a: 1, b: 4, d: 3, e: 1, f: 4, g: 3, h: 4, i: 1, j: 5, k: 4, m: 3, n: 2, o: 1, p: 3, r: 2, s: 2, t: 2, u: 2, v: 4, w: 4, y: 4, z: 5,
  bh: 4, bv: 6, ch: 3, dh: 4, dy: 4, dz: 4, mb: 4, mh: 4, nd: 3, ng: 3, nh: 4, nj: 5, ny: 4, nz: 5, pf: 6, rw: 6, sh: 3, sv: 4, ts: 4, ty: 4, vh: 4, zh: 5, zv: 4,
  dzv: 6, nzv: 6, tsv: 6, "n'": 8,
};
