import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { BOARD_SIZE, premiumAt } from '@/theme/board';
import { colors, radii, shadows } from '@/theme/theme';
import { PremiumSquare } from './PremiumSquare';
import { Tile } from './Tile';

export interface BoardTileView {
  unit: string;
  points?: number;
  blank?: boolean;
}

export interface BoardProps {
  /** Keys are `row,col` with 1-indexed rows and columns. */
  tiles?: Record<string, BoardTileView>;
  maxWidth?: number;
  /** Kept for compatibility. The board matches the clean reference grid without labels. */
  showLabels?: boolean;
}

/**
 * 15x15 board with bright premium squares on a pale blue frame. It sizes itself
 * to the phone width (or maxWidth) and uses glossy cream tiles for placed words.
 */
export function Board({ tiles = {}, maxWidth = 420 }: BoardProps) {
  const window = useWindowDimensions();
  const width = Math.max(250, Math.min(maxWidth, window.width - 28));
  const borderWidth = 3;
  const padding = 3;
  const gap = 2;
  const cellSize = Math.max(11, Math.floor((width - borderWidth * 2 - padding * 2 - gap * (BOARD_SIZE - 1)) / BOARD_SIZE));
  const inner = cellSize * BOARD_SIZE + gap * (BOARD_SIZE - 1);
  const outerWidth = inner + padding * 2 + borderWidth * 2;

  return (
    <View
      style={[
        styles.shell,
        shadows.board,
        {
          width: outerWidth,
          padding,
          borderWidth,
          borderRadius: radii.button,
        },
      ]}
    >
      {Array.from({ length: BOARD_SIZE }, (_, rowIndex) => {
        const row = rowIndex + 1;
        return (
          <View key={row} style={{ flexDirection: 'row', marginTop: rowIndex === 0 ? 0 : gap }}>
            {Array.from({ length: BOARD_SIZE }, (_, colIndex) => {
              const col = colIndex + 1;
              const key = `${row},${col}`;
              const tile = tiles[key];
              const alt = (row + col) % 2 === 0;
              return (
                <View
                  key={key}
                  style={{ width: cellSize, height: cellSize, marginRight: colIndex === BOARD_SIZE - 1 ? 0 : gap }}
                >
                  {tile ? (
                    <Tile
                      unit={tile.unit}
                      points={tile.points}
                      blank={tile.blank}
                      size={cellSize}
                      accessibilityLabel={`${tile.unit} tile at column ${col}, row ${row}`}
                    />
                  ) : (
                    <PremiumSquare type={premiumAt(row, col)} size={cellSize} alt={alt} />
                  )}
                </View>
              );
            })}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  shell: {
    alignSelf: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.boardShell,
  },
});
