// Tile and tile set types (spec §5, §7, §9). The tile set is generated in Phase 3.

export interface Tile {
  id: string;
  /** Unit for a normal tile; null for a blank until the player assigns a unit. */
  token: string | null;
  isBlank: boolean;
}

export interface PlacedTile {
  row: number;
  col: number;
  /** Effective unit on the cell. For a blank, this is the chosen unit. */
  token: string;
  isBlank: boolean;
  tileId: string;
  placedOnTurn: number;
}

export interface TileSet {
  version: string;
  /** Points for each unit in the derived alphabet. */
  points: Readonly<Record<string, number>>;
  /** Tile count in the bag for each unit; blanks are counted by blankCount. */
  counts: Readonly<Record<string, number>>;
  blankCount: number;
  // Optional fields written to tileset.json by the lexicon pipeline.
  alphabet?: readonly string[];
  tokenCounts?: Readonly<Record<string, number>>;
  unitTiles?: number;
  totalTiles?: number;
  vowelShare?: number;
  vowelsPerRack?: number;
}
