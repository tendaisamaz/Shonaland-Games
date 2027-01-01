import { useRef, type ReactNode } from 'react';
import { PanResponder, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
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
  /** Green outline while the current word is valid. */
  valid?: boolean;
  /** Yellow highlight for tiles played in the last submitted move. */
  lastMove?: boolean;
  /** Green point tag shown at the end of the current word. */
  scoreBadge?: number;
  /** Tile id for pending tiles, used to drag them off the board. */
  tileId?: string;
}

export interface BoardProps {
  /** Keys are `row,col` with 1-indexed rows and columns. */
  tiles?: Record<string, BoardTileView>;
  maxWidth?: number;
  /** Kept for compatibility. The board matches the clean reference grid without labels. */
  showLabels?: boolean;
  onCellPress?: (row: number, col: number) => void;
  onCellLongPress?: (row: number, col: number) => void;
  /** Cell ring shown while a tile is dragged over the board. */
  dragTarget?: { row: number; col: number } | null;
  /** Cell keys (`row,col`) whose tiles play the placement entrance animation on mount. */
  enterCells?: readonly string[];
  /** When true, skip tile animations. */
  reduceMotion?: boolean;
  /** Allows a pending tile on the board to be dragged to another cell or back to the rack. */
  pendingDragEnabled?: boolean;
  /** Pending tile id that is lifted right now. Its square stays mounted and empty-looking. */
  draggingTileId?: string | null;
  onPendingDragStart?: (tileId: string, x: number, y: number) => void;
  onPendingDragMove?: (tileId: string, x: number, y: number) => void;
  onPendingDragEnd?: (tileId: string, x: number, y: number) => void;
  onPendingDragCancel?: () => void;
}

function PendingDraggable({
  tileId,
  size,
  enabled,
  hidden,
  onStart,
  onMove,
  onEnd,
  onCancel,
  children,
}: {
  tileId: string;
  size: number;
  enabled: boolean;
  hidden?: boolean;
  onStart?: (tileId: string, x: number, y: number) => void;
  onMove?: (tileId: string, x: number, y: number) => void;
  onEnd?: (tileId: string, x: number, y: number) => void;
  onCancel?: () => void;
  children: ReactNode;
}) {
  const latest = useRef({ tileId, enabled, onStart, onMove, onEnd, onCancel });
  latest.current = { tileId, enabled, onStart, onMove, onEnd, onCancel };
  const lastPoint = useRef({ x: 0, y: 0 });

  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_event, gesture) =>
        latest.current.enabled && (Math.abs(gesture.dx) > 6 || Math.abs(gesture.dy) > 6),
      onPanResponderGrant: (_event, gesture) => {
        lastPoint.current = { x: gesture.x0, y: gesture.y0 };
        latest.current.onStart?.(latest.current.tileId, gesture.x0, gesture.y0);
      },
      onPanResponderMove: (_event, gesture) => {
        lastPoint.current = { x: gesture.moveX, y: gesture.moveY };
        latest.current.onMove?.(latest.current.tileId, gesture.moveX, gesture.moveY);
      },
      onPanResponderRelease: (_event, gesture) => {
        const point =
          lastPoint.current.x || lastPoint.current.y
            ? lastPoint.current
            : { x: gesture.moveX, y: gesture.moveY };
        latest.current.onEnd?.(latest.current.tileId, point.x, point.y);
      },
      onPanResponderTerminate: () => {
        latest.current.onCancel?.();
      },
      onPanResponderTerminationRequest: () => false,
    }),
  ).current;

  if (!enabled) return <>{children}</>;
  return (
    <View style={{ width: size, height: size, opacity: hidden ? 0 : 1 }} {...responder.panHandlers}>
      {children}
    </View>
  );
}

/**
 * 15x15 board that fills its width. Empty cells and provisional tiles can be
 * pressed for tap placement and recall. Pending tiles can also be dragged.
 */
export function Board({
  tiles = {},
  maxWidth,
  onCellPress,
  onCellLongPress,
  dragTarget,
  enterCells,
  reduceMotion,
  pendingDragEnabled = false,
  draggingTileId = null,
  onPendingDragStart,
  onPendingDragMove,
  onPendingDragEnd,
  onPendingDragCancel,
}: BoardProps) {
  const window = useWindowDimensions();
  const width = Math.max(250, Math.round(maxWidth ?? window.width - 4));
  const borderWidth = 1;
  const padding = 1;
  const gap = 1;
  const cellSize = (width - borderWidth * 2 - padding * 2 - gap * (BOARD_SIZE - 1)) / BOARD_SIZE;
  const inner = cellSize * BOARD_SIZE + gap * (BOARD_SIZE - 1);
  const outerWidth = inner + padding * 2 + borderWidth * 2;
  const badgeSize = Math.max(15, Math.min(24, Math.round(cellSize * 0.62)));

  return (
    <View
      style={[
        styles.shell,
        shadows.board,
        {
          width: outerWidth,
          padding,
          borderWidth,
          borderRadius: 10,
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
                const isDraggingTile = Boolean(
                  tile.pending && tile.tileId && tile.tileId === draggingTileId,
                );
                const canDrag = Boolean(
                  tile.pending &&
                    tile.tileId &&
                    pendingDragEnabled &&
                    onPendingDragStart &&
                    onPendingDragMove &&
                    onPendingDragEnd &&
                    onPendingDragCancel,
                );
                const tileBody = (
                  <PopIn animate={Boolean(enterCells?.includes(key))} reduceMotion={reduceMotion} kind="place">
                    <Tile
                      testID={`cell-${row}-${col}`}
                      unit={tile.unit}
                      points={tile.points}
                      blank={tile.blank}
                      invalid={tile.invalid}
                      valid={tile.valid}
                      lastMove={tile.lastMove}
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
                );
                return (
                  <View key={key} style={[cellStyle, tile.scoreBadge !== undefined && styles.badgeCell]}>
                    {isDraggingTile ? (
                      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
                        <PremiumSquare type={premiumAt(row, col)} size={cellSize} alt={alt} />
                      </View>
                    ) : null}
                    {canDrag ? (
                      <PendingDraggable
                        tileId={tile.tileId!}
                        size={cellSize}
                        enabled={pendingDragEnabled}
                        hidden={isDraggingTile}
                        onStart={onPendingDragStart}
                        onMove={onPendingDragMove}
                        onEnd={onPendingDragEnd}
                        onCancel={onPendingDragCancel}
                      >
                        {tileBody}
                      </PendingDraggable>
                    ) : (
                      tileBody
                    )}
                    {tile.scoreBadge !== undefined ? (
                      <View
                        pointerEvents="none"
                        style={[
                          styles.scoreBadge,
                          {
                            width: badgeSize,
                            height: badgeSize,
                            borderRadius: badgeSize / 2,
                            right: -4,
                            top: -4,
                          },
                        ]}
                      >
                        <Text allowFontScaling={false} style={[styles.scoreBadgeText, { fontSize: Math.max(9, Math.round(badgeSize * 0.6)) }]}>
                          {tile.scoreBadge}
                        </Text>
                      </View>
                    ) : null}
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
    backgroundColor: colors.boardShell,
    borderColor: colors.border,
  },
  dragRing: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 4,
    borderWidth: 2.5,
    borderColor: colors.marigold,
    backgroundColor: 'rgba(255, 183, 3, 0.2)',
  },
  badgeCell: {
    zIndex: 6,
  },
  scoreBadge: {
    position: 'absolute',
    backgroundColor: colors.success,
    borderWidth: 1.5,
    borderColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 5,
  },
  scoreBadgeText: {
    color: colors.white,
    fontFamily: 'SplineSansMono',
    fontWeight: '600',
    includeFontPadding: false,
    textAlign: 'center',
  },
});
