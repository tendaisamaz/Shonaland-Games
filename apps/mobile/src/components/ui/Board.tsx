import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { BOARD_SIZE, premiumAt } from '@/theme/board';
import { colors, radii, shadows } from '@/theme/theme';
import { PremiumSquare } from './PremiumSquare';
import { PopIn } from './PopIn';
import { Tile } from './Tile';

export interface BoardTileView {
  unit: string;
  points?: number;
  blank?: boolean;
  /** True for a tile placed this turn (not yet submitted). */
  pending?: boolean;
  /** Amber outline for a rejected word. */
  invalid?: boolean;
}

export interface BoardProps {
  /** Keys are `row,col` with 1-indexed rows and columns. */
  tiles?: Record<string, BoardTileView>;
  maxWidth?: number;
  /** Kept for compatibility. The board matches the clean reference grid without labels. */
  showLabels?: boolean;
  onCellPress?: (row: number, col: number) => void;
  onCellLongPress?: (row: number, col: number) => void;
  /** Cell ring shown while a rack tile is dragged over the board. */
  dragTarget?: { row: number; col: number } | null;
  /** Cell keys (`row,col`) whose tiles play the placement entrance animation on mount. */
  enterCells?: readonly string[];
  /** When true, skip tile animations. */
  reduceMotion?: boolean;
}

/**
 * 15x15 board with bright premium squares on a pale blue frame. Empty cells and
 * provisional tiles can be pressed for tap placement and recall.
 */
export function Board({ tiles = {}, maxWidth, onCellPress, onCellLongPress, dragTarget, enterCells, reduceMotion }: BoardProps) {
  const window = useWindowDimensions();
  const width = Math.max(250, Math.round(maxWidth ?? window.width - 28));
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
              const cellStyle = { width: cellSize, height: cellSize, marginRight: colIndex === BOARD_SIZE - 1 ? 0 : gap };
              if (tile) {
                const canTap = Boolean(onCellPress);
                const canLongPress = Boolean(tile.pending && onCellLongPress);
                return (
                  <View key={key} style={cellStyle}>
                    <PopIn
                      animate={Boolean(enterCells?.includes(key))}
                      reduceMotion={reduceMotion}
                      kind="place"
                    >
                      <Tile
                        testID={`cell-${row}-${col}`}
                        unit={tile.unit}
                        points={tile.points}
                        blank={tile.blank}
                        invalid={tile.invalid}
                        size={cellSize}
                        onPress={canTap && onCellPress ? () => onCellPress(row, col) : undefined}
                        onLongPress={canLongPress && onCellLongPress ? () => onCellLongPress(row, col) : undefined}
                        accessibilityLabel={
                          tile.pending
                            ? `Pick up ${tile.unit} tile at row ${row}, column ${col}`
                            : `${tile.unit} tile at row ${row}, column ${col}`
                        }
                      />
                    </PopIn>
                  </View>
                );
              }
              const highlighted = dragTarget?.row === row && dragTarget?.col === col;
              return (
                <Pressable
                  key={key}
                  testID={`cell-${row}-${col}`}
                  onPress={onCellPress ? () => onCellPress(row, col) : undefined}
                  disabled={!onCellPress}
                  accessibilityRole={onCellPress ? 'button' : undefined}
                  accessibilityLabel={`Empty cell row ${row}, column ${col}`}
                  style={cellStyle}
                >
                  <PremiumSquare type={premiumAt(row, col)} size={cellSize} alt={alt} />
                  {highlighted ? <View pointerEvents="none" style={styles.dragRing} /> : null}
                </Pressable>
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
  dragRing: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 5,
    borderWidth: 2.5,
    borderColor: colors.orange,
    backgroundColor: 'rgba(242, 138, 35, 0.18)',
  },
});
